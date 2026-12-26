// 1024 Bytes — application cliente (écrans, table de jeu, interactions, animations).

import { CARD_TYPES, CATEGORY_LABEL, FAMILIES, TARGET } from './cards.js';
import { cardSVG, cardBackSVG, avatarSVG, AVATARS, ICONS } from './art.js';
import { sfx, setMuted, isMuted, unlock } from './audio.js';
import { LocalSession, RemoteSession, hasPendingRoom } from './session.js';
import { BOT_LEVELS } from './bot.js';
import { SCORING } from './engine.js';
import { FILES, PERKS } from './files.js';
import { EVENTS } from './events.js';
import { personaOf } from './personas.js';
import { pixelSVG, fileTitle, perkShort, openFileWindow, addToCollection, collectionHTML, getCollection } from './payload.js';

// ------------------------------------------------------------------ utilitaires

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = matchMedia('(hover: hover)').matches;

const store = {
  get(k, d = null) { try { const v = localStorage.getItem('1024.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('1024.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};

const SAFETY_ORDER = ['root', 'ups', 'standby', 'mesh'];
const SAFETY_SHORT = { root: 'root', ups: 'UPS', standby: 'Standby', mesh: 'Redond.' };
const HAZARD_SHORT = { deny: 'DENY', blackout: 'PANNE', crash: 'CRASH', digger: 'FIBRE COUPÉE', throttle: 'BRIDÉ' };
const DIST_VALUES = [16, 32, 64, 128, 256];
const EMOTES = ['GG', 'Bien joué !', 'Aïe…', 'sudo rm -rf ta-connexion', 'C’est pas un bug, c’est une feature', 'Ça marche sur ma machine 🤷', 'It’s always DNS', 'F', '404 : chance not found', 'Merci pour le patch 🙏', '¯\\_(ツ)_/¯', 'Mise en prod vendredi 17h 🔥'];

const FUN_NAMES = ['root', 'admin', 'guest', 'neo', 'n00b', 'sysop', 'kevin', 'bob-le-dev', 'ada', 'linus', 'grace', 'turing'];

// ------------------------------------------------------------------ état

const profile = {
  name: store.get('name') || `${FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)]}${Math.floor(Math.random() * 90 + 10)}`,
  avatar: store.get('avatar') || AVATARS[Math.floor(Math.random() * AVATARS.length)],
};
const solo = { count: 2, levels: ['normal', 'normal', 'normal'], targetScore: 5000, target: 0, ...store.get('solo', {}) };
if (![1, 2, 3].includes(solo.count)) solo.count = 2;
if (![0, 2500, 5000].includes(solo.targetScore)) solo.targetScore = 5000;
if (![0, 512, 768, 1024].includes(solo.target)) solo.target = 0;
if (![1.5, 1, 0.6].includes(solo.pace)) solo.pace = 1;
solo.opts = { payloads: true, events: true, hacker: false, commentary: true, hotline: true, ...(solo.opts || {}) };

const OPTION_DEFS = [
  ['payloads', '📂 Fichiers & effets', 'Chaque joueur uploade un fichier ; le terminer donne un effet pour la manche suivante.'],
  ['events', '🌐 Événements réseau', 'De temps en temps (tous les 5 à 8 tours de table), un aléa touche toute la table.'],
  ['hacker', '</> Mode Hacker', 'Ajoute 15 cartes spéciales : Proxy, VPN, Phishing, DDoS, Ctrl+Z, Mise à jour.'],
  ['hotline', '☎ Hotline', 'Bloqué ? Appelez le support : une carte au hasard est échangée… si quelqu’un décroche (et ne se plante pas).'],
  ['commentary', '🎙 Commentateur', 'Une voix off commente les temps forts de la partie.'],
];

/** Interrupteurs d'options de partie. */
function toggles(el, opts, onChange, disabled = false) {
  el.innerHTML = OPTION_DEFS.map(([k, label, desc]) =>
    `<button type="button" class="toggle" role="switch" aria-checked="${!!opts[k]}" data-k="${k}" title="${esc(desc)}" ${disabled ? 'disabled' : ''}><i></i><span>${esc(label)}</span></button>`).join('');
  $$('button', el).forEach((b) => { b.onclick = () => { onChange({ ...opts, [b.dataset.k]: !opts[b.dataset.k] }); sfx('select'); }; });
}
solo.levels = [0, 1, 2].map((i) => (BOT_LEVELS[solo.levels?.[i]] ? solo.levels[i] : 'normal'));

let session = null;
let view = null;
let room = null;
let youId = null;
let selected = null;
let screen = 'home';
let seenHand = new Set();
let lastAnimKey = null;
let lastLogSeq = 0;
let modal = null; // { kind, el }
let suppressClick = false;
let pendingResume = false;
let handOrder = []; // ordre d'affichage de ma main (choisi par le joueur)
let profileSynced = false;

// ------------------------------------------------------------------ écrans

function showScreen(name) {
  screen = name;
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  if (name !== 'game') hidePreview();
}

function toast(message, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  $('#toast-root').append(el);
  setTimeout(() => el.remove(), 3300);
}

// ------------------------------------------------------------------ accueil

function initHome() {
  // Séquence de boot
  const lines = [
    '1024-BIOS v4.2  (c) 1954 Dujardin Networks',
    'Memory test ........... 1024 bytes OK',
    'Détection modem 56k ... OK  krrrshhh',
    'Chargement pelleteuse . OK',
    'iptables ............... DENY boredom, ALLOW fun',
    '> ready_',
  ];
  const boot = $('#boot');
  if (reducedMotion) boot.textContent = lines.join('\n');
  else {
    const full = lines.join('\n');
    let i = 0;
    const tick = () => {
      i += 3;
      boot.textContent = full.slice(0, i);
      if (i < full.length) setTimeout(tick, 18);
    };
    setTimeout(tick, 250);
  }

  // Cartes en éventail
  const hero = [['d256', -14], ['deny', -6], ['root', 2], ['crash', 9], ['d128', 16]];
  $('#heroCards').innerHTML = hero.map(([t, r], i) =>
    `<div class="hc" style="left:${i * 17}%; top:${Math.abs(i - 2) * 10}px; transform: rotate(${r}deg); animation-delay:${i * -1.1}s">${cardSVG(t)}</div>`).join('');

  const nameInput = $('#nameInput');
  nameInput.value = profile.name;
  nameInput.addEventListener('input', () => {
    profile.name = nameInput.value.trim().slice(0, 16) || 'Anonyme';
    store.set('name', profile.name);
  });
  renderAvatarPicker();

  $('#btnSolo').onclick = () => { unlock(); $('#homeMenu').classList.add('hidden'); $('#soloPanel').classList.remove('hidden'); renderSoloPanel(); };
  $('#soloBack').onclick = () => { $('#soloPanel').classList.add('hidden'); $('#homeMenu').classList.remove('hidden'); };
  $('#soloStart').onclick = startSolo;
  $('#btnCreate').onclick = () => { unlock(); startOnline({ t: 'create' }); };
  $('#joinForm').onsubmit = (e) => {
    e.preventDefault();
    unlock();
    const code = $('#joinCode').value.trim().toUpperCase();
    if (code.length !== 4) { toast('Le code d’un salon fait 4 caractères.', 'err'); $('#joinCode').focus(); return; }
    startOnline({ t: 'join', code });
  };
  $('#joinCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('#btnRules').onclick = openRules;
  $('#btnColl').onclick = () => {
    const el = openModal('coll', `<button class="icon-btn modal-x" data-x="close" aria-label="Fermer">${ICONS.x}</button><h2>~/Téléchargements</h2>${collectionHTML()}`, { wide: true });
    el.onclick = (e) => { if (e.target.closest('[data-x="close"]')) closeModal(); };
  };
  const syncColl = () => { const n = Object.keys(getCollection()).length; $('#btnColl').innerHTML = `~/Téléchargements <small>(${n}/${Object.keys(FILES).length})</small>`; };
  syncColl();
  window.addEventListener('focus', syncColl);

  const params = new URLSearchParams(location.search);
  const join = params.get('join');
  if (join) {
    $('#joinCode').value = join.toUpperCase().slice(0, 4);
    history.replaceState(null, '', location.pathname);
    toast('Invitation reçue : choisissez votre pseudo puis « Rejoindre ».');
    $('#joinForm button').classList.add('btn-primary');
  }
}

function renderAvatarPicker() {
  $('#avatarPicker').innerHTML = AVATARS.map((a) =>
    `<button type="button" role="radio" aria-checked="${a === profile.avatar}" data-av="${a}" aria-label="Avatar ${a}">${avatarSVG(a)}</button>`).join('');
  $$('#avatarPicker button').forEach((b) => {
    b.onclick = () => { profile.avatar = b.dataset.av; store.set('avatar', profile.avatar); renderAvatarPicker(); sfx('select'); };
  });
}

function seg(el, options, value, onChange, disabled = false) {
  el.innerHTML = options.map(([v, label, sub]) =>
    `<button type="button" role="radio" aria-checked="${v === value}" data-v="${v}" ${disabled ? 'disabled' : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('');
  $$('button', el).forEach((b) => {
    b.onclick = () => { const v = options.find((o) => String(o[0]) === b.dataset.v)[0]; onChange(v); sfx('select'); };
  });
}

const LENGTH_OPTS = [[0, 'Éclair', '1 manche'], [2500, 'Courte', '2500 pts'], [5000, 'Classique', '5000 pts']];
const TARGET_OPTS = [[0, 'Auto'], [512, '512'], [768, '768'], [1024, '1024']];
const TIMER_OPTS = [[0, 'Off'], [30, '30 s'], [60, '60 s'], [90, '90 s']];

function autoTarget(n) { return n <= 3 ? 1024 : 768; }

function renderSoloPanel() {
  seg($('#soloCount'), [[1, '1 robot'], [2, '2 robots'], [3, '3 robots']], solo.count, (v) => { solo.count = v; renderSoloPanel(); });
  $('#soloBots').innerHTML = Array.from({ length: solo.count }, (_, i) => `
    <div class="bot-row"><div class="av">${avatarSVG(`bot${i}`)}</div><span>Robot ${i + 1}</span>
      <select data-i="${i}" aria-label="Niveau du robot ${i + 1}">
        ${Object.entries(BOT_LEVELS).map(([k, l]) => `<option value="${k}" ${solo.levels[i] === k ? 'selected' : ''}>${l.label}</option>`).join('')}
      </select></div>`).join('');
  $$('#soloBots select').forEach((s) => { s.onchange = () => { solo.levels[Number(s.dataset.i)] = s.value; store.set('solo', solo); }; });
  seg($('#soloLength'), LENGTH_OPTS, solo.targetScore, (v) => { solo.targetScore = v; renderSoloPanel(); });
  seg($('#soloTarget'), TARGET_OPTS, solo.target, (v) => { solo.target = v; renderSoloPanel(); });
  seg($('#soloPace'), [[1.5, 'Posé'], [1, 'Normal'], [0.6, 'Rapide']], solo.pace, (v) => { solo.pace = v; renderSoloPanel(); });
  seg($('#soloDraw'), [[false, 'Manuelle'], [true, 'Automatique']], autoDraw(), (v) => { store.set('autoDraw', v); renderSoloPanel(); });
  toggles($('#soloOpts'), solo.opts, (o) => { solo.opts = o; renderSoloPanel(); });
  const n = solo.count + 1;
  const eff = solo.target || autoTarget(n);
  $('#soloTargetHint').textContent = solo.target
    ? `Objectif fixé à ${eff} bytes.`
    : `À ${n} joueurs : ${eff} bytes${eff < TARGET ? `, avec « Allonge » possible jusqu’à ${TARGET}` : ''}.`;
  store.set('solo', solo);
}

// ------------------------------------------------------------------ sessions

function bindSession(s) {
  s.on('state', (m) => onState(m.view));
  s.on('room', (m) => onRoom(m.room, m.you));
  s.on('emote', (m) => showEmote(m.seat, m.text));
  s.on('error', (m) => { toast(m.message, 'err'); sfx('error'); });
  s.on('toast', (m) => toast(m.message));
  s.on('welcome', () => {
    if (pendingResume) { pendingResume = false; session?.forget?.(); }
  });
  s.on('kicked', (m) => { toast(m.message || 'Déconnecté.', 'err'); goHome(); });
  s.on('net', (m) => {
    const el = $('#netStatus');
    if (!el) return;
    el.hidden = m.status === 'online';
    el.textContent = m.status === 'offline' ? 'hors ligne — reconnexion…' : 'connexion…';
  });
}

function resetGameState() {
  view = null;
  room = null;
  selected = null;
  seenHand = new Set();
  handOrder = [];
  stateQueue.length = 0;
  lastPlay = null;
  lastComment = null;
  lastAnimKey = null;
  lastLogSeq = 0;
  closeModal();
  $('#log').innerHTML = '';
}

function startSolo() {
  unlock();
  resetGameState();
  session?.leave();
  const levels = solo.levels.slice(0, solo.count);
  const speed = (Number(new URLSearchParams(location.search).get('speed')) || 1) * solo.pace; // debug : ?speed=0.1 accélère les robots
  session = new LocalSession({ name: profile.name, avatar: profile.avatar }, levels, { targetScore: solo.targetScore, target: solo.target, ...solo.opts }, speed);
  bindSession(session);
  showScreen('game');
  session.start();
}

function startOnline(first) {
  if (location.protocol === 'file:') { toast('Le mode en ligne nécessite le serveur (npm start).', 'err'); return; }
  resetGameState();
  session?.leave();
  session = new RemoteSession();
  bindSession(session);
  session.connect();
  const settings = { targetScore: 5000, target: 0, turnTimer: 60, botLevel: 'normal', ...solo.opts };
  session.send({ ...first, name: profile.name, avatar: profile.avatar, settings });
  let answered = false;
  const onFirst = () => { answered = true; };
  session.on('room', onFirst).on('error', onFirst);
  setTimeout(() => { if (!answered && session?.online) toast('Serveur injoignable pour l’instant… nouvelle tentative.', 'err'); }, 4000);
}

function goHome() {
  stateQueue.length = 0;
  session?.leave();
  session = null;
  resetGameState();
  showScreen('home');
  $('#soloPanel').classList.add('hidden');
  $('#homeMenu').classList.remove('hidden');
  document.title = '1024 Bytes — le Mille Bornes des geeks';
}

// ------------------------------------------------------------------ salon en ligne

function onRoom(r, you) {
  room = r;
  youId = you;
  pendingResume = false;
  if (r.status === 'lobby') {
    if (screen === 'game') { resetGameState(); room = r; }
    showScreen('lobby');
    renderLobby();
  } else if (screen !== 'game') {
    showScreen('game');
  }
}

function renderLobby() {
  const r = room;
  const me = r.seats.find((s) => s.id === youId);
  const isHost = r.hostId === youId;
  const link = `${location.origin}${location.pathname}?join=${r.code}`;
  const seats = [];
  for (let i = 0; i < r.maxSeats; i++) {
    const s = r.seats[i];
    if (!s) {
      seats.push(`<div class="seat empty">${isHost
        ? `<button class="btn" data-act="addBot">${ICONS.bot} Ajouter un robot</button><span class="tag">ou partagez le code</span>`
        : '<span class="tag">en attente d’un joueur…</span>'}</div>`);
      continue;
    }
    const host = s.id === r.hostId;
    seats.push(`<div class="seat ${s.id === youId ? 'you' : ''} ${s.connected ? '' : 'offline'}">
      ${host ? `<span class="crown" title="Hôte">${ICONS.crown}</span>` : ''}
      ${isHost && !host ? `<button class="icon-btn remove" data-act="remove" data-seat="${s.id}" aria-label="Retirer ${esc(s.name)}">${ICONS.x}</button>` : ''}
      <div class="av">${avatarSVG(s.avatar)}</div>
      <div class="name">${esc(s.name)}</div>
      ${s.isBot
        ? (isHost
          ? `<select data-act="level" data-seat="${s.id}" aria-label="Niveau">${Object.entries(BOT_LEVELS).map(([k, l]) => `<option value="${k}" ${s.level === k ? 'selected' : ''}>${l.label}</option>`).join('')}</select>`
          : `<span class="lvl ${s.level}">${BOT_LEVELS[s.level]?.label}</span>`) + `<span class="tag persona">${esc(personaOf(s.name).tag)}</span>`
        : `<span class="tag">${s.id === youId ? 'vous' : s.connected ? 'humain' : 'déconnecté'}</span>`}
    </div>`);
  }
  const st = r.settings;
  $('#lobby').innerHTML = `
    <div class="lobby-head">
      <div>
        <h1>~/salons/<b>${r.code}</b> — partagez ce code :</h1>
        <div class="room-code">
          <span class="code">${r.code}</span>
          <button class="btn" data-act="copyCode">${ICONS.copy} Copier le code</button>
          <button class="btn" data-act="copyLink">${ICONS.link} Copier le lien</button>
        </div>
      </div>
      <button class="btn btn-ghost" data-act="leave">${'Quitter le salon'}</button>
    </div>
    <div class="seats">${seats.join('')}</div>
    <div class="panel lobby-settings">
      <div class="field"><span>Durée</span><div class="seg" id="lbLength"></div></div>
      <div class="field"><span>Objectif</span><div class="seg" id="lbTarget"></div></div>
      <div class="field"><span>Chrono par tour</span><div class="seg" id="lbTimer"></div></div>
      <div class="field" style="grid-column: 1 / -1"><span>Options de partie</span><div class="toggles" id="lbOpts"></div></div>
    </div>
    <div class="lobby-foot">
      <span class="waiting">${r.seats.length < 2 ? 'Il faut au moins 2 joueurs — invitez quelqu’un ou ajoutez un robot.' : `${r.seats.length} joueurs · objectif ${st.target || autoTarget(r.seats.length)} bytes`}</span>
      ${isHost
        ? `<button class="btn btn-primary btn-xl" data-act="start" ${r.seats.length < 2 ? 'disabled' : ''}><span>Lancer la partie</span><small>./start --players=${r.seats.length}</small></button>`
        : `<span class="waiting">En attente de l’hôte<span class="thinking"><i></i><i></i><i></i></span></span>`}
    </div>`;
  const set = (patch) => session.send({ t: 'settings', settings: { ...st, ...patch } });
  seg($('#lbLength'), LENGTH_OPTS, st.targetScore, (v) => set({ targetScore: v }), !isHost);
  seg($('#lbTarget'), TARGET_OPTS, st.target, (v) => set({ target: v }), !isHost);
  seg($('#lbTimer'), TIMER_OPTS, st.turnTimer, (v) => set({ turnTimer: v }), !isHost);
  toggles($('#lbOpts'), st, (o) => set({ payloads: o.payloads, events: o.events, hacker: o.hacker, commentary: o.commentary, hotline: o.hotline }), !isHost);

  $('#lobby').onclick = async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.tagName === 'SELECT') return;
    const act = b.dataset.act;
    if (act === 'addBot') session.send({ t: 'addBot' });
    if (act === 'remove') session.send({ t: 'removeSeat', seatId: b.dataset.seat });
    if (act === 'start') session.send({ t: 'start' });
    if (act === 'leave') goHome();
    if (act === 'copyCode' || act === 'copyLink') {
      const text = act === 'copyCode' ? r.code : link;
      try { await navigator.clipboard.writeText(text); toast('Copié dans le presse-papiers ✔'); } catch { toast(text); }
    }
  };
  $$('#lobby select[data-act="level"]').forEach((s) => {
    s.onchange = () => session.send({ t: 'setBotLevel', seatId: s.dataset.seat, level: s.value });
  });
  if (me && me.name !== profile.name && !profileSynced) { profileSynced = true; session.send({ t: 'profile', name: profile.name }); }
}

// ------------------------------------------------------------------ partie : rendu

const isMyTurn = (v = view) => v && v.phase === 'play' && v.current === v.you;

// Les états arrivent parfois en rafale (robots) : on les joue un par un,
// chaque animation se termine avant que l'action suivante ne s'affiche.
const stateQueue = [];
let pumping = false;

function onState(v) {
  stateQueue.push(v);
  if (!pumping) pump();
}

async function pump() {
  pumping = true;
  try {
    while (stateQueue.length) {
      const v = stateQueue.shift();
      const fast = document.hidden || stateQueue.length > 4; // rattrapage sans animation
      await applyState(v, fast);
    }
  } catch (err) {
    console.error(err);
  } finally {
    pumping = false;
  }
}

async function applyState(v, fast) {
  const prev = view;
  if (!prev || prev.config?.hacker !== v.config?.hacker) renderCheat(!!v.config?.hacker);
  drawPending = false;
  if (screen !== 'game') showScreen('game');
  if (prev && v.round !== prev.round) {
    seenHand = new Set(v.hand.map((c) => c.id));
    lastPlay = null;
    closeModal();
    splash(`MANCHE ${v.round}`, 'Nouvelle connexion…', 'green');
    const mine = v.players[v.you];
    if (mine?.file) setTimeout(() => toast(`📂 Votre fichier à uploader : ${FILES[mine.file].name}`), 900);
  }
  if (selected && !v.hand.some((c) => c.id === selected)) selected = null;
  if (v.lastAction && v.lastAction.type !== 'draw') lastPlay = v.lastAction;
  const com = [...v.log].reverse().find((l) => l.kind === 'comment');
  if (com && com.seq > (lastComment?.seq || 0)) lastComment = { seq: com.seq, text: com.text, at: Date.now() };

  const anim = planAnimation(prev, v);
  view = v;
  renderGame();
  if (prev && !fast && v.round === prev.round && v.reshuffles > prev.reshuffles) await reshuffleAnim(prev.discardCount);
  if (anim && !fast) {
    await runAnimation(anim);
    await wait(anim.la.type === 'draw' ? 120 : 260);
  }
  if (prev && v.round === prev.round && !fast) {
    // Événement réseau
    if (v.lastEvent && v.lastEvent.seq !== prev.lastEvent?.seq) {
      const ev = EVENTS[v.lastEvent.id];
      sfx('event');
      splash(`${ev.icon} ${ev.name.toUpperCase()}`, ev.desc, 'event');
      await wait(1600);
    }
    // Quelqu'un touche au but
    v.players.forEach((p, i) => {
      const rem = v.goal - p.total;
      const was = v.goal - (prev.players[i]?.total ?? 0);
      if (rem > 0 && rem <= 64 && !(was > 0 && was <= 64)) sfx(i === v.you ? 'safety' : 'heartbeat');
    });
  }
  await transitions(prev, v);
  maybeAutoDraw();
}

let lastComment = null;

let lastPlay = null;
const autoDraw = () => store.get('autoDraw', false);
function maybeAutoDraw() {
  if (view && isMyTurn() && view.mustDraw && autoDraw()) setTimeout(() => { if (view.mustDraw && isMyTurn()) drawCard(); }, 350);
}

let drawPending = false; // évite la double pioche (double-clic) avant la réponse
function drawCard() {
  if (!view || !isMyTurn() || !view.mustDraw || drawPending) return;
  drawPending = true;
  $('#deck').classList.remove('can-draw');
  session.send({ t: 'action', action: { type: 'draw' } });
}

function renderGame() {
  const v = view;
  if (!v) return;
  const me = v.players[v.you];
  const n = v.players.length;
  const ts = v.config.targetScore;
  $('#roundInfo').innerHTML = `Manche <b>${v.round}</b> · objectif <b>${v.goal} B</b>${v.extended ? ' <b style="color:var(--amber)">(allonge)</b>' : ''} · ${ts ? `partie en <b>${ts}</b> pts` : '<b>manche unique</b>'}${room ? ` · salon <b>${room.code}</b>` : ''}`;

  // Adversaires (dans l'ordre du tour, en partant du suivant)
  const others = [];
  for (let k = 1; k < n; k++) others.push(v.players[(v.you + k) % n]);
  const sel = selected && v.hand.find((c) => c.id === selected);
  const selDef = sel && CARD_TYPES[sel.type];
  const hazardSel = isMyTurn() && selDef?.cat === 'hazard';
  const opp = $('#opponents');
  opp.style.setProperty('--n', others.length);
  opp.innerHTML = others.map((p) => oppPanel(p, v, hazardSel ? sel.targets : null)).join('');

  // Centre
  const deck = $('#deck');
  deck.classList.toggle('empty', !v.deckCount);
  $('#deckSub').textContent = v.reshuffles ? `♻ ${v.reshuffles}/${v.maxReshuffles}` : '';
  $('#deckSub').title = `Corbeille recyclée ${v.reshuffles} fois sur ${v.maxReshuffles} possibles`;
  deck.classList.toggle('can-draw', isMyTurn() && !!v.mustDraw && !drawPending);
  deck.setAttribute('role', isMyTurn() && v.mustDraw ? 'button' : 'img');
  $('.pile-card', deck).innerHTML = cardBackSVG();
  $('#deckCount').textContent = v.deckCount || '0';
  deck.title = v.deckCount ? `${v.deckCount} carte${v.deckCount > 1 ? 's' : ''} dans la pioche` : 'Pioche vide';
  const discard = $('#discard .pile-card');
  discard.innerHTML = v.discardTop ? cardSVG(v.discardTop) : '';
  discard.dataset.card = v.discardTop || '';
  renderTurnBanner();
  renderLog();

  // Mon tableau
  const meEl = $('#me');
  const myRem = v.goal - me.total;
  meEl.className = `me ${v.current === v.you && (v.phase === 'play' || v.phase === 'extension') ? 'current' : ''} ${v.phase === 'play' && myRem > 0 && myRem <= 64 ? 'imminent mine-imminent' : ''}`;
  meEl.innerHTML = myTableau(me, v);

  renderHand();
  renderActionBar();
}

function statusChips(p) {
  const out = [];
  if (p.status.code === 'rolling') out.push('<span class="chip rolling">EN LIGNE</span>');
  else if (p.status.code === 'waiting') out.push('<span class="chip waiting">ATTEND ALLOW</span>');
  else out.push(`<span class="chip blocked">${HAZARD_SHORT[p.status.hazard] || 'BLOQUÉ'}</span>`);
  if (p.limited) out.push('<span class="chip limited">BRIDÉ ≤32</span>');
  if (p.vpn) out.push('<span class="chip vpn">🔒 VPN</span>');
  return out.join('');
}

function progressBar(p, goal) {
  const pct = Math.min(100, Math.round((p.total / goal) * 100));
  return `<div class="progress st-${p.status.code} ${p.limited ? 'limited' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${p.total}" aria-label="Transfert de ${esc(p.name)}">
    <div class="fill" style="width:${pct}%"></div><div class="ticks"></div>
    <div class="txt"><span>${p.total} / ${goal} B</span><span>${pct}%</span></div></div>`;
}

/** Fichier en cours d'upload : vignette qui se charge avec la progression + effet promis. */
function fileBadge(p, v) {
  if (!p.file || !FILES[p.file]) return '';
  const f = FILES[p.file];
  const prog = p.total / v.goal;
  return `<div class="file-badge r-${f.rarity === 'légendaire' ? 'leg' : f.rarity}" title="${esc(fileTitle(p.file))}">
    <div class="thumb">${pixelSVG(p.file, prog)}</div>
    <div class="fmeta"><span class="fname">${esc(f.name)}</span><span class="fperk">→ ${esc(perkShort(p.file))}</span></div>
  </div>`;
}

function mini(type, extra = '', attrs = '') {
  return `<div class="mini ${extra}" data-card="${type}" ${attrs}>${cardSVG(type)}</div>`;
}

function safetySlots(p, withPlaceholders) {
  return SAFETY_ORDER.map((t) => {
    const s = p.safeties.find((x) => x.type === t);
    if (s) return mini(t, s.cf ? 'cf' : '', `data-safety="${t}"`);
    return withPlaceholders ? `<div class="ph" data-safety="${t}" style="width:var(--mini-w)" title="${CARD_TYPES[t].name}">${SAFETY_SHORT[t]}</div>` : `<div data-safety="${t}" style="width:0"></div>`;
  }).join('');
}

function oppPanel(p, v, targets) {
  const cur = (v.phase === 'play' || v.phase === 'extension') && v.current === p.index;
  const targetable = targets?.includes(p.index);
  const imminent = v.phase === 'play' && v.goal - p.total > 0 && v.goal - p.total <= 64;
  const cls = ['pp', cur ? 'current' : '', targetable ? 'targetable' : '', targets && !targetable ? 'not-target' : '', imminent ? 'imminent' : ''].join(' ');
  const lvl = p.isBot ? `<span class="lvl ${p.difficulty}">${BOT_LEVELS[p.difficulty]?.label || 'bot'}</span>` : '';
  const off = !p.connected ? '<span class="lvl off">auto-pilote</span>' : '';
  const battle = p.battleTop
    ? mini(p.battleTop, '', 'data-slot="battle" title="Connexion"')
    : `<div class="ph" data-slot="battle" title="Connexion">${p.safeties.some((x) => x.type === 'root') ? 'root ✓' : 'ALLOW requis'}</div>`;
  const speed = p.speedTop ? mini(p.speedTop, '', 'data-slot="speed" title="Débit"') : '<div class="ph" data-slot="speed" title="Débit">∞</div>';
  return `<div class="${cls}" data-seat="${p.index}" data-drop="opp:${p.index}" ${targetable ? `role="button" tabindex="0" aria-label="Attaquer ${esc(p.name)}"` : ''}>
    <span class="target-hint">CIBLER ▸</span>
    ${imminent ? `<span class="imminent-tag">⚠ TRANSFERT IMMINENT : ${v.goal - p.total} B</span>` : ''}
    <div class="pp-main">
    <div class="pp-head">
      <div class="av">${avatarSVG(p.avatar)}</div>
      <div class="pp-id">
        <div class="pp-name" ${p.isBot ? `title="${esc(personaOf(p.name).tag)}"` : ''}><span style="overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</span>${lvl}${off}</div>
        <div class="pp-sub"><span class="pts">${p.score} pts</span>${p.n256 ? `<span title="Cartes Fibre posées">fibre ${p.n256}/2</span>` : ''}${cur ? '<span class="thinking" aria-label="réfléchit"><i></i><i></i><i></i></span>' : ''}</div>
      </div>
      <div class="hand-backs" data-hand title="${p.handCount} cartes en main">${'<i></i>'.repeat(p.handCount)}</div>
    </div>
    ${progressBar(p, v.goal)}
    <div class="pp-status"><div class="chips">${statusChips(p)}</div>${fileBadge(p, v)}</div>
    </div>
    <div class="pp-cards">
      <div class="minis">${battle}${speed}</div>
      <div class="safeties">${safetySlots(p, false)}</div>
    </div>
  </div>`;
}

function myTableau(p, v) {
  const battle = p.battleTop
    ? mini(p.battleTop, '', `data-slot="battle"`)
    : `<div class="ph" data-slot="battle">${p.safeties.some((s) => s.type === 'root') ? 'root ✓' : 'ALLOW requis'}</div>`;
  const speed = p.speedTop ? mini(p.speedTop, '', 'data-slot="speed"') : '<div class="ph" data-slot="speed">∞</div>';
  const counts = {};
  p.dist.forEach((t) => { counts[t] = (counts[t] || 0) + 1; });
  const cols = DIST_VALUES.map((val) => {
    const t = `d${val}`;
    const c = counts[t] || 0;
    const layers = Math.min(c, 3);
    let stack = '';
    for (let k = 0; k < layers; k++) stack += `<div class="mini" data-card="${t}" style="top:${-k * 3}px; left:${k * 2}px">${cardSVG(t)}${k === layers - 1 && c > 1 ? `<span class="count">×${c}</span>` : ''}</div>`;
    return `<div class="dist-col" data-v="${val}"><div class="slot-label">${val}${val === 256 ? ` · ${c}/2` : ''}</div><div class="stack">${stack || '<div class="ph"></div>'}</div></div>`;
  }).join('');
  return `
    <div class="me-head">
      <div class="av">${avatarSVG(p.avatar)}</div>
      <div class="who">${esc(p.name)}<small>${p.score} pts</small></div>
      <div class="chips">${statusChips(p)}</div>
      ${fileBadge(p, v)}
      ${progressBar(p, v.goal)}
    </div>
    <div class="slot"><div class="slot-label">Connexion</div>${battle}</div>
    <div class="slot"><div class="slot-label">Débit</div>${speed}</div>
    <div class="dist">${cols}</div>
    <div class="safety-row">${safetySlots(p, true)}</div>`;
}

function renderTurnBanner() {
  const v = view;
  const el = $('#turnBanner');
  const cur = v.players[v.current];
  let html = '';
  el.classList.toggle('mine', v.current === v.you && (v.phase === 'play' || v.phase === 'extension'));
  if (v.phase === 'play') {
    if (v.current === v.you) {
      html = v.mustDraw
        ? `<div class="t-main">▶ À VOUS : PIOCHEZ</div><div class="t-sub">Cliquez sur la pioche (ou <b>Espace</b>).</div>`
        : `<div class="t-main">▶ À VOUS DE JOUER</div><div class="t-sub">Jouez une carte ou mettez-en une à la corbeille.</div>`;
      if (v.turnDeadline) {
        const total = (room?.settings?.turnTimer || 60) * 1000;
        const left = Math.max(0, v.turnDeadline - Date.now());
        html += `<div class="timer"><i style="transform:scaleX(${left / total}); transition: transform ${left}ms linear" data-timer></i></div>`;
      }
    } else {
      html = `<div class="t-main">${esc(cur.name)} joue <span class="thinking"><i></i><i></i><i></i></span></div><div class="t-sub">${cur.isBot ? esc(personaOf(cur.name).tag) : cur.connected ? '' : 'déconnecté : pilote automatique'}</div>`;
    }
  } else if (v.phase === 'extension') {
    html = v.current === v.you
      ? '<div class="t-main">ALLONGE ?</div><div class="t-sub">À vous de décider.</div>'
      : `<div class="t-main">${esc(cur.name)} hésite…</div><div class="t-sub">Allonge jusqu’à ${TARGET} bytes ?</div>`;
  } else {
    html = `<div class="t-main">${v.phase === 'matchOver' ? 'FIN DE PARTIE' : 'FIN DE MANCHE'}</div>`;
  }
  const ev = v.activeEvent && EVENTS[v.activeEvent.id];
  const evHTML = ev ? `<div class="event-chip" title="${esc(ev.desc)}">${ev.icon} ${esc(ev.name)} <small>en cours</small></div>` : '';
  const com = lastComment && Date.now() - lastComment.at < 9000 ? `<div class="commentary">🎙 ${esc(lastComment.text.replace(/^🎙\s*/, ''))}</div>` : '';
  el.innerHTML = html + evHTML + lastPlayHTML(v) + com;
  const timer = $('[data-timer]', el);
  if (timer) requestAnimationFrame(() => requestAnimationFrame(() => { timer.style.transform = 'scaleX(0)'; }));
}

/** Résumé de la dernière action jouée (lisible sans ouvrir le journal). */
function lastPlayHTML(v) {
  const la = lastPlay;
  if (!la || !la.card || v.phase !== 'play') return '';
  if (la.type === 'hotline') {
    const who = la.by === v.you ? 'Vous' : esc(v.players[la.by]?.name);
    const verdict = { none: 'personne n’a répondu', good: 'problème résolu !', bad: 'le support s’est planté' }[la.outcome];
    return `<div class="last-play"><div class="lp-card lp-phone">☎</div><div class="lp-txt">${who} → hotline : <b class="${la.outcome === 'good' ? 'good' : 'bad'}">${verdict}</b></div></div>`;
  }
  const who = la.by === v.you ? 'Vous' : esc(v.players[la.by]?.name);
  const tgt = la.target === v.you ? 'vous' : esc(v.players[la.target]?.name);
  const d = CARD_TYPES[la.card.type];
  let txt;
  if (la.type === 'discard') txt = `${who} ${la.by === v.you ? 'avez jeté' : 'a jeté'} <b>${esc(d.name)}</b>`;
  else if (d.cat === 'distance') txt = `${who} ${la.by === v.you ? 'avez transféré' : 'a transféré'} <b>${d.value} bytes</b>`;
  else if (d.cat === 'hazard') txt = `${who} → <b class="bad">${esc(d.name)}</b> → ${tgt}${la.coupFourre ? ' <b class="cf">HOTFIX !</b>' : ''}${la.proxied ? ' <b class="cf">PROXY : renvoyé !</b>' : ''}`;
  else if (d.cat === 'hack') txt = `${who} ${la.by === v.you ? 'jouez' : 'joue'} <b class="hackc">${esc(d.name)}</b>${la.target !== la.by ? ` → ${tgt}` : ''}`;
  else if (d.cat === 'safety') txt = `${who} ${la.by === v.you ? 'déployez' : 'déploie'} la botte <b class="good">${esc(d.name)}</b>`;
  else txt = `${who} ${la.by === v.you ? 'jouez' : 'joue'} <b class="good">${esc(d.name)}</b>`;
  return `<div class="last-play"><div class="lp-card" data-card="${la.card.type}">${cardSVG(la.card.type)}</div><div class="lp-txt">${txt}</div></div>`;
}

function renderLog() {
  const v = view;
  const el = $('#log');
  const last = v.log[v.log.length - 1]?.seq || 0;
  if (last === lastLogSeq) return;
  lastLogSeq = last;
  el.innerHTML = v.log.map((l) => `<div class="ln k-${l.kind}">${esc(l.text)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

/** Ma main dans l'ordre choisi : les cartes gardent leur place, les nouvelles arrivent à droite. */
function orderedHand(v = view) {
  const byId = new Map(v.hand.map((c) => [c.id, c]));
  handOrder = handOrder.filter((id) => byId.has(id));
  for (const c of v.hand) if (!handOrder.includes(c.id)) handOrder.push(c.id);
  return handOrder.map((id) => byId.get(id));
}

const CAT_ORDER = { distance: 0, remedy: 1, hazard: 2, safety: 3 };
const TYPE_ORDER = Object.keys(CARD_TYPES);
function sortHand() {
  if (!view) return;
  handOrder = orderedHand().slice().sort((a, b) => {
    const da = CARD_TYPES[a.type];
    const db = CARD_TYPES[b.type];
    return (CAT_ORDER[da.cat] - CAT_ORDER[db.cat]) || (TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));
  }).map((c) => c.id);
  sfx('card');
  renderGame();
}

function moveSelected(delta) {
  const i = handOrder.indexOf(selected);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= handOrder.length) return;
  [handOrder[i], handOrder[j]] = [handOrder[j], handOrder[i]];
  renderGame();
}

function renderHand() {
  const v = view;
  const hand = $('#hand');
  const mine = isMyTurn() && !v.mustDraw;
  const cards = orderedHand(v);
  const n = cards.length;
  hand.classList.toggle('waiting', !mine);
  hand.innerHTML = cards.map((c, i) => {
    const d = CARD_TYPES[c.type];
    const playable = mine && c.targets.length > 0;
    const mid = (n - 1) / 2;
    const rot = (i - mid) * (n > 5 ? 2.4 : 3);
    const arc = Math.pow(Math.abs(i - mid), 1.5) * 2.2;
    const cls = ['card-btn', playable ? 'playable' : mine ? 'dim' : '', playable && d.cat === 'hazard' ? 'hazard-ok' : '', selected === c.id ? 'selected' : '', !seenHand.has(c.id) && seenHand.size ? 'drawn' : ''].join(' ');
    const label = `${d.name} (${CATEGORY_LABEL[d.cat]})${playable ? ', jouable' : mine ? ', injouable' : ''}`;
    return `<button class="${cls}" data-id="${c.id}" data-card="${c.type}" role="option" aria-selected="${selected === c.id}" aria-label="${esc(label)}" style="--rot:${rot}deg; translate: 0 ${arc}px">${cardSVG(c.type)}<span class="key">${i + 1}</span></button>`;
  }).join('');
  seenHand = new Set(v.hand.map((c) => c.id));
}

const N = (t) => CARD_TYPES[t].name;
const familyOfHazard = (h) => Object.values(FAMILIES).find((f) => f.hazard === h);

/** Relations de la carte : ce qu'elle contre, ce qui la contre. */
function counterInfo(type) {
  const d = CARD_TYPES[type];
  if (d.cat === 'hazard') {
    const f = FAMILIES[d.family];
    return `Réparé par ${N(f.remedy)} · bloqué par la botte ${N(f.safety)}.`;
  }
  if (d.cat === 'remedy') {
    if (type === 'allow') return 'Contre DENY. À poser aussi au départ et après chaque réparation.';
    return `Contre ${N(FAMILIES[d.family].hazard)}.${type === 'upgrade' ? '' : ' Ensuite, un ALLOW pour repartir.'}`;
  }
  if (d.cat === 'safety') return `Immunité contre ${d.families.map((f) => N(FAMILIES[f].hazard)).join(' et ')}.`;
  if (type === 'proxy') return 'Passif : gardez-le en main, il s’active tout seul.';
  if (type === 'ctrlz') return 'Parade universelle : annule n’importe quelle attaque subie.';
  return '';
}

function cardEffect(type) {
  const d = CARD_TYPES[type];
  if (d.cat === 'distance') return `Transfère ${d.value} bytes (${d.name}). Nécessite une connexion ouverte.${d.value === 256 ? ' Maximum 2 par manche.' : ''}`;
  return d.effect;
}

/** Conseil selon ma situation (affiché quand aucune carte n'est sélectionnée). */
function situationHint(v) {
  const me = v.players[v.you];
  const has = (t) => v.hand.some((c) => c.type === t);
  const st = me.status;
  if (st.code === 'blocked') {
    const f = familyOfHazard(st.hazard);
    const remedy = f.remedy;
    return `Bloqué par <b>${N(st.hazard)}</b> : il vous faut <b>${N(remedy)}</b>${has(remedy) ? ' — vous en avez une !' : ''} ou la botte <b>${N(f.safety)}</b>${has(f.safety) ? ' — vous l’avez !' : ''}.`;
  }
  if (st.code === 'waiting') {
    return `Connexion fermée : posez un <b>ALLOW</b> pour transférer${has('allow') ? ' — vous en avez un !' : '. Pas d’ALLOW en main : attaquez ou défaussez en attendant.'}`;
  }
  if (me.limited) return `Débit bridé : seules les cartes <b>16</b> et <b>32</b> passent, jusqu’au <b>${N('upgrade')}</b>${has('upgrade') ? ' — vous en avez un !' : ''}.`;
  return null;
}

function renderActionBar() {
  const v = view;
  const bar = $('#actionBar');
  const mine = isMyTurn();
  const card = selected && v.hand.find((c) => c.id === selected);
  if (mine && v.mustDraw) {
    bar.innerHTML = `<span class="info hint">🂠 Commencez par <b>piocher</b> : cliquez sur la pioche${canHover ? ' (ou Espace)' : ''}.</span><button class="btn btn-primary" data-act="draw">Piocher</button>`;
    return;
  }
  const hotBtn = mine && v.canHotline
    ? `<button class="btn btn-hotline" data-act="hotline" title="Une carte au hasard de votre main part au support… qui répondra peut-être.">☎ Hotline</button>` : '';
  if (!card) {
    const hint = v.phase === 'play' ? situationHint(v) : null;
    bar.innerHTML = hint
      ? `<span class="info hint">💡 ${hint}${hotBtn ? ' Ou tentez la <b>hotline</b>…' : ''}</span>${hotBtn}`
      : mine
        ? `<span class="info">${canHover ? 'Cliquez' : 'Touchez'} une carte pour la sélectionner, <b>glissez-la</b> sur sa cible ou <b>double-${canHover ? 'cliquez' : 'touchez'}</b> pour la jouer.<span class="kbd"> Touches <b>1-7</b>, <b>Entrée</b>, <b>Suppr</b>, <b>Maj+←/→</b> pour ranger.</span></span>`
        : '<span class="info">Glissez vos cartes pour les ranger dans l’ordre qui vous plaît.</span>';
    return;
  }
  const d = CARD_TYPES[card.type];
  const rel = counterInfo(card.type);
  let html = `<span class="info"><b>${esc(d.name)}</b> — ${card.targets.length || !mine ? esc(cardEffect(card.type)) : `<span class="why">${esc(card.reason || 'Injouable pour l’instant.')}</span>`}${rel ? `<br><small class="rel">${esc(rel)}</small>` : ''}</span>`;
  if (mine) {
    if (card.targets.includes(v.you)) html += `<button class="btn btn-primary" data-act="play" data-target="${v.you}">${ICONS.play} Jouer</button>`;
    if (d.cat === 'hazard') {
      html += card.targets.map((t) => `<button class="btn btn-danger" data-act="play" data-target="${t}">⚔ ${esc(v.players[t].name)}</button>`).join('');
    }
    html += `<button class="btn" data-act="discard">${ICONS.trash} Corbeille</button>`;
    html += hotBtn;
  }
  html += `<button class="icon-btn" data-act="cancel" aria-label="Désélectionner">${ICONS.x}</button>`;
  bar.innerHTML = html;
}

// ------------------------------------------------------------------ partie : interactions

function select(id) {
  selected = selected === id ? null : id;
  sfx('select');
  renderGame();
}

function play(cardId, target) {
  if (!isMyTurn()) return;
  const c = view.hand.find((x) => x.id === cardId);
  if (!c) return;
  if (!c.targets.includes(target)) { toast(c.reason || 'Coup impossible.', 'err'); sfx('error'); return; }
  selected = null;
  session.send({ t: 'action', action: { type: 'play', cardId, target } });
}

function discard(cardId) {
  if (!isMyTurn()) return;
  selected = null;
  session.send({ t: 'action', action: { type: 'discard', cardId } });
}

function quickPlay(cardId) {
  const c = view.hand.find((x) => x.id === cardId);
  if (!c || !isMyTurn()) return;
  if (c.targets.length === 1) play(cardId, c.targets[0]);
  else if (c.targets.length > 1) { selected = cardId; renderGame(); toast('Choisissez votre cible.'); }
  else { toast(c.reason || 'Injouable.', 'err'); sfx('error'); }
}

function initGameUI() {
  $('#btnEmote').innerHTML = ICONS.chat;
  $('#btnLog').innerHTML = ICONS.log;
  $('#btnHelp').innerHTML = ICONS.help;
  $('#btnQuit').innerHTML = ICONS.exit;
  const syncSound = () => { $('#btnSound').innerHTML = isMuted() ? ICONS.mute : ICONS.sound; $('#btnSound').classList.toggle('on', !isMuted()); };
  syncSound();
  $('#btnSound').onclick = () => { setMuted(!isMuted()); syncSound(); unlock(); sfx('select'); };
  $('#btnHelp').onclick = openRules;
  $('#btnLog').onclick = () => $('#log').classList.toggle('open');
  $('#btnQuit').onclick = () => confirmQuit();
  const em = $('#emoteMenu');
  em.innerHTML = EMOTES.map((e) => `<button data-emote="${esc(e)}">${esc(e)}</button>`).join('');
  $('#btnEmote').onclick = (e) => { e.stopPropagation(); em.hidden = !em.hidden; };
  em.onclick = (e) => {
    const b = e.target.closest('[data-emote]');
    if (!b) return;
    session?.send({ t: 'emote', text: b.dataset.emote });
    em.hidden = true;
  };
  document.addEventListener('click', (e) => { if (!e.target.closest('#emoteMenu, #btnEmote')) em.hidden = true; });

  const hand = $('#hand');
  hand.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; return; }
    const b = e.target.closest('.card-btn');
    if (b) select(b.dataset.id);
  });
  hand.addEventListener('dblclick', (e) => {
    const b = e.target.closest('.card-btn');
    if (b) quickPlay(b.dataset.id);
  });
  hand.addEventListener('pointerdown', onPointerDown);

  $('#actionBar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'draw') drawCard();
    if (b.dataset.act === 'hotline' && isMyTurn() && view.canHotline) { selected = null; session.send({ t: 'action', action: { type: 'hotline' } }); }
    if (b.dataset.act === 'play') play(selected, Number(b.dataset.target));
    if (b.dataset.act === 'discard') discard(selected);
    if (b.dataset.act === 'cancel') { selected = null; renderGame(); }
  });

  $('#opponents').addEventListener('click', (e) => {
    const pp = e.target.closest('.pp.targetable');
    if (pp && selected) play(selected, Number(pp.dataset.seat));
  });
  $('#opponents').addEventListener('keydown', (e) => {
    const pp = e.target.closest('.pp.targetable');
    if (pp && selected && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); play(selected, Number(pp.dataset.seat)); }
  });
  $('#me').addEventListener('click', () => {
    if (!selected || !isMyTurn()) return;
    const c = view.hand.find((x) => x.id === selected);
    if (c?.targets.includes(view.you)) play(selected, view.you);
  });
  $('#discard').addEventListener('click', () => { if (selected && isMyTurn()) discard(selected); });
  $('#deck').addEventListener('click', drawCard);

  document.addEventListener('keydown', (e) => {
    if (screen !== 'game' || !view || modal || e.target.closest('input, select, textarea')) return;
    if (/^[1-9]$/.test(e.key)) {
      const c = orderedHand()[Number(e.key) - 1];
      if (c) select(c.id);
    } else if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && selected) {
      e.preventDefault();
      moveSelected(e.key === 'ArrowLeft' ? -1 : 1);
    } else if (e.key === ' ' && view.mustDraw && isMyTurn()) {
      e.preventDefault();
      drawCard();
    } else if (e.key === 'h' || e.key === 'H') {
      toggleCheat();
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault();
      quickPlay(selected);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) {
      e.preventDefault();
      discard(selected);
    } else if (e.key === 'Escape' && selected) {
      selected = null;
      renderGame();
    }
  });

  $('#btnSort').onclick = sortHand;
  $('#btnSort').innerHTML = `${ICONS.sort}<span>Trier</span>`;
  $('#btnCheat').innerHTML = `${ICONS.book}<span>Aide-mémoire</span>`;
  $('#btnCheat').onclick = () => toggleCheat();
  renderCheat();
  $('#cheat').addEventListener('click', (e) => { if (e.target.closest('[data-x="close"]')) toggleCheat(false); });
  // Ouvert par défaut sur grand écran tant que le joueur ne l'a pas fermé
  toggleCheat(store.get('cheat', innerWidth >= 1360));

  initPreview();
}

// Glisser-déposer
function onPointerDown(e) {
  if (e.button !== 0) return;
  const btn = e.target.closest('.card-btn');
  if (!btn || !view) return;
  const card = view.hand.find((c) => c.id === btn.dataset.id);
  if (!card) return;
  const mine = isMyTurn();
  const handEl = $('#hand');
  const overHand = (x, y) => {
    const r = handEl.getBoundingClientRect();
    return x >= r.left - 20 && x <= r.right + 20 && y >= r.top + 10 && y <= r.bottom + 20;
  };
  const start = { x: e.clientX, y: e.clientY };
  let ghost = null;
  let hover = null;
  const rect = btn.getBoundingClientRect();

  const zoneAt = (x, y) => {
    if (overHand(x, y)) return { el: null, act: 'reorder' };
    if (!mine) return null;
    const el = document.elementFromPoint(x, y)?.closest('[data-drop]');
    if (!el) return null;
    const drop = el.dataset.drop;
    if (drop === 'discard') return { el, act: 'discard' };
    if (drop === 'self' && card.targets.includes(view.you)) return { el, act: 'play', target: view.you };
    if (drop.startsWith('opp:')) {
      const t = Number(drop.slice(4));
      if (card.targets.includes(t)) return { el, act: 'play', target: t };
    }
    return null;
  };

  const move = (ev) => {
    const dx = ev.clientX - start.x;
    const dy = ev.clientY - start.y;
    if (!ghost) {
      if (Math.hypot(dx, dy) < 8) return;
      hidePreview();
      ghost = document.createElement('div');
      ghost.className = 'fly';
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      ghost.innerHTML = cardSVG(card.type);
      $('#fx-root').append(ghost);
      btn.classList.add('dragging');
      if (mine) {
        if (card.targets.includes(view.you)) $('#me').classList.add('drop-ok');
        $('#discard').classList.add('drop-ok');
        card.targets.forEach((t) => $(`.pp[data-seat="${t}"]`)?.classList.add('targetable'));
      }
    }
    ghost.style.transform = `translate(${ev.clientX - rect.width / 2}px, ${ev.clientY - rect.height * 0.6}px) rotate(${Math.max(-12, Math.min(12, dx / 20))}deg)`;
    const z = zoneAt(ev.clientX, ev.clientY);
    if (hover?.el !== z?.el) {
      hover?.el?.classList.remove('drop-hover');
      z?.el?.classList.add('drop-hover');
      hover = z;
    }
    if (z?.act === 'reorder') {
      // Réordonne en direct : la carte fantôme laisse sa place dans l'éventail
      const others = $$('.card-btn', handEl).filter((b) => b !== btn);
      const before = others.find((b) => { const r = b.getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; }) || null;
      if (btn.nextElementSibling !== before || (before === null && handEl.lastElementChild !== btn)) handEl.insertBefore(btn, before);
    }
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (!ghost) return;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 50);
    ghost.remove();
    btn.classList.remove('dragging');
    $$('.drop-ok, .drop-hover').forEach((el) => el.classList.remove('drop-ok', 'drop-hover'));
    const z = ev.type === 'pointerup' ? zoneAt(ev.clientX, ev.clientY) : null;
    if (z?.act === 'reorder') {
      handOrder = $$('.card-btn', handEl).map((b) => b.dataset.id);
      sfx('card');
      renderGame();
    } else if (z?.act === 'discard') discard(card.id);
    else if (z?.act === 'play') play(card.id, z.target);
    else renderGame();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

// ------------------------------------------------------------------ aide-mémoire

function renderCheat(hacker = view?.config?.hacker) {
  const rows = Object.values(FAMILIES).map((f) => {
    const cell = (t, role) => `<div class="c-cell ${role}"><div class="c-card" data-card="${t}">${cardSVG(t)}</div><span>${esc(N(t))}</span></div>`;
    return `<div class="c-row">${cell(f.hazard, 'h')}<span class="c-arrow">→</span>${cell(f.remedy, 'r')}<span class="c-or">ou</span>${cell(f.safety, 's')}</div>`;
  }).join('');
  $('#cheat').innerHTML = `
    <div class="c-head"><b>Aide-mémoire</b><button class="icon-btn" data-x="close" aria-label="Fermer l’aide-mémoire">${ICONS.x}</button></div>
    <div class="c-cols"><span class="h">Attaque</span><span></span><span class="r">Parade</span><span></span><span class="s">Botte</span></div>
    ${rows}
    ${hacker ? `<div class="c-hack"><b>Mode Hacker</b>${['ctrlz', 'proxy', 'vpn', 'update', 'phishing', 'ddos'].map((t) => `<div class="c-hrow"><div class="c-card" data-card="${t}">${cardSVG(t)}</div><div><b>${esc(N(t))}</b><br><small>${esc(CARD_TYPES[t].effect)}</small></div></div>`).join('')}</div>` : ''}
    <ul class="c-notes">
      <li>Pour transférer : <b>ALLOW</b> posé, puis cartes 16 → 256.</li>
      <li>Après une réparation, il faut un nouvel <b>ALLOW</b> (sauf avec <b>root</b>).</li>
      <li><b>Throttle</b> ne bloque pas : seulement 16 et 32 passent.</li>
      <li>Une botte en main quand on vous attaque = <b>HOTFIX</b> automatique (+300).</li>
      ${view?.config?.hotline !== false ? '<li>Coincé ? La <b>☎ Hotline</b> échange une carte au hasard… si le support décroche.</li>' : ''}
    </ul>`;
}

function toggleCheat(force) {
  const el = $('#cheat');
  const open = force ?? el.hidden;
  el.hidden = !open;
  $('#screen-game').classList.toggle('cheat-open', open);
  $('#btnCheat').classList.toggle('on', open);
  store.set('cheat', open);
}

// ------------------------------------------------------------------ aperçu des cartes

let previewTimer = null;
function initPreview() {
  const show = (el) => {
    const type = el.dataset.card;
    if (!type || !CARD_TYPES[type]) return;
    const d = CARD_TYPES[type];
    const pv = $('#preview');
    pv.innerHTML = `<div class="pv-card">${cardSVG(type)}</div><div class="pv-effect">${esc(cardEffect(type))}</div>${counterInfo(type) ? `<div class="pv-rel">${esc(counterInfo(type))}</div>` : ''}<div class="pv-flavor">« ${esc(d.flavor)} »</div><div class="pv-count">${CATEGORY_LABEL[d.cat]} · ${d.count} exemplaire${d.count > 1 ? 's' : ''} dans le jeu</div>`;
    pv.hidden = false;
    const r = el.getBoundingClientRect();
    const w = pv.offsetWidth;
    const h = pv.offsetHeight;
    let x = r.right + 12;
    if (x + w > innerWidth - 8) x = r.left - w - 12;
    if (x < 8) x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    let y = Math.min(innerHeight - h - 8, Math.max(8, r.top + r.height / 2 - h / 2));
    if (el.closest('#hand')) y = Math.max(8, r.top - h - 12);
    pv.style.left = `${x}px`;
    pv.style.top = `${y}px`;
  };
  if (canHover) {
    document.addEventListener('mouseover', (e) => {
      const el = e.target.closest('#screen-game [data-card]');
      clearTimeout(previewTimer);
      if (!el || !el.dataset.card) { hidePreview(); return; }
      previewTimer = setTimeout(() => show(el), el.closest('#hand') ? 650 : 250);
    });
  } else {
    let lp = null;
    document.addEventListener('touchstart', (e) => {
      const el = e.target.closest('#screen-game [data-card]');
      if (!el) return;
      lp = setTimeout(() => show(el), 450);
    }, { passive: true });
    const end = () => { clearTimeout(lp); hidePreview(); };
    document.addEventListener('touchend', end);
    document.addEventListener('touchmove', end, { passive: true });
  }
  document.addEventListener('pointerdown', () => { clearTimeout(previewTimer); hidePreview(); });
}
function hidePreview() {
  clearTimeout(previewTimer);
  const pv = $('#preview');
  if (pv) pv.hidden = true;
}

// ------------------------------------------------------------------ animations

function panelOf(idx) {
  return idx === view?.you ? $('#me') : $(`.pp[data-seat="${idx}"]`);
}

function planAnimation(prev, v) {
  const la = v.lastAction;
  if (!prev || !la) return null;
  const key = `${v.round}:${JSON.stringify(la)}`;
  if (key === lastAnimKey) return null;
  lastAnimKey = key;
  if (la.type === 'extension') return { la };
  if (la.type === 'draw') {
    const newCard = la.by === prev.you ? v.hand.find((c) => !prev.hand.some((h) => h.id === c.id)) : null;
    return { la, from: $('#deck .pile-card')?.getBoundingClientRect(), newCard };
  }
  if (la.type === 'hotline') {
    const newCard = la.by === prev.you ? v.hand.find((c) => !prev.hand.some((h) => h.id === c.id)) : null;
    const from = la.by === prev.you
      ? $(`#hand [data-id="${la.card.id}"]`)?.getBoundingClientRect()
      : $(`.pp[data-seat="${la.by}"] [data-hand]`)?.getBoundingClientRect();
    return { la, from, newCard };
  }
  // Source : carte de ma main, ou dos de cartes de l'adversaire
  let from = null;
  if (la.by === prev.you) from = $(`#hand [data-id="${la.card.id}"]`)?.getBoundingClientRect();
  else from = $(`.pp[data-seat="${la.by}"] [data-hand]`)?.getBoundingClientRect();
  return { la, from };
}

function destFor(la) {
  const d = CARD_TYPES[la.card.type];
  if (la.type === 'discard') return $('#discard .pile-card');
  if (d.cat === 'hack') return $('#discard .pile-card');
  const t = la.proxied ? la.by : la.target;
  const isMe = t === view.you;
  const root = panelOf(t);
  if (!root) return null;
  if (d.cat === 'distance') return isMe ? $(`.dist-col[data-v="${d.value}"] .stack`, root) : $('.progress', root);
  if (d.cat === 'safety') return $(`[data-safety="${la.card.type}"]`, root);
  if (la.card.type === 'throttle' || la.card.type === 'upgrade') return $('[data-slot="speed"]', root) || root;
  return $('[data-slot="battle"]', root) || root;
}

/** Appel à la hotline : sonnerie, carte sacrifiée, réponse du support, carte reçue. */
async function hotlineAnim(la, from, newCard) {
  const mine = la.by === view.you;
  const who = mine ? 'Vous' : view.players[la.by].name;
  const box = document.createElement('div');
  box.className = 'hotline-call';
  box.innerHTML = `<div class="hc-head">☎ Hotline 1024 — ${esc(who)} ${mine ? 'appelez' : 'appelle'} le support</div>
    <div class="hc-body"><span class="thinking"><i></i><i></i><i></i></span> ça sonne…</div>`;
  document.body.append(box);
  sfx('ring');
  const discardRect = $('#discard .pile-card')?.getBoundingClientRect();
  await fly(la.card.type, from, discardRect, 520);
  await wait(reducedMotion ? 200 : 900);
  const tone = { none: 'none', good: 'good', bad: 'bad' }[la.outcome];
  box.classList.add(`hc-${tone}`);
  $('.hc-body', box).innerHTML = `${la.outcome === 'none' ? '📵' : la.outcome === 'good' ? '✅' : '🤦'} « ${esc(la.line)} »`;
  sfx(la.outcome === 'good' ? 'remedy' : la.outcome === 'bad' ? 'error' : 'discard');
  if (la.outcome !== 'none') {
    const target = mine ? $(`#hand [data-id="${newCard?.id}"]`) : $(`.pp[data-seat="${la.by}"] [data-hand]`);
    target?.classList.add('pending-land');
    await fly(newCard?.type, discardRect, target?.getBoundingClientRect(), 480, !mine, mine);
    target?.classList.remove('pending-land');
  }
  await wait(reducedMotion ? 600 : 1500);
  box.classList.add('hc-out');
  setTimeout(() => box.remove(), 300);
}

/** Largeur (px) d'une carte posée, pour garder des vols à taille raisonnable. */
function miniPx() {
  const el = $('.me .slot .mini, .me .slot .ph');
  return el ? el.getBoundingClientRect().width : 64;
}

function fly(type, from, to, ms = 480, back = false, fit = false) {
  return new Promise((resolve) => {
    if (!from || !to || reducedMotion) { resolve(); return; }
    const base = miniPx();
    // Départ : la carte de ma main garde sa taille ; depuis un adversaire, taille d'une carte posée.
    const w0 = from.width >= base * 1.3 && from.height > from.width ? from.width : base;
    const h0 = w0 * 1.4;
    // Arrivée : jamais plus grande qu'une carte posée (même si la cible est une large barre de progression).
    const w1 = fit ? to.width : Math.min(Math.max(20, to.width), base);
    const sc = w1 / w0;
    const x0 = from.left + from.width / 2 - w0 / 2;
    const y0 = from.top + from.height / 2 - h0 / 2;
    const x1 = to.left + to.width / 2 - w0 / 2;
    const y1 = to.top + to.height / 2 - h0 / 2;
    const el = document.createElement('div');
    el.className = 'fly';
    el.style.width = `${w0}px`;
    el.style.height = `${h0}px`;
    el.innerHTML = back ? cardBackSVG() : cardSVG(type);
    $('#fx-root').append(el);
    const tilt = x1 > x0 ? 6 : -6;
    const anim = el.animate([
      { transform: `translate(${x0}px, ${y0}px) rotate(0deg) scale(1)`, opacity: 0.4 },
      { transform: `translate(${(x0 + x1) / 2}px, ${(y0 + y1) / 2 - 14}px) rotate(${tilt}deg) scale(${(1 + sc) / 2})`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x1}px, ${y1}px) rotate(0deg) scale(${sc})`, opacity: 1 },
    ], { duration: ms, easing: 'cubic-bezier(.35,.6,.3,1)' });
    anim.onfinish = () => { el.remove(); resolve(); };
  });
}

async function runAnimation({ la, from, newCard }) {
  if (la.type === 'extension') { splash('ALLONGE !', `Objectif : ${TARGET} bytes`, 'green'); sfx('extension'); return; }
  if (la.type === 'draw') {
    sfx('draw');
    if (newCard) {
      const el = $(`#hand [data-id="${newCard.id}"]`);
      if (!el) return;
      el.classList.remove('drawn');
      el.classList.add('pending-land');
      await fly(newCard.type, from, el.getBoundingClientRect(), 420, false, true);
      el.classList.remove('pending-land');
    } else {
      await fly(null, from, $(`.pp[data-seat="${la.by}"] [data-hand]`)?.getBoundingClientRect(), 380, true);
    }
    return;
  }
  if (la.type === 'hotline') { await hotlineAnim(la, from, newCard); return; }
  const d = CARD_TYPES[la.card.type];
  const destEl = destFor(la);
  const to = destEl?.getBoundingClientRect();
  const hitMe = d.cat === 'hazard' && (la.proxied ? la.by : la.target) === view.you;
  if (la.proxied) {
    sfx('hotfix');
    splash('PROXY !', `${view.players[la.target].name} renvoie ${d.name} à l’expéditeur`);
  }

  // Sons
  if (la.type === 'discard') sfx('discard');
  else if (d.cat === 'distance') sfx(d.value === 16 ? 'dialup' : 'distance', d.value);
  else if (d.cat === 'remedy') sfx('remedy');
  else if (d.cat === 'safety') sfx('safety');
  else if (d.cat === 'hack') sfx('hack');
  else if (!hitMe) sfx('hazard');
  else sfx('card');

  destEl?.classList.add('pending-land');
  await fly(la.card.type, from, to, la.coupFourre ? 420 : 480);
  destEl?.classList.remove('pending-land');
  destEl?.classList.add('land');

  if (la.coupFourre) {
    sfx('hotfix');
    const victim = view.players[la.target];
    splash('HOTFIX !', `${victim.name} contre avec ${CARD_TYPES[la.coupFourre.type].name}`);
    const vd = panelOf(la.target);
    const sEl = vd && $(`[data-safety="${la.coupFourre.type}"]`, vd);
    sEl?.classList.add('land');
    await fly(la.card.type, to, $('#discard .pile-card')?.getBoundingClientRect(), 380);
  } else if (hitMe) {
    sfx('hit');
    if (!reducedMotion) {
      $('#table').classList.remove('shake');
      void $('#table').offsetWidth;
      $('#table').classList.add('shake');
      const f = document.createElement('div');
      f.className = 'flash-red';
      document.body.append(f);
      setTimeout(() => f.remove(), 900);
    }
  }
}

/** La corbeille repart dans la pioche : quelques dos de cartes volent de l'une à l'autre. */
async function reshuffleAnim(count) {
  sfx('shuffle');
  toast(`♻ Pioche vide : la corbeille (${count} cartes) est remélangée en nouvelle pioche.`);
  const from = $('#discard .pile-card')?.getBoundingClientRect();
  const to = $('#deck .pile-card')?.getBoundingClientRect();
  const n = Math.min(6, Math.max(2, Math.round(count / 6)));
  const flights = [];
  for (let i = 0; i < n; i++) flights.push(wait(i * 90).then(() => fly(null, from, to, 420, true, true)));
  await Promise.all(flights);
}

function splash(word, sub = '', variant = '') {
  if (reducedMotion) { if (sub) toast(`${word} ${sub}`); return; }
  const el = document.createElement('div');
  el.className = `splash ${variant}`;
  el.innerHTML = `<div><div class="word">${esc(word)}</div>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</div>`;
  document.body.append(el);
  setTimeout(() => el.remove(), 2500);
}

function showEmote(seat, text) {
  if (!view) return;
  const host = seat === view.you ? $('#me') : $(`.pp[data-seat="${seat}"]`);
  if (!host) return;
  $$('.bubble', host).forEach((b) => b.remove());
  const b = document.createElement('div');
  b.className = 'bubble';
  b.textContent = text;
  host.append(b);
  sfx('emote');
  setTimeout(() => b.remove(), 3300);
}

// ------------------------------------------------------------------ transitions de phase

async function transitions(prev, v) {
  const mineNow = isMyTurn(v);
  const minePrev = prev && prev.phase === 'play' && prev.current === prev.you;
  if (mineNow && !minePrev) {
    setTimeout(() => sfx('turn'), 450);
    if (document.hidden) document.title = '▶ À vous ! — 1024 Bytes';
  }
  if (!mineNow) document.title = '1024 Bytes — le Mille Bornes des geeks';

  if (v.phase === 'extension' && v.current === v.you) {
    if (modal?.kind !== 'extension') setTimeout(() => view.phase === 'extension' && openExtension(), 650);
  } else if (modal?.kind === 'extension') closeModal();

  const over = v.phase === 'roundOver' || v.phase === 'matchOver';
  const wasOver = prev && (prev.phase === 'roundOver' || prev.phase === 'matchOver');
  if (over && !wasOver) {
    const rr = v.roundResult;
    const iWon = rr?.winner === v.you;
    if (prev) await wait(700);
    if (rr?.payload && prev) {
      // L'upload est terminé : le fichier s'exécute !
      const isNew = iWon ? addToCollection(rr.payload.file) : false;
      await openFileWindow({ id: rr.payload.file, ownerName: v.players[rr.winner].name, isMe: iWon, nextRound: v.phase !== 'matchOver', isNew });
    } else if (prev) {
      sfx(rr?.winner == null ? 'discard' : iWon ? 'win' : 'lose');
      await wait(500);
    }
    if (!view || view.round !== v.round) return;
    if (!iWon && rr?.winner != null) sfx('lose');
    openRoundModal();
  } else if (over && modal?.kind === 'round') {
    updateReady();
  } else if (over && !modal) {
    openRoundModal();
  }
}

// ------------------------------------------------------------------ modales

function openModal(kind, html, { wide = false, dismissable = true } = {}) {
  closeModal();
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  if (dismissable) {
    back.addEventListener('click', (e) => { if (e.target === back) closeModal(); });
  }
  $('#modal-root').append(back);
  modal = { kind, el: back, dismissable };
  const first = $('[autofocus], .modal .btn-primary, .modal button', back);
  first?.focus();
  return back;
}

function closeModal() {
  if (!modal) return;
  modal.el.remove();
  modal = null;
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal?.dismissable) closeModal();
});

function openExtension() {
  const v = view;
  const me = v.players[v.you];
  const el = openModal('extension', `
    <h2>&gt; Allonge ?</h2>
    <p class="lead">Vous avez transféré <b>${me.total} bytes</b> : la manche est gagnée… sauf si vous tentez l’<b>Allonge</b> jusqu’à <b>${TARGET} bytes</b>.</p>
    <ul class="lead" style="margin:0;padding-left:18px">
      <li>Réussie : <b>+${SCORING.extension} pts</b> de bonus en plus du transfert terminé.</li>
      <li>Ratée : pas de prime de ${SCORING.tripCompleted} pts… et un adversaire peut vous doubler.</li>
      <li>Pioche restante : <b>${v.deckCount}</b> cartes.</li>
    </ul>
    <div class="modal-actions">
      <button class="btn" data-x="stop">Terminer la manche (+${SCORING.tripCompleted} pts)</button>
      <button class="btn btn-primary" data-x="extend">Allonger jusqu’à ${TARGET} !</button>
    </div>`, { dismissable: false });
  el.onclick = (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    session.send({ t: 'extension', extend: b.dataset.x === 'extend' });
    closeModal();
  };
}

function receiptHTML(v) {
  const rr = v.roundResult;
  let delay = 0;
  return `<div class="receipt">${rr.rows.map((row, i) => {
    const p = v.players[i];
    const lines = row.lines.map((l) => { delay += 90; return `<div class="rc-line" style="animation-delay:${delay}ms"><span>${esc(l.label)}</span><b>+${l.pts}</b></div>`; }).join('');
    return `<div class="rc ${rr.winner === i ? 'win' : ''}">
      <div class="rc-head"><div class="av">${avatarSVG(p.avatar)}</div>${esc(p.name)}${i === v.you ? ' <small style="color:var(--muted)">(vous)</small>' : ''}</div>
      ${lines || '<div class="rc-line" style="animation-delay:0ms"><span>Rien transféré</span><b>0</b></div>'}
      ${rr.payload && rr.payload.by === i ? `<div class="rc-payload"><span class="thumb">${pixelSVG(rr.payload.file)}</span><span>${esc(FILES[rr.payload.file].name)}${v.phase !== 'matchOver' ? `<br><small>manche suivante : ${esc(PERKS[rr.payload.perk].short)}</small>` : ''}</span></div>` : ''}
      <div class="rc-sum"><span>manche</span><span>+${row.sum}</span></div>
      <div class="rc-total"><span>total</span><span>${row.after}</span></div>
    </div>`;
  }).join('')}</div>`;
}

function openRoundModal() {
  const v = view;
  const rr = v.roundResult;
  if (!rr) return;
  const w = rr.winner;
  const title = w == null ? 'Transfert interrompu' : w === v.you ? 'Transfert terminé ! ✔' : `${esc(v.players[w].name)} a fini son transfert`;
  const lead = w == null
    ? 'Plus aucune carte à jouer : chacun marque ce qu’il a transféré.'
    : w === v.you ? `${v.goal}/${v.goal} bytes — download complete.` : 'Connexion perdue pour les autres… on compte les points.';

  if (v.phase === 'matchOver') {
    const champs = rr.champions || [];
    const c = v.players[champs[0]];
    const sorted = [...v.players].sort((a, b) => b.score - a.score);
    const iWon = champs.includes(v.you);
    const isHost = !room || room.hostId === youId;
    const el = openModal('round', `
      <div class="champion">
        <div class="av">${avatarSVG(c.avatar)}</div>
        <div class="big">${champs.length > 1 ? 'Égalité !' : iWon ? 'VICTOIRE' : `${esc(c.name)} gagne`}</div>
        <p class="lead">${iWon ? 'sudo make me a champion — accordé.' : 'Game over. Insert coin to continue.'}</p>
      </div>
      ${receiptHTML(v)}
      <table class="standings">${sorted.map((p, i) => `<tr class="${i === 0 ? 'first' : ''}"><td>#${i + 1}</td><td>${esc(p.name)}</td><td>${p.score} pts</td></tr>`).join('')}</table>
      <div class="modal-actions">
        <button class="btn" data-x="menu">Menu principal</button>
        ${room ? (isHost ? '<button class="btn btn-primary" data-x="lobby">Retour au salon</button>' : '<span class="ready-list">En attente de l’hôte…</span>') : '<button class="btn btn-primary" data-x="again">Rejouer</button>'}
      </div>`, { wide: true, dismissable: false });
    el.onclick = (e) => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'menu') goHome();
      if (b.dataset.x === 'again') { closeModal(); resetGameState(); session.restart(); }
      if (b.dataset.x === 'lobby') session.send({ t: 'lobby' });
    };
    return;
  }

  const el = openModal('round', `
    <h2>${title}</h2>
    <p class="lead">${lead}</p>
    ${receiptHTML(v)}
    <div class="modal-actions">
      <span class="ready-list" id="readyList"></span>
      <button class="btn btn-primary" data-x="ready">Manche suivante ▸</button>
    </div>`, { wide: true, dismissable: false });
  el.onclick = (e) => {
    const b = e.target.closest('[data-x="ready"]');
    if (!b) return;
    b.disabled = true;
    b.textContent = 'Prêt ✔';
    session.send({ t: 'ready' });
  };
  updateReady();
}

function updateReady() {
  const el = $('#readyList');
  if (!el || !view.ready) return;
  const waiting = view.players.filter((p, i) => !p.isBot && p.connected && !view.ready.includes(i)).map((p) => p.name);
  el.textContent = room && waiting.length ? `En attente : ${waiting.join(', ')}` : '';
  if (view.ready.includes(view.you)) {
    const b = $('[data-x="ready"]');
    if (b) { b.disabled = true; b.textContent = 'Prêt ✔'; }
  }
}

function confirmQuit() {
  const el = openModal('quit', `
    <h2>&gt; exit ?</h2>
    <p class="lead">${room ? 'Vous quitterez le salon : un pilote automatique jouera à votre place.' : 'La partie en cours sera perdue.'}</p>
    <div class="modal-actions">
      <button class="btn" data-x="no">Annuler</button>
      <button class="btn btn-danger" data-x="yes">Quitter</button>
    </div>`);
  el.onclick = (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === 'yes') goHome();
    else closeModal();
  };
}

function openRules() {
  const fams = Object.entries(FAMILIES).map(([, f]) => `
    <div class="fam"><b>${CARD_TYPES[f.hazard].sub}</b>
      <span class="h">${CARD_TYPES[f.hazard].name}</span> → <span class="r">${CARD_TYPES[f.remedy].name}</span><br>
      Botte : <span class="s">${CARD_TYPES[f.safety].name}</span></div>`).join('');
  const gallery = (cat) => Object.entries(CARD_TYPES).filter(([, d]) => d.cat === cat).map(([t, d]) => `
    <div class="gcard"><div class="c">${cardSVG(t)}</div><div class="e">${esc(cardEffect(t))}</div><div class="n">×${d.count} · « ${esc(d.flavor)} »</div></div>`).join('');
  const tabs = {
    but: `
      <div><h3>Le but</h3><p>Chaque joueur doit transférer exactement <b>${TARGET} bytes</b> (768 à 4 joueurs, avec <i>Allonge</i> possible jusqu’à ${TARGET}) en posant des cartes <b>Transfert</b> : 16, 32, 64, 128 et 256 bytes. Pas un byte de plus : on ne dépasse pas l’objectif.</p></div>
      <div><h3>Déroulement d’un tour</h3><ul>
        <li>Vous piochez automatiquement une carte (7 en main), puis vous en <b>jouez une</b> ou vous en <b>mettez une à la corbeille</b>.</li>
        <li>Pour transférer, il faut une connexion ouverte : posez d’abord un <code>ALLOW</code>.</li>
        <li>Attaquez vos adversaires <b>connectés</b> avec des cartes <b>Attaque</b> ; réparez-vous avec la <b>Parade</b> correspondante, puis rouvrez la connexion avec un <code>ALLOW</code>.</li>
        <li><b>Bandwidth Throttle</b> ne coupe pas la connexion mais limite à 16 ou 32 bytes par carte, jusqu’au <b>Bandwidth Upgrade</b>.</li>
        <li>Maximum <b>2 cartes Fibre (256)</b> par manche.</li>
      </ul></div>
      <div><h3>Les familles</h3><div class="family">${fams}</div></div>
      <div><h3>Bottes &amp; Hotfix</h3><ul>
        <li><b>Pioche vide ?</b> La corbeille est remélangée pour refaire une pioche (${3} fois maximum par manche).</li>
        <li>Les <b>Bottes</b> (1 exemplaire chacune) immunisent définitivement contre leur famille d’attaques. En poser une vous fait <b>rejouer</b>.</li>
        <li><b>Accès prioritaire (root)</b> protège contre DENY et Throttle, et vous dispense d’<code>ALLOW</code> pour toute la manche.</li>
        <li><b>HOTFIX (coup fourré)</b> : si l’on vous attaque alors que vous avez la Botte correspondante en main, elle est jouée instantanément : l’attaque est annulée, vous marquez un bonus et c’est à vous de jouer !</li>
      </ul></div>
      <div><h3>Fin de manche</h3><p>La manche s’arrête dès qu’un joueur atteint l’objectif, ou quand plus personne n’a de cartes. On cumule les scores des manches jusqu’au score cible (2500 ou 5000 points) — ou une seule manche en mode Éclair.</p></div>
      <div><h3>Raccourcis</h3><p><code>1</code>–<code>7</code> sélectionner · <code>Entrée</code> jouer · <code>Suppr</code> corbeille · <code>Échap</code> annuler · glisser-déposer une carte sur sa cible · survol = détail de la carte.</p></div>`,
    cartes: `
      <div><h3>Transferts (46)</h3><div class="gallery">${gallery('distance')}</div></div>
      <div><h3>Attaques (18)</h3><div class="gallery">${gallery('hazard')}</div></div>
      <div><h3>Parades (38)</h3><div class="gallery">${gallery('remedy')}</div></div>
      <div><h3>Bottes (4)</h3><div class="gallery">${gallery('safety')}</div></div>`,
    options: `
      <div><h3>Options de partie</h3><p>Chaque option s’active ou se désactive au lancement d’une partie (menu solo, ou réglages de l’hôte dans un salon en ligne).</p></div>
      <div><h3>📂 Fichiers &amp; effets</h3><p>Chaque joueur uploade un fichier secret dont l’image se charge au fil du transfert. Celui qui termine son upload exécute son fichier et obtient un effet pour la manche suivante :</p>
        <table>${Object.entries(PERKS).map(([k, pk]) => `<tr><td>${esc(pk.desc)}</td><td>${Object.values(FILES).filter((f) => f.perk === k).map((f) => esc(f.name)).join(', ')}</td></tr>`).join('')}</table></div>
      <div><h3>🌐 Événements réseau</h3><p>Tous les 5 à 8 tours de table environ, un aléa touche toute la table :</p>
        <table>${Object.values(EVENTS).map((e) => `<tr><td>${e.icon} <b>${esc(e.name)}</b> — ${esc(e.desc)}</td><td>${e.duration ? '1 tour de table' : 'immédiat'}</td></tr>`).join('')}</table></div>
      <div><h3>&lt;/&gt; Mode Hacker (15 cartes en plus)</h3><div class="gallery">${gallery('hack')}</div></div>
      <div><h3>☎ Hotline</h3><p>Quand vous ne pouvez pas transférer (bloqué ou sans ALLOW), vous pouvez appeler le support au lieu de défausser. Une carte <b>au hasard</b> de votre main (jamais une botte) part au support :</p><ul>
        <li><b>60 %</b> : personne ne décroche, la carte part à la corbeille.</li>
        <li><b>40 %</b> : quelqu’un répond et vous échange la carte contre une autre, sans que vous sachiez laquelle avant de la recevoir. Un support compétent (6 fois sur 10) vous envoie la carte qui vous débloque ; sinon… il se plante.</li>
      </ul><p>En moyenne, un appel sur quatre vous remet en route.</p></div>
      <div><h3>🎙 Commentateur</h3><p>Une voix off commente les temps forts : attaques cruelles, Hotfix, Proxy, fibre, passage des 50 %, transfert imminent…</p></div>
      <div><h3>Main pleine</h3><p>On ne pioche pas en début de tour si l’on a déjà 7 cartes ou plus en main.</p></div>`,
    score: `
      <div><h3>Décompte des points</h3><table>
        <tr><td>Chaque byte transféré</td><td>1 pt</td></tr>
        <tr><td>Chaque Botte posée</td><td>${SCORING.safety}</td></tr>
        <tr><td>Les 4 Bottes</td><td>+${SCORING.allSafeties}</td></tr>
        <tr><td>Chaque Hotfix (coup fourré)</td><td>+${SCORING.coupFourre}</td></tr>
        <tr><td>Transfert terminé</td><td>${SCORING.tripCompleted}</td></tr>
        <tr><td>… après épuisement de la pioche (action retardée)</td><td>+${SCORING.delayedAction}</td></tr>
        <tr><td>… sans aucune carte Fibre (256)</td><td>+${SCORING.safeTrip}</td></tr>
        <tr><td>… adversaires à 0 byte (capot)</td><td>+${SCORING.shutout}</td></tr>
        <tr><td>… avec Allonge jusqu’à ${TARGET}</td><td>+${SCORING.extension}</td></tr>
      </table></div>
      <div><h3>Correspondance Mille Bornes</h3><p>Bornes → Bytes (25→16, 50→32, 75→64, 100→128, 200→256) · Feu rouge/vert → DENY/ALLOW · Limite de vitesse → Bandwidth Throttle · Panne d’essence → Panne de courant · Crevaison → System Crash · Accident → Coup de pelleteuse · Véhicule prioritaire → Accès prioritaire · Citerne → Onduleur · Increvable → Hot Standby · As du volant → Redondance.</p></div>`,
  };
  const el = openModal('rules', `
    <button class="icon-btn modal-x" data-x="close" aria-label="Fermer">${ICONS.x}</button>
    <h2>man 1024bytes</h2>
    <div class="tabs" role="tablist">
      <button role="tab" data-tab="but" aria-selected="true">Règles</button>
      <button role="tab" data-tab="cartes" aria-selected="false">Les 106 cartes</button>
      <button role="tab" data-tab="options" aria-selected="false">Options</button>
      <button role="tab" data-tab="score" aria-selected="false">Score</button>
    </div>
    <div class="rules" id="rulesBody">${tabs.but}</div>`, { wide: true });
  el.onclick = (e) => {
    if (e.target.closest('[data-x="close"]')) { closeModal(); return; }
    const t = e.target.closest('[data-tab]');
    if (!t) return;
    $$('[data-tab]', el).forEach((b) => b.setAttribute('aria-selected', b === t));
    $('#rulesBody').innerHTML = tabs[t.dataset.tab];
  };
}

// ------------------------------------------------------------------ démarrage

initHome();
initGameUI();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) document.title = '1024 Bytes — le Mille Bornes des geeks';
});

// Reprise d'une partie en ligne après rechargement de la page
if (hasPendingRoom() && location.protocol !== 'file:') {
  pendingResume = true;
  session = new RemoteSession();
  bindSession(session);
  session.connect();
}
