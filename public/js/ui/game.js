// La partie : reçoit les vues du moteur, les joue l'une après l'autre et branche les commandes.

import { $, esc, fmt, store, showScreen, currentScreen, setHTML, toast } from './dom.js';
import { closeDialog, currentDialog, watchDialogs } from './dialog.js';
import { CARD_TYPES } from '../cards.js';
import { EVENTS } from '../events.js';
import { CONTRACTS } from '../contracts.js';
import { SCORING } from '../engine.js';
import { FILES, PERKS } from '../files.js';
import { ICONS } from '../art/icons.js';
import { avatarSVG } from '../art/portraits.js';
import { sfx, setMuted, isMuted, unlock } from '../audio.js';
import { S, isMyTurn, cardById } from './state.js';
import { initTable, renderTable, resetTable, lcdMessage, showBubble, floatGain } from './table.js';
import { initHand, renderHand, resetHand, orderedHand, sortHand, moveSelected, select, deselect, quickPlay, discard } from './hand.js';
import { initDash, renderDash, renderPiles, drawCard, clearDrawPending, pass } from './dash.js';
import { animate, origins, notice, reshuffle, deal, clearFx, pause } from './fx.js';
import { openCaptcha, openExtension, openRound, openMatch, openScores, updateReady, celebrate, confirmQuit } from './results.js';
import { openRules, openContract, openPlayer, renderLog, toggleLog, logOpen } from './help.js';

const TITLE = '1024 Bytes';
const EMOTES = ['GG', 'Bien joué !', 'Aïe…', 'It’s always DNS', 'Ça marche sur ma machine', 'C’est pas un bug, c’est une feature', 'Merci pour le patch', 'sudo rm -rf ta-connexion', '404 : chance not found', 'Mise en prod vendredi 17 h', 'Vous avez essayé de redémarrer ?', 'RTFM'];

const READING = ['rules', 'contract', 'player', 'scores', 'quit']; // fenêtres que le joueur ouvre : les robots l'attendent (solo)

let actions = { onHome() {}, onAgain() {} };
const queue = [];
let pumping = false;
let generation = 0; // une nouvelle partie invalide les animations de la précédente
let quips = []; // répliques qui attendent que le coup qu'elles commentent soit montré

// ------------------------------------------------------------------ file des vues

export function onState(view) {
  view.at = performance.now(); // le temps restant qu'elle annonce court depuis cet instant
  queue.push(view);
  if (!pumping) pump();
}

async function pump() {
  pumping = true;
  const gen = generation;
  try {
    while (queue.length && gen === generation) {
      const v = queue.shift();
      // Onglet caché ou retard accumulé : on rattrape sans animation.
      await apply(v, document.hidden || queue.length > 4, gen);
    }
  } catch (err) {
    console.error(err);
  } finally {
    if (gen === generation) pumping = false;
  }
}

const isOver = (v) => v?.phase === 'roundOver' || v?.phase === 'matchOver';

async function apply(v, fast, gen) {
  const prev = S.view;
  clearDrawPending();
  if (currentScreen() !== 'game') showScreen('game');

  if (!prev || v.round !== prev.round) { await newRound(prev, v, gen); return; }

  const la = v.lastAction;
  const fresh = !!la && la.n !== prev.lastAction?.n;
  const from = fresh && !fast ? origins(la, prev) : {};

  S.view = v;
  if (fresh && la.type !== 'draw') S.lastPlay = la;
  if (fresh || !isMyTurn(v)) S.ask = null;
  if (S.selected && !cardById(S.selected)) { S.selected = null; S.pair = false; }

  // Un événement réseau change la table et les mains au moment où sa fenêtre s'ouvre, pas avant.
  const event = !fast && v.lastEvent && v.lastEvent.seq !== prev.lastEvent?.seq ? v.lastEvent.id : null;
  const stopped = fresh && (la.coupFourre || la.proxied);
  S.flight = fresh && !fast && la.type !== 'draw' && (la.by !== v.you || event || stopped || la.type === 'hotline') ? prev : null;
  const kept = event && EVENTS[event].hands ? handBefore(prev, v, la) : null;
  // La carte que l'attaque va faire sortir de ma main y reste jusque-là : la surprise se joue sur la table.
  const surprise = fresh && !fast && la.by !== v.you && la.target === v.you && (stopped || la.stolen);
  const leave = () => { if (surprise) renderHand({ hand: kept }); };
  let told = null;
  let landed = false;
  const land = () => {
    if (landed) return;
    landed = true;
    S.flight = null;
    renderTable(v, !fast); renderPiles(v); renderTop(); renderDash();
    gains(prev, v);
    if (event) { renderHand(); told = tellEvent(v); }
  };

  const recycled = v.reshuffles > prev.reshuffles;
  // Une carte qui m'arrive reste cachée jusqu'à la fin de son vol.
  const incoming = fresh && !fast && la.by === v.you && (la.type === 'draw' || la.type === 'hotline' || la.stolen) ? v.hand.find((c) => !prev.hand.some((h) => h.id === c.id))?.id : null;
  renderHand({ arriving: incoming, hand: surprise ? prev.hand : kept });
  renderDash();
  if (fresh && !fast) await animate(la, from, prev, land, leave);
  if (gen !== generation) return;
  land();
  await told;
  if (recycled && !fast) await reshuffle();
  if (v.deckExhausted && !prev.deckExhausted && !isOver(v) && !fast) await notice({ title: 'Pioche épuisée', text: 'La corbeille ne se recycle plus : la manche continue avec les cartes en main.', note: `Le premier qui finit gagne ${SCORING.delayedAction} points de plus.`, ms: 3600 });
  if (gen !== generation) return;
  renderHand();
  renderLog();
  if (!fast) await contractsFilled(prev, v);
  if (gen !== generation) return;
  lcdMessage(v);
  announce(v);
  speak();
  await transitions(prev, v, gen);
}

/** Chiffres qui s'envolent quand un total change. */
function gains(prev, v) {
  v.players.forEach((p, i) => {
    const d = p.total - (prev.players[i]?.total ?? 0);
    if (d) floatGain(i, `${d > 0 ? '+' : '−'}${Math.abs(d)}`, d < 0);
    const left = v.goal - p.total;
    if (d > 0 && left > 0 && left <= 64 && left + d > 64) sfx(i === v.you ? 'safety' : 'heartbeat');
  });
}

async function contractsFilled(prev, v) {
  for (const c of v.contracts) {
    if (c.by != null && prev.contracts.find((x) => x.id === c.id)?.by == null) {
      const d = CONTRACTS[c.id];
      sfx('contract');
      lcdMessage(v, { lines: ['CONTRAT REMPLI', `${(c.by === v.you ? 'vous' : v.players[c.by].name).toUpperCase()} +${d.pts} PTS`], tone: 'good' });
      if (isOver(v)) continue;
      await pause(c.by === v.you ? 1700 : 1100);
    }
  }
  const next = v.contracts.find((c) => c.by == null && !prev.contracts.some((x) => x.id === c.id));
  if (next && !isOver(v)) {
    lcdMessage(v, { lines: ['NOUVEAU CONTRAT', CONTRACTS[next.id].name.toUpperCase()], tone: 'info' });
    await pause(900);
  }
}

/** Ma main juste avant l'événement : sans les cartes que le coup vient de prendre. */
function handBefore(prev, v, la) {
  const gone = [la?.card, la?.pair, la?.coupFourre].map((c) => c?.id);
  const taken = la?.target === v.you && la.by !== v.you && (la.proxied ? 'proxy' : la.stolen);
  if (taken) gone.push(prev.hand.find((c) => c.type === taken && !v.hand.some((h) => h.id === c.id))?.id);
  return prev.hand.filter((c) => !gone.includes(c.id));
}

/** Fenêtre d'un événement réseau, avec la carte qu'il me prend et celle qu'il me donne. */
function tellEvent(v) {
  const { id, lost, got } = v.lastEvent;
  const ev = EVENTS[id];
  const change = [lost && `perdez ${CARD_TYPES[lost].name}`, got && `recevez ${CARD_TYPES[got].name}`].filter(Boolean).join(' et ');
  sfx('event');
  lcdMessage(v, { lines: ['ÉVÉNEMENT RÉSEAU', ev.led], tone: 'wait' });
  return notice({ title: ev.name, text: ev.desc, note: change ? `Vous ${change}.` : ev.quote, ms: 3600 });
}

/** Le fichier envoyé à la manche précédente sert maintenant : dire à qui, et comment. */
const tellPerk = (v, { by, perk, file }) => {
  sfx('remedy');
  return notice({ title: `Avantage ${by === v.you ? 'pour vous' : `pour ${v.players[by].name}`}`, text: PERKS[perk].desc, note: `Grâce à ${FILES[file]?.name || 'son fichier'}, envoyé à la manche précédente.`, ms: 2800 });
};

async function newRound(prev, v, gen) {
  S.view = v;
  S.selected = null; S.pair = false; S.lastPlay = null; S.flight = null; S.ask = null;
  quips = [];
  resetHand();
  closeDialog();
  clearFx();
  renderTable(v, !!prev);
  renderPiles(v);
  renderHand();
  renderDash();
  renderTop();
  renderLog();
  sfx('shuffle');
  if (!isOver(v)) lcdMessage(v, { lines: [`MANCHE ${v.round}`, `OBJECTIF ${v.goal} BYTES`] });
  announce(v);
  // Une manche toute neuve commence par la distribution ; une partie reprise, non.
  const brandNew = !v.lastAction && !isOver(v);
  await Promise.all([pause(prev ? 1500 : 1100), brandNew && !document.hidden ? deal(orderedHand(v), v.players.map((_, i) => i).filter((i) => i !== v.you)) : null]);
  if (gen !== generation) return;
  lcdMessage(v);
  if (brandNew) for (const p of v.perks) await tellPerk(v, p);
  if (gen !== generation) return;
  if (S.novice) { S.novice = false; openRules(); }
  await transitions(prev, v, gen);
}

// ------------------------------------------------------------------ changements de phase

async function transitions(prev, v, gen) {
  const before = prev && prev.round === v.round ? prev : null;
  if (isMyTurn(v) && !(before && isMyTurn(before))) {
    sfx('turn');
    if (document.hidden) document.title = `À vous de jouer | ${TITLE}`;
  }
  if (!isMyTurn(v)) document.title = TITLE;
  if (isMyTurn(v) && v.mustDraw && store.get('autoDraw', false)) setTimeout(() => { if (gen === generation) drawCard(); }, 320);

  const kind = currentDialog()?.kind;
  const captcha = v.phase === 'captcha' && v.current === v.you;
  const extension = v.phase === 'extension' && v.current === v.you;
  if (captcha && kind !== 'captcha') { await pause(350); openCaptcha(); } else if (!captcha && kind === 'captcha') closeDialog();
  if (extension && kind !== 'extension') { await pause(700); openExtension(); } else if (!extension && kind === 'extension') closeDialog();

  if (!isOver(v)) return;
  if (kind === 'round') { updateReady(); return; }
  if (kind === 'match') return;
  // Page rechargée juste après le dernier coup : le relevé et le fichier restent à montrer.
  const reloaded = !prev && !!S.session?.setup && S.session.setup.claimed !== v.round;
  if (reloaded || (before && !isOver(before))) {
    if (before) await pause(1300); // le temps de voir le fichier arriver
    if (gen !== generation) return;
    celebrate(v);
  }
  const podium = () => openMatch({ onAgain: actions.onAgain, onHome: actions.onHome, onLobby: () => S.session.send({ t: 'lobby' }) });
  if (v.phase !== 'matchOver') openRound({ onQuit: actions.onHome });
  else if (before || reloaded) openRound({ podium }); // la dernière manche a droit à son relevé et à son fichier, comme les autres
  else podium();
}

function announce(v) {
  const line = [...v.log].reverse().find((l) => l.kind !== 'comment');
  if (line) $('#announcer').textContent = line.text;
}

function renderTop() {
  const v = S.view;
  const ev = v.activeEvent && EVENTS[v.activeEvent.id];
  const target = v.config.targetScore;
  $('#btnEmote').hidden = !S.session?.online; // les robots ne répondent pas
  const best = Math.max(1, ...v.players.map((p) => p.score));
  const scores = v.players.map((p) => `<span class="${p.score === best ? 'lead' : ''}" title="Score de ${esc(p.name)}"><span class="face">${avatarSVG(p.avatar)}</span><b class="num">${fmt(p.score)}</b></span>`).join('');
  setHTML($('#matchInfo'), `<span class="narrow">${ICONS.trophy}<b class="num">${target > 0 ? fmt(v.players[v.you].score) : 'Scores'}</b></span><span class="wide">Manche <b class="num">${v.round}</b></span>${target > 0 ? `<span class="wide length">Match en <b class="num">${fmt(target)}</b> points</span><span class="scores">${scores}</span>` : ''}${S.room ? `<span class="wide">Salon <b>${esc(S.room.code)}</b></span>` : ''}${ev ? `<span class="alert" title="${esc(ev.desc)}">${esc(ev.name)}</span>` : ''}`);
}

// ------------------------------------------------------------------ messages de la session

/** `after` : numéro du coup que la réplique commente. Elle attend qu'il ait fini de se jouer à l'écran. */
export function onEmote(seat, text, after = 0) {
  quips.push({ seat, text, after });
  if (!pumping) speak();
}

function speak() {
  if (!S.view) return;
  const n = S.view.lastAction?.n ?? 0;
  const due = quips.filter((q) => q.after <= n);
  quips = quips.filter((q) => q.after > n);
  for (const { seat, text } of due) {
    // Une fenêtre ouverte cache la table : la réplique passe par-dessus.
    if (currentDialog()) toast(`${S.view.players[seat].name} : «\u00a0${text}\u00a0»`); else showBubble(seat, text);
    sfx('emote');
  }
}

/** Connexion perdue ou retrouvée, en ligne : le tableau de bord le dit, et rien ne se joue en attendant. */
export function onNet(lost) {
  S.offline = lost;
  if (S.view) renderDash();
}

export function resetGame() {
  generation += 1;
  pumping = false;
  quips = [];
  queue.length = 0;
  Object.assign(S, { view: null, selected: null, pair: false, order: [], lastPlay: null, flight: null, ask: null, offline: false, deadline: null });
  closeDialog();
  clearFx();
  resetHand();
  resetTable();
  toggleLog(false);
  $('#hand').innerHTML = '';
  $('#dash').innerHTML = ''; $('#dash').dataset.h = '';
  $('#emoteMenu').hidden = true;
  document.title = TITLE;
}

function refresh() { renderHand(); renderDash(); renderPiles(); }

// ------------------------------------------------------------------ commandes

function onKey(e) {
  if (currentScreen() !== 'game' || !S.view || currentDialog() || e.target.closest('input, select, textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // Entrée et Espace gardent leur rôle sur un bouton qui a le focus (sauf sur les cartes).
  const onButton = e.target.closest('button, a, [role="button"]') && !e.target.closest('.card');
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; // la touche, pas le caractère : sur un clavier AZERTY, « 1 » s'écrit avec Maj
  if (digit) { const c = orderedHand()[Number(digit) - 1]; if (c) select(c.id); return; }
  if (e.shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight') && S.selected) { e.preventDefault(); moveSelected(key === 'ArrowLeft' ? -1 : 1); return; }
  switch (key) {
    case ' ': if (isMyTurn() && S.view.mustDraw && !onButton) { e.preventDefault(); drawCard(); } break;
    case 'Enter':
      if (!S.selected || onButton) break;
      e.preventDefault();
      quickPlay(S.selected);
      if (S.selected) $('#dash [data-act="play"]')?.focus(); // plusieurs cibles : Entrée vise la première, Tab passe à la suivante
      break;
    case 'Tab': { // carte choisie au clavier : Tab mène droit à ses boutons
      const first = S.selected && !e.shiftKey && document.activeElement === document.body && $('#dash .dash-actions button');
      if (first) { e.preventDefault(); first.focus(); }
      break;
    }
    case 'Delete': case 'Backspace': if (S.selected) { e.preventDefault(); discard(S.selected); } break;
    case 'Escape':
      if (!$('#emoteMenu').hidden) toggleEmotes(false);
      else if (S.selected || S.ask) deselect();
      else if (logOpen()) toggleLog(false);
      break;
    case 'p': pass(); break;
    case 't': sortHand(); break;
    case 'h': case '?': openRules(); break;
    case 'j': toggleLog(); break;
  }
}

function toggleEmotes(open) {
  $('#emoteMenu').hidden = !open;
  $('#btnEmote').setAttribute('aria-expanded', open);
}

/** @param {{onHome:Function, onAgain:Function}} a */
export function initGame(a) {
  actions = a;
  initTable();
  initHand(refresh);
  initDash();
  $('#btnSort').innerHTML = ICONS.sort;
  $('#btnSort').onclick = sortHand;
  $('#btnLog').innerHTML = ICONS.log;
  $('#btnEmote').innerHTML = ICONS.chat;
  $('#btnHelp').innerHTML = `${ICONS.book}<span>Règles</span>`;
  $('#btnQuit').innerHTML = ICONS.exit;
  $('#btnLog').onclick = () => toggleLog();
  $('#btnHelp').onclick = () => openRules();
  $('#btnQuit').onclick = () => confirmQuit(actions.onHome);
  $('#matchInfo').onclick = () => { if (S.view) openScores(); };
  // Un bouton cliqué ne garde pas le focus : la prochaine touche Espace doit piocher, pas rouvrir les règles.
  $('#screen-game').addEventListener('click', (e) => { if (e.detail && !e.target.closest('.card, #dash')) document.activeElement?.blur(); }, true);
  const syncSound = () => {
    $('#btnSound').innerHTML = isMuted() ? ICONS.mute : ICONS.sound;
    $('#btnSound').setAttribute('aria-label', isMuted() ? 'Remettre le son' : 'Couper le son');
    $('#btnSound').title = isMuted() ? 'Remettre le son' : 'Couper le son';
  };
  syncSound();
  $('#btnSound').onclick = () => { setMuted(!isMuted()); syncSound(); unlock(); sfx('select'); };

  const menu = $('#emoteMenu');
  menu.innerHTML = EMOTES.map((t) => `<button>${esc(t)}</button>`).join('');
  $('#btnEmote').onclick = () => toggleEmotes(menu.hidden);
  menu.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) { S.session?.send({ t: 'emote', text: b.textContent }); toggleEmotes(false); }
  };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#emoteMenu, #btnEmote')) toggleEmotes(false); });
  $('#track').addEventListener('click', (e) => { const lane = e.target.closest('.lane'); if (lane) openPlayer(Number(lane.dataset.seat)); });
  $('#contracts').addEventListener('click', (e) => { const b = e.target.closest('[data-contract]'); if (b) openContract(b.dataset.contract); });
  document.addEventListener('keydown', onKey);
  watchDialogs((kind) => S.session?.pause?.(READING.includes(kind)));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = TITLE; });
}

