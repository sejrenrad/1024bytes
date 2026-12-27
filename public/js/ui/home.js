// Accueil : le logo, le poste du joueur, le menu et quelques cartes enfichées.

import { $, esc, fmt, store, toast, setHTML, reducedMotion } from './dom.js';
import { mountBoard } from '../art/board.js';
import { mountLogo, chipSVG } from '../art/logo.js';
import { MACHINES, machineOf, machineSVG } from '../art/machines.js';
import { cardSVG } from '../art/card-art.js';
import { ICONS } from '../art/icons.js';
import { getCollection } from '../payload.js';
import { FILES } from '../files.js';
import { savedGame } from '../session.js';
import { sfx, unlock } from '../audio.js';

const FUN_NAMES = ['root', 'admin', 'guest', 'neo', 'n00b', 'sysop', 'kevin', 'ada', 'linus', 'grace', 'turing'];
const SHOWCASE = ['d256', 'crash', 'allow', 'root', 'phishing', 'd16', 'blackout', 'backup', 'ups', 'vpn', 'd128'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const given = store.get('name');
export const profile = {
  name: typeof given === 'string' && given ? given.slice(0, 16) : `${pick(FUN_NAMES)}${Math.floor(Math.random() * 90 + 10)}`,
  avatar: /^user[0-7]$/.test(store.get('avatar')) ? store.get('avatar') : `user${Math.floor(Math.random() * MACHINES.length)}`,
};
// Le nom et la machine tirés au sort restent les mêmes d'une visite à l'autre.
store.set('name', profile.name);
store.set('avatar', profile.avatar);

const listed = (names) => esc(names.join(', ').replace(/, ([^,]*)$/, ' et $1'));
let room = null; // salon à rejoindre d'un geste : { code, mine, info }

function renderMachine(animate) {
  const el = $('#machine');
  const { name, tag } = machineOf(profile.avatar);
  el.innerHTML = machineSVG(profile.avatar);
  $('#machineName').textContent = name;
  $('#machineTag').textContent = tag;
  if (!animate) return;
  el.classList.remove('swap');
  void el.offsetWidth;
  el.classList.add('swap');
}

function changeMachine(step) {
  profile.avatar = `user${(Number(profile.avatar.slice(4)) + step + MACHINES.length) % MACHINES.length}`;
  store.set('avatar', profile.avatar);
  sfx('card');
  renderMachine(true);
}

/** Remet l'accueil à jour : fichiers téléchargés et partie solo à reprendre. */
export function refreshHome() {
  const n = Object.keys(getCollection()).length;
  setHTML($('#btnColl'), `${ICONS.folder}<span>Fichiers <span class="num">${n}/${Object.keys(FILES).length}</span></span>`);
  const g = savedGame();
  const resume = $('#btnResume');
  const solo = $('#btnSolo');
  resume.hidden = !g;
  resume.className = `menu-key ${room ? '' : 'menu-key-go'}`;
  if (g) {
    const best = g.state.players[0].score;
    const against = `contre ${listed(g.bots.map((b) => b.name))}`;
    setHTML(resume, g.state.phase === 'matchOver' ? `<b>Voir le podium</b><small>Match terminé ${against}</small>`
      : `<b>Reprendre la partie</b><small>Manche ${g.state.round} ${against}${best ? `, ${fmt(best)} pts` : ''}</small>`);
  }
  solo.className = `menu-key ${g || room ? '' : 'menu-key-go'}`;
  setHTML(solo, g ? `<b>Nouvelle partie solo</b><small>${g.state.phase === 'matchOver' ? 'Contre 1 à 3 robots' : 'Remplace la partie en cours'}</small>` : '<b>Jouer en solo</b><small>Contre 1 à 3 robots</small>');
  const join = $('#btnRoom');
  join.hidden = !room;
  if (room) {
    const others = room.info.players.filter((n) => (room.mine ? n !== profile.name : n !== room.info.host));
    const at = `Salon ${esc(room.code)}${others.length ? `, avec ${listed(others)}` : ''}`;
    setHTML(join, room.mine ? `<b>${room.info.open ? 'Revenir au salon' : 'Reprendre la partie en ligne'}</b><small>${at}</small>` : `<b>Rejoindre ${esc(room.info.host)}</b><small>${at}</small>`);
  }
}

/**
 * Propose un salon en premier bouton : celui d'un lien d'invitation, ou la partie en ligne qu'un onglet fermé a interrompue.
 * @param {string|null} code
 * @param {boolean} mine vrai si l'on y a déjà sa place
 */
export async function offerRoom(code, mine) {
  room = null;
  if (code && location.protocol !== 'file:') {
    try {
      const info = await (await fetch(`salon/${encodeURIComponent(code)}`)).json();
      if (info && (mine || (info.open && info.host))) room = { code: info.code, mine, info };
      else if (!mine) {
        if (info) $('#joinCode').value = info.code; // celui qui y jouait déjà retrouve sa place avec ce code
        toast(info ? `La partie de ${info.host || 'ce salon'} a déjà commencé. Vous y jouiez ? « Rejoindre » vous rend votre place.` : 'Ce salon n’existe plus : demandez un nouveau lien.', 'err');
      }
    } catch { /* site sans serveur, ou réseau coupé */ }
  }
  refreshHome();
}

/** @param {{onSolo:Function, onResume:Function, onCreate:Function, onJoin:(code:string)=>void, onRules:Function, onCollection:Function}} actions */
export function initHome(actions) {
  mountBoard($('#homeBoard'));
  mountLogo($('#logo'), !reducedMotion);
  $('#brandChip').innerHTML = chipSVG();
  $('#showcase').innerHTML = SHOWCASE.map((t, k) => `<span style="--k:${k}">${cardSVG(t)}</span>`).join('');
  $('#machPrev').innerHTML = ICONS.left;
  $('#machNext').innerHTML = ICONS.right;
  $('#btnRules').innerHTML = `${ICONS.book}<span>Règles</span>`;
  $('#lnkPrint').innerHTML = `${ICONS.printer}<span>Imprimer</span>`;
  $('#joinForm button').innerHTML = ICONS.right;
  refreshHome();
  renderMachine(false);

  const name = $('#nameInput');
  name.value = profile.name;
  name.oninput = () => { profile.name = name.value.trim().slice(0, 16) || 'Anonyme'; store.set('name', profile.name); };
  name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
  $('#machPrev').onclick = () => changeMachine(-1);
  $('#machNext').onclick = () => changeMachine(1);

  $('#btnResume').onclick = () => { unlock(); sfx('select'); actions.onResume(); };
  $('#btnSolo').onclick = () => { unlock(); sfx('select'); actions.onSolo(); };
  $('#btnRoom').onclick = () => { unlock(); sfx('select'); actions.onJoin(room.code); };
  $('#btnCreate').onclick = () => { unlock(); actions.onCreate(); };
  $('#btnRules').onclick = () => actions.onRules();
  $('#btnColl').onclick = () => actions.onCollection();
  const code = $('#joinCode');
  code.oninput = () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); };
  $('#joinForm').onsubmit = (e) => {
    e.preventDefault();
    unlock();
    if (code.value.length !== 4) { toast('Le code d’un salon compte 4 caractères.', 'err'); code.focus(); return; }
    actions.onJoin(code.value);
  };
  window.addEventListener('focus', refreshHome);
}
