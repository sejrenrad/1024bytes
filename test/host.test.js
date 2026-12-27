// L'hôte de partie : chrono, absences, manche suivante et répliques, avec une horloge simulée.
//   node --test test/host.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameHost } from '../public/js/host.js';
import { def } from '../public/js/cards.js';
import { personaQuip, PERSONAS } from '../public/js/personas.js';

const HUMANS = [{ id: 'a', name: 'Ada', isBot: false }, { id: 'b', name: 'Bob', isBot: false }];

/** Partie dont tous les messages envoyés à chaque siège sont gardés dans `sent`. */
function hosted(t, seats = HUMANS, settings = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const sent = seats.map(() => []);
  const host = new GameHost({ seats, settings: { targetScore: 5000, turnTimer: 60, events: false, commentary: false, ...settings }, send: (i, m) => sent[i].push(JSON.parse(JSON.stringify(m))) });
  host.start();
  // Sans botte en jeu, un tour finit toujours au joueur suivant.
  for (const c of [...host.state.deck, ...host.state.players.flatMap((p) => p.hand)]) if (def(c).cat === 'safety') c.type = 'd16';
  const last = (i) => sent[i].filter((m) => m.t === 'state').at(-1).view;
  const wait = (ms) => { for (let k = 0; k < ms; k += 100) t.mock.timers.tick(100); };
  return { host, sent, last, wait };
}
/** Termine la manche : le joueur courant est à une carte de l'objectif, même si l'avantage du gagnant précédent l'a bridé. */
function finish(host) {
  const s = host.state;
  const p = s.players[s.current];
  Object.assign(s, { mustDraw: false });
  p.battle = [{ id: 'x1', type: 'allow' }];
  p.speed = [];
  p.dist = [{ id: 'x2', type: 'd256', v: 960 }];
  p.hand = [{ id: 'x3', type: 'd64' }];
  host.handle(s.current, { t: 'action', action: { type: 'play', cardId: 'x3' } });
  assert.equal(s.phase, 'roundOver');
}

test('le chrono suit le tour : ni la pioche ni une page rechargée ne le relancent', (t) => {
  const { host, last, wait } = hosted(t);
  const me = host.state.current;
  wait(20000);
  host.handle(me, { t: 'action', action: { type: 'draw' } });
  assert.equal(last(me).turnLeft, 40000);
  host.setConnected(1 - me, false);
  host.setConnected(1 - me, true);
  assert.equal(last(me).turnLeft, 40000, 'un autre joueur recharge sa page');
  host.setConnected(me, false);
  wait(5000);
  host.setConnected(me, true);
  assert.equal(last(me).turnLeft, 35000, 'je recharge la mienne');
  wait(35100);
  assert.equal(host.state.current, 1 - me, 'le temps est écoulé');
});

test('temps écoulé : le coup joué à ma place est annoncé à tous, et n’appelle jamais la hotline', (t) => {
  const { host, sent, last, wait } = hosted(t);
  const s = host.state;
  const me = s.current;
  for (let k = 0; k < 20; k++) { // vingt tours de suite, connexion coupée et sans la réparation : un robot appellerait
    const p = s.players[me];
    p.battle = [{ id: `h${k}`, type: 'crash' }];
    p.hand = [{ id: `a${k}`, type: 'd16' }, { id: `b${k}`, type: 'd32' }];
    Object.assign(s, { current: me, mustDraw: false });
    host.turn = null;
    host.push();
    wait(60100);
    const la = last(1 - me).lastAction;
    assert.deepEqual([la.by, la.auto], [me, 'late']);
    assert.notEqual(la.type, 'hotline');
  }
  assert.ok(sent[me].some((m) => m.t === 'toast' && /Temps écoulé/.test(m.message)));
  assert.equal(s.players[me].called, false);
});

test('la manche suivante n’attend pas plus de 30 s le dernier joueur', (t) => {
  const { host, last, wait } = hosted(t);
  finish(host);
  wait(60000);
  assert.equal(host.state.round, 1, 'personne n’est pressé : pas de compte à rebours');
  host.handle(0, { t: 'ready' });
  assert.equal(last(1).startsIn, 30000);
  wait(29900);
  assert.equal(host.state.round, 1);
  wait(300);
  assert.equal(host.state.round, 2);
  assert.equal(last(1).startsIn, null);
  finish(host);
  host.handle(0, { t: 'ready' });
  host.handle(1, { t: 'ready' });
  assert.equal(host.state.round, 3, 'tous prêts : départ immédiat');
  finish(host);
  host.handle(1, { t: 'ready' });
  host.setConnected(0, false);
  wait(400);
  assert.equal(host.state.round, 4, 'on n’attend pas un joueur parti');
});

test('la partie s’arrête quand il n’y a plus personne, et reprend avec un tour complet', (t) => {
  const { host, last, wait } = hosted(t, [...HUMANS, { id: 'r', name: 'Clippy', isBot: true, level: 'normal' }]);
  host.setConnected(0, false);
  host.setConnected(1, false);
  const before = JSON.stringify(host.state);
  wait(10 * 60 * 1000);
  assert.equal(JSON.stringify(host.state), before);
  host.setConnected(1, true);
  if (host.state.current === 1) assert.equal(last(1).turnLeft, 60000);
  wait(60000);
  assert.notEqual(JSON.stringify(host.state), before);
});

test('un joueur absent est remplacé au bout de 15 s, puis retrouve sa place', (t) => {
  const { host, last, wait } = hosted(t);
  const me = host.state.current;
  host.setConnected(me, false);
  wait(14900);
  assert.equal(host.state.current, me);
  wait(300);
  assert.equal(host.state.current, 1 - me);
  assert.equal(last(1 - me).lastAction.auto, 'away');
});

test('les robots ne se répètent pas, et ne traitent pas un robot d’humain', () => {
  const said = new Set();
  for (const name of Object.keys(PERSONAS)) {
    for (const kind of Object.keys(PERSONAS[name].quips)) {
      for (let k = 0; k < 20; k++) {
        const q = personaQuip(name, kind, { said, toHuman: false });
        if (!q) break;
        assert.ok(!said.has(q));
        assert.doesNotMatch(q, /humain|sac de viande|Dave/);
        said.add(q);
      }
      assert.equal(personaQuip(name, kind, { said, toHuman: false }), null);
    }
  }
  assert.ok(personaQuip('Bender', 'panic', { said, toHuman: true }));
});

test('une réplique porte le numéro du coup qu’elle commente', (t) => {
  t.mock.method(Math, 'random', () => 0);
  const { host, sent } = hosted(t, [HUMANS[0], { id: 'r', name: 'Bender', isBot: true, level: 'normal' }]);
  const s = host.state;
  s.current = 0; s.mustDraw = false;
  s.players[1].battle = [{ id: 'x1', type: 'allow' }];
  s.players[1].hand = [{ id: 'x9', type: 'd16' }];
  s.players[0].hand = [{ id: 'x2', type: 'crash' }];
  host.lastQuipAt = -1e6;
  host.handle(0, { t: 'action', action: { type: 'play', cardId: 'x2', target: 1 } });
  const quip = sent[0].find((m) => m.t === 'emote');
  assert.equal(quip.after, s.lastAction.n);
});
