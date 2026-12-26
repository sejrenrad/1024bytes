// Sessions de jeu : même interface pour le solo (tout dans le navigateur) et l'en-ligne (WebSocket).
//   session.on(type, fn)   types : 'state' | 'room' | 'emote' | 'advice' | 'error' | 'toast' | 'net' | 'kicked' | 'left'
//   session.send(msg)      msg.t : 'action' | 'extension' | 'ready' | 'emote' | 'advice' | …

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
const SAVE_VERSION = 3;

// Une partie de la version 2 se reprend : les règles et les identifiants sont les mêmes. Seuls changent
// les images du Captcha, les mots du journal et le nom des contrats dans le relevé.
const V2_TILES = { light: 'floppy', borne: 'mouse', digger: 'cat', cone: 'toaster', hydrant: 'server', crossing: 'bsod' };
function fromV2(g) {
  const { captcha, roundResult } = g.state;
  g.state.log = [];
  if (captcha) { captcha.kind = V2_TILES[captcha.kind]; captcha.tiles = captcha.tiles.map((k) => V2_TILES[k]); }
  for (const l of roundResult?.rows.flatMap((r) => r.lines) || []) {
    const contract = CONTRACTS[l.key.split(':')[1]];
    if (contract) l.label = `Contrat : ${contract.name}`;
  }
  return { ...g, version: SAVE_VERSION };
}

/** Partie solo en cours, ou null. @returns {{me:object, bots:object[], settings:object, speed:number, state:object}|null} */
export function savedGame() {
  try {
    const g = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!Array.isArray(g?.state?.players) || !Array.isArray(g.state.deck)) return null;
    if (g.version === 2) return fromV2(g);
    return g.version === SAVE_VERSION ? g : null;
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

  save() {
    const { state } = this.host;
    if (state.phase === 'matchOver') { forgetGame(); return; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, ...this.setup, state })); } catch { /* stockage indisponible */ }
  }

  start() { this.host.start(); }
  resume(state) { this.host.resume(state); }
  send(msg) { this.host.handle(0, msg); }
  leave() { this.host.destroy(); }
  restart() { this.host.destroy(); this.host.start(); }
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

export class RemoteSession extends Emitter {
  constructor() {
    super();
    this.online = true;
    this.ws = null;
    this.queue = [];
    this.code = null;
    this.closed = false;
    this.retry = 0;
    try { this.code = sessionStorage.getItem('1024.room'); } catch { /* ignore */ }
  }

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    this.emit('net', { status: 'connecting' });
    ws.onopen = () => {
      this.retry = 0;
      ws.send(JSON.stringify({ t: 'hello', clientId: clientId(), code: this.code }));
      this.emit('net', { status: 'online' });
      const q = this.queue.splice(0);
      q.forEach((m) => ws.send(JSON.stringify(m)));
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      if (msg.t === 'room') {
        this.code = msg.room.code;
        try { sessionStorage.setItem('1024.room', this.code); } catch { /* ignore */ }
      }
      if (msg.t === 'left' || msg.t === 'kicked') this.forget();
      this.emit(msg.t, msg);
    };
    ws.onclose = () => {
      if (this.closed) return;
      this.emit('net', { status: 'offline' });
      const delay = Math.min(8000, 500 * 2 ** this.retry++);
      setTimeout(() => !this.closed && this.connect(), delay);
    };
    ws.onerror = () => { /* onclose suit */ };
  }

  forget() {
    this.code = null;
    try { sessionStorage.removeItem('1024.room'); } catch { /* ignore */ }
  }

  send(msg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg));
    else this.queue.push(msg);
  }

  leave() {
    this.send({ t: 'leave' });
    this.forget();
    this.closed = true;
    setTimeout(() => this.ws?.close(), 150);
  }
}

export function hasPendingRoom() {
  try { return !!sessionStorage.getItem('1024.room'); } catch { return false; }
}
