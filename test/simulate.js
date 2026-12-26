// Robots contre robots : vérifie les invariants du moteur à chaque coup et mesure l'équilibre.
//   node test/simulate.js [stable|beta|nightly] [parties par configuration] [graine]
import {
  createMatch, applyAction, nextRound, decideExtension, viewFor, total, goal, count256,
} from '../public/js/engine.js';
import { chooseAction, chooseExtension, solveCaptcha, LOOKAHEAD } from '../public/js/bot.js';
import { MAX_256 } from '../public/js/cards.js';

const RULES = {
  stable: { hacker: false, events: false, bonding: false, contracts: false, hotline: false, payloads: false },
  beta: { hacker: false, events: true, bonding: true, contracts: true, hotline: true, payloads: true },
  nightly: { hacker: true, events: true, bonding: true, contracts: true, hotline: true, payloads: true },
};
const [ruleName = 'beta', games = 40, seed = 0] = process.argv.slice(2);
const rules = RULES[ruleName];
if (!rules) throw new Error(`Règles inconnues : ${ruleName} (${Object.keys(RULES).join(', ')})`);
const N = Number(games);
const SEED = Number(seed);
const DECK = rules.hacker ? 128 : 106;
const NAMES = ['HAL 9000', 'Skynet', 'Bender', 'ELIZA'];
const TABLES = [['hard', 'easy'], ['hard', 'normal'], ['hard', 'normal', 'easy'], ['normal', 'normal', 'normal', 'normal']];
LOOKAHEAD.playouts = 3; // le BOFH anticipe à peine : on cherche des bugs, pas de bons coups

// Les robots tirent au sort eux aussi : une graine unique rend chaque simulation rejouable.
let dice = SEED + 1;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), dice | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const cards = (s) => [...s.deck, ...s.discard, ...s.players.flatMap((p) => [...p.hand, ...p.battle, ...p.speed, ...p.dist, ...p.safeties])];
const must = (ok, why) => { if (!ok) throw new Error(`${why} (règles ${ruleName}, graine ${SEED})`); };

function check(s, step) {
  const all = cards(s);
  must(all.length === DECK, `Cartes perdues : ${all.length}/${DECK}`);
  must(new Set(all.map((c) => c.id)).size === DECK, 'Carte dupliquée');
  for (const p of s.players) {
    must(total(p) <= goal(s), 'Objectif dépassé');
    must(total(p) % 16 === 0, 'Total non multiple de 16');
    must(count256(p) <= MAX_256, 'Trop de Fibres');
    must(p.hand.length <= 13, `Main trop grande : ${p.hand.length}`);
    must(new Set(p.safeties.map((c) => c.type)).size === p.safeties.length, 'Botte posée deux fois');
    must(p.score === s.history.reduce((sum, h) => sum + h.sums[s.players.indexOf(p)], 0), 'Score différent de la somme des manches');
  }
  if (step % 25) return;
  // Ce que voit un joueur ne contient aucune carte cachée, et l'état survit à une sauvegarde.
  // (La carte jouée à l'instant reste affichée, même si la corbeille vient d'être recyclée avec elle.)
  const seen = JSON.stringify(viewFor(s, 0));
  const justPlayed = [s.lastAction?.card?.id, s.lastAction?.pair?.id];
  for (const c of [...s.deck, ...s.players.slice(1).flatMap((p) => p.hand)]) must(justPlayed.includes(c.id) || !seen.includes(`"${c.id}"`), `Carte cachée visible : ${c.id}`);
  const saved = JSON.stringify(s);
  must(JSON.stringify(JSON.parse(saved)) === saved, 'État non sérialisable');
}

for (const levels of TABLES) {
  const wins = levels.map(() => 0);
  const m = { rounds: 0, done: 0, moves: 0, hotfix: 0, bonds: 0, pass: 0, contracts: 0, captcha: 0, failed: 0 };
  for (let g = 0; g < N; g++) {
    const s = createMatch({ players: levels.map((l, i) => ({ id: `p${i}`, name: NAMES[i], isBot: true, difficulty: l })), targetScore: 5000, seed: SEED + g * 7919 + levels.length, ...rules });
    let step = 0;
    while (s.phase !== 'matchOver') {
      must(++step < 40000, 'Partie bloquée');
      if (s.phase === 'roundOver') { nextRound(s); continue; }
      const i = s.current;
      let res;
      if (s.phase === 'extension') res = decideExtension(s, i, chooseExtension(s, i, levels[i]));
      else {
        const a = s.phase === 'captcha' ? { type: 'captcha', picks: solveCaptcha(s, levels[i]) } : s.mustDraw ? { type: 'draw' } : chooseAction(s, i, levels[i]);
        res = applyAction(s, i, a);
        must(res.ok, `Coup refusé au robot : ${res.error} ${JSON.stringify(a)}`);
        if (a.type !== 'draw') m.moves++;
        if (a.type === 'pass') m.pass++;
        if (a.type === 'captcha') { m.captcha++; if (!s.lastAction?.ok) m.failed++; }
        if (s.lastAction?.coupFourre) m.hotfix++;
        if (s.lastAction?.pair) m.bonds++;
      }
      must(res.ok, res.error);
      check(s, step);
      if (s.phase === 'roundOver' || s.phase === 'matchOver') {
        m.rounds++;
        m.contracts += s.contracts.filter((c) => c.by != null).length;
        if (s.roundResult.winner != null) m.done++;
      }
    }
    const best = Math.max(...s.players.map((p) => p.score));
    s.players.forEach((p, i) => { if (p.score === best) wins[i]++; });
  }
  const per = (x) => (x / m.rounds).toFixed(1);
  console.log(`${ruleName.padEnd(10)} ${levels.join('/').padEnd(28)} victoires ${wins.join('/').padEnd(12)} manches terminées ${(100 * m.done / m.rounds).toFixed(0).padStart(3)} %, ${per(m.moves)} coups ; par manche : hotfix ${per(m.hotfix)}, agrégations ${per(m.bonds)}, passes ${per(m.pass)}, contrats ${per(m.contracts)}${m.captcha ? `, captchas ${per(m.captcha)} (ratés ${(100 * m.failed / m.captcha).toFixed(0)} %)` : ''}`);
}
