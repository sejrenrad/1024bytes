// IA des robots. N'utilise que l'information publique + sa propre main.
//   easy   → « Stagiaire » : joue souvent au hasard.
//   normal → « Sysadmin »  : heuristique solide.
//   hard   → « BOFH »      : garde ses bottes pour les coups fourrés, évalue les risques.

import { FAMILIES, CARD_TYPES, def } from './cards.js';
import { playOptions, total, count256, hasSafety, isRolling, isLimited, battleTop, statusOf, goal, transferValue, canCallHotline } from './engine.js';
import { personaOf } from './personas.js';

export const BOT_LEVELS = {
  easy:   { label: 'Stagiaire', desc: 'Débutant, joue un peu au hasard.' },
  normal: { label: 'Sysadmin',  desc: 'Solide, joue proprement.' },
  hard:   { label: 'BOFH',      desc: 'Bastard Operator From Hell. Sans pitié.' },
};

export const BOT_NAMES = ['HAL 9000', 'Clippy', 'GLaDOS', 'Skynet', 'ELIZA', 'WOPR', 'Deep Blue', 'Bender', 'R2-D2', 'Tamagotchi', 'J.A.R.V.I.S.', 'Marvin'];

function seenSafety(state, type) {
  return state.players.some((p) => hasSafety(p, type));
}

function playScore(state, pIdx, card, target, level, style) {
  const me = state.players[pIdx];
  const d = def(card);
  const mine = total(me);
  const remaining = goal(state) - mine;
  const opponents = state.players.filter((_, i) => i !== pIdx);
  const leaderTotal = Math.max(...opponents.map(total));
  const lateGame = state.deck.length < state.players.length * 4;

  switch (d.cat) {
    case 'distance': {
      const v = transferValue(state, card);
      let s = 100 + v;
      if (v === remaining) s += 5000;
      // Garder de quoi finir pile : pénalise ce qui laisserait un reste impossible à combler avec la main.
      if (level === 'hard' && remaining - d.value > 0 && remaining - d.value < 16) s -= 200;
      return s;
    }
    case 'remedy': {
      if (card.type === 'upgrade') {
        const bigCards = me.hand.filter((c) => def(c).cat === 'distance' && def(c).value > 32).length;
        return 150 + bigCards * 60 + (isRolling(me) ? 50 : 0);
      }
      if (card.type === 'allow') return 420;
      return 460; // répare un danger actif
    }
    case 'safety': {
      const st = statusOf(me);
      const resolves = def(card).families.some((f) =>
        (st.code === 'blocked' && FAMILIES[f].hazard === st.hazard) || (f === 'speed' && isLimited(me)));
      if (resolves) return 700;
      if (card.type === 'root' && st.code === 'waiting') return 650; // plus besoin d'ALLOW
      if (level === 'hard' || style.hoard) return lateGame ? 300 : state.players.length > 2 && !style.hoard ? 70 : 12;
      if (level === 'normal') return lateGame ? 300 : 90;
      return 150;
    }
    case 'hazard': {
      const t = state.players[target];
      const tt = total(t);
      const tRemaining = goal(state) - tt;
      let s;
      if (card.type === 'throttle') {
        if (tRemaining <= 32) return 5; // inutile
        s = 90 + tt * 0.25 + (isRolling(t) ? 60 : 0);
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
      if (level === 'hard') {
        const safety = FAMILIES[d.family].safety;
        const iHoldIt = me.hand.some((c) => c.type === safety);
        // (test) sans prudence
        if (iHoldIt) s += 40;
      }
      return s;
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
  switch (card.type) {
    case 'ctrlz': {
      if (statusOf(me).code === 'blocked') return 480;
      const big = me.hand.filter((c) => def(c).cat === 'distance' && def(c).value > 32).length;
      return 140 + big * 50;
    }
    case 'vpn': return remaining <= 256 ? 380 : total(me) >= leaderTotal ? 130 : 40;
    case 'update': return 150;
    case 'phishing': {
      const t = state.players[target];
      return (170 + t.hand.length * 8 + (total(t) === leaderTotal ? 60 : 0)) * style.aggro;
    }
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
      if (remaining <= 128) return 55 + d.value / 4;
      return 10 + d.value / 4;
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

/** Choisit une action pour le robot `pIdx`. */
export function chooseAction(state, pIdx, level = 'normal', rand = Math.random) {
  const me = state.players[pIdx];
  const style = personaOf(me.name).style;
  const options = [];
  for (const card of me.hand) {
    const { targets } = playOptions(state, pIdx, card);
    for (const target of targets) {
      // léger bruit : départage les égalités (sinon on vise toujours le même joueur)
      options.push({ card, target, score: playScore(state, pIdx, card, target, level, style) + rand() * 8 });
    }
  }

  if (level === 'easy' && options.length && rand() < 0.65) {
    const o = options[Math.floor(rand() * options.length)];
    return { type: 'play', cardId: o.card.id, target: o.target };
  }

  options.sort((a, b) => b.score - a.score);
  const best = options[0];
  if (best && best.score > 10) return { type: 'play', cardId: best.card.id, target: best.target };

  // Coincé : un coup de fil à la hotline plutôt qu'une défausse (une fois sur deux ou trois)
  if (canCallHotline(state, pIdx) && rand() < (level === 'easy' ? 0.3 : 0.55)) return { type: 'hotline' };

  // Défausse
  let worst = null;
  let worstV = Infinity;
  for (const card of me.hand) {
    let v = keepValue(state, pIdx, card, me.hand);
    if (level === 'easy') v += rand() * 60;
    if (v < worstV) { worstV = v; worst = card; }
  }
  if (worstV >= 10000 && best) return { type: 'play', cardId: best.card.id, target: best.target };
  return { type: 'discard', cardId: worst.id };
}

/** Le robot doit-il déclarer l'Allonge ? */
export function chooseExtension(state, pIdx, level = 'normal') {
  if (level === 'easy') return Math.random() < 0.3;
  const me = state.players[pIdx];
  const lead = total(me) - Math.max(...state.players.filter((_, i) => i !== pIdx).map(total));
  const needed = 1024 - total(me);
  if (needed > 256 || state.deck.length < 20) return false;
  return level === 'hard' ? lead >= 128 || (lead >= 64 && me.safeties.length >= 2) : lead >= 160;
}

// ---------------------------------------------------------------- petites réactions

const QUIPS = {
  attacked: ['Sérieusement ?', 'Ticket ouvert. Priorité : haine.', 'C’est pas un bug, c’est une feature.', 'Je note. Dans mon fichier .bash_history.', '403 Forbidden, mais pour toi.'],
  hotfix: ['Hotfix déployé en prod un vendredi. 😎', 'Anticipé. Comme toujours.', 'Nice try.', 'git revert ton-attaque'],
  win: ['GG WP.', 'Transfert complet. sudo shutdown -h now.', 'Download complete. ✔'],
  crashRecover: ['Have you tried turning it off and on again?', 'Rebooté, reboosté.'],
};

export function botQuip(kind, rand = Math.random) {
  const list = QUIPS[kind];
  if (!list) return null;
  return list[Math.floor(rand() * list.length)];
}

export { CARD_TYPES };
