// Captcha : neuf photos prises dans la vraie vie d'un service informatique.

import { C } from './palette.js';
import { rect, circ, line, shape, text } from './draw.js';

const PICTURES = {
  floppy: (k) => {
    const c = ['#20262c', '#1b50b8', '#bf2430', '#f3b221', '#0c754d'][k % 5];
    return shape('M22 24H72L80 32V80A3 3 0 0 1 77 83H23A3 3 0 0 1 20 80V27A3 3 0 0 1 22 24Z', c) + rect(34, 24, 32, 20, C.steel, 1.5) + rect(54, 27, 7, 14, '#3a4550', 1) + rect(28, 53, 44, 30, '#fbfaf4', 2) + line('M34 62H66M34 69H66M34 76H54', '#a5b0b8', 2.6);
  },
  mouse: (k) => {
    const c = ['#efe6d2', '#e4e9ee', '#303a44'][k % 3];
    const dark = c === '#303a44';
    return line('M50 34C50 18 66 22 66 6', dark ? '#14181c' : '#8d99a5', 3.4) + shape('M50 30C66 30 72 42 72 58C72 76 63 88 50 88C37 88 28 76 28 58C28 42 34 30 50 30Z', c) + shape('M72 58C72 76 63 88 50 88C37 88 28 76 28 58C32 74 40 80 50 80C60 80 68 74 72 58Z', '#000', 'opacity=".13"') + line('M50 31V54M28.5 55C40 59 60 59 71.5 55', dark ? '#5a6672' : '#b1bac0', 2.2) + rect(46.5, 38, 7, 12, C.orange, 3.5);
  },
  cat: (k) => {
    const [c, d] = [['#f2a541', '#c97f1f'], ['#4a5661', '#303a44'], ['#efe6d2', '#cdbf9f']][k % 3];
    return shape('M24 88C20 60 28 48 50 48C72 48 80 60 76 88Z', c) + shape('M27 20L38 30C45 27.5 55 27.5 62 30L73 20L74 46C74 60 64 67 50 67C36 67 26 60 26 46Z', c) + shape('M31 28L37 33L31 40ZM69 28L63 33L69 40Z', '#ffb7c5') + line('M43 32V38M50 31V39M57 32V38', d, 3) + circ(40, 48, 4.6, '#d9f26b') + circ(60, 48, 4.6, '#d9f26b') + rect(39, 44.5, 2, 7, C.ink, 1) + rect(59, 44.5, 2, 7, C.ink, 1) + shape('M47 54H53L50 57.500Z', '#e8607c') + line('M50 57.500C49 61 45 61 44 59M50 57.500C51 61 55 61 56 59', C.ink, 1.6) + line('M36 88V78M50 88V80M64 88V78', d, 3) + line('M76 84C90 84 90 66 82 62', c, 7);
  },
  toaster: (k) => {
    const c = ['#c8d0d8', '#bf2430', '#7fc8bd'][k % 3];
    return rect(30, 22, 18, 26, '#e0a860', 5) + rect(52, 18, 18, 30, '#e0a860', 5) + rect(33, 25, 12, 20, '#f6d9a4', 3) + rect(55, 21, 12, 24, '#f6d9a4', 3) + rect(18, 40, 64, 42, c, 12) + rect(26, 40, 48, 5, '#20262c', 2.5) + shape('M18 68H82V70A12 12 0 0 1 70 82H30A12 12 0 0 1 18 70Z', '#000', 'opacity=".15"') + rect(82, 50, 7, 10, '#20262c', 2) + line('M40 62.500A14 14 0 0 1 60 62.500M44.5 67A8 8 0 0 1 55.5 67', '#fff', 3) + circ(50, 71.5, 2.5, '#fff') + rect(26, 82, 9, 5, '#20262c', 2) + rect(65, 82, 9, 5, '#20262c', 2);
  },
  server: (k) => rect(26, 12, 48, 76, '#20262c', 4) + [0, 1, 2, 3, 4].map((r) => rect(31, 18 + r * 13.2, 38, 10, r === k % 5 ? '#4c5863' : '#36424c', 1.5) + circ(36, 23 + r * 13.2, 1.9, (r + k) % 4 ? C.led : C.ledRed) + circ(41.5, 23 + r * 13.2, 1.9, C.ledAmber) + line(`M48 ${21 + r * 13.2}H65M48 ${25 + r * 13.2}H65`, '#14181c', 1.8)).join('') + rect(26, 86, 48, 4, '#14181c', 1),
  bsod: (k) => rect(40, 74, 20, 10, k % 2 ? '#3a4550' : C.beigeDeep) + rect(30, 82, 40, 6, k % 2 ? '#20262c' : C.beigeDeep, 2) + rect(12, 20, 76, 56, k % 2 ? '#20262c' : C.beige, 6) + rect(18, 26, 64, 42, '#1257d6', 2) + text(33, 46, 21, ':(', { fill: '#fff', weight: 800 }) + line('M26 54H66M26 60H54', '#bcd4ff', 3) + line('M48 36H74M48 42H68', '#bcd4ff', 3),
};
const ROOMS = [['#dfe6ea', '#c79d6b'], ['#f3dcc0', '#8d6e54'], ['#cfe0d4', '#d9c9a8'], ['#d9d2ee', '#9aa4ad'], ['#bfd9e8', '#b98a5e']];

/** Case `k` (0 à 8) du Captcha : même sujet, autre modèle, autre cadrage, autre bureau. */
export function captchaTile(kind, k) {
  const [wall, desk] = ROOMS[(k * 3 + kind.length) % ROOMS.length];
  const s = [1, 0.84, 1.12, 0.92][(k * 5 + 1) % 4];
  const dx = [0, -12, 10, 5, -7][(k * 7) % 5];
  const flip = (k + kind.length) % 2 && kind !== 'bsod' ? 'translate(100 0) scale(-1 1)' : '';
  const tilt = kind === 'floppy' ? `rotate(${[-9, 6, 0, 12][k % 4]} 50 54)` : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${rect(0, 0, 100, 100, wall)}${rect(0, 70, 100, 30, desk)}${rect(0, 70, 100, 3, '#000', 0, 'opacity=".12"')}<g transform="translate(${dx} 4) translate(50 88) scale(${s}) translate(-50 -88) ${flip} ${tilt}">${(PICTURES[kind] || PICTURES.floppy)(k)}</g></svg>`;
}
