// Règles, galerie de cartes, fiche d'un joueur, collection de fichiers et journal système.

import { $, $$, esc, escFile, plural, canHover, store } from './dom.js';
import { openDialog } from './dialog.js';
import { DEFAULT_OPTS } from './options.js';
import { CARD_TYPES, FAMILIES, CATEGORY_LABEL, TARGET, THROTTLE_MAX, MAX_256 } from '../cards.js';
import { SCORING, HAND_SIZE, HAND_LIMIT, MAX_RESHUFFLES } from '../engine.js';
import { CONTRACTS, fitsRules } from '../contracts.js';
import { EVENTS } from '../events.js';
import { FILES, PERKS } from '../files.js';
import { ICONS } from '../art/icons.js';
import { emblemSVG } from '../art/emblems.js';
import { cardSVG } from '../art/card-art.js';
import { pixelSVG, getCollection, perkShort } from '../payload.js';
import { sfx } from '../audio.js';
import { cardEffect, stoppedBy } from './dash.js';
import { versionLabel } from '../version.js';
import { S } from './state.js';

const N = (t) => CARD_TYPES[t].name;
const types = (cat) => Object.keys(CARD_TYPES).filter((t) => CARD_TYPES[t].cat === cat);
const count = (cat) => types(cat).reduce((s, t) => s + CARD_TYPES[t].count, 0);

/** Règles de la partie en cours, du salon, ou de la prochaine partie solo : l'aide décrit celles-là. */
const rulesNow = () => S.view?.config || S.room?.settings || { ...DEFAULT_OPTS, ...store.get('solo')?.opts };

/** Sous le nom d'une carte : sa ligne technique, ou qui a posé la botte pendant la partie. */
function subline(type) {
  const owner = S.view?.players.find((p) => p.safeties.some((s) => s.type === type));
  return owner ? `<small class="owned">Posée par ${owner.index === S.view.you ? 'vous' : esc(owner.name)}</small>` : `<small>${esc(CARD_TYPES[type].sub)}</small>`;
}
const families = () => `<table class="families"><thead><tr><th scope="col">Attaque</th><th scope="col">Parade</th><th scope="col">Botte</th></tr></thead><tbody>${Object.values(FAMILIES).map((f) =>
  `<tr>${['hazard', 'remedy', 'safety'].map((k) => `<td><div><span class="sig">${emblemSVG(f[k])}</span><span><b>${esc(N(f[k]))}</b>${subline(f[k])}</span></div></td>`).join('')}</tr>`).join('')}</tbody></table>`;
const hacks = () => `<table class="list">${types('hack').map((t) => `<tr><th scope="row">${esc(N(t))}</th><td>${esc(CARD_TYPES[t].effect)}</td></tr>`).join('')}</table>`;

const gallery = (cat) => `<div class="gallery">${types(cat).map((t) => `<figure><div>${cardSVG(t)}</div><figcaption><b>${esc(N(t))}</b><span>${esc(cardEffect(t))}</span><small>${plural(CARD_TYPES[t].count, 'exemplaire')}. ${esc(CARD_TYPES[t].flavor)}</small></figcaption></figure>`).join('')}</div>`;

/** Nom de fichier qui peut se couper après un tiret bas plutôt qu'en plein milieu d'un mot. */
const fileName = (f) => escFile(f.name);

/** Règles en option : [réglage, nom, texte]. Pendant une partie, seules celles qui sont actives s'affichent. */
const EXTRAS = [
  ['reconnect', 'Reprise automatique', () => '<p>Chacun commence la manche avec un ALLOW en main, et réparer suffit à rouvrir sa connexion. Sans cette règle, il faut un nouvel ALLOW après chaque réparation.</p>'],
  ['overflow', 'Dernier paquet', () => '<p>La carte qui termine votre transfert peut dépasser l’objectif : le surplus est perdu. Sans cette règle, il faut finir pile.</p>'],
  ['bonding', 'Agrégation', () => '<p>Deux cartes Transfert identiques, sauf la Fibre, peuvent partir ensemble dans le même tour. Le total compte pour le Throttle : deux 16 passent, deux 32 non.</p>'],
  ['contracts', 'Contrats', (on) => `<p>Deux contrats sont affichés en haut de la table. Le premier joueur qui en remplit un empoche ses points. Un tour de table plus tard, un autre le remplace ; celui que plus personne ne peut remplir part aussitôt.</p>
    <table class="list">${Object.entries(CONTRACTS).filter(([id]) => fitsRules(id, on)).map(([, c]) => `<tr><th scope="row">${esc(c.name)}</th><td>${esc(c.desc)}</td><td class="num">+${c.pts}</td></tr>`).join('')}</table>`],
  ['events', 'Événements réseau', () => `<p>Le premier incident tombe après 3 ou 4 tours de table, les suivants tous les 5 à 8.</p>
    <table class="list">${Object.values(EVENTS).map((e) => `<tr><th scope="row">${esc(e.name)}</th><td>${esc(e.desc)}</td></tr>`).join('')}</table>`],
  ['hotline', 'Hotline', () => '<p>Une fois par manche, quand votre connexion est coupée ou fermée et que rien dans votre main ne la répare, vous pouvez appeler le support au lieu de jouer. Vous y laissez une carte au hasard, jamais une botte ni une carte qui terminerait votre transfert, et il vous trouve celle qui vous débloque.</p>'],
  ['payloads', 'Fichiers', () => `<p>Chaque joueur envoie un fichier dont l’image se charge au fil du transfert. L’envoyer en entier donne un avantage à la manche suivante.</p>
    <table class="list">${Object.entries(PERKS).map(([k, p]) => `<tr><th scope="row">${esc(p.short)}</th><td>${esc(p.desc)}<small>${Object.values(FILES).filter((f) => f.perk === k).map(fileName).join(', ')}</small></td></tr>`).join('')}</table>`],
];

const passes = (on) => on.bonding || on.hacker; // sans agrégation ni carte Hack, la main ne descend jamais assez pour passer
const grows = (on) => passes(on) || on.payloads || on.events; // ce qui peut faire dépasser les cartes de départ

const TABS = {
  play: ['L’essentiel', (on) => `
    <p class="lead">Transférez ${on.overflow ? '' : 'exactement '}${TARGET} bytes avant les autres. À quatre joueurs, l’objectif descend à 768.</p>
    <ol class="steps">
      <li><b>Piochez une carte</b>${grows(on) ? `, sauf si vous en avez déjà ${HAND_LIMIT}` : ''}. Puis jouez-en une, ou jetez-en une.${passes(on) ? ` S’il vous en reste ${HAND_SIZE} ou moins après la pioche, vous pouvez aussi passer.` : ''}</li>
      <li><b>Ouvrez la connexion avec un ALLOW.</b> Sans lui, le pare-feu refuse toutes vos cartes Transfert.${on.reconnect ? ' Chacun en reçoit un au début de la manche.' : ''}</li>
      <li><b>Envoyez vos Transferts</b> de 16 à 256 bytes. ${on.overflow ? 'Le dernier peut dépasser l’objectif : le surplus est perdu.' : 'On ne dépasse jamais l’objectif : il faut finir pile.'} La Fibre est limitée à ${MAX_256} cartes par manche.</li>
      <li><b>Attaquez ceux qui sont connectés.</b> ${on.reconnect ? 'Ils ne transfèrent plus rien avant d’avoir joué la parade.' : 'Ils doivent jouer la parade, puis un nouvel ALLOW.'}</li>
    </ol>
    ${families()}
    <h3>Throttle</h3><p>Il ne coupe pas la connexion de sa cible, il la bride : ${THROTTLE_MAX} bytes par tour au maximum, jusqu’à l’Upgrade. Il se pose même sur un joueur qui n’est pas connecté.</p>
    <h3>Bottes et Hotfix</h3><p>Une botte arrête ses attaques pour toute la manche, rapporte ${SCORING.safety} points et vous fait rejouer. Posée trop tard, elle annule quand même l’attaque en cours. Gardée en main, elle part toute seule au moment où l’on vous attaque : c’est le Hotfix, ${SCORING.coupFourre} points de plus, et la main est à vous.</p>
    <p>${N('root')} remplace aussi tous vos ALLOW. Pendant la partie, touchez le nom d’un joueur pour voir ses bottes et ce qu’elles arrêtent.</p>
    ${S.view?.config.hacker ? `<h3>Cartes Hack</h3>${hacks()}` : ''}
    <h3>Fin de manche</h3><p>La manche s’arrête quand un joueur atteint l’objectif, ou quand plus personne ne peut avancer. La corbeille se recycle ${MAX_RESHUFFLES} fois en pioche.</p>
    <p>Quand l’objectif est réduit, celui qui l’atteint peut encaisser, ou relancer jusqu’à ${TARGET} pour toute la table : c’est l’Overclocking, l’allonge du 1000 bornes.</p>
    <p class="credit">D’après le Mille Bornes d’Edmond Dujardin (1954). Aucun câble n’a été maltraité pendant le développement, sauf par la pelleteuse.<br>${versionLabel()}</p>`],
  cards: ['Cartes', () => ['distance', 'hazard', 'remedy', 'safety', 'hack'].map((cat) => `<h3>${CATEGORY_LABEL[cat]}s, ${count(cat)} cartes${cat === 'hack' ? ' en option' : ''}</h3>${gallery(cat)}`).join('')],
  extra: ['Règles en plus', (on) => {
    const playing = !!S.view;
    const off = EXTRAS.filter(([k]) => playing && !on[k]).map(([, name]) => name);
    return `<p class="lead">${!playing ? 'Chacune s’active ou se coupe avant la partie, dans « Régler dans le détail ».' : off.length ? `Coupé dans cette partie : ${off.join(', ')}.` : 'Tout est activé dans cette partie.'}</p>
      ${EXTRAS.filter(([, name]) => !off.includes(name)).map(([, name, html]) => `<h3>${name}</h3>${html(on)}`).join('')}`;
  }],
  score: ['Points', (on) => `
    <table class="list score">${[
      ['Chaque byte transféré', 1], ['Chaque botte posée', SCORING.safety], ['Les quatre bottes', SCORING.allSafeties], ['Chaque Hotfix', SCORING.coupFourre],
      on.contracts && ['Chaque contrat rempli', '100 ou 150'], ['Transfert terminé', SCORING.tripCompleted],
    ].filter(Boolean).map(([l, n]) => `<tr><th scope="row">${l}</th><td class="num">+${n}</td></tr>`).join('')}</table>
    <h3>En plus, pour celui qui termine son transfert</h3>
    <table class="list score">${[
      ['Sans aucune carte Fibre', SCORING.safeTrip], ['Pioche épuisée', SCORING.delayedAction], ['Tous les adversaires à zéro', SCORING.shutout], ['Après un Overclocking', SCORING.extension],
    ].map(([l, n]) => `<tr><th scope="row">${l}</th><td class="num">+${n}</td></tr>`).join('')}</table>
    <p>Le match s’arrête à la fin de la manche où un joueur atteint le score choisi.</p>`],
  keys: ['Commandes', (on) => `
    <ul class="tips">
      <li>Touchez une carte, puis choisissez l’action dans le panneau.</li>
      <li>Ou glissez-la : sur votre ligne, sur celle d’un adversaire ou dans la corbeille.</li>
      <li>Deux petits coups sur une carte la jouent tout de suite, si sa cible est évidente.</li>
      <li>Glissez une carte dans la main pour la ranger ailleurs.</li>
      <li>Touchez le nom d’un joueur pour voir ses bottes et ce qu’elles arrêtent.</li>
      <li>Touchez les scores, en haut, pour le détail du match${on.contracts ? ' et des contrats' : ''}.</li>
    </ul>
    ${canHover ? `<table class="list keys-list">${[
      ['Espace', 'Piocher'], ['1 à 9', 'Choisir une carte'], ['Entrée', 'Jouer la carte choisie (Tab change de cible)'], ['Suppr', 'Jeter la carte choisie'], ['Échap', 'Annuler le choix'],
      passes(on) && ['P', 'Passer'], ['Maj + ← →', 'Déplacer la carte choisie'], ['T', 'Trier la main'], ['H', 'Ouvrir les règles'], ['J', 'Ouvrir le journal système'],
    ].filter(Boolean).map(([k, l]) => `<tr><th scope="row"><kbd>${k}</kbd></th><td>${l}</td></tr>`).join('')}</table>` : ''}`],
};

export function openRules(tab = 'play') {
  const el = openDialog('rules', 'Règles et cartes', `
    <div class="tabs" role="tablist">${Object.entries(TABS).map(([k, [label]]) => `<button role="tab" data-tab="${k}">${label}</button>`).join('')}</div>
    <div class="rules" role="tabpanel" tabindex="-1"></div>`, { size: 'l', closable: true });
  const show = (k) => {
    $$('[data-tab]', el).forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === k));
    $('.rules', el).innerHTML = TABS[k][1](rulesNow());
    $('.rules', el).scrollTop = 0;
    $(`[data-tab="${k}"]`, el).scrollIntoView({ inline: 'center', block: 'nearest' });
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { sfx('select'); show(b.dataset.tab); } });
  el.addEventListener('keydown', (e) => {
    if (!e.target.dataset.tab || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const keys = Object.keys(TABS);
    const next = keys[(keys.indexOf(e.target.dataset.tab) + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
    show(next);
    $(`[data-tab="${next}"]`, el).focus();
  });
  show(tab);
  $(`[data-tab="${tab}"]`, el).focus();
}

export function openCollection() {
  const c = getCollection();
  const ids = Object.keys(FILES);
  const got = ids.filter((id) => c[id]).length;
  openDialog('collection', 'Fichiers envoyés', `
    <p class="lead">${got === ids.length ? `Les ${got} fichiers sont arrivés : la collection est complète.` : got ? `${plural(got, 'fichier')} sur ${ids.length}. Terminez un transfert pour en envoyer un autre.` : 'Aucun pour l’instant. Terminez un transfert : le fichier que vous envoyez s’affichera ici.'}</p>
    <div class="shelf">${ids.map((id) => {
      const f = FILES[id];
      const has = !!c[id];
      return `<figure class="${has ? '' : 'locked'}"><div class="screen-px">${pixelSVG(id, 1, { silhouette: !has })}</div><figcaption><b>${has ? fileName(f) : 'Pas encore envoyé'}</b><span class="rarity r-${f.rarity === 'légendaire' ? 'leg' : f.rarity}">${f.rarity}${has && c[id] > 1 ? `, envoyé ${c[id]} fois` : ''}</span>${has ? `<small>${esc(PERKS[f.perk].short)}</small>` : ''}</figcaption></figure>`;
    }).join('')}</div>`, { size: 'l', closable: true });
}

export function openContract(id) {
  const v = S.view;
  const c = v.contracts.find((x) => x.id === id);
  const d = CONTRACTS[id];
  if (!c) return;
  openDialog('contract', esc(d.name), `
    <p class="lead">${esc(d.desc)} Le premier qui y arrive empoche ${d.pts} points.</p>
    <table class="list">${v.players.map((p, i) => { const [a, b, ok] = c.progress[i]; return `<tr><th scope="row">${esc(p.name)}</th><td class="num">${c.by === i ? 'Contrat rempli' : c.by != null ? '' : ok ? `${a} sur ${b}` : 'Ne peut plus le remplir'}</td></tr>`; }).join('')}</table>`,
  { size: 's', closable: true });
}

/** Fiche d'un joueur : ses bottes, ce qu'elles arrêtent, et ce qui le gêne en ce moment. */
export function openPlayer(i) {
  const p = S.view.players[i];
  const family = p.status.code === 'blocked' && Object.values(FAMILIES).find((f) => f.hazard === p.status.hazard);
  const facts = [
    family ? `Connexion coupée : ${N(family.hazard)}. Il faut ${N(family.remedy)}${S.view.config.reconnect || family.remedy === 'allow' || p.safeties.some((s) => s.type === 'root') ? '' : ', puis un ALLOW'}.`
      : p.status.code === 'waiting' ? 'Connexion fermée : il faut un ALLOW pour l’ouvrir.' : 'Connexion ouverte.',
    p.limited && `Débit bridé par Throttle : ${THROTTLE_MAX} bytes par tour au maximum, jusqu’à l’Upgrade.`,
    p.vpn && 'Sous VPN : personne ne peut le viser jusqu’à son prochain tour.',
    p.captcha && 'Un Captcha l’attend à son prochain tour.',
  ].filter(Boolean);
  openDialog('player', esc(p.name), `
    <p class="lead">${facts.map(esc).join(' ')}</p>
    <table class="list guards"><thead><tr><th scope="col">Botte</th><th scope="col">Arrête</th></tr></thead><tbody>${types('safety').map((t) => {
      const own = p.safeties.find((s) => s.type === t);
      return `<tr class="${own ? 'on' : ''}"><th scope="row"><div><span class="sig">${emblemSVG(t)}</span><span>${esc(N(t))}<small>${own ? (own.cf ? 'Posée en Hotfix' : 'Posée') : 'Pas posée'}</small></span></div></th><td>${esc(stoppedBy(t))}</td></tr>`;
    }).join('')}</tbody></table>
    <p class="fine-print">${plural(p.total, 'byte')} sur ${S.view.goal}, ${plural(p.handCount, 'carte')} en main.${p.file ? ` Son fichier : ${fileName(FILES[p.file])}. S’il arrive entier, avantage à la manche suivante : ${esc(perkShort(p.file))}.` : ''}</p>`,
  { size: 's', closable: true });
}

// ------------------------------------------------------------------ panneau latéral : le journal système

let open = false;
export const logOpen = () => open;

const LOG_ICON = { system: 'chip', event: 'warning', hotline: 'phone', contract: 'trophy', extension: 'bolt', reshuffle: 'cards', comment: 'chat', captcha: 'eye', payload: 'folder' };

export function renderLog() {
  const el = $('#drawer');
  el.hidden = !open;
  $('#btnLog').setAttribute('aria-pressed', open);
  if (!open || !S.view) return;
  const key = String(S.view.log.at(-1)?.seq);
  if (el.dataset.k === key) return;
  if (!el.firstChild) {
    el.innerHTML = `<button class="sheet-x" aria-label="Fermer">${ICONS.x}</button><h2>Journal système</h2><ol class="log"></ol>`; // la croix reste en place : un clic en cours n'est pas perdu
    el.firstChild.onclick = () => toggleLog(false);
  }
  // On suit la dernière ligne, sauf si le joueur est remonté lire le début.
  const list = $('.log', el);
  const top = el.dataset.k && list.scrollTop + list.clientHeight < list.scrollHeight - 24 ? list.scrollTop : null;
  el.dataset.k = key;
  list.innerHTML = S.view.log.map((l) => {
    const icon = (l.card && emblemSVG(l.card)) || ICONS[LOG_ICON[l.kind]] || '';
    return `<li class="k-${l.kind}"><span class="sig">${icon}</span><span>${esc(l.text)}</span></li>`;
  }).join('');
  list.scrollTop = top ?? list.scrollHeight;
}

export function toggleLog(on = !open) {
  open = on;
  $('#drawer').dataset.k = '';
  renderLog();
}
