// Emblèmes : chaque carte a sa puce, reconnaissable partout (main, table, règles, journal).
// Un boîtier carré à pattes, à la couleur de la famille, et un pictogramme au trait.

import { C, MASKS } from './palette.js';
import { CARD_TYPES } from '../cards.js';
import { line, rect, circ, shape, text } from './draw.js';

const SHIELD = 'M0 -12L10 -8.4V-1C10 5.6 5.8 10 0 12.4C-5.8 10 -10 5.6 -10 -1V-8.4Z';
const BOLT = 'M2.6 -12.4L-7.4 1.8H-1L-3 12.4L7.4 -2.6H0.8Z';

// Pictogrammes dans un carré de ±12. `a` : trait, `b` : fond.
const PICTO = {
  deny: (a, b) => shape(SHIELD, a) + line('M-3.8 -4L3.8 3.6M3.8 -4L-3.8 3.6', b, 3.4),
  allow: (a, b) => shape(SHIELD, a) + line('M-4.6 -0.4L-1.2 3.2L4.8 -3.6', b, 3.4),
  throttle: (a) => line('M-11 -9.6H11', a, 3.4) + text(0, 11, 20, '32', { fill: a, weight: 900 }),
  upgrade: (a) => line('M-9 0.6L0 -8.4L9 0.6M-9 10.4L0 1.4L9 10.4', a, 4),
  blackout: (a, b) => shape(BOLT, a) + line('M-11 -9.6L11 10', b, 6.4) + line('M-11 -9.6L11 10', a, 3),
  generator: (a) => shape(BOLT, a),
  ups: (a) => rect(-12, -7.6, 21, 15.2, 'none', 3, `stroke="${a}" stroke-width="2.8"`) + rect(10.6, -3.2, 2.8, 6.4, a, 1.2) + [0, 1, 2].map((k) => rect(-8.4 + k * 5, -4, 3.6, 8, a, 0.8)).join(''),
  crash: (a) => circ(-6.6, -4.8, 2.5, a) + circ(-6.6, 5, 2.5, a) + line('M7 -10.6C0.4 -5 0.4 5 7 10.6', a, 3.6),
  backup: (a) => line('M-7.4 -6.6A10 10 0 1 1 -9.8 1.8', a, 3.4) + shape('M-12.6 -11.6V-1.8H-2.8Z', a) + line('M0.6 -4.4V1L4.4 3.4', a, 2.8),
  standby: (a, b) => rect(-12, -11.4, 24, 9.6, a, 2.4) + rect(-12, 1.8, 24, 9.6, a, 2.4) + circ(-7, -6.6, 1.8, b) + circ(-7, 6.6, 1.8, b) + line('M-1 -6.6H7M-1 6.6H7', b, 2),
  digger: (a) => line('M-12.4 0H-6L-3 -4.6M12.4 0H6L3 4.6', a, 4) + line('M-1.6 -10.4V-7.6M3.6 -9.8L2.4 -7.4M1.6 10.4V7.6M-3.6 9.8L-2.4 7.4', a, 2.4),
  splice: (a, b) => line('M-13 0H13', a, 4) + rect(-7, -6.6, 14, 13.2, a, 3.4) + line('M-3.4 0.2L-0.8 2.8L3.8 -2.4', b, 2.6),
  mesh: (a) => line('M-9 7L0 -8L9 7Z', a, 2.8) + circ(-9, 7, 4, a) + circ(9, 7, 4, a) + circ(0, -8, 4, a),
  root: (a) => line('M-2.6 -11L-5 11M5 -11L2.6 11M-10.4 -4.4H10.8M-10.8 4.4H10.4', a, 3.2),
  ctrlz: (a) => line('M-7.6 -2.6H2.6A6.4 6.4 0 0 1 2.6 10.2H-4', a, 3.4) + shape('M-13 -2.6L-4.8 -9.6V4.4Z', a),
  proxy: (a) => line('M-9.6 -11.4V11.4', a, 3.6) + line('M11.6 -6.6H0A5.6 5.6 0 0 0 0 5.8H4', a, 3.2) + shape('M12.4 5.8L4.6 -0.6V12.2Z', a),
  vpn: (a, b) => line('M-5.6 -2V-5.4A5.6 5.6 0 0 1 5.6 -5.4V-2', a, 3.2) + rect(-9.4, -2.6, 18.8, 14.4, a, 3) + circ(0, 3.4, 2.4, b) + line('M0 4.4V7.6', b, 2.4),
  update: (a) => line('M0 -11.4V3', a, 3.6) + shape('M0 8.4L-7.8 -0.4H7.8Z', a) + line('M-10.4 11.4H10.4', a, 3.2),
  phishing: (a) => line('M4 -12V4.4A6.2 6.2 0 0 1 -8.4 4.4V1.6', a, 3.4) + shape('M-13 4L-8.6 -4.6L-3.8 3Z', a) + circ(4, -11, 2.6, a),
  ddos: (a) => circ(0, 0, 4, a) + [0, 60, 120, 180, 240, 300].map((r) => `<g transform="rotate(${r})">${line('M0 -13V-8', a, 2.8)}</g>`).join('') + [30, 90, 150, 210, 270, 330].map((r) => `<g transform="rotate(${r})">${circ(0, -11, 1.5, a)}</g>`).join(''),
  captcha: (a) => rect(-10.6, -8.6, 18.6, 18.6, 'none', 3.4, `stroke="${a}" stroke-width="3"`) + line('M-5.4 0.4L-1.4 4.6L10.4 -9.6', a, 3.6),
  fork: (a) => line('M-7.4 -6V-3.4C-7.4 1 7.4 1 7.4 -3.4V-6M0 0.6V6', a, 2.8) + circ(-7.4, -8.4, 3.4, a) + circ(7.4, -8.4, 3.4, a) + circ(0, 9, 3.4, a),
  loss: (a) => line('M-10 -10H10V10H-10Z', a, 2.8, 'stroke-dasharray="5 4.6"') + line('M-3.4 -3.4L3.4 3.4M3.4 -3.4L-3.4 3.4', a, 3),
  open: (a) => line('M-13 0H-6.6M13 0H6.6', a, 3.4) + rect(-7.4, -5.6, 14.8, 11.2, a, 2.6),
  closed: (a) => line('M-13 0H-9.4M13 0H9.4', a, 3.4) + rect(-10, -5.6, 7.6, 11.2, a, 2) + rect(3.4, -5.6, 6.6, 11.2, a, 2) + line('M-2 -2.6H0.4M-2 2.6H0.4', a, 2.2),
};

const LEGS = [-9.6, 0, 9.6].map((y) => `M-22 ${y}H22`).join('');
const KEYS = { open: 'remedy', closed: 'waiting' };
const FILLS = { ...MASKS, waiting: { base: '#ffb52e', ink: C.ink } };

/** Puce dessinée autour de (0, 0), demi-côté utile de 22. `plain` : boîtier blanc, pour les cartes. */
export function emblem(type, { plain = false } = {}) {
  const mask = FILLS[KEYS[type] || CARD_TYPES[type]?.cat];
  if (!mask || !PICTO[type]) return '';
  const [body, ink] = plain ? ['#fff', mask === MASKS.safety ? mask.ink : mask.deep] : [mask.base, mask.ink];
  return `${line(LEGS, plain ? mask.pad : '#aeb8c1', 3.6, 'style="stroke-linecap:butt"')}${rect(-18, -18, 36, 36, body, 6)}${PICTO[type](ink, body)}`;
}

/** Emblème autonome, prêt à poser dans la page. */
export const emblemSVG = (type, title = '') => {
  const art = emblem(type);
  return art && `<svg viewBox="-23 -23 46 46" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'}>${art}</svg>`;
};
