// Moteur de règles de 1024 Bytes. Pur, sans DOM : tourne dans le navigateur (solo)
// et sur le serveur (parties en ligne). L'état est un objet JSON sérialisable.

import {
  TARGET, MAX_256, THROTTLE_MAX, FAMILIES, CARD_TYPES, BONDABLE, buildDeck, def, faceType,
} from './cards.js';
import { FILES, PERKS, pickFiles } from './files.js';
import { EVENTS } from './events.js';
import { CONTRACTS, pickContracts } from './contracts.js';

export const HAND_SIZE = 6;
/** On pioche au début de son tour tant qu'on tient moins de cartes que cela : une carte gagnée en plus le reste. */
export const HAND_LIMIT = 8;
/** Nombre de fois où la corbeille peut être remélangée en pioche au cours d'une manche. */
export const MAX_RESHUFFLES = 3;
const CONTRACTS_PER_ROUND = 2;
/** Tours pendant lesquels l'avantage « Adversaires bridés » limite les autres. */
const PERK_TURNS = 3;

export const SCORING = {
  safety: 100,
  allSafeties: 300,
  coupFourre: 300,
  tripCompleted: 400,
  delayedAction: 300,
  safeTrip: 300,
  shutout: 500,
  extension: 200,
};

// ---------------------------------------------------------------- helpers

function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const top = (pile) => (pile.length ? pile[pile.length - 1] : null);
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Objectif de transfert selon le nombre de joueurs (à 4 en chacun pour soi, 768 + Overclocking possible). */
export function defaultTarget(nPlayers) {
  return nPlayers <= 3 ? TARGET : 768;
}

export const goal = (state) => (state.extended ? TARGET : state.config.target || TARGET);

export const battleTop = (p) => top(p.battle);
export const speedTop = (p) => top(p.speed);
export const hasSafety = (p, type) => p.safeties.some((s) => s.type === type);
/** Bytes transférés : chaque carte posée garde la valeur `v` qu'elle a rapportée. */
export const total = (p) => p.dist.reduce((s, c) => s + c.v, 0);
export const count256 = (p) => p.dist.filter((c) => faceType(c) === 'd256').length;

/** Bytes qu'il reste à transférer. */
export const left = (state, p) => goal(state) - total(p);

const eventBonus = (state) => (state.activeEvent?.id === 'happyhour' ? 16 : 0);
/** Type de carte Transfert réellement joué (un Fork copie la dernière posée), ou null. */
export const playedType = (state, card) => (card.type === 'fork' ? state.lastTransfer : def(card).cat === 'distance' ? card.type : null);
/** Bytes rapportés par une carte Transfert, ou par `n` identiques : bonus compris, et jamais plus que ce qu'il reste. */
export function transferGain(state, pIdx, card, n = 1) {
  const type = playedType(state, card);
  return type ? Math.min((CARD_TYPES[type].value + eventBonus(state)) * n, left(state, state.players[pIdx])) : 0;
}

export function isUp(p) {
  const t = battleTop(p);
  if (t && def(t).cat === 'hazard') return false;
  if (hasSafety(p, 'root')) return true;
  return !!t && t.type === 'allow';
}

export function isLimited(p) {
  const t = speedTop(p);
  return !!t && t.type === 'throttle' && !hasSafety(p, 'root');
}

/** Résumé lisible de la situation d'un joueur. */
export function statusOf(p) {
  const t = battleTop(p);
  if (t && def(t).cat === 'hazard') return { code: 'blocked', hazard: t.type };
  if (isUp(p)) return { code: 'up' };
  return { code: 'waiting' }; // attend un ALLOW
}

// ---------------------------------------------------------------- création

const freshTally = () => ({ attacks: 0, hits: 0, bonds: 0, streak: 0, down: 0, fixes: 0, exact: false });
const freshCareer = () => ({ bytes: 0, attacks: 0, hotfix: 0, bonds: 0, contracts: 0 });

/**
 * @param {object} o
 * @param {{id:string,name:string,isBot?:boolean,difficulty?:string,avatar?:string}[]} o.players
 * @param {number} [o.targetScore] score à atteindre (0 = une seule manche)
 * @param {boolean} [o.bonding] agrégation : deux cartes Transfert identiques dans le même tour
 * @param {boolean} [o.contracts] deux contrats publics à la fois
 * @param {boolean} [o.reconnect] reprise automatique : un ALLOW dans chaque main de départ, et réparer suffit à rouvrir la connexion
 * @param {boolean} [o.overflow] dernier paquet : la carte qui termine peut dépasser l'objectif
 */
export function createMatch({
  players, targetScore = 5000, target, seed,
  payloads = true, events = true, hacker = false, hotline = true, bonding = true, contracts = true, reconnect = true, overflow = true,
} = {}) {
  const state = {
    config: { targetScore, target: target || defaultTarget(players.length), payloads, events, hacker, hotline, bonding, contracts, reconnect, overflow },
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: !!p.isBot,
      difficulty: p.difficulty || 'normal',
      avatar: p.avatar || null,
      score: 0,
      hand: [], battle: [], speed: [], dist: [], safeties: [],
      tally: freshTally(),
      career: freshCareer(),
    })),
    round: 0,
    deck: [],
    discard: [],
    current: 0,
    dealer: -1,
    phase: 'lobby',
    seq: 0,
    log: [],
    lastAction: null,
    deckExhausted: false,
    roundResult: null,
    history: [],
    pendingPerks: {},
    contracts: [],
    filled: [],
    mustDraw: false,
    drew: false,
    captcha: null,
    rngState: seed ?? Math.floor(Math.random() * 2 ** 31),
  };
  state.dealer = Math.floor(rng(state)() * players.length); // qui commence le match se tire au sort
  startRound(state);
  return state;
}

// RNG déterministe (mulberry32) stocké dans l'état → reproductible et sérialisable.
function rng(state) {
  return () => {
    let t = (state.rngState = (state.rngState + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function startRound(state) {
  const rand = rng(state);
  const n = state.players.length;
  state.round += 1;
  state.deck = shuffle(buildDeck({ hacker: state.config.hacker }), rand);
  state.turnCount = 0;
  state.activeEvent = null;
  state.lastEvent = null;
  state.pastEvents = [];
  state.nextEventAt = n * (3 + Math.floor(rand() * 2)); // premier événement après 3-4 tours de table
  state.discard = [];
  state.deckExhausted = false;
  state.reshuffles = 0;
  state.extended = false;
  state.extendedBy = null;
  state.roundResult = null;
  state.lastAction = null;
  state.lastTransfer = null;
  state.captcha = null;
  state.perks = [];
  for (const p of state.players) {
    p.hand = []; p.battle = []; p.speed = []; p.dist = []; p.safeties = [];
    p.vpn = false; p.captcha = null; p.lastAttackedBy = null; p.file = null; p.called = false;
    p.tally = freshTally();
  }
  // Les avantages prennent leurs cartes avant la distribution : ensuite, elles seraient peut-être déjà en main.
  const perks = state.config.payloads ? applyPerks(state) : [];
  state.pendingPerks = {};
  if (state.config.reconnect) for (const p of state.players) p.hand.push(takeCard(state, 'allow'));
  while (state.players.some((p) => p.hand.length < HAND_SIZE)) {
    for (const p of state.players) if (p.hand.length < HAND_SIZE) p.hand.push(state.deck.pop());
  }
  for (const i of perks) state.players[i].hand.push(state.deck.pop());
  // Payloads : un fichier par joueur pour cette manche
  if (state.config.payloads) pickFiles(n, rand).forEach((f, i) => { state.players[i].file = f; });
  state.contracts = state.config.contracts
    ? pickContracts(CONTRACTS_PER_ROUND, state.config, rand).map((id) => ({ id, by: null }))
    : [];
  state.filled = [];
  state.dealer = (state.dealer + 1) % n;
  state.current = (state.dealer + 1) % n;
  state.phase = 'play';
  log(state, { kind: 'system', text: `Manche ${state.round} : objectif ${goal(state)} bytes.` });
  for (const p of state.perks) log(state, { kind: 'payload', by: p.by, text: `Avantage de ${FILES[p.file]?.name || 'son fichier'} pour ${state.players[p.by].name} : ${PERKS[p.perk].short}.` });
  beginTurn(state);
}

/** Retire de la corbeille (option) puis du paquet une carte du type donné (null si épuisé). */
function takeCard(state, type, { fromDiscard = false } = {}) {
  for (const pile of fromDiscard ? [state.discard, state.deck] : [state.deck]) {
    const i = pile.findIndex((c) => c.type === type);
    if (i >= 0) return pile.splice(i, 1)[0];
  }
  return null;
}

/**
 * Avantages des fichiers envoyés à la manche précédente. `state.perks` garde ce qui a servi, pour l'annoncer.
 * @returns {number[]} joueurs qui reçoivent une carte de plus après la distribution
 */
function applyPerks(state) {
  const extra = [];
  for (const [idx, perk] of Object.entries(state.pendingPerks || {})) {
    const by = Number(idx);
    const p = state.players[by];
    if (!p) continue;
    if (perk === 'extra') extra.push(by);
    if (perk === 'allow') p.battle.push(takeCard(state, 'allow'));
    if (perk === 'bytes') p.dist.push({ ...takeCard(state, 'd64'), v: 64 });
    if (perk === 'throttle') state.players.forEach((o, j) => { if (j !== by) o.speed.push({ ...takeCard(state, 'throttle'), turns: PERK_TURNS }); });
    state.perks.push({ by, perk, file: p.lastFile });
  }
  return extra;
}

function log(state, entry) {
  state.seq += 1;
  state.log.push({ seq: state.seq, ...entry });
  if (state.log.length > 80) state.log.splice(0, state.log.length - 80);
}

/** Met une carte à la corbeille en oubliant ce qu'elle valait une fois posée. */
function toDiscard(state, ...cards) {
  for (const { id, type } of cards) state.discard.push({ id, type });
}

/**
 * Pioche vide : on remélange la corbeille pour refaire une pioche (au plus MAX_RESHUFFLES fois).
 * Au-delà, la pioche est définitivement épuisée et la manche finit quand les mains sont vides.
 */
function refillDeck(state) {
  if (state.deck.length || state.deckExhausted) return;
  if (state.reshuffles < MAX_RESHUFFLES && state.discard.length) {
    state.deck = shuffle(state.discard.splice(0), rng(state));
    state.reshuffles += 1;
    log(state, { kind: 'reshuffle', text: `Corbeille recyclée : ${plural(state.deck.length, 'carte')} de retour dans la pioche (${state.reshuffles}/${MAX_RESHUFFLES}).` });
    return;
  }
  state.deckExhausted = true;
  log(state, { kind: 'system', text: 'Pioche épuisée : on finit la manche avec les cartes en main.' });
}

function draw(state, p) {
  refillDeck(state);
  if (!state.deck.length) return null;
  const c = state.deck.pop();
  p.hand.push(c);
  refillDeck(state);
  return c;
}

function beginTurn(state) {
  refillDeck(state);
  if (state.phase !== 'play') return;
  if (deadEnd(state)) return endRound(state, null);
  tickEvents(state);
  // Saute les joueurs qui n'ont plus rien à jouer (pioche et main vides).
  const n = state.players.length;
  for (let k = 0; k < n; k++) {
    const p = state.players[state.current];
    if (p.hand.length || state.deck.length) {
      p.vpn = false; // le VPN protège jusqu'au début de son propre tour
      state.turnCount += 1;
      renewContracts(state);
      openTurn(state, p);
      state.turnStartedAt = Date.now();
      if (p.captcha) startCaptcha(state, p);
      return;
    }
    state.current = (state.current + 1) % n;
  }
  endRound(state, null);
}

/** Le joueur pioche lui-même, sauf si sa main est pleine. */
function openTurn(state, p) {
  state.mustDraw = state.deck.length > 0 && p.hand.length < HAND_LIMIT;
  state.drew = false;
}

/** Cette carte Transfert peut-elle encore servir à ce joueur, une fois sa connexion ouverte ? */
function fits(state, p, card) {
  const type = playedType(state, card);
  return !!type && (state.config.overflow || CARD_TYPES[type].value <= left(state, p)) && (type !== 'd256' || count256(p) < MAX_256);
}

/** Plus personne ne peut avancer : aucune carte encore en jeu ne fera transférer qui que ce soit. */
function deadEnd(state) {
  const { overflow, reconnect } = state.config;
  if (overflow && !state.deckExhausted) return false;
  if (!state.deckExhausted) {
    const cards = [...state.deck, ...(state.reshuffles < MAX_RESHUFFLES ? state.discard : []), ...state.players.flatMap((p) => p.hand)];
    return !state.players.some((p) => cards.some((c) => fits(state, p, c)));
  }
  // Pioche épuisée : chacun n'a plus que sa main, bottes comprises.
  return !state.players.some((p) => {
    const has = (...types) => p.hand.some((c) => types.includes(c.type));
    if (p.hand.some((c) => def(c).cat === 'safety')) return true;
    const { code, hazard } = statusOf(p);
    const remedy = code === 'blocked' ? FAMILIES[def(hazard).family].remedy : 'allow';
    const calls = state.config.hotline && !p.called && code !== 'up' && !!supportCard(state, p); // le support puise aussi dans la corbeille
    const reopens = code === 'up' || calls || (code === 'blocked' && has('ctrlz')) || (has(remedy) && (reconnect || has('allow') || hasSafety(p, 'root')));
    const slow = isLimited(p) && !has('upgrade', 'ctrlz');
    return reopens && p.hand.some((c) => fits(state, p, c) && (!slow || CARD_TYPES[playedType(state, c)].value <= THROTTLE_MAX));
  });
}

// ---------------------------------------------------------------- captcha

export const CAPTCHA_KINDS = {
  floppy: 'des disquettes',
  mouse: 'des souris',
  cat: 'des chats',
  toaster: 'des grille-pains connectés',
  server: 'des serveurs',
  bsod: 'des écrans bleus',
};

function startCaptcha(state, p) {
  const rand = rng(state);
  const kinds = Object.keys(CAPTCHA_KINDS);
  const kind = kinds[Math.floor(rand() * kinds.length)];
  const others = kinds.filter((k) => k !== kind);
  const right = 3 + Math.floor(rand() * 2); // 3 ou 4 bonnes cases sur 9
  const tiles = shuffle(Array.from({ length: 9 }, (_, i) => (i < right ? kind : others[Math.floor(rand() * others.length)])), rand);
  const { by } = p.captcha;
  p.captcha = null;
  state.phase = 'captcha';
  state.captcha = { seat: state.players.indexOf(p), by, kind, tiles };
  log(state, { kind: 'captcha', by: state.captcha.seat, text: `Captcha : ${p.name} doit prouver ne pas être un robot.` });
}

/** Indices des cases à cocher pour réussir le Captcha en cours. */
export const captchaAnswer = (state) => state.captcha.tiles.flatMap((k, i) => (k === state.captcha.kind ? [i] : []));

function answerCaptcha(state, pIdx, picks) {
  const want = captchaAnswer(state);
  const got = new Set(Array.isArray(picks) ? picks : []);
  const ok = got.size === want.length && want.every((i) => got.has(i));
  const p = state.players[pIdx];
  state.captcha = null;
  state.phase = 'play';
  state.lastAction = { type: 'captcha', by: pIdx, ok };
  log(state, { kind: 'captcha', by: pIdx, text: ok ? `${p.name} réussit le Captcha et garde son tour.` : `${p.name} rate le Captcha et passe son tour.` });
  if (!ok) endOfTurn(state, pIdx);
  return { ok: true };
}

// ---------------------------------------------------------------- événements réseau

function tickEvents(state) {
  const n = state.players.length;
  if (state.activeEvent && state.turnCount >= state.activeEvent.until) {
    log(state, { kind: 'event', text: `Fin de l’alerte : ${EVENTS[state.activeEvent.id].name}.` });
    state.activeEvent = null;
  }
  if (!state.config.events || state.turnCount < state.nextEventAt) return;
  const rand = rng(state);
  const useful = Object.keys(EVENTS).filter((k) => eventMatters(state, k));
  const fresh = useful.filter((k) => !state.pastEvents?.includes(k)); // jamais deux fois le même tant qu'il en reste d'autres
  const ids = fresh.length ? fresh : useful;
  const id = ids[Math.floor(rand() * ids.length)];
  state.nextEventAt = state.turnCount + n * (5 + Math.floor(rand() * 4)); // puis tous les 5 à 8 tours de table
  triggerEvent(state, id);
}

/** Un événement qui n'aurait aucun effet n'est pas tiré. */
function eventMatters(state, id) {
  if (EVENTS[id].draws) return state.deck.length >= state.players.length;
  if (id === 'dns') return state.players.some((p) => battleTop(p)?.type === 'allow' && !hasSafety(p, 'root'));
  if (id === 'gates') return state.players.some((p) => !isUp(p) || isLimited(p));
  return true;
}

export function triggerEvent(state, id) {
  const ev = EVENTS[id];
  const n = state.players.length;
  const hands = state.players.map(() => ({})); // ce que l'événement prend et donne à chacun : { lost, got } (voir viewFor)
  state.lastEvent = { id, seq: state.seq + 1, hands };
  (state.pastEvents ||= []).push(id);
  log(state, { kind: 'event', event: id, text: `${ev.name} : ${ev.desc}` });
  if (ev.duration) state.activeEvent = { id, until: state.turnCount + n * ev.duration };
  const rand = rng(state);
  switch (id) {
    case 'dns':
      for (const p of state.players) {
        if (!hasSafety(p, 'root') && battleTop(p)?.type === 'allow') hangUp(state, p);
      }
      break;
    case 'migration': {
      const before = state.players.map((p) => p.hand);
      state.players.forEach((p, i) => { p.hand = before[(i - 1 + n) % n]; });
      break;
    }
    case 'intern':
      state.players.forEach((p, i) => {
        if (!p.hand.length) return;
        const lost = p.hand.splice(Math.floor(rand() * p.hand.length), 1)[0];
        toDiscard(state, lost);
        hands[i] = { lost: lost.type, got: draw(state, p)?.type };
      });
      break;
    case 'delivery':
      state.players.forEach((p, i) => { hands[i] = { got: draw(state, p)?.type }; });
      break;
    case 'gates':
      for (const p of state.players) {
        if (def(battleTop(p) || { type: 'allow' }).cat === 'hazard') toDiscard(state, p.battle.pop());
        if (speedTop(p)?.type === 'throttle') toDiscard(state, p.speed.pop());
        if (!isUp(p)) {
          const c = takeCard(state, 'allow', { fromDiscard: true });
          if (c) p.battle.push(c);
        }
      }
      break;
  }
}

// ---------------------------------------------------------------- légalité

/** Pourquoi `n` cartes de type `type` ne passent pas pour ce joueur (null si elles passent). */
function transferBlock(state, p, type, n = 1) {
  if (!isUp(p)) {
    const s = statusOf(p);
    return s.code === 'blocked'
      ? `Votre connexion est coupée : ${CARD_TYPES[s.hazard].name}.`
      : 'Il faut d’abord un ALLOW pour ouvrir la connexion.';
  }
  const value = CARD_TYPES[type].value;
  if (value * n > THROTTLE_MAX) {
    if (isLimited(p)) return `Débit limité : ${THROTTLE_MAX} bytes maximum par tour.`;
    if (state.activeEvent?.id === 'maintenance') return `Maintenance en cours : ${THROTTLE_MAX} bytes maximum par tour.`;
  }
  const rest = left(state, p);
  if (!state.config.overflow && value * n > rest) return `Trop gros : il ne reste que ${rest} bytes à transférer.`;
  if (type === 'd256' && count256(p) + n > MAX_256) return `Déjà ${MAX_256} cartes Fibre posées dans cette manche.`;
  return null;
}

/** Autre carte identique de la main, si les deux peuvent partir ensemble (agrégation) et servent toutes les deux. */
export function bondPartner(state, pIdx, card) {
  if (!state.config.bonding || !BONDABLE.includes(card.type)) return null;
  const p = state.players[pIdx];
  if (transferGain(state, pIdx, card) >= left(state, p)) return null;
  const twin = p.hand.find((c) => c.type === card.type && c.id !== card.id);
  return twin && !transferBlock(state, p, card.type, 2) ? twin : null;
}

/**
 * Renvoie les cibles possibles (indices de joueurs) pour une carte, ou un message
 * expliquant pourquoi elle est injouable.
 * @returns {{targets:number[], reason?:string}}
 */
export function playOptions(state, pIdx, card) {
  const p = state.players[pIdx];
  const d = def(card);
  const no = (reason) => ({ targets: [], reason });
  const useless = uselessReason(state, pIdx, card);
  if (useless) return no(useless);

  switch (d.cat) {
    case 'distance': {
      const why = transferBlock(state, p, card.type);
      return why ? no(why) : { targets: [pIdx] };
    }
    case 'remedy': {
      if (card.type === 'allow') {
        const t = battleTop(p);
        if (!t || t.type === 'deny' || (def(t).cat === 'remedy' && t.type !== 'allow')) return { targets: [pIdx] };
        if (t.type === 'allow') return no('Votre connexion est déjà ouverte.');
        return no(`Réparez d’abord : ${CARD_TYPES[t.type].name}.`);
      }
      if (card.type === 'upgrade') {
        return isLimited(p) ? { targets: [pIdx] } : no('Votre débit n’est pas limité.');
      }
      const hazard = FAMILIES[d.family].hazard;
      return battleTop(p)?.type === hazard ? { targets: [pIdx] } : no(`Ne sert que contre : ${CARD_TYPES[hazard].name}.`);
    }
    case 'hazard': {
      const targets = openTargets(state, pIdx, card);
      return targets.length ? { targets } : no(NOBODY);
    }
    case 'safety':
      return { targets: [pIdx] };
    case 'hack':
      return hackOptions(state, pIdx, card, no);
  }
  return no('Carte inconnue.');
}

/** La raison précise, joueur par joueur, s'affiche sur les lignes (voir missReason). */
const NOBODY = 'Personne n’est à portée pour l’instant.';

const opponentsOf = (state, pIdx) => state.players.map((_, i) => i).filter((i) => i !== pIdx);
const openTargets = (state, pIdx, card) => opponentsOf(state, pIdx).filter((i) => !missReason(state.players[i], card));

/** Pourquoi `card` ne peut pas toucher `o` : quelques mots, affichés sur sa ligne (null si elle porte). */
function missReason(o, card) {
  const d = def(card);
  const safety = card.type === 'ddos' ? 'root' : FAMILIES[d.family]?.safety;
  if (safety && hasSafety(o, safety)) return `Immunisé : ${CARD_TYPES[safety].name}`;
  if (o.vpn) return 'Sous VPN';
  switch (card.type) {
    case 'throttle': return isLimited(o) ? 'Déjà bridé' : null;
    case 'phishing': return o.hand.length ? null : 'Main vide';
    case 'captcha': return o.captcha ? 'Captcha déjà envoyé' : null;
    case 'loss': return !o.dist.length ? 'Rien à perdre' : faceType(top(o.dist)) === 'd256' ? 'Fibre : intouchable' : null;
    case 'ddos': return battleTop(o)?.type === 'allow' ? null : 'Pas connecté';
  }
  if (isUp(o)) return null;
  return statusOf(o).code === 'blocked' ? 'Déjà bloqué' : 'Pas connecté';
}

/** Une botte posée rend certaines cartes inutiles jusqu'à la fin de la manche : dire laquelle (null sinon). */
function uselessReason(state, pIdx, card) {
  const d = def(card);
  if (d.cat !== 'remedy' && d.cat !== 'hazard') return null;
  const { hazard, safety } = FAMILIES[d.family];
  const name = CARD_TYPES[safety].name;
  if (d.cat === 'remedy') {
    if (!hasSafety(state.players[pIdx], safety)) return null;
    return `Inutile : votre ${name} ${card.type === 'allow' ? 'remplace ALLOW' : `arrête ${CARD_TYPES[hazard].name}`}.`;
  }
  const [foe, ...others] = opponentsOf(state, pIdx).map((i) => state.players[i]);
  return !others.length && hasSafety(foe, safety) ? `Inutile : ${foe.name} a posé ${name}.` : null;
}

function hackOptions(state, pIdx, card, no) {
  const p = state.players[pIdx];
  const open = openTargets(state, pIdx, card);
  switch (card.type) {
    case 'ctrlz':
      return def(battleTop(p) || { type: 'allow' }).cat === 'hazard' || isLimited(p) ? { targets: [pIdx] } : no('Aucune attaque à annuler.');
    case 'proxy':
      return no('Il part tout seul quand on vous attaque.');
    case 'vpn':
      return p.vpn ? no('VPN déjà actif.') : { targets: [pIdx] };
    case 'update':
      return { targets: [pIdx] };
    case 'phishing':
    case 'captcha':
    case 'loss':
      return open.length ? { targets: open } : no(NOBODY);
    case 'ddos': // il se joue sans viser : tous ceux qui sont à portée sont touchés
      return open.length ? { targets: [pIdx] } : no(NOBODY);
    case 'fork': {
      if (!state.lastTransfer) return no('Aucune carte Transfert à copier pour l’instant.');
      const why = transferBlock(state, p, state.lastTransfer);
      return why ? no(why) : { targets: [pIdx] };
    }
  }
  return no('Carte inconnue.');
}

/** Peut-on garder sa main et passer ? Oui si l'on vient de piocher et qu'on n'a pas plus de 6 cartes. */
export function canPass(state, pIdx) {
  return state.phase === 'play' && state.current === pIdx && !state.mustDraw && state.drew
    && state.players[pIdx].hand.length <= HAND_SIZE;
}

// ---------------------------------------------------------------- actions

/**
 * Applique une action du joueur courant.
 * @param {{type:'draw'|'play'|'discard'|'pass'|'hotline'|'captcha', cardId?:string, pairId?:string, target?:number, picks?:number[]}} action
 * @returns {{ok:true}|{ok:false,error:string}}
 */
export function applyAction(state, pIdx, action) {
  const before = state.lastAction;
  const res = perform(state, pIdx, action);
  if (state.lastAction && state.lastAction !== before) state.lastAction.n = state.actionCount = (state.actionCount || 0) + 1;
  return res;
}

function perform(state, pIdx, action) {
  const fail = (error) => ({ ok: false, error });
  if (state.phase === 'captcha' && pIdx === state.current && action.type === 'captcha') return answerCaptcha(state, pIdx, action.picks);
  if (state.phase !== 'play') return fail(state.phase === 'captcha' ? 'Captcha en cours.' : 'La manche est terminée.');
  if (pIdx !== state.current) return fail('Ce n’est pas votre tour.');
  const p = state.players[pIdx];

  if (action.type === 'draw') {
    if (!state.mustDraw) return fail('Vous avez déjà pioché.');
    draw(state, p);
    state.mustDraw = false;
    state.drew = true;
    state.seq += 1;
    state.lastAction = { type: 'draw', by: pIdx };
    return { ok: true };
  }
  if (state.mustDraw) return fail('Piochez d’abord une carte.');
  if (action.type === 'hotline') return callHotline(state, pIdx);
  if (action.type === 'pass') {
    if (!canPass(state, pIdx)) return fail('Vous avez trop de cartes : jouez-en une ou jetez-en une.');
    state.lastAction = { type: 'pass', by: pIdx };
    log(state, { kind: 'discard', by: pIdx, text: `${p.name} garde sa main et passe.` });
    endOfTurn(state, pIdx);
    return { ok: true };
  }

  const card = p.hand.find((c) => c.id === action.cardId);
  if (!card) return fail('Carte introuvable.');
  const take = (c) => p.hand.splice(p.hand.indexOf(c), 1)[0];

  if (action.type === 'discard') {
    toDiscard(state, take(card));
    state.lastAction = { type: 'discard', by: pIdx, card };
    log(state, { kind: 'discard', by: pIdx, card: card.type, text: `${p.name} met ${def(card).name} à la corbeille.` });
    endOfTurn(state, pIdx);
    return { ok: true };
  }
  if (action.type !== 'play') return fail('Action inconnue.');

  const { targets, reason } = playOptions(state, pIdx, card);
  const target = action.target ?? (targets.length === 1 ? targets[0] : undefined);
  if (!targets.includes(target)) return fail(reason || 'Cible invalide.');

  let pair = null;
  if (action.pairId) {
    pair = bondPartner(state, pIdx, card);
    if (!pair) return fail('Ces deux cartes ne peuvent pas partir ensemble.');
  }

  switch (def(card).cat) {
    case 'distance':
      take(card);
      if (pair) take(pair);
      return postTransfer(state, pIdx, card, pair);
    case 'remedy': {
      take(card);
      const pile = card.type === 'upgrade' ? p.speed : p.battle;
      const repairs = def(top(pile) || card).cat === 'hazard';
      if (repairs) p.tally.fixes += 1;
      // Reprise automatique : la réparation emporte l'attaque, et l'ALLOW posé dessous reprend du service.
      if (repairs && state.config.reconnect && pile === p.battle && card.type !== 'allow') toDiscard(state, pile.pop(), card);
      else pile.push(card);
      state.lastAction = { type: 'play', by: pIdx, target, card };
      log(state, { kind: 'remedy', by: pIdx, card: card.type, text: `${p.name} joue ${def(card).name}.` });
      endOfTurn(state, pIdx);
      return { ok: true };
    }
    case 'safety':
      take(card);
      applySafety(state, p, card, false);
      state.lastAction = { type: 'play', by: pIdx, target, card };
      log(state, { kind: 'safety', by: pIdx, card: card.type, text: `${p.name} pose la botte ${def(card).name} et rejoue.` });
      checkContracts(state);
      beginTurn(state); // tour supplémentaire
      return { ok: true };
    case 'hazard':
      take(card);
      return postHazard(state, pIdx, target, card);
    case 'hack':
      take(card);
      return card.type === 'fork' ? postTransfer(state, pIdx, card, null) : playHack(state, pIdx, card, target);
  }
  return fail('Action impossible.');
}

/** Pose une carte Transfert (ou deux identiques, ou un Fork) sur la ligne du joueur. */
function postTransfer(state, pIdx, card, pair) {
  const p = state.players[pIdx];
  const type = playedType(state, card);
  const cards = pair ? [card, pair] : [card];
  const rest = left(state, p);
  const sum = transferGain(state, pIdx, card, cards.length);
  if (CARD_TYPES[type].value * cards.length === rest) p.tally.exact = true;
  let todo = sum;
  for (const c of cards) {
    const v = Math.min(CARD_TYPES[type].value + eventBonus(state), todo);
    todo -= v;
    p.dist.push({ id: c.id, type: c.type, v, ...(c.type === 'fork' ? { as: type } : {}) });
  }
  p.tally.streak += 1;
  p.career.bytes += sum;
  if (pair) { p.tally.bonds += 1; p.career.bonds += 1; }
  state.lastTransfer = type;
  state.lastAction = { type: 'play', by: pIdx, target: pIdx, card, gain: sum, ...(pair ? { pair } : {}), ...(card.type === 'fork' ? { as: type } : {}) };
  const how = pair ? `en agrégeant deux ${def(card).name}` : card.type === 'fork' ? `en copiant ${CARD_TYPES[type].name}` : `via ${def(card).name}`;
  log(state, { kind: 'distance', by: pIdx, card: card.type, text: `${p.name} transfère ${sum} bytes ${how} (${total(p)}/${goal(state)}).` });
  if (total(p) !== goal(state)) {
    endOfTurn(state, pIdx, true);
    return { ok: true };
  }
  checkContracts(state);
  if (goal(state) < TARGET) {
    // Objectif réduit atteint : le joueur peut déclarer l'Overclocking jusqu'à 1024.
    state.phase = 'extension';
    log(state, { kind: 'system', text: `${p.name} atteint ${goal(state)} bytes. Overclocking jusqu’à ${TARGET} ?` });
  } else endRound(state, pIdx);
  return { ok: true };
}

function postHazard(state, pIdx, target, card) {
  const p = state.players[pIdx];
  const victim = state.players[target];
  const d = def(card);
  p.tally.attacks += 1;
  p.career.attacks += 1;

  // Coup fourré : la victime avait la botte en main.
  const safety = victim.hand.find((c) => c.type === FAMILIES[d.family].safety);
  if (safety) {
    victim.hand.splice(victim.hand.indexOf(safety), 1);
    toDiscard(state, card);
    applySafety(state, victim, safety, true);
    victim.career.hotfix += 1;
    p.tally.streak = 0;
    state.lastAction = { type: 'play', by: pIdx, target, card, coupFourre: safety };
    log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name}…` });
    log(state, { kind: 'coupfourre', by: target, card: safety.type, text: `HOTFIX ! ${victim.name} contre avec ${def(safety).name} (+${SCORING.coupFourre + SCORING.safety} pts) et prend la main.` });
    draw(state, victim); // remplace la botte
    checkContracts(state);
    state.current = target;
    beginTurn(state);
    return { ok: true };
  }

  // Proxy : l'attaque est arrêtée, et retourne à l'envoyeur si elle peut le toucher.
  const proxy = victim.hand.find((c) => c.type === 'proxy');
  if (proxy) {
    victim.hand.splice(victim.hand.indexOf(proxy), 1);
    toDiscard(state, proxy);
    const bounced = !missReason(p, card);
    if (bounced) hit(p, card, target);
    else toDiscard(state, card);
    state.lastAction = { type: 'play', by: pIdx, target, card, proxied: true, bounced };
    log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name}…` });
    log(state, { kind: 'coupfourre', by: target, card: 'proxy', text: bounced
      ? `PROXY ! ${victim.name} renvoie ${d.name} à l’expéditeur : ${p.name} est touché.`
      : `PROXY ! ${victim.name} arrête ${d.name}.` });
    draw(state, victim);
    endOfTurn(state, pIdx);
    return { ok: true };
  }

  hit(victim, card, pIdx);
  p.tally.hits += 1;
  state.lastAction = { type: 'play', by: pIdx, target, card };
  log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name}.` });
  if (state.activeEvent?.id === 'friday' && draw(state, p)) log(state, { kind: 'event', text: `Mise en prod du vendredi : ${p.name} pioche une carte bonus.` });
  endOfTurn(state, pIdx);
  return { ok: true };
}

function hit(victim, card, byIdx) {
  (card.type === 'throttle' ? victim.speed : victim.battle).push(card);
  victim.lastAttackedBy = byIdx;
}

/** Coupe une connexion ouverte. Toute la pile part : une vieille attaque réparée ne doit pas réapparaître dessous. */
const hangUp = (state, p) => toDiscard(state, ...p.battle.splice(0));

// ---------------------------------------------------------------- hotline

export const HOTLINE_LINES = {
  good: [
    'Ticket résolu ! Voici exactement ce qu’il vous faut.',
    'Un technicien compétent ! Espèce rare, observée en direct.',
    'Le niveau 3 a répondu en personne. Respect.',
    'Temps d’attente estimé : oui. Mais voici la bonne carte.',
  ],
  bad: [
    'Avez-vous essayé de redémarrer ? Tenez, prenez ça.',
    'Ticket fermé : « fonctionne chez nous ».',
    'Le stagiaire vous envoie… ceci. Bon courage.',
    'Réinstallez Windows. Ah, et voilà une carte.',
    'Quarante minutes de Vivaldi, et c’était le mauvais service.',
  ],
};

/** Carte que le support enverrait : la parade exacte si elle est dans la corbeille ou la pioche, sinon un Ctrl+Z, sinon rien. */
function supportCard(state, p) {
  const t = battleTop(p);
  const needed = t && def(t).cat === 'hazard' ? [FAMILIES[def(t).family].remedy, 'ctrlz'] : ['allow'];
  for (const type of needed) {
    for (const pile of [state.discard, state.deck]) {
      const i = pile.findIndex((c) => c.type === type);
      if (i >= 0) return { pile, i, type };
    }
  }
  return null;
}

/** Une carte de la main répare-t-elle la connexion tout de suite ? */
function holdsRepair(p) {
  const t = battleTop(p);
  const f = t && def(t).cat === 'hazard' ? FAMILIES[def(t).family] : null;
  const repairs = f ? [f.remedy, f.safety, 'ctrlz'] : ['allow', 'root'];
  return p.hand.some((c) => repairs.includes(c.type));
}

/** Peut-on appeler la hotline ? Une fois par manche, connexion coupée, et seulement si rien en main ne la répare. */
export function canCallHotline(state, pIdx) {
  const p = state.players[pIdx];
  if (!state.config.hotline || state.phase !== 'play' || state.current !== pIdx || state.mustDraw) return false;
  if (p.called || isUp(p) || holdsRepair(p)) return false;
  return p.hand.some((c) => def(c).cat !== 'safety');
}

function callHotline(state, pIdx) {
  if (!canCallHotline(state, pIdx)) return { ok: false, error: 'La hotline répond une fois par manche, quand votre connexion est coupée et que vous n’avez rien pour la réparer.' };
  const p = state.players[pIdx];
  const r = rng(state);
  const pickLine = (k) => HOTLINE_LINES[k][Math.floor(r() * HOTLINE_LINES[k].length)];
  // Le hasard épargne les bottes et, s'il y a autre chose à laisser, les cartes qui termineraient le transfert.
  const spare = p.hand.filter((c) => def(c).cat !== 'safety');
  const others = spare.filter((c) => !fits(state, p, c) || transferGain(state, pIdx, c) < left(state, p));
  const pool = others.length ? others : spare;
  const lost = pool[Math.floor(r() * pool.length)];
  p.hand.splice(p.hand.indexOf(lost), 1);
  const found = supportCard(state, p);
  if (found) p.hand.push(found.pile.splice(found.i, 1)[0]);
  else draw(state, p); // il n'en reste aucune : la première venue
  const outcome = found ? 'good' : 'bad';
  toDiscard(state, lost);
  p.called = true;
  const line = pickLine(outcome);
  // Le support envoie toujours la bonne carte : tout le monde sait laquelle. Une carte tirée au sort reste cachée.
  state.lastAction = { type: 'hotline', by: pIdx, card: lost, got: found?.type ?? null, outcome, line };
  log(state, { kind: 'hotline', by: pIdx, text: `${p.name} appelle la Hotline, y laisse ${def(lost).name} et reçoit ${found ? def(found.type).name : 'une carte au hasard'}. «\u00a0${line}\u00a0»` });
  endOfTurn(state, pIdx);
  return { ok: true };
}

// ---------------------------------------------------------------- hacks

function playHack(state, pIdx, card, target) {
  const p = state.players[pIdx];
  const victim = state.players[target];
  const say = (text, extra = {}) => log(state, { kind: 'hack', by: pIdx, card: card.type, text, ...extra });
  toDiscard(state, card);
  state.lastAction = { type: 'play', by: pIdx, target, card };
  if (AIMED.includes(card.type)) { // rien ne les arrête : lancée, une attaque Hack est réussie
    p.tally.attacks += 1;
    p.tally.hits += 1;
    p.career.attacks += 1;
  }
  switch (card.type) {
    case 'ctrlz': {
      const undone = def(battleTop(p) || { type: 'allow' }).cat === 'hazard' ? p.battle.pop() : p.speed.pop();
      toDiscard(state, undone);
      p.tally.fixes += 1;
      state.lastAction.undone = undone.type;
      say(`${p.name} fait Ctrl+Z : ${def(undone).name} est annulé.`);
      break;
    }
    case 'vpn':
      p.vpn = true;
      say(`${p.name} passe sous VPN : intouchable jusqu’à son prochain tour.`);
      break;
    case 'update': {
      const got = [draw(state, p), draw(state, p)].filter(Boolean).length;
      say(`${p.name} installe une mise à jour : ${plural(got, 'carte')} en plus, et rejoue.`);
      if (!p.hand.length) break; // pioche épuisée et main vide : le tour passe
      state.mustDraw = false; // on reste sur le même joueur, sans nouvelle pioche
      return { ok: true };
    }
    case 'phishing': {
      const stolen = victim.hand.splice(Math.floor(rng(state)() * victim.hand.length), 1)[0];
      p.hand.push(stolen);
      state.lastAction.stolen = stolen.type; // montré aux deux joueurs concernés seulement (voir viewFor)
      say(`${p.name} hameçonne ${victim.name} et lui vole une carte.`, { target });
      break;
    }
    case 'ddos': {
      const hits = openTargets(state, pIdx, card);
      for (const i of hits) hangUp(state, state.players[i]);
      state.lastAction.hits = hits;
      say(`${p.name} lance un DDoS : ${plural(hits.length, 'connexion')} à terre.`);
      break;
    }
    case 'captcha':
      victim.captcha = { by: pIdx };
      say(`${p.name} envoie un Captcha à ${victim.name}.`, { target });
      break;
    case 'loss': {
      const lost = victim.dist.pop();
      state.lastAction.lost = { type: faceType(lost), v: lost.v };
      toDiscard(state, lost);
      say(`${p.name} fait perdre un paquet à ${victim.name} : ${lost.v} bytes en moins.`, { target });
      break;
    }
  }
  endOfTurn(state, pIdx);
  return { ok: true };
}

function applySafety(state, p, card, coupFourre) {
  p.safeties.push({ ...card, cf: coupFourre });
  for (const fam of def(card).families) {
    const hazard = FAMILIES[fam].hazard;
    const pile = fam === 'speed' ? p.speed : p.battle;
    if (top(pile)?.type !== hazard) continue;
    toDiscard(state, pile.pop()); // l'attaque en cours est annulée ; l'ALLOW posé dessous reste
    p.tally.fixes += 1;
  }
}

/** Fin du tour de `pIdx` : contrats, compteurs, puis joueur suivant. */
function endOfTurn(state, pIdx, transferred = false) {
  const p = state.players[pIdx];
  const { tally } = p;
  if (!transferred) tally.streak = 0;
  tally.down = isUp(p) ? 0 : (tally.down || 0) + 1;
  // Le Throttle d'un avantage tombe tout seul.
  const cap = speedTop(p);
  if (cap?.turns && --cap.turns === 0) {
    toDiscard(state, p.speed.pop());
    log(state, { kind: 'payload', by: pIdx, text: `${p.name} n’est plus bridé.` });
  }
  checkContracts(state);
  state.current = (state.current + 1) % state.players.length;
  beginTurn(state);
}

// ---------------------------------------------------------------- contrats

/** Avancement d'un joueur sur un contrat : [fait, à faire, encore possible]. */
export function contractProgress(state, p, id) {
  const half = (state.config.target || TARGET) / 2;
  const count = (type) => p.dist.filter((c) => faceType(c) === type).length;
  switch (id) {
    case 'half': return [Math.min(total(p), half), half, true];
    case 'zen': return [Math.min(total(p), half), half, p.tally.attacks === 0];
    case 'powers': return [BONDABLE.filter(count).length, BONDABLE.length, true];
    case 'dialup': return [Math.min(count('d16'), 3), 3, true];
    case 'fiber': return [Math.min(count256(p), 1), 1, true];
    case 'bond': return [Math.min(p.tally.bonds, 2), 2, true];
    case 'fixes': return [Math.min(p.tally.fixes, 2), 2, true];
    case 'exact': return [p.tally.exact ? 1 : 0, 1, true];
    case 'belts': return [Math.min(p.safeties.length, 2), 2, true];
    case 'flow': return [Math.min(p.tally.streak, 3), 3, true];
    case 'chaos': return [Math.min(p.tally.hits, 3), 3, true];
  }
  return [0, 1, false];
}

function checkContracts(state) {
  const n = state.players.length;
  for (const c of state.contracts) {
    if (c.by != null) continue;
    for (let k = 0; k < n; k++) {
      const i = (state.current + k) % n;
      const [done, need, possible] = contractProgress(state, state.players[i], c.id);
      if (!possible || done < need) continue;
      c.by = i;
      c.until = state.turnCount + n;
      state.filled.push({ id: c.id, by: i });
      state.players[i].career.contracts += 1;
      log(state, { kind: 'contract', by: i, contract: c.id, text: `${state.players[i].name} remplit le contrat « ${CONTRACTS[c.id].name} » (+${CONTRACTS[c.id].pts} pts).` });
      break;
    }
  }
}

/** Un contrat rempli reste affiché un tour de table, puis un autre le remplace. Celui que plus personne ne peut remplir part aussitôt. */
function renewContracts(state) {
  const progress = (id) => state.players.map((p) => contractProgress(state, p, id));
  const hopeful = (all) => all.some(([, , possible]) => possible);
  const open = (id) => { const all = progress(id); return hopeful(all) && all.every(([done, need, possible]) => !possible || done < need); };
  state.contracts.forEach((c, k) => {
    if (c.by == null ? hopeful(progress(c.id)) : state.turnCount < c.until) return;
    const [id] = pickContracts(1, state.config, rng(state), { taken: [...state.filled, ...state.contracts].map((o) => o.id), open });
    if (!id) return;
    state.contracts[k] = { id, by: null };
    if (c.by == null) log(state, { kind: 'contract', text: `Plus personne ne peut remplir le contrat « ${CONTRACTS[c.id].name} » : un autre le remplace.` });
    log(state, { kind: 'contract', contract: id, text: `Nouveau contrat : « ${CONTRACTS[id].name} » (+${CONTRACTS[id].pts} pts). ${CONTRACTS[id].desc}` });
  });
}

// ---------------------------------------------------------------- fin de manche

/** Lignes de points du joueur `i` si la manche s'arrêtait là, avec ou sans victoire. */
function scoreLines(state, i, won) {
  const p = state.players[i];
  const lines = [];
  const add = (key, label, pts) => lines.push({ key, label, pts });
  const dist = total(p);
  if (dist) add('dist', 'Bytes transférés', dist);
  const ns = p.safeties.length;
  if (ns) add('safety', ns > 1 ? `Bottes posées (${ns})` : 'Botte posée', ns * SCORING.safety);
  if (ns === 4) add('all', 'Les quatre bottes', SCORING.allSafeties);
  const ncf = p.safeties.filter((s) => s.cf).length;
  if (ncf) add('hotfix', ncf > 1 ? `Hotfix (${ncf})` : 'Hotfix', ncf * SCORING.coupFourre);
  for (const c of state.filled) if (c.by === i) add(`contract:${c.id}`, `Contrat : ${CONTRACTS[c.id].name}`, CONTRACTS[c.id].pts);
  if (won) {
    add('trip', 'Transfert terminé', SCORING.tripCompleted);
    if (state.deckExhausted) add('delayed', 'Action retardée (pioche épuisée)', SCORING.delayedAction);
    if (count256(p) === 0) add('nofiber', 'Sans fibre', SCORING.safeTrip);
    if (state.players.every((o, j) => j === i || total(o) === 0)) add('shutout', 'Capot (adversaires à 0)', SCORING.shutout);
    if (state.extended) add('extension', 'Overclocking réussi', SCORING.extension);
  }
  return lines;
}
const sumOf = (lines) => lines.reduce((a, l) => a + l.pts, 0);

/** Ce que rapporte la manche au joueur qui choisit : encaisser, relancer et finir, relancer et ne pas finir le premier. */
function extensionStakes(state) {
  const i = state.current;
  const stop = sumOf(scoreLines(state, i, true));
  return { stop, win: stop + (TARGET - goal(state)) + SCORING.extension, lose: sumOf(scoreLines(state, i, false)) };
}

function endRound(state, winnerIdx) {
  if (state.phase !== 'play') return;
  const rows = state.players.map((p, i) => {
    const lines = scoreLines(state, i, i === winnerIdx);
    const sum = sumOf(lines);
    return { id: p.id, name: p.name, lines, sum, before: p.score, after: p.score + sum, dist: total(p) };
  });
  rows.forEach((r, i) => { state.players[i].score = r.after; });
  state.mustDraw = false;
  let payload = null;
  if (winnerIdx != null && state.config.payloads && state.players[winnerIdx].file) {
    const w = state.players[winnerIdx];
    payload = { by: winnerIdx, file: w.file, perk: FILES[w.file].perk };
    state.pendingPerks = { [winnerIdx]: payload.perk };
    w.lastFile = w.file;
  }
  const best = Math.max(...state.players.map((p) => p.score));
  const matchOver = state.config.targetScore <= 0 || best >= state.config.targetScore;
  state.roundResult = { round: state.round, winner: winnerIdx, rows, matchOver, payload };
  state.history.push({ round: state.round, winner: winnerIdx, sums: rows.map((r) => r.sum) });
  state.phase = matchOver ? 'matchOver' : 'roundOver';
  if (matchOver) {
    state.roundResult.champions = state.players.map((p, i) => i).filter((i) => state.players[i].score === best);
    state.roundResult.career = state.players.map((p) => p.career);
  }
  log(state, {
    kind: 'system',
    text: winnerIdx != null
      ? `${state.players[winnerIdx].name} a terminé son transfert : ${goal(state)} bytes envoyés.`
      : 'Plus personne ne peut avancer : la manche s’arrête là.',
  });
}

/** Réponse du joueur courant à la proposition d'Overclocking. */
export function decideExtension(state, pIdx, extend) {
  if (state.phase !== 'extension' || pIdx !== state.current) return { ok: false, error: 'Aucun Overclocking en attente.' };
  const p = state.players[pIdx];
  state.phase = 'play';
  if (!extend) {
    endRound(state, pIdx);
    return { ok: true };
  }
  state.extended = true;
  state.extendedBy = pIdx;
  state.lastAction = { type: 'extension', by: pIdx, n: state.actionCount = (state.actionCount || 0) + 1 };
  log(state, { kind: 'extension', by: pIdx, text: `OVERCLOCKING ! ${p.name} relance : objectif ${TARGET} bytes pour tout le monde.` });
  endOfTurn(state, pIdx, true);
  return { ok: true };
}

export function nextRound(state) {
  if (state.phase !== 'roundOver') return { ok: false, error: 'Pas de manche à relancer.' };
  startRound(state);
  return { ok: true };
}

// ---------------------------------------------------------------- vues

export function publicPlayer(state, p, i) {
  const seesHands = state.activeEvent?.id === 'leak' && (state.phase === 'play' || state.phase === 'captcha');
  return {
    id: p.id,
    index: i,
    name: p.name,
    isBot: p.isBot,
    difficulty: p.difficulty,
    avatar: p.avatar,
    connected: p.connected !== false,
    score: p.score,
    handCount: p.hand.length,
    ...(seesHands ? { openHand: p.hand.map((c) => c.type) } : {}),
    battleTop: battleTop(p)?.type ?? null,
    speedTop: speedTop(p)?.type ?? null,
    dist: p.dist.map((c) => ({ id: c.id, t: faceType(c), v: c.v, ...(c.as ? { fork: true } : {}) })),
    total: total(p),
    n256: count256(p),
    safeties: p.safeties.map((s) => ({ type: s.type, cf: s.cf })),
    file: p.file,
    vpn: !!p.vpn,
    captcha: !!p.captcha,
    up: isUp(p),
    limited: isLimited(p),
    limitedFor: isLimited(p) ? speedTop(p).turns ?? null : null, // tours restants d'un Throttle qui tombe seul
    status: statusOf(p),
  };
}

/** Le nom de la carte volée par Phishing ne se montre qu'au voleur et à sa victime. */
function seenAction(la, pIdx) {
  if (!la?.stolen || la.by === pIdx || la.target === pIdx) return la;
  return { ...la, stolen: true };
}

/** Cartes qui visent les adversaires. */
const AIMED = Object.keys(CARD_TYPES).filter((t) => CARD_TYPES[t].cat === 'hazard' || ['phishing', 'captcha', 'loss', 'ddos'].includes(t));
/** Adversaires à l'abri d'une carte : { siège: raison }. */
const misses = (state, pIdx, card) => Object.fromEntries(opponentsOf(state, pIdx).map((i) => [i, missReason(state.players[i], card)]).filter(([, why]) => why));

/** Vue d'un joueur : tout ce qui est public + sa main (avec les coups possibles). */
export function viewFor(state, pIdx) {
  const me = state.players[pIdx];
  const myTurn = state.phase === 'play' && state.current === pIdx && !state.mustDraw;
  const cap = state.captcha;
  return {
    you: pIdx,
    phase: state.phase,
    round: state.round,
    current: state.current,
    seq: state.seq,
    config: state.config,
    goal: goal(state),
    extended: !!state.extended,
    deckCount: state.deck.length,
    reshuffles: state.reshuffles || 0,
    maxReshuffles: MAX_RESHUFFLES,
    mustDraw: state.phase === 'play' && state.mustDraw,
    canPass: canPass(state, pIdx),
    canHotline: canCallHotline(state, pIdx),
    supportCard: canCallHotline(state, pIdx) ? supportCard(state, me)?.type ?? null : null,
    captcha: cap ? { seat: cap.seat, by: cap.by, kind: cap.kind, ...(cap.seat === pIdx ? { tiles: cap.tiles } : {}) } : null,
    stakes: state.phase === 'extension' ? extensionStakes(state) : null,
    perks: state.perks || [],
    filled: state.filled || [],
    deckExhausted: !!state.deckExhausted,
    contracts: state.contracts.map((c) => ({ ...c, progress: state.players.map((p) => contractProgress(state, p, c.id)) })),
    activeEvent: state.activeEvent && { ...state.activeEvent, left: state.activeEvent.until - state.turnCount },
    lastEvent: state.lastEvent && { id: state.lastEvent.id, seq: state.lastEvent.seq, ...state.lastEvent.hands?.[pIdx] },
    lastTransfer: state.lastTransfer,
    discardTop: top(state.discard)?.type ?? null,
    discardCount: state.discard.length,
    players: state.players.map((p, i) => publicPlayer(state, p, i)),
    hand: me
      ? me.hand.map((c) => {
          const o = playOptions(state, pIdx, c);
          const gain = transferGain(state, pIdx, c);
          const pair = myTurn && o.targets.length ? bondPartner(state, pIdx, c) : null;
          return {
            id: c.id,
            type: c.type,
            targets: myTurn ? o.targets : [],
            reason: o.targets.length ? null : o.reason,
            ...(uselessReason(state, pIdx, c) ? { useless: true } : {}),
            ...(myTurn && AIMED.includes(c.type) ? { misses: misses(state, pIdx, c) } : {}),
            ...(myTurn && c.type === 'ddos' ? { hits: openTargets(state, pIdx, c) } : {}),
            ...(gain ? { gain } : {}),
            ...(pair ? { pair: pair.id, pairGain: transferGain(state, pIdx, c, 2) } : {}),
          };
        })
      : [],
    log: state.log.slice(-40),
    lastAction: seenAction(state.lastAction, pIdx),
    roundResult: state.roundResult,
    history: state.history,
  };
}
