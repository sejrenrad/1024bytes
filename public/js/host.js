// GameHost : orchestre une partie (robots, chrono, prêt-pour-la-suite, emotes).
// Le même code tourne dans le navigateur (solo) et sur le serveur (en ligne).

import { createMatch, applyAction, decideExtension, nextRound, viewFor, total, goal } from './engine.js';
import { chooseAction, chooseExtension, solveCaptcha, suggest } from './bot.js';
import { CARD_TYPES } from './cards.js';
import { personaQuip } from './personas.js';
import { snapshot, comment } from './commentary.js';

const QUIP_COOLDOWN = 3500; // une réplique de robot au plus toutes les 3,5 s

// Rythme des robots : on laisse à l'humain le temps de voir chaque action.
const BOT_DRAW_DELAY = [550, 800];    // début de tour → pioche
const BOT_DELAY = [1200, 1700];       // pioche → carte jouée
const BOT_CAPTCHA_DELAY = [2200, 3000]; // un robot devant un Captcha, ça réfléchit
const CF_EXTRA_DELAY = 2000;          // après un Hotfix, le temps de le savourer
const DISCONNECT_GRACE = 15000;

export class GameHost {
  /**
   * @param {object} o
   * @param {{id:string,name:string,isBot:boolean,level?:string,avatar?:string}[]} o.seats
   * @param {{targetScore:number,target?:number,turnTimer?:number,copilot?:boolean}} o.settings
   * @param {(seatIdx:number, msg:object)=>void} o.send
   * @param {number} [o.speed] multiplicateur de délai des robots (1 = normal)
   */
  constructor({ seats, settings, send, speed = 1 }) {
    this.seats = seats.map((s) => ({ ...s, connected: true }));
    this.settings = settings;
    this.send = send;
    this.speed = speed;
    this.timer = null;
    this.deadline = null;
    this.ready = new Set();
    this.disconnectedAt = new Map();
    this.state = null;
  }

  start() {
    const st = this.settings;
    this.state = createMatch({
      players: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.isBot, difficulty: s.level, avatar: s.avatar })),
      targetScore: st.targetScore,
      target: st.target || undefined,
      payloads: st.payloads !== false,
      events: st.events !== false,
      hacker: !!st.hacker,
      hotline: st.hotline !== false,
      bonding: st.bonding !== false,
      contracts: st.contracts !== false,
    });
    this.memo = {};
    this.lastQuipAt = 0;
    this.prevSnap = snapshot(this.state);
    this.push();
  }

  /** Reprend une partie là où elle s'était arrêtée (état produit par `start`, puis sauvegardé). */
  resume(state) {
    this.state = state;
    this.memo = {};
    this.lastQuipAt = 0;
    this.prevSnap = snapshot(state);
    if (state.phase === 'roundOver') this.ready = new Set(this.seats.map((st, i) => (st.isBot ? i : -1)).filter((i) => i >= 0));
    this.push();
  }

  destroy() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  // ------------------------------------------------------------ entrées

  handle(seatIdx, msg) {
    const s = this.state;
    if (!s) return;
    let res = { ok: true };
    switch (msg.t) {
      case 'action':
        res = applyAction(s, seatIdx, msg.action || {});
        break;
      case 'extension':
        res = decideExtension(s, seatIdx, !!msg.extend);
        break;
      case 'ready':
        if (s.phase !== 'roundOver') return;
        this.ready.add(seatIdx);
        this.checkReady();
        return;
      case 'emote':
        this.emote(seatIdx, String(msg.text || '').slice(0, 60));
        return;
      case 'advice':
        if (this.settings.copilot === false || s.phase !== 'play' || s.current !== seatIdx) return;
        this.send(seatIdx, { t: 'advice', seq: s.seq, ...suggest(s, seatIdx) });
        return;
      default:
        return;
    }
    if (!res.ok) {
      this.send(seatIdx, { t: 'error', message: res.error });
      return;
    }
    this.afterMove();
  }

  setConnected(seatIdx, connected) {
    const seat = this.seats[seatIdx];
    if (!seat || seat.isBot) return;
    seat.connected = connected;
    if (connected) this.disconnectedAt.delete(seatIdx);
    else this.disconnectedAt.set(seatIdx, Date.now());
    if (this.state) {
      this.state.players[seatIdx].connected = connected;
      this.push();
    }
  }

  emote(seatIdx, text) {
    if (!text) return;
    this.seats.forEach((_, i) => this.send(i, { t: 'emote', seat: seatIdx, text }));
  }

  // ------------------------------------------------------------ boucle

  afterMove() {
    const s = this.state;
    const la = s.lastAction;
    const prev = this.prevSnap;

    // Commentateur
    if (this.settings.commentary !== false) {
      const line = comment(prev, s, this.memo);
      if (line) {
        s.seq += 1;
        s.log.push({ seq: s.seq, kind: 'comment', text: line });
      }
    }

    // Répliques des robots, selon leur personnalité
    if (la?.type === 'play' && la.card) {
      if (la.coupFourre || la.proxied) this.quip(la.target, 'hotfix', 0.85, 700);
      else if (la.target != null && la.target !== la.by) {
        if (!this.quip(la.target, 'attacked', 0.4, 1100)) this.quip(la.by, 'attack', 0.3, 500);
      }
      if (CARD_TYPES[la.card.type].cat === 'distance') {
        const rem = goal(s) - total(s.players[la.by]);
        this.memo.botClose ||= {};
        this.memo.panic ||= {};
        if (rem > 0 && rem <= 128 && !this.memo.botClose[la.by]) {
          this.memo.botClose[la.by] = true;
          this.quip(la.by, 'close', 0.6, 900);
        }
        if (rem > 0 && rem <= 64 && !this.memo.panic[la.by]) {
          this.memo.panic[la.by] = true;
          const others = this.seats.map((st, i) => i).filter((i) => i !== la.by && this.seats[i].isBot);
          if (others.length) this.quip(others[Math.floor(Math.random() * others.length)], 'panic', 0.7, 1400);
        }
      }
    }
    if (s.lastEvent && s.lastEvent.seq !== prev?.lastEvent) {
      const bots = this.seats.map((st, i) => i).filter((i) => this.seats[i].isBot);
      if (bots.length) this.quip(bots[Math.floor(Math.random() * bots.length)], 'event', 0.5, 2600);
    }

    if (s.phase === 'roundOver' || s.phase === 'matchOver') {
      const w = s.roundResult?.winner;
      if (w != null) this.quip(w, 'win', 0.85, 1200, true);
      this.ready = new Set(this.seats.map((st, i) => (st.isBot ? i : -1)).filter((i) => i >= 0));
    }
    this.prevSnap = snapshot(s);
    this.push();
  }

  /** Fait parler un robot (avec une limite de fréquence). Renvoie true si la réplique part. */
  quip(i, kind, prob, delay, force = false) {
    const seat = this.seats[i];
    if (!seat?.isBot || Math.random() > prob) return false;
    const now = Date.now();
    if (!force && now - this.lastQuipAt < QUIP_COOLDOWN * this.speed) return false;
    const text = personaQuip(seat.name, kind);
    if (!text) return false;
    this.lastQuipAt = now;
    this.later(() => this.emote(i, text), delay);
    return true;
  }

  later(fn, ms) {
    setTimeout(fn, ms * this.speed);
  }

  checkReady() {
    const s = this.state;
    const humans = this.seats.map((st, i) => i).filter((i) => !this.seats[i].isBot && this.seats[i].connected);
    if (humans.every((i) => this.ready.has(i))) {
      nextRound(s);
      this.ready.clear();
      this.memo = {};
      this.prevSnap = snapshot(s);
    }
    this.push();
  }

  push() {
    const s = this.state;
    this.schedule();
    this.seats.forEach((seat, i) => {
      if (seat.isBot) return;
      const view = viewFor(s, i);
      view.turnLeft = this.deadline ? Math.max(0, this.deadline - Date.now()) : null;
      view.turnTime = (this.settings.turnTimer || 0) * 1000;
      view.ready = [...this.ready];
      view.copilot = this.settings.copilot !== false;
      view.seats = this.seats.map((st) => ({ id: st.id, isBot: st.isBot, level: st.level, connected: st.connected }));
      this.send(i, { t: 'state', view });
    });
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
    const s = this.state;
    if (s.phase !== 'play' && s.phase !== 'extension' && s.phase !== 'captcha') {
      // Joueurs déconnectés : on ne les attend pas pour la manche suivante.
      if (s.phase === 'roundOver') {
        const waitingOnlyOffline = this.seats.every((st, i) => st.isBot || this.ready.has(i) || !st.connected);
        if (waitingOnlyOffline && this.seats.some((st) => !st.isBot && st.connected)) {
          this.timer = setTimeout(() => this.checkReady(), 300);
        }
      }
      return;
    }
    const i = s.current;
    const seat = this.seats[i];
    const la = s.lastAction;
    const extra = la?.coupFourre ? CF_EXTRA_DELAY : 0;
    if (seat.isBot) {
      const range = s.phase === 'captcha' ? BOT_CAPTCHA_DELAY : s.mustDraw ? BOT_DRAW_DELAY : BOT_DELAY;
      const d = (range[0] + Math.random() * (range[1] - range[0]) + extra) * this.speed;
      this.timer = setTimeout(() => this.autoplay(i, seat.level || 'normal'), d);
      return;
    }
    if (!seat.connected) {
      const since = this.disconnectedAt.get(i) || Date.now();
      const wait = Math.max(1200, DISCONNECT_GRACE - (Date.now() - since));
      this.timer = setTimeout(() => this.autoplay(i, 'normal'), wait);
      return;
    }
    const tt = this.settings.turnTimer;
    if (tt > 0) {
      const ms = tt * 1000 + extra;
      this.deadline = Date.now() + ms;
      this.timer = setTimeout(() => this.autoplay(i, 'normal', true), ms);
    }
  }

  /** Joue à la place du siège `i` : robot, humain absent ou chrono écoulé. */
  autoplay(i, level, timedOut = false) {
    const s = this.state;
    if (s.current !== i) return;
    let res = { ok: true };
    if (s.phase === 'extension') res = decideExtension(s, i, timedOut ? false : chooseExtension(s, i, level));
    else if (s.phase === 'captcha') res = applyAction(s, i, { type: 'captcha', picks: timedOut ? [] : solveCaptcha(s, level) });
    else if (s.phase === 'play' && s.mustDraw && this.seats[i].isBot) res = applyAction(s, i, { type: 'draw' });
    else if (s.phase === 'play') {
      if (s.mustDraw) applyAction(s, i, { type: 'draw' }); // humain absent : pioche et coup d'un seul geste
      res = applyAction(s, i, chooseAction(s, i, level));
    } else return;
    if (!res.ok) return;
    if (timedOut) this.send(i, { t: 'toast', message: 'Temps écoulé : un robot a joué pour vous.' });
    this.afterMove();
  }
}
