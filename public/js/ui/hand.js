// La main du joueur : cartes placées à la main (transitions fluides), sélection, tri, glisser-déposer.

import { $, $$, canHover, toast } from './dom.js';
import { CARD_TYPES, CATEGORY_LABEL } from '../cards.js';
import { cardSVG } from '../art/card-art.js';
import { sfx } from '../audio.js';
import { S, act, canAct, cardById, isMyTurn } from './state.js';
import { renderTargets } from './table.js';

const CAT_ORDER = { distance: 0, remedy: 1, hazard: 2, safety: 3, hack: 4 };
const TYPE_ORDER = Object.keys(CARD_TYPES);
const nodes = new Map(); // id de carte → bouton
let onChange = () => {};
let suppressClick = false;
let dragging = null;

/** Ma main dans l'ordre choisi : chaque carte garde sa place, les nouvelles arrivent à droite. */
export function orderedHand(v = S.view) {
  const byId = new Map(v.hand.map((c) => [c.id, c]));
  S.order = S.order.filter((id) => byId.has(id));
  for (const c of v.hand) if (!S.order.includes(c.id)) S.order.push(c.id);
  return S.order.map((id) => byId.get(id));
}

export function sortHand() {
  if (!S.view) return;
  S.order = orderedHand().slice().sort((a, b) => {
    const [da, db] = [CARD_TYPES[a.type], CARD_TYPES[b.type]];
    return (CAT_ORDER[da.cat] - CAT_ORDER[db.cat]) || (TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));
  }).map((c) => c.id);
  sfx('card');
  renderHand();
}

export function moveSelected(delta) {
  const i = S.order.indexOf(S.selected);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= S.order.length) return;
  [S.order[i], S.order[j]] = [S.order[j], S.order[i]];
  sfx('card');
  renderHand();
}

/** Position de chaque carte : côte à côte si la place le permet, en éventail serré sinon. */
function layout(cards) {
  const hand = $('#hand');
  const W = hand.clientWidth;
  const H = hand.clientHeight;
  const lift = Math.min(22, H * 0.12);
  const n = cards.length;
  // Sur un écran étroit, la largeur se règle sur une main de 7 : chaque carte garde visibles son emblème et son nom.
  const h = Math.min(H - lift - (canHover ? 20 : 4), 196, (W / (1 + 0.6 * (Math.max(n, 7) - 1))) * 1.4);
  const w = h / 1.4;
  const gap = n > 1 ? Math.min(w + 10, (W - w) / (n - 1)) : 0;
  const x0 = (W - (gap * (n - 1) + w)) / 2;
  hand.style.setProperty('--cw', `${w}px`);
  hand.style.setProperty('--ch', `${h}px`);
  hand.classList.toggle('short', w < 100 || (n > 1 && gap < w * 0.72)); // étiquettes courtes : voir cardSVG()
  return cards.map((_, i) => x0 + gap * i);
}

/** @param {{arriving?:string, hand?:object[]}} [o] arriving : carte en vol vers la main, invisible jusqu'à l'atterrissage ; hand : main à montrer en attendant */
export function renderHand({ arriving = null, hand: kept = null } = {}) {
  const v = kept ? { ...S.view, hand: kept } : S.view;
  const hand = $('#hand');
  const cards = orderedHand(v);
  const mine = canAct(v);
  const xs = layout(cards);
  const sel = cardById(S.selected);
  const pairId = S.pair && sel?.pair;
  hand.classList.toggle('idle', !mine);
  cards.forEach((c, i) => {
    const d = CARD_TYPES[c.type];
    let b = nodes.get(c.id);
    if (!b) {
      b = document.createElement('button');
      b.className = 'card fresh';
      b.dataset.id = c.id;
      b.setAttribute('role', 'option');
      b.innerHTML = `<span class="seat">${cardSVG(c.type)}</span><span class="key num" aria-hidden="true"></span>`;
      b.style.setProperty('--x', `${xs[i]}px`);
      nodes.set(c.id, b);
      hand.append(b);
      requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove('fresh')));
    }
    const playable = mine && c.targets.length > 0;
    const picked = c.id === S.selected || c.id === pairId;
    b.classList.toggle('playable', playable);
    b.classList.toggle('dim', mine && !playable && !picked);
    b.classList.toggle('selected', picked);
    b.classList.toggle('twin', !!sel?.pair && sel.pair === c.id && !S.pair);
    b.classList.toggle('arriving', c.id === arriving);
    b.classList.toggle('useless', !!c.useless);
    b.style.setProperty('--x', `${xs[i]}px`);
    b.style.zIndex = i + 1;
    b.setAttribute('aria-selected', picked);
    b.setAttribute('aria-label', `${d.name}, ${CATEGORY_LABEL[d.cat]}${playable ? ', jouable' : mine ? `, injouable : ${c.reason || ''}` : ''}`);
    $('.key', b).textContent = i < 9 ? i + 1 : '';
    // L'ordre du document suit l'ordre visuel, pour la navigation au clavier.
    if (hand.children[i] !== b && !dragging) hand.insertBefore(b, hand.children[i] || null);
  });
  const ids = new Set(cards.map((c) => c.id));
  nodes.forEach((b, id) => { if (!ids.has(id)) { b.remove(); nodes.delete(id); } });
  renderTargets(mine ? sel : null);
}

export const cardNode = (id) => nodes.get(id) || null;
export function resetHand() { nodes.forEach((b) => b.remove()); nodes.clear(); S.order = []; }

// ------------------------------------------------------------------ sélection et coups

export function select(id) {
  const card = cardById(id);
  if (!card) return;
  const cur = cardById(S.selected);
  S.ask = null;
  // Toucher la jumelle d'une carte sélectionnée les fait partir ensemble.
  if (cur?.pair && cur.id !== id && (cur.pair === id || card.type === cur.type)) S.pair = !S.pair;
  else if (S.selected === id && S.pair) S.pair = false;
  else { S.selected = S.selected === id ? null : id; S.pair = false; }
  sfx('select');
  onChange();
}

export function deselect() {
  // Refuser de jeter une botte ramène à la carte choisie ; annuler encore la repose.
  if (S.ask === 'discard') S.ask = null; else { S.ask = null; S.selected = null; S.pair = false; }
  onChange();
}

export function play(id, target, pairId) {
  const c = cardById(id);
  if (!c || !isMyTurn()) return;
  if (S.view.mustDraw) { toast('Piochez d’abord une carte.'); return; }
  const to = c.hits?.includes(target) ? c.targets[0] : target; // un DDoS part sur tous ceux qu'il touche, quelle que soit la ligne choisie
  if (!c.targets.includes(to)) { toast(c.reason || 'Ce coup est impossible.', 'err'); sfx('error'); return; }
  S.selected = null; S.pair = false; S.ask = null;
  act({ type: 'play', cardId: id, target: to, ...(pairId ? { pairId } : {}) });
}

/** Jette une carte. Une botte demande confirmation : personne ne la jette exprès. */
export function discard(id, sure = false) {
  const c = cardById(id);
  if (!isMyTurn() || !c) return;
  if (S.view.mustDraw) { toast('Piochez d’abord une carte.'); return; }
  if (CARD_TYPES[c.type].cat === 'safety' && !sure) { S.selected = id; S.pair = false; S.ask = 'discard'; onChange(); return; }
  S.selected = null; S.pair = false; S.ask = null;
  act({ type: 'discard', cardId: id });
}

/** Joue la carte si sa cible est évidente, sinon la sélectionne pour choisir. */
export function quickPlay(id) {
  const c = cardById(id);
  if (!c || !isMyTurn()) return;
  if (S.view.mustDraw) { toast('Piochez d’abord une carte.'); return; }
  if (c.targets.length === 1) play(id, c.targets[0], S.pair && S.selected === id ? c.pair : undefined);
  else if (c.targets.length > 1) { S.selected = id; S.pair = false; onChange(); toast('Choisissez qui viser.'); } else { toast(c.reason || 'Cette carte est injouable pour l’instant.', 'err'); sfx('error'); }
}

// ------------------------------------------------------------------ glisser-déposer

function startDrag(e) {
  if (e.button !== 0 || dragging) return; // un second doigt n'interrompt pas la carte déjà en main
  const btn = e.target.closest('.card');
  const card = btn && cardById(btn.dataset.id);
  if (!card) return;
  const hand = $('#hand');
  const start = { x: e.clientX, y: e.clientY };
  const rect = btn.getBoundingClientRect();
  let ghost = null;
  let hover = null;

  const zoneAt = (x, y) => {
    const r = hand.getBoundingClientRect();
    if (y > r.top + 6 && x > r.left - 30 && x < r.right + 30) return { act: 'reorder' };
    if (!canAct()) return null;
    const el = document.elementFromPoint(x, y)?.closest('[data-drop]');
    if (!el) return null;
    if (el.dataset.drop === 'bin') return { act: 'discard', el };
    const seat = Number(el.dataset.drop.split(':')[1]);
    return (card.hits || card.targets).includes(seat) ? { act: 'play', el, seat } : null;
  };

  const move = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    const dx = ev.clientX - start.x;
    const dy = ev.clientY - start.y;
    if (!ghost) {
      if (Math.hypot(dx, dy) < 8) return;
      dragging = card.id;
      ghost = document.createElement('div');
      ghost.className = 'ghost';
      ghost.style.width = `${rect.width}px`;
      ghost.innerHTML = cardSVG(card.type);
      $('#fx').append(ghost);
      btn.classList.add('dragging');
      document.body.classList.add('is-dragging');
      if (canAct()) { renderTargets(card); $('#bin').classList.add('ready'); }
    }
    ghost.style.transform = `translate(${ev.clientX - rect.width / 2}px, ${ev.clientY - rect.height * 0.55}px) rotate(${Math.max(-8, Math.min(8, dx / 30))}deg)`;
    const z = zoneAt(ev.clientX, ev.clientY);
    if (hover?.el !== z?.el) { hover?.el?.classList.remove('over'); z?.el?.classList.add('over'); }
    hover = z;
    if (z?.act === 'reorder') {
      const others = S.order.filter((id) => id !== card.id);
      const at = others.findIndex((id) => { const r = nodes.get(id).getBoundingClientRect(); return ev.clientX < r.left + r.width / 2; });
      const next = others.slice();
      next.splice(at < 0 ? others.length : at, 0, card.id);
      if (next.join() !== S.order.join()) { S.order = next; renderHand(); if (canAct()) renderTargets(card); }
    }
  };
  const up = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    if (!ghost) return;
    dragging = null;
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 60);
    ghost.remove();
    btn.classList.remove('dragging');
    document.body.classList.remove('is-dragging');
    $('#bin').classList.remove('ready');
    $$('.over').forEach((el) => el.classList.remove('over'));
    const z = ev.type === 'pointerup' ? zoneAt(ev.clientX, ev.clientY) : null;
    if (z?.act === 'discard') discard(card.id);
    else if (z?.act === 'play') play(card.id, z.seat, S.pair && S.selected === card.id ? card.pair : undefined);
    else { sfx('card'); onChange(); }
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

export function initHand(change) {
  onChange = change;
  const hand = $('#hand');
  hand.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; return; }
    const b = e.target.closest('.card');
    if (b) select(b.dataset.id);
  });
  hand.addEventListener('dblclick', (e) => {
    const b = e.target.closest('.card');
    if (b) quickPlay(b.dataset.id);
  });
  hand.addEventListener('pointerdown', startDrag);
  hand.addEventListener('dragstart', (e) => e.preventDefault());
  new ResizeObserver(() => { if (S.view) renderHand(); }).observe(hand);

  // Cibles : les lignes des joueurs.
  const aim = (e) => {
    const lane = e.target.closest('.lane.target');
    const c = lane && cardById(S.selected);
    if (c) play(c.id, Number(lane.dataset.seat), S.pair ? c.pair : undefined);
    return !!c;
  };
  $('#track').addEventListener('click', (e) => { if (aim(e)) e.stopImmediatePropagation(); }); // sinon, le module ouvre la fiche du joueur
  $('#track').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && aim(e)) { e.preventDefault(); e.stopPropagation(); } });
}
