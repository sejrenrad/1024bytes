// Équilibrage des niveaux, à personnalité égale (robots « génériques »).
//   node test/levels.js [hacker] [hotline]
import { createMatch, applyAction, nextRound, decideExtension } from '../public/js/engine.js';
import { chooseAction, chooseExtension } from '../public/js/bot.js';

const hacker = process.argv[2] === '1';
const hotline = process.argv[3] !== '0';
const pairs = [['hard', 'easy'], ['hard', 'normal'], ['normal', 'easy']];
for (const levels of pairs) {
  const wins = [0, 0];
  for (let g = 0; g < 1000; g++) {
    // alterne les places pour neutraliser l'avantage de position
    const order = g % 2 ? [1, 0] : [0, 1];
    const s = createMatch({ players: order.map((k, i) => ({ id: 'p' + i, name: `Bot${i}`, isBot: true, difficulty: levels[k] })), targetScore: 2500, seed: g, hacker, events: hacker, hotline });
    while (s.phase !== 'matchOver') {
      if (s.phase === 'roundOver') { nextRound(s); continue; }
      const i = s.current;
      const lvl = levels[order[i]];
      if (s.phase === 'extension') { decideExtension(s, i, chooseExtension(s, i, lvl)); continue; }
      if (s.mustDraw) { applyAction(s, i, { type: 'draw' }); continue; }
      const r = applyAction(s, i, chooseAction(s, i, lvl));
      if (!r.ok) throw new Error(r.error);
    }
    const best = Math.max(...s.players.map((p) => p.score));
    s.players.forEach((p, i) => { if (p.score === best) wins[order[i]]++; });
  }
  console.log(`${levels.join(' vs ').padEnd(16)} → ${wins[0]} / ${wins[1]}`);
}
