// The pre-push gate has ten seconds. Build before checking the WASM bindings and opening every scene.
// Arising's own tests run here too, the viewer's and the Rust kernel's.
// No check opens the older demos. The full check is npm run check.
import { report, runSteps, type Step, secs } from './steps.ts';

const USUAL = 10;
/** Seconds it may take. Shawn allows more while other work keeps this Mac busy: `QUICK_SECONDS=40 git push`.
 * Every check still runs, and must pass. */
const { QUICK_SECONDS: asked } = process.env;
const seconds = asked === undefined ? USUAL : Number(asked);
if (!(seconds >= USUAL && seconds <= 60)) {
  process.stderr.write(`quick: QUICK_SECONDS must be a number from ${USUAL} to 60, and it is "${asked}".\n`);
  process.exit(1);
}
if (seconds !== USUAL) process.stdout.write(`quick: given ${seconds} s in place of ${USUAL}, as this Mac is busy\n`);
const LIMIT = seconds * 1000;
const npm = (name: string) => `nice -n 8 npm run --silent ${name}`;
const steps: Step[] = [
  { name: 'typecheck', cmd: 'node_modules/.bin/tsc --noEmit -p .' },
  { name: 'lint', cmd: npm('lint') },
  { name: 'test', cmd: npm('test:arising') },
  { name: 'kernel', cmd: npm('test:kernel') },
];
steps.unshift({
  name: 'smoke',
  cmd:
    'node scripts/arising.ts && node_modules/.bin/tsc -p tsconfig.arising.json && ' +
    `node scripts/smoke.ts --budget ${LIMIT - 2500} --only arising/`,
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
