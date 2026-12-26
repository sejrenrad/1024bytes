// Le logo : une matrice de 64 × 16 diodes, soit 1024, qui affiche « 1024 ». Et la puce du jeu, pour les petites tailles.

import { C } from './palette.js';
import { rect, line, text } from './draw.js';

const COLS = 64;
const ROWS = 16;
// Chaque chiffre est fait de barres [colonne, ligne, largeur, hauteur] sur 14 lignes.
const DIGITS = [
  [1, [[0, 2, 4, 3], [4, 0, 4, 14]]],
  [11, [[2, 0, 12, 3], [2, 11, 12, 3], [0, 1, 4, 12], [12, 1, 4, 12], [7, 6, 2, 2]]],
  [29, [[1, 0, 14, 3], [12, 1, 4, 7], [1, 5, 14, 4], [0, 6, 4, 6], [0, 11, 16, 3]]],
  [47, [[0, 0, 4, 9], [0, 6, 16, 4], [10, 0, 4, 14]]],
];
const LIT = new Set(DIGITS.flatMap(([x0, bars]) => bars.flatMap(([x, y, w, h]) => [...Array(w * h)].map((_, k) => (x0 + x + (k % w)) + (1 + y + Math.floor(k / w)) * COLS))));

/** Allume la matrice colonne par colonne dans `box`, et la redessine quand sa largeur change. */
export function mountLogo(box, animate = true) {
  const canvas = document.createElement('canvas');
  box.replaceChildren(canvas);
  const g = canvas.getContext('2d');
  let shown = animate ? 0 : COLS;
  const draw = () => {
    const css = getComputedStyle(box);
    const w = box.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    if (w <= 0) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const px = Math.max(2, Math.floor((w * dpr) / COLS));
    const gap = Math.max(1, Math.round(px * 0.15));
    canvas.width = px * COLS - gap;
    canvas.height = px * ROWS - gap;
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    for (let k = 0; k < COLS * ROWS; k++) {
      const c = k % COLS;
      g.fillStyle = c >= shown || !LIT.has(k) ? '#2a323a' : shown < COLS && c > shown - 4 ? '#fff' : C.orange;
      g.fillRect(c * px, Math.floor(k / COLS) * px, px - gap, px - gap);
    }
  };
  new ResizeObserver(draw).observe(box);
  if (!animate) return;
  const t0 = performance.now();
  const tick = (t) => {
    const next = Math.min(COLS, Math.max(0, Math.round(((t - t0 - 150) / 900) * COLS)));
    if (next !== shown) { shown = next; draw(); }
    if (shown < COLS) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** La puce « 10 24 », lisible à 24 pixels. */
export const chipSVG = () => `<svg viewBox="0 0 64 64" aria-hidden="true">${line('M4 16H60M4 32H60M4 48H60M16 4V60M32 4V60M48 4V60', C.steel, 6, 'style="stroke-linecap:butt"')}${rect(8, 8, 48, 48, '#303a44', 7)}${text(32, 31, 24, '10', { fill: '#fff', weight: 1000 })}${text(32, 51, 24, '24', { fill: C.orange, weight: 1000 })}</svg>`;
