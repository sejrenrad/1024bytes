// Animations de cartes : tout ce qui vole au-dessus de la table.

import { $, esc, wait, reducedMotion } from './dom.js';
import { CARD_TYPES, FAMILIES } from '../cards.js';
import { SCORING } from '../engine.js';
import { cardSVG, cardBackSVG } from '../art/card-art.js';
import { sfx } from '../audio.js';
import { S } from './state.js';
import { cardNode } from './hand.js';
import { currentDialog } from './dialog.js';
import { laneOf, fileOf, stateOf, plateOf, lcdMessage } from './table.js';

let k = 1; // rythme des animations (1 = normal)
export const setFxSpeed = (v) => { k = v; };
export const pause = (ms) => wait(reducedMotion ? ms * 0.6 * k : ms * k);

const layer = () => $('#fx');
const rect = (el) => { const r = el?.getBoundingClientRect(); return r && r.width ? r : null; };
const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const EASE = 'cubic-bezier(.2,.8,.2,1)';

/** Lance une animation et attend sa fin, même si l'onglet passe en arrière-plan entre-temps. */
const run = (el, frames, ms, easing = EASE) =>
  Promise.race([el.animate(frames, { duration: ms * k, easing, fill: 'forwards' }).finished, wait(ms * k + 500)]).catch(() => {});

/** Emplacement central où une carte s'arrête pour être lue par tout le monde. */
function stage(dx = 0) {
  const t = $('#track').getBoundingClientRect();
  const w = Math.min(172, t.height * 0.62 / 1.4, innerWidth * 0.34);
  const cx = t.left + t.width / 2 + dx * w;
  const cy = t.top + t.height / 2;
  return { left: cx - w / 2, top: cy - w * 0.7, width: w, height: w * 1.4 };
}

function sprite(type, width, { back = false, flip = false } = {}) {
  const el = document.createElement('div');
  el.className = `flyer ${flip ? 'two-faced' : ''}`;
  el.style.width = `${width}px`;
  el.innerHTML = flip ? `<span>${cardSVG(type)}</span><span class="bk">${cardBackSVG()}</span>` : back ? cardBackSVG() : cardSVG(type);
  layer().append(el);
  return el;
}

const pose = (base, r, { rot = 0, w = r.width, turn = '' } = {}) => {
  const c = center(r);
  return `translate(${c.x - base / 2}px, ${c.y - base * 0.7}px) rotate(${rot}deg) scale(${w / base}) ${turn}`;
};

/** Fait voler une carte d'un rectangle à un autre. Renvoie quand elle est arrivée. */
async function fly(type, from, to, { ms = 460, back = false, flip = false, w0, w1, vanish = false, rot = 0 } = {}) {
  if (!from || !to || reducedMotion) return;
  const base = Math.max(w0 ?? from.width, w1 ?? to.width);
  const el = sprite(type, base, { back, flip });
  const spin = (a) => (flip ? `perspective(900px) rotateY(${a}deg)` : '');
  // Animer l'opacité aplatit la 3D (la face se verrait en miroir) : seulement pour une carte qui s'efface.
  await run(el, vanish
    ? [{ transform: pose(base, from, { w: w0 }), opacity: 1 }, { opacity: 1, offset: 0.8 }, { transform: pose(base, to, { w: w1, rot }), opacity: 0 }]
    : [{ transform: pose(base, from, { w: w0, turn: spin(180) }) }, { transform: pose(base, to, { w: w1, rot, turn: spin(0) }) }], ms);
  el.remove();
}

/** Carte tenue au centre de la table, que l'on peut ensuite envoyer ailleurs. */
async function present(type, from, { ms = 420, w0, dx = 0, rot = 0 } = {}) {
  const to = stage(dx);
  const el = sprite(type, to.width);
  el.classList.add('staged');
  if (reducedMotion) { el.style.transform = pose(to.width, to, { rot }); } else {
    await run(el, [{ transform: pose(to.width, from || to, { w: w0 ?? from?.width ?? to.width }) }, { transform: pose(to.width, to, { rot }) }], ms);
  }
  return {
    el,
    async send(dest, { ms: t = 380, w1 = 34, vanish = true } = {}) {
      if (dest && !reducedMotion) {
        await run(el, [{ transform: pose(to.width, to, { rot }), opacity: 1 }, { opacity: 1, offset: 0.75 }, { transform: pose(to.width, dest, { w: w1 }), opacity: vanish ? 0 : 1 }], t, 'cubic-bezier(.5,0,.2,1)');
      }
      el.remove();
    },
  };
}

// ------------------------------------------------------------------ d'où partent et où vont les cartes

const deckRect = () => rect($('#deck .pc'));
const binRect = () => rect($('#bin .pc'));
const seatRect = (i) => (laneOf(i) ? rect($('.facts', laneOf(i))) || rect(plateOf(i)) : null); // la table peut avoir été quittée
const SMALL = 40;

/** À appeler AVANT de redessiner la main : la carte jouée va en disparaître. */
export function origins(la, prev) {
  if (!la || !prev) return {};
  const mine = la.by === prev.you;
  const node = (c) => (c && mine ? rect(cardNode(c.id)) : null);
  return { card: node(la.card), pair: node(la.pair) };
}

const upper = (s) => s.toUpperCase();
const nameOf = (i) => (i === S.view.you ? 'vous' : S.view.players[i].name);
const say = (a, b, tone) => lcdMessage(S.view, { lines: [upper(a), upper(b)], tone });
/** Qui vise qui, et avec quoi. Quand les deux noms ne tiennent pas sur une ligne, la carte montrée au centre dit le reste. */
function aim(who, i, card, tone) {
  if (who.length + nameOf(i).length <= 16) say(`${who} → ${nameOf(i)}`, card, tone);
  else say(who, `${who === 'Vous' ? 'visez' : 'vise'} ${nameOf(i)}`, tone);
}

function shake(i) {
  const lane = laneOf(i);
  if (!lane || reducedMotion) return;
  $('.file', lane).animate([0, -7, 6, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 420 * k, easing: 'ease-out' });
}

/** Rectangle d'une carte de ma main, pour la voir partir de sa place. */
const inHand = (id) => rect(cardNode(id));
/** Ma carte que l'attaque vient de faire sortir : une botte, un Proxy, ou celle que l'on me vole. */
const taken = (type, prev) => { const v = S.view; return inHand(prev.hand.find((c) => c.type === type && !v.hand.some((h) => h.id === c.id))?.id); };

/** Joue l'animation d'une action. `land()` met la table à jour quand la carte arrive ; `leave()`, ma main quand une carte en sort. */
export async function animate(la, from, prev, land, leave) {
  const v = S.view;
  const mine = la.by === v.you;
  const src = from.card || seatRect(la.by);
  const w0 = from.card ? from.card.width : SMALL;
  const who = mine ? 'Vous' : v.players[la.by].name;

  if (la.type === 'draw') {
    sfx('draw');
    if (!mine) { land(); await fly(null, deckRect(), seatRect(la.by), { back: true, ms: 340, w1: 18, vanish: true }); return; }
    land();
    const fresh = v.hand.find((c) => !prev.hand.some((h) => h.id === c.id));
    if (fresh) await receive(fresh, deckRect(), true);
    return;
  }
  if (la.type === 'pass') { say(who, mine ? 'passez votre tour' : 'passe son tour'); sfx('select'); await pause(mine ? 300 : 800); land(); return; }
  if (la.type === 'discard') {
    sfx('discard');
    if (!mine) say(who, `jette ${CARD_TYPES[la.card.type].name}`);
    await fly(la.card.type, src, binRect(), { ms: 420, w0 });
    land();
    return;
  }
  if (la.type === 'hotline') { await hotline(la, src, w0, prev, land); return; }
  if (la.type === 'captcha') {
    say(who, la.ok ? 'Captcha réussi' : 'Captcha raté', la.ok ? 'good' : 'alert');
    sfx(la.ok ? 'remedy' : 'error');
    land();
    await pause(900);
    return;
  }
  if (la.type === 'extension') {
    say('Overclocking !', 'Objectif 1024 bytes', 'good');
    sfx('extension');
    land();
    await pause(1500);
    return;
  }

  const type = la.card.type;
  const d = CARD_TYPES[type];
  const value = CARD_TYPES[la.as || type].value;

  if (la.gain) {
    const dest = rect($('.doc', fileOf(la.by)));
    if (!mine) say(who, la.pair && la.gain >= 2 * value ? `${la.gain / 2} + ${la.gain / 2} bytes` : `+${la.gain} bytes`);
    const flights = [fly(la.as || type, src, dest, { ms: mine ? 380 : 420, w0, w1: 30, vanish: true })];
    if (la.pair) flights.push(wait(90 * k).then(() => fly(la.pair.type, from.pair || src, dest, { ms: 380, w0, w1: 30, vanish: true })));
    await Promise.all(flights);
    sfx(la.pair ? 'bond' : value === 16 ? 'dialup' : 'distance', la.gain);
    land();
    await pause(520);
    return;
  }

  if (d.cat === 'remedy') {
    if (!mine) say(who, d.name, 'good');
    await fly(type, src, rect(type === 'upgrade' ? $('.chip-limit', laneOf(la.by)) : stateOf(la.by)) || rect(stateOf(la.by)), { ms: 440, w0, w1: 34, vanish: true });
    sfx('remedy');
    land();
    await pause(180);
    return;
  }

  if (d.cat === 'safety') {
    say(`${who} : botte`, `${d.name} +${SCORING.safety} pts`, 'good');
    const card = await present(type, src, { w0 });
    sfx('safety');
    await pause(mine ? 260 : 620);
    await card.send(rect($('.sockets', laneOf(la.by))));
    land();
    await immune(la.by, type);
    return;
  }

  if (d.cat === 'hazard') {
    aim(who, la.target, d.name, 'alert');
    sfx('hazard');
    const stopped = la.coupFourre || la.proxied;
    const card = await present(type, src, { w0, dx: stopped ? -0.32 : 0, rot: stopped ? -5 : 0 });
    if (stopped) { await (la.coupFourre ? hotfix : proxy)(la, card, prev, land, leave); return; }
    await pause(mine ? 220 : 720);
    await strike(card, la.target, land);
    return;
  }

  // Cartes Hack
  if (la.target !== la.by) aim(who, la.target, d.name, 'info');
  else say(who, la.undone ? `annule${mine ? 'z' : ''} ${CARD_TYPES[la.undone].name}` : d.name, 'info');
  sfx('hack');
  const card = await present(type, src, { w0 });
  await pause(mine ? 320 : 780);
  if (la.stolen) {
    const fresh = mine ? v.hand.find((c) => !prev.hand.some((h) => h.id === c.id)) : null;
    card.send(binRect(), { w1: 60 });
    land();
    // La victime voit partir sa carte ; le reste de la table n'en voit que le dos.
    if (fresh) await receive(fresh, seatRect(la.target));
    else if (la.target === v.you) {
      const spot = taken(la.stolen, prev);
      leave();
      say(`${who} vous vole`, CARD_TYPES[la.stolen].name, 'alert');
      await fly(la.stolen, spot, seatRect(la.by), { ms: 900, w1: 24, vanish: true });
    } else await fly(null, seatRect(la.target), seatRect(la.by), { back: true, w0: SMALL, w1: 20, vanish: true });
    return;
  }
  const at = type === 'loss' ? rect($('.doc', fileOf(la.target))) : type === 'captcha' ? rect(plateOf(la.target)) : la.target !== la.by ? rect(stateOf(la.target)) : null;
  await card.send(at || binRect(), { w1: at ? 34 : 60 });
  land();
  if (type === 'loss') { sfx('discard'); shake(la.target); }
  if (type === 'ddos') {
    la.hits.forEach(shake);
    say(`${la.hits.length} connexion${la.hits.length > 1 ? 's' : ''}`, 'à terre', 'alert');
    await pause(700);
  }
  await pause(260);
}

/** L'attaque arrive sur sa cible. */
async function strike(card, seat, land) {
  const hitMe = seat === S.view.you;
  await card.send(rect(stateOf(seat)), { ms: 340 });
  sfx(hitMe ? 'hit' : 'card');
  land();
  shake(seat);
  await pause(hitMe ? 420 : 160);
}

/** La carte qui arrête l'attaque sort de la main de la victime : de sa place exacte si c'est la mienne. */
function counter(type, la, prev, leave) {
  const mine = la.target === S.view.you ? taken(type, prev) : null;
  leave();
  return present(type, mine || seatRect(la.target), { ms: 300, w0: mine?.width || SMALL, dx: 0.32, rot: 6 });
}

/** Le Proxy sort de la main de la victime : l'attaque revient sur son auteur, ou finit à la corbeille s'il ne craint rien. */
async function proxy(la, attack, prev, land, leave) {
  const v = S.view;
  await pause(320);
  const shield = await counter('proxy', la, prev, leave);
  sfx('hotfix');
  say(`Proxy : ${nameOf(la.target)}`, la.bounced ? `retour ${la.by === v.you ? 'sur vous' : `sur ${nameOf(la.by)}`}` : 'attaque arrêtée', 'good');
  await pause(1100);
  shield.send(binRect(), { w1: 60 });
  if (la.bounced) await strike(attack, la.by, land);
  else { await attack.send(binRect(), { w1: 60 }); land(); }
}

/** Une carte rejoint ma main, face visible à l'arrivée. */
async function receive(card, from, flip = false) {
  const node = cardNode(card.id);
  if (!node) return;
  node.classList.add('arriving');
  await fly(card.type, from, rect(node), { ms: 440, flip });
  node.classList.remove('arriving');
}

/** Début de manche : les cartes quittent la pioche une à une. */
export async function deal(hand, seats) {
  const from = deckRect();
  if (reducedMotion || !from) return;
  const mine = hand.map((c) => ({ c, node: cardNode(c.id) })).filter((x) => x.node);
  const spots = mine.map(({ node }) => {
    // Position finale de la carte, sans attendre sa transition d'entrée.
    node.style.transition = 'none';
    node.classList.remove('fresh');
    const r = rect(node);
    node.classList.add('arriving');
    void node.offsetWidth;
    node.style.transition = '';
    return r;
  });
  await Promise.all([
    ...mine.map(({ c, node }, i) => wait(i * 90 * k).then(async () => {
      sfx('card');
      await fly(c.type, from, spots[i], { ms: 430, flip: true });
      node.classList.remove('arriving');
    })),
    ...seats.map((s, i) => wait((60 + i * 90) * k).then(() => fly(null, from, seatRect(s), { back: true, ms: 380, w1: 20, vanish: true }))),
  ]);
}

/** Le grand moment du jeu : la botte sort de la main et contre l'attaque en plein vol. */
async function hotfix(la, attack, prev, land, leave) {
  const v = S.view;
  await pause(480);
  const safety = await counter(la.coupFourre.type, la, prev, leave);
  sfx('hotfix');
  say('Hotfix !', `${nameOf(la.target)} +${SCORING.coupFourre + SCORING.safety} pts`, 'good');
  const stamp = document.createElement('div');
  stamp.className = 'stamp';
  const s = stage();
  stamp.style.left = `${s.left + s.width / 2}px`;
  stamp.style.top = `${s.top + s.height * 0.86}px`; // sous les deux cartes, qui restent lisibles
  stamp.innerHTML = `<b>Hotfix !</b><span>${esc(v.players[la.target].name)} +${SCORING.coupFourre + SCORING.safety} pts</span>`;
  layer().append(stamp);
  await pause(1350);
  stamp.classList.add('out');
  await Promise.all([attack.send(binRect(), { w1: 70 }), safety.send(rect($('.sockets', laneOf(la.target))))]);
  stamp.remove();
  land();
  await immune(la.target, la.coupFourre.type);
}

/** La botte est posée : dire à toute la table ce qu'elle arrête désormais. */
async function immune(seat, safety) {
  say(seat === S.view.you ? 'Sans effet sur vous' : `Immunité : ${nameOf(seat)}`, CARD_TYPES[safety].families.map((f) => CARD_TYPES[FAMILIES[f].hazard].name).join(' + '), 'good');
  await pause(1300);
}

/** Appel au support. Le mien ouvre une fenêtre ; celui d'un adversaire passe sur l'écran, sans arrêter la partie. */
async function hotline(la, src, w0, prev, land) {
  const v = S.view;
  const mine = la.by === v.you;
  const good = la.outcome === 'good';
  say(mine ? 'Hotline' : `${nameOf(la.by)} → hotline`, 'Ça sonne…', 'wait');
  if (mine) sfx('ring');
  await fly(la.card.type, src, binRect(), { w0, ms: 460 });
  land();
  if (!mine) {
    say(good ? `${nameOf(la.by)} reçoit` : nameOf(la.by), good ? CARD_TYPES[la.got].name : 'mal dépanné', good ? 'good' : 'wait');
    await fly(la.got, deckRect(), seatRect(la.by), { back: !good, w1: 20, vanish: true });
    await pause(700);
    return;
  }
  await pause(700);
  sfx(good ? 'remedy' : 'error');
  const fresh = v.hand.find((c) => !prev.hand.some((h) => h.id === c.id));
  const name = (c) => CARD_TYPES[c.type].name;
  const sign = notice({ title: good ? 'Le support a la solution' : 'Le support répond à côté', text: `«\u00a0${la.line}\u00a0»`, note: `Vous laissez ${name(la.card)}${fresh ? ` et recevez ${name(fresh)}` : ''}.`, ms: 3000 });
  if (fresh) await receive(fresh, deckRect());
  await sign;
}

// ------------------------------------------------------------------ messages système

/** Fenêtre d'alerte au milieu de la table. Se ferme seule ou au clic. En solo, elle attend que le joueur ait fini de lire les règles ou une fiche. */
export function notice({ title, text, note = '', ms = 2600 }) {
  return new Promise((resolve) => {
    layer().querySelectorAll('.notice').forEach((n) => n.remove());
    const el = document.createElement('button');
    el.className = 'notice';
    el.innerHTML = `<b>${esc(title)}</b><span>${esc(text)}</span>${note ? `<small>${esc(note)}</small>` : ''}`;
    const t = $('#track').getBoundingClientRect();
    el.style.top = `${t.top + t.height / 2}px`;
    layer().append(el);
    let left = ms * Math.max(k, 0.12);
    const timer = setInterval(() => { if (S.room || !currentDialog()) left -= 100; if (left <= 0) close(); }, 100);
    let done = false;
    const close = () => {
      if (done) return;
      done = true;
      clearInterval(timer);
      el.classList.add('out');
      setTimeout(() => el.remove(), 240);
      resolve();
    };
    el.onclick = close;
  });
}

/** Ferme le message affiché : le joueur est déjà passé à la suite. */
export const skipNotice = () => layer().querySelectorAll('.notice').forEach((n) => n.click());

/** La corbeille repart dans la pioche. */
export async function reshuffle() {
  sfx('shuffle');
  const { maxReshuffles, reshuffles } = S.view;
  lcdMessage(S.view, { lines: ['CORBEILLE RECYCLÉE', maxReshuffles > reshuffles ? `ENCORE ${maxReshuffles - reshuffles} FOIS` : 'DERNIÈRE FOIS'] });
  await Promise.all([0, 1, 2, 3, 4].map((i) => wait(i * 80 * k).then(() => fly(null, binRect(), deckRect(), { back: true, ms: 380 }))));
}

export const clearFx = () => { layer().innerHTML = ''; };
