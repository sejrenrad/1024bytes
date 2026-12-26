// Captcha, Overclocking, relevé de fin de manche, podium et sortie.

import { $, esc, escFile, fmt, plural } from './dom.js';
import { openDialog, closeDialog } from './dialog.js';
import { TARGET } from '../cards.js';
import { SCORING, CAPTCHA_KINDS } from '../engine.js';
import { FILES, PERKS } from '../files.js';
import { CONTRACTS } from '../contracts.js';
import { EVENTS } from '../events.js';
import { ICONS } from '../art/icons.js';
import { avatarSVG } from '../art/portraits.js';
import { captchaTile } from '../art/captcha.js';
import { pixelSVG, addToCollection } from '../payload.js';
import { melody, sfx } from '../audio.js';
import { S, act } from './state.js';

// ------------------------------------------------------------------ Captcha

export function openCaptcha() {
  const { captcha } = S.view;
  if (!captcha?.tiles) return;
  const picks = new Set();
  const el = openDialog('captcha', 'Êtes-vous un robot ?', `
    <p class="cap-ask">Cochez toutes les images contenant <b>${esc(CAPTCHA_KINDS[captcha.kind])}</b></p>
    <div class="cap-grid">${captcha.tiles.map((kind, i) => `<button class="cap-tile" data-i="${i}" aria-pressed="false" aria-label="Image ${i + 1}">${captchaTile(kind, i)}<i>${ICONS.check}</i></button>`).join('')}</div>
    <div class="sheet-actions"><p class="cap-note">Une erreur, et vous passez votre tour.</p><button class="btn btn-go" data-x="ok" disabled>Valider</button></div>`,
  { size: 's', dismissable: false });
  $('.cap-tile', el).focus({ preventScroll: true });
  el.onclick = (e) => {
    const t = e.target.closest('.cap-tile');
    if (t) {
      const i = Number(t.dataset.i);
      if (picks.has(i)) picks.delete(i); else picks.add(i);
      t.setAttribute('aria-pressed', picks.has(i));
      $('[data-x="ok"]', el).disabled = !picks.size;
      sfx('select');
    }
    if (e.target.closest('[data-x="ok"]')) { closeDialog(); act({ type: 'captcha', picks: [...picks] }); }
  };
}

// ------------------------------------------------------------------ Overclocking (l'« allonge » du Mille Bornes)

export function openExtension() {
  const v = S.view;
  const best = v.players.filter((p) => p.index !== v.you).sort((a, b) => b.total - a.total)[0];
  const el = openDialog('extension', 'Objectif atteint. On overclocke ?', `
    <p class="lead">Vos ${v.goal} bytes sont arrivés. Vous pouvez encaisser maintenant, ou relancer le transfert jusqu’à ${TARGET} bytes pour toute la table.</p>
    <dl class="bet">
      <div><dt>Si vous arrivez à ${TARGET}</dt><dd>+${SCORING.tripCompleted + SCORING.extension} pts</dd></div>
      <div><dt>Si un autre arrive avant</dt><dd>0 pt de prime</dd></div>
    </dl>
    <p class="lead">Il reste ${plural(v.deckCount, 'carte')} dans la pioche. ${esc(best.name)} vous suit avec ${best.total} bytes.</p>
    <div class="sheet-actions"><button class="btn" data-x="extend">Relancer jusqu’à ${TARGET}</button><button class="btn btn-go" data-x="stop">Encaisser +${SCORING.tripCompleted} pts</button></div>`,
  { dismissable: false });
  el.onclick = (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    closeDialog();
    S.session.send({ t: 'extension', extend: b.dataset.x === 'extend' });
  };
}

// ------------------------------------------------------------------ relevé de fin de manche : un listing d'imprimante

const ROWS = [
  ['dist', 'Bytes transférés'], ['safety', 'Bottes posées'], ['all', 'Les quatre bottes'], ['hotfix', 'Hotfix'],
  ['contract', ''], ['trip', 'Transfert terminé'], ['extension', 'Overclocking réussi'], ['nofiber', 'Sans carte Fibre'],
  ['delayed', 'Pioche épuisée'], ['shutout', 'Adversaires à zéro'],
];

function listingHTML(v) {
  const rr = v.roundResult;
  const pts = (row, key) => row.lines.find((l) => l.key === key)?.pts;
  const keys = [];
  for (const [key, label] of ROWS) {
    if (key === 'contract') {
      const ids = [...new Set(rr.rows.flatMap((r) => r.lines.filter((l) => l.key.startsWith('contract:'))).map((l) => `${l.key}|${l.label}`))];
      ids.forEach((s) => keys.push(s.split('|')));
    } else if (rr.rows.some((r) => pts(r, key) != null)) keys.push([key, label]);
  }
  const col = (i) => `${rr.winner === i ? 'won' : ''} ${i === v.you ? 'me' : ''}`;
  const target = v.config.targetScore;
  let line = 0;
  const tr = (cls, head, cells) => `<tr class="${cls}" style="--l:${line++}"><th scope="row">${head}</th>${cells.map((c, i) => `<td class="${col(i)}">${c}</td>`).join('')}</tr>`;
  return `<div class="listing"><table class="num" data-cols="${v.players.length}" style="--cols:${v.players.length}">
    <caption>Relevé, manche ${rr.round}</caption>
    <thead><tr style="--l:${line++}"><th scope="col"><span>Relevé, manche ${rr.round}</span></th>${v.players.map((p, i) => `<th scope="col" class="${col(i)}"><span class="face">${avatarSVG(p.avatar)}</span><span class="nm">${esc(p.name)}</span></th>`).join('')}</tr></thead>
    <tbody>${keys.map(([key, label]) => tr('', key.startsWith('contract') ? `<span class="pre">Contrat : </span>${esc(label.replace(/^Contrat : /, ''))}` : esc(label), rr.rows.map((r) => { const n = pts(r, key); return n == null ? '<span class="nil">0</span>' : `+${fmt(n)}`; }))).join('')
      || tr('', 'Rien transféré', rr.rows.map(() => '<span class="nil">0</span>'))}</tbody>
    <tfoot>${tr('sum', 'Manche', rr.rows.map((r) => fmt(r.sum)))}${tr('total', target > 0 ? `Total sur ${fmt(target)}` : 'Total', rr.rows.map((r) => `${fmt(r.after)}${target > 0 ? `<i class="bar"><i style="--a:${Math.min(1, r.before / target)};--b:${Math.min(1, r.after / target)}"></i></i>` : ''}`))}</tfoot>
  </table></div>`;
}

/** Le fichier envoyé : image, légende et avantage pour la suite. */
function fileHTML(v, isNew) {
  const { payload } = v.roundResult;
  if (!payload) return '';
  const f = FILES[payload.file];
  const mine = payload.by === v.you;
  return `<section class="download fx-${f.fx}">
    <div class="screen-px">${pixelSVG(payload.file)}</div>
    <h3>${escFile(f.name)}</h3>
    <p class="rarity r-${f.rarity === 'légendaire' ? 'leg' : f.rarity}">${esc(f.rarity)}${mine && isNew ? ', nouveau dans vos fichiers' : ''}</p>
    <p>${esc(f.caption)}</p>
    ${v.phase === 'matchOver' ? '' : `<p class="perk"><b>${mine ? 'Pour vous' : `Pour ${esc(v.players[payload.by].name)}`} à la prochaine manche</b>${esc(PERKS[payload.perk].desc)}</p>`}
  </section>`;
}

let newFile = false;

/** Son et collection, une seule fois par fin de manche. */
export function celebrate(v) {
  const rr = v.roundResult;
  const won = rr.winner === v.you;
  newFile = won && rr.payload ? addToCollection(rr.payload.file) : false;
  if (rr.winner == null) sfx('discard');
  else sfx(won ? 'win' : 'lose');
  if (rr.payload && won) setTimeout(() => melody(FILES[rr.payload.file].melody, FILES[rr.payload.file].fx === 'glitch' ? 'sawtooth' : 'square'), 1300);
}

export function openRound(onReady) {
  const v = S.view;
  const rr = v.roundResult;
  const w = rr.winner;
  const file = rr.payload ? FILES[rr.payload.file].name : `${v.goal} bytes`;
  const title = w == null ? 'Plus de cartes : la manche s’arrête' : w === v.you ? `Vous avez envoyé ${file}` : `${v.players[w].name} a envoyé ${file}`;
  const el = openDialog('round', escFile(title), `
    <div class="round-grid ${rr.payload ? '' : 'solo'}">${fileHTML(v, newFile)}${listingHTML(v)}</div>
    <div class="sheet-actions"><p class="waiting" id="readyList"></p><button class="btn btn-go btn-lg" data-x="ready">Manche suivante</button></div>`,
  { size: 'l', dismissable: false });
  el.onclick = (e) => { if (e.target.closest('[data-x="ready"]')) { S.session.send({ t: 'ready' }); onReady?.(); updateReady(true); } };
  updateReady();
}

export function updateReady(sent = false) {
  const box = $('#readyList');
  const v = S.view;
  if (!box || !v.ready) return;
  const waiting = v.players.filter((p, i) => !p.isBot && p.connected && i !== v.you && !v.ready.includes(i)).map((p) => p.name);
  if (v.ready.includes(v.you) || sent) {
    const b = $('[data-x="ready"]');
    if (b) { b.disabled = true; b.textContent = 'Prêt'; }
  }
  box.textContent = S.room && waiting.length ? `En attente de ${waiting.join(', ')}` : '';
}

// ------------------------------------------------------------------ podium

const AWARDS = [
  ['hotfix', 'Réflexes d’acier', (n) => plural(n, 'Hotfix', 'Hotfix')],
  ['attacks', 'Script kiddie', (n) => plural(n, 'attaque')],
  ['contracts', 'Contrats remplis', (n) => plural(n, 'contrat')],
  ['bonds', 'Double lien', (n) => plural(n, 'agrégation')],
  ['calls', 'Pilier du support', (n) => plural(n, 'appel')],
];

export function openMatch({ onAgain, onHome, onLobby }) {
  const v = S.view;
  const rr = v.roundResult;
  const champs = rr.champions || [];
  const rank = v.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score);
  const best = Math.max(1, rank[0].p.score);
  const won = champs.includes(v.you);
  const isHost = !S.room || S.room.hostId === S.youId;
  // Le premier au centre, les suivants de part et d'autre. La hauteur de chaque baie suit le score.
  const places = rank.length === 2 ? [1, 0] : rank.length === 3 ? [1, 0, 2] : [3, 1, 0, 2];
  const podium = places.map((k) => {
    const { p, i } = rank[k];
    return `<li class="${k === 0 ? 'first' : ''} ${i === v.you ? 'me' : ''}" style="--h:${0.3 + 0.7 * Math.max(0, p.score / best)}"><span class="face">${avatarSVG(p.avatar)}</span><span class="rack"><i class="units"></i><span class="tag"><b class="place num">${k + 1}</b><span class="nm">${esc(p.name)}</span><span class="num">${fmt(p.score)} pts</span></span></span></li>`;
  }).join('');
  const awards = AWARDS.map(([key, label, say]) => {
    const top = Math.max(...rr.career.map((c) => c[key]));
    if (!top) return '';
    const who = v.players.filter((_, i) => rr.career[i][key] === top).map((p) => p.name).join(', ');
    return `<li><b>${label}</b><span>${esc(who)}, ${say(top)}</span></li>`;
  }).join('');
  const el = openDialog('match', champs.length > 1 ? 'Égalité au sommet' : won ? 'Vous remportez le match' : `${esc(rank[0].p.name)} remporte le match`, `
    <p class="lead">${plural(v.history.length, 'manche')}, ${fmt(rr.career.reduce((s, c) => s + c.bytes, 0))} bytes transférés à la table.</p>
    <ol class="podium">${podium}</ol>
    ${awards ? `<ul class="awards">${awards}</ul>` : ''}
    <details class="last-listing" ${v.history.length === 1 ? 'open' : ''}><summary>Relevé de la dernière manche${ICONS.chevron}</summary>${listingHTML(v)}</details>
    <div class="sheet-actions"><button class="btn" data-x="home">Accueil</button>${S.room
      ? isHost ? '<button class="btn btn-go btn-lg" data-x="lobby">Retour au salon</button>' : '<p class="waiting">L’hôte peut relancer une partie.</p>'
      : '<button class="btn btn-go btn-lg" data-x="again">Rejouer</button>'}</div>`,
  { size: 'l', dismissable: false });
  el.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'home') { closeDialog(); onHome(); }
    if (x === 'again') { closeDialog(); onAgain(); }
    if (x === 'lobby') onLobby();
  };
}

// ------------------------------------------------------------------ scores en cours de match

/** Tout ce que la barre du haut et l'écran LCD n'ont pas la place d'afficher sur un petit écran. */
export function openScores() {
  const v = S.view;
  const target = v.config.targetScore;
  const rank = v.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score || b.p.total - a.p.total);
  const ev = v.activeEvent && EVENTS[v.activeEvent.id];
  openDialog('scores', `Scores, manche ${v.round}`, `
    <p class="lead">${target > 0 ? `Le match s’arrête à la fin de la manche où un joueur atteint ${fmt(target)} points.` : 'Partie éclair : tout se joue sur cette manche.'}</p>
    <ol class="ranks">${rank.map(({ p, i }) => `<li class="${i === v.you ? 'me' : ''}"><span class="face">${avatarSVG(p.avatar)}</span><span class="nm">${esc(p.name)}</span><b class="num">${fmt(p.score)}</b>
      <small class="num">${p.total} bytes sur ${v.goal}</small><i class="bar"><i style="--b:${Math.min(1, p.total / v.goal)}"></i></i></li>`).join('')}</ol>
    ${ev ? `<h3>Événement réseau</h3><p><b>${esc(ev.name)}.</b> ${esc(ev.desc)}</p>` : ''}
    ${v.contracts.length ? `<h3>Contrats</h3><table class="list">${v.contracts.map((c) => {
      const d = CONTRACTS[c.id];
      const [a, b, ok] = c.progress[v.you];
      return `<tr><th scope="row">${esc(d.name)}</th><td>${esc(d.desc)}<br><b>${c.by === v.you ? 'Rempli par vous' : c.by != null ? `Rempli par ${esc(v.players[c.by].name)}` : !ok ? 'Perdu pour vous' : b === 1 ? 'À faire' : `Vous : ${a} sur ${b}`}</b></td><td class="num">+${d.pts}</td></tr>`;
    }).join('')}</table>` : ''}
    ${S.room ? `<p class="lead">Salon ${esc(S.room.code)}</p>` : ''}`,
  { size: 's', closable: true });
}

// ------------------------------------------------------------------ quitter

export function confirmQuit(onQuit) {
  const over = S.view?.phase === 'matchOver';
  if (over || !S.view) { onQuit(); return; }
  const el = openDialog('quit', 'Quitter la partie ?', `
    <p class="lead">${S.room ? 'Un robot jouera à votre place jusqu’à la fin du match.' : 'Elle est sauvegardée : vous pourrez la reprendre depuis l’accueil.'}</p>
    <div class="sheet-actions"><button class="btn" data-close autofocus>Continuer à jouer</button><button class="btn btn-red" data-x="quit">Quitter la partie</button></div>`,
  { size: 's' });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-x="quit"]')) { closeDialog(); onQuit(); } });
}
