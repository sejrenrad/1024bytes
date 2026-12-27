// L'écran LCD de la carte mère : police matricielle 5×7, accents compris, et rétroéclairage qui donne le ton.

// Colonnes de la police 5×7 classique, bit de poids faible en haut.
const FONT = {
  '!': '5f', '"': '07 00 07', '#': '14 7f 14 7f 14', '%': '23 13 08 64 62', '&': '36 49 56 20 50', "'": '05 03',
  '(': '1c 22 41', ')': '41 22 1c', '*': '14 08 3e 08 14', '+': '08 08 3e 08 08', ',': '50 30', '-': '08 08 08 08',
  '.': '60 60', '/': '20 10 08 04 02', 0: '3e 51 49 45 3e', 1: '42 7f 40', 2: '42 61 51 49 46', 3: '21 41 45 4b 31',
  4: '18 14 12 7f 10', 5: '27 45 45 45 39', 6: '3c 4a 49 49 30', 7: '01 71 09 05 03', 8: '36 49 49 49 36',
  9: '06 49 49 29 1e', ':': '36 36', ';': '56 36', '<': '08 14 22 41', '=': '14 14 14 14', '>': '41 22 14 08',
  '?': '02 01 51 09 06', '@': '32 49 79 41 3e', A: '7e 11 11 11 7e', B: '7f 49 49 49 36', C: '3e 41 41 41 22',
  D: '7f 41 41 22 1c', E: '7f 49 49 49 41', F: '7f 09 09 09 01', G: '3e 41 49 49 7a', H: '7f 08 08 08 7f',
  I: '41 7f 41', J: '20 40 41 3f 01', K: '7f 08 14 22 41', L: '7f 40 40 40 40', M: '7f 02 0c 02 7f',
  N: '7f 04 08 10 7f', O: '3e 41 41 41 3e', P: '7f 09 09 09 06', Q: '3e 41 51 21 5e', R: '7f 09 19 29 46',
  S: '46 49 49 49 31', T: '01 01 7f 01 01', U: '3f 40 40 40 3f', V: '1f 20 40 20 1f', W: '3f 40 38 40 3f',
  X: '63 14 08 14 63', Y: '07 08 70 08 07', Z: '61 51 49 45 43', '«': '08 14 2a 14 22', '»': '22 14 2a 14 08',
  '→': '08 08 2a 1c 08', '_': '40 40 40 40', '’': '05 03', '…': '40 00 40 00 40', '–': '08 08 08 08', '°': '02 05 02',
};
const GLYPHS = Object.fromEntries(Object.entries(FONT).map(([k, v]) => [k, v.split(' ').map((h) => parseInt(h, 16))]));

// Accents : points [colonne, ligne] au-dessus (−2, −1) ou au-dessous (7, 8) de la lettre.
const ACCENTS = {
  '\u0301': [[3, -2], [2, -1]], '\u0300': [[1, -2], [2, -1]], '\u0302': [[2, -2], [1, -1], [3, -1]],
  '\u0308': [[1, -1], [3, -1]], '\u0327': [[2, 7], [1, 8]], '\u0303': [[1, -1], [2, -2], [3, -1]],
};

/** Pixels allumés d'une ligne de texte : { dots: [[x, y]…], width }. La ligne 0 est le haut des capitales. */
export function lcdText(str) {
  const dots = [];
  let x = 0;
  for (const ch of String(str).toUpperCase()) {
    if (ch === ' ') { x += 3; continue; }
    const [base, ...marks] = ch.normalize('NFD');
    const cols = GLYPHS[ch] || GLYPHS[base] || GLYPHS['?'];
    cols.forEach((bits, cx) => { for (let y = 0; y < 7; y++) if (bits & (1 << y)) dots.push([x + cx, y]); });
    const shift = cols.length === 3 ? -1 : 0;
    marks.forEach((m) => (ACCENTS[m] || []).forEach(([ax, ay]) => dots.push([x + ax + shift, ay])));
    x += cols.length + 1;
  }
  return { dots, width: Math.max(0, x - 1) };
}

// ------------------------------------------------------------------ écran animé (canvas)

const ROWS = 24;
const TIGHT = 21;  // le même texte sans marge en haut ni en bas
const COLS = 118;  // largeur minimale : de quoi écrire une vingtaine de lettres
const FLAT = 11;   // sur un écran d'une seule ligne : une capitale, son accent et sa cédille

// Un rétroéclairage par ton : fond, pixel allumé, pixel éteint.
export const TONES = {
  info: ['#1a4fd6', '#f2f8ff', 'rgb(255 255 255 / .07)'],
  good: ['#b4dc4a', '#1a2a08', 'rgb(20 40 0 / .07)'],
  wait: ['#ffb52e', '#2b1a00', 'rgb(60 30 0 / .07)'],
  alert: ['#d62f22', '#fff6ee', 'rgb(255 255 255 / .08)'],
};

export class LcdPanel {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.lines = ['', ''];
    this.tone = 'info';
    this.reveal = 1;
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  /** Affiche deux lignes au plus. `tone` : une clé de TONES. */
  show(lines, tone = 'info', animate = true) {
    const next = [lines[0] || '', lines[1] || ''];
    if (next.join('\n') === this.lines.join('\n') && tone === this.tone) return;
    this.lines = next;
    this.tone = tone;
    cancelAnimationFrame(this.raf);
    if (!animate) { this.reveal = 1; this.draw(); return; }
    const t0 = performance.now();
    const tick = (t) => {
      this.reveal = Math.min(1, (t - t0) / 260);
      this.draw();
      if (this.reveal < 1) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw() {
    const { canvas } = this;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext('2d');
    let texts = this.lines.filter(Boolean);
    const flat = h < 32;
    // Écran étroit : une trame plus fine, pour que les messages tiennent en entier.
    let rows = Math.max(ROWS, Math.min(38, Math.ceil((COLS * canvas.height) / canvas.width)));
    let step = Math.max(1, Math.floor(canvas.height / rows)); // pixels entiers : une trame parfaitement régulière
    // Écran bas : si se passer des marges donne des lettres plus grandes, on s'en passe.
    const larger = Math.floor(canvas.height / TIGHT);
    if (!flat && larger > step && canvas.width / larger >= COLS) { step = larger; rows = Math.floor(canvas.height / step); }
    if (flat) {
      // Les deux lignes bout à bout, ou la seconde seule si elles deviendraient trop petites.
      const scale = (text) => Math.floor(Math.min(canvas.height / FLAT, canvas.width / (lcdText(text).width + 4)));
      const both = texts.join(' / ');
      texts = [scale(both) >= 1.4 * dpr ? both : texts.at(-1) || ''];
      step = Math.max(1, scale(texts[0]));
      rows = Math.floor(canvas.height / step);
    }
    const cols = Math.floor(canvas.width / step);
    const x0 = Math.floor((canvas.width - cols * step) / 2);
    const y0 = Math.floor((canvas.height - rows * step) / 2);
    const pad = Math.max(0, Math.floor((rows - ROWS) / 2));
    const [top, lead] = rows < ROWS ? [2, Math.min(12, rows - 11)] : [3, 12]; // haut des capitales, puis interligne
    const lit = new Set();
    const single = texts.length === 1;
    texts.forEach((line, k) => {
      let { dots, width } = lcdText(line);
      // Trop long pour l'écran : on coupe proprement, avec des points de suspension.
      for (let cut = line; width > cols - 2 && cut.length > 1;) {
        cut = cut.slice(0, -1);
        ({ dots, width } = lcdText(`${cut.trimEnd()}…`));
      }
      const left = Math.floor((cols - width) / 2);
      const topY = flat ? Math.floor((rows - 7) / 2) : pad + (single ? Math.round((rows - pad * 2 - 6) / 2) : top + k * lead);
      dots.forEach(([dx, dy]) => lit.add((left + dx) + (topY + dy) * 1000));
    });
    const [back, on, off] = TONES[this.tone] || TONES.info;
    const wipe = cols * this.reveal;
    const gap = step > 3 ? Math.max(1, Math.round(step * 0.14)) : 0;
    const dot = (c, rw) => g.fillRect(x0 + c * step, y0 + rw * step, step - gap, step - gap);
    g.fillStyle = back;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = off;
    for (let rw = 0; rw < rows; rw++) for (let c = 0; c < cols; c++) dot(c, rw);
    g.fillStyle = on;
    lit.forEach((k) => { const c = k % 1000; if (c <= wipe) dot(c, Math.floor(k / 1000)); });
  }
}
