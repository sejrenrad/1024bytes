// 1024 Bytes : démarrage, navigation entre les écrans et branchement des sessions.

import { $, toast, showScreen, currentScreen, keepFocus } from './ui/dom.js';
import { closeDialog } from './ui/dialog.js';
import { S } from './ui/state.js';
import { initHome, profile, refreshHome } from './ui/home.js';
import { renderSolo, renderLobby, solo } from './ui/setup.js';
import { initGame, onState, onEmote, onAdvice, resetGame } from './ui/game.js';
import { setFxSpeed } from './ui/fx.js';
import { openRules, openCollection } from './ui/help.js';
import { LocalSession, RemoteSession, hasPendingRoom, savedGame } from './session.js';
import { sfx, unlock } from './audio.js';

const params = new URLSearchParams(location.search);
// Mise au point : ?speed=0.1 accélère les robots et les animations.
const debugSpeed = Number(params.get('speed')) || 1;
setFxSpeed(Math.min(1, debugSpeed));

let resuming = false;

const LOST = 'Connexion perdue, nouvelle tentative…';

function bind(session) {
  S.session = session;
  let online = false;
  session
    .on('state', (m) => onState(m.view))
    .on('emote', (m) => onEmote(m.seat, m.text))
    .on('advice', onAdvice)
    .on('error', (m) => { toast(m.message, 'err'); sfx('error'); })
    .on('toast', (m) => toast(m.message))
    .on('room', (m) => onRoom(m.room, m.you))
    .on('welcome', () => { // le serveur ne nous connaît dans aucun salon
      if (resuming) { resuming = false; session.forget?.(); }
      if (S.room) { toast('Ce salon n’existe plus : le serveur a redémarré.', 'err'); goHome(); }
    })
    .on('kicked', (m) => { toast(m.message || 'Vous avez quitté le salon.', 'err'); goHome(); })
    .on('net', (m) => {
      const lost = m.status === 'offline';
      $('#netStatus').hidden = m.status === 'online';
      $('#netStatus').textContent = lost ? LOST : 'Connexion…';
      if (lost && online && currentScreen() === 'setup') toast(LOST, 'err'); // le salon n'a pas de barre d'état
      if (m.status !== 'connecting') online = !lost;
    });
}

function goHome() {
  S.session?.leave();
  S.session = null;
  S.room = null;
  resetGame();
  closeDialog();
  refreshHome();
  showScreen('home');
}

// ------------------------------------------------------------------ solo

function setupSolo() {
  showScreen('setup');
  renderSolo({ onBack: goHome, onStart: startSolo });
}

function startSolo() {
  unlock();
  resetGame();
  S.session?.leave();
  bind(new LocalSession(profile, solo.rivals, { targetScore: solo.targetScore, target: solo.target, pace: solo.pace, ...solo.opts }, debugSpeed * solo.pace));
  showScreen('game');
  S.session.start();
}

/** Reprend la partie solo laissée en cours, avec ses adversaires et ses règles. */
function resumeSolo() {
  const g = savedGame();
  if (!g) { refreshHome(); return; }
  unlock();
  resetGame();
  bind(new LocalSession(g.me, g.bots, g.settings, debugSpeed * (g.settings.pace || 1)));
  showScreen('game');
  S.session.resume(g.state);
}

function playAgain() {
  resetGame();
  S.session.restart();
}

// ------------------------------------------------------------------ en ligne

function startOnline(first) {
  if (location.protocol === 'file:') { toast('Le jeu en ligne demande le serveur : lancez « npm start ».', 'err'); return; }
  resetGame();
  S.session?.leave();
  const session = new RemoteSession();
  bind(session);
  session.connect();
  session.send({ ...first, name: profile.name, avatar: profile.avatar, settings: { targetScore: 5000, target: 0, turnTimer: 60, botLevel: 'normal', ...solo.opts } });
  let answered = false;
  const done = () => { answered = true; };
  session.on('room', done).on('error', done);
  setTimeout(() => { if (!answered && S.session === session) toast('Le serveur ne répond pas. Nouvelle tentative…', 'err'); }, 4000);
}

function onRoom(room, you) {
  resuming = false;
  S.room = room;
  S.youId = you;
  if (room.status === 'lobby') {
    if (currentScreen() === 'game') resetGame();
    showScreen('setup');
    keepFocus($('#setup'), () => renderLobby(room, you, { send: (m) => S.session.send(m), onLeave: goHome }));
  } else if (currentScreen() !== 'game') showScreen('game');
}

// ------------------------------------------------------------------ démarrage

initHome({
  onSolo: setupSolo,
  onResume: resumeSolo,
  onCreate: () => startOnline({ t: 'create' }),
  onJoin: (code) => startOnline({ t: 'join', code }),
  onRules: () => openRules(),
  onCollection: () => openCollection(),
});
initGame({ onHome: goHome, onAgain: playAgain });

if (params.get('join')) $('#joinCode').value = params.get('join').toUpperCase().slice(0, 4);

// Reprise d'une partie en ligne après un rechargement de la page.
if (hasPendingRoom() && location.protocol !== 'file:') {
  resuming = true;
  bind(new RemoteSession());
  S.session.connect();
}
