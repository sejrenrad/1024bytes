// Moteur de règles de 1024 Bytes. Pur, sans DOM : tourne dans le navigateur (solo)
// et sur le serveur (parties en ligne). L'état est un objet JSON sérialisable.

import {
  TARGET, MAX_256, THROTTLE_MAX, FAMILIES, CARD_TYPES, buildDeck, def,
} from './cards.js';
import { FILES, PERKS, pickFiles } from './files.js';
import { EVENTS } from './events.js';

export const HAND_SIZE = 6;
/** Nombre de fois où la corbeille peut être remélangée en pioche au cours d'une manche. */
export const MAX_RESHUFFLES = 3;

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

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const top = (pile) => (pile.length ? pile[pile.length - 1] : null);

/** Objectif de transfert selon le nombre de joueurs (à 4 en chacun pour soi, 768 + Allonge possible). */
export function defaultTarget(nPlayers) {
  return nPlayers <= 3 ? TARGET : 768;
}

export const goal = (state) => (state.extended ? TARGET : state.config.target || TARGET);

export const battleTop = (p) => top(p.battle);
export const speedTop = (p) => top(p.speed);
export const hasSafety = (p, type) => p.safeties.some((s) => s.type === type);
export const total = (p) => p.dist.reduce((s, c) => s + def(c).value, 0) + (p.bonus || 0);
/** Bytes rapportés par une carte Transfert (bonus des Heures creuses compris). */
export const transferValue = (state, card) => def(card).value + (state.activeEvent?.id === 'happyhour' ? 16 : 0);
export const count256 = (p) => p.dist.filter((c) => c.type === 'd256').length;

export function isRolling(p) {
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
  if (isRolling(p)) return { code: 'rolling' };
  return { code: 'waiting' }; // attend un ALLOW
}

// ---------------------------------------------------------------- création

/**
 * @param {object} o
 * @param {{id:string,name:string,isBot?:boolean,difficulty?:string,avatar?:string}[]} o.players
 * @param {number} [o.targetScore] score à atteindre (0 = une seule manche)
 */
export function createMatch({ players, targetScore = 5000, target, seed, payloads = true, events = true, hacker = false, hotline = true } = {}) {
  const state = {
    config: { targetScore, target: target || defaultTarget(players.length), payloads, events, hacker, hotline },
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: !!p.isBot,
      difficulty: p.difficulty || 'normal',
      avatar: p.avatar || null,
      score: 0,
      hand: [], battle: [], speed: [], dist: [], safeties: [],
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
    mustDraw: false,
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
  state.round += 1;
  state.deck = shuffle(buildDeck({ hacker: state.config.hacker }), rng(state));
  state.turnCount = 0;
  state.activeEvent = null;
  state.lastEvent = null;
  const n = state.players.length;
  state.nextEventAt = n * (3 + Math.floor(rng(state)() * 2)); // premier événement après 3-4 tours de table
  state.discard = [];
  state.deckExhausted = false;
  state.reshuffles = 0;
  state.extended = false;
  state.extendedBy = null;
  state.roundResult = null;
  state.lastAction = null;
  for (const p of state.players) {
    p.hand = []; p.battle = []; p.speed = []; p.dist = []; p.safeties = [];
    p.bonus = 0; p.vpn = false; p.lastAttackedBy = null; p.file = null;
  }
  for (let i = 0; i < HAND_SIZE; i++) {
    for (const p of state.players) p.hand.push(state.deck.pop());
  }
  // Payloads : un fichier par joueur pour cette manche
  if (state.config.payloads) pickFiles(state.players.length, rng(state)).forEach((f, i) => { state.players[i].file = f; });
  state.dealer = (state.dealer + 1) % state.players.length;
  state.current = (state.dealer + 1) % state.players.length;
  state.phase = 'play';
  log(state, { kind: 'system', text: `Manche ${state.round} — initialisation de la connexion…` });
  if (state.config.payloads) applyPerks(state);
  else state.pendingPerks = {};
  beginTurn(state);
}

/** Retire du paquet une carte du type donné (null si épuisé). */
function takeFromDeck(state, type) {
  const i = state.deck.findIndex((c) => c.type === type);
  return i < 0 ? null : state.deck.splice(i, 1)[0];
}

/** Effets des fichiers exécutés à la manche précédente. */
function applyPerks(state) {
  for (const [idx, perk] of Object.entries(state.pendingPerks || {})) {
    const i = Number(idx);
    const p = state.players[i];
    if (!p) continue;
    let ok = false;
    if (perk === 'extra') { if (state.deck.length) { p.hand.push(state.deck.pop()); ok = true; } }
    if (perk === 'allow') { const c = takeFromDeck(state, 'allow'); if (c) { p.battle.push(c); ok = true; } }
    if (perk === 'bytes32') { const c = takeFromDeck(state, 'd32'); if (c) { p.dist.push(c); ok = true; } }
    if (perk === 'throttle') {
      state.players.forEach((o, j) => {
        if (j === i) return;
        const c = takeFromDeck(state, 'throttle');
        if (c) { o.speed.push(c); ok = true; }
      });
    }
    if (ok) log(state, { kind: 'payload', by: i, text: `📂 Effet de ${FILES[p.lastFile]?.name || 'fichier'} pour ${p.name} : ${PERKS[perk].short}.` });
  }
  state.pendingPerks = {};
}

function log(state, entry) {
  state.seq += 1;
  state.log.push({ seq: state.seq, ...entry });
  if (state.log.length > 80) state.log.splice(0, state.log.length - 80);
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
    log(state, { kind: 'reshuffle', text: `♻ Corbeille recyclée : ${state.deck.length} cartes remélangées dans la pioche (${state.reshuffles}/${MAX_RESHUFFLES}).` });
    return;
  }
  state.deckExhausted = true;
  log(state, { kind: 'system', text: 'Pioche épuisée : plus de paquets en file d’attente.' });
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
      // Le joueur pioche lui-même, sauf s'il a déjà 7 cartes ou plus (main trop pleine).
      state.mustDraw = state.deck.length > 0 && p.hand.length <= HAND_SIZE;
      state.turnStartedAt = Date.now();
      return;
    }
    state.current = (state.current + 1) % n;
  }
  endRound(state, null);
}

// ---------------------------------------------------------------- événements réseau

function tickEvents(state) {
  const n = state.players.length;
  if (state.activeEvent && state.turnCount >= state.activeEvent.until) {
    log(state, { kind: 'event', text: `${EVENTS[state.activeEvent.id].icon} Fin de l’événement : ${EVENTS[state.activeEvent.id].name}.` });
    state.activeEvent = null;
  }
  if (!state.config.events || state.turnCount < state.nextEventAt) return;
  const r = rng(state);
  const ids = Object.keys(EVENTS);
  const id = ids[Math.floor(r() * ids.length)];
  state.nextEventAt = state.turnCount + n * (5 + Math.floor(r() * 4)); // puis tous les 5 à 8 tours de table
  triggerEvent(state, id);
}

function triggerEvent(state, id) {
  const ev = EVENTS[id];
  const n = state.players.length;
  state.lastEvent = { id, seq: state.seq + 1 };
  log(state, { kind: 'event', event: id, text: `${ev.icon} ÉVÉNEMENT RÉSEAU : ${ev.name} — ${ev.desc}` });
  if (ev.duration) state.activeEvent = { id, until: state.turnCount + n * ev.duration };
  const r = rng(state);
  switch (id) {
    case 'dns':
      for (const p of state.players) {
        if (!hasSafety(p, 'root') && battleTop(p)?.type === 'allow') state.discard.push(p.battle.pop());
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
        state.discard.push(p.hand.splice(Math.floor(r() * p.hand.length), 1)[0]);
        draw(state, p);
      }
      break;
    case 'delivery':
      for (const p of state.players) draw(state, p);
      break;
  }
}

// ---------------------------------------------------------------- légalité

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
      if (!isRolling(p)) {
        const s = statusOf(p);
        return no(s.code === 'blocked'
          ? `Connexion bloquée par ${CARD_TYPES[s.hazard].name}.`
          : 'Il faut d’abord un ALLOW pour ouvrir la connexion.');
      }
      if (isLimited(p) && d.value > THROTTLE_MAX) return no(`Débit bridé : ${THROTTLE_MAX} bytes maximum par carte.`);
      if (state.activeEvent?.id === 'maintenance' && d.value > THROTTLE_MAX) return no(`Maintenance programmée : ${THROTTLE_MAX} bytes maximum par carte.`);
      if (total(p) + transferValue(state, card) > goal(state)) return no(`Dépassement : il ne reste que ${goal(state) - total(p)} bytes à transférer.`);
      if (card.type === 'd256' && count256(p) >= MAX_256) return no('Déjà 2 cartes Fibre posées dans ce transfert.');
      return { targets: [pIdx] };
    }
    case 'remedy': {
      if (card.type === 'allow') {
        if (hasSafety(p, 'root')) return no('Accès prioritaire : vous n’avez plus besoin d’ALLOW.');
        const t = battleTop(p);
        if (!t || t.type === 'deny' || (def(t).cat === 'remedy' && t.type !== 'allow')) return { targets: [pIdx] };
        if (t.type === 'allow') return no('Connexion déjà ouverte.');
        return no(`Réparez d’abord : ${CARD_TYPES[t.type].name}.`);
      }
      if (card.type === 'upgrade') {
        return isLimited(p) ? { targets: [pIdx] } : no('Votre débit n’est pas bridé.');
      }
      const hazard = FAMILIES[d.family].hazard;
      const t = battleTop(p);
      return t && t.type === hazard ? { targets: [pIdx] } : no(`Utile seulement contre ${CARD_TYPES[hazard].name}.`);
    }
    case 'hazard': {
      const safety = FAMILIES[d.family].safety;
      const targets = [];
      state.players.forEach((o, i) => {
        if (i === pIdx) return;
        if (hasSafety(o, safety) || o.vpn) return;
        if (card.type === 'throttle') {
          if (!isLimited(o)) targets.push(i);
        } else if (isRolling(o)) {
          targets.push(i);
        }
      });
      if (targets.length) return { targets };
      return no(card.type === 'throttle'
        ? 'Aucun adversaire à brider.'
        : 'Aucun adversaire connecté à attaquer.');
    }
    case 'safety':
      return { targets: [pIdx] };
    case 'hack':
      return hackOptions(state, pIdx, card, no);
  }
  return no('Carte inconnue.');
}

function hackOptions(state, pIdx, card, no) {
  const p = state.players[pIdx];
  const opponents = state.players.map((o, i) => i).filter((i) => i !== pIdx);
  switch (card.type) {
    case 'ctrlz':
      return def(battleTop(p) || { type: 'allow' }).cat === 'hazard' || isLimited(p) ? { targets: [pIdx] } : no('Aucune attaque à annuler.');
    case 'proxy':
      return no('Le Proxy se déclenche tout seul quand on vous attaque : gardez-le en main.');
    case 'vpn':
      return p.vpn ? no('VPN déjà actif.') : { targets: [pIdx] };
    case 'update':
      return { targets: [pIdx] };
    case 'phishing': {
      const t = opponents.filter((i) => state.players[i].hand.length && !state.players[i].vpn);
      return t.length ? { targets: t } : no('Personne à hameçonner.');
    }
    case 'ddos': {
      const hit = opponents.some((i) => ddosVulnerable(state.players[i]));
      return hit ? { targets: [pIdx] } : no('Aucun adversaire connecté à saturer.');
    }
  }
  return no('Carte inconnue.');
}

const ddosVulnerable = (o) => !o.vpn && !hasSafety(o, 'root') && battleTop(o)?.type === 'allow';

/** L'attaque `card` de `attacker` peut-elle toucher `o` ? (sert au Proxy) */
function canBeHitBy(o, card) {
  const d = def(card);
  if (o.vpn || hasSafety(o, FAMILIES[d.family].safety)) return false;
  return card.type === 'throttle' ? !isLimited(o) : isRolling(o);
}

// ---------------------------------------------------------------- actions

/**
 * Applique une action du joueur courant.
 * @param {{type:'play'|'discard', cardId:string, target?:number}} action
 * @returns {{ok:true}|{ok:false,error:string}}
 */
export function applyAction(state, pIdx, action) {
  if (state.phase !== 'play') return { ok: false, error: 'La manche est terminée.' };
  if (pIdx !== state.current) return { ok: false, error: 'Ce n’est pas votre tour.' };
  const p = state.players[pIdx];
  if (action.type === 'draw') {
    if (!state.mustDraw) return { ok: false, error: 'Vous avez déjà pioché.' };
    draw(state, p);
    state.mustDraw = false;
    state.seq += 1;
    state.lastAction = { type: 'draw', by: pIdx };
    return { ok: true };
  }
  if (state.mustDraw) return { ok: false, error: 'Piochez d\u2019abord une carte.' };
  if (action.type === 'hotline') return callHotline(state, pIdx);
  const hi = p.hand.findIndex((c) => c.id === action.cardId);
  if (hi < 0) return { ok: false, error: 'Carte introuvable.' };
  const card = p.hand[hi];
  const d = def(card);

  if (action.type === 'discard') {
    p.hand.splice(hi, 1);
    state.discard.push(card);
    state.lastAction = { type: 'discard', by: pIdx, card };
    log(state, { kind: 'discard', by: pIdx, card: card.type, text: `${p.name} met ${d.name} à la corbeille.` });
    nextTurn(state);
    return { ok: true };
  }

  if (action.type !== 'play') return { ok: false, error: 'Action inconnue.' };
  const { targets, reason } = playOptions(state, pIdx, card);
  let target = action.target ?? (targets.length === 1 ? targets[0] : undefined);
  if (!targets.includes(target)) return { ok: false, error: reason || 'Cible invalide.' };
  p.hand.splice(hi, 1);

  switch (d.cat) {
    case 'distance': {
      const bonus = transferValue(state, card) - d.value;
      p.dist.push(card);
      p.bonus += bonus;
      state.lastAction = { type: 'play', by: pIdx, target, card };
      log(state, { kind: 'distance', by: pIdx, card: card.type, text: `${p.name} transfère ${d.value}${bonus ? ` (+${bonus} heures creuses)` : ''} bytes via ${d.name}. (${total(p)}/${goal(state)})` });
      if (total(p) === goal(state)) {
        if (goal(state) < TARGET) {
          // Objectif réduit atteint : le joueur peut déclarer l'Allonge jusqu'à 1024.
          state.phase = 'extension';
          log(state, { kind: 'system', text: `${p.name} atteint ${goal(state)} bytes… Allonge jusqu’à ${TARGET} ?` });
        } else endRound(state, pIdx);
      } else nextTurn(state);
      return { ok: true };
    }
    case 'remedy': {
      (card.type === 'upgrade' ? p.speed : p.battle).push(card);
      state.lastAction = { type: 'play', by: pIdx, target, card };
      log(state, { kind: 'remedy', by: pIdx, card: card.type, text: `${p.name} joue ${d.name}.` });
      nextTurn(state);
      return { ok: true };
    }
    case 'safety': {
      applySafety(state, p, card, false);
      state.lastAction = { type: 'play', by: pIdx, target, card };
      log(state, { kind: 'safety', by: pIdx, card: card.type, text: `${p.name} déploie ${d.name} (${d.sub}) et rejoue !` });
      beginTurn(state); // tour supplémentaire
      return { ok: true };
    }
    case 'hazard': {
      const victim = state.players[target];
      const safetyType = FAMILIES[d.family].safety;
      const si = victim.hand.findIndex((c) => c.type === safetyType);
      if (si >= 0) {
        // COUP FOURRÉ → « Hotfix ! »
        const safety = victim.hand.splice(si, 1)[0];
        state.discard.push(card);
        applySafety(state, victim, safety, true);
        state.lastAction = { type: 'play', by: pIdx, target, card, coupFourre: safety };
        log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name}…` });
        log(state, { kind: 'coupfourre', by: target, card: safety.type, text: `HOTFIX ! ${victim.name} contre avec ${def(safety).name} (+${SCORING.coupFourre + SCORING.safety} pts) et prend la main.` });
        draw(state, victim); // remplace la botte
        state.current = target;
        beginTurn(state);
        return { ok: true };
      }
      const pi = victim.hand.findIndex((c) => c.type === 'proxy');
      if (pi >= 0 && canBeHitBy(p, card)) {
        // PROXY : retour à l'envoyeur
        state.discard.push(victim.hand.splice(pi, 1)[0]);
        (card.type === 'throttle' ? p.speed : p.battle).push(card);
        p.lastAttackedBy = target;
        state.lastAction = { type: 'play', by: pIdx, target, card, proxied: true };
        log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name}…` });
        log(state, { kind: 'coupfourre', by: target, card: 'proxy', text: `PROXY ! ${victim.name} renvoie ${d.name} à l’expéditeur : ${p.name} est touché !` });
        draw(state, victim);
        nextTurn(state);
        return { ok: true };
      }
      (card.type === 'throttle' ? victim.speed : victim.battle).push(card);
      victim.lastAttackedBy = pIdx;
      state.lastAction = { type: 'play', by: pIdx, target, card };
      log(state, { kind: 'hazard', by: pIdx, target, card: card.type, text: `${p.name} lance ${d.name} sur ${victim.name} !` });
      if (state.activeEvent?.id === 'friday' && draw(state, p)) log(state, { kind: 'event', text: `🔥 Mise en prod du vendredi : ${p.name} pioche une carte bonus.` });
      nextTurn(state);
      return { ok: true };
    }
    case 'hack':
      return playHack(state, pIdx, card, target);
  }
  return { ok: false, error: 'Action impossible.' };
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
    'Le support est fermé : il est 12h02.',
    'Tapez 1 pour… *bip* *tuuut tuuut*',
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
  if (!isRolling(p)) return ['allow'];
  if (isLimited(p)) return ['upgrade', 'ctrlz'];
  return [];
}

/** Peut-on appeler la hotline ? (seulement quand on ne peut pas transférer) */
export function canCallHotline(state, pIdx) {
  const p = state.players[pIdx];
  if (!state.config.hotline || state.phase !== 'play' || state.current !== pIdx || state.mustDraw) return false;
  if (isRolling(p)) return false;
  return p.hand.some((c) => def(c).cat !== 'safety');
}

function callHotline(state, pIdx) {
  if (!canCallHotline(state, pIdx)) return { ok: false, error: 'La hotline n’est accessible que quand vous êtes bloqué.' };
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
  state.discard.push(lost);
  const line = pickLine(outcome);
  state.lastAction = { type: 'hotline', by: pIdx, card: lost, outcome, line };
  log(state, { kind: 'hotline', by: pIdx, text: `☎ ${p.name} appelle la hotline (et sacrifie ${def(lost).name})… « ${line} »` });
  nextTurn(state);
  return { ok: true };
}

function playHack(state, pIdx, card, target) {
  const p = state.players[pIdx];
  const d = def(card);
  state.discard.push(card);
  state.lastAction = { type: 'play', by: pIdx, target, card };
  switch (card.type) {
    case 'ctrlz': {
      const undone = def(battleTop(p) || { type: 'allow' }).cat === 'hazard' ? p.battle.pop() : p.speed.pop();
      state.discard.push(undone);
      log(state, { kind: 'hack', by: pIdx, card: card.type, text: `${p.name} fait Ctrl+Z : ${def(undone).name} est annulé.` });
      break;
    }
    case 'vpn':
      p.vpn = true;
      log(state, { kind: 'hack', by: pIdx, card: card.type, text: `${p.name} active son VPN : intouchable jusqu’à son prochain tour.` });
      break;
    case 'update': {
      const a = draw(state, p);
      const b = draw(state, p);
      log(state, { kind: 'hack', by: pIdx, card: card.type, text: `${p.name} installe une mise à jour : ${[a, b].filter(Boolean).length} cartes piochées, et rejoue.` });
      if (!p.hand.length) break; // pioche épuisée et main vide : le tour passe
      state.mustDraw = false; // on reste sur le même joueur, sans nouvelle pioche
      return { ok: true };
    }
    case 'phishing': {
      const victim = state.players[target];
      const stolen = victim.hand.splice(Math.floor(rng(state)() * victim.hand.length), 1)[0];
      p.hand.push(stolen);
      state.lastAction.stolen = true;
      log(state, { kind: 'hack', by: pIdx, target, card: card.type, text: `${p.name} hameçonne ${victim.name} et lui vole une carte !` });
      break;
    }
    case 'ddos': {
      let hit = 0;
      state.players.forEach((o, i) => {
        if (i !== pIdx && ddosVulnerable(o)) { state.discard.push(o.battle.pop()); hit += 1; }
      });
      log(state, { kind: 'hack', by: pIdx, card: card.type, text: `${p.name} lance un DDoS : ${hit} connexion${hit > 1 ? 's' : ''} saturée${hit > 1 ? 's' : ''} !` });
      break;
    }
  }
  nextTurn(state);
  return { ok: true };
}

function applySafety(state, p, card, coupFourre) {
  p.safeties.push({ ...card, cf: coupFourre });
  for (const fam of def(card).families) {
    const hazard = FAMILIES[fam].hazard;
    if (fam === 'speed') {
      if (speedTop(p)?.type === 'throttle') state.discard.push(p.speed.pop());
    } else if (battleTop(p)?.type === hazard) {
      // Le danger est neutralisé : la pile de bataille est vidée.
      // Sans Accès prioritaire, il faudra de nouveau un ALLOW.
      state.discard.push(...p.battle.splice(0));
    }
  }
}

function nextTurn(state) {
  state.current = (state.current + 1) % state.players.length;
  beginTurn(state);
}

// ---------------------------------------------------------------- fin de manche

function endRound(state, winnerIdx) {
  if (state.phase !== 'play') return;
  const rows = state.players.map((p, i) => {
    const lines = [];
    const dist = total(p);
    if (dist) lines.push({ label: 'Bytes transférés', pts: dist });
    const ns = p.safeties.length;
    if (ns) lines.push({ label: `Bottes posées ×${ns}`, pts: ns * SCORING.safety });
    if (ns === 4) lines.push({ label: 'Les 4 bottes !', pts: SCORING.allSafeties });
    const ncf = p.safeties.filter((s) => s.cf).length;
    if (ncf) lines.push({ label: `Hotfix (coup fourré) ×${ncf}`, pts: ncf * SCORING.coupFourre });
    if (i === winnerIdx) {
      lines.push({ label: 'Transfert terminé', pts: SCORING.tripCompleted });
      if (state.deckExhausted) lines.push({ label: 'Action retardée (pioche vide)', pts: SCORING.delayedAction });
      if (count256(p) === 0) lines.push({ label: 'Sans fibre (aucun 256)', pts: SCORING.safeTrip });
      if (state.players.every((o, j) => j === i || total(o) === 0)) lines.push({ label: 'Capot ! (adversaires à 0)', pts: SCORING.shutout });
      if (state.extended) lines.push({ label: `Allonge réussie (${TARGET} bytes)`, pts: SCORING.extension });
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
    const leaders = state.players.map((p, i) => i).filter((i) => state.players[i].score === best);
    state.roundResult.champions = leaders;
  }
  log(state, {
    kind: 'system',
    text: winnerIdx != null
      ? `✔ ${state.players[winnerIdx].name} a terminé le transfert : ${goal(state)}/${goal(state)} bytes !`
      : 'Plus aucune carte : transfert interrompu, fin de manche.',
  });
}

/** Réponse du joueur courant à la proposition d'Allonge. */
export function decideExtension(state, pIdx, extend) {
  if (state.phase !== 'extension' || pIdx !== state.current) return { ok: false, error: 'Aucune Allonge en attente.' };
  const p = state.players[pIdx];
  if (!extend) {
    state.phase = 'play';
    endRound(state, pIdx);
    return { ok: true };
  }
  state.extended = true;
  state.extendedBy = pIdx;
  state.phase = 'play';
  state.lastAction = { type: 'extension', by: pIdx };
  log(state, { kind: 'extension', by: pIdx, text: `ALLONGE ! ${p.name} relance : objectif ${TARGET} bytes pour tout le monde.` });
  nextTurn(state);
  return { ok: true };
}

export function nextRound(state) {
  if (state.phase !== 'roundOver') return { ok: false, error: 'Pas de manche à relancer.' };
  startRound(state);
  return { ok: true };
}

// ---------------------------------------------------------------- vues

export function publicPlayer(state, p, i) {
  return {
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    difficulty: p.difficulty,
    avatar: p.avatar,
    connected: p.connected !== false,
    score: p.score,
    handCount: p.hand.length,
    battleTop: battleTop(p)?.type ?? null,
    battleCount: p.battle.length,
    speedTop: speedTop(p)?.type ?? null,
    dist: p.dist.map((c) => c.type),
    total: total(p),
    n256: count256(p),
    safeties: p.safeties.map((s) => ({ type: s.type, cf: s.cf })),
    file: p.file,
    vpn: !!p.vpn,
    bonus: p.bonus || 0,
    rolling: isRolling(p),
    limited: isLimited(p),
    status: statusOf(p),
    index: i,
  };
}

/** Vue d'un joueur : tout ce qui est public + sa main (avec les coups possibles). */
export function viewFor(state, pIdx) {
  const me = state.players[pIdx];
  const myTurn = state.phase === 'play' && state.current === pIdx && !state.mustDraw;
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
    canHotline: canCallHotline(state, pIdx),
    activeEvent: state.activeEvent,
    lastEvent: state.lastEvent,
    discardTop: top(state.discard)?.type ?? null,
    discardCount: state.discard.length,
    players: state.players.map((p, i) => publicPlayer(state, p, i)),
    hand: me
      ? me.hand.map((c) => {
          const o = playOptions(state, pIdx, c);
          return { id: c.id, type: c.type, targets: myTurn ? o.targets : [], reason: o.targets.length ? null : o.reason };
        })
      : [],
    log: state.log.slice(-40),
    lastAction: state.lastAction,
    roundResult: state.roundResult,
    history: state.history,
  };
}
