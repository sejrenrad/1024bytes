// Sessions de jeu : même interface pour le solo (tout dans le navigateur) et l'en-ligne (WebSocket).
//   session.on(type, fn)   types : 'state' | 'room' | 'emote' | 'error' | 'toast' | 'net' | 'kicked' | 'left'
//   session.send(msg)      msg.t : 'action' | 'extension' | 'ready' | 'emote' | …

import { GameHost } from './host.js';
import { BOT_NAMES } from './bot.js';

class Emitter {
  constructor() { this.handlers = {}; }
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return this; }
  emit(type, payload) { (this.handlers[type] || []).forEach((fn) => fn(payload)); }
}

export class LocalSession extends Emitter {
  /**
   * @param {{name:string, avatar:string}} me
   * @param {string[]} botLevels
   * @param {object} settings
   */
  constructor(me, botLevels, settings, speed = 1) {
    super();
    this.online = false;
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const seats = [
      { id: 'me', name: me.name, isBot: false, avatar: me.avatar },
      ...botLevels.map((level, i) => {
        const name = names[i];
        return { id: `bot${i}`, name, isBot: true, level, avatar: `bot${BOT_NAMES.indexOf(name) % 6}` };
      }),
    ];
    this.host = new GameHost({
      seats,
      settings: { ...settings, turnTimer: 0 },
      send: (i, msg) => { if (i === 0) queueMicrotask(() => this.emit(msg.t, msg)); },
      speed,
    });
  }

  start() { this.host.start(); }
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
