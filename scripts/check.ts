// The full check: Arising's tests and lints, Landfall's tests, and the smoke of every page with a longer budget
// than the quick gate's. It never blocks a publish; it runs every step even after a failure, writes its result to
// .check-status (gitignored) and prints it, so that .githooks/pre-push can warn loudly when the last full check failed
// or is old. Exit 1 if any step failed.
// The abandoned demos' checks (ink-light, board-light, webkit, terrain-same, npm run test:demos) are not in it
// (Shawn, 2026-12-15: the demos stay, their checks are run by hand).
//   npm run check
import { writeFileSync } from 'node:fs';
import { report, runSteps, type Step, secs } from './steps.ts';

const npm = (name: string) => `npm run --silent ${name}`;
const fast: Step[] = [
  { name: 'build', cmd: npm('build') },
  { name: 'typecheck', cmd: npm('typecheck') },
  { name: 'lint', cmd: npm('lint') },
  { name: 'test', cmd: npm('test'), after: ['build'] },
  { name: 'arising', cmd: npm('test:arising') },
  { name: 'kernel', cmd: npm('test:kernel') },
  { name: 'grounded', cmd: npm('test:grounded') }, // (8 s by itself, too long for the quick check)
  { name: 'clippy', cmd: 'cargo clippy --locked --quiet -p arising --all-targets -- -D warnings' },
  // typecheck builds Arising, whose pages the smoke opens; the Rust steps would slow the pages past their waits
  { name: 'smoke', cmd: 'node scripts/smoke.ts --budget 60000', after: ['build', 'typecheck', 'kernel', 'clippy'] },
  // (one page at a time on the GPU)
  { name: 'opening', cmd: 'node scripts/opening.ts --check', after: ['smoke'] },
];
const a = await runSteps(fast, null);
const outcomes = a.outcomes;
const ms = a.ms;
const ok = report(outcomes);
const failing = outcomes.filter((o) => !o.ok).map((o) => o.name);
writeFileSync(
  new URL('../.check-status', import.meta.url),
  `${JSON.stringify({ time: new Date().toISOString(), ok, seconds: Math.round(ms / 1000), failing })}\n`,
);
process.stdout.write(`check: ${ok ? 'passed' : `FAILED: ${failing.join(', ')}`} in ${secs(ms)}\n`);
process.exit(ok ? 0 : 1);
