// Fenêtres modales : l'élément <dialog> du navigateur gère le focus, Échap et le fond.

import { $, shield, toast, placeToasts } from './dom.js';
import { ICONS } from '../art/icons.js';

let current = null;
let onChange = () => {};
/** Prévient à chaque ouverture (nom de la fenêtre) et fermeture (null). */
export const watchDialogs = (fn) => { onChange = fn; };

/** @returns {{kind:string, el:HTMLDialogElement}|null} */
export const currentDialog = () => current;

/**
 * @param {string} kind identifiant de la fenêtre
 * @param {string} title titre, affiché dans la barre de la fenêtre (HTML déjà échappé)
 * @param {string} body contenu
 * @param {{size?:'s'|'m'|'l', dismissable?:boolean, closable?:boolean, onClose?:Function}} [o] closable : une croix dans la barre de titre
 */
export function openDialog(kind, title, body, { size = 'm', dismissable = true, closable = false, onClose } = {}) {
  closeDialog();
  const el = document.createElement('dialog');
  el.className = `sheet sheet-${size} sheet-${kind}`;
  el.setAttribute('aria-labelledby', 'sheetTitle');
  el.innerHTML = `<header class="sheet-bar"><h2 id="sheetTitle">${title}</h2>${closable ? `<button class="sheet-x" data-close aria-label="Fermer">${ICONS.x}</button>` : ''}</header><div class="sheet-body">${body}</div>`;
  if (!dismissable) el.setAttribute('closedby', 'none');
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (dismissable) closeDialog(); });
  // Échap martelé ferme la fenêtre malgré tout dans certains navigateurs : celle qui attend une réponse revient aussitôt.
  el.addEventListener('close', () => { if (current?.el !== el) return; if (dismissable) closeDialog(); else el.showModal(); });
  el.addEventListener('click', (e) => {
    if (dismissable && (e.target === el || e.target.closest('[data-close]'))) closeDialog();
  });
  $('.sheet-bar', el).after($('#netStatus')); // une fenêtre cache la barre du haut, où se lit l'état de la connexion
  document.body.append(el);
  current = { kind, el, onClose };
  el.showModal();
  if (!dismissable) shield(350, 1200); // elle s'ouvre toute seule : on était peut-être en train de cliquer
  onChange(kind);
  ($('[autofocus]', el) || $('.btn-go', el) || $('.sheet-body button, .sheet-body input', el) || $('.sheet-x', el))?.focus({ preventScroll: true });
  $('.sheet-body', el).scrollTop = 0; // showModal() fait défiler jusqu'au premier bouton, parfois tout en bas
  return el;
}

export function closeDialog() {
  if (!current) return;
  const { el, onClose } = current;
  current = null;
  const toasts = $('#toasts', el);
  if (toasts) { document.body.append(toasts); placeToasts(); }
  $('.top-actions').prepend($('#netStatus'));
  el.close();
  el.remove();
  onClose?.();
  onChange(null);
}

export async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast(text); }
}
