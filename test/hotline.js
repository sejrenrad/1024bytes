// Statistiques de la Hotline sur des parties robot contre robot.
import { createMatch, applyAction, decideExtension, HOTLINE } from '../public/js/engine.js';
import { chooseAction } from '../public/js/bot.js';

// node test/hotline.js [answer] [competent]
if (process.argv[2]) HOTLINE.answer = Number(process.argv[2]);
if (process.argv[3]) HOTLINE.competent = Number(process.argv[3]);
const out = { none: 0, good: 0, bad: 0 };
let rounds = 0;
let turns = 0;
for (let g = 0; g < 400; g++) {
  const s = createMatch({ players: ['HAL 9000', 'Clippy', 'Bender'].map((n, i) => ({ id: 'p' + i, name: n, isBot: true, difficulty: 'normal' })), targetScore: 0, seed: g, hotline: true });
  while (s.phase === 'play' || s.phase === 'extension') {
    if (s.phase === 'extension') { decideExtension(s, s.current, false); continue; }
    if (s.mustDraw) { applyAction(s, s.current, { type: 'draw' }); continue; }
    const r = applyAction(s, s.current, chooseAction(s, s.current, 'normal'));
    if (!r.ok) throw new Error(r.error);
    turns++;
    if (s.lastAction?.type === 'hotline') out[s.lastAction.outcome]++;
  }
  rounds++;
}
const calls = out.none + out.good + out.bad;
console.log(`appels par manche : ${(calls / rounds).toFixed(1)} · personne ne répond ${(100 * out.none / calls).toFixed(0)} % · débloque ${(100 * out.good / calls).toFixed(0)} % · se plante ${(100 * out.bad / calls).toFixed(0)} % · ${(turns / rounds).toFixed(0)} actions/manche`);
