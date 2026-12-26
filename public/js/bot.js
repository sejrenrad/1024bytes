// IA des robots. N'utilise que l'information publique + sa propre main.
//   easy   → « Stagiaire » : joue souvent au hasard.
//   normal → « Sysadmin »  : heuristique solide.
//   hard   → « BOFH »      : imagine la suite de la manche avant de jouer (voir lookahead).
// Le conseil au joueur utilise la même IA : voir suggest().

import { FAMILIES, CARD_TYPES, BONDABLE, def, faceType } from './cards.js';
import {
  applyAction, decideExtension, playOptions, bondPartner, total, count256, hasSafety, isUp, isLimited,
  battleTop, statusOf, goal, transferValue, playedType, canCallHotline, canPass, captchaAnswer, contractProgress, SCORING,
} from './engine.js';
import { CONTRACTS } from './contracts.js';
import { personaOf, PERSONAS } from './personas.js';

export const BOT_LEVELS = {
  easy:   { label: 'Stagiaire', desc: 'Débute. Joue un peu au hasard.' },
  normal: { label: 'Sysadmin',  desc: 'Solide. Joue proprement.' },
  hard:   { label: 'BOFH',      desc: 'Anticipe la suite. Sans pitié.' },
};

export const BOT_NAMES = Object.keys(PERSONAS);

/** Chances de réussir un Captcha. Ce sont des robots, après tout. */
const CAPTCHA_SKILL = { easy: 0.2, normal: 0.35, hard: 0.5 };

const NEUTRAL = { aggro: 1, sniper: 0, revenge: 0, hoard: 0 };

const isOpen = (state, id) => state.contracts.some((c) => c.id === id && c.by == null);

/** Intérêt d'un coup pour les contrats encore ouverts. */
function contractBonus(state, me, card, pair) {
  const type = playedType(state, card);
  const cat = def(card).cat;
  let s = 0;
  for (const c of state.contracts) {
    if (c.by != null) continue;
    const [done, need, possible] = contractProgress(state, me, c.id);
    if (!possible) continue;
    const prize = CONTRACTS[c.id].pts * 0.6;
    const step = (n = 1) => (done + n >= need ? prize : prize * 0.35);
    if (type) {
      const gain = transferValue(state, card) * (pair ? 2 : 1);
      if ((c.id === 'half' || c.id === 'zen') && done + gain >= need) s += prize;
      if (c.id === 'powers' && BONDABLE.includes(type) && !me.dist.some((x) => faceType(x) === type)) s += step();
      if (c.id === 'dialup' && type === 'd16') s += step(pair ? 2 : 1);
      if (c.id === 'fiber' && type === 'd256') s += prize;
      if (c.id === 'bond' && pair) s += step();
      if (c.id === 'flow') s += step();
    }
    if (c.id === 'chaos' && cat === 'hazard') s += step();
    if (c.id === 'belts' && cat === 'safety' && done + 1 >= need) s += prize * 2;
  }
  return s;
}

/** Peut-on finir la manche au coup suivant s'il reste `left` bytes ? */
function canFinishWith(hand, left, bonding) {
  const values = hand.map((c) => def(c).value || 0);
  if (values.includes(left)) return true;
  return bonding && left % 2 === 0 && left / 2 <= 128 && values.filter((v) => v === left / 2).length >= 2;
}

function playScore(state, pIdx, { card, target, pair }, level, style) {
  const me = state.players[pIdx];
  const d = def(card);
  const mine = total(me);
  const remaining = goal(state) - mine;
  const opponents = state.players.filter((_, i) => i !== pIdx);
  const leaderTotal = Math.max(...opponents.map(total));
  const lateGame = state.deck.length < state.players.length * 4;
  const contracts = level === 'easy' ? 0 : contractBonus(state, me, card, pair);

  if (playedType(state, card)) {
    const gain = transferValue(state, card) * (pair ? 2 : 1);
    if (gain === remaining) return 5100;
    let s = 100 + gain + contracts - (pair ? 14 : 0); // agréger coûte une carte de main
    if (level === 'hard' && canFinishWith(me.hand.filter((c) => c !== card && c !== pair), remaining - gain, state.config.bonding)) s += 90;
    return s;
  }
  switch (d.cat) {
    case 'remedy': {
      if (card.type === 'upgrade') {
        const bigCards = me.hand.filter((c) => def(c).cat === 'distance' && def(c).value > 32).length;
        return 150 + bigCards * 60 + (isUp(me) ? 50 : 0);
      }
      if (card.type === 'allow') return 420;
      return 460; // répare un danger actif
    }
    case 'safety': {
      const st = statusOf(me);
      const resolves = d.families.some((f) =>
        (st.code === 'blocked' && FAMILIES[f].hazard === st.hazard) || (f === 'speed' && isLimited(me)));
      if (resolves) return 700;
      if (card.type === 'root' && st.code === 'waiting') return 650; // plus besoin d'ALLOW
      if (level === 'hard' || style.hoard) return (lateGame ? 300 : state.players.length > 2 && !style.hoard ? 70 : 12) + contracts;
      if (level === 'normal') return (lateGame ? 300 : 90) + contracts;
      return 150;
    }
    case 'hazard': {
      const t = state.players[target];
      const tt = total(t);
      const tRemaining = goal(state) - tt;
      let s;
      if (card.type === 'throttle') {
        if (tRemaining <= 32) return 5; // inutile
        s = 90 + tt * 0.25 + (isUp(t) ? 60 : 0);
      } else {
        s = 230 + tt * 0.45;
      }
      if (tt === leaderTotal) s += 80;
      if (tRemaining <= 256) s += 260;
      if (tt > mine + 200) s += 60;
      // Personnalité
      s *= style.aggro;
      if (style.sniper) s *= tRemaining <= 256 ? 1 + style.sniper * 0.6 : 1 - style.sniper * 0.45;
      if (style.revenge && me.lastAttackedBy === target) s += 160 * style.revenge;
      // Avoir la botte en main, c'est savoir qu'aucun Hotfix ne tombera.
      if (level === 'hard' && me.hand.some((c) => c.type === FAMILIES[d.family].safety)) s += 40;
      if (level !== 'easy' && isOpen(state, 'zen') && me.tally.attacks === 0 && tRemaining > 256) s *= 0.75;
      return s + contracts;
    }
    case 'hack':
      return hackScore(state, pIdx, card, target, style);
  }
  return 0;
}

function hackScore(state, pIdx, card, target, style) {
  const me = state.players[pIdx];
  const remaining = goal(state) - total(me);
  const leaderTotal = Math.max(...state.players.filter((_, i) => i !== pIdx).map(total));
  const t = state.players[target];
  const leads = total(t) === leaderTotal ? 1 : 0;
  const near = goal(state) - total(t) <= 256 ? 1 : 0;
  switch (card.type) {
    case 'ctrlz': {
      if (statusOf(me).code === 'blocked') return 480;
      const big = me.hand.filter((c) => def(c).cat === 'distance' && def(c).value > 32).length;
      return 140 + big * 50;
    }
    case 'vpn': return remaining <= 256 ? 380 : total(me) >= leaderTotal ? 130 : 40;
    case 'update': return 150;
    case 'phishing': return (170 + t.hand.length * 8 + leads * 60) * style.aggro;
    case 'captcha': return (150 + leads * 70 + near * 170) * style.aggro;
    case 'loss': return (90 + (t.dist.at(-1)?.v ?? 0) * 1.1 + leads * 50 + near * 120) * style.aggro;
    case 'ddos': {
      const hits = state.players.filter((o, i) => i !== pIdx && !o.vpn && !hasSafety(o, 'root') && battleTop(o)?.type === 'allow');
      return (hits.length * 170 + (hits.some((o) => total(o) === leaderTotal) ? 80 : 0)) * style.aggro;
    }
  }
  return 0;
}

/** Valeur de conservation d'une carte en main (plus bas = à défausser). */
function keepValue(state, pIdx, card, hand) {
  const me = state.players[pIdx];
  const d = def(card);
  const remaining = goal(state) - total(me);
  const dupes = hand.filter((c) => c.type === card.type).length;
  switch (d.cat) {
    case 'safety': return 10000;
    case 'remedy': {
      const fam = FAMILIES[d.family];
      if (hasSafety(me, fam.safety)) return 0;
      if (card.type === 'allow') return dupes > 2 ? 20 : 80;
      const hazardActive = battleTop(me)?.type === fam.hazard || (card.type === 'upgrade' && isLimited(me));
      if (hazardActive) return 500;
      return dupes > 1 ? 15 : 60;
    }
    case 'distance': {
      if (d.value > remaining) return 0;
      if (card.type === 'd256' && count256(me) >= 2) return 0;
      const twin = state.config.bonding && dupes > 1 && BONDABLE.includes(card.type) && d.value * 2 <= remaining ? 12 : 0;
      if (remaining <= 128) return 55 + d.value / 4 + twin;
      return 10 + d.value / 4 + twin;
    }
    case 'hack': {
      if (card.type === 'proxy') return 900;
      if (card.type === 'ctrlz') return statusOf(me).code === 'blocked' ? 600 : 160;
      return card.type === 'vpn' ? 120 : 85;
    }
    case 'hazard': {
      const fam = FAMILIES[d.family];
      const vulnerable = state.players.filter((p, i) => i !== pIdx && !hasSafety(p, fam.safety)).length;
      if (!vulnerable) return 0;
      return card.type === 'throttle' ? 30 : dupes > 1 ? 35 : 50;
    }
  }
  return 1;
}

/** Coups possibles, notés, du meilleur au moins bon. */
function rankPlays(state, pIdx, level, rand, style) {
  const me = state.players[pIdx];
  const options = [];
  for (const card of me.hand) {
    const { targets } = playOptions(state, pIdx, card);
    for (const target of targets) {
      const add = (o) => options.push({ ...o, score: playScore(state, pIdx, o, level, style) + rand() * 8 }); // léger bruit : départage les égalités
      add({ card, target });
      const pair = bondPartner(state, pIdx, card);
      if (pair) add({ card, target, pair });
    }
  }
  return options.sort((a, b) => b.score - a.score);
}

const asAction = (o) => ({ type: 'play', cardId: o.card.id, target: o.target, ...(o.pair ? { pairId: o.pair.id } : {}) });

/** Choisit une action pour le joueur `pIdx`. */
export function chooseAction(state, pIdx, level = 'normal', rand = Math.random, style = personaOf(state.players[pIdx].name).style) {
  return (level === 'hard' ? lookahead : heuristic)(state, pIdx, rand, style, level);
}

function heuristic(state, pIdx, rand, style, level) {
  const me = state.players[pIdx];
  const options = rankPlays(state, pIdx, level, rand, style);

  if (level === 'easy' && options.length && rand() < 0.65) return asAction(options[Math.floor(rand() * options.length)]);

  const best = options[0];
  if (best && best.score > 10) return asAction(best);

  // Coincé : la Hotline plutôt qu'une défausse (une fois sur deux ou trois)
  const pass = canPass(state, pIdx);
  if (canCallHotline(state, pIdx) && rand() < (pass ? 0.25 : level === 'easy' ? 0.3 : 0.55)) return { type: 'hotline' };
  if (pass) return { type: 'pass' }; // main incomplète : autant garder ses cartes

  // Défausse
  let worst = null;
  let worstV = Infinity;
  for (const card of me.hand) {
    let v = keepValue(state, pIdx, card, me.hand);
    if (level === 'easy') v += rand() * 60;
    if (v < worstV) { worstV = v; worst = card; }
  }
  if (worstV >= 10000 && best) return asAction(best);
  return { type: 'discard', cardId: worst.id };
}

// ---------------------------------------------------------------- anticipation (niveau BOFH)

/**
 * playouts : suites imaginées par coup candidat ; turns : tours joués par joueur dans chacune ;
 * margin : écart exigé (en erreurs types) avant de préférer un autre coup que celui de l'heuristique.
 */
export const LOOKAHEAD = { playouts: 60, candidates: 6, turns: 4, margin: 1 };

/**
 * Copie de l'état telle que `pIdx` peut l'imaginer : ce qu'il ne voit pas (mains adverses et pioche)
 * est rebattu au hasard. Il ne triche donc jamais, il parie.
 */
function imagine(state, pIdx, rand) {
  const players = state.players.map((p) => ({
    ...p,
    hand: p.hand.slice(), battle: p.battle.slice(), speed: p.speed.slice(), dist: p.dist.slice(), safeties: p.safeties.slice(),
    tally: { ...p.tally }, career: { ...p.career },
  }));
  const hidden = state.deck.concat(...players.filter((_, i) => i !== pIdx).map((p) => p.hand));
  for (let i = hidden.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
  }
  players.forEach((p, i) => { if (i !== pIdx) p.hand = hidden.splice(0, p.hand.length); });
  return {
    ...state,
    players,
    deck: hidden,
    discard: state.discard.slice(),
    contracts: state.contracts.map((c) => ({ ...c })),
    config: { ...state.config, targetScore: Infinity, payloads: false, events: false },
    log: [], history: [], pendingPerks: {},
    rngState: Math.floor(rand() * 2 ** 31),
  };
}

// Rythme moyen d'une manche, blocages compris, et tours perdus selon la situation.
const BYTES_PER_TURN = 30;
const TURNS_LOST = { up: 0, waiting: 3, blocked: 6 };

/**
 * Avance de `pIdx` sur le meilleur adversaire, en points. Si la manche n'est pas finie, on estime les
 * tours qu'il reste à chacun, donc ses chances de finir premier et d'empocher la prime.
 */
function standing(s, pIdx) {
  let pts;
  if (s.phase === 'roundOver') pts = s.roundResult.rows.map((r) => r.sum);
  else {
    const eta = s.players.map((p) => (goal(s) - total(p)) / BYTES_PER_TURN + TURNS_LOST[statusOf(p).code] + (isLimited(p) ? 3 : 0));
    const first = Math.min(...eta);
    const odds = eta.map((t) => Math.exp((first - t) / (1.5 + first * 0.2)));
    const sum = odds.reduce((a, b) => a + b, 0);
    pts = s.players.map((p, i) => total(p)
      + p.safeties.reduce((a, c) => a + SCORING.safety + (c.cf ? SCORING.coupFourre : 0), 0)
      + s.contracts.reduce((a, c) => a + (c.by === i ? CONTRACTS[c.id].pts : 0), 0)
      + (odds[i] / sum) * (SCORING.tripCompleted + (count256(p) ? 0 : SCORING.safeTrip)));
  }
  return pts[pIdx] - Math.max(...pts.filter((_, i) => i !== pIdx));
}

/** Joue la suite de la manche : l'heuristique du BOFH pour lui-même, celle du Sysadmin pour les autres. */
function playout(s, pIdx, rand) {
  for (let k = 0; k < LOOKAHEAD.turns * 2 * s.players.length && s.phase !== 'roundOver' && s.phase !== 'matchOver'; k++) {
    const i = s.current;
    if (s.phase === 'extension') decideExtension(s, i, false);
    else if (s.phase === 'captcha') applyAction(s, i, { type: 'captcha', picks: solveCaptcha(s, 'normal', rand) });
    else if (s.mustDraw) applyAction(s, i, { type: 'draw' });
    else applyAction(s, i, heuristic(s, i, rand, NEUTRAL, i === pIdx ? 'hard' : 'normal'));
  }
  return standing(s, pIdx);
}

/**
 * Part du coup que propose l'heuristique, puis compare chaque autre candidat à celui-ci dans les mêmes
 * suites imaginées. On ne change d'avis que si l'écart est net : sinon le hasard déciderait à sa place.
 * `idleMargin` : écart exigé pour jeter ou passer alors qu'un coup utile est possible.
 */
function lookahead(state, pIdx, rand, style, level = 'hard', idleMargin = LOOKAHEAD.margin) {
  const me = state.players[pIdx];
  const base = heuristic(state, pIdx, rand, style, level);
  const plays = rankPlays(state, pIdx, level, rand, style);
  if (plays[0]?.score > 5000) return asAction(plays[0]); // ce coup termine la manche
  const candidates = [base];
  const propose = (a) => { if (!candidates.some((c) => c.type === a.type && c.cardId === a.cardId && c.target === a.target && c.pairId === a.pairId)) candidates.push(a); };
  plays.slice(0, LOOKAHEAD.candidates - 2).map(asAction).forEach(propose);
  if (canPass(state, pIdx)) propose({ type: 'pass' });
  me.hand
    .map((card) => ({ card, v: keepValue(state, pIdx, card, me.hand) }))
    .filter((x) => x.v < 900)
    .sort((a, b) => a.v - b.v)
    .slice(0, 2)
    .forEach(({ card }) => propose({ type: 'discard', cardId: card.id }));
  if (canCallHotline(state, pIdx)) propose({ type: 'hotline' });
  if (candidates.length === 1) return base;

  const gaps = candidates.map(() => []);
  for (let n = 0; n < LOOKAHEAD.playouts; n++) {
    const seed = Math.floor(rand() * 2 ** 31);
    const values = candidates.map((action) => {
      const r = seeded(seed);
      const s = imagine(state, pIdx, r);
      applyAction(s, pIdx, action);
      return playout(s, pIdx, r);
    });
    values.forEach((v, k) => gaps[k].push(v - values[0]));
  }
  let best = base;
  let bestEdge = 0;
  for (let k = 1; k < candidates.length; k++) {
    const mean = gaps[k].reduce((a, b) => a + b, 0) / gaps[k].length;
    const variance = gaps[k].reduce((a, b) => a + (b - mean) ** 2, 0) / (gaps[k].length - 1);
    const margin = base.type === 'play' && candidates[k].type !== 'play' ? idleMargin : LOOKAHEAD.margin;
    const edge = mean - margin * Math.sqrt(variance / gaps[k].length);
    if (edge > bestEdge) { bestEdge = edge; best = candidates[k]; }
  }
  return best;
}

function seeded(a) {
  return () => {
    let t = (a = (a + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Le robot doit-il déclarer l'Overclocking ? */
export function chooseExtension(state, pIdx, level = 'normal') {
  if (level === 'easy') return Math.random() < 0.3;
  const me = state.players[pIdx];
  const lead = total(me) - Math.max(...state.players.filter((_, i) => i !== pIdx).map(total));
  const needed = 1024 - total(me);
  if (needed > 256 || state.deck.length < 20) return false;
  return level === 'hard' ? lead >= 128 || (lead >= 64 && me.safeties.length >= 2) : lead >= 160;
}

/** Réponse d'un robot au Captcha : juste ou à côté, selon son niveau. */
export function solveCaptcha(state, level = 'normal', rand = Math.random) {
  const answer = captchaAnswer(state);
  return rand() < (CAPTCHA_SKILL[level] ?? 0.35) ? answer : answer.slice(1);
}

// ---------------------------------------------------------------- conseil au joueur

/** Conseil pour le joueur `pIdx` : un coup raisonnable et la raison, en une phrase. */
export function suggest(state, pIdx) {
  const me = state.players[pIdx];
  if (state.mustDraw) return { action: { type: 'draw' }, why: 'Commencez par piocher : vous choisirez ensuite.' };
  // Graine tirée de l'état : redemander conseil au même moment donne la même réponse. Et on ne conseille
  // de jeter une carte, alors qu'on pourrait en jouer une, que si l'avantage est très net.
  const action = lookahead(state, pIdx, seeded(state.seq * 7919 + pIdx), NEUTRAL, 'hard', 3);
  const card = me.hand.find((c) => c.id === action.cardId);
  const d = card && def(card);
  let why;
  if (action.type === 'pass') why = 'Rien d’utile à jouer : gardez vos cartes et passez.';
  else if (action.type === 'hotline') why = 'Connexion coupée et pas de parade : tentez la Hotline.';
  else if (action.type === 'discard') why = `${me.hand.some((c) => playOptions(state, pIdx, c).targets.length) ? 'Gardez vos autres cartes pour plus tard' : 'Rien à jouer'} : ${d.name} est celle qui vous servira le moins.`;
  else if (playedType(state, card)) {
    const gain = transferValue(state, card) * (action.pairId ? 2 : 1);
    if (gain === goal(state) - total(me)) why = `${gain} bytes, pile ce qu’il manque : vous terminez le transfert.`;
    else why = action.pairId ? `Agrégez vos deux ${d.name} : ${gain} bytes d’un coup.` : `La ligne est libre : transférez ${gain} bytes.`;
  } else if (card.type === 'allow') why = 'Un ALLOW ouvre votre connexion : vous pourrez transférer au prochain tour.';
  else if (d.cat === 'remedy') why = `${d.name} répare ${CARD_TYPES[FAMILIES[d.family].hazard].name}.`;
  else if (d.cat === 'safety') why = `Posez ${d.name} : une immunité, 100 points, et vous rejouez.`;
  else if (d.cat === 'hazard') why = `${state.players[action.target].name} transfère trop vite : ${d.name}.`;
  else why = `${d.name} : ${d.effect.charAt(0).toLowerCase()}${d.effect.slice(1)}`;
  return { action, why };
}
