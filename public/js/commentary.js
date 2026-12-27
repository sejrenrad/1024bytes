// Le commentateur : une voix off façon match de foot, qui réagit aux temps forts.
// Il compare un instantané avant/après l'action et produit au plus une ligne.

import { CARD_TYPES } from './cards.js';
import { total, goal, statusOf } from './engine.js';
import { EVENTS } from './events.js';
import { CONTRACTS } from './contracts.js';

const pick = (list, rand) => list[Math.floor(rand() * list.length)];

/** Instantané léger de l'état, pris avant chaque action. */
export function snapshot(state) {
  return {
    totals: state.players.map(total),
    reshuffles: state.reshuffles || 0,
    lastEvent: state.lastEvent?.seq ?? null,
    round: state.round,
    contracts: state.contracts.map((c) => c.by),
  };
}

/**
 * @param {object} prev snapshot() avant l'action
 * @param {object} state état après l'action
 * @param {object} memo mémoire du commentateur pour la manche (évite les redites)
 * @returns {string|null}
 */
export function comment(prev, state, memo, rand = Math.random) {
  if (!prev || prev.round !== state.round) return null;
  const la = state.lastAction;
  const P = (i) => state.players[i]?.name;
  const g = goal(state);

  if (state.lastEvent && state.lastEvent.seq !== prev.lastEvent) {
    return pick([
      `Coup de théâtre sur le réseau : ${EVENTS[state.lastEvent.id].name} ! « ${EVENTS[state.lastEvent.id].quote} »`,
      `Et voilà que ça tombe : ${EVENTS[state.lastEvent.id].name}. Personne ne l’avait vu venir.`,
    ], rand);
  }
  const won = state.contracts.find((c, i) => c.by != null && prev.contracts[i] == null);
  if (won) {
    return pick([
      `Contrat signé, tamponné, livré : « ${CONTRACTS[won.id].name} » pour ${P(won.by)}.`,
      `${P(won.by)} rafle le contrat « ${CONTRACTS[won.id].name} » sous le nez des autres.`,
    ], rand);
  }
  if ((state.reshuffles || 0) > prev.reshuffles) return 'On recycle la corbeille ! Le développement durable, version DSI.';
  if (la?.type === 'hotline') {
    const who = state.players[la.by]?.name;
    if (la.outcome === 'good') return pick([`Miracle : le support a résolu le problème de ${who} !`, `Le support qui répond et qui aide ? ${who} devrait jouer au loto.`], rand);
    return rand() < 0.6 ? pick([`Le support s’est planté pour ${who}. Classique.`, `${who} a eu le stagiaire au bout du fil.`, `${who} connaît maintenant la musique d’attente par cœur.`], rand) : null;
  }
  if (la?.type === 'captcha') {
    return la.ok
      ? (rand() < 0.5 ? `${P(la.by)} n’est pas un robot. ${state.players[la.by].isBot ? 'Enfin, le Captcha y croit.' : 'C’est officiel.'}` : null)
      : `${P(la.by)} confond un chat et un grille-pain. Captcha raté !`;
  }
  if (la?.type === 'extension') return `${P(la.by)} en redemande : tout le monde repart pour 1024 !`;
  if (!la || la.type === 'draw' || la.type === 'discard') {
    // Joueur qui enchaîne les défausses en étant bloqué
    if (la?.type === 'discard') {
      const i = la.by;
      memo.stuck ||= {};
      memo.stuck[i] = statusOf(state.players[i]).code !== 'up' ? (memo.stuck[i] || 0) + 1 : 0;
      if (memo.stuck[i] === 3) return `${P(i)} attend toujours son technicien… créneau de 8 h à 18 h.`;
    }
    return null;
  }
  if (la.type !== 'play' || !la.card) return null;
  const d = CARD_TYPES[la.card.type];
  const by = P(la.by);
  const tgt = P(la.target);

  if (la.coupFourre) return pick([`HOTFIX ! Quel réflexe de ${tgt} ! On n’avait pas vu ça depuis le bug de l’an 2000 !`, `Contre instantané de ${tgt} ! ${by} ne l’a pas vu venir !`], rand);
  if (la.proxied && !la.bounced) return pick([`L’attaque de ${by} s’écrase sur le proxy de ${tgt}. Rien à signaler.`, `${tgt} avait un proxy bien configuré. ${by} peut ranger son script.`], rand);
  if (la.proxied) return pick([`Renvoyé à l’expéditeur ! ${tgt} avait un proxy bien configuré !`, `${by} se prend sa propre attaque en pleine tête. Magnifique.`], rand);

  if (d.cat === 'hazard') {
    const rem = g - total(state.players[la.target]);
    if (rem <= 128) return `Coupure pour ${tgt} à ${rem} bytes de la fin ! Cruel. Tellement cruel.`;
    if (rand() < 0.35) {
      return {
        deny: `${tgt} se prend un DENY. Le firewall a encore frappé.`,
        throttle: `${tgt} repasse en 56k. Bon courage.`,
        blackout: `Plus de jus chez ${tgt}. Et l’onduleur, il est où ?`,
        crash: `Écran bleu pour ${tgt} ! Quelqu’un a un CD de réinstallation ?`,
        digger: `Encore une pelleteuse ! Les BTP ont un abonnement chez ${by} ?`,
      }[la.card.type];
    }
    return null;
  }
  if (d.cat === 'hack') {
    return {
      phishing: `${by} hameçonne ${tgt}. On ne clique pas sur les liens, les enfants.`,
      ddos: `DDoS de ${by} ! Le réseau est en PLS.`,
      ctrlz: rand() < 0.5 ? `Ctrl+Z de ${by}. Si seulement ça marchait sur les mails envoyés.` : null,
      vpn: rand() < 0.5 ? `${by} passe sous VPN. Introuvable.` : null,
      update: rand() < 0.4 ? `${by} installe une mise à jour… en pleine partie. Courageux.` : null,
      captcha: `Captcha pour ${tgt} ! ${by} a des doutes sur sa nature humaine.`,
      loss: `Un paquet de ${tgt} s’est perdu en chemin. C’était de l’UDP, personne ne le cherchera.`,
      fork: rand() < 0.5 ? `${by} fait un fork. Rien de tel que le travail des autres.` : null,
    }[la.card.type] || null;
  }
  if (d.cat === 'safety') return rand() < 0.6 ? `${by} déploie ${d.name}. Prévoyant, le bougre.` : null;

  if (d.cat === 'distance') {
    const i = la.by;
    const before = prev.totals[i];
    const now = total(state.players[i]);
    const rem = g - now;
    memo.half ||= {};
    memo.imminent ||= {};
    if (rem > 0 && rem <= 64 && !memo.imminent[i]) {
      memo.imminent[i] = true;
      return `ALERTE : ${by} n’est plus qu’à ${rem} bytes ! Quelqu’un a une attaque ?!`;
    }
    if (before < g / 2 && now >= g / 2 && !memo.half[i]) {
      memo.half[i] = true;
      return `${by} passe la barre des 50 % !`;
    }
    if (la.pair && rand() < 0.5) return `Agrégation ! ${by} double son débit d’un coup.`;
    const leaderBefore = prev.totals.indexOf(Math.max(...prev.totals));
    const maxNow = Math.max(...state.players.map(total));
    if (now === maxNow && leaderBefore !== i && prev.totals[leaderBefore] > 0 && rand() < 0.5) return `${by} prend la tête du transfert !`;
    if (d.value === 256 && rand() < 0.6) return `Et c’est la fibre ! 256 bytes d’un coup pour ${by}, ça décoiffe !`;
    if (d.value === 16 && rand() < 0.2) return `Du Dial-up pour ${by}… on entend le modem d’ici.`;
  }
  return null;
}
