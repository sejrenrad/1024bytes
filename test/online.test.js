// Parties en ligne : un vrai serveur, de vrais clients WebSocket.
//   node --test test/online.test.js
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 20000 + Math.floor(Math.random() * 20000);
let server;

before(async () => {
  server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (d) => String(d).includes(String(PORT)) && resolve());
    server.once('exit', (code) => reject(new Error(`Le serveur s'est arrêté (${code})`)));
  });
});
after(() => server.kill());

/** Requête brute : `fetch` normaliserait les chemins tordus avant de les envoyer. */
const get = (p) => new Promise((resolve, reject) => {
  http.get({ port: PORT, path: p }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; }).on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], body }));
  }).on('error', reject);
});

class Client {
  constructor(id, code) {
    this.id = id;
    this.room = null;
    this.view = null;
    this.inbox = [];
    this.waiters = [];
    this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    this.ws.on('open', () => this.send({ t: 'hello', clientId: id, code }));
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw);
      if (msg.t === 'room') { this.room = msg.room; this.you = msg.you; }
      if (msg.t === 'state') this.view = msg.view;
      this.inbox.push(msg);
      this.waiters = this.waiters.filter((w) => !w());
    });
  }
  send(msg) { this.ws.send(JSON.stringify(msg)); }
  /** Attend qu'une condition sur le client soit vraie. */
  until(test, what, ms = 4000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${this.id} attend toujours : ${what}`)), ms);
      const check = () => { if (!test(this)) return false; clearTimeout(timer); resolve(this); return true; };
      if (!check()) this.waiters.push(check);
    });
  }
  close() { this.ws.close(); }
}

/** Un coup honnête, choisi uniquement à partir de ce que le client voit. */
function move(v) {
  if (v.phase === 'extension') return { t: 'extension', extend: false };
  if (v.phase === 'captcha') return { t: 'action', action: { type: 'captcha', picks: v.captcha.tiles.flatMap((k, i) => (k === v.captcha.kind ? [i] : [])) } };
  if (v.mustDraw) return { t: 'action', action: { type: 'draw' } };
  const playable = v.hand.filter((c) => c.targets.length);
  const c = playable.find((x) => x.gain) || playable[0];
  if (!c) return { t: 'action', action: { type: 'discard', cardId: v.hand[0].id } };
  return { t: 'action', action: { type: 'play', cardId: c.id, target: c.targets[0], ...(c.pair ? { pairId: c.pair } : {}) } };
}

async function lobby(settings) {
  const host = new Client(`hote-${Math.random()}`);
  await host.until((c) => c.inbox.some((m) => m.t === 'welcome'), 'bienvenue');
  host.send({ t: 'create', name: 'Hôte', avatar: 'user1', settings });
  await host.until((c) => c.room?.seats.length === 2, 'salon avec un robot');
  const guest = new Client(`invite-${Math.random()}`);
  await guest.until((c) => c.inbox.some((m) => m.t === 'welcome'), 'bienvenue');
  guest.send({ t: 'join', code: host.room.code, name: 'Invité', avatar: 'user2' });
  await guest.until((c) => c.room?.seats.length === 3, 'invité assis');
  return { host, guest };
}

test('les fichiers du jeu sont servis avec le bon type', async () => {
  const page = await get('/');
  assert.equal(page.status, 200);
  assert.match(page.body, /1024 Bytes/);
  const linked = [...page.body.matchAll(/(?:href|src)="([^":#]+\.(?:css|js|svg|woff2))"/g)].map((m) => m[1]);
  assert.ok(linked.length >= 3, 'la page charge ses feuilles de style et son script');
  const types = { css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2' };
  for (const file of [...linked, 'print.html']) {
    const res = await get(`/${file.replace(/^\.?\//, '')}`);
    assert.equal(res.status, 200, file);
    assert.ok(res.type.startsWith(types[file.split('.').pop()] || 'text/html'), `${file} : ${res.type}`);
    if (file !== 'print.html') assert.ok(!res.body.startsWith('<!doctype html'), `${file} renvoie la page d'accueil`);
  }
});

test('une adresse mal formée ou hors du dossier public ne casse rien', async () => {
  for (const p of ['/%E0%A4%A', '//']) assert.equal((await get(p)).status, 400, p);
  for (const p of ['/../server.js', '/..%2fserver.js', '/%2e%2e/package.json']) {
    const res = await get(p);
    assert.ok(!res.body.includes('WebSocketServer') && !res.body.includes('"dependencies"'), `${p} sort du dossier public`);
  }
  assert.equal((await get('/healthz')).status, 200, 'le serveur tourne toujours');
});

test('salon : réglages réservés à l’hôte, code inconnu refusé', async () => {
  const { host, guest } = await lobby({ targetScore: 2500, hacker: true, bonding: false, contracts: false, copilot: false });
  assert.deepEqual((({ targetScore, hacker, bonding, contracts, copilot }) => ({ targetScore, hacker, bonding, contracts, copilot }))(host.room.settings),
    { targetScore: 2500, hacker: true, bonding: false, contracts: false, copilot: false });
  guest.send({ t: 'settings', settings: { hacker: false } });
  host.send({ t: 'settings', settings: { bonding: true, targetScore: 123 } });
  await guest.until((c) => c.room.settings.bonding, 'règle rallumée');
  assert.equal(guest.room.settings.hacker, true, 'l’invité ne change pas les règles');
  assert.equal(guest.room.settings.targetScore, 2500, 'une valeur farfelue est ignorée');
  const lost = new Client('perdu');
  await lost.until((c) => c.inbox.some((m) => m.t === 'welcome'), 'bienvenue');
  lost.send({ t: 'join', code: 'ZZZZ', name: 'X' });
  await lost.until((c) => c.inbox.some((m) => m.t === 'error' && /introuvable/.test(m.message)), 'message d’erreur');
  [host, guest, lost].forEach((c) => c.close());
});

test('une manche entière à deux, avec coupure et reconnexion', async () => {
  const { host, guest } = await lobby({ targetScore: 0, hacker: true, turnTimer: 0 });
  host.send({ t: 'removeSeat', seatId: host.room.seats.find((s) => s.isBot).id });
  await host.until((c) => c.room.seats.length === 2, 'robot retiré');
  guest.send({ t: 'start' });
  host.send({ t: 'start' });
  const players = [host, guest];
  await Promise.all(players.map((c) => c.until((x) => x.view, 'première vue')));
  assert.deepEqual(players.map((c) => c.view.you), [0, 1]);

  let moves = 0;
  let cut = false;
  while (players[0].view.phase !== 'matchOver') {
    const v = players[0].view;
    const me = players[v.current];
    // Personne ne reçoit les cartes de l'autre, sauf pendant une fuite de données.
    if (v.activeEvent?.id !== 'leak') assert.equal(players[1 - v.current].view.players[v.current].openHand, undefined);
    const n = v.lastAction?.n ?? 0; // chaque coup accepté porte un numéro
    await me.until((c) => (c.view.lastAction?.n ?? 0) === n, 'dernier coup connu');
    me.send(move(me.view));
    await Promise.all(players.map((c) => c.until((x) => x.view.lastAction?.n > n || x.inbox.at(-1).t === 'error', 'réponse')));
    assert.ok(!me.inbox.some((m) => m.t === 'error'), JSON.stringify(me.inbox.find((m) => m.t === 'error')));
    if (++moves === 20 && !cut) {
      cut = true;
      const before = players[1].view.hand.map((c) => c.id);
      const { id, room } = players[1];
      players[1].close();
      await players[0].until((c) => c.view.players[1].connected === false, 'départ signalé');
      players[1] = new Client(id, room.code);
      await players[1].until((c) => c.view, 'partie retrouvée');
      assert.deepEqual(players[1].view.hand.map((c) => c.id), before, 'la main est intacte');
      await players[0].until((c) => c.view.players[1].connected, 'retour signalé');
    }
    assert.ok(moves < 2000, 'la manche ne finit pas');
  }
  assert.ok(cut, 'la coupure a bien été testée');
  assert.equal(players[0].view.roundResult.rows.length, 2);
  players[0].send({ t: 'lobby' });
  await players[1].until((c) => c.room.status === 'lobby', 'retour au salon');
  players.forEach((c) => c.close());
});

test('un robot joue en ligne, et le conseil n’arrive qu’à son tour', async () => {
  const host = new Client('solo-en-ligne');
  await host.until((c) => c.inbox.some((m) => m.t === 'welcome'), 'bienvenue');
  host.send({ t: 'create', name: 'Hôte', settings: { targetScore: 0, turnTimer: 0 } });
  await host.until((c) => c.room?.seats.length === 2, 'salon');
  host.send({ t: 'start' });
  await host.until((c) => c.view?.current === 0, 'mon tour', 15000);
  host.send({ t: 'action', action: { type: 'draw' } });
  await host.until((c) => c.view.current === 0 && !c.view.mustDraw, 'carte piochée');
  host.send({ t: 'advice' });
  await host.until((c) => c.inbox.some((m) => m.t === 'advice' && m.why), 'conseil', 8000);
  while (host.view.current === 0) { // une botte fait rejouer
    const mark = host.inbox.length;
    host.send(move(host.view));
    await host.until((c) => c.inbox.slice(mark).some((m) => m.t === 'state'), 'réponse');
  }
  const { seq } = host.view;
  await host.until((c) => c.view.current === 0 && c.view.seq > seq, 'le robot a joué', 20000);
  host.close();
});
