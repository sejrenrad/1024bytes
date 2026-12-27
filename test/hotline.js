// Appels à la hotline par manche, entre robots.
//   node test/hotline.js [manches]
import { createMatch, applyAction, decideExtension } from '../public/js/engine.js';
import { chooseAction } from '../public/js/bot.js';

const rounds = Number(process.argv[2]) || 1000;
const out = { good: 0, bad: 0 };
let turns = 0;
for (let g = 0; g < rounds; g++) {
  const s = createMatch({ players: ['HAL 9000', 'Clippy', 'Bender'].map((n, i) => ({ id: 'p' + i, name: n, isBot: true, difficulty: 'normal' })), targetScore: 0, seed: g });
  while (s.phase === 'play' || s.phase === 'extension') {
    if (s.phase === 'extension') { decideExtension(s, s.current, false); continue; }
    if (s.mustDraw) { applyAction(s, s.current, { type: 'draw' }); continue; }
    const r = applyAction(s, s.current, chooseAction(s, s.current, 'normal'));
    if (!r.ok) throw new Error(r.error);
    turns++;
    if (s.lastAction?.type === 'hotline') out[s.lastAction.outcome]++;
  }
}
const calls = out.good + out.bad;
console.log(`appels par manche : ${(calls / rounds).toFixed(1)} · bonne carte ${(100 * out.good / calls).toFixed(0)} % · ${(turns / rounds).toFixed(0)} coups par manche`);
