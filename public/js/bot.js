// IA des robots. N'utilise que l'information publique + sa propre main.
//   easy   → « Stagiaire » : joue souvent au hasard, attaque peu, oublie parfois de jouer.
//   normal → « Sysadmin »  : heuristique solide.
//   hard   → « BOFH »      : imagine la suite de la manche avant de jouer (voir lookahead).

import { FAMILIES, BONDABLE, def, faceType } from './cards.js';
import {
  applyAction, decideExtension, playOptions, bondPartner, total, count256, hasSafety, isUp, isLimited,
  battleTop, statusOf, goal, transferGain, playedType, canCallHotline, canPass, captchaAnswer, contractProgress, SCORING,
} from './engine.js';
import { CONTRACTS } from './contracts.js';
import { personaOf, PERSONAS } from './personas.js';

export const BOT_LEVELS = {
  easy:   { label: 'Stagiaire', hint: 'Facile', desc: 'Débute. Joue au hasard, attaque peu.' },
  normal: { label: 'Sysadmin',  hint: 'Moyen', desc: 'Solide. Joue proprement.' },
  hard:   { label: 'BOFH',      hint: 'Difficile', desc: 'Anticipe la suite. Sans pitié.' },
};

export const BOT_NAMES = Object.keys(PERSONAS);

/** Chances de réussir un Captcha. Ce sont des robots, après tout. */
const CAPTCHA_SKILL = { easy: 0.2, normal: 0.35, hard: 0.5 };

const NEUTRAL = { aggro: 1, sniper: 0, revenge: 0, hoard: 0 };

const isOpen = (state, id) => state.contracts.some((c) => c.id === id && c.by == null);

/** Intérêt d'un coup pour les contrats encore ouverts. */
function contractBonus(state, pIdx, card, pair) {
  const me = state.players[pIdx];
  const type = playedType(state, card);
  const { cat } = def(card);
  const repairs = cat === 'remedy' || card.type === 'ctrlz';
  let s = 0;
  for (const c of state.contracts) {
    if (c.by != null) continue;
    const [done, need, possible] = contractProgress(state, me, c.id);
    if (!possible) continue;
    const prize = CONTRACTS[c.id].pts * 0.6;
    const step = (n = 1) => (done + n >= need ? prize : prize * 0.35);
    if (type) {
      const gain = transferGain(state, pIdx, card, pair ? 2 : 1);
      if ((c.id === 'half' || c.id === 'zen') && done + gain >= need) s += prize;
      if (c.id === 'powers' && BONDABLE.includes(type) && !me.dist.some((x) => faceType(x) === type)) s += step();
      if (c.id === 'dialup' && type === 'd16') s += step(pair ? 2 : 1);
      if (c.id === 'fiber' && type === 'd256') s += prize;
      if (c.id === 'bond' && pair) s += step();
      if (c.id === 'flow') s += step();
      if (c.id === 'exact' && def(type).value * (pair ? 2 : 1) === goal(state) - total(me)) s += prize;
    }
    if (c.id === 'fixes' && repairs) s += step();
    if (c.id === 'chaos' && cat === 'hazard') s += step();
    if (c.id === 'belts' && cat === 'safety' && done + 1 >= need) s += prize * 2;
  }
  return s;
}

/** Peut-on finir la manche au coup suivant s'il reste `rest` bytes ? */
function canFinishWith(hand, rest, { bonding, overflow }) {
  const values = hand.map((c) => (def(c).cat === 'distance' ? def(c).value : 0));
  const fits = (v) => (overflow ? v >= rest : v === rest);
  if (values.some(fits)) return true;
  return bonding && values.some((v, i) => v && v <= 128 && fits(v * 2) && values.indexOf(v) !== i);
}

function playScore(state, pIdx, { card, target, pair }, level, style) {
  const me = state.players[pIdx];
  const d = def(card);
  const mine = total(me);
  const remaining = goal(state) - mine;
  const opponents = state.players.filter((_, i) => i !== pIdx);
  const leaderTotal = Math.max(...opponents.map(total));
  const lateGame = state.deck.length < state.players.length * 4;
  const endgame = lateGame || Math.min(remaining, goal(state) - leaderTotal) <= 256;
  const contracts = level === 'easy' ? 0 : contractBonus(state, pIdx, card, pair);

  if (playedType(state, card)) {
    const gain = transferGain(state, pIdx, card, pair ? 2 : 1);
    if (gain === remaining) return 5100 + contracts - (pair ? 14 : 0);
    let s = 100 + gain + contracts - (pair ? 14 : 0); // agréger coûte une carte de main
    if (level === 'hard' && canFinishWith(me.hand.filter((c) => c !== card && c !== pair), remaining - gain, state.config)) s += 90;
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
      if (level === 'easy') return 150;
      if (style.hoard) return endgame ? 300 : 0; // elle attend le Hotfix
      return (endgame ? 300 : level === 'normal' ? 90 : state.players.length > 2 ? 70 : 12) + contracts;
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
      s *= style.aggro * (level === 'easy' ? 0.5 : 1);
      if (style.sniper) s *= tRemaining <= 256 ? 1 + style.sniper * 0.6 : 1 - style.sniper * 0.75;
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
function keepValue(state, pIdx, card, hand, style = NEUTRAL) {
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
      const { bonding, overflow } = state.config;
      if (d.value > remaining && !overflow) return 0;
      if (card.type === 'd256' && count256(me) >= 2) return 0;
      const twin = bonding && dupes > 1 && BONDABLE.includes(card.type) && d.value < remaining && (overflow || d.value * 2 <= remaining) ? 12 : 0;
      return (remaining <= 128 ? 55 : 10) + Math.min(d.value, remaining) / 4 + twin;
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
      return (card.type === 'throttle' ? 30 : dupes > 1 ? 35 : 50) + style.sniper * 40; // un sniper garde ses munitions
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

/** Le coup d'un joueur absent : prudent, et sans jamais dépenser son appel à la hotline. */
export function standIn(state, pIdx, rand = Math.random) {
  return heuristic(state, pIdx, rand, NEUTRAL, 'normal', 0);
}

/** Chance qu'un robot coincé décroche le téléphone à ce tour : il attend d'abord que la bonne carte vienne seule. Le BOFH, lui, n'attend guère. */
const CALL = { easy: 0.15, normal: 0.15, hard: 0.8 };
/** Au bout de ce nombre de tours sans connexion, il n'attend plus. */
const PATIENCE = 5;
/** Part des tours où le Stagiaire joue au hasard, et de ceux où il jette une carte au lieu de jouer. */
const EASY = { random: 0.65, forgets: 0.15 };

function heuristic(state, pIdx, rand, style, level, calls = CALL[level]) {
  const me = state.players[pIdx];
  const options = rankPlays(state, pIdx, level, rand, style);

  const forgets = level === 'easy' && rand() < EASY.forgets;
  if (level === 'easy' && !forgets && options.length && rand() < EASY.random) return asAction(options[Math.floor(rand() * options.length)]);

  const best = options[0];
  if (best && best.score > 10 && !(forgets && best.score < 5000)) return asAction(best);

  if (canCallHotline(state, pIdx) && (rand() < calls || (calls && me.tally.down >= PATIENCE))) return { type: 'hotline' };
  if (canPass(state, pIdx)) return { type: 'pass' }; // main incomplète : autant garder ses cartes

  // Défausse
  let worst = null;
  let worstV = Infinity;
  for (const card of me.hand) {
    let v = keepValue(state, pIdx, card, me.hand, style);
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
export const LOOKAHEAD = { playouts: 60, candidates: 6, turns: 1, margin: 1 };

/**
 * Une donne telle que `pIdx` peut l'imaginer : ce qu'il ne voit pas (mains adverses et pioche)
 * est rebattu au hasard. Il ne triche donc jamais, il parie.
 */
function imagine(state, pIdx, rand) {
  const hidden = state.deck.concat(...state.players.filter((_, i) => i !== pIdx).map((p) => p.hand));
  for (let i = hidden.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [hidden[i], hidden[j]] = [hidden[j], hidden[i]];
  }
  const hands = state.players.map((p, i) => (i === pIdx ? p.hand : hidden.splice(0, p.hand.length)));
  return { deck: hidden, hands };
}

/** Copie de la partie avec la donne imaginée : on y joue la suite sans toucher à la vraie. */
function branch(state, { deck, hands }, rngState) {
  return {
    ...state,
    players: state.players.map((p, i) => ({
      ...p,
      hand: hands[i].slice(), battle: p.battle.slice(), speed: p.speed.slice(), dist: p.dist.slice(), safeties: p.safeties.slice(),
      tally: { ...p.tally }, career: { ...p.career },
    })),
    deck: deck.slice(),
    discard: state.discard.slice(),
    contracts: state.contracts.map((c) => ({ ...c })),
    filled: state.filled.slice(),
    config: { ...state.config, targetScore: Infinity, payloads: false, events: false },
    log: [], history: [], pendingPerks: {},
    rngState,
  };
}

/**
 * Ce qui fait finir premier : poids d'une régression sur 236 000 positions relevées dans des manches entre
 * Sysadmins, vérifiée sur 135 000 autres. `rest` porte sur la racine de ce qu'il reste à transférer, `held`
 * sur les bottes en main, `bytes` sur les quatre plus gros transferts en main, `wait` sur le rang de jeu.
 */
const ODDS = { rest: -2.95, limited: -0.8, waiting: -0.45, blocked: -0.5, root: 0.42, safety: 0.12, held: 0.3, bytes: 0.72, wait: -0.27 };
/** Part de ce qui leur reste que les autres transfèrent encore avant la fin de la manche. */
const CATCH_UP = 0.49;

/** A-t-il en main de quoi rouvrir sa connexion ? */
function canReopen(s, p, st) {
  const has = (t) => p.hand.some((c) => c.type === t);
  const open = has('allow') || has('root');
  if (st.code === 'waiting') return open;
  const fam = Object.values(FAMILIES).find((f) => f.hazard === st.hazard);
  return (has(fam.remedy) || has(fam.safety) || has('ctrlz')) && (s.config.reconnect || hasSafety(p, 'root') || open);
}

/** Ses promesses de finir premier : à comparer à celles des autres (voir standing). */
function promise(s, i) {
  const p = s.players[i];
  const st = statusOf(p);
  const rest = goal(s) - total(p);
  const values = p.hand.map((c) => (def(c).cat === 'distance' ? Math.min(def(c).value, rest) : 0)).sort((a, b) => b - a);
  const n = s.players.length;
  return ODDS.rest * Math.sqrt(rest / 256)
    + (isLimited(p) ? ODDS.limited * (p.hand.some((c) => c.type === 'upgrade') ? 0.3 : 1) : 0)
    + (st.code === 'up' || canReopen(s, p, st) ? 0 : ODDS[st.code])
    + p.safeties.reduce((a, c) => a + (c.type === 'root' ? ODDS.root : ODDS.safety), 0)
    + ODDS.held * p.hand.filter((c) => def(c).cat === 'safety').length
    + ODDS.bytes * Math.min(rest, values.slice(0, 4).reduce((a, b) => a + b, 0)) / 256
    + ODDS.wait * ((i - s.current + n) % n) / n;
}

/** Avance de `pIdx` sur le meilleur adversaire, en points. Si la manche n'est pas finie, la prime d'arrivée se partage selon les chances de chacun. */
function standing(s, pIdx) {
  let pts;
  if (s.phase === 'roundOver') pts = s.roundResult.rows.map((r) => r.sum);
  else {
    const hopes = s.players.map((_, i) => promise(s, i));
    const top = Math.max(...hopes);
    const odds = hopes.map((h) => Math.exp(h - top));
    const sum = odds.reduce((a, b) => a + b, 0);
    pts = s.players.map((p, i) => {
      const first = odds[i] / sum;
      const rest = goal(s) - total(p);
      return total(p)
        + p.safeties.reduce((a, c) => a + SCORING.safety + (c.cf ? SCORING.coupFourre : 0), 0)
        + s.filled.reduce((a, c) => a + (c.by === i ? CONTRACTS[c.id].pts : 0), 0)
        + first * (SCORING.tripCompleted + (count256(p) ? 0 : SCORING.safeTrip) + rest)
        + (1 - first) * CATCH_UP * rest;
    });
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
 */
function lookahead(state, pIdx, rand, style, level = 'hard') {
  const me = state.players[pIdx];
  const base = heuristic(state, pIdx, rand, style, level);
  const plays = rankPlays(state, pIdx, level, rand, style);
  if (plays[0]?.score > 5000) return asAction(plays[0]); // ce coup termine la manche
  const candidates = [base];
  const propose = (a) => { if (!candidates.some((c) => c.type === a.type && c.cardId === a.cardId && c.target === a.target && c.pairId === a.pairId)) candidates.push(a); };
  plays.slice(0, LOOKAHEAD.candidates - 2).map(asAction).forEach(propose);
  if (canPass(state, pIdx)) propose({ type: 'pass' });
  me.hand
    .map((card) => ({ card, v: keepValue(state, pIdx, card, me.hand, style) }))
    .filter((x) => x.v < 900)
    .sort((a, b) => a.v - b.v)
    .slice(0, 2)
    .forEach(({ card }) => propose({ type: 'discard', cardId: card.id }));
  if (canCallHotline(state, pIdx)) propose({ type: 'hotline' });
  if (candidates.length === 1) return base;

  const gaps = candidates.map(() => []);
  for (let n = 0; n < LOOKAHEAD.playouts; n++) {
    const seed = Math.floor(rand() * 2 ** 31);
    const world = imagine(state, pIdx, seeded(seed));
    const values = candidates.map((action) => {
      const s = branch(state, world, seed);
      applyAction(s, pIdx, action);
      return playout(s, pIdx, seeded(seed + 1));
    });
    values.forEach((v, k) => gaps[k].push(v - values[0]));
  }
  let best = base;
  let bestEdge = 0;
  for (let k = 1; k < candidates.length; k++) {
    const mean = gaps[k].reduce((a, b) => a + b, 0) / gaps[k].length;
    const variance = gaps[k].reduce((a, b) => a + (b - mean) ** 2, 0) / (gaps[k].length - 1);
    const edge = mean - LOOKAHEAD.margin * Math.sqrt(variance / gaps[k].length);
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
