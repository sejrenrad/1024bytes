// Force des niveaux de robots : écart moyen de points par manche, mêmes donnes jouées des deux côtés.
//   node test/levels.js [stable|beta|nightly] [secondes par duel] [graine]
import { createMatch, applyAction, decideExtension } from '../public/js/engine.js';
import { chooseAction, chooseExtension, solveCaptcha } from '../public/js/bot.js';

const RULES = {
  stable: { hacker: false, events: false, bonding: false, contracts: false, hotline: false, payloads: false, reconnect: false, overflow: false },
  beta: {},
  nightly: { hacker: true },
};
const [ruleName = 'beta', seconds = 25, seed = 0] = process.argv.slice(2);

/** Une manche ; renvoie les points de chaque siège. */
function round(levels, k) {
  const s = createMatch({ players: levels.map((l, i) => ({ id: `p${i}`, name: `Robot ${i}`, isBot: true, difficulty: l })), targetScore: 0, seed: Number(seed) + k * 7919, ...RULES[ruleName] });
  while (s.phase !== 'matchOver') {
    const i = s.current;
    if (s.phase === 'extension') { decideExtension(s, i, chooseExtension(s, i, levels[i])); continue; }
    const a = s.phase === 'captcha' ? { type: 'captcha', picks: solveCaptcha(s, levels[i]) } : s.mustDraw ? { type: 'draw' } : chooseAction(s, i, levels[i]);
    const res = applyAction(s, i, a);
    if (!res.ok) throw new Error(res.error);
  }
  return s.roundResult.rows.map((r) => r.sum);
}

for (const [strong, weak] of [['hard', 'normal'], ['normal', 'easy']]) {
  const start = performance.now();
  const gaps = [];
  let won = 0;
  for (let k = 0; performance.now() - start < seconds * 1000; k++) {
    const [a, b] = round([strong, weak], k);
    const [c, d] = round([weak, strong], k);
    won += (a > b) + (d > c);
    gaps.push((a - b + d - c) / 2); // la même donne, vue des deux sièges
  }
  const mean = gaps.reduce((x, y) => x + y, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((x, y) => x + (y - mean) ** 2, 0) / (gaps.length - 1));
  console.log(`${ruleName} : ${strong} − ${weak} = ${mean.toFixed(0)} ± ${(1.96 * sd / Math.sqrt(gaps.length)).toFixed(0)} points par manche, ${(50 * won / gaps.length).toFixed(0)} % de manches gagnées (${2 * gaps.length} manches)`);
}
