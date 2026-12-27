// La table : une carte mère, une barre d'octets par joueur, l'écran LCD, les contrats et la règle graduée.

import { $, $$, esc, fmt, setHTML, plural } from './dom.js';
import { CARD_TYPES, FAMILIES } from '../cards.js';
import { CONTRACTS } from '../contracts.js';
import { EVENTS } from '../events.js';
import { BOT_LEVELS } from '../bot.js';
import { FILES } from '../files.js';
import { DIST_COLORS } from '../art/palette.js';
import { emblemSVG } from '../art/emblems.js';
import { avatarSVG } from '../art/portraits.js';
import { mountBoard } from '../art/board.js';
import { LcdPanel } from '../art/lcd.js';
import { ByteGrid, gridFor } from '../art/bytes.js';
import { ICONS } from '../art/icons.js';
import { docSVG, perkShort } from '../payload.js';
import { S, isMyTurn, timeLeft } from './state.js';

const SAFETIES = ['root', 'ups', 'standby', 'mesh'];
const name = (t) => CARD_TYPES[t].name;
const immunity = (t) => CARD_TYPES[t].families.map((f) => name(FAMILIES[f].hazard)).join(' et ');
let missed = {}; // siège → pourquoi la carte choisie ne peut pas le viser

let lcd = null;
let builtFor = '';
let geometry = null; // taille des diodes, commune à toutes les barres
const grids = new Map(); // siège → ByteGrid

const lanes = () => $$('#track .lane');
export const laneOf = (i) => $(`#track .lane[data-seat="${i}"]`);
export const fileOf = (i) => $('.file', laneOf(i));
export const stateOf = (i) => $('.chip-state', laneOf(i));
export const plateOf = (i) => $('.plate', laneOf(i));

/** Ordre d'affichage : les adversaires dans l'ordre du tour, puis ma ligne en bas. */
const laneOrder = (v) => v.players.map((_, k) => (v.you + 1 + k) % v.players.length);

function build(v) {
  const key = v.players.map((p) => `${p.id}:${p.name}:${p.avatar}`).join('|') + v.you;
  if (key === builtFor && lanes().length) return;
  builtFor = key;
  $('#track').innerHTML = `${laneOrder(v).map((i) => {
    const p = v.players[i];
    const mine = i === v.you;
    const level = p.isBot ? `, niveau ${BOT_LEVELS[p.difficulty]?.label}` : '';
    return `<div class="lane ${mine ? 'mine' : ''}" data-seat="${i}" data-drop="seat:${i}">
      <button class="plate">
        <span class="face">${avatarSVG(p.avatar)}</span>
        <span class="who" title="${esc(p.name + level)}">${esc(p.name)}</span>
        <span class="count num" data-f="total" title="Bytes transférés">0</span>
        <span class="sockets" data-f="sockets"></span>
        <span class="facts"><span data-f="cards" title="Cartes en main"></span><span class="pts" data-f="score" title="Score du match"></span></span>
        <i class="timer" data-f="timer"></i>
      </button>
      <div class="bus">
        <i class="feed"></i>
        <canvas class="grid" data-f="grid" aria-hidden="true"></canvas>
        <div class="vals" data-f="vals"></div>
        <div class="file"><div class="doc" data-f="doc"></div><span class="chip chip-state"></span><span class="chip chip-limit"></span><div class="tags" data-f="tags"></div><div class="leak before" data-f="before"></div><div class="leak after" data-f="after"></div></div>
      </div>
      <div class="open-hand" data-f="open"></div>
    </div>`;
  }).join('')}<div class="cpu" aria-hidden="true"><b></b></div>`;
  grids.clear();
  lanes().forEach((lane) => grids.set(Number(lane.dataset.seat), new ByteGrid(f(lane, 'grid'))));
}

const f = (lane, k) => $(`[data-f="${k}"]`, lane);

/** L'emblème posé devant le fichier : ce qui le bloque, ou l'état de la connexion. */
function connection(p) {
  if (p.status.code === 'blocked') return { key: p.status.hazard, label: `Bloqué : ${name(p.status.hazard)}` };
  if (p.status.code === 'waiting') return { key: 'closed', label: 'Connexion fermée : il faut un ALLOW' };
  if (p.safeties.some((s) => s.type === 'root')) return { key: 'root', label: 'Accès root : transfère sans ALLOW' };
  return { key: 'open', label: 'Connexion ouverte' };
}

/** Un emblème qui apparaît s'enfiche dans la barre. */
function plugIn(chip) { chip.classList.remove('plug'); void chip.offsetWidth; chip.classList.add('plug'); }

function updateLane(i, v, animate) {
  const p = v.players[i];
  const lane = laneOf(i);
  const done = Math.min(1, p.total / v.goal);
  lane.style.setProperty('--p', done);
  const current = v.current === i && ['play', 'captcha', 'extension'].includes(v.phase);
  lane.classList.toggle('current', current);
  lane.classList.toggle('offline', !p.connected);
  lane.classList.toggle('vpn', p.vpn);
  lane.classList.toggle('arrived', p.total >= v.goal);
  lane.classList.toggle('far', done > 0.55);
  lane.classList.toggle('near', !!geometry && geometry.w * (1 - done) < 100); // plus la place du fichier et de ses deux emblèmes
  lane.dataset.hazard = p.status.code === 'blocked' ? p.status.hazard : '';

  f(lane, 'total').textContent = p.total;
  setHTML(f(lane, 'cards'), `${ICONS.cards}<span class="num">${p.handCount}</span>`);
  setHTML(f(lane, 'score'), `${ICONS.trophy}<span class="num">${fmt(p.score)}</span>`);
  setHTML(f(lane, 'sockets'), SAFETIES.map((t) => {
    const own = p.safeties.find((s) => s.type === t);
    return `<span class="${own ? (own.cf ? 'cf' : '') : 'slot'}" title="${name(t)} arrête ${immunity(t)}${own ? (own.cf ? ' (posée en Hotfix)' : '') : ' : pas encore posée'}">${emblemSVG(t)}</span>`;
  }).join(''));
  renderTags(i, v);

  // Une diode par byte, à la couleur de la carte qui l'a envoyé.
  grids.get(i).show(p.dist.map((c) => ({ v: c.v, color: DIST_COLORS[c.t] })), geometry, animate);

  // Sous la barre, la valeur de chaque carte posée.
  const vals = f(lane, 'vals');
  const known = new Map($$('span', vals).map((el) => [el.dataset.id, el]));
  p.dist.forEach((c) => {
    let el = known.get(c.id);
    if (!el) {
      el = document.createElement('span');
      el.dataset.id = c.id;
      el.title = `${name(c.t)} : ${c.v} bytes${c.fork ? ' (copiée par un Fork)' : ''}`;
      if (animate) el.style.flexGrow = 0;
      vals.append(el);
      if (animate) requestAnimationFrame(() => requestAnimationFrame(() => { el.style.flexGrow = c.v; }));
    }
    known.delete(c.id);
    if (!animate) el.style.flexGrow = c.v;
    el.textContent = geometry && (geometry.w * c.v) / v.goal > 25 ? c.v : '';
  });
  known.forEach((el) => el.remove());

  // Le fichier : son image se charge au fil du transfert.
  const doc = f(lane, 'doc');
  const rows = Math.floor(done * 16);
  const page = `${p.file || ''}:${rows}`;
  if (doc.dataset.k !== page) {
    doc.dataset.k = page;
    doc.innerHTML = docSVG(p.file, rows / 16);
    doc.title = p.file ? `${FILES[p.file].name} (${FILES[p.file].rarity}). S’il arrive entier : ${perkShort(p.file)} à la manche suivante.` : '';
  }

  // Emblèmes
  const st = connection(p);
  const chip = $('.chip-state', lane);
  if (chip.dataset.k !== st.key) {
    chip.dataset.k = st.key;
    chip.innerHTML = emblemSVG(st.key);
    chip.title = st.label;
    if (animate) plugIn(chip);
  }
  const lim = $('.chip-limit', lane);
  if (lim.classList.contains('on') !== p.limited) {
    lim.classList.toggle('on', p.limited);
    lim.innerHTML = p.limited ? emblemSVG('throttle') : '';
    lim.title = p.limited ? 'Débit bridé : 32 bytes maximum par tour' : '';
    if (animate && p.limited) plugIn(lim);
  }
  renderOpenHand(lane, i === v.you ? [] : p.openHand || [], done);
  $('.plate', lane).setAttribute('aria-label', `${p.name} : ${p.total} bytes sur ${v.goal}. ${st.label}. ${plural(p.handCount, 'carte')} en main, score ${p.score}.`);
}

/** Main dévoilée par une fuite. Sur téléphone, elle se répartit autour du fichier, pour ne jamais cacher ce qui bloque ce joueur. */
function renderOpenHand(lane, hand, done) {
  const chips = hand.map((t) => `<span title="${name(t)}" class="cat-${CARD_TYPES[t].cat}">${CARD_TYPES[t].value || `<i class="sig">${emblemSVG(t)}</i><b>${esc(name(t))}</b>`}</span>`);
  const small = isSmall();
  let split = 0; // les cartes d'avant cet indice passent à gauche du fichier
  if (small && hand.length && geometry) {
    const file = $('.file', lane);
    const tag = f(lane, 'tags').offsetWidth;
    file.style.setProperty('--tag', `${tag}px`);
    const width = (t) => (CARD_TYPES[t].value ? 36 : 24);
    let ahead = geometry.w * (1 - done) - file.offsetWidth - (done > 0.55 ? 0 : tag) - hand.reduce((sum, t) => sum + width(t), 0);
    let behind = geometry.w * done - (done > 0.55 ? tag : 0);
    for (; ahead < 0 && split < hand.length; split++) {
      const w = width(hand[split]);
      if (behind < w) break;
      ahead += w;
      behind -= w;
    }
  }
  setHTML(f(lane, 'before'), chips.slice(0, split).join(''));
  setHTML(f(lane, 'after'), small ? chips.slice(split).join('') : '');
  setHTML(f(lane, 'open'), small ? '' : chips.join(''));
}

/** Étiquettes près du fichier. Avec une carte choisie, la raison pour laquelle elle ne peut pas viser ce joueur passe devant. */
function renderTags(i, v) {
  const p = v.players[i];
  const why = missed[i];
  setHTML(f(laneOf(i), 'tags'), `${why ? `<span class="why">${esc(why)}</span>` : ''}${p.connected ? '' : '<span title="Un robot joue à sa place jusqu’à son retour">Absent</span>'}${p.vpn && !why ? '<span title="Intouchable jusqu’à son prochain tour">Sous VPN</span>' : ''}${p.captcha ? '<span title="Devra prouver ne pas être un robot à son prochain tour">Captcha à venir</span>' : ''}`);
}

/** Règle graduée sérigraphiée au-dessus des barres : un trait tous les 32 bytes, un nombre tous les 128 ou 256. */
function renderRuler(v) {
  const el = $('#ruler');
  const step = !geometry || (geometry.w * 128) / v.goal < 46 ? 256 : 128;
  const key = `${v.goal}:${step}`;
  if (el.dataset.k === key) return;
  el.dataset.k = key;
  let marks = '';
  for (let b = 0; b <= v.goal; b += 32) {
    const named = b % step === 0 || b === v.goal;
    marks += `<span style="--p:${b / v.goal}" class="${named ? 'major' : b % 128 === 0 ? 'mid' : ''}">${named ? `<b class="num">${b}</b>` : ''}</span>`;
  }
  el.innerHTML = marks;
}

// ------------------------------------------------------------------ écran et contrats

function renderContracts(v) {
  const el = $('#contracts');
  if (!v.contracts.length) { setHTML(el, ''); el.classList.add('none'); return; }
  el.classList.remove('none');
  setHTML(el, v.contracts.map((c) => {
    const d = CONTRACTS[c.id];
    const done = c.by != null;
    const [mine, need, possible] = c.progress[v.you];
    const meters = laneOrder(v).map((i) => {
      const [a, b, ok] = c.progress[i];
      return `<span class="meter ${i === v.you ? 'me' : ''} ${ok ? '' : 'lost'}" title="${esc(v.players[i].name)} : ${ok ? `${a} sur ${b}` : 'ne peut plus le remplir'}"><span class="face">${avatarSVG(v.players[i].avatar)}</span><i style="--f:${ok ? a / b : 0}"></i></span>`;
    }).join('');
    return `<button class="contract ${done ? (c.by === v.you ? 'done won' : 'done') : ''}" data-contract="${c.id}" aria-label="Contrat ${esc(d.name)}, ${d.pts} points. ${esc(d.desc)}">
      <span class="ct"><b>${esc(d.name)}</b><span class="pts num">+${d.pts}</span></span>
      <span class="cd">${done ? (c.by === v.you ? `${ICONS.check}Rempli : ${d.pts} points` : `Rempli par ${esc(v.players[c.by].name)}`) : esc(d.desc)}</span>
      ${done ? '' : `<span class="meters">${meters}</span> <span class="mine-only num ${!possible ? 'gone' : need === 1 ? 'todo' : ''}">${!possible ? 'Perdu pour vous' : need === 1 ? 'À faire' : `<i>Vous : </i>${mine}/${need}`}</span>`}
    </button>`;
  }).join(''));
}

/** Message de l'écran LCD selon la situation. */
export function lcdMessage(v, override) {
  if (override) { lcd.show(override.lines, override.tone); return; }
  const who = v.players[v.current];
  const me = v.players[v.you];
  const ev = v.activeEvent && EVENTS[v.activeEvent.id];
  if (v.phase === 'roundOver' || v.phase === 'matchOver') {
    const w = v.roundResult?.winner;
    lcd.show(w == null ? ['FIN DE MANCHE', 'SANS GAGNANT'] : ['FICHIER ENVOYÉ', w === v.you ? 'BRAVO !' : v.players[w].name.toUpperCase()], w === v.you ? 'good' : 'info');
    return;
  }
  if (v.phase === 'captcha') { lcd.show(['TEST ANTI-ROBOT', who === me ? 'À VOUS DE PROUVER' : who.name.toUpperCase()], 'alert'); return; }
  if (v.phase === 'extension') { lcd.show([who === me ? 'OBJECTIF ATTEINT' : who.name.toUpperCase(), 'OVERCLOCKING ?'], 'info'); return; }
  if (isMyTurn(v)) {
    const { code, hazard } = me.status;
    const second = ev ? ev.led : code === 'blocked' ? name(hazard).toUpperCase() : code === 'waiting' ? 'CONNEXION FERMÉE' : `RESTE ${v.goal - me.total} BYTES`;
    lcd.show([v.mustDraw ? 'À VOUS : PIOCHEZ' : 'À VOUS DE JOUER', second], code === 'blocked' ? 'alert' : code === 'waiting' ? 'wait' : 'good');
    return;
  }
  lcd.show([who.name.length > 11 ? who.name.toUpperCase() : `TOUR DE ${who.name.toUpperCase()}`, ev ? ev.led : `RESTE ${v.goal - who.total} BYTES`], 'info');
}

/** Téléphone, debout ou couché. */
const isSmall = () => innerWidth <= 700 || innerHeight <= 480;
let fitted = ''; // dernière taille d'écran pour laquelle le bandeau du haut a été réglé

/** Taille des diodes et du fichier : elles suivent la place des lignes, et tout le reste du dessin en découle. */
function measure(goal) {
  const bus = $('#track .bus');
  if (!bus) return;
  const screen = $('#screen-game');
  const track = $('#track');
  if (!track.clientWidth) return;
  const n = lanes().length;
  // Téléphone court : la règle s'efface d'abord, puis les contrats (ils restent dans les scores), pour que chaque ligne garde 50 px.
  const size = `${innerWidth}x${innerHeight}:${n}`;
  if (size !== fitted) {
    fitted = size;
    for (const level of ['full', 'labels', 'lcd']) {
      screen.dataset.strip = level;
      if (track.clientHeight >= n * 50) break;
    }
  }
  const small = isSmall();
  track.classList.toggle('flat', innerWidth <= 700 && innerHeight > 480 && track.clientHeight < n * 50);
  const css = getComputedStyle(bus);
  const room = bus.clientWidth - parseFloat(css.getPropertyValue('--x0')) - parseFloat(css.getPropertyValue('--x1'));
  const H = bus.clientHeight;
  geometry = gridFor(room, small ? H * 0.62 : Math.min(76, H - 40), goal);
  screen.style.setProperty('--grid', `${geometry.w}px`);
  screen.style.setProperty('--gh', `${geometry.h}px`);
  screen.style.setProperty('--doc', `${Math.round(Math.max(22, Math.min(104, H - (small ? 4 : 16))))}px`);
}

export function initTable() {
  mountBoard($('#board'));
  lcd = new LcdPanel($('#lcd'));
  new ResizeObserver(() => { if (S.view) { measure(S.view.goal); renderTable(S.view, false); } }).observe($('#track'));
}

/** Met toute la table à jour. Les déplacements sont animés par des transitions CSS. */
export function renderTable(v, animate = true) {
  build(v);
  $('#screen-game').dataset.board = (v.round - 1) % 5;
  $('#screen-game').style.setProperty('--n', v.players.length);
  $('.cpu b').textContent = v.goal;
  measure(v.goal);
  v.players.forEach((_, i) => updateLane(i, v, animate));
  renderRuler(v);
  renderContracts(v);
  renderTimer(v);
}

export function resetTable() { builtFor = ''; $('#track').innerHTML = ''; $('#ruler').dataset.k = ''; }

/** Temps restant (en ligne). Il se calcule sur l'heure de réception : redessiner la table ne le remplit pas à nouveau. */
function renderTimer(v) {
  $$('#track .timer').forEach((t) => { t.classList.remove('on'); });
  const left = timeLeft(v);
  S.deadline = left != null && v.current === v.you ? performance.now() + left : null;
  if (left == null) return;
  const t = $('.timer', laneOf(v.current));
  t.style.setProperty('--total', `${v.turnTime}ms`);
  t.style.setProperty('--spent', `${left - v.turnTime}ms`);
  void t.offsetWidth;
  t.classList.add('on');
}

/** Lignes que la carte sélectionnée peut viser. */
export function renderTargets(card) {
  const v = S.view;
  missed = (card && isMyTurn(v) && !v.mustDraw && card.misses) || {};
  lanes().forEach((lane) => {
    const i = Number(lane.dataset.seat);
    renderTags(i, v);
    $('.plate', lane).tabIndex = 0;
    const on = !!card && isMyTurn(v) && !v.mustDraw && (card.hits || card.targets).includes(i);
    const hostile = on && i !== v.you;
    lane.classList.toggle('target', on);
    lane.classList.toggle('hostile', hostile);
    if (on) {
      lane.tabIndex = 0;
      $('.plate', lane).tabIndex = -1; // toute la ligne devient le bouton
      lane.setAttribute('role', 'button');
      lane.setAttribute('aria-label', hostile ? `Viser ${v.players[i].name}` : 'Jouer la carte pour vous');
    } else { lane.removeAttribute('tabindex'); lane.removeAttribute('role'); lane.removeAttribute('aria-label'); }
  });
}

/** Petit chiffre qui s'envole du fichier (+128, −64). */
export function floatGain(i, label, bad = false) {
  const host = fileOf(i);
  if (!host) return;
  const el = document.createElement('span');
  el.className = `gain ${bad ? 'bad' : ''}`;
  el.textContent = label;
  host.append(el);
  setTimeout(() => el.remove(), 1500);
}

export function showBubble(i, text) {
  const lane = laneOf(i);
  if (!lane) return;
  $$('.bubble', lane).forEach((b) => b.remove());
  const bus = $('.bus', lane);
  const p = S.view.players[i];
  // Positions d'arrivée, pas celles du moment : le fichier avance peut-être encore.
  const tail = f(lane, 'vals').offsetLeft + Math.min(1, p.total / S.view.goal) * (geometry?.w ?? 0);
  const nose = tail + f(lane, 'doc').offsetWidth;
  const room = { ahead: bus.clientWidth - nose - 24, behind: tail - 24 };
  const side = room.ahead >= Math.min(320, room.behind) ? 'ahead' : 'behind';
  const b = document.createElement('div');
  b.className = `bubble ${side}`;
  b.textContent = text;
  b.style.maxWidth = `${Math.min(400, Math.max(172, room[side]))}px`;
  bus.append(b);
  // Lignes équilibrées : on resserre la bulle tant qu'elle ne gagne pas de ligne.
  const lines = b.offsetHeight;
  for (let w = b.offsetWidth - 8; w > 90; w -= 8) {
    b.style.width = `${w}px`;
    if (b.offsetHeight > lines) { b.style.width = `${w + 9}px`; break; } // 1 px de marge : offsetWidth est arrondi
  }
  const spot = side === 'ahead' ? nose + 14 : tail - 14 - b.offsetWidth;
  b.style.left = `${Math.max(8, Math.min(spot, bus.clientWidth - b.offsetWidth - 8))}px`;
  setTimeout(() => b.classList.add('out'), 3600);
  setTimeout(() => b.remove(), 3900);
}
