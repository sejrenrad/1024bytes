// Sessions de jeu : même interface pour le solo (tout dans le navigateur) et l'en-ligne (WebSocket).
//   session.on(type, fn)   types : 'state' | 'room' | 'emote' | 'error' | 'toast' | 'net' | 'kicked' | 'left'
//   session.send(msg)      msg.t : 'action' | 'extension' | 'ready' | 'emote' | …

import { CARD_TYPES } from './cards.js';
import { CONTRACTS } from './contracts.js';
import { GameHost } from './host.js';
import { botAvatar } from './personas.js';

class Emitter {
  constructor() { this.handlers = {}; }
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return this; }
  emit(type, payload) { (this.handlers[type] || []).forEach((fn) => fn(payload)); }
}

// Une partie solo est sauvegardée après chaque coup : fermer la page ne la fait pas perdre.
const SAVE_KEY = '1024.game';
const SAVE_VERSION = 4;

// Une partie d'une version précédente se reprend avec ses règles : on complète seulement ce qui a changé de forme.
const V2_TILES = { light: 'floppy', borne: 'mouse', digger: 'cat', cone: 'toaster', hydrant: 'server', crossing: 'bsod' };
const UPGRADES = {
  /** 2 → 3 : images du Captcha, mots du journal et noms des contrats dans le relevé. */
  2: ({ state }) => {
    const { captcha, roundResult } = state;
    state.log = [];
    if (captcha) { captcha.kind = V2_TILES[captcha.kind]; captcha.tiles = captcha.tiles.map((k) => V2_TILES[k]); }
    for (const l of roundResult?.rows.flatMap((r) => r.lines) || []) {
      const contract = CONTRACTS[l.key.split(':')[1]];
      if (contract) l.label = `Contrat : ${contract.name}`;
    }
  },
  /** 3 → 4 : contrats renouvelés en cours de manche, « Tickets résolus » à la place de « Ticket résolu », et 64 bytes d'avance au lieu de 32. */
  3: ({ state }) => {
    for (const c of state.contracts) if (c.id === 'quickfix') c.id = 'fixes';
    state.filled = state.contracts.filter((c) => c.by != null).map(({ id, by }) => ({ id, by }));
    state.perks = [];
    for (const p of state.players) p.tally = { ...p.tally, fixes: 0, exact: false };
    for (const [i, perk] of Object.entries(state.pendingPerks || {})) if (perk === 'bytes32') state.pendingPerks[i] = 'bytes';
  },
};

/** Une sauvegarde abîmée ne doit ni ouvrir une partie vide, ni bloquer l'accueil. */
function sane({ me, bots, settings, state }) {
  const cards = (list) => list.every((c) => CARD_TYPES[c.type]);
  return !!me.name && !!settings && !!state.config && state.players.length === bots.length + 1
    && cards(state.deck) && cards(state.discard) && state.contracts.every((c) => CONTRACTS[c.id])
    && state.players.every((p) => p.name && p.tally && [p.hand, p.battle, p.speed, p.dist, p.safeties].every(cards));
}

/** Partie solo en cours, ou null. @returns {{me:object, bots:object[], settings:object, speed:number, state:object, claimed?:number}|null} */
export function savedGame() {
  try {
    const g = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!g || g.version > SAVE_VERSION) return null;
    for (; g.version < SAVE_VERSION; g.version += 1) UPGRADES[g.version](g);
    return sane(g) ? g : null;
  } catch { return null; }
}
export function forgetGame() { try { localStorage.removeItem(SAVE_KEY); } catch { /* stockage indisponible */ } }

export class LocalSession extends Emitter {
  /**
   * @param {{name:string, avatar:string}} me
   * @param {{name:string, level:string}[]} bots adversaires choisis
   * @param {object} settings
   */
  constructor(me, bots, settings, speed = 1) {
    super();
    this.online = false;
    this.setup = { me: { name: me.name, avatar: me.avatar }, bots: bots.map((b) => ({ ...b })), settings, speed };
    const seats = [
      { id: 'me', name: me.name, isBot: false, avatar: me.avatar },
      ...bots.map((b, i) => ({ id: `bot${i}`, name: b.name, isBot: true, level: b.level, avatar: botAvatar(b.name) })),
    ];
    this.host = new GameHost({
      seats,
      settings: { ...settings, turnTimer: 0 },
      send: (i, msg) => {
        if (i !== 0) return;
        if (msg.t === 'state') this.save();
        queueMicrotask(() => this.emit(msg.t, msg));
      },
      speed,
    });
  }

  /** Vrai tant que le navigateur accepte d'enregistrer la partie. */
  saved = true;

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, ...this.setup, state: this.host.state }));
      this.saved = true;
    } catch {
      if (this.saved) queueMicrotask(() => this.emit('error', { message: 'Votre navigateur n’enregistre pas la partie : si vous fermez la page, elle sera perdue.' }));
      this.saved = false;
    }
  }

  /** Le fichier de cette manche est rangé dans la collection : une page rechargée ne le comptera pas deux fois. */
  claim(round) { this.setup.claimed = round; this.save(); }

  start() { this.host.start(); }
  resume(state, claimed) { this.setup.claimed = claimed; this.host.resume(state); }
  send(msg) { this.host.handle(0, msg); }
  pause(on) { this.host.setPaused(on); }
  leave() { this.host.destroy(); }
  restart() { this.host.destroy(); this.setup.claimed = undefined; this.host.start(); }
}

function clientId() {
  let id = null;
  try { id = localStorage.getItem('1024.clientId'); } catch { /* ignore */ }
  if (!id) {
    id = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now());
    try { localStorage.setItem('1024.clientId', id); } catch { /* ignore */ }
  }
  return id;
}

const ROOM_KEY = '1024.room';
const BEAT = 6000;                     // un signe de vie toutes les 6 s
const ROOM_AGE = 2 * 60 * 60 * 1000;   // le serveur ne garde pas un salon plus longtemps
const ENTRY = ['create', 'join'];      // seuls messages qui attendent la connexion

/** Salon de cet onglet : on y revient tout seul après un rechargement. */
export const hasPendingRoom = () => { try { return !!sessionStorage.getItem(ROOM_KEY); } catch { return false; } };
/** Le serveur nous a refusé l'entrée de ce salon : ne plus le proposer. */
export function forgetRoom(code) {
  try { if (lastRoom() === code) localStorage.removeItem('1024.lastRoom'); } catch { /* ignore */ }
}
/** Dernier salon où l'on jouait, si l'onglet a été fermé sans le quitter : l'accueil propose d'y revenir. */
export function lastRoom() {
  try {
    const { code, at } = JSON.parse(localStorage.getItem('1024.lastRoom'));
    return Date.now() - at < ROOM_AGE ? code : null;
  } catch { return null; }
}

export class RemoteSession extends Emitter {
  constructor() {
    super();
    this.online = true;
    this.ws = null;
    this.queue = [];
    this.code = null;
    this.closed = false;
    this.retry = 0;
    this.waiting = false; // un signe de vie est resté sans réponse
    this.pulse = setInterval(() => this.beat(), BEAT);
    this.events = new AbortController();
    addEventListener('offline', () => this.lost(this.ws), { signal: this.events.signal });
    addEventListener('online', () => { if (!this.ws) this.connect(); }, { signal: this.events.signal });
    try { this.code = sessionStorage.getItem(ROOM_KEY); } catch { /* ignore */ }
  }

  connect() {
    if (this.closed) return;
    clearTimeout(this.again);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    this.waiting = false;
    this.emit('net', { status: 'connecting' });
    ws.onopen = () => {
      this.retry = 0;
      ws.send(JSON.stringify({ t: 'hello', clientId: clientId(), code: this.code }));
      this.emit('net', { status: 'online' });
      const q = this.queue.splice(0);
      q.forEach((m) => ws.send(JSON.stringify(m)));
    };
    ws.onmessage = (ev) => {
      this.waiting = false;
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.t === 'pong') return;
      if (msg.t === 'room') {
        this.code = msg.room.code;
        this.playing = msg.room.status === 'playing';
        try {
          sessionStorage.setItem(ROOM_KEY, this.code);
          localStorage.setItem('1024.lastRoom', JSON.stringify({ code: this.code, at: Date.now() }));
        } catch { /* ignore */ }
      }
      if (msg.t === 'left' || msg.t === 'kicked') this.forget();
      this.emit(msg.t, msg);
    };
    ws.onclose = () => this.lost(ws);
  }

  /** Un réseau coupé ne prévient pas : sans réponse au signe de vie précédent, la connexion est morte. */
  beat() {
    if (this.ws?.readyState !== 1) return;
    if (this.waiting) { this.lost(this.ws); return; }
    this.waiting = true;
    this.ws.send('{"t":"ping"}');
  }

  lost(ws) {
    if (this.closed || !ws || ws !== this.ws) return;
    this.ws = null;
    ws.onclose = null; ws.onmessage = null; ws.onopen = null;
    ws.close();
    this.emit('net', { status: 'offline' });
    this.again = setTimeout(() => this.connect(), Math.min(8000, 500 * 2 ** this.retry++));
  }

  forget() {
    this.code = null;
    try { sessionStorage.removeItem(ROOM_KEY); localStorage.removeItem('1024.lastRoom'); } catch { /* ignore */ }
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
    else if (ENTRY.includes(msg.t)) this.queue.push(msg);
    // Rien d'autre ne se garde pour plus tard : au retour de la connexion, ce ne serait plus le bon tour.
    else if (msg.t !== 'leave') this.emit('error', { message: this.playing ? 'Connexion perdue : ce coup n’est pas parti.' : 'Connexion perdue : rien n’est parti. Réessayez dans un instant.' });
  }

  leave() {
    this.send({ t: 'leave' });
    this.forget();
    this.closed = true;
    clearInterval(this.pulse);
    clearTimeout(this.again);
    this.events.abort();
    setTimeout(() => this.ws?.close(), 150);
  }
}
