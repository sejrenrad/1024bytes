// GameHost : orchestre une partie (robots, chrono, prêt-pour-la-suite, emotes).
// Le même code tourne dans le navigateur (solo) et sur le serveur (en ligne).

import { createMatch, applyAction, decideExtension, nextRound, viewFor, total, goal } from './engine.js';
import { chooseAction, chooseExtension } from './bot.js';
import { personaQuip } from './personas.js';
import { snapshot, comment } from './commentary.js';

const QUIP_COOLDOWN = 3500; // une réplique de robot au plus toutes les 3,5 s

// Rythme des robots : on laisse à l'humain le temps de voir chaque action.
const BOT_DRAW_DELAY = [700, 950];   // début de tour → pioche
const BOT_DELAY = [1300, 1800];      // pioche → carte jouée
const CF_EXTRA_DELAY = 2200;         // après un Hotfix (splash)
const DISCONNECT_GRACE = 15000;

export class GameHost {
  /**
   * @param {object} o
   * @param {{id:string,name:string,isBot:boolean,level?:string,avatar?:string}[]} o.seats
   * @param {{targetScore:number,target?:number,turnTimer?:number}} o.settings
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
    });
    this.memo = {};
    this.lastQuipAt = 0;
    this.prevSnap = snapshot(this.state);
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
        s.log.push({ seq: s.seq, kind: 'comment', text: `🎙 ${line}` });
      }
    }

    // Répliques des robots, selon leur personnalité
    if (la?.type === 'play' && la.card) {
      const cat = la.card.type.startsWith('d') && la.card.type.length <= 4 ? 'distance' : null;
      if (la.coupFourre || la.proxied) this.quip(la.target, 'hotfix', 0.85, 700);
      else if (la.target != null && la.target !== la.by && ['deny', 'throttle', 'blackout', 'crash', 'digger', 'phishing'].includes(la.card.type)) {
        if (!this.quip(la.target, 'attacked', 0.4, 1100)) this.quip(la.by, 'attack', 0.3, 500);
      }
      if (cat) {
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
      view.turnDeadline = this.deadline;
      view.ready = [...this.ready];
      view.seats = this.seats.map((st) => ({ id: st.id, isBot: st.isBot, level: st.level, connected: st.connected }));
      this.send(i, { t: 'state', view });
    });
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
    const s = this.state;
    if (s.phase !== 'play' && s.phase !== 'extension') {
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
      const range = s.mustDraw ? BOT_DRAW_DELAY : BOT_DELAY;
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

  autoplay(i, level, timedOut = false) {
    const s = this.state;
    if (s.current !== i) return;
    if (s.phase === 'extension') {
      decideExtension(s, i, timedOut ? false : chooseExtension(s, i, level));
    } else if (s.phase === 'play' && s.mustDraw) {
      applyAction(s, i, { type: 'draw' });
      // Humain absent / chrono écoulé : on enchaîne directement sur le coup
      if (!this.seats[i].isBot) {
        const r = applyAction(s, i, chooseAction(s, i, level));
        if (!r.ok) return;
        if (timedOut) this.send(i, { t: 'toast', message: 'Temps écoulé : le pilote automatique a joué pour vous.' });
      }
    } else if (s.phase === 'play') {
      const a = chooseAction(s, i, level);
      const r = applyAction(s, i, a);
      if (!r.ok) return;
      if (timedOut) this.send(i, { t: 'toast', message: 'Temps écoulé : le pilote automatique a joué pour vous.' });
    } else return;
    this.afterMove();
  }
}
