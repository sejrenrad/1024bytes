// Règles, galerie de cartes, collection de fichiers, aide-mémoire et journal système.

import { $, $$, esc, escFile, plural, canHover } from './dom.js';
import { openDialog } from './dialog.js';
import { CARD_TYPES, FAMILIES, CATEGORY_LABEL, TARGET, THROTTLE_MAX, MAX_256 } from '../cards.js';
import { SCORING, HOTLINE, HAND_SIZE, MAX_RESHUFFLES } from '../engine.js';
import { CONTRACTS } from '../contracts.js';
import { EVENTS } from '../events.js';
import { FILES, PERKS } from '../files.js';
import { ICONS } from '../art/icons.js';
import { emblemSVG } from '../art/emblems.js';
import { cardSVG } from '../art/card-art.js';
import { pixelSVG, getCollection } from '../payload.js';
import { sfx } from '../audio.js';
import { cardEffect } from './dash.js';
import { S } from './state.js';

const N = (t) => CARD_TYPES[t].name;
const types = (cat) => Object.keys(CARD_TYPES).filter((t) => CARD_TYPES[t].cat === cat);
const count = (cat) => types(cat).reduce((s, t) => s + CARD_TYPES[t].count, 0);

const families = () => `<table class="families"><thead><tr><th scope="col">Attaque</th><th scope="col">Parade</th><th scope="col">Botte</th></tr></thead><tbody>${Object.values(FAMILIES).map((f) =>
  `<tr>${['hazard', 'remedy', 'safety'].map((k) => `<td><div><span class="sig">${emblemSVG(f[k])}</span><span><b>${esc(N(f[k]))}</b><small>${esc(CARD_TYPES[f[k]].sub)}</small></span></div></td>`).join('')}</tr>`).join('')}</tbody></table>`;

const gallery = (cat) => `<div class="gallery">${types(cat).map((t) => `<figure><div>${cardSVG(t)}</div><figcaption><b>${esc(N(t))}</b><span>${esc(cardEffect(t))}</span><small>${plural(CARD_TYPES[t].count, 'exemplaire')}. ${esc(CARD_TYPES[t].flavor)}</small></figcaption></figure>`).join('')}</div>`;

/** Nom de fichier qui peut se couper après un tiret bas plutôt qu'en plein milieu d'un mot. */
const fileName = (f) => escFile(f.name);
const pct = (x) => `${Math.round(x * 100)} %`;

const TABS = {
  play: ['Jouer', () => `
    <p class="lead">Transférez exactement ${TARGET} bytes avant les autres. À quatre joueurs, l’objectif descend à 768.</p>
    <ol class="steps">
      <li><b>Piochez une carte.</b> Puis jouez-en une, ou jetez-en une. Vous pouvez aussi passer si vous avez ${HAND_SIZE} cartes ou moins.</li>
      <li><b>Ouvrez la connexion avec un ALLOW.</b> Sans lui, le pare-feu refuse toutes vos cartes Transfert.</li>
      <li><b>Envoyez vos Transferts</b> de 16 à 256 bytes. On ne dépasse jamais l’objectif, et la Fibre est limitée à ${MAX_256} cartes par manche.</li>
      <li><b>Attaquez ceux qui sont connectés.</b> La victime doit jouer la parade, puis un nouvel ALLOW.</li>
    </ol>
    ${families()}
    <h3>Throttle</h3><p>Il ne coupe pas la connexion de sa cible, il la bride : ${THROTTLE_MAX} bytes par tour au maximum, jusqu’à l’Upgrade.</p>
    <h3>Bottes et Hotfix</h3><p>Une botte immunise pour toute la manche, rapporte ${SCORING.safety} points et vous fait rejouer. Gardez-la en main : si l’on vous attaque avec la carte qu’elle contre, elle part toute seule. C’est le Hotfix, ${SCORING.coupFourre} points de plus, et la main est à vous.</p>
    <h3>Fin de manche</h3><p>La manche s’arrête quand un joueur atteint l’objectif, ou quand il ne reste plus rien à jouer. La corbeille se recycle ${MAX_RESHUFFLES} fois en pioche.</p>
    <p class="credit">D’après le Mille Bornes d’Edmond Dujardin (1954). Aucun câble n’a été maltraité pendant le développement, sauf par la pelleteuse.</p>`],
  cards: ['Cartes', () => ['distance', 'hazard', 'remedy', 'safety', 'hack'].map((cat) => `<h3>${CATEGORY_LABEL[cat]}s, ${count(cat)} cartes${cat === 'hack' ? ' en option' : ''}</h3>${gallery(cat)}`).join('')],
  extra: ['Règles en plus', () => `
    <p class="lead">Chacune s’active ou se coupe avant la partie, dans « Régler dans le détail ».</p>
    <h3>Agrégation</h3><p>Deux cartes Transfert identiques, sauf la Fibre, peuvent partir ensemble dans le même tour. Le total compte pour le Throttle : deux 16 passent, deux 32 non.</p>
    <h3>Contrats</h3><p>Deux contrats sont affichés en haut de la table à chaque manche. Le premier joueur qui en remplit un empoche ses points.</p>
    <table class="list">${Object.values(CONTRACTS).map((c) => `<tr><th scope="row">${esc(c.name)}</th><td>${esc(c.desc)}</td><td class="num">+${c.pts}</td></tr>`).join('')}</table>
    <h3>Événements réseau</h3><p>Le premier incident tombe après 3 ou 4 tours de table, les suivants tous les 5 à 8.</p>
    <table class="list">${Object.values(EVENTS).map((e) => `<tr><th scope="row">${esc(e.name)}</th><td>${esc(e.desc)}</td></tr>`).join('')}</table>
    <h3>Hotline</h3><p>Quand votre connexion est coupée, vous pouvez appeler le support au lieu de jouer. Vous y laissez une carte au hasard, jamais une botte. Dans ${pct(HOTLINE.answer)} des cas quelqu’un décroche et vous en donne une autre, qui est la bonne ${Math.round(HOTLINE.competent * 10)} fois sur 10.</p>
    <h3>Fichiers</h3><p>Chaque joueur envoie un fichier dont l’image se charge au fil du transfert. L’envoyer en entier donne un avantage à la manche suivante.</p>
    <table class="list">${Object.entries(PERKS).map(([k, p]) => `<tr><th scope="row">${esc(p.short)}</th><td>${esc(p.desc)}<small>${Object.values(FILES).filter((f) => f.perk === k).map(fileName).join(', ')}</small></td></tr>`).join('')}</table>
    <h3>Overclocking</h3><p>C’est l’allonge du 1000 bornes : quand l’objectif est réduit, celui qui l’atteint peut encaisser ou relancer jusqu’à ${TARGET} pour toute la table.</p>`],
  score: ['Points', () => `
    <table class="list score">${[
      ['Chaque byte transféré', 1], ['Chaque botte posée', SCORING.safety], ['Les quatre bottes', SCORING.allSafeties], ['Chaque Hotfix', SCORING.coupFourre],
      ['Chaque contrat rempli', '100 ou 150'], ['Transfert terminé', SCORING.tripCompleted],
    ].map(([l, n]) => `<tr><th scope="row">${l}</th><td class="num">+${n}</td></tr>`).join('')}</table>
    <h3>En plus, pour celui qui termine son transfert</h3>
    <table class="list score">${[
      ['Sans aucune carte Fibre', SCORING.safeTrip], ['Pioche épuisée', SCORING.delayedAction], ['Tous les adversaires à zéro', SCORING.shutout], ['Après un Overclocking', SCORING.extension],
    ].map(([l, n]) => `<tr><th scope="row">${l}</th><td class="num">+${n}</td></tr>`).join('')}</table>
    <p>Le match s’arrête à la fin de la manche où un joueur atteint le score choisi.</p>`],
  keys: ['Commandes', () => `
    <ul class="tips">
      <li>Touchez une carte, puis choisissez l’action dans le panneau.</li>
      <li>Ou glissez-la : sur votre ligne, sur celle d’un adversaire ou dans la corbeille.</li>
      <li>Deux petits coups sur une carte la jouent tout de suite, si sa cible est évidente.</li>
      <li>Glissez une carte dans la main pour la ranger ailleurs.</li>
      <li>Touchez les scores, en haut, pour le détail du match et des contrats.</li>
    </ul>
    ${canHover ? `<table class="list keys-list">${[
      ['Espace', 'Piocher'], ['1 à 9', 'Choisir une carte'], ['Entrée', 'Jouer la carte choisie'], ['Suppr', 'Jeter la carte choisie'], ['Échap', 'Annuler le choix'],
      ['C', 'Demander un conseil'], ['P', 'Passer'], ['Maj + ← →', 'Déplacer la carte choisie'], ['T', 'Trier la main'], ['H', 'Ouvrir l’aide-mémoire'], ['J', 'Ouvrir le journal système'],
    ].map(([k, l]) => `<tr><th scope="row"><kbd>${k}</kbd></th><td>${l}</td></tr>`).join('')}</table>` : ''}`],
};

export function openRules(tab = 'play') {
  const el = openDialog('rules', 'Règles et cartes', `
    <div class="tabs" role="tablist">${Object.entries(TABS).map(([k, [label]]) => `<button role="tab" data-tab="${k}">${label}</button>`).join('')}</div>
    <div class="rules" role="tabpanel" tabindex="-1"></div>`, { size: 'l', closable: true });
  const show = (k) => {
    $$('[data-tab]', el).forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === k));
    $('.rules', el).innerHTML = TABS[k][1]();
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

// ------------------------------------------------------------------ panneau latéral : aide-mémoire et journal

let drawer = null;

const LOG_ICON = { system: 'chip', event: 'warning', hotline: 'phone', contract: 'trophy', extension: 'bolt', reshuffle: 'cards', comment: 'chat', captcha: 'eye', payload: 'folder' };

function drawerHTML() {
  if (drawer === 'cheat') {
    const hack = S.view?.config.hacker;
    return `<h2>Aide-mémoire</h2>${families()}
      ${hack ? `<table class="list">${types('hack').map((t) => `<tr><th scope="row">${esc(N(t))}</th><td>${esc(CARD_TYPES[t].effect)}</td></tr>`).join('')}</table>` : '<p>Une botte gardée en main contre l’attaque de sa ligne : c’est le Hotfix.</p>'}`;
  }
  return `<h2>Journal système</h2><ol class="log">${S.view.log.map((l) => {
    const icon = (l.card && emblemSVG(l.card)) || ICONS[LOG_ICON[l.kind]] || '';
    return `<li class="k-${l.kind}"><span class="sig">${icon}</span><span>${esc(l.text)}</span></li>`;
  }).join('')}</ol>`;
}

export function renderDrawer() {
  const el = $('#drawer');
  el.hidden = !drawer;
  $('#btnCheat').setAttribute('aria-pressed', drawer === 'cheat');
  $('#btnLog').setAttribute('aria-pressed', drawer === 'log');
  if (!drawer || !S.view) return;
  const key = drawer === 'log' ? `log${S.view.log.at(-1)?.seq}` : `cheat${S.view.config.hacker}`;
  if (el.dataset.k === key) return;
  const old = $('.log', el);
  // On suit la dernière ligne, sauf si le joueur est remonté lire le début.
  const top = el.dataset.k && old && old.scrollTop + old.clientHeight < old.scrollHeight - 24 ? old.scrollTop : null;
  el.dataset.k = key;
  el.setAttribute('aria-label', drawer === 'log' ? 'Journal système' : 'Aide-mémoire');
  if (!el.firstChild) {
    el.innerHTML = `<button class="sheet-x" aria-label="Fermer">${ICONS.x}</button>`;
    el.firstChild.onclick = () => toggleDrawer(null);
  }
  while (el.children.length > 1) el.lastChild.remove(); // la croix reste en place : un clic en cours n'est pas perdu
  el.firstChild.insertAdjacentHTML('afterend', drawerHTML());
  const list = $('.log', el);
  if (list) list.scrollTop = top ?? list.scrollHeight;
}

export function toggleDrawer(which) {
  drawer = drawer === which ? null : which;
  $('#drawer').dataset.k = '';
  renderDrawer();
}
export const drawerOpen = () => drawer;
