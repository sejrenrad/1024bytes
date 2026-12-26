// Outils de dessin SVG partagés par les cartes, les portraits, les emblèmes et la carte mère.

import { C } from './palette.js';

export const n1 = (v) => Math.round(v * 10) / 10;
export const rect = (x, y, w, h, fill, r = 0, extra = '') => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${fill}"${r ? ` rx="${r}"` : ''} ${extra}/>`;
export const circ = (x, y, r, fill, extra = '') => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${fill}" ${extra}/>`;
export const line = (d, stroke, w, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const shape = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;

const SANS = 'font-family="Recursive, sans-serif"';
const MONO = 'font-family="Recursive Mono, monospace"';
export const text = (x, y, size, label, { fill = C.ink, weight = 800, anchor = 'middle', mono = false, extra = '' } = {}) =>
  `<text x="${n1(x)}" y="${n1(y)}" ${mono ? MONO : SANS} font-size="${n1(size)}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}" ${extra}>${label}</text>`;

// Chasse des lettres de Recursive en graisse 900, en centièmes de cadratin (0,60 pour toutes les autres).
const WIDTHS = { 65: 'ADGHNOQUVY', 55: 'EFLsz', 50: 'IJctç', 80: 'Mw', 95: 'W', 40: 'f()', 35: 'ijl.\'’:', 85: 'm', 45: 'r-', 30: ' ' };
const ADVANCE = Object.fromEntries(Object.entries(WIDTHS).flatMap(([w, chars]) => [...chars].map((c) => [c, w / 100])));
/** Largeur d'un mot, en cadratins : sert à régler le corps sans attendre le navigateur. */
export const textWidth = (str) => [...str].reduce((s, c) => s + (ADVANCE[c] ?? 0.6), 0);

/** Touche de clavier vue de face : un socle plus sombre et une face légèrement bombée. */
export const keycap = (x, y, w, h, label, { top = '#f7f8f5', side = '#c3cac9', ink = C.ink, size = h * 0.42, r = 9 } = {}) =>
  `${rect(x, y, w, h, side, r)}${rect(x + w * 0.07, y + h * 0.045, w * 0.86, h * 0.8, top, r * 0.8)}${text(x + w / 2, y + h * 0.445 + size * 0.36, size, label, { fill: ink, weight: 900 })}`;

/** Fenêtre d'interface : barre de titre sombre, corps clair ou sombre. */
export const win = (x, y, w, h, { body = '#f7f8f5', bar = C.slate, r = 9 } = {}) =>
  `${rect(x, y, w, h, body, r)}${shape(`M${x} ${y + 18}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${y + 18}Z`, bar)}${[0, 1, 2].map((k) => circ(x + 12 + k * 11, y + 9.4, 3, '#fff', `opacity="${[1, 0.65, 0.4][k]}"`)).join('')}`;
