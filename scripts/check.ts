// The full check: the quick gate's steps (without its 10 s limit) and the slow ones (ink-light, board-light, webkit).
// It never blocks
// a publish; it runs every step even after a failure, writes its result to .check-status (gitignored) and prints it,
// so that
// .githooks/pre-push can warn loudly when the last full check failed or is old. Exit 1 if any step failed.
//   npm run check
import { writeFileSync } from 'node:fs';
import { type Outcome, report, runSteps, type Step, secs } from './steps.ts';

const npm = (name: string) => `npm run --silent ${name}`;
const fast: Step[] = [
  { name: 'build', cmd: npm('build') },
  { name: 'typecheck', cmd: npm('typecheck') },
  { name: 'lint', cmd: npm('lint') },
  { name: 'test', cmd: npm('test'), after: ['build'] },
  { name: 'smoke', cmd: 'node scripts/smoke.ts --budget 60000', after: ['build'] },
];
// the look checks are Chrome pages that must not share the machine with each other: one after another
const slow: Step[] = [
  { name: 'ink-light', cmd: npm('ink-light') },
  { name: 'board-light', cmd: npm('board-light'), after: ['ink-light'] },
  { name: 'webkit', cmd: npm('webkit'), after: ['board-light'] },
  { name: 'terrain-same', cmd: npm('terrain-same'), after: ['webkit'] },
];
// "after" passes only when the step before it passed; a look check that failed must not hide the next,
// so each runs on its own
const a = await runSteps(fast, null);
const b: Outcome[] = [];
let bms = 0;
for (const s of slow) {
  const r = await runSteps([{ ...s, after: [] }], null);
  b.push(...r.outcomes);
  bms += r.ms;
}
const outcomes = [...a.outcomes, ...b];
const ms = a.ms + bms;
const ok = report(outcomes);
const failing = outcomes.filter((o) => !o.ok).map((o) => o.name);
writeFileSync(
  new URL('../.check-status', import.meta.url),
  `${JSON.stringify({ time: new Date().toISOString(), ok, seconds: Math.round(ms / 1000), failing })}\n`,
);
process.stdout.write(`check: ${ok ? 'passed' : `FAILED: ${failing.join(', ')}`} in ${secs(ms)}\n`);
process.exit(ok ? 0 : 1);
