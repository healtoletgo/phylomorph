// The gate that runs on every publish: a HARD 10 s of wall time. Everything runs in parallel where it can, each step is timed, and
// at the limit every child is killed and the gate fails. Steps: typecheck, lint, shader compile, tests, and the browser smoke (which builds first)
// (scripts/smoke.ts: every built page in one headless Chrome, plus the terrain2 tour). The full check is `npm run check`.
//   npm run quick
import { report, runSteps, type Step, secs } from './steps.ts';

const LIMIT = 10_000;
// the checks other than the smoke have slack and the smoke is the long one: they yield the CPU to it
const npm = (name: string) => `nice -n 8 npm run --silent ${name}`;
const steps: Step[] = [
  { name: 'smoke', cmd: 'node scripts/smoke.ts --budget 9000 --build', show: /terrain2|^smoke:|skipped|stopped/ },
  { name: 'typecheck', cmd: npm('typecheck') },
  { name: 'lint', cmd: npm('lint') },
  { name: 'shaders', cmd: npm('shaders') },
  { name: 'test', cmd: npm('test') },
];
const { outcomes, ms, killed } = await runSteps(steps, LIMIT);
const ok = report(outcomes);
if (killed)
  process.stdout.write(
    `\nquick: OVER THE LIMIT: killed at ${secs(LIMIT)}; the steps marked KILLED were still running\n`,
  );
process.stdout.write(`quick: ${ok ? 'passed' : 'FAILED'} in ${secs(ms)} (limit ${secs(LIMIT)})\n`);
process.exit(ok ? 0 : 1);
