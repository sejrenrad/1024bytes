// La barre d'octets : une matrice de diodes où chaque diode vaut un byte. Elles s'allument une à une
// quand un transfert arrive. Sur un petit écran, une diode vaut quatre bytes.

const BODY = '#12171c';
const OFF = '#29323a';
const FRESH = '#ffffff';
const MS_PER_BYTE = 5;

/** Géométrie de la matrice pour une largeur donnée, en pixels physiques entiers : aucune diode n'est floue. */
export function gridFor(width, height, goal) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  for (const [rows, bytes] of [[8, 1], [4, 4], [2, 16]]) {
    const cols = goal / (rows * bytes);
    const pitch = Math.min(Math.floor((width * dpr) / cols), Math.floor((height * dpr) / rows));
    if (pitch >= 4 * dpr || rows === 2) {
      const wide = Math.max(pitch, Math.floor((width * dpr) / cols)); // les diodes s'étirent en largeur plutôt que de laisser un vide
      return { rows, bytes, cols, dpr, px: wide, py: Math.max(1, pitch), w: (wide * cols) / dpr, h: (Math.max(1, pitch) * rows) / dpr };
    }
  }
  return null;
}

export class ByteGrid {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    this.canvas = canvas;
    this.segments = [];
    this.lit = 0;
    this.from = 0;
  }

  get total() { return this.segments.reduce((s, x) => s + x.v, 0); }

  /** @param {{v:number,color:string}[]} segments cartes posées, dans l'ordre */
  show(segments, geometry, animate) {
    const before = this.lit;
    this.segments = segments;
    this.g = geometry;
    const to = this.total;
    cancelAnimationFrame(this.raf);
    if (!animate || to === before) { this.lit = to; this.from = to; this.draw(); return; }
    const t0 = performance.now();
    const ms = Math.min(1100, 260 + Math.abs(to - before) * MS_PER_BYTE);
    this.from = before;
    const tick = (t) => {
      const f = Math.min(1, (t - t0) / ms);
      this.lit = Math.round(before + (to - before) * f);
      if (f === 1) this.from = to;
      this.draw();
      if (f < 1) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  draw() {
    const { canvas, g } = this;
    if (!g) return;
    const w = g.px * g.cols;
    const h = g.py * g.rows;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const c = canvas.getContext('2d');
    c.fillStyle = BODY;
    c.fillRect(0, 0, w, h);
    const gap = Math.max(1, Math.round(g.py * 0.16));
    const o = Math.floor(gap / 2);
    const cells = g.rows * g.cols;
    // Une diode à cheval sur deux cartes prend la couleur de la première.
    let seg = 0;
    let end = this.segments[0]?.v ?? 0;
    for (let k = 0; k < cells; k++) {
      const b = k * g.bytes;
      while (b >= end && seg < this.segments.length - 1) end += this.segments[++seg].v;
      const on = b < this.lit;
      c.fillStyle = !on ? OFF : b >= this.from && this.lit - b < 40 ? FRESH : this.segments[seg]?.color || '#3b8cff';
      c.fillRect(Math.floor(k / g.rows) * g.px + o, (k % g.rows) * g.py + o, g.px - gap, g.py - gap);
    }
  }
}
