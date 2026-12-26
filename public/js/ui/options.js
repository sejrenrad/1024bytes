// Options de partie : définitions, formules et formulaire (partagé entre le solo et les salons).

import { $, $$, esc, plural, radioKeys } from './dom.js';
import { sfx } from '../audio.js';
import { ICONS } from '../art/icons.js';

export const OPTION_DEFS = [
  ['bonding', 'Agrégation', 'Deux cartes Transfert identiques partent ensemble, dans le même tour.'],
  ['contracts', 'Contrats', 'Deux objectifs publics par manche. Le premier qui en remplit un empoche les points.'],
  ['events', 'Événements réseau', 'Tous les 5 à 8 tours de table, un incident touche tout le monde.'],
  ['hotline', 'Hotline', 'Connexion coupée ? Laissez une carte au hasard au support. S’il décroche, il vous dépanne. <span class="nowrap">Peut-être.</span>'],
  ['payloads', 'Fichiers', 'Chacun envoie un fichier. L’envoyer en entier donne un avantage à la manche suivante.'],
  ['hacker', 'Cartes Hack', '22 cartes de plus : Proxy, VPN, Phishing, Captcha, Fork…'],
  ['commentary', 'Commentateur', 'Une voix off commente les temps forts dans le journal système.'],
  ['copilot', 'Conseils', 'Le bouton Conseil propose un coup et l’explique.'],
];
export const DEFAULT_OPTS = { bonding: true, contracts: true, events: true, hotline: true, payloads: true, hacker: false, commentary: true, copilot: true };

const RULE_KEYS = ['bonding', 'contracts', 'events', 'hotline', 'payloads', 'hacker'];
const rules = (on, hacker) => Object.fromEntries(RULE_KEYS.map((k) => [k, k === 'hacker' ? hacker : on]));
export const PRESETS = {
  stable: { name: 'Stable', desc: 'Les règles du Mille Bornes, rien d’autre.', cards: 106, opts: rules(false, false) },
  beta: { name: 'Bêta', desc: 'Agrégations, contrats, fichiers, événements réseau et hotline.', cards: 106, opts: rules(true, false) },
  nightly: { name: 'Nightly', desc: 'Toute la Bêta, plus les 22 cartes Hack.', cards: 128, opts: rules(true, true) },
};
export const presetOf = (opts) => Object.keys(PRESETS).find((id) => RULE_KEYS.every((k) => !!opts[k] === PRESETS[id].opts[k])) || null;

export const LENGTHS = [[0, 'Éclair', '1 manche'], [2500, 'Courte', '2\u00a0500 pts'], [5000, 'Longue', '5\u00a0000 pts']];
export const TARGETS = [[0, 'Auto'], [512, '512'], [768, '768'], [1024, '1024']];
export const TIMERS = [[0, 'Sans'], [30, '30 s'], [60, '60 s'], [90, '90 s']];
export const PACES = [[1.5, 'Posé'], [1, 'Normal'], [0.6, 'Rapide']];

export const autoTarget = (players) => (players <= 3 ? 1024 : 768);

export function seg(el, options, value, onChange, { disabled = false, label = '' } = {}) {
  el.classList.add('seg');
  el.setAttribute('role', 'radiogroup');
  if (label) el.setAttribute('aria-label', label);
  el.innerHTML = options.map(([v, name, sub]) =>
    `<button type="button" role="radio" aria-checked="${v === value}" ${disabled ? 'disabled' : ''}>${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('');
  $$('button', el).forEach((b, i) => { b.onclick = () => { sfx('select'); onChange(options[i][0]); }; });
  radioKeys(el);
}

/**
 * Formulaire des règles : formule, durée, puis réglages fins repliés.
 * @param {HTMLElement} root
 * @param {object} s réglages courants (options + targetScore, target…)
 * @param {{onChange:(patch:object)=>void, disabled?:boolean, players:number, extra?:{label:string, options:any[], value:any, onChange:Function}[], open?:boolean, onToggle?:Function}} o
 */
export function rulesForm(root, s, { onChange, disabled = false, players, extra = [], open = false, onToggle }) {
  const preset = presetOf(s);
  const target = s.target || autoTarget(players);
  root.innerHTML = `
    <h2>Règles</h2>
    <div class="presets" role="radiogroup" aria-label="Règles de la partie">${Object.entries(PRESETS).map(([id, p]) => `
      <button type="button" class="preset preset-${id}" role="radio" aria-checked="${preset === id}" data-preset="${id}" ${disabled ? 'disabled' : ''}>
        <b>${p.name}</b><span>${p.desc}</span><small>${p.cards} cartes</small>
      </button>`).join('')}</div>
    <h2>Durée</h2>
    <div data-seg="targetScore"></div>
    <details class="fine" ${open ? 'open' : ''}>
      <summary>${ICONS.sliders}<span>Régler dans le détail${preset ? '' : ' (règles personnalisées)'}</span>${ICONS.chevron}</summary>
      <div class="fine-body">
        <div class="switches">${OPTION_DEFS.map(([k, name, desc]) =>
          `<button type="button" class="switch" role="switch" aria-checked="${!!s[k]}" data-k="${k}" ${disabled ? 'disabled' : ''}><b>${name}</b><small>${desc}</small><i></i></button>`).join('')}</div>
        <div class="field"><span>Bytes à transférer</span><div data-seg="target"></div>
          <small>${s.target ? `Objectif fixé à ${target} bytes.` : `À ${players} joueurs : ${target} bytes${target < 1024 ? ', avec un Overclocking possible jusqu’à 1024' : ''}.`}</small></div>
        ${extra.map((x, i) => `<div class="field"><span>${x.label}</span><div data-extra="${i}"></div></div>`).join('')}
      </div>
    </details>`;
  seg($('[data-seg="targetScore"]', root), LENGTHS, s.targetScore, (v) => onChange({ targetScore: v }), { disabled, label: 'Durée' });
  seg($('[data-seg="target"]', root), TARGETS, s.target, (v) => onChange({ target: v }), { disabled, label: 'Bytes à transférer' });
  extra.forEach((x, i) => seg($(`[data-extra="${i}"]`, root), x.options, x.value, x.onChange, { disabled: disabled && !x.personal, label: x.label }));
  $$('[data-preset]', root).forEach((b) => { b.onclick = () => { sfx('select'); onChange({ ...PRESETS[b.dataset.preset].opts }); }; });
  radioKeys($('.presets', root));
  $$('.switch', root).forEach((b) => { b.onclick = () => { sfx('select'); onChange({ [b.dataset.k]: !s[b.dataset.k] }); }; });
  $('details', root).ontoggle = (e) => onToggle?.(e.target.open);
}

export const summary = (s, players) => {
  const p = PRESETS[presetOf(s)];
  const len = LENGTHS.find(([v]) => v === s.targetScore) || LENGTHS[2];
  return `${plural(players, 'joueur')}, ${p ? `version ${p.name}` : 'règles personnalisées'}, ${s.target || autoTarget(players)} bytes, ${len[2]}`;
};
