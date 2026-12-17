// The gate that runs on every publish: a HARD 10 s of wall time, the steps in parallel, each timed; at the limit every
// child is killed and the gate fails. Since 2026-12-17 Landfall is frozen (tag landfall-ts-final) and the work is
// Bedrock (Shawn: "landfall is frozen, why so many tests?"): typecheck and lint of everything (fast, keep the build
// whole) and the browser smoke of Bedrock's last build (`npm run bedrock` builds it; its Rust is not built here).
// The full check is `npm run check`.
//   npm run quick
import { report, runSteps, type Step, secs } from './steps.ts';

const LIMIT = 10_000;
const npm = (name: string) => `nice -n 8 npm run --silent ${name}`;
const steps: Step[] = [
  { name: 'typecheck', cmd: npm('typecheck') },
  { name: 'lint', cmd: npm('lint') },
];
steps.unshift({
  name: 'smoke',
  cmd: 'node scripts/smoke.ts --budget 7500 --only bedrock --no-tour',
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
