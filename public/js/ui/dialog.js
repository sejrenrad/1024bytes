// Fenêtres modales : l'élément <dialog> du navigateur gère le focus, Échap et le fond.

import { $, toast } from './dom.js';
import { ICONS } from '../art/icons.js';

let current = null;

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
  el.addEventListener('cancel', (e) => { e.preventDefault(); if (dismissable) closeDialog(); });
  el.addEventListener('click', (e) => {
    if (dismissable && (e.target === el || e.target.closest('[data-close]'))) closeDialog();
  });
  document.body.append(el);
  current = { kind, el, onClose };
  el.showModal();
  ($('[autofocus]', el) || $('.btn-go', el) || $('.sheet-body button, .sheet-body input', el) || $('.sheet-x', el))?.focus({ preventScroll: true });
  $('.sheet-body', el).scrollTop = 0; // showModal() fait défiler jusqu'au premier bouton, parfois tout en bas
  return el;
}

export function closeDialog() {
  if (!current) return;
  const { el, onClose } = current;
  current = null;
  const toasts = $('#toasts', el);
  if (toasts) document.body.append(toasts);
  el.close();
  el.remove();
  onClose?.();
}

export async function copyText(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast(text); }
}
