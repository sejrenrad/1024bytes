// La carte mère : les pistes et les vias du fond. Le dessin sert de masque, pour que la page choisisse
// les couleurs du vernis et du cuivre.

const W = 1600;
const H = 900;
const r1 = (v) => Math.round(v * 10) / 10;

/** Polyligne parallèle à `pts`, décalée de `d` : les pistes d'un bus gardent leur écart dans les coudes. */
function offset(pts, d) {
  const normal = ([x0, y0], [x1, y1]) => { const l = Math.hypot(x1 - x0, y1 - y0); return [-(y1 - y0) / l, (x1 - x0) / l]; };
  return pts.map((p, i) => {
    const a = i > 0 ? normal(pts[i - 1], p) : null;
    const b = i < pts.length - 1 ? normal(p, pts[i + 1]) : null;
    if (!a || !b) { const n = a || b; return [p[0] + n[0] * d, p[1] + n[1] * d]; }
    const m = [a[0] + b[0], a[1] + b[1]];
    const s = (2 * d) / (m[0] ** 2 + m[1] ** 2);
    return [p[0] + m[0] * s, p[1] + m[1] * s];
  });
}

/** Bus de `n` pistes le long d'un tracé. `ends` : un via au départ ('a'), à l'arrivée ('b'), ou aux deux. */
function run(pts, n, pitch = 9, ends = 'ab') {
  let d = '';
  let vias = '';
  for (let k = 0; k < n; k++) {
    const line = offset(pts, (k - (n - 1) / 2) * pitch);
    d += `M${line.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L')}`;
    if (ends.includes('a')) vias += via(...line[0]);
    if (ends.includes('b')) vias += via(...line[line.length - 1]);
  }
  return [d, vias];
}
const via = (x, y) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="3.4" fill="none" stroke="#000" stroke-width="2.6"/>`;

const RUNS = [
  [[[-10, 74], [180, 74], [236, 130], [236, 260], [300, 324], [470, 324]], 6],
  [[[60, -10], [60, 30], [120, 90], [330, 90], [388, 32], [388, -10]], 4, 9, ''],
  [[[520, 40], [640, 40], [720, 120], [980, 120], [1060, 200], [1060, 360]], 5],
  [[[1180, -10], [1180, 70], [1250, 140], [1610, 140]], 8, 9, ''],
  [[[840, -10], [840, 34], [876, 70], [1080, 70]], 3, 9, 'b'],
  [[[1420, 210], [1420, 330], [1340, 410], [1120, 410], [1060, 470], [1060, 620]], 5],
  [[[-10, 440], [120, 440], [200, 520], [200, 700], [270, 770], [560, 770]], 7, 9, 'b'],
  [[[330, 380], [330, 470], [400, 540], [620, 540], [700, 460], [860, 460]], 4],
  [[[560, 640], [700, 640], [760, 700], [760, 910]], 6, 9, 'a'],
  [[[900, 560], [900, 680], [990, 770], [1240, 770], [1310, 700], [1610, 700]], 6, 9, 'a'],
  [[[1200, 520], [1320, 520], [1390, 590], [1610, 590]], 3, 9, 'a'],
  [[[60, 560], [60, 720], [130, 790], [130, 910]], 3, 9, 'a'],
  [[[1100, 910], [1100, 860], [1150, 810], [1470, 810], [1520, 860], [1520, 910]], 4, 9, ''],
  [[[540, 210], [540, 260], [590, 310], [800, 310], [850, 260], [930, 260]], 3],
];

const SPECKS = [[150, 200], [182, 214], [166, 236], [470, 150], [496, 168], [700, 220], [1130, 260], [1160, 282], [1300, 260], [1530, 470], [1500, 494], [420, 640], [446, 662], [660, 830], [690, 850], [980, 300], [1230, 640], [310, 860], [340, 846], [1420, 760], [820, 610], [30, 330], [54, 350]];

let copper = null;

/** Pose le cuivre dans `el`. Ses couleurs viennent de la feuille de style. */
export function mountBoard(el) {
  if (!copper) {
    const drawn = RUNS.map((a) => run(...a));
    const art = `<path d="${drawn.map((a) => a[0]).join('')}" fill="none" stroke="#000" stroke-width="3" stroke-linejoin="round"/>${drawn.map((a) => a[1]).join('')}${SPECKS.map((s) => via(...s)).join('')}`;
    copper = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${art}</svg>`)}")`;
  }
  el.innerHTML = '<i></i>';
  el.firstChild.style.webkitMaskImage = copper;
  el.firstChild.style.maskImage = copper;
}
