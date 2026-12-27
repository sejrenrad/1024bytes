// Captcha, Overclocking, relevé de fin de manche, podium et sortie.

import { $, esc, escFile, fmt, plural } from './dom.js';
import { openDialog, closeDialog, currentDialog } from './dialog.js';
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
import { S, act, timeLeft } from './state.js';

/** Le temps qui reste, quand il est compté : la fenêtre cache celui de la table. */
function timeBar(v) {
  const left = timeLeft(v);
  return left == null ? '' : `<i class="time-bar" style="--total:${v.turnTime}ms;--spent:${left - v.turnTime}ms"></i>`;
}

// ------------------------------------------------------------------ Captcha

export function openCaptcha() {
  const v = S.view;
  const { captcha } = v;
  if (!captcha?.tiles) return;
  const sender = v.players[captcha.by]; // absent d'une partie sauvegardée avant la version 2.1
  const picks = new Set();
  const el = openDialog('captcha', 'Êtes-vous un robot ?', `
    ${timeBar(v)}<p class="cap-ask" tabindex="-1" autofocus>${sender ? `<small>${esc(sender.name)} vous envoie ce test.</small>` : ''}Cochez toutes les images contenant <b>${esc(CAPTCHA_KINDS[captcha.kind])}</b></p>
    <div class="cap-grid">${captcha.tiles.map((kind, i) => `<button class="cap-tile" data-i="${i}" aria-pressed="false" aria-label="Image ${i + 1}">${captchaTile(kind, i)}<i>${ICONS.check}</i></button>`).join('')}</div>
    <div class="sheet-actions"><p class="cap-note">Une erreur, et vous passez votre tour.</p><button class="btn btn-go" data-x="ok" disabled>Valider</button></div>`,
  { size: 's', dismissable: false });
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
  const { stop, win, lose } = v.stakes;
  const el = openDialog('extension', 'Objectif atteint. On overclocke ?', `
    ${timeBar(v)}<p class="lead">Vos ${v.goal} bytes sont arrivés. Encaissez maintenant, ou relancez le transfert jusqu’à ${TARGET} bytes pour toute la table.</p>
    <p class="lead">${best.total ? `${esc(best.name)} vous suit avec ${plural(best.total, 'byte')}.` : 'En face, personne n’a encore avancé.'} Il reste ${plural(v.deckCount, 'carte')} dans la pioche.</p>
    <table class="list bet"><caption>Vos points pour cette manche</caption><tbody>
      <tr><th scope="row">Vous encaissez</th><td class="num">${fmt(stop)}</td></tr>
      <tr><th scope="row">Vous relancez et finissez le premier${v.players[v.you].n256 ? '' : ', sans carte Fibre'}</th><td class="num">${fmt(win)}</td></tr>
      <tr><th scope="row">Vous relancez, et un autre finit avant vous ou personne n’y arrive</th><td class="num">${fmt(lose)}</td></tr>
    </tbody></table>
    <div class="sheet-actions"><button class="btn" data-x="extend">Relancer jusqu’à ${TARGET}</button><button class="btn btn-go" data-x="stop">Encaisser</button></div>`,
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
    <h3>${escFile(f.name)} est arrivé</h3>
    <p class="rarity r-${f.rarity === 'légendaire' ? 'leg' : f.rarity}">${esc(f.rarity)}${mine && isNew ? ', nouveau dans vos fichiers' : ''}</p>
    <p>${esc(f.caption)}</p>
    ${v.phase === 'matchOver' ? '' : `<p class="perk"><b>${mine ? 'Pour vous' : `Pour ${esc(v.players[payload.by].name)}`} à la prochaine manche</b>${esc(PERKS[payload.perk].desc)}</p>`}
  </section>`;
}

const isRoundOver = (v) => v.phase === 'roundOver' || v.phase === 'matchOver';
let newFile = false;

/** Son et collection, une seule fois par fin de manche. */
export function celebrate(v) {
  const rr = v.roundResult;
  const won = rr.winner === v.you;
  newFile = won && rr.payload ? addToCollection(rr.payload.file) : false;
  S.session?.claim?.(v.round);
  if (rr.winner == null) sfx('discard');
  else sfx(won ? 'win' : 'lose');
  if (rr.payload && won) setTimeout(() => melody(FILES[rr.payload.file].melody, FILES[rr.payload.file].fx === 'glitch' ? 'sawtooth' : 'square'), 1300);
}

/** Ma place dans le match, rappelée au-dessus du bouton sur un téléphone : le bas du relevé peut être hors de l'écran. */
function standing(v) {
  const mine = v.players[v.you].score;
  const place = v.players.filter((p) => p.score > mine).length + 1;
  const target = v.config.targetScore;
  return `Match : <b>${fmt(mine)} points</b>${target > 0 ? ` sur ${fmt(target)}` : ''}, ${place === 1 ? '1<sup>er</sup>' : `${place}<sup>e</sup>`} sur ${v.players.length}`;
}

const CHEERS = ['GG', 'Bien joué !', 'Aïe…', 'Revanche !'];

/**
 * @param {{podium?:Function, onQuit?:Function}} o podium : à la dernière manche, le bouton mène au classement du match ;
 *   onQuit : aux autres, on peut aussi s'arrêter là
 */
export function openRound({ podium, onQuit }) {
  const v = S.view;
  const rr = v.roundResult;
  const w = rr.winner;
  const title = w == null ? 'Plus personne ne peut avancer' : w === v.you ? 'Vous gagnez la manche' : `${esc(v.players[w].name)} gagne la manche`;
  const el = openDialog('round', title, `
    <div class="round-grid ${rr.payload ? '' : 'solo'}">${fileHTML(v, newFile)}${listingHTML(v)}</div>
    ${S.room ? `<div class="cheers">${CHEERS.map((t) => `<button class="btn btn-s" data-x="cheer">${t}</button>`).join('')}</div>` : ''}
    <div class="sheet-actions"><p class="waiting" id="readyList" role="status"></p><p class="standing">${standing(v)}</p>${podium ? '' : '<button class="btn" data-x="quit">Quitter</button>'}<button class="btn btn-go btn-lg" data-x="ready">${podium ? 'Voir le podium' : 'Manche suivante'}</button></div>`,
  { size: 'l', dismissable: false });
  el.onclick = (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    if (b.dataset.x === 'cheer') { S.session.send({ t: 'emote', text: b.textContent }); return; }
    if (b.dataset.x === 'quit') {
      // En ligne, partir laisse sa place à un robot : on le demande deux fois. En solo, la partie est sauvegardée.
      if (S.room && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Quitter vraiment ?'; return; }
      closeDialog(); onQuit(); return;
    }
    if (podium) { closeDialog(); podium(); return; }
    readyAt = S.view;
    S.session.send({ t: 'ready' });
    updateReady();
  };
  updateReady();
}

let readyAt = null; // la vue affichée quand j'ai cliqué : jusqu'à la suivante, le serveur n'a pas encore pu répondre

/** En ligne : qui l'on attend, et le compte à rebours. Rappelé chaque seconde tant que le relevé est ouvert. */
export function updateReady() {
  const box = $('#readyList');
  const v = S.view;
  if (!box || !v?.ready) return;
  const ready = v.ready.includes(v.you) || (readyAt === v && !S.offline);
  const b = $('[data-x="ready"]');
  if (b && b.disabled !== ready) { b.disabled = ready; b.textContent = ready ? 'Prêt' : 'Manche suivante'; }
  const waiting = v.players.filter((p, i) => !p.isBot && p.connected && i !== v.you && !v.ready.includes(i)).map((p) => p.name);
  const left = v.startsIn == null ? '' : `départ dans ${Math.max(0, Math.ceil((v.startsIn - (performance.now() - v.at)) / 1000))} s`;
  const text = !S.room ? '' : ready ? (waiting.length ? `On attend ${waiting.join(', ')}${left && ` : ${left}`}` : '') : left && `Les autres sont prêts : ${left}`;
  if (box.textContent !== text) box.textContent = text;
}
setInterval(updateReady, 1000);

// ------------------------------------------------------------------ podium

const AWARDS = [
  ['hotfix', 'Réflexes d’acier', (n) => plural(n, 'Hotfix', 'Hotfix')],
  ['attacks', 'Script kiddie', (n) => plural(n, 'attaque')],
  ['contracts', 'Contrats remplis', (n) => plural(n, 'contrat')],
  ['bonds', 'Double lien', (n) => plural(n, 'agrégation')],
];

const nextMatch = () => `<button class="btn" data-x="home">Accueil</button>${!S.room ? '<button class="btn btn-go btn-lg" data-x="again">Rejouer</button>'
  : S.room.hostId === S.youId ? '<button class="btn btn-go btn-lg" data-x="lobby">Retour au salon</button>' : '<p class="waiting">L’hôte peut relancer une partie.</p>'}`;

/** L'hôte a changé pendant le podium : c'est peut-être à moi de relancer. */
export function updateHost() { if (currentDialog()?.kind === 'match') $('#nextMatch').innerHTML = nextMatch(); }

export function openMatch({ onAgain, onHome, onLobby }) {
  const v = S.view;
  const rr = v.roundResult;
  const champs = rr.champions || [];
  const rank = v.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score);
  const best = Math.max(1, rank[0].p.score);
  const won = champs.includes(v.you);
  // Le premier au centre, les suivants de part et d'autre. La hauteur de chaque baie suit le score.
  const places = rank.length === 2 ? [1, 0] : rank.length === 3 ? [1, 0, 2] : [3, 1, 0, 2];
  const podium = places.map((k) => {
    const { p, i } = rank[k];
    return `<li class="${k === 0 ? 'first' : ''} ${i === v.you ? 'me' : ''}" style="--h:${0.3 + 0.7 * Math.max(0, p.score / best)}"><span class="face">${avatarSVG(p.avatar)}</span><span class="rack"><i class="units"></i><span class="tag"><b class="place num">${1 + rank.filter((r) => r.p.score > p.score).length}</b><span class="nm">${esc(p.name)}</span><span class="num">${fmt(p.score)} pts</span></span></span></li>`;
  }).join('');
  const awards = AWARDS.map(([key, label, say]) => {
    const top = Math.max(...rr.career.map((c) => c[key]));
    if (!top) return '';
    const who = v.players.filter((_, i) => rr.career[i][key] === top).map((p) => p.name);
    return who.length === v.players.length ? '' : `<li><b>${label}</b><span>${esc(who.join(', '))}, ${say(top)}</span></li>`; // partagée par tous, une distinction n'en est plus une
  }).join('');
  const el = openDialog('match', champs.length > 1 ? 'Égalité au sommet' : won ? 'Vous remportez le match' : `${esc(rank[0].p.name)} remporte le match`, `
    <p class="lead" tabindex="-1" autofocus>${plural(v.history.length, 'manche')}, ${fmt(rr.career.reduce((s, c) => s + c.bytes, 0))} bytes transférés à la table.</p>
    <ol class="podium">${podium}</ol>
    ${awards ? `<ul class="awards">${awards}</ul>` : ''}
    <details class="last-listing"><summary>Relevé de la dernière manche${ICONS.chevron}</summary>${listingHTML(v)}</details>
    <div class="sheet-actions" id="nextMatch">${nextMatch()}</div>`,
  { size: 'l', dismissable: false });
  el.onclick = (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x === 'home') { closeDialog(); onHome(); }
    if (x === 'again') { closeDialog(); onAgain(); }
    if (x === 'lobby') onLobby();
  };
}

// ------------------------------------------------------------------ scores en cours de match

/** Points déjà acquis dans la manche en cours : ils ne s'ajoutent au score qu'à la fin. */
function earned(v, i) {
  const p = v.players[i];
  return p.total + p.safeties.length * SCORING.safety + (p.safeties.length === 4 ? SCORING.allSafeties : 0) + p.safeties.filter((s) => s.cf).length * SCORING.coupFourre
    + v.filled.filter((c) => c.by === i).reduce((sum, c) => sum + CONTRACTS[c.id].pts, 0);
}

/** Tout ce que la barre du haut et l'écran LCD n'ont pas la place d'afficher sur un petit écran. */
export function openScores() {
  const v = S.view;
  const target = v.config.targetScore;
  const rank = v.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score || b.p.total - a.p.total);
  const ev = v.activeEvent && EVENTS[v.activeEvent.id];
  openDialog('scores', `Scores, manche ${v.round}`, `
    <p class="lead">${target > 0 ? `Les points d’une manche s’ajoutent au score quand elle se termine. Le match s’arrête dès qu’un joueur atteint ${fmt(target)} points.` : 'Partie éclair : tout se joue sur cette manche.'}</p>
    <ol class="ranks">${rank.map(({ p, i }) => `<li class="${i === v.you ? 'me' : ''}"><span class="face">${avatarSVG(p.avatar)}</span><span class="nm">${esc(p.name)}</span><b class="num">${fmt(p.score)}</b>
      <small class="num">${p.total} bytes sur ${v.goal}${isRoundOver(v) ? '' : `, ${plural(earned(v, i), 'point')} dans cette manche`}</small><i class="bar"><i style="--b:${Math.min(1, p.total / v.goal)}"></i></i></li>`).join('')}</ol>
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
    <p class="lead">${S.room ? 'Un robot jouera à votre place jusqu’à la fin du match. Vous pourrez revenir avec le code du salon.' : S.session?.saved === false ? 'Votre navigateur ne l’a pas enregistrée : elle sera perdue.' : 'Elle est sauvegardée : vous pourrez la reprendre depuis l’accueil.'}</p>
    <div class="sheet-actions"><button class="btn" data-close autofocus>Continuer à jouer</button><button class="btn btn-red" data-x="quit">Quitter la partie</button></div>`,
  { size: 's' });
  el.addEventListener('click', (e) => { if (e.target.closest('[data-x="quit"]')) { closeDialog(); onQuit(); } });
}
