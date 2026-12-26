// The pre-push gate has ten seconds. Build before checking the WASM bindings and opening every scene.
// Arising's own tests run here too, the viewer's and the Rust kernel's.
// The older demos are frozen, and not opened here. The full check is npm run check.
import { report, runSteps, type Step, secs } from './steps.ts';

const LIMIT = 10_000;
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
    'node scripts/smoke.ts --budget 7500 --only arising/ --no-tour',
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
