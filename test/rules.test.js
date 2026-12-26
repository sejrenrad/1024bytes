// Règles du jeu, une par une, sur des situations montées à la main.
//   node --test test/rules.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatch, applyAction, decideExtension, nextRound, triggerEvent, viewFor, playOptions, bondPartner, contractProgress,
  captchaAnswer, total, goal, isUp, isLimited, statusOf, canPass, SCORING, HOTLINE, HAND_SIZE, MAX_RESHUFFLES,
} from '../public/js/engine.js';
import { CARD_TYPES, FAMILIES, buildDeck } from '../public/js/cards.js';
import { CONTRACTS } from '../public/js/contracts.js';
import { EVENTS } from '../public/js/events.js';
import { FILES } from '../public/js/files.js';
import { savedGame } from '../public/js/session.js';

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

test('le paquet compte 106 cartes, 128 avec les Hacks, toutes distinctes', () => {
  assert.equal(buildDeck().length, 106);
  const full = buildDeck({ hacker: true });
  assert.equal(full.length, 128);
  assert.equal(new Set(full.map((c) => c.id)).size, 128);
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
    const s = table({ players: 2, hand: [f.hazard], foes: [[f.remedy, 'allow', 'd16']] });
    play(s, 0, f.hazard, { target: 1 });
    assert.deepEqual(statusOf(s.players[1]), { code: 'blocked', hazard: f.hazard });
    s.mustDraw = false;
    refused(s, 1, 'd16');
    play(s, 1, f.remedy);
    // Un ALLOW répare un DENY et ouvre la connexion d'un coup ; les autres parades demandent encore un ALLOW.
    assert.equal(isUp(s.players[1]), f.remedy === 'allow');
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

test('on ne pose que deux Fibres et on ne dépasse jamais l’objectif', () => {
  const s = table({ hand: ['d256', 'd128'], dist: [['d256', 'd256']] });
  refused(s, 0, 'd256');
  const t = table({ hand: ['d256', 'd64'], dist: [['d256', 'd128', 'd128', 'd128', 'd128', 'd128', 'd64']] });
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

// ------------------------------------------------------------------ contrats

const CONTRACT_CASES = {
  half: (s) => { s.players[0].dist = lay(['d256', 'd128', 'd64']); s.players[0].hand = [mk('d64')]; play(s, 0, 'd64'); },
  zen: (s) => { s.players[0].dist = lay(['d256', 'd128', 'd64']); s.players[0].hand = [mk('d64')]; play(s, 0, 'd64'); },
  powers: (s) => { s.players[0].dist = lay(['d16', 'd32', 'd64']); s.players[0].hand = [mk('d128')]; play(s, 0, 'd128'); },
  dialup: (s) => { s.players[0].dist = lay(['d16']); s.players[0].hand = [mk('d16'), mk('d16')]; play(s, 0, 'd16', { pairId: s.players[0].hand[1].id }); },
  fiber: (s) => { s.players[0].hand = [mk('d256')]; play(s, 0, 'd256'); },
  bond: (s) => { s.players[0].tally.bonds = 1; s.players[0].hand = [mk('d16'), mk('d16')]; play(s, 0, 'd16', { pairId: s.players[0].hand[1].id }); },
  quickfix: (s) => {
    s.current = 1; s.players[1].hand = [mk('digger')]; s.players[0].hand = [mk('splice')];
    play(s, 1, 'digger', { target: 0 });
    while (s.current !== 0) { if (s.mustDraw) applyAction(s, s.current, { type: 'draw' }); applyAction(s, s.current, { type: 'discard', cardId: s.players[s.current].hand[0].id }); }
    s.mustDraw = false;
    play(s, 0, 'splice');
  },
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
    s.phase = 'play'; s.current = 0; s.mustDraw = false;
    s.players[0].battle = [mk('allow')];
    s.players[0].dist = lay(['d256', 'd256', 'd128', 'd128', 'd128', 'd64']);
    s.players[0].hand = [mk('d64')];
    play(s, 0, 'd64');
    assert.equal(s.roundResult.rows[0].lines.find((l) => l.key === `contract:${id}`).pts, CONTRACTS[id].pts);
  });
}
test('tous les contrats ont leur cas de test', () => assert.deepEqual(Object.keys(CONTRACT_CASES).sort(), Object.keys(CONTRACTS).sort()));
test('White hat est perdu dès la première attaque', () => {
  const s = table({ contracts: true, hand: ['deny'] });
  s.contracts = [{ id: 'zen', by: null }];
  play(s, 0, 'deny', { target: 1 });
  assert.equal(contractProgress(s, s.players[0], 'zen')[2], false);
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
  assert.ok(s.lastAction.proxied);
  assert.equal(statusOf(s.players[0]).code, 'blocked');
  assert.ok(isUp(s.players[1]));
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
});
test('DDoS retire l’ALLOW des adversaires connectés', () => {
  const s = hack({ hand: ['ddos'] });
  s.players[2].safeties = [mk('root')];
  play(s, 0, 'ddos');
  assert.deepEqual(s.players.map(isUp), [true, false, true]);
});
test('Captcha : réussi, on garde son tour ; raté, on le perd', () => {
  for (const good of [true, false]) {
    const s = hack({ hand: ['captcha'] });
    play(s, 0, 'captcha', { target: 1 });
    assert.equal(s.phase, 'captcha');
    assert.equal(viewFor(s, 0).captcha.tiles, undefined, 'les autres ne voient pas la grille');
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

// ------------------------------------------------------------------ hotline, événements réseau, fichiers

test('Hotline : connexion coupée seulement, et jamais une botte', () => {
  const s = table({ hand: ['ups', 'd16'] });
  assert.equal(applyAction(s, 0, { type: 'hotline' }).ok, false);
  s.players[0].battle.push(mk('crash'));
  const was = { ...HOTLINE };
  Object.assign(HOTLINE, { answer: 1, competent: 1 });
  try { assert.ok(applyAction(s, 0, { type: 'hotline' }).ok); } finally { Object.assign(HOTLINE, was); }
  assert.equal(s.lastAction.card.type, 'd16');
  assert.equal(s.lastAction.outcome, 'good');
  assert.ok(s.players[0].hand.some((c) => c.type === 'backup' || c.type === 'ctrlz'));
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
    assert.equal(every(s).length, 128);
    assert.equal(new Set(every(s).map((c) => c.id)).size, 128);
    if (id === 'dns') assert.ok(!isUp(s.players[0]));
    if (id === 'gates') assert.ok(s.players.every((p) => isUp(p) && !isLimited(p)));
    if (id === 'delivery') assert.ok(s.players.every((p) => p.hand.length === HAND_SIZE + 1));
    if (id === 'leak') assert.ok(viewFor(s, 0).players[1].openHand);
    if (EVENTS[id].duration) assert.equal(s.activeEvent.id, id);
  });
}
test('Heures creuses : 16 bytes de plus par carte', () => {
  const s = table({ hand: ['d64'] });
  triggerEvent(s, 'happyhour');
  play(s, 0, 'd64');
  assert.equal(total(s.players[0]), 80);
});

test('chaque fichier envoyé donne son avantage à la manche suivante', () => {
  for (const [file, f] of Object.entries(FILES)) {
    const s = table({ hand: ['d64'], dist: [['d256', 'd256', 'd128', 'd128', 'd128', 'd64']], payloads: true });
    s.players[0].file = file;
    play(s, 0, 'd64');
    nextRound(s);
    const [me, ...others] = s.players;
    if (f.perk === 'extra') assert.equal(me.hand.length, HAND_SIZE + 1);
    if (f.perk === 'allow') assert.ok(isUp(me));
    if (f.perk === 'bytes32') assert.equal(total(me), 32);
    if (f.perk === 'throttle') assert.ok(others.every(isLimited) && !isLimited(me));
    assert.equal(every(s).length, 106);
  }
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

test('une partie laissée en cours dans la version 2 se reprend', (t) => {
  const s = table({ players: 2, hand: ['d64'], contracts: true });
  s.log.push({ seq: 1, kind: 'system', text: 'Manche 1 : départ.' });
  s.captcha = { seat: 0, kind: 'light', tiles: ['light', 'borne', 'digger', 'cone', 'hydrant', 'crossing', 'light', 'light', 'borne'] };
  s.phase = 'captcha';
  s.roundResult = { rows: [{ lines: [{ key: 'dist', label: 'Bytes transférés', pts: 64 }, { key: 'contract:zen', label: 'Contrat : Conduite apaisée', pts: 150 }] }] };
  const save = (version, state) => JSON.stringify({ version, me: { name: 'ada' }, bots: [], settings: {}, state });
  let stored = save(2, s);
  globalThis.localStorage = { getItem: () => stored };
  t.after(() => { delete globalThis.localStorage; });

  const g = savedGame();
  assert.equal(g.version, 3);
  assert.deepEqual(captchaAnswer(g.state), captchaAnswer(s), 'les bonnes cases restent les mêmes');
  assert.deepEqual(g.state.captcha.tiles, ['floppy', 'mouse', 'cat', 'toaster', 'server', 'bsod', 'floppy', 'floppy', 'mouse']);
  assert.equal(g.state.roundResult.rows[0].lines[1].label, `Contrat : ${CONTRACTS.zen.name}`);
  assert.deepEqual(g.state.log, []);
  assert.deepEqual(g.state.players, JSON.parse(JSON.stringify(s.players)));

  stored = save(3, s); assert.equal(savedGame().state.captcha.kind, 'light', 'une sauvegarde à jour n’est pas retouchée');
  stored = save(1, s); assert.equal(savedGame(), null);
  stored = '{'; assert.equal(savedGame(), null);
});
