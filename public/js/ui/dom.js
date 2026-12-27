// Petits utilitaires partagés par toute l'interface.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Nom de fichier : il se coupe après un trait bas plutôt qu'au milieu d'un mot. */
export const escFile = (name) => esc(name).replace(/_/g, '_<wbr>');

/**
 * Écrit un contenu seulement s'il change. Un bouton réécrit entre l'appui et le relâchement perd son clic :
 * c'est ce qui arrive quand le premier clic donne aussi le focus à la page.
 */
export const setHTML = (el, html) => { if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } };

/** Redessine un bloc sans faire perdre sa place au clavier : même position, sinon même action. */
export function keepFocus(root, draw) {
  const a = document.activeElement;
  const path = [];
  if (a !== root && root.contains(a)) for (let n = a; n !== root; n = n.parentElement) path.unshift([...n.parentElement.children].indexOf(n));
  draw();
  if (!path.length) return;
  const same = path.reduce((n, i) => n?.children[i], root);
  const next = same?.tagName === a.tagName && !same.disabled ? same : a.dataset.act && $(`[data-act="${a.dataset.act}"]:not(:disabled)`, root);
  if (next) next.focus({ preventScroll: true });
}

/** Boutons radio : une seule étape à la tabulation, puis les flèches changent de choix. */
export function radioKeys(group) {
  const radios = $$('[role="radio"]', group);
  const on = radios.find((b) => b.getAttribute('aria-checked') === 'true') || radios[0];
  radios.forEach((b) => { b.tabIndex = b === on ? 0 : -1; });
  group.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const i = radios.indexOf(e.target);
    if (!step || i < 0) return;
    e.preventDefault();
    const next = radios[(i + step + radios.length) % radios.length];
    next.focus();
    next.click();
  };
}

/**
 * Un clic ou une touche de trop, juste après un changement d'écran, ne doit pas tomber sur le bouton qui
 * vient d'apparaître sous le doigt. Une touche a droit à plus d'attente : on martèle vite la barre d'espace.
 */
const quiet = { click: 0, key: 0 };
export function shield(click = 350, key = click) {
  const now = performance.now();
  Object.assign(quiet, { click: now + click, key: now + key });
}
addEventListener('click', (e) => {
  if (!e.isTrusted || performance.now() >= (e.detail ? quiet.click : quiet.key)) return; // detail vaut 0 pour un clic fait au clavier
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const canHover = matchMedia('(hover: hover)').matches;

/** Nombre à la française : 2 500. */
export const fmt = (n) => Number(n).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
export const plural = (n, word, many = `${word}s`) => `${fmt(n)}\u00a0${n > 1 ? many : word}`;

/** Stockage local, au même format que la version 1 (clés « 1024.… »). */
export const store = {
  get(k, d = null) { try { const v = localStorage.getItem(`1024.${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`1024.${k}`, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};

export function toast(message, kind = '') {
  const box = $('#toasts');
  // Un dialogue modal passe au-dessus de la page : le message doit le suivre pour rester visible.
  const host = $('dialog[open]') || document.body;
  if (box.parentElement !== host) host.append(box);
  placeToasts();
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  box.append(el);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 3200 + message.length * 18);
}

/** Pendant la partie, un message ne couvre jamais la main : au-dessus du panneau, ou sur l'écran LCD quand les lignes sont trop basses (téléphone). */
export function placeToasts() {
  const box = $('#toasts');
  const table = currentScreen() === 'game' && box.parentElement === document.body;
  const small = table && matchMedia('(max-width: 700px), (max-height: 480px)').matches;
  box.style.top = small ? `${$('.topbar').getBoundingClientRect().bottom + 8}px` : '';
  box.style.bottom = small ? 'auto' : table ? `${innerHeight - $('#console').getBoundingClientRect().top + 8}px` : '';
}

/** Affiche un écran : home, setup ou game. */
export function showScreen(name) {
  if (name !== currentScreen()) shield();
  $$('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${name}`));
  document.body.dataset.screen = name;
}
export const currentScreen = () => document.body.dataset.screen || 'home';
