// Serveur 1024 Bytes : sert le client statique et héberge les parties en ligne (WebSocket).
//   PORT=8080 node server.js

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { GameHost } from './public/js/host.js';
import { BOT_NAMES } from './public/js/bot.js';
import { botAvatar } from './public/js/personas.js';

const PORT = Number(process.env.PORT) || Number(process.argv[2]) || 8080; // node server.js [port]
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const MAX_SEATS = 4;
const ROOM_TTL = 30 * 60 * 1000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

// ------------------------------------------------------------------ HTTP statique

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; } // adresse mal formée
  if (p === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) {
      // Toute adresse inconnue renvoie index.html
      fs.readFile(path.join(ROOT, 'index.html'), (e2, html) => {
        if (e2) { res.writeHead(404); res.end('Not found'); return; }
        res.writeHead(200, { 'content-type': MIME['.html'] });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(data);
  });
});

// ------------------------------------------------------------------ Salons

/** @type {Map<string, Room>} */
const rooms = new Map();
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
}

const shortId = () => crypto.randomBytes(4).toString('hex');
const clean = (s, max = 16) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max);

class Room {
  constructor(code) {
    this.code = code;
    /** @type {{id:string, clientId?:string, name:string, isBot:boolean, level?:string, avatar:string, ws?:any, connected:boolean}[]} */
    this.seats = [];
    this.hostId = null;
    this.settings = {
      targetScore: 5000, target: 0, turnTimer: 60, botLevel: 'normal',
      payloads: true, events: true, hacker: false, commentary: true, hotline: true, bonding: true, contracts: true, copilot: true,
    };
    this.status = 'lobby';
    this.game = null;
    this.touched = Date.now();
  }

  seatOf(clientId) {
    return this.seats.findIndex((s) => s.clientId === clientId);
  }

  addHuman(clientId, name, avatar, ws) {
    const seat = { id: shortId(), clientId, name, avatar, isBot: false, ws, connected: true };
    this.seats.push(seat);
    if (!this.hostId) this.hostId = seat.id;
    return seat;
  }

  addBot(level = 'normal') {
    if (this.seats.length >= MAX_SEATS) return;
    const used = new Set(this.seats.map((s) => s.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    const name = free[crypto.randomInt(free.length)];
    this.seats.push({ id: shortId(), name, isBot: true, level, avatar: botAvatar(name), connected: true });
  }

  publicInfo() {
    return {
      code: this.code,
      hostId: this.hostId,
      status: this.status,
      settings: this.settings,
      maxSeats: MAX_SEATS,
      seats: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.isBot, level: s.level, avatar: s.avatar, connected: s.connected })),
    };
  }

  broadcastRoom() {
    this.seats.forEach((s) => {
      if (s.ws) send(s.ws, { t: 'room', room: this.publicInfo(), you: s.id });
    });
  }

  start() {
    if (this.seats.length < 2) return 'Il faut au moins 2 joueurs (ajoutez un robot !).';
    this.game?.destroy();
    this.status = 'playing';
    this.game = new GameHost({
      seats: this.seats.map((s) => ({ id: s.id, name: s.name, isBot: s.isBot, level: s.level, avatar: s.avatar })),
      settings: this.settings,
      send: (i, msg) => { const ws = this.seats[i]?.ws; if (ws) send(ws, msg); },
    });
    this.seats.forEach((s, i) => { if (!s.isBot && !s.connected) this.game.setConnected(i, false); });
    this.broadcastRoom();
    this.game.start();
    return null;
  }

  backToLobby() {
    this.game?.destroy();
    this.game = null;
    this.status = 'lobby';
    // retire les humains partis
    this.seats = this.seats.filter((s) => s.isBot || s.connected);
    if (!this.seats.some((s) => s.id === this.hostId)) this.hostId = this.seats.find((s) => !s.isBot)?.id ?? null;
    this.broadcastRoom();
  }
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

// ------------------------------------------------------------------ WebSocket

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  /** @type {Room|null} */
  let room = null;
  let clientId = null;

  const mySeat = () => (room ? room.seatOf(clientId) : -1);
  const fail = (message) => send(ws, { t: 'error', message });

  function attach(r, name, avatar) {
    room = r;
    let i = r.seatOf(clientId);
    if (i >= 0) {
      const seat = r.seats[i];
      if (seat.ws && seat.ws !== ws) { send(seat.ws, { t: 'kicked', message: 'Connexion ouverte dans un autre onglet.' }); seat.ws.close(); }
      seat.ws = ws;
      seat.connected = true;
      if (name) seat.name = name;
      r.game?.setConnected(i, true);
    } else {
      if (r.status !== 'lobby') return fail('Partie déjà commencée.');
      if (r.seats.length >= MAX_SEATS) {
        const bot = r.seats.findIndex((s) => s.isBot);
        if (bot < 0) return fail('Salon complet.');
        r.seats.splice(bot, 1); // un humain remplace un robot
      }
      r.addHuman(clientId, name || 'Anonyme', avatar || 'user0', ws);
    }
    r.touched = Date.now();
    r.broadcastRoom();
    if (r.game) r.game.push();
  }

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;

    if (msg.t === 'hello') {
      clientId = clean(msg.clientId, 64) || crypto.randomUUID();
      // Reconnexion automatique à un salon existant
      const code = clean(msg.code, 4).toUpperCase();
      const r = rooms.get(code);
      if (r && r.seatOf(clientId) >= 0) attach(r, null);
      else send(ws, { t: 'welcome' });
      return;
    }
    if (!clientId) return;
    if (room) room.touched = Date.now();

    switch (msg.t) {
      case 'create': {
        if (room) leave();
        const r = new Room(newCode());
        rooms.set(r.code, r);
        if (msg.settings) applySettings(r, msg.settings);
        attach(r, clean(msg.name) || 'Hôte', clean(msg.avatar, 12));
        r.addBot(r.settings.botLevel);
        r.broadcastRoom();
        return;
      }
      case 'join': {
        const r = rooms.get(clean(msg.code, 4).toUpperCase());
        if (!r) return fail('Salon introuvable. Vérifiez le code.');
        if (room && room !== r) leave();
        attach(r, clean(msg.name) || 'Joueur', clean(msg.avatar, 12));
        return;
      }
      case 'leave':
        leave();
        send(ws, { t: 'left' });
        return;
    }

    if (!room) return;
    const i = mySeat();
    if (i < 0) return;
    const isHost = room.seats[i].id === room.hostId;

    switch (msg.t) {
      case 'profile': {
        const seat = room.seats[i];
        if (msg.name) seat.name = clean(msg.name) || seat.name;
        if (msg.avatar) seat.avatar = clean(msg.avatar, 12);
        room.broadcastRoom();
        return;
      }
      case 'addBot':
        if (!isHost || room.status !== 'lobby') return;
        room.addBot(['easy', 'normal', 'hard'].includes(msg.level) ? msg.level : room.settings.botLevel);
        room.broadcastRoom();
        return;
      case 'setBotLevel': {
        if (!isHost || room.status !== 'lobby') return;
        const s = room.seats.find((x) => x.id === msg.seatId && x.isBot);
        if (s && ['easy', 'normal', 'hard'].includes(msg.level)) s.level = msg.level;
        room.broadcastRoom();
        return;
      }
      case 'removeSeat': {
        if (!isHost || room.status !== 'lobby') return;
        const k = room.seats.findIndex((x) => x.id === msg.seatId);
        if (k < 0 || room.seats[k].id === room.hostId) return;
        const [gone] = room.seats.splice(k, 1);
        if (gone.ws) { send(gone.ws, { t: 'kicked', message: 'L’hôte vous a retiré du salon.' }); }
        room.broadcastRoom();
        return;
      }
      case 'settings':
        if (!isHost || room.status !== 'lobby') return;
        applySettings(room, msg.settings || {});
        room.broadcastRoom();
        return;
      case 'start': {
        if (!isHost || room.status !== 'lobby') return;
        const err = room.start();
        if (err) fail(err);
        return;
      }
      case 'lobby':
        if (!isHost || room.status !== 'playing') return;
        if (room.game?.state?.phase !== 'matchOver') return;
        room.backToLobby();
        return;
      case 'action': case 'extension': case 'ready': case 'emote': case 'advice':
        room.game?.handle(i, msg);
        return;
    }
  });

  function leave() {
    if (!room) return;
    const r = room;
    const i = mySeat();
    room = null;
    if (i < 0) return;
    if (r.status === 'lobby') {
      r.seats.splice(i, 1);
      if (!r.seats.some((s) => s.id === r.hostId)) r.hostId = r.seats.find((s) => !s.isBot)?.id ?? null;
    } else {
      // en partie : un robot joue à sa place
      r.seats[i].connected = false;
      r.seats[i].ws = null;
      r.seats[i].clientId = null;
      r.game?.setConnected(i, false);
    }
    cleanupRoom(r);
    r.broadcastRoom();
  }

  ws.on('close', () => {
    if (!room) return;
    const i = mySeat();
    if (i < 0) return;
    const seat = room.seats[i];
    if (seat.ws !== ws) return;
    seat.ws = null;
    seat.connected = false;
    room.game?.setConnected(i, false);
    room.broadcastRoom();
    cleanupRoom(room);
  });
});

function applySettings(room, s) {
  const st = room.settings;
  if ([0, 2500, 5000].includes(s.targetScore)) st.targetScore = s.targetScore;
  if ([0, 512, 768, 1024].includes(s.target)) st.target = s.target;
  if ([0, 30, 60, 90].includes(s.turnTimer)) st.turnTimer = s.turnTimer;
  if (['easy', 'normal', 'hard'].includes(s.botLevel)) st.botLevel = s.botLevel;
  for (const k of ['payloads', 'events', 'hacker', 'commentary', 'hotline', 'bonding', 'contracts', 'copilot']) if (typeof s[k] === 'boolean') st[k] = s[k];
}

function cleanupRoom(r) {
  if (!r.seats.some((s) => !s.isBot && s.connected)) {
    r.emptySince = r.emptySince || Date.now();
  } else r.emptySince = null;
}

// Ping / nettoyage
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [code, r] of rooms) {
    const empty = !r.seats.some((s) => !s.isBot && s.connected);
    if ((empty && now - r.touched > 5 * 60 * 1000) || now - r.touched > ROOM_TTL * 4) {
      r.game?.destroy();
      rooms.delete(code);
    }
  }
}, 30000);

server.listen(PORT, () => {
  console.log(`\n  1024 Bytes en ligne → http://localhost:${PORT}\n`);
});
