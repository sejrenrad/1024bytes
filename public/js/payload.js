// Payloads côté client : vignettes pixel art qui se chargent ligne par ligne,
// fenêtre d'exécution en fin d'upload, collection « Mes téléchargements ».

import { FILES, PERKS } from './files.js';
import { melody, sfx } from './audio.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
      if (ch !== '.') out += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${silhouette ? '#2a3654' : f.pal[ch]}"/>`;
      x += n;
    }
  });
  cache.set(key, out);
  return out;
}

/**
 * Vignette du fichier, révélée à `progress` (0 → 1) comme une image qui se charge sur un modem 56k.
 */
export function pixelSVG(id, progress = 1, { silhouette = false } = {}) {
  if (!FILES[id]) return '';
  const rows = Math.max(0, Math.min(16, Math.floor(progress * 16)));
  let mask = '';
  if (rows < 16) {
    mask = `<rect x="0" y="${rows}" width="16" height="${16 - rows}" fill="#0a0e18"/>`;
    // ligne en cours de chargement : un peu de bruit
    let noise = '';
    for (let x = 0; x < 16; x += 2) noise += `<rect x="${x + ((x * 7 + rows) % 2)}" y="${rows}" width="1" height="1" fill="#39d98a" opacity="${0.25 + ((x * 13 + rows * 5) % 7) / 10}"/>`;
    mask += noise;
  }
  return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${pixels(id, silhouette)}${mask}</svg>`;
}

export function fileTitle(id) {
  const f = FILES[id];
  if (!f) return '';
  return `${f.name} (${f.rarity}) — si l’upload se termine : ${PERKS[f.perk].desc}`;
}

export function perkShort(id) {
  return FILES[id] ? PERKS[FILES[id].perk].short : '';
}

// ------------------------------------------------------------------ collection

export function getCollection() {
  try { return JSON.parse(localStorage.getItem('1024.collection')) || {}; } catch { return {}; }
}

export function addToCollection(id) {
  const c = getCollection();
  const isNew = !c[id];
  c[id] = (c[id] || 0) + 1;
  try { localStorage.setItem('1024.collection', JSON.stringify(c)); } catch { /* ignore */ }
  return isNew;
}

export function collectionHTML() {
  const c = getCollection();
  const ids = Object.keys(FILES);
  const got = ids.filter((id) => c[id]).length;
  return `<p class="lead">Chaque upload terminé ajoute son fichier ici. <b>${got}/${ids.length}</b> fichiers récupérés.</p>
    <div class="coll">${ids.map((id) => {
      const f = FILES[id];
      const has = !!c[id];
      return `<div class="coll-item ${has ? '' : 'locked'} r-${f.rarity === 'légendaire' ? 'leg' : f.rarity}">
        <div class="coll-px">${pixelSVG(id, 1, { silhouette: !has })}</div>
        <b>${has ? esc(f.name) : '?????.???'}</b>
        <span class="rar">${f.rarity}${has && c[id] > 1 ? ` · ×${c[id]}` : ''}</span>
        <span class="perk">${has ? esc(PERKS[f.perk].desc) : 'Terminez un upload pour le découvrir.'}</span>
      </div>`;
    }).join('')}</div>`;
}

// ------------------------------------------------------------------ exécution

/**
 * Fenêtre rétro « le fichier s'exécute ». Se ferme au clic ou après quelques secondes.
 * @returns {Promise<void>}
 */
export function openFileWindow({ id, ownerName, isMe, nextRound, isNew }) {
  const f = FILES[id];
  return new Promise((resolve) => {
    const back = document.createElement('div');
    back.className = 'exec-back';
    back.innerHTML = `
      <div class="exec-win fx-${f.fx}" role="dialog" aria-modal="true" aria-label="${esc(f.name)}">
        <div class="exec-title"><span>C:\\DOWNLOADS\\${esc(f.name)} — ${esc(f.app)}</span><i></i><i></i><i class="x"></i></div>
        <div class="exec-body">
          <pre class="exec-boot">&gt; ${isMe ? 'Upload terminé' : `${esc(ownerName)} a terminé son upload`} (100%)\n&gt; exec ${esc(f.name)}…</pre>
          <div class="exec-px">${pixelSVG(id, 1)}</div>
          <p class="exec-cap">« ${esc(f.caption)} »</p>
          <div class="exec-meta">
            <span class="rar r-${f.rarity === 'légendaire' ? 'leg' : f.rarity}">${f.rarity}</span>
            ${isMe && isNew ? '<span class="new">NOUVEAU dans vos téléchargements !</span>' : ''}
          </div>
          ${nextRound ? `<div class="exec-perk"><b>Effet à la prochaine manche</b> pour ${isMe ? 'vous' : esc(ownerName)} : ${esc(PERKS[f.perk].desc)}</div>` : ''}
          <button class="btn btn-primary" data-close>OK</button>
        </div>
      </div>`;
    document.body.append(back);
    if (f.fx === 'glitch') document.body.classList.add('infected');
    melody(f.melody, f.fx === 'glitch' ? 'sawtooth' : 'square');
    if (f.fx !== 'glitch') setTimeout(() => sfx('win'), f.melody.length * 150 + 100);
    let done = false;
    const close = () => {
      if (done) return;
      done = true;
      document.body.classList.remove('infected');
      back.classList.add('closing');
      setTimeout(() => { back.remove(); resolve(); }, 220);
    };
    back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close], .x')) close(); });
    const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { document.removeEventListener('keydown', onKey); close(); } };
    document.addEventListener('keydown', onKey);
    setTimeout(close, 12000);
    back.querySelector('[data-close]').focus();
  });
}
