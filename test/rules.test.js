// Règles du jeu, une par une, sur des situations montées à la main.
//   node --test test/rules.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatch, startRound, applyAction, decideExtension, nextRound, triggerEvent, viewFor, playOptions, bondPartner, contractProgress,
  captchaAnswer, transferGain, total, goal, isUp, isLimited, statusOf, canPass, SCORING, HAND_SIZE, HAND_LIMIT, MAX_RESHUFFLES,
} from '../public/js/engine.js';
import { CARD_TYPES, FAMILIES, buildDeck } from '../public/js/cards.js';
import { CONTRACTS } from '../public/js/contracts.js';
import { EVENTS } from '../public/js/events.js';
import { FILES } from '../public/js/files.js';
import { savedGame } from '../public/js/session.js';
import { chooseAction } from '../public/js/bot.js';

let uid = 0;
const mk = (type) => ({ id: `t${uid++}`, type });
const lay = (types) => types.map((t) => ({ ...mk(t), v: CARD_TYPES[t].value }));

/** Partie où toutes les connexions sont ouvertes : le joueur 0 a pioché et tient `hand`. Sans événement ni contrat, sauf demande. */
function table({ players = 3, hand = [], foes = [], dist = [], ...options } = {}) {
  const s = createMatch({
    players: Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `J${i}` })),
    targetScore: 5000, seed: 42, events: false, contracts: false, payloads: false, ...options,
  });
  s.current = 0;
  s.mustDraw = false;
  s.drew = true;
  s.players.forEach((p, i) => {
    p.battle = [mk('allow')];
    p.hand = (i ? foes[i - 1] || ['d16', 'd16', 'd16', 'd16', 'd16', 'd16'] : hand).map(mk);
    p.dist = lay(dist[i] || []);
  });
  return s;
}
const cardOf = (s, i, type) => s.players[i].hand.find((c) => c.type === type);
function play(s, i, type, extra = {}) {
  const res = applyAction(s, i, { type: 'play', cardId: cardOf(s, i, type).id, ...extra });
  assert.ok(res.ok, `${type} refusé : ${res.error}`);
  return res;
}
const refused = (s, i, type, extra = {}) => assert.equal(applyAction(s, i, { type: 'play', cardId: cardOf(s, i, type).id, ...extra }).ok, false, `${type} aurait dû être refusé`);
const every = (s) => [...s.deck, ...s.discard, ...s.players.flatMap((p) => [...p.hand, ...p.battle, ...p.speed, ...p.dist, ...p.safeties])];

/** Les règles du Mille Bornes, sans aucune règle en plus. */
const PLAIN = { events: false, bonding: false, contracts: false, hotline: false, payloads: false, reconnect: false, overflow: false };

test('le paquet compte 101 cartes, 123 avec les Hacks, toutes distinctes', () => {
  assert.equal(buildDeck().length, 101);
  const full = buildDeck({ hacker: true });
  assert.equal(full.length, 123);
  assert.equal(new Set(full.map((c) => c.id)).size, 123);
});

test('chacun reçoit 6 cartes, et il faut piocher avant de jouer', () => {
  const s = createMatch({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], seed: 1, payloads: false });
  assert.deepEqual(s.players.map((p) => p.hand.length), [HAND_SIZE, HAND_SIZE]);
  const i = s.current;
  assert.equal(applyAction(s, i, { type: 'discard', cardId: s.players[i].hand[0].id }).ok, false);
  assert.ok(applyAction(s, i, { type: 'draw' }).ok);
  assert.equal(s.players[i].hand.length, HAND_SIZE + 1);
  assert.equal(applyAction(s, i, { type: 'draw' }).ok, false, 'une seule pioche par tour');
  assert.equal(applyAction(s, 1 - i, { type: 'draw' }).ok, false, 'pas son tour');
});

test('il faut un ALLOW pour transférer', () => {
  const s = table({ hand: ['d64', 'allow'] });
  s.players[0].battle = [];
  refused(s, 0, 'd64');
  play(s, 0, 'allow');
  assert.ok(isUp(s.players[0]));
});

for (const f of Object.values(FAMILIES).filter((x) => x.hazard !== 'throttle')) {
  test(`${CARD_TYPES[f.hazard].name} bloque la cible, ${CARD_TYPES[f.remedy].name} la répare`, () => {
    for (const reconnect of [true, false]) {
      const s = table({ players: 2, hand: [f.hazard], foes: [[f.remedy, 'allow', 'd16']], reconnect });
      const count = every(s).length;
      play(s, 0, f.hazard, { target: 1 });
      assert.deepEqual(statusOf(s.players[1]), { code: 'blocked', hazard: f.hazard });
      s.mustDraw = false;
      refused(s, 1, 'd16');
      play(s, 1, f.remedy);
      // Sans la reprise automatique, une réparation demande encore un ALLOW (sauf l'ALLOW lui-même, qui répare un DENY).
      assert.equal(isUp(s.players[1]), reconnect || f.remedy === 'allow');
      assert.equal(every(s).length, count);
    }
  });
  test(`${CARD_TYPES[f.safety].name} posée sous ${CARD_TYPES[f.hazard].name} annule l’attaque et garde l’ALLOW`, () => {
    const s = table({ hand: [f.safety], ...PLAIN });
    s.players[0].battle.push(mk(f.hazard));
    play(s, 0, f.safety);
    assert.ok(isUp(s.players[0]));
    assert.deepEqual(s.players[0].battle.map((c) => c.type), ['allow']);
  });
  test(`${CARD_TYPES[f.safety].name} immunise contre ${CARD_TYPES[f.hazard].name}`, () => {
    const s = table({ players: 2, hand: [f.hazard] });
    s.players[1].safeties = [mk(f.safety)];
    refused(s, 0, f.hazard, { target: 1 });
  });
}

test('Throttle limite à 32 bytes, Upgrade lève la limite', () => {
  const s = table({ players: 2, hand: ['throttle'], foes: [['d64', 'd32', 'upgrade']] });
  play(s, 0, 'throttle', { target: 1 });
  s.mustDraw = false;
  assert.ok(isLimited(s.players[1]) && isUp(s.players[1]));
  refused(s, 1, 'd64');
  assert.deepEqual(playOptions(s, 1, cardOf(s, 1, 'd32')).targets, [1]);
  play(s, 1, 'upgrade');
  assert.ok(!isLimited(s.players[1]));
});

test('Accès root : transfère sans ALLOW et sans limite', () => {
  const s = table({ hand: ['root', 'd128'] });
  s.players[0].battle = [];
  s.players[0].speed = [mk('throttle')];
  play(s, 0, 'root');
  assert.equal(s.current, 0, 'une botte fait rejouer');
  s.mustDraw = false;
  play(s, 0, 'd128');
  assert.equal(total(s.players[0]), 128);
});

test('reprise automatique : un ALLOW dans chaque main de départ', () => {
  for (let seed = 0; seed < 40; seed++) {
    const s = createMatch({ players: ['a', 'b', 'c', 'd'].map((n) => ({ id: n, name: n })), seed });
    assert.ok(s.players.every((p) => p.hand.length === HAND_SIZE && p.hand.some((c) => c.type === 'allow')));
    assert.equal(every(s).length, 101);
  }
});

test('dernier paquet : la carte qui termine peut dépasser, le surplus est perdu', () => {
  const near = [['d256', 'd256', 'd128', 'd128', 'd128', 'd64', 'd32']]; // 992 sur 1024
  const s = table({ hand: ['d128'], dist: near });
  play(s, 0, 'd128');
  assert.equal(s.phase, 'roundOver');
  assert.equal(total(s.players[0]), 1024);
  assert.equal(s.lastAction.gain, 32);
  // Deux cartes ensemble : seulement si la seconde sert à quelque chose.
  const t = table({ hand: ['d32', 'd32', 'd16', 'd16'], dist: near });
  assert.equal(bondPartner(t, 0, cardOf(t, 0, 'd32')), null, 'une seule ADSL suffit');
  assert.ok(bondPartner(t, 0, cardOf(t, 0, 'd16')));
  // Règle coupée : il faut finir pile.
  const plain = table({ hand: ['d128', 'd32'], dist: near, overflow: false });
  refused(plain, 0, 'd128');
  play(plain, 0, 'd32');
  assert.equal(plain.phase, 'roundOver');
});

test('on ne pose que deux Fibres et on ne dépasse jamais l’objectif', () => {
  const s = table({ hand: ['d256', 'd128'], dist: [['d256', 'd256']] });
  refused(s, 0, 'd256');
  const t = table({ overflow: false, hand: ['d256', 'd64'], dist: [['d256', 'd128', 'd128', 'd128', 'd128', 'd128', 'd64']] });
  assert.equal(goal(t) - total(t.players[0]), 64);
  refused(t, 0, 'd256');
  play(t, 0, 'd64');
  assert.equal(t.phase, 'roundOver');
});

test('Hotfix : la botte en main annule l’attaque, rapporte et donne la main', () => {
  const s = table({ hand: ['blackout'], foes: [[], ['ups', 'd16']] });
  play(s, 0, 'blackout', { target: 2 });
  const v = s.players[2];
  assert.ok(isUp(v) && v.safeties[0].cf);
  assert.equal(s.current, 2, 'le joueur visé prend la main');
  assert.equal(v.hand.length, 2, 'il remplace sa botte');
  assert.equal(s.lastAction.coupFourre.type, 'ups');
});

test('agrégation : deux cartes identiques, dans la limite du Throttle', () => {
  const s = table({ hand: ['d64', 'd64', 'd256', 'd256'] });
  const [a, b] = s.players[0].hand;
  assert.equal(bondPartner(s, 0, s.players[0].hand[2]), null, 'pas de Fibre');
  assert.ok(applyAction(s, 0, { type: 'play', cardId: a.id, pairId: b.id }).ok);
  assert.equal(total(s.players[0]), 128);
  assert.equal(s.players[0].hand.length, 2);
  const t = table({ hand: ['d16', 'd16', 'd32', 'd32'] });
  t.players[0].speed = [mk('throttle')];
  assert.ok(bondPartner(t, 0, t.players[0].hand[0]), 'deux 16 passent');
  assert.equal(bondPartner(t, 0, t.players[0].hand[2]), null, 'deux 32 non');
  const off = table({ hand: ['d64', 'd64'], bonding: false });
  assert.equal(bondPartner(off, 0, off.players[0].hand[0]), null, 'règle coupée');
});

test('une carte gagnée en plus le reste : on pioche tant qu’on tient moins de 8 cartes', () => {
  const s = table({ players: 2, hand: ['d16'], foes: [['d16', 'd16', 'd16', 'd16', 'd16', 'd16', 'd16']] });
  play(s, 0, 'd16');
  assert.equal(s.mustDraw, true, 'à 7 cartes, on pioche encore');
  applyAction(s, 1, { type: 'draw' });
  assert.equal(s.players[1].hand.length, HAND_LIMIT);
  play(s, 1, 'd16');
  assert.equal(s.players[1].hand.length, 7, 'la carte en plus n’est pas reprise');
  s.players[0].hand = Array.from({ length: HAND_LIMIT }, () => mk('d32'));
  applyAction(s, 0, { type: 'draw' });
  play(s, 0, 'd32');
});

test('celui qui commence le match se tire au sort', () => {
  const firsts = new Set(Array.from({ length: 30 }, (_, seed) => createMatch({ players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], seed }).current));
  assert.deepEqual([...firsts].sort(), [0, 1]);
});

test('passer : seulement après avoir pioché, avec 6 cartes au plus', () => {
  const s = table({ hand: ['d16', 'd16', 'd16', 'd16', 'd16', 'd16'] });
  assert.ok(canPass(s, 0));
  s.players[0].hand.push(mk('d16'));
  assert.ok(!canPass(s, 0));
  s.players[0].hand.pop();
  s.drew = false;
  assert.ok(!canPass(s, 0));
});

test('fin de manche : le détail des points', () => {
  const s = table({ hand: ['d64'], dist: [['d128', 'd128', 'd128', 'd128', 'd128', 'd128', 'd128', 'd64']] });
  s.players[0].safeties = ['root', 'ups', 'standby', 'mesh'].map((t, k) => ({ ...mk(t), cf: k === 0 }));
  play(s, 0, 'd64');
  const row = s.roundResult.rows[0];
  assert.deepEqual(Object.fromEntries(row.lines.map((l) => [l.key, l.pts])), {
    dist: 1024, safety: 400, all: SCORING.allSafeties, hotfix: SCORING.coupFourre, trip: SCORING.tripCompleted, nofiber: SCORING.safeTrip, shutout: SCORING.shutout,
  });
  assert.equal(row.sum, row.lines.reduce((a, l) => a + l.pts, 0));
  assert.equal(s.players[0].score, row.sum);
});

test('Overclocking : encaisser termine, relancer repousse l’objectif à 1024', () => {
  const near = ['d256', 'd256', 'd128', 'd64'];
  const s = table({ players: 4, hand: ['d64'], dist: [near] });
  play(s, 0, 'd64');
  assert.equal(s.phase, 'extension');
  decideExtension(s, 0, false);
  assert.equal(s.roundResult.winner, 0);
  const t = table({ players: 4, hand: ['d64', 'd128', 'd128'], dist: [near] });
  play(t, 0, 'd64');
  decideExtension(t, 0, true);
  assert.equal(goal(t), 1024);
  assert.equal(t.phase, 'play');
  t.current = 0; t.mustDraw = false;
  play(t, 0, 'd128', { pairId: t.players[0].hand[1].id });
  assert.ok(t.roundResult.rows[0].lines.some((l) => l.key === 'extension' && l.pts === SCORING.extension));
});

test('Overclocking : les montants annoncés avant de choisir sont les bons', () => {
  const near = ['d128', 'd128', 'd128', 'd128', 'd128', 'd64'];
  const start = () => {
    const s = table({ players: 4, hand: ['d64', 'd128', 'd128'], dist: [near, ['d64']], targetScore: 0 });
    s.players[0].safeties = [{ ...mk('ups'), cf: true }];
    play(s, 0, 'd64');
    return s;
  };
  const stakes = viewFor(start(), 0).stakes;
  const stop = start();
  decideExtension(stop, 0, false);
  assert.equal(stop.players[0].score, stakes.stop);
  const win = start();
  decideExtension(win, 0, true);
  Object.assign(win, { current: 0, mustDraw: false });
  play(win, 0, 'd128', { pairId: win.players[0].hand[1].id });
  assert.equal(win.players[0].score, stakes.win);
  const lose = start();
  decideExtension(lose, 0, true);
  Object.assign(lose, { current: 1, mustDraw: false });
  lose.players[1].dist = lay(['d256', 'd256', 'd128', 'd128', 'd128', 'd64']);
  lose.players[1].hand = [mk('d64')];
  play(lose, 1, 'd64');
  assert.equal(lose.players[0].score, stakes.lose);
  assert.equal(viewFor(lose, 0).stakes, null);
});

test('la corbeille se recycle trois fois, puis la manche s’arrête sans vainqueur', () => {
  const s = createMatch({ players: ['a', 'b'].map((n) => ({ id: n, name: n })), seed: 5, events: false, payloads: false });
  let guard = 0;
  while (s.phase === 'play' && guard++ < 5000) {
    if (s.mustDraw) applyAction(s, s.current, { type: 'draw' });
    else applyAction(s, s.current, { type: 'discard', cardId: s.players[s.current].hand[0].id });
  }
  assert.equal(s.reshuffles, MAX_RESHUFFLES);
  assert.equal(s.phase, 'roundOver');
  assert.equal(s.roundResult.winner, null);
});

test('la manche s’arrête dès que plus personne ne peut avancer', () => {
  // Pioche épuisée : on continue tant qu'une main permet encore quelque chose, pas plus.
  const last = (hand, setup = () => {}, options = {}) => {
    const s = table({ players: 2, hand: ['deny', ...hand], foes: [['deny']], ...options });
    Object.assign(s, { deck: [], discard: [], deckExhausted: true });
    s.players[0].battle = []; s.players[1].battle = [];
    setup(s.players[0]);
    applyAction(s, 0, { type: 'discard', cardId: s.players[0].hand[0].id });
    return s.phase;
  };
  const cut = (p) => { p.battle = [mk('allow'), mk('crash')]; };
  assert.equal(last(['d64']), 'roundOver', 'rien pour ouvrir la connexion');
  assert.equal(last(['d64', 'allow']), 'play');
  assert.equal(last(['ups']), 'play', 'une botte se pose toujours');
  assert.equal(last(['d64', 'backup'], cut), 'play');
  assert.equal(last(['d64', 'backup'], cut, { reconnect: false }), 'roundOver', 'il faudrait aussi un ALLOW');
  assert.equal(last(['d64', 'splice'], cut), 'roundOver', 'mauvaise réparation');
  assert.equal(last(['d64'], (p) => { p.battle = [mk('allow')]; p.speed = [mk('throttle')]; }), 'roundOver', 'trop gros sous Throttle');
  // Le support retrouve une carte dans la corbeille : tant qu'on peut l'appeler, rien n'est fini.
  const binned = (called, options) => {
    const s = table({ players: 2, hand: ['deny', 'd64'], foes: [['deny']], ...options });
    Object.assign(s, { deck: [], discard: [mk('backup')], deckExhausted: true });
    cut(s.players[0]); s.players[0].called = called; s.players[1].battle = [];
    applyAction(s, 0, { type: 'discard', cardId: s.players[0].hand[0].id });
    return s.phase;
  };
  assert.equal(binned(false), 'play', 'un appel peut encore débloquer');
  assert.equal(binned(true), 'roundOver', 'l’appel de la manche est déjà passé');
  assert.equal(binned(false, { hotline: false }), 'roundOver');
  // Sans la règle du dernier paquet, il peut ne rester aucune carte assez petite.
  const s = table({ players: 2, hand: ['d64'], foes: [['d64']], overflow: false });
  s.deck = [mk('d32'), mk('deny')];
  for (const p of s.players) p.dist = [{ ...mk('d256'), v: 1008 }];
  applyAction(s, 0, { type: 'discard', cardId: s.players[0].hand[0].id });
  assert.equal(s.phase, 'roundOver');
  assert.equal(s.roundResult.winner, null);
});

// ------------------------------------------------------------------ contrats

const CONTRACT_CASES = {
  half: (s) => { s.players[0].dist = lay(['d256', 'd128', 'd64']); s.players[0].hand = [mk('d64')]; play(s, 0, 'd64'); },
  zen: (s) => { s.players[0].dist = lay(['d256', 'd128', 'd64']); s.players[0].hand = [mk('d64')]; play(s, 0, 'd64'); },
  powers: (s) => { s.players[0].dist = lay(['d16', 'd32', 'd64']); s.players[0].hand = [mk('d128')]; play(s, 0, 'd128'); },
  dialup: (s) => { s.players[0].dist = lay(['d16']); s.players[0].hand = [mk('d16'), mk('d16')]; play(s, 0, 'd16', { pairId: s.players[0].hand[1].id }); },
  fiber: (s) => { s.players[0].hand = [mk('d256')]; play(s, 0, 'd256'); },
  bond: (s) => { s.players[0].tally.bonds = 1; s.players[0].hand = [mk('d16'), mk('d16')]; play(s, 0, 'd16', { pairId: s.players[0].hand[1].id }); },
  fixes: (s) => { s.players[0].tally.fixes = 1; s.players[0].battle.push(mk('digger')); s.players[0].hand = [mk('splice')]; play(s, 0, 'splice'); },
  exact: (s) => { s.players[0].dist = lay(['d256', 'd256', 'd128', 'd128', 'd128', 'd64']); s.players[0].hand = [mk('d64')]; play(s, 0, 'd64'); },
  belts: (s) => { s.players[0].safeties = [{ ...mk('ups') }]; s.players[0].hand = [mk('mesh')]; play(s, 0, 'mesh'); },
  flow: (s) => { s.players[0].tally.streak = 2; s.players[0].hand = [mk('d16')]; play(s, 0, 'd16'); },
  chaos: (s) => { s.players[0].tally.hits = 2; s.players[0].hand = [mk('crash')]; play(s, 0, 'crash', { target: 1 }); },
};
for (const [id, run] of Object.entries(CONTRACT_CASES)) {
  test(`contrat « ${CONTRACTS[id].name} » : rempli une seule fois, payé en fin de manche`, () => {
    const s = table({ contracts: true });
    s.contracts = [{ id, by: null }];
    assert.equal(contractProgress(s, s.players[0], id)[0] < contractProgress(s, s.players[0], id)[1], true);
    run(s);
    assert.equal(s.contracts[0].by, 0);
    if (s.phase === 'roundOver') { // « Au byte près » se remplit en finissant
      assert.equal(s.roundResult.rows[0].lines.find((l) => l.key === `contract:${id}`).pts, CONTRACTS[id].pts);
      return;
    }
    s.phase = 'play'; s.current = 0; s.mustDraw = false;
    s.players[0].battle = [mk('allow')];
    s.players[0].dist = lay(['d256', 'd256', 'd128', 'd128', 'd128', 'd64']);
    s.players[0].hand = [mk('d64')];
    play(s, 0, 'd64');
    assert.equal(s.roundResult.rows[0].lines.find((l) => l.key === `contract:${id}`).pts, CONTRACTS[id].pts);
  });
}
test('tous les contrats ont leur cas de test', () => assert.deepEqual(Object.keys(CONTRACT_CASES).sort(), Object.keys(CONTRACTS).sort()));
test('« Au byte près » ne paie pas celui qui dépasse', () => {
  const s = table({ contracts: true, hand: ['d128'], dist: [['d256', 'd256', 'd128', 'd128', 'd128', 'd64']] });
  s.contracts = [{ id: 'exact', by: null }];
  play(s, 0, 'd128');
  assert.equal(s.phase, 'roundOver');
  assert.equal(s.contracts[0].by, null);
});
test('un contrat rempli est remplacé un tour de table plus tard, par un contrat encore à prendre', () => {
  for (let seed = 0; seed < 30; seed++) {
    const s = table({ contracts: true, hand: ['d256', 'd16', 'd16'], dist: [['d256']], seed });
    s.players[1].tally.bonds = 2;
    s.players[2].safeties = [mk('ups'), mk('mesh')];
    for (const p of s.players) p.tally.attacks = 1;
    s.contracts = [{ id: 'fiber', by: null }, { id: 'dialup', by: null }];
    play(s, 0, 'd256');
    assert.deepEqual(s.filled, [{ id: 'fiber', by: 0 }]);
    for (let k = 0; k < 2; k++) {
      assert.equal(s.contracts[0].id, 'fiber', 'le contrat rempli reste affiché un tour de table');
      if (s.mustDraw) applyAction(s, s.current, { type: 'draw' });
      applyAction(s, s.current, { type: 'discard', cardId: s.players[s.current].hand[0].id });
    }
    const [next, other] = s.contracts;
    assert.equal(next.by, null);
    assert.equal(other.id, 'dialup');
    // Ni un contrat déjà vu, ni un contrat qu'un joueur a déjà rempli, ni un contrat devenu impossible.
    assert.ok(!['fiber', 'dialup', 'half', 'bond', 'belts', 'zen'].includes(next.id), next.id);
    assert.equal(every(s).length, new Set(every(s).map((c) => c.id)).size);
  }
});
test('un contrat que plus personne ne peut remplir est remplacé aussitôt', () => {
  const s = table({ contracts: true, hand: ['deny', 'd16'] });
  s.contracts = [{ id: 'zen', by: null }, { id: 'belts', by: null }];
  s.players[1].tally.attacks = 1;
  play(s, 0, 'deny', { target: 1 });
  assert.equal(s.contracts[0].id, 'zen', 'un joueur peut encore le remplir');
  s.players[2].tally.attacks = 1;
  applyAction(s, 1, { type: 'draw' });
  applyAction(s, 1, { type: 'discard', cardId: s.players[1].hand[0].id });
  assert.notEqual(s.contracts[0].id, 'zen');
  assert.equal(s.contracts[0].by, null);
  assert.equal(s.contracts[1].id, 'belts');
  assert.ok(s.log.some((l) => /Plus personne ne peut remplir le contrat « White hat »/.test(l.text)));
});
test('White hat est perdu dès la première attaque', () => {
  const s = table({ contracts: true, hand: ['deny'] });
  s.contracts = [{ id: 'zen', by: null }];
  play(s, 0, 'deny', { target: 1 });
  assert.equal(contractProgress(s, s.players[0], 'zen')[2], false);
  const t = table({ contracts: true, hacker: true, hand: ['phishing'] });
  play(t, 0, 'phishing', { target: 1 });
  assert.equal(contractProgress(t, t.players[0], 'zen')[2], false, 'un Hack contre un adversaire est une attaque');
  assert.equal(contractProgress(t, t.players[0], 'chaos')[0], 1, 'et compte aussi pour « Ingénieur du chaos »');
});

// ------------------------------------------------------------------ cartes Hack

const hack = (o) => table({ hacker: true, ...o });
test('Ctrl+Z annule la dernière attaque et rend l’état d’avant', () => {
  const s = hack({ hand: ['ctrlz'] });
  s.players[0].battle.push(mk('crash'));
  play(s, 0, 'ctrlz');
  assert.ok(isUp(s.players[0]));
});
test('Proxy renvoie l’attaque à son auteur', () => {
  const s = hack({ hand: ['deny'], foes: [['proxy', 'd16']] });
  play(s, 0, 'deny', { target: 1 });
  assert.ok(s.lastAction.proxied && s.lastAction.bounced);
  assert.equal(statusOf(s.players[0]).code, 'blocked');
  assert.ok(isUp(s.players[1]));
});
test('Proxy arrête l’attaque même quand elle ne peut pas toucher son auteur', () => {
  const s = hack({ hand: ['deny'], foes: [['proxy', 'd16']] });
  s.players[0].battle = [];
  const count = every(s).length;
  play(s, 0, 'deny', { target: 1 });
  assert.ok(s.lastAction.proxied && !s.lastAction.bounced);
  assert.ok(isUp(s.players[1]));
  assert.equal(statusOf(s.players[0]).code, 'waiting');
  assert.ok(!s.players[1].hand.some((c) => c.type === 'proxy'));
  assert.equal(every(s).length, count);
});
test('VPN : intouchable jusqu’au prochain tour', () => {
  const s = hack({ players: 2, hand: ['vpn', 'd16'], foes: [['deny', 'phishing', 'd16']] });
  play(s, 0, 'vpn');
  s.mustDraw = false;
  refused(s, 1, 'deny', { target: 0 });
  refused(s, 1, 'phishing', { target: 0 });
  play(s, 1, 'd16');
  assert.equal(s.players[0].vpn, false);
});
test('Mise à jour : deux cartes de plus et on rejoue', () => {
  const s = hack({ hand: ['update', 'd16'] });
  play(s, 0, 'update');
  assert.equal(s.current, 0);
  assert.equal(s.players[0].hand.length, 3);
  assert.equal(s.mustDraw, false);
});
test('Phishing vole une carte sans dire laquelle à la table', () => {
  const s = hack({ hand: ['phishing'], foes: [['root']] });
  play(s, 0, 'phishing', { target: 1 });
  assert.equal(s.players[0].hand[0].type, 'root');
  assert.ok(!JSON.stringify(viewFor(s, 2).lastAction).includes('root'));
  for (const i of [0, 1]) assert.equal(viewFor(s, i).lastAction.stolen, 'root', 'le voleur et sa victime savent laquelle');
});
test('DDoS retire l’ALLOW des adversaires connectés', () => {
  const s = hack({ hand: ['ddos'] });
  s.players[2].safeties = [mk('root')];
  assert.deepEqual(viewFor(s, 0).hand[0].hits, [1], 'la vue dit qui serait touché');
  play(s, 0, 'ddos');
  assert.deepEqual(s.players.map(isUp), [true, false, true]);
  assert.deepEqual(s.lastAction.hits, [1]);
});
test('une vieille attaque réparée ne réapparaît pas quand la connexion tombe', () => {
  for (const drop of [(s) => play(s, 0, 'ddos'), (s) => triggerEvent(s, 'dns')]) {
    const s = hack({ hand: ['ddos'] });
    s.players[1].battle = [mk('allow'), mk('deny'), mk('allow')];
    drop(s);
    assert.deepEqual(statusOf(s.players[1]), { code: 'waiting' });
  }
});
test('Captcha : réussi, on garde son tour ; raté, on le perd', () => {
  for (const good of [true, false]) {
    const s = hack({ hand: ['captcha'] });
    play(s, 0, 'captcha', { target: 1 });
    assert.equal(s.phase, 'captcha');
    assert.equal(viewFor(s, 0).captcha.tiles, undefined, 'les autres ne voient pas la grille');
    assert.equal(viewFor(s, 1).captcha.by, 0, 'on sait qui l’a envoyé');
    assert.equal(applyAction(s, 1, { type: 'draw' }).ok, false);
    assert.ok(applyAction(s, 1, { type: 'captcha', picks: good ? captchaAnswer(s) : [0] }).ok);
    assert.equal(s.current, good ? 1 : 2);
    assert.equal(s.phase, 'play');
  }
});
test('Perte de paquets : la dernière carte Transfert tombe, sauf une Fibre', () => {
  const s = hack({ hand: ['loss', 'loss'], dist: [[], ['d256', 'd64'], ['d64', 'd256']] });
  refused(s, 0, 'loss', { target: 2 });
  play(s, 0, 'loss', { target: 1 });
  assert.equal(total(s.players[1]), 256);
});
test('Fork copie la dernière carte Transfert de la table', () => {
  const s = hack({ players: 2, hand: ['d128'], foes: [['fork']] });
  play(s, 0, 'd128');
  s.mustDraw = false;
  play(s, 1, 'fork');
  assert.equal(total(s.players[1]), 128);
});

// ------------------------------------------------------------------ ce que l'interface explique au joueur

test('chaque adversaire hors d’atteinte l’est pour une raison dite', () => {
  const s = table({ players: 4, hand: ['blackout', 'throttle', 'captcha', 'loss'], dist: [[], ['d256'], ['d64']] });
  const [, a, b, c] = s.players;
  a.safeties.push({ ...mk('ups'), cf: false });
  b.battle.push(mk('crash'));
  c.battle = [];
  const misses = (type) => viewFor(s, 0).hand.find((x) => x.type === type).misses;
  assert.deepEqual(misses('blackout'), { 1: 'Immunisé : Onduleur', 2: 'Déjà bloqué', 3: 'Pas connecté' });
  assert.deepEqual(misses('throttle'), {}, 'le Throttle touche aussi un joueur déconnecté');
  assert.deepEqual(misses('loss'), { 1: 'Fibre : intouchable', 3: 'Rien à perdre' });
  b.vpn = true;
  c.speed.push(mk('throttle'));
  assert.deepEqual(misses('throttle'), { 2: 'Sous VPN', 3: 'Déjà bridé' });
  assert.deepEqual(misses('captcha'), { 2: 'Sous VPN' });
});
test('une botte posée signale les cartes devenues inutiles', () => {
  const s = table({ players: 2, hand: ['generator', 'allow', 'upgrade', 'backup', 'digger', 'crash'] });
  const useless = () => viewFor(s, 0).hand.filter((c) => c.useless).map((c) => c.type);
  assert.deepEqual(useless(), []);
  s.players[0].safeties.push({ ...mk('ups'), cf: false }, { ...mk('root'), cf: false });
  s.players[1].safeties.push({ ...mk('mesh'), cf: false });
  assert.deepEqual(useless(), ['generator', 'allow', 'upgrade', 'digger']);
  assert.match(playOptions(s, 0, cardOf(s, 0, 'generator')).reason, /Onduleur.*Panne de courant/);
  assert.match(playOptions(s, 0, cardOf(s, 0, 'digger')).reason, /J1 a posé Redondance/);
});

// ------------------------------------------------------------------ hotline, événements réseau, fichiers

test('Hotline : connexion coupée seulement, jamais une botte, et un seul appel par manche', () => {
  const s = table({ hand: ['ups', 'd16'] });
  const call = () => applyAction(s, 0, { type: 'hotline' }).ok;
  assert.equal(call(), false);
  s.players[0].battle.push(mk('crash'));
  assert.ok(call());
  assert.equal(s.lastAction.card.type, 'd16');
  assert.equal(s.lastAction.outcome, 'good');
  assert.ok(s.players[0].hand.some((c) => c.type === 'backup' || c.type === 'ctrlz'));
  Object.assign(s, { current: 0, mustDraw: false });
  assert.equal(viewFor(s, 0).canHotline, false);
  assert.equal(call(), false, 'le support ne répond qu’une fois par manche');
  startRound(s);
  assert.equal(s.players[0].called, false, 'et de nouveau à la manche suivante');
});
test('Hotline : la bonne carte s’il en reste une, sinon la première venue', () => {
  for (const [deck, outcome] of [[['d64', 'backup', 'd64'], 'good'], [['d64', 'splice'], 'bad']]) {
    const s = table({ hand: ['d16', 'd32'] });
    s.players[0].battle.push(mk('crash'));
    s.deck = deck.map(mk);
    assert.ok(applyAction(s, 0, { type: 'hotline' }).ok);
    assert.equal(s.lastAction.outcome, outcome);
    assert.equal(s.players[0].hand.length, 2);
  }
});
test('Hotline : ne prend pas la carte qui terminerait le transfert, tant qu’il y en a une autre', () => {
  const lost = (hand, seed, o = {}) => {
    const s = table({ hand, dist: [['d256', 'd256', 'd128', 'd128', 'd64', 'd64']], seed, ...o }); // il manque 128
    s.players[0].battle.push(mk('crash'));
    assert.ok(applyAction(s, 0, { type: 'hotline' }).ok);
    return s.lastAction.card.type;
  };
  for (let seed = 1; seed <= 40; seed++) {
    assert.equal(lost(['d128', 'd128', 'd64'], seed), 'd64');
    assert.equal(lost(['d128', 'ups'], seed), 'd128', 'il ne reste qu’elle à laisser');
  }
  const over = new Set(Array.from({ length: 40 }, (_, k) => lost(['d256', 'd64'], k + 1, { overflow: false })));
  assert.ok(over.has('d256'), 'trop grosse pour finir pile, elle peut partir');
});
test('Hotline : la carte annoncée est la carte reçue, la parade avant un Ctrl+Z', () => {
  for (const [bin, deck, card] of [[['ctrlz'], ['d64', 'backup'], 'backup'], [['ctrlz', 'backup'], ['d64'], 'backup'], [['d16'], ['ctrlz', 'd64'], 'ctrlz'], [['d16'], ['d64'], null]]) {
    const s = table({ hand: ['d16', 'd32'], hacker: true });
    s.players[0].battle.push(mk('crash'));
    Object.assign(s, { deck: deck.map(mk), discard: bin.map(mk) });
    assert.equal(viewFor(s, 0).supportCard, card);
    const before = s.players[0].hand.map((c) => c.id);
    assert.ok(applyAction(s, 0, { type: 'hotline' }).ok);
    const got = s.players[0].hand.find((c) => !before.includes(c.id));
    assert.equal(got.type, card ?? 'd64');
  }
  assert.equal(viewFor(table({ hand: ['d16'] }), 0).supportCard, null, 'rien à annoncer quand on ne peut pas appeler');
});

test('Hotline : un robot coincé depuis cinq tours appelle à coup sûr', () => {
  const s = table({ hand: ['d16', 'd64', 'd64', 'd64', 'd64', 'd128', 'd128'] });
  s.players[0].battle.push(mk('crash'));
  const choice = () => chooseAction(s, 0, 'normal', () => 0.99).type;
  s.players[0].tally.down = 4;
  assert.equal(choice(), 'discard');
  s.players[0].tally.down = 5;
  assert.equal(choice(), 'hotline');
  applyAction(s, 0, { type: 'discard', cardId: s.players[0].hand[0].id });
  assert.equal(s.players[0].tally.down, 6);
});
test('Hotline : seulement si rien en main ne répare la connexion, et la carte reçue est annoncée à tous', () => {
  const can = (battle, ...hand) => { const s = table({ hand: ['d16', ...hand] }); s.players[0].battle = battle.map(mk); return viewFor(s, 0).canHotline; };
  assert.equal(can(['allow', 'crash']), true);
  for (const repair of ['backup', 'standby', 'ctrlz']) assert.equal(can(['allow', 'crash'], repair), false, repair);
  assert.equal(can(['allow', 'crash'], 'allow', 'ups', 'splice'), true, 'une autre parade ne sert à rien');
  assert.equal(can([]), true);
  for (const repair of ['allow', 'root']) assert.equal(can([], repair), false, repair);
  const s = table({ hand: ['d16'] });
  s.players[0].battle.push(mk('crash'));
  assert.ok(applyAction(s, 0, { type: 'hotline' }).ok);
  assert.equal(viewFor(s, 1).lastAction.got, 'backup');
});
test('événements : jamais deux fois le même dans une manche tant qu’il en reste d’autres', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const s = createMatch({ players: ['a', 'b'].map((n) => ({ id: n, name: n })), seed, payloads: false });
    const seen = [];
    for (let k = 0; k < 400 && s.phase === 'play' && seen.length < 5; k++) {
      const n = s.lastEvent?.seq;
      applyAction(s, s.current, s.mustDraw ? { type: 'draw' } : { type: 'discard', cardId: s.players[s.current].hand[0].id });
      if (s.lastEvent && s.lastEvent.seq !== n) seen.push(s.lastEvent.id);
    }
    assert.ok(seen.length > 2);
    assert.equal(new Set(seen).size, seen.length, seen.join(', '));
  }
});

for (const id of Object.keys(EVENTS)) {
  test(`événement « ${EVENTS[id].name} » ne perd ni ne duplique de carte`, () => {
    const s = createMatch({ players: ['a', 'b', 'c'].map((n) => ({ id: n, name: n })), seed: 7, hacker: true, payloads: false });
    // Cartes prises dans la pioche, pour que le compte reste juste.
    const take = (t) => s.deck.splice(s.deck.findIndex((c) => c.type === t), 1)[0];
    s.players[0].battle = [take('allow')];
    s.players[1].battle = [take('allow'), take('digger')];
    s.players[2].speed = [take('throttle')];
    triggerEvent(s, id);
    assert.equal(every(s).length, 123);
    assert.equal(new Set(every(s).map((c) => c.id)).size, 123);
    if (id === 'dns') assert.ok(!isUp(s.players[0]));
    if (id === 'gates') assert.ok(s.players.every((p) => isUp(p) && !isLimited(p)));
    if (id === 'delivery') assert.ok(s.players.every((p) => p.hand.length === HAND_SIZE + 1));
    if (id === 'leak') assert.ok(viewFor(s, 0).players[1].openHand);
    if (EVENTS[id].duration) assert.equal(s.activeEvent.id, id);
  });
}
test('un événement dit à chacun la carte qu’il perd et celle qu’il reçoit, et seulement la sienne', () => {
  const s = createMatch({ players: ['a', 'b', 'c'].map((n) => ({ id: n, name: n })), seed: 7, payloads: false });
  const before = s.players.map((p) => p.hand.slice());
  triggerEvent(s, 'intern');
  s.players.forEach((p, i) => {
    const { lost, got, ...rest } = viewFor(s, i).lastEvent;
    assert.equal(lost, before[i].find((c) => !p.hand.includes(c)).type);
    assert.equal(got, p.hand.find((c) => !before[i].includes(c)).type);
    assert.deepEqual(Object.keys(rest), ['id', 'seq']);
  });
  triggerEvent(s, 'maintenance');
  assert.deepEqual(Object.keys(viewFor(s, 0).lastEvent), ['id', 'seq'], 'rien sur les cartes quand il n’y touche pas');
});
test('un événement qui fait piocher n’est pas tiré quand la pioche est presque vide', () => {
  const seen = new Set();
  for (let seed = 0; seed < 300; seed++) {
    const s = createMatch({ players: ['a', 'b', 'c'].map((n) => ({ id: n, name: n })), seed, payloads: false });
    Object.assign(s, { nextEventAt: 0, mustDraw: false, drew: true });
    s.discard.push(...s.deck.splice(2));
    applyAction(s, s.current, { type: 'discard', cardId: s.players[s.current].hand[0].id });
    assert.ok(s.lastEvent);
    seen.add(s.lastEvent.id);
  }
  assert.ok(seen.size >= 3);
  // Personne n'est connecté au premier tour : une panne DNS n'aurait aucun effet non plus.
  for (const id of seen) assert.ok(!EVENTS[id].draws && id !== 'dns', id);
});
test('Heures creuses : 16 bytes de plus par carte, sans jamais bloquer celle qui termine', () => {
  const s = table({ hand: ['d64'] });
  triggerEvent(s, 'happyhour');
  play(s, 0, 'd64');
  assert.equal(total(s.players[0]), 80);
  const t = table({ hand: ['d64'], dist: [['d256', 'd256', 'd128', 'd128', 'd128', 'd64']], overflow: false });
  triggerEvent(t, 'happyhour');
  assert.equal(transferGain(t, 0, t.players[0].hand[0]), 64);
  play(t, 0, 'd64');
  assert.equal(total(t.players[0]), 1024);
});

test('chaque fichier envoyé donne son avantage à la manche suivante', () => {
  for (const [file, f] of Object.entries(FILES)) {
    const s = table({ hand: ['d64'], dist: [['d256', 'd256', 'd128', 'd128', 'd128', 'd64']], payloads: true });
    s.players[0].file = file;
    play(s, 0, 'd64');
    nextRound(s);
    const [me, ...others] = s.players;
    assert.deepEqual(viewFor(s, 1).perks, [{ by: 0, perk: f.perk, file }], 'l’avantage est annoncé à toute la table');
    if (f.perk === 'extra') assert.equal(me.hand.length, HAND_SIZE + 1);
    if (f.perk === 'allow') assert.ok(isUp(me));
    if (f.perk === 'bytes') assert.equal(total(me), 64);
    if (f.perk === 'throttle') assert.ok(others.every(isLimited) && !isLimited(me));
    assert.equal(every(s).length, 101);
  }
});
test('l’avantage « Adversaires bridés » touche tout le monde, à chaque fois', () => {
  const file = Object.keys(FILES).find((k) => FILES[k].perk === 'throttle');
  for (let seed = 0; seed < 40; seed++) {
    const s = table({ players: 4, hand: ['d64'], dist: [['d256', 'd256', 'd128', 'd64']], payloads: true, seed });
    s.players[0].file = file;
    play(s, 0, 'd64');
    decideExtension(s, 0, false);
    nextRound(s);
    assert.deepEqual(s.players.map(isLimited), [false, true, true, true]);
  }
});
test('l’avantage « Adversaires bridés » dure trois tours ; un Throttle joué ensuite, lui, reste', () => {
  const s = createMatch({ players: ['a', 'b', 'c'].map((n) => ({ id: n, name: n })), seed: 5, events: false, contracts: false });
  Object.assign(s, { phase: 'roundOver', pendingPerks: { 0: 'throttle' } });
  startRound(s);
  const cards = every(s).length;
  const turn = () => {
    if (s.mustDraw) applyAction(s, s.current, { type: 'draw' });
    assert.ok(applyAction(s, s.current, { type: 'discard', cardId: s.players[s.current].hand[0].id }).ok);
  };
  assert.deepEqual([0, 1, 2].map((i) => viewFor(s, 0).players[i].limitedFor), [null, 3, 3]);
  for (const left of [2, 1]) {
    for (let k = 0; k < 3; k++) turn();
    assert.deepEqual([1, 2].map((i) => viewFor(s, i).players[i].limitedFor), [left, left]);
  }
  for (let k = 0; k < 3; k++) turn();
  assert.deepEqual(s.players.map(isLimited), [false, false, false]);
  assert.equal(every(s).length, cards, 'la carte rejoint la corbeille');
  s.players[1].speed.push(mk('throttle'));
  for (let k = 0; k < 15; k++) turn();
  assert.equal(isLimited(s.players[1]), true);
  assert.equal(viewFor(s, 1).players[1].limitedFor, null);
});

// ------------------------------------------------------------------ vues et sauvegarde

test('la vue d’un joueur ne contient ni la pioche ni la main des autres', () => {
  const s = createMatch({ players: ['a', 'b', 'c'].map((n) => ({ id: n, name: n })), seed: 3, hacker: true });
  const seen = JSON.stringify(viewFor(s, 0));
  for (const c of [...s.deck, ...s.players[1].hand, ...s.players[2].hand]) assert.ok(!seen.includes(`"${c.id}"`), `${c.id} est visible`);
});

test('une partie sauvegardée en JSON reprend à l’identique', () => {
  const s = createMatch({ players: ['a', 'b'].map((n) => ({ id: n, name: n })), seed: 9, hacker: true });
  const copy = JSON.parse(JSON.stringify(s));
  for (const st of [s, copy]) {
    for (let k = 0; k < 40 && st.phase === 'play'; k++) {
      const i = st.current;
      if (st.mustDraw) applyAction(st, i, { type: 'draw' });
      else {
        const c = st.players[i].hand.find((x) => playOptions(st, i, x).targets.length);
        applyAction(st, i, c ? { type: 'play', cardId: c.id, target: playOptions(st, i, c).targets[0] } : { type: 'discard', cardId: st.players[i].hand[0].id });
      }
      delete st.turnStartedAt;
    }
  }
  assert.deepEqual(copy, s);
});

/** Range `game` dans un faux localStorage et relit la partie sauvegardée. */
function reload(t, game) {
  globalThis.localStorage = { getItem: () => (typeof game === 'string' ? game : JSON.stringify(game)) };
  t.after(() => { delete globalThis.localStorage; });
  return savedGame();
}
const saved = (version, state) => ({ version, me: { name: 'ada' }, bots: [{ name: 'Clippy', level: 'normal' }], settings: {}, state: JSON.parse(JSON.stringify(state)) });

test('une partie laissée en cours dans un ancien format se reprend', (t) => {
  const s = table({ players: 2, hand: ['d64'], contracts: true });
  s.log.push({ seq: 1, kind: 'system', text: 'Manche 1 : départ.' });
  s.captcha = { seat: 0, kind: 'light', tiles: ['light', 'borne', 'digger', 'cone', 'hydrant', 'crossing', 'light', 'light', 'borne'] };
  s.phase = 'captcha';
  s.roundResult = { rows: [{ lines: [{ key: 'dist', label: 'Bytes transférés', pts: 64 }, { key: 'contract:zen', label: 'Contrat : Conduite apaisée', pts: 150 }] }] };

  const g = reload(t, saved(2, s));
  assert.equal(g.version, 4);
  assert.deepEqual(captchaAnswer(g.state), captchaAnswer(s), 'les bonnes cases restent les mêmes');
  assert.deepEqual(g.state.captcha.tiles, ['floppy', 'mouse', 'cat', 'toaster', 'server', 'bsod', 'floppy', 'floppy', 'mouse']);
  assert.equal(g.state.roundResult.rows[0].lines[1].label, `Contrat : ${CONTRACTS.zen.name}`);
  assert.deepEqual(g.state.log, []);
  assert.deepEqual(g.state.players.map((p) => p.hand), JSON.parse(JSON.stringify(s.players.map((p) => p.hand))));
});

test('une partie de la version 2.0 garde ses règles et ses contrats remplis', (t) => {
  const s = table({ players: 2, hand: ['d64'], reconnect: false, overflow: false });
  s.contracts = [{ id: 'quickfix', by: null }, { id: 'zen', by: 1 }];
  delete s.filled; delete s.perks; delete s.config.reconnect; delete s.config.overflow;
  s.pendingPerks = { 1: 'bytes32' };
  for (const p of s.players) p.tally = { attacks: 1, hits: 0, bonds: 0, streak: 0, quickfix: false };

  const { state } = reload(t, saved(3, s));
  assert.deepEqual(state.contracts.map((c) => c.id), ['fixes', 'zen']);
  assert.deepEqual(state.filled, [{ id: 'zen', by: 1 }], 'ses points comptent toujours');
  assert.deepEqual(state.pendingPerks, { 1: 'bytes' }, 'l’avantage gagné n’est pas perdu');
  const v = viewFor(state, 0);
  assert.deepEqual(v.contracts[0].progress[0], [0, 2, true]);
  assert.ok(!v.config.reconnect && !v.config.overflow);
});

test('une sauvegarde illisible ou abîmée est ignorée', (t) => {
  const s = table({ players: 2, hand: ['d64'], contracts: true });
  assert.ok(reload(t, saved(4, s)), 'la même, intacte, se reprend');
  const broken = (change) => { const g = saved(4, s); change(g); return reload(t, g); };
  assert.equal(reload(t, '{'), null);
  assert.equal(reload(t, 'null'), null);
  assert.equal(reload(t, saved(1, s)), null, 'format de la version 1');
  assert.equal(reload(t, saved(9, s)), null, 'format d’une version à venir');
  assert.equal(broken((g) => { delete g.state; }), null);
  assert.equal(broken((g) => { g.bots = []; }), null, 'un robot manque');
  assert.equal(broken((g) => { g.state.players[0].hand[0].type = 'joker'; }), null, 'une carte inconnue');
  assert.equal(broken((g) => { g.state.contracts[0].id = 'lune'; }), null, 'un contrat inconnu');
});
