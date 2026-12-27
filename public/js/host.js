// GameHost : orchestre une partie (robots, chrono, prêt-pour-la-suite, emotes).
// Le même code tourne dans le navigateur (solo) et sur le serveur (en ligne).

import { createMatch, applyAction, decideExtension, nextRound, viewFor, total, goal } from './engine.js';
import { chooseAction, chooseExtension, solveCaptcha, standIn } from './bot.js';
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
const READY_TIME = 30000;             // en ligne : attente maximale des autres avant la manche suivante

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
    this.turn = null;           // { key, ends } : le chrono suit le tour, quoi qu'il s'y passe
    this.ready = new Set();
    this.readyEnds = null;      // départ automatique de la manche suivante
    this.said = new Set();      // répliques déjà entendues dans ce match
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
      reconnect: st.reconnect !== false,
      overflow: st.overflow !== false,
    });
    this.said.clear();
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

  /** Les robots s'arrêtent pendant que le joueur lit les règles ou les scores (solo). */
  setPaused(on) {
    if (this.paused === on) return;
    this.paused = on;
    if (this.state) this.schedule();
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
        this.readyEnds ||= Date.now() + READY_TIME;
        if (this.allReady()) this.startNextRound(); else this.push();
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

  /** `after` : numéro du coup que la réplique commente. Elle ne s'affiche qu'une fois ce coup montré. */
  emote(seatIdx, text, after = null) {
    if (!text) return;
    this.seats.forEach((_, i) => this.send(i, { t: 'emote', seat: seatIdx, text, ...(after ? { after } : {}) }));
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
      if (la.coupFourre || la.proxied) this.quip(la.target, 'hotfix', 0.85, la.by);
      else if (la.target != null && la.target !== la.by) {
        if (!this.quip(la.target, 'attacked', 0.4, la.by)) this.quip(la.by, 'attack', 0.3, la.target);
      }
      if (CARD_TYPES[la.card.type].cat === 'distance') {
        const rem = goal(s) - total(s.players[la.by]);
        this.memo.botClose ||= {};
        this.memo.panic ||= {};
        if (rem > 0 && rem <= 128 && !this.memo.botClose[la.by]) {
          this.memo.botClose[la.by] = true;
          this.quip(la.by, 'close', 0.6);
        }
        if (rem > 0 && rem <= 64 && !this.memo.panic[la.by]) {
          this.memo.panic[la.by] = true;
          this.quip(this.anyBot(la.by), 'panic', 0.7, la.by);
        }
      }
    }
    if (s.lastEvent && s.lastEvent.seq !== prev?.lastEvent) this.quip(this.anyBot(), 'event', 0.5);

    if (s.phase === 'roundOver' || s.phase === 'matchOver') {
      const w = s.roundResult?.winner;
      if (w != null) this.quip(w, 'win', 0.85, null, true);
      this.ready = new Set(this.seats.map((st, i) => (st.isBot ? i : -1)).filter((i) => i >= 0));
      this.readyEnds = null;
    }
    this.prevSnap = snapshot(s);
    this.push();
  }

  /** Un robot de la table au hasard, sauf `not`. */
  anyBot(not = -1) {
    const bots = this.seats.map((_, i) => i).filter((i) => i !== not && this.seats[i].isBot);
    return bots[Math.floor(Math.random() * bots.length)];
  }

  /** Fait parler un robot, pas trop souvent et sans se répéter. `to` : siège à qui il s'adresse. Renvoie true si la réplique part. */
  quip(i, kind, prob, to = null, force = false) {
    const seat = this.seats[i];
    if (!seat?.isBot || Math.random() > prob) return false;
    const now = Date.now();
    if (!force && now - this.lastQuipAt < QUIP_COOLDOWN * this.speed) return false;
    const text = personaQuip(seat.name, kind, { said: this.said, toHuman: to == null || !this.seats[to].isBot });
    if (!text) return false;
    this.lastQuipAt = now;
    this.said.add(text);
    this.emote(i, text, this.state.lastAction?.n);
    return true;
  }

  /** Tous les joueurs présents ont demandé la suite. */
  allReady() {
    return this.seats.every((st, i) => st.isBot || !st.connected || this.ready.has(i));
  }

  startNextRound() {
    const s = this.state;
    if (s.phase !== 'roundOver') return;
    nextRound(s);
    this.ready.clear();
    this.readyEnds = null;
    this.memo = {};
    this.prevSnap = snapshot(s);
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
      view.startsIn = this.readyEnds ? Math.max(0, this.readyEnds - Date.now()) : null;
      view.seats = this.seats.map((st) => ({ id: st.id, isBot: st.isBot, level: st.level, connected: st.connected }));
      this.send(i, { t: 'state', view });
    });
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
    const s = this.state;
    if (this.paused) return;
    if (!this.seats.some((st) => !st.isBot && st.connected)) { this.turn = null; return; } // plus personne à la table : la partie attend
    if (s.phase === 'roundOver') {
      // La manche suivante part quand tous les présents sont prêts, ou au bout du compte à rebours.
      if (this.allReady()) this.timer = setTimeout(() => this.startNextRound(), 300);
      else if (this.readyEnds) this.timer = setTimeout(() => this.startNextRound(), Math.max(0, this.readyEnds - Date.now()));
      return;
    }
    if (s.phase !== 'play' && s.phase !== 'extension' && s.phase !== 'captcha') return;
    const i = s.current;
    const seat = this.seats[i];
    const extra = s.lastAction?.coupFourre ? CF_EXTRA_DELAY : 0;
    if (seat.isBot) {
      const range = s.phase === 'captcha' ? BOT_CAPTCHA_DELAY : s.mustDraw ? BOT_DRAW_DELAY : BOT_DELAY;
      const d = (range[0] + Math.random() * (range[1] - range[0]) + extra) * this.speed;
      this.timer = setTimeout(() => this.autoplay(i, seat.level || 'normal'), d);
      return;
    }
    // Le chrono appartient au tour : ni une pioche, ni une page rechargée ne le relancent.
    const now = Date.now();
    const key = `${s.round}:${s.turnCount}:${s.phase}`;
    if (this.turn?.key !== key) this.turn = { key, ends: this.settings.turnTimer > 0 ? now + this.settings.turnTimer * 1000 + extra : null };
    const { ends } = this.turn;
    if (!seat.connected) {
      const grace = (this.disconnectedAt.get(i) || now) + DISCONNECT_GRACE;
      this.timer = setTimeout(() => this.autoplay(i, 'normal', 'away'), Math.max(1200, Math.min(grace, ends ?? Infinity) - now));
      return;
    }
    if (ends) {
      this.deadline = ends;
      this.timer = setTimeout(() => this.autoplay(i, 'normal', 'late'), Math.max(0, ends - now));
    }
  }

  /**
   * Joue à la place du siège `i`.
   * @param {'away'|'late'} [why] pour un humain : absent, ou chrono écoulé. Le coup est alors annoncé comme tel à tous.
   */
  autoplay(i, level, why) {
    const s = this.state;
    if (s.current !== i) return;
    const before = s.lastAction;
    let res = { ok: true };
    if (s.phase === 'extension') res = decideExtension(s, i, why ? false : chooseExtension(s, i, level));
    else if (s.phase === 'captcha') res = applyAction(s, i, { type: 'captcha', picks: why === 'late' ? [] : solveCaptcha(s, level) });
    else if (s.phase === 'play' && s.mustDraw && !why) res = applyAction(s, i, { type: 'draw' });
    else if (s.phase === 'play') {
      if (s.mustDraw) applyAction(s, i, { type: 'draw' }); // humain absent : pioche et coup d'un seul geste
      res = applyAction(s, i, why ? standIn(s, i) : chooseAction(s, i, level));
    } else return;
    if (!res.ok) return;
    if (why && s.lastAction !== before) s.lastAction.auto = why;
    if (why === 'late') this.send(i, { t: 'toast', message: 'Temps écoulé : un robot a joué pour vous.' });
    this.afterMove();
  }
}
