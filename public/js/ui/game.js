// La partie : reçoit les vues du moteur, les joue l'une après l'autre et branche les commandes.

import { $, esc, fmt, store, showScreen, currentScreen, setHTML } from './dom.js';
import { closeDialog, currentDialog } from './dialog.js';
import { EVENTS } from '../events.js';
import { CONTRACTS } from '../contracts.js';
import { ICONS } from '../art/icons.js';
import { avatarSVG } from '../art/portraits.js';
import { sfx, setMuted, isMuted, unlock } from '../audio.js';
import { S, isMyTurn, canAct, cardById } from './state.js';
import { initTable, renderTable, resetTable, lcdMessage, showBubble, floatGain } from './table.js';
import { initHand, renderHand, resetHand, orderedHand, sortHand, moveSelected, select, deselect, quickPlay, discard } from './hand.js';
import { initDash, renderDash, renderPiles, drawCard, clearDrawPending, askAdvice, pass } from './dash.js';
import { animate, origins, notice, reshuffle, deal, clearFx, pause } from './fx.js';
import { openCaptcha, openExtension, openRound, openMatch, openScores, updateReady, celebrate, confirmQuit } from './results.js';
import { openRules, openContract, renderDrawer, toggleDrawer, drawerOpen } from './help.js';

const TITLE = '1024 Bytes';
const EMOTES = ['GG', 'Bien joué !', 'Aïe…', 'It’s always DNS', 'Ça marche sur ma machine', 'C’est pas un bug, c’est une feature', 'Merci pour le patch', 'sudo rm -rf ta-connexion', '404 : chance not found', 'Mise en prod vendredi 17 h', 'Vous avez essayé de redémarrer ?', 'RTFM'];

let actions = { onHome() {}, onAgain() {} };
const queue = [];
let pumping = false;
let generation = 0; // une nouvelle partie invalide les animations de la précédente
let staged = null; // animation de la carte jouée, tant qu'elle occupe la table

// ------------------------------------------------------------------ file des vues

export function onState(view) {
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
  if (S.selected && !cardById(S.selected)) { S.selected = null; S.pair = false; }
  if (S.advice && S.advice.seq !== v.seq) S.advice = null;

  let landed = false;
  const land = () => { if (landed) return; landed = true; renderTable(v, !fast); renderPiles(v); renderTop(); };

  const recycled = v.reshuffles > prev.reshuffles;
  const incoming = fresh && la.type === 'draw' && la.by === v.you && !fast ? v.hand.find((c) => !prev.hand.some((h) => h.id === c.id))?.id : null;
  renderHand({ arriving: incoming });
  renderDash();
  if (fresh && !fast) { staged = animate(la, from, prev, land); await staged; staged = null; }
  if (gen !== generation) return;
  land();
  if (recycled && !fast) await reshuffle();
  if (gen !== generation) return;
  renderHand();
  renderDrawer();
  gains(prev, v);
  if (!fast) await incidents(prev, v);
  if (gen !== generation) return;
  lcdMessage(v);
  announce(v);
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

/** Événements réseau et contrats remplis : ce qui arrive à toute la table. */
async function incidents(prev, v) {
  for (const c of v.contracts) {
    if (c.by != null && prev.contracts.find((x) => x.id === c.id)?.by == null) {
      const d = CONTRACTS[c.id];
      sfx('contract');
      lcdMessage(v, { lines: ['CONTRAT REMPLI', `${(c.by === v.you ? 'vous' : v.players[c.by].name).toUpperCase()} +${d.pts} PTS`], tone: 'good' });
      if (isOver(v)) continue;
      await pause(1100);
    }
  }
  if (v.lastEvent && v.lastEvent.seq !== prev.lastEvent?.seq) {
    const ev = EVENTS[v.lastEvent.id];
    sfx('event');
    lcdMessage(v, { lines: ['ÉVÉNEMENT RÉSEAU', ev.led], tone: 'wait' });
    await notice({ title: ev.name, text: ev.desc, note: ev.quote, ms: 3600 });
  }
}

async function newRound(prev, v, gen) {
  S.view = v;
  S.selected = null; S.pair = false; S.advice = null; S.lastPlay = null;
  resetHand();
  closeDialog();
  clearFx();
  renderTable(v, !!prev);
  renderPiles(v);
  renderHand();
  renderDash();
  renderTop();
  renderDrawer();
  sfx('shuffle');
  if (!isOver(v)) lcdMessage(v, { lines: [`MANCHE ${v.round}`, `OBJECTIF ${v.goal} BYTES`] });
  announce(v);
  // Une manche toute neuve commence par la distribution ; une partie reprise, non.
  const brandNew = !v.lastAction && !isOver(v);
  await Promise.all([pause(prev ? 1500 : 1100), brandNew && !document.hidden ? deal(orderedHand(v), v.players.map((_, i) => i).filter((i) => i !== v.you)) : null]);
  if (gen !== generation) return;
  lcdMessage(v);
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
  if (before && !isOver(before)) {
    await pause(1300); // le temps de voir le fichier arriver
    if (gen !== generation) return;
    celebrate(v);
  }
  if (v.phase === 'matchOver') openMatch({ onAgain: actions.onAgain, onHome: actions.onHome, onLobby: () => S.session.send({ t: 'lobby' }) });
  else openRound();
}

function announce(v) {
  const line = [...v.log].reverse().find((l) => l.kind !== 'comment');
  if (line) $('#announcer').textContent = line.text;
}

function renderTop() {
  const v = S.view;
  const ev = v.activeEvent && EVENTS[v.activeEvent.id];
  const target = v.config.targetScore;
  const best = Math.max(1, ...v.players.map((p) => p.score));
  const scores = v.players.map((p) => `<span class="${p.score === best ? 'lead' : ''}" title="Score de ${esc(p.name)}"><span class="face">${avatarSVG(p.avatar)}</span><b class="num">${fmt(p.score)}</b></span>`).join('');
  setHTML($('#matchInfo'), `<span class="narrow">${ICONS.trophy}<b class="num">${target > 0 ? fmt(v.players[v.you].score) : 'Scores'}</b></span><span class="wide">Manche <b class="num">${v.round}</b></span>${target > 0 ? `<span class="wide length">Match en <b class="num">${fmt(target)}</b> points</span><span class="scores">${scores}</span>` : ''}${S.room ? `<span class="wide">Salon <b>${esc(S.room.code)}</b></span>` : ''}${ev ? `<span class="alert" title="${esc(ev.desc)}">${esc(ev.name)}</span>` : ''}`);
}

// ------------------------------------------------------------------ messages de la session

/** Une réplique attend la fin de la scène en cours : un Hotfix mérite toute la table. */
export function onEmote(seat, text) {
  const gen = generation;
  const show = () => { if (S.view && gen === generation) { showBubble(seat, text); sfx('emote'); } };
  if (staged) staged.then(show, show); else show();
}

export function onAdvice(msg) {
  if (!canAct() || msg.seq !== S.view.seq) return;
  S.advice = { seq: msg.seq, action: msg.action, why: msg.why };
  S.selected = null;
  S.pair = false;
  if (msg.action.type === 'draw') { S.advice = null; return; }
  sfx('select');
  refresh();
}

export function resetGame() {
  generation += 1;
  pumping = false;
  staged = null;
  queue.length = 0;
  Object.assign(S, { view: null, selected: null, pair: false, order: [], advice: null, lastPlay: null });
  closeDialog();
  clearFx();
  resetHand();
  resetTable();
  toggleDrawer(null);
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
  if (/^[1-9]$/.test(key)) { const c = orderedHand()[Number(key) - 1]; if (c) select(c.id); return; }
  if (e.shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight') && S.selected) { e.preventDefault(); moveSelected(key === 'ArrowLeft' ? -1 : 1); return; }
  switch (key) {
    case ' ': if (isMyTurn() && S.view.mustDraw && !onButton) { e.preventDefault(); drawCard(); } break;
    case 'Enter': if (S.selected && !onButton) { e.preventDefault(); quickPlay(S.selected); } break;
    case 'Delete': case 'Backspace': if (S.selected) { e.preventDefault(); discard(S.selected); } break;
    case 'Escape': if (S.selected || S.advice) deselect(); else if (drawerOpen()) toggleDrawer(null); break;
    case 'c': askAdvice(); break;
    case 'p': pass(); break;
    case 't': sortHand(); break;
    case 'h': toggleDrawer('cheat'); break;
    case 'j': toggleDrawer('log'); break;
  }
}

/** @param {{onHome:Function, onAgain:Function}} a */
export function initGame(a) {
  actions = a;
  initTable();
  initHand(refresh);
  initDash();
  $('#btnSort').innerHTML = ICONS.sort;
  $('#btnSort').onclick = sortHand;
  $('#btnCheat').innerHTML = ICONS.shield;
  $('#btnLog').innerHTML = ICONS.log;
  $('#btnEmote').innerHTML = ICONS.chat;
  $('#btnHelp').innerHTML = ICONS.help;
  $('#btnQuit').innerHTML = ICONS.exit;
  $('#btnCheat').onclick = () => toggleDrawer('cheat');
  $('#btnLog').onclick = () => toggleDrawer('log');
  $('#btnHelp').onclick = () => openRules();
  $('#btnQuit').onclick = () => confirmQuit(actions.onHome);
  $('#matchInfo').onclick = () => { if (S.view) openScores(); };
  const syncSound = () => {
    $('#btnSound').innerHTML = isMuted() ? ICONS.mute : ICONS.sound;
    $('#btnSound').setAttribute('aria-label', isMuted() ? 'Remettre le son' : 'Couper le son');
    $('#btnSound').title = isMuted() ? 'Remettre le son' : 'Couper le son';
  };
  syncSound();
  $('#btnSound').onclick = () => { setMuted(!isMuted()); syncSound(); unlock(); sfx('select'); };

  const menu = $('#emoteMenu');
  menu.innerHTML = EMOTES.map((t) => `<button>${esc(t)}</button>`).join('');
  const toggle = (open) => { menu.hidden = !open; $('#btnEmote').setAttribute('aria-expanded', open); };
  $('#btnEmote').onclick = () => toggle(menu.hidden);
  menu.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) { S.session?.send({ t: 'emote', text: b.textContent }); toggle(false); }
  };
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#emoteMenu, #btnEmote')) toggle(false); });
  $('#contracts').addEventListener('click', (e) => { const b = e.target.closest('[data-contract]'); if (b) openContract(b.dataset.contract); });
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = TITLE; });
}

