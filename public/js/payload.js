// Les fichiers côté client : vignettes pixel art qui se chargent ligne par ligne, et collection du joueur.

import { FILES, PERKS } from './files.js';

const cache = new Map();

/** Pixels de l'image en <rect> fusionnés par ligne et par couleur. */
function pixels(id, silhouette = false) {
  const key = `${id}:${silhouette}`;
  if (cache.has(key)) return cache.get(key);
  const f = FILES[id];
  let out = '';
  f.px.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let n = 1;
      while (x + n < row.length && row[x + n] === ch) n++;
      if (ch !== '.') out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${silhouette ? '#b4bdc6' : f.pal[ch]}"/>`;
      x += n;
    }
  });
  cache.set(key, out);
  return out;
}

/** Vignette du fichier, révélée à `progress` (0 à 1) comme une image qui se charge sur un modem 56k. */
export function pixelSVG(id, progress = 1, { silhouette = false } = {}) {
  if (!FILES[id]) return '';
  const rows = Math.max(0, Math.min(16, Math.floor(progress * 16)));
  let mask = '';
  if (rows < 16) {
    mask = `<rect y="${rows}" width="16" height="${16 - rows}" fill="#e4e8ec"/>`;
    // Ligne en cours de chargement : un peu de bruit.
    for (let x = 0; x < 16; x += 2) mask += `<rect x="${x + ((x * 7 + rows) % 2)}" y="${rows}" width="1" height="1" fill="#1b50b8" opacity="${0.25 + ((x * 13 + rows * 5) % 7) / 10}"/>`;
  }
  return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${pixels(id, silhouette)}${mask}</svg>`;
}

const PAGE = 'M5 0H34L48 14V57A5 5 0 0 1 43 62H5A5 5 0 0 1 0 57V5A5 5 0 0 1 5 0Z';
/** Le fichier en cours d'envoi : une page au coin plié, son image en cours de chargement et son extension. */
export function docSVG(id, progress = 1) {
  const ext = FILES[id]?.name.split('.').pop() || 'bin';
  const art = FILES[id] ? pixelSVG(id, progress).replace('<svg ', '<svg x="7" y="13" width="34" height="34" ')
    : [0, 1, 2, 3].map((k) => `<rect x="8" y="${19 + k * 8}" width="${[32, 24, 29, 16][k]}" height="4" rx="2" fill="#b4bdc6"/>`).join('');
  return `<svg viewBox="0 0 48 62" aria-hidden="true"><path d="${PAGE}" fill="#fff"/><path d="M34 0L48 14H38A4 4 0 0 1 34 10Z" fill="#b9c4ce"/>${art}<text x="24" y="58" font-family="Recursive, sans-serif" font-size="10.5" font-weight="800" text-anchor="middle" fill="#3a4550">.${ext}</text></svg>`;
}

/** Avantage donné par un fichier envoyé, en quelques mots. */
export const perkShort = (id) => (FILES[id] ? PERKS[FILES[id].perk].short : '');

// ------------------------------------------------------------------ collection

/** Fichiers envoyés : { id: nombre de fois }. Ce qui n'y ressemble pas est ignoré. */
export function getCollection() {
  try {
    const c = JSON.parse(localStorage.getItem('1024.collection')) || {};
    return Object.fromEntries(Object.entries(c).filter(([id, n]) => FILES[id] && n > 0));
  } catch { return {}; }
}

/** Ajoute un fichier envoyé à la collection. Renvoie true si c'est la première fois. */
export function addToCollection(id) {
  const c = getCollection();
  const isNew = !c[id];
  c[id] = (c[id] || 0) + 1;
  try { localStorage.setItem('1024.collection', JSON.stringify(c)); } catch { /* stockage indisponible */ }
  return isNew;
}
