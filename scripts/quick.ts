// The gate that runs on every publish: a HARD 10 s of wall time. Everything runs in parallel where it can,
// each step is timed, and
// at the limit every child is killed and the gate fails. Since 2026-12-13 the older demos are abandoned (Shawn:
// "we dont need to
// run their tests"); the gate covers Landfall only: typecheck and lint of everything (they are fast and keep the build
// whole),
// Landfall's tests, and the browser smoke of Landfall (src/landfall/, at /landfall/) once built.
// The full check is `npm run check`.
//   npm run quick
import { report, runSteps, type Step, secs } from './steps.ts';

const LIMIT = 10_000;
const npm = (name: string) => `nice -n 8 npm run --silent ${name}`;
const steps: Step[] = [
  { name: 'typecheck', cmd: npm('typecheck') },
  { name: 'lint', cmd: npm('lint') },
  { name: 'test', cmd: 'node --test "tests/landfall*.test.ts"' },
];
steps.unshift({
  name: 'smoke',
  cmd: 'node scripts/smoke.ts --budget 7500 --build --only landfall --no-tour',
  show: /^smoke:|skipped|stopped/,
});
const { outcomes, ms, killed } = await runSteps(steps, LIMIT);
const ok = report(outcomes);
if (killed)
  process.stdout.write(
    `\nquick: OVER THE LIMIT: killed at ${secs(LIMIT)}; the steps marked KILLED were still running\n`,
  );
process.stdout.write(`quick: ${ok ? 'passed' : 'FAILED'} in ${secs(ms)} (limit ${secs(LIMIT)})\n`);
process.exit(ok ? 0 : 1);
