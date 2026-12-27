// Préparation d'une partie : adversaires et règles en solo, sièges et réglages dans un salon en ligne.

import { $, $$, esc, store, toast, keepFocus } from './dom.js';
import { copyText } from './dialog.js';
import { rulesForm, seg, summary, DEFAULT_OPTS, LENGTHS, TARGETS, PACES, TIMERS } from './options.js';
import { mountBoard } from '../art/board.js';
import { avatarSVG } from '../art/portraits.js';
import { ICONS } from '../art/icons.js';
import { BOT_LEVELS } from '../bot.js';
import { PERSONAS, personaOf, botAvatar } from '../personas.js';
import { sfx } from '../audio.js';
import { openRules } from './help.js';

const NAMES = Object.keys(PERSONAS);
const LEVELS = Object.entries(BOT_LEVELS).map(([k, l]) => [k, l.label, l.hint]);
const oneOf = (list, v, d) => (list.some(([x]) => x === v) ? v : d);

// Réglages du solo, repris de la version 1 quand ils existent.
const saved = store.get('solo', {}) || {};
export const solo = {
  rivals: (Array.isArray(saved.rivals) ? saved.rivals : [{ name: 'HAL 9000', level: saved.levels?.[0] }, { name: 'Clippy', level: saved.levels?.[1] }])
    .filter((r) => PERSONAS[r?.name]).slice(0, 3).map((r) => ({ name: r.name, level: BOT_LEVELS[r.level] ? r.level : 'normal' })),
  targetScore: oneOf(LENGTHS, saved.targetScore, 2500),
  target: oneOf(TARGETS, saved.target, 0),
  pace: oneOf(PACES, saved.pace, 1),
  opts: { ...DEFAULT_OPTS, ...(saved.opts || {}) },
};
if (!solo.rivals.length) solo.rivals.push({ name: 'HAL 9000', level: 'normal' });
const save = () => store.set('solo', solo);
let fineOpen = false;

const frame = (title, main, foot) => `
  <header class="setup-top"><div class="board" aria-hidden="true"></div>
    <button class="round" data-act="back" aria-label="Retour à l’accueil">${ICONS.left}</button><h1>${title}</h1><button class="btn btn-s" data-act="rules">${ICONS.book}Règles</button></header>
  <main class="setup-main"><div class="setup-cols">${main}</div></main>
  <footer class="setup-foot">${foot}</footer>`;

// ------------------------------------------------------------------ solo

export function renderSolo({ onBack, onStart }) {
  const root = $('#setup');
  const again = () => { save(); keepFocus(root, () => renderSolo({ onBack, onStart })); };
  const scroll = $('.setup-main', root)?.scrollTop || 0;
  const full = solo.rivals.length >= 3;
  root.innerHTML = frame('Partie solo', `
    <section class="setup-col">
      <div class="col-head"><h2>Adversaires</h2><button class="btn btn-s" data-act="random">${ICONS.dice}Au hasard</button></div>
      <ul class="rivals">${solo.rivals.map((r, i) => `
        <li class="rival"><span class="face">${avatarSVG(botAvatar(r.name))}</span>
          <span class="who"><b>${esc(r.name)}</b><small>${esc(personaOf(r.name).tag)}</small></span>
          <div data-level="${i}"></div>
          <button class="drop" data-act="remove" data-i="${i}" aria-label="Retirer ${esc(r.name)}" ${solo.rivals.length < 2 ? 'disabled title="Il faut au moins un adversaire"' : ''}>${ICONS.x}</button></li>`).join('')}</ul>
      <p class="col-hint">${full ? 'La table est complète : retirez un adversaire pour en choisir un autre.' : 'Touchez un portrait pour l’inviter à la table.'}</p>
      <div class="roster">${NAMES.map((n) => {
        const on = solo.rivals.some((r) => r.name === n);
        return `<button data-act="toggle" data-name="${esc(n)}" aria-pressed="${on}" ${!on && full ? 'disabled' : ''} title="${esc(personaOf(n).tag)}"><span class="face">${avatarSVG(botAvatar(n))}${on ? `<i>${ICONS.check}</i>` : ''}</span><span>${esc(n)}</span></button>`;
      }).join('')}</div>
    </section>
    <section class="setup-col" id="rulesForm"></section>`,
  `<p>${summary({ ...solo.opts, targetScore: solo.targetScore, target: solo.target }, solo.rivals.length + 1)}</p><button class="btn btn-go btn-lg" data-act="start">Lancer la partie</button>`);
  mountBoard($('.board', root));

  $$('[data-level]', root).forEach((el) => {
    const r = solo.rivals[Number(el.dataset.level)];
    seg(el, LEVELS, r.level, (v) => { r.level = v; again(); }, { label: `Niveau de ${r.name}` });
  });
  rulesForm($('#rulesForm'), { ...solo.opts, targetScore: solo.targetScore, target: solo.target }, {
    players: solo.rivals.length + 1,
    open: fineOpen,
    onToggle: (o) => { fineOpen = o; },
    onChange: (patch) => {
      for (const [k, v] of Object.entries(patch)) if (k in solo.opts) solo.opts[k] = v; else solo[k] = v;
      again();
    },
    extra: [
      { label: 'Rythme des robots', options: PACES, value: solo.pace, onChange: (v) => { solo.pace = v; again(); } },
      { label: 'Pioche', options: [[false, 'Je pioche'], [true, 'Automatique']], value: store.get('autoDraw', false), onChange: (v) => { store.set('autoDraw', v); again(); } },
    ],
  });
  $('.setup-main', root).scrollTop = scroll;

  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'back') { onBack(); return; }
    if (act === 'rules') { openRules(); return; }
    if (act === 'start') { onStart(); return; }
    sfx('select');
    if (act === 'remove') solo.rivals.splice(Number(b.dataset.i), 1);
    if (act === 'toggle') {
      const i = solo.rivals.findIndex((r) => r.name === b.dataset.name);
      if (i < 0) solo.rivals.push({ name: b.dataset.name, level: solo.rivals.at(-1)?.level || 'normal' });
      else if (solo.rivals.length > 1) solo.rivals.splice(i, 1);
      else { toast('Il faut au moins un adversaire.'); return; }
    }
    if (act === 'random') {
      const pool = [...NAMES].sort(() => Math.random() - 0.5);
      solo.rivals.forEach((r, i) => { r.name = pool[i]; });
    }
    again();
  };
}

// ------------------------------------------------------------------ salon en ligne

let shown = null; // code du salon affiché

export function renderLobby(room, youId, { send, onLeave, offline }) {
  const root = $('#setup');
  const scroll = shown === room.code ? $('.setup-main', root)?.scrollTop || 0 : 0; // un nouveau salon s'ouvre sur son code
  shown = room.code;
  const isHost = room.hostId === youId;
  const st = room.settings;
  const link = `${location.origin}${location.pathname}?join=${room.code}`;
  const ready = room.seats.length >= 2;
  const seats = room.seats.map((s) => {
    const host = s.id === room.hostId;
    const state = s.isBot ? personaOf(s.name).tag : s.id === youId ? 'Vous' : s.connected ? (host ? 'Hôte du salon' : 'Prêt') : 'Déconnecté';
    return `<li class="rival ${s.connected ? '' : 'off'}"><span class="face">${avatarSVG(s.avatar)}</span>
      <span class="who"><b>${esc(s.name)}${host ? `<span class="crown" title="Hôte">${ICONS.crown}</span>` : ''}</b><small>${esc(state)}</small></span>
      ${s.isBot ? `<div data-level="${s.id}"></div>` : '<span></span>'}
      ${isHost && !host ? `<button class="drop" data-act="remove" data-seat="${s.id}" aria-label="Retirer ${esc(s.name)}">${ICONS.x}</button>` : '<span></span>'}</li>`;
  });
  for (let i = room.seats.length; i < room.maxSeats; i++) {
    seats.push(`<li class="rival empty">${isHost ? `<button class="btn" data-act="addBot">${ICONS.robot}Ajouter un robot</button><small>ou envoyez le code du salon</small>` : '<small>Place libre</small>'}</li>`);
  }
  root.innerHTML = frame('Salon en ligne', `
    <section class="setup-col">
      <h2>Code du salon</h2>
      <div class="room-code"><b class="code">${room.code}</b>
        <div><button class="btn" data-act="copyLink">${ICONS.link}Copier le lien</button><button class="btn" data-act="copyCode">${ICONS.copy}Copier le code</button></div></div>
      <h2>Joueurs</h2>
      <ul class="rivals">${seats.join('')}</ul>
    </section>
    <section class="setup-col" id="rulesForm"></section>`,
  `${offline ? '<p class="lost">Connexion perdue, nouvelle tentative…</p>' : `<p>${ready ? summary(st, room.seats.length) : 'Il faut au moins 2 joueurs : invitez quelqu’un ou ajoutez un robot.'}</p>`}${isHost
    ? `<button class="btn btn-go btn-lg" data-act="start" ${ready && !offline ? '' : 'disabled'}>Lancer la partie</button>`
    : '<p class="waiting">L’hôte lancera la partie.</p>'}`);
  mountBoard($('.board', root));
  $$('[data-level]', root).forEach((el) => {
    const s = room.seats.find((x) => x.id === el.dataset.level);
    seg(el, LEVELS, s.level, (v) => send({ t: 'setBotLevel', seatId: s.id, level: v }), { disabled: !isHost, label: `Niveau de ${s.name}` });
  });
  rulesForm($('#rulesForm'), st, {
    players: Math.max(2, room.seats.length),
    disabled: !isHost,
    open: fineOpen,
    onToggle: (o) => { fineOpen = o; },
    onChange: (patch) => send({ t: 'settings', settings: { ...st, ...patch } }),
    extra: [{ label: 'Temps par tour', options: TIMERS, value: st.turnTimer, onChange: (v) => send({ t: 'settings', settings: { ...st, turnTimer: v } }) }],
  });
  $('.setup-main', root).scrollTop = scroll;

  root.onclick = (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.dataset.act;
    if (act === 'back') onLeave();
    if (act === 'rules') openRules();
    if (act === 'addBot') send({ t: 'addBot' });
    if (act === 'remove') send({ t: 'removeSeat', seatId: b.dataset.seat });
    if (act === 'start') send({ t: 'start' });
    if (act === 'copyCode') copyText(room.code, 'Code copié.');
    if (act === 'copyLink') copyText(link, 'Lien d’invitation copié.');
  };
}
