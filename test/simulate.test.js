// Les trois versions des règles, simulés en parallèle (voir simulate.js).
//   node --test test/simulate.test.js
import test from 'node:test';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const script = fileURLToPath(new URL('./simulate.js', import.meta.url));

test('des parties entières entre robots respectent toutes les règles', { concurrency: true }, async (t) => {
  await Promise.all(['stable', 'beta', 'nightly'].map((rules) => t.test(rules, async (sub) => {
    const { stdout } = await run(process.execPath, [script, rules, process.env.GAMES || '25']);
    stdout.trim().split('\n').forEach((line) => sub.diagnostic(line));
  })));
});
