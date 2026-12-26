// Moteur de règles de 1024 Bytes. Pur, sans DOM : tourne dans le navigateur (solo)
// et sur le serveur (parties en ligne). L'état est un objet JSON sérialisable.

import {
  TARGET, MAX_256, THROTTLE_MAX, FAMILIES, CARD_TYPES, BONDABLE, buildDeck, def, faceType,
} from './cards.js';
import { FILES, PERKS, pickFiles } from './files.js';
import { EVENTS } from './events.js';
import { CONTRACTS, pickContracts } from './contracts.js';

export const HAND_SIZE = 6;
/** Nombre de fois où la corbeille peut être remélangée en pioche au cours d'une manche. */
export const MAX_RESHUFFLES = 3;
const CONTRACTS_PER_ROUND = 2;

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

const eventBonus = (state) => (state.activeEvent?.id === 'happyhour' ? 16 : 0);
/** Type de carte Transfert réellement joué (un Fork copie la dernière posée), ou null. */
export const playedType = (state, card) => (card.type === 'fork' ? state.lastTransfer : def(card).cat === 'distance' ? card.type : null);
/** Bytes rapportés par une carte Transfert (bonus des Heures creuses compris). */
export function transferValue(state, card) {
  const type = playedType(state, card);
  return type ? CARD_TYPES[type].value + eventBonus(state) : 0;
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

const freshTally = () => ({ attacks: 0, hits: 0, bonds: 0, streak: 0, quick: false, hit: false });
const freshCareer = () => ({ bytes: 0, attacks: 0, hotfix: 0, calls: 0, bonds: 0, contracts: 0 });

/**
 * @param {object} o
 * @param {{id:string,name:string,isBot?:boolean,difficulty?:string,avatar?:string}[]} o.players
 * @param {number} [o.targetScore] score à atteindre (0 = une seule manche)
 * @param {boolean} [o.bonding] agrégation : deux cartes Transfert identiques dans le même tour
 * @param {boolean} [o.contracts] deux contrats publics par manche
 */
export function createMatch({
  players, targetScore = 5000, target, seed,
  payloads = true, events = true, hacker = false, hotline = true, bonding = true, contracts = true,
} = {}) {
  const state = {
    config: { targetScore, target: target || defaultTarget(players.length), payloads, events, hacker, hotline, bonding, contracts },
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
    mustDraw: false,
    drew: false,
    captcha: null,
    rngState: seed ?? Math.floor(Math.random() * 2 ** 31),
  };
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
  for (const p of state.players) {
    p.hand = []; p.battle = []; p.speed = []; p.dist = []; p.safeties = [];
    p.vpn = false; p.captcha = null; p.lastAttackedBy = null; p.file = null;
    p.tally = freshTally();
  }
  for (let i = 0; i < HAND_SIZE; i++) {
    for (const p of state.players) p.hand.push(state.deck.pop());
  }
  // Payloads : un fichier par joueur pour cette manche
  if (state.config.payloads) pickFiles(n, rand).forEach((f, i) => { state.players[i].file = f; });
  state.contracts = state.config.contracts
    ? pickContracts(CONTRACTS_PER_ROUND, state.config, rand).map((id) => ({ id, by: null }))
    : [];
  state.dealer = (state.dealer + 1) % n;
  state.current = (state.dealer + 1) % n;
  state.phase = 'play';
  log(state, { kind: 'system', text: `Manche ${state.round} : objectif ${goal(state)} bytes.` });
  if (state.config.payloads) applyPerks(state);
  else state.pendingPerks = {};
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

/** Effets des fichiers envoyés à la manche précédente. */
function applyPerks(state) {
  for (const [idx, perk] of Object.entries(state.pendingPerks || {})) {
    const i = Number(idx);
    const p = state.players[i];
    if (!p) continue;
    let ok = false;
    if (perk === 'extra' && state.deck.length) { p.hand.push(state.deck.pop()); ok = true; }
    if (perk === 'allow') { const c = takeCard(state, 'allow'); if (c) { p.battle.push(c); ok = true; } }
    if (perk === 'bytes32') { const c = takeCard(state, 'd32'); if (c) { p.dist.push({ ...c, v: 32 }); ok = true; } }
    if (perk === 'throttle') {
      state.players.forEach((o, j) => {
        if (j === i) return;
        const c = takeCard(state, 'throttle');
        if (c) { o.speed.push(c); ok = true; }
      });
    }
    if (ok) log(state, { kind: 'payload', by: i, text: `Effet de ${FILES[p.lastFile]?.name || 'fichier'} pour ${p.name} : ${PERKS[perk].short}.` });
  }
  state.pendingPerks = {};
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
  tickEvents(state);
  // Saute les joueurs qui n'ont plus rien à jouer (pioche et main vides).
  const n = state.players.length;
  for (let k = 0; k < n; k++) {
    const p = state.players[state.current];
    if (p.hand.length || state.deck.length) {
      p.vpn = false; // le VPN protège jusqu'au début de son propre tour
      state.turnCount += 1;
      openTurn(state, p);
      state.turnStartedAt = Date.now();
      if (p.captcha) startCaptcha(state, p);
      return;
    }
    state.current = (state.current + 1) % n;
  }
  endRound(state, null);
}

/** Le joueur pioche lui-même, sauf s'il a déjà 7 cartes ou plus (main trop pleine). */
function openTurn(state, p) {
  state.mustDraw = state.deck.length > 0 && p.hand.length <= HAND_SIZE;
  state.drew = false;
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
  p.captcha = null;
  state.phase = 'captcha';
  state.captcha = { seat: state.players.indexOf(p), kind, tiles };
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
  const ids = Object.keys(EVENTS);
  const id = ids[Math.floor(rand() * ids.length)];
  state.nextEventAt = state.turnCount + n * (5 + Math.floor(rand() * 4)); // puis tous les 5 à 8 tours de table
  triggerEvent(state, id);
}

export function triggerEvent(state, id) {
  const ev = EVENTS[id];
  const n = state.players.length;
  state.lastEvent = { id, seq: state.seq + 1 };
  log(state, { kind: 'event', event: id, text: `${ev.name} : ${ev.desc}` });
  if (ev.duration) state.activeEvent = { id, until: state.turnCount + n * ev.duration };
  const rand = rng(state);
  switch (id) {
    case 'dns':
      for (const p of state.players) {
        if (!hasSafety(p, 'root') && battleTop(p)?.type === 'allow') toDiscard(state, p.battle.pop());
      }
      break;
    case 'migration': {
      const hands = state.players.map((p) => p.hand);
      state.players.forEach((p, i) => { p.hand = hands[(i - 1 + n) % n]; });
      break;
    }
    case 'intern':
      for (const p of state.players) {
        if (!p.hand.length) continue;
        toDiscard(state, p.hand.splice(Math.floor(rand() * p.hand.length), 1)[0]);
        draw(state, p);
      }
      break;
    case 'delivery':
      for (const p of state.players) draw(state, p);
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
  const left = goal(state) - total(p);
  if ((value + eventBonus(state)) * n > left) return `Trop gros : il ne reste que ${left} bytes à transférer.`;
  if (type === 'd256' && count256(p) + n > MAX_256) return `Déjà ${MAX_256} cartes Fibre posées dans cette manche.`;
  return null;
}

/** Autre carte identique de la main, si les deux peuvent partir ensemble (agrégation). */
export function bondPartner(state, pIdx, card) {
  if (!state.config.bonding || !BONDABLE.includes(card.type)) return null;
  const p = state.players[pIdx];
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

  switch (d.cat) {
    case 'distance': {
      const why = transferBlock(state, p, card.type);
      return why ? no(why) : { targets: [pIdx] };
    }
    case 'remedy': {
      if (card.type === 'allow') {
        if (hasSafety(p, 'root')) return no('Accès root : vous n’avez plus besoin d’ALLOW.');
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
      const targets = opponentsOf(state, pIdx).filter((i) => canBeHitBy(state.players[i], card));
      if (targets.length) return { targets };
      return no(card.type === 'throttle' ? 'Aucun adversaire à ralentir.' : 'Aucun adversaire connecté à attaquer.');
    }
    case 'safety':
      return { targets: [pIdx] };
    case 'hack':
      return hackOptions(state, pIdx, card, no);
  }
  return no('Carte inconnue.');
}

const opponentsOf = (state, pIdx) => state.players.map((_, i) => i).filter((i) => i !== pIdx);

function hackOptions(state, pIdx, card, no) {
  const p = state.players[pIdx];
  const opponents = opponentsOf(state, pIdx);
  const pickable = (test) => opponents.filter((i) => !state.players[i].vpn && test(state.players[i]));
  switch (card.type) {
    case 'ctrlz':
      return def(battleTop(p) || { type: 'allow' }).cat === 'hazard' || isLimited(p) ? { targets: [pIdx] } : no('Aucune attaque à annuler.');
    case 'proxy':
      return no('Il part tout seul quand on vous attaque.');
    case 'vpn':
      return p.vpn ? no('VPN déjà actif.') : { targets: [pIdx] };
    case 'update':
      return { targets: [pIdx] };
    case 'phishing': {
      const t = pickable((o) => o.hand.length);
      return t.length ? { targets: t } : no('Personne à hameçonner.');
    }
    case 'ddos':
      return opponents.some((i) => ddosVulnerable(state.players[i])) ? { targets: [pIdx] } : no('Aucun adversaire connecté à saturer.');
    case 'captcha': {
      const t = pickable((o) => !o.captcha);
      return t.length ? { targets: t } : no('Personne à qui envoyer un Captcha.');
    }
    case 'loss': {
      const t = pickable((o) => o.dist.length && faceType(top(o.dist)) !== 'd256');
      return t.length ? { targets: t } : no('Aucun adversaire n’a de paquet à perdre.');
    }
    case 'fork': {
      if (!state.lastTransfer) return no('Aucune carte Transfert à copier pour l’instant.');
      const why = transferBlock(state, p, state.lastTransfer);
      return why ? no(why) : { targets: [pIdx] };
    }
  }
  return no('Carte inconnue.');
}

const ddosVulnerable = (o) => !o.vpn && !hasSafety(o, 'root') && battleTop(o)?.type === 'allow';

/** L'attaque `card` peut-elle toucher `o` ? */
function canBeHitBy(o, card) {
  if (o.vpn || hasSafety(o, FAMILIES[def(card).family].safety)) return false;
  return card.type === 'throttle' ? !isLimited(o) : isUp(o);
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
      if (p.tally.hit && def(top(pile) || { type: 'allow' }).cat === 'hazard') p.tally.quick = true;
      pile.push(card);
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
  const gain = transferValue(state, card);
  const cards = pair ? [card, pair] : [card];
  for (const c of cards) p.dist.push({ id: c.id, type: c.type, v: gain, ...(c.type === 'fork' ? { as: type } : {}) });
  const sum = gain * cards.length;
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

  // Proxy : retour à l'envoyeur.
  const proxy = victim.hand.find((c) => c.type === 'proxy');
  if (proxy && canBeHitBy(p, card)) {
    victim.hand.splice(victim.hand.indexOf(proxy), 1);
    toDiscard(state, proxy);
    hit(p, card, target);
    state.lastAction = { type: 'play', by: pIdx, target, card, proxied: true };
    log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name}…` });
    log(state, { kind: 'coupfourre', by: target, card: 'proxy', text: `PROXY ! ${victim.name} renvoie ${d.name} à l’expéditeur : ${p.name} est touché.` });
    draw(state, victim);
    endOfTurn(state, pIdx);
    p.tally.hit = true; // l'attaque renvoyée compte pour son prochain tour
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
  victim.tally.hit = true;
}

// ---------------------------------------------------------------- hotline

/** Réglages de la Hotline (probabilités). */
export const HOTLINE = {
  answer: 0.4,     // quelqu'un décroche
  competent: 0.6,  // …et donne la bonne carte (corbeille d'abord, sinon en stock)
  stock: true,     // le support compétent peut aller chercher la carte dans la pioche
};

export const HOTLINE_LINES = {
  none: [
    'Tous nos conseillers sont actuellement occupés. Votre appel est important pour nous.',
    'Musique d’attente : les Quatre Saisons de Vivaldi, en boucle, depuis 1998.',
    'Le support est fermé : il est 12 h 02.',
    'Tapez 1 pour… bip. Tuuut. Tuuut.',
    'Votre temps d’attente est estimé à : oui.',
  ],
  good: [
    'Ticket résolu ! Voici exactement ce qu’il vous faut.',
    'Un technicien compétent ! Espèce rare, observée en direct.',
    'Le niveau 3 a répondu en personne. Respect.',
  ],
  bad: [
    'Avez-vous essayé de redémarrer ? Tenez, prenez ça.',
    'Ticket fermé : « fonctionne chez nous ».',
    'Le stagiaire vous envoie… ceci. Bon courage.',
    'Réinstallez Windows. Ah, et voilà une carte.',
  ],
};

/** Carte qui débloquerait le joueur (dans l'ordre de préférence). */
function neededTypes(p) {
  const t = battleTop(p);
  if (t && def(t).cat === 'hazard') return [FAMILIES[def(t).family].remedy, 'ctrlz'];
  if (!isUp(p)) return ['allow'];
  if (isLimited(p)) return ['upgrade', 'ctrlz'];
  return [];
}

/** Peut-on appeler la hotline ? (seulement quand on ne peut pas transférer) */
export function canCallHotline(state, pIdx) {
  const p = state.players[pIdx];
  if (!state.config.hotline || state.phase !== 'play' || state.current !== pIdx || state.mustDraw) return false;
  if (isUp(p)) return false;
  return p.hand.some((c) => def(c).cat !== 'safety');
}

function callHotline(state, pIdx) {
  if (!canCallHotline(state, pIdx)) return { ok: false, error: 'La Hotline ne sert que lorsque votre connexion est coupée.' };
  const p = state.players[pIdx];
  const r = rng(state);
  const pickLine = (k) => HOTLINE_LINES[k][Math.floor(r() * HOTLINE_LINES[k].length)];
  const candidates = p.hand.map((c, i) => i).filter((i) => def(p.hand[i]).cat !== 'safety');
  const lost = p.hand.splice(candidates[Math.floor(r() * candidates.length)], 1)[0];
  let outcome = 'none';
  let got = null;
  if (r() < HOTLINE.answer && (state.discard.length || state.deck.length)) {
    const needed = neededTypes(p);
    const competent = r() < HOTLINE.competent;
    // Support compétent : il cherche d'abord dans la corbeille, puis « en stock » (la pioche).
    let gi = competent ? state.discard.findIndex((c) => needed.includes(c.type)) : -1;
    if (gi >= 0) got = state.discard.splice(gi, 1)[0];
    else if (competent && HOTLINE.stock && (gi = state.deck.findIndex((c) => needed.includes(c.type))) >= 0) got = state.deck.splice(gi, 1)[0];
    else if (state.discard.length) got = state.discard.splice(Math.floor(r() * state.discard.length), 1)[0];
    else got = state.deck.pop();
    p.hand.push(got);
    outcome = needed.includes(got.type) ? 'good' : 'bad';
  }
  toDiscard(state, lost);
  p.career.calls += 1;
  const line = pickLine(outcome);
  state.lastAction = { type: 'hotline', by: pIdx, card: lost, outcome, line };
  log(state, { kind: 'hotline', by: pIdx, text: `${p.name} appelle la Hotline et y laisse ${def(lost).name}. « ${line} »` });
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
  switch (card.type) {
    case 'ctrlz': {
      const undone = def(battleTop(p) || { type: 'allow' }).cat === 'hazard' ? p.battle.pop() : p.speed.pop();
      toDiscard(state, undone);
      if (p.tally.hit) p.tally.quick = true;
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
      state.lastAction.stolen = true;
      say(`${p.name} hameçonne ${victim.name} et lui vole une carte.`, { target });
      break;
    }
    case 'ddos': {
      let n = 0;
      state.players.forEach((o, i) => {
        if (i !== pIdx && ddosVulnerable(o)) { toDiscard(state, o.battle.pop()); n += 1; }
      });
      say(`${p.name} lance un DDoS : ${plural(n, 'connexion')} à terre.`);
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
    if (fam === 'speed') {
      if (speedTop(p)?.type === 'throttle') toDiscard(state, p.speed.pop());
    } else if (battleTop(p)?.type === hazard) {
      // Le danger est neutralisé : la pile de bataille est vidée.
      // Sans Accès root, il faudra de nouveau un ALLOW.
      toDiscard(state, ...p.battle.splice(0));
    }
  }
}

/** Fin du tour de `pIdx` : contrats, compteurs, puis joueur suivant. */
function endOfTurn(state, pIdx, transferred = false) {
  const { tally } = state.players[pIdx];
  if (!transferred) tally.streak = 0;
  checkContracts(state);
  tally.hit = false;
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
    case 'quickfix': return [p.tally.quick ? 1 : 0, 1, true];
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
      state.players[i].career.contracts += 1;
      log(state, { kind: 'contract', by: i, contract: c.id, text: `${state.players[i].name} remplit le contrat « ${CONTRACTS[c.id].name} » (+${CONTRACTS[c.id].pts} pts).` });
      break;
    }
  }
}

// ---------------------------------------------------------------- fin de manche

function endRound(state, winnerIdx) {
  if (state.phase !== 'play') return;
  const rows = state.players.map((p, i) => {
    const lines = [];
    const add = (key, label, pts) => lines.push({ key, label, pts });
    const dist = total(p);
    if (dist) add('dist', 'Bytes transférés', dist);
    const ns = p.safeties.length;
    if (ns) add('safety', ns > 1 ? `Bottes posées (${ns})` : 'Botte posée', ns * SCORING.safety);
    if (ns === 4) add('all', 'Les quatre bottes', SCORING.allSafeties);
    const ncf = p.safeties.filter((s) => s.cf).length;
    if (ncf) add('hotfix', ncf > 1 ? `Hotfix (${ncf})` : 'Hotfix', ncf * SCORING.coupFourre);
    for (const c of state.contracts) if (c.by === i) add(`contract:${c.id}`, `Contrat : ${CONTRACTS[c.id].name}`, CONTRACTS[c.id].pts);
    if (i === winnerIdx) {
      add('trip', 'Transfert terminé', SCORING.tripCompleted);
      if (state.deckExhausted) add('delayed', 'Action retardée (pioche épuisée)', SCORING.delayedAction);
      if (count256(p) === 0) add('nofiber', 'Sans fibre', SCORING.safeTrip);
      if (state.players.every((o, j) => j === i || total(o) === 0)) add('shutout', 'Capot (adversaires à 0)', SCORING.shutout);
      if (state.extended) add('extension', 'Overclocking réussi', SCORING.extension);
    }
    const sum = lines.reduce((s, l) => s + l.pts, 0);
    return { id: p.id, name: p.name, lines, sum, before: p.score, after: p.score + sum, dist };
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
      : 'Plus aucune carte à jouer : la manche s’arrête là.',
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
    status: statusOf(p),
  };
}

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
    captcha: cap ? { seat: cap.seat, kind: cap.kind, ...(cap.seat === pIdx ? { tiles: cap.tiles } : {}) } : null,
    contracts: state.contracts.map((c) => ({ ...c, progress: state.players.map((p) => contractProgress(state, p, c.id)) })),
    activeEvent: state.activeEvent && { ...state.activeEvent, left: state.activeEvent.until - state.turnCount },
    lastEvent: state.lastEvent,
    lastTransfer: state.lastTransfer,
    discardTop: top(state.discard)?.type ?? null,
    discardCount: state.discard.length,
    players: state.players.map((p, i) => publicPlayer(state, p, i)),
    hand: me
      ? me.hand.map((c) => {
          const o = playOptions(state, pIdx, c);
          const gain = transferValue(state, c);
          return {
            id: c.id,
            type: c.type,
            targets: myTurn ? o.targets : [],
            reason: o.targets.length ? null : o.reason,
            ...(gain ? { gain } : {}),
            ...(myTurn && o.targets.length ? { pair: bondPartner(state, pIdx, c)?.id ?? null } : {}),
          };
        })
      : [],
    log: state.log.slice(-40),
    lastAction: state.lastAction,
    roundResult: state.roundResult,
    history: state.history,
  };
}
