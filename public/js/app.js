// 1024 Bytes : démarrage, navigation entre les écrans et branchement des sessions.

import { $, toast, store, showScreen, currentScreen, keepFocus } from './ui/dom.js';
import { closeDialog } from './ui/dialog.js';
import { S } from './ui/state.js';
import { initHome, profile, refreshHome, offerRoom } from './ui/home.js';
import { renderSolo, renderLobby, solo } from './ui/setup.js';
import { initGame, onState, onEmote, onNet, resetGame } from './ui/game.js';
import { setFxSpeed } from './ui/fx.js';
import { updateHost } from './ui/results.js';
import { openRules, openCollection } from './ui/help.js';
import { LocalSession, RemoteSession, hasPendingRoom, lastRoom, forgetRoom, savedGame, forgetGame } from './session.js';
import { getCollection } from './payload.js';
import { sfx, unlock } from './audio.js';

const params = new URLSearchParams(location.search);
// Mise au point : ?speed=0.1 accélère les robots et les animations.
const debugSpeed = Number(params.get('speed')) || 1;
/** Le rythme choisi règle les robots et les animations ensemble. */
const setPace = (pace) => setFxSpeed(Math.min(1, debugSpeed) * Math.min(1.25, pace));
setPace(1);
/** Trois robots qui jouent à la suite, c'est long à regarder : ils vont un peu plus vite, sans dépasser « Rapide ». */
const tempo = (pace = 1, robots = 1) => (robots > 2 ? Math.max(0.6, pace * 0.8) : pace);

let resuming = false;

function bind(session) {
  S.session = session;
  session
    .on('state', (m) => onState(m.view))
    .on('emote', (m) => onEmote(m.seat, m.text, m.after))
    .on('error', (m) => {
      toast(m.message, 'err');
      sfx('error');
      if (m.refused) { forgetRoom(m.refused); offerRoom(lastRoom(), true); }
    })
    .on('toast', (m) => toast(m.message))
    .on('room', (m) => onRoom(m.room, m.you))
    .on('welcome', () => { // le serveur ne nous connaît dans aucun salon
      const code = S.room?.code || (resuming && session.code);
      resuming = false;
      if (!code) return;
      goHome();
      toast('Vous n’êtes plus dans ce salon.', 'err');
      offerRoom(code, false); // encore ouvert, on peut y rentrer ; sinon, l'accueil dit pourquoi
    })
    .on('kicked', (m) => { toast(m.message || 'Vous avez quitté le salon.', 'err'); goHome(); })
    .on('net', (m) => {
      $('#netStatus').hidden = m.status === 'online';
      $('#netStatus').textContent = m.status === 'offline' ? 'Connexion perdue, nouvelle tentative…' : 'Connexion…';
      if (m.status === 'connecting') return;
      onNet(m.status === 'offline');
      if (S.room?.status === 'lobby') drawLobby();
    });
}

function goHome() {
  if (S.view?.phase === 'matchOver' && !S.session?.online) forgetGame(); // le podium est vu : il n'y a plus rien à reprendre
  S.session?.leave();
  S.session = null;
  S.room = null;
  resetGame();
  closeDialog();
  offerRoom(null);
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
  S.novice = !store.get('played') && !savedGame() && !Object.keys(getCollection()).length;
  store.set('played', true);
  const pace = tempo(solo.pace, solo.rivals.length);
  setPace(pace);
  bind(new LocalSession(profile, solo.rivals, { targetScore: solo.targetScore, target: solo.target, pace: solo.pace, ...solo.opts }, debugSpeed * pace));
  showScreen('game');
  S.session.start();
}

/** Reprend la partie solo laissée en cours, avec ses adversaires et ses règles. */
function resumeSolo() {
  const g = savedGame();
  if (!g) { refreshHome(); return; }
  unlock();
  resetGame();
  const pace = tempo(g.settings.pace, g.bots.length);
  setPace(pace);
  bind(new LocalSession(g.me, g.bots, g.settings, debugSpeed * pace));
  showScreen('game');
  S.session.resume(g.state, g.claimed);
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
  setPace(1);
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
  if (location.search) history.replaceState(null, '', location.pathname); // l'invitation a servi
  const passed = S.room && S.room.hostId !== room.hostId;
  S.room = room;
  S.youId = you;
  updateHost();
  const lobby = room.status === 'lobby';
  // En pleine partie, l'hôte n'a rien à faire : le podium lui donnera son bouton.
  if (passed && (lobby || S.view?.phase === 'matchOver')) toast(room.hostId === you ? 'L’hôte est parti : vous prenez sa place.' : `${room.seats.find((s) => s.id === room.hostId).name} est maintenant l’hôte.`);
  if (lobby) {
    if (currentScreen() === 'game') resetGame();
    showScreen('setup');
    drawLobby();
  } else if (currentScreen() !== 'game') showScreen('game');
}

const drawLobby = () => keepFocus($('#setup'), () => renderLobby(S.room, S.youId, { offline: S.offline, send: (m) => S.session.send(m), onLeave: goHome }));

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

const invited = (params.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
if (!hasPendingRoom()) offerRoom(invited || lastRoom(), !invited || invited === lastRoom());

// Reprise d'une partie en ligne après un rechargement de la page.
if (hasPendingRoom() && location.protocol !== 'file:') {
  resuming = true;
  bind(new RemoteSession());
  S.session.connect();
}
