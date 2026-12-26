// Simulation robot contre robot : vérifie les invariants du moteur et compare les niveaux d'IA.
import { createMatch, applyAction, nextRound, decideExtension, total, goal } from '../public/js/engine.js';
import { chooseAction, chooseExtension } from '../public/js/bot.js';
import { TARGET } from '../public/js/cards.js';

const N = Number(process.argv[2] || 2000);
const levelsSets = [['hard', 'easy'], ['hard', 'normal'], ['normal', 'easy'], ['hard', 'normal', 'easy'], ['normal', 'normal', 'normal', 'normal']];

function countCards(s) {
  return s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length + p.battle.length + p.speed.length + p.dist.length + p.safeties.length, 0);
}

let rounds = 0, completed = 0, cf = 0, actions = 0, ext = 0;
for (const levels of levelsSets) {
  const wins = levels.map(() => 0);
  for (let g = 0; g < N / levelsSets.length; g++) {
    const hacker = g % 2 === 1; // une partie sur deux en mode Hacker + événements
    const s = createMatch({ players: levels.map((l, i) => ({ id: 'p' + i, name: ['HAL 9000', 'Skynet', 'Bender', 'ELIZA'][i], isBot: true, difficulty: l })), targetScore: 5000, seed: g * 7919 + levels.length, hacker, events: hacker });
    let guard = 0;
    while (s.phase !== 'matchOver') {
      if (s.phase === 'roundOver') { nextRound(s); continue; }
      const i = s.current;
      if (s.phase === 'extension') { const e = chooseExtension(s, i, levels[i]); if (e) ext++; decideExtension(s, i, e); continue; }
      if (s.mustDraw) { const d = applyAction(s, i, { type: 'draw' }); if (!d.ok) throw new Error(d.error); continue; }
      const a = chooseAction(s, i, levels[i]);
      const r = applyAction(s, i, a);
      actions++;
      if (!r.ok) throw new Error('Action illégale du robot: ' + r.error + ' ' + JSON.stringify(a));
      if (s.lastAction?.coupFourre) cf++;
      if (countCards(s) !== (s.config.hacker ? 121 : 106)) throw new Error('Cartes perdues: ' + countCards(s));
      for (const p of s.players) {
        if (total(p) > goal(s)) throw new Error('Dépassement');
        if (p.hand.length > 11) throw new Error('Main trop grande');
      }
      if (s.phase === 'roundOver' || s.phase === 'matchOver') { rounds++; if (s.roundResult.winner != null) completed++; }
      if (++guard > 20000) throw new Error('Partie bloquée');
    }
    const best = Math.max(...s.players.map((p) => p.score));
    s.players.forEach((p, i) => { if (p.score === best) wins[i]++; });
  }
  console.log(levels.join(' vs ').padEnd(30), '→ victoires', wins.join(' / '));
}
console.log(`manches: ${rounds}, terminées: ${(100 * completed / rounds).toFixed(1)}%, coups fourrés: ${cf}, allonges: ${ext}, actions: ${actions}`);
console.log('OK');
