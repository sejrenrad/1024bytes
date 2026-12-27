// Prend les images du site et des README dans le vrai jeu : screenshots/*.webp. Le workflow le fait à chaque envoi.
//   node tools/screenshots.mjs        (CHROME=/chemin/vers/chrome pour choisir le navigateur)
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { WebSocket } from 'ws';
import { CARD_TYPES } from '../public/js/cards.js';
import { createMatch } from '../public/js/engine.js';

const PORT = 8123;
const OUT = new URL('../screenshots/', import.meta.url);
const WIDE = { width: 1360, height: 800, deviceScaleFactor: 1, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 1.4, mobile: true };
const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

// ------------------------------------------------------------------ des parties en cours, montées à la main

const me = { name: 'ada42', avatar: 'user5' };
const bots = [{ name: 'HAL 9000', level: 'normal' }, { name: 'Clippy', level: 'normal' }];
const settings = { targetScore: 5000, target: 0, pace: 1, bonding: true, contracts: true, events: true, hotline: true, payloads: true, reconnect: true, overflow: true, hacker: true, commentary: true };

/** Sauvegarde d'une partie solo au milieu d'une manche, telle que le jeu l'écrit. `change` retouche l'état. */
function save(change = () => {}) {
  let id = 0;
  const mk = (type) => ({ id: `s${id++}`, type });
  const lay = (types) => types.map((t) => ({ ...mk(t), v: CARD_TYPES[t].value }));
  const state = createMatch({ players: [{ id: 'me', ...me }, ...bots.map((b, i) => ({ id: `bot${i}`, name: b.name, isBot: true, difficulty: b.level, avatar: `bot${i}` }))], seed: 1024, ...settings, target: undefined });
  const [a, hal, clippy] = state.players;
  Object.assign(state, { current: 0, phase: 'play', mustDraw: false, drew: true, nextEventAt: 1e9 });
  Object.assign(a, { file: 'virus', battle: [mk('allow')], dist: lay(['d128', 'd64', 'd128', 'd256']), safeties: [{ ...mk('ups'), cf: true }], hand: ['deny', 'd64', 'd64', 'd128', 'mesh', 'phishing', 'backup'].map(mk) });
  Object.assign(hal, { file: 'cat', battle: [mk('allow')], dist: lay(['d128', 'd32', 'd128']), safeties: [mk('standby')] });
  Object.assign(clippy, { file: 'tetris', battle: [mk('allow'), mk('digger')], dist: lay(['d64', 'd128', 'd64', 'd256']) });
  state.contracts = ['belts', 'powers'].map((c) => ({ id: c, by: null }));
  state.discard.push(mk('crash'));
  change(state, { mk, lay });
  return JSON.stringify({ version: 4, me, bots, settings, speed: 1, state });
}
const captcha = (state) => {
  const tiles = ['mouse', 'cat', 'floppy', 'server', 'cat', 'toaster', 'cat', 'bsod', 'mouse'];
  Object.assign(state, { phase: 'captcha', captcha: { seat: 0, by: 1, kind: 'cat', tiles } });
};
const lastCard = (state, { mk, lay }) => {
  state.players[0].dist = lay(['d256', 'd256', 'd128', 'd128', 'd64', 'd64', 'd64']);
  state.players[0].hand = ['d64', 'd32', 'deny'].map(mk);
};

// ------------------------------------------------------------------ les images

const resume = "document.querySelector('#btnResume').click()";
const pick = (type) => `(async () => { const { S } = await import('/js/ui/state.js'); const { select } = await import('/js/ui/hand.js'); select(S.view.hand.find((c) => c.type === '${type}').id); })()`;
const SHOTS = [
  { name: 'table', size: WIDE, save: save(), steps: [resume, 3200, pick('d64'), 700] },
  { name: 'phone-home', size: PHONE, steps: [] },
  { name: 'phone-table', size: PHONE, save: save(), steps: [resume, 3200, pick('deny'), 700] },
  { name: 'phone-captcha', size: PHONE, save: save(captcha), steps: [resume, 3200] },
  { name: 'phone-file', size: PHONE, save: save(lastCard), steps: [resume, 3200, pick('d64'), 500, "document.querySelector('#dash [data-act=play]').click()", 6500] },
];

// ------------------------------------------------------------------ le navigateur, piloté par le protocole DevTools

const CHROME = process.env.CHROME || ['google-chrome', 'chromium', 'chromium-browser'].find((name) => { try { execFileSync('which', [name]); return true; } catch { return false; } });
if (!CHROME) throw new Error('Chrome ou Chromium introuvable : indiquez son chemin dans CHROME.');

const server = spawn(process.execPath, [new URL('../server.js', import.meta.url).pathname, String(PORT)], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  const address = await new Promise((found, failed) => {
    let text = '';
    chrome.stderr.on('data', (d) => { text += d; const m = /ws:\/\/\S+/.exec(text); if (m) found(m[0]); });
    chrome.on('exit', () => failed(new Error(`Le navigateur s'est arrêté : ${text.slice(-300)}`)));
  });
  const ws = new WebSocket(address);
  await new Promise((open) => { ws.on('open', open); });
  const waiting = new Map();
  let last = 0;
  const errors = [];
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.id) { const { done, failed } = waiting.get(m.id); waiting.delete(m.id); if (m.error) failed(new Error(m.error.message)); else done(m.result); }
  });
  const call = (method, params = {}, sessionId = undefined) => new Promise((done, failed) => { last += 1; waiting.set(last, { done, failed }); ws.send(JSON.stringify({ id: last, method, params, sessionId })); });

  mkdirSync(OUT, { recursive: true });
  await Promise.all(SHOTS.map(async (shot) => {
    const { browserContextId } = await call('Target.createBrowserContext');
    const { targetId } = await call('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const tab = (method, params) => call(method, params, sessionId);
    const run = async (expression) => { const r = await tab('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${shot.name} : ${expression}\n${r.exceptionDetails.exception?.description}`); return r.result.value; };
    await tab('Page.enable'); await tab('Runtime.enable');
    await tab('Emulation.setDeviceMetricsOverride', shot.size);
    const store = { '1024.name': JSON.stringify(me.name), '1024.avatar': JSON.stringify(me.avatar), '1024.muted': '1', ...(shot.save && { '1024.game': shot.save }) };
    await tab('Page.addScriptToEvaluateOnNewDocument', { source: `for (const [k, v] of Object.entries(${JSON.stringify(store)})) localStorage.setItem(k, v);` });
    for (let tries = 0; tries < 40; tries++) { const { errorText } = await tab('Page.navigate', { url: `http://localhost:${PORT}/` }); if (!errorText) break; await sleep(150); }
    await run("new Promise((ok) => { const t = setInterval(() => { if (document.querySelector('#btnSolo')?.textContent) { clearInterval(t); document.fonts.ready.then(ok); } }, 50); }).then(() => 1)");
    await sleep(1800);
    for (const step of shot.steps) { if (typeof step === 'number') await sleep(step); else await run(step); }
    await run('document.activeElement?.blur()'); await sleep(200);
    const { data } = await tab('Page.captureScreenshot', { format: 'webp', quality: 84 });
    const picture = Buffer.from(data, 'base64');
    if (picture.length < 15000) throw new Error(`${shot.name}.webp est vide ou presque (${picture.length} octets).`);
    writeFileSync(new URL(`${shot.name}.webp`, OUT), picture);
    console.log(`${shot.name}.webp`, `${Math.round(picture.length / 1024)} Ko`);
  }));
  if (errors.length) throw new Error(`Erreurs dans la page :\n${errors.join('\n')}`);
  ws.close();
} finally {
  chrome.removeAllListeners('exit');
  chrome.kill();
  server.kill();
}
