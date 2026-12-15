// Runs named shell steps as child processes (each its own process group, so a kill takes its whole tree),
// in parallel where
// the steps say so, times each, and can kill everything at a wall-clock limit.
// Used by quick.ts (the 10 s gate) and check.ts.
import { spawn } from 'node:child_process';

export type Step = {
  name: string;
  cmd: string;
  /** lines of its output that match are printed even when it passes (the summary a step wants seen) */
  show?: RegExp;
  /** names of steps that must pass first (this one does not start if one failed) */
  after?: string[];
};
export type Outcome = {
  name: string;
  ok: boolean;
  ms: number;
  out: string;
  show?: RegExp | undefined;
  state: 'passed' | 'failed' | 'killed' | 'skipped';
};

export async function runSteps(
  steps: Step[],
  limitMs: number | null,
): Promise<{ outcomes: Outcome[]; ms: number; killed: boolean }> {
  const t0 = performance.now();
  const procs = new Set<number>();
  let killed = false;
  const killAll = () => {
    killed = true;
    for (const pid of procs) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ESRCH') process.stderr.write(`steps: could not kill ${pid}: ${e}\n`);
      }
    }
  };
  const timer = limitMs ? setTimeout(killAll, limitMs) : null;
  const running = new Map<string, Promise<Outcome>>();
  const start = (s: Step): Promise<Outcome> => {
    const p = (async (): Promise<Outcome> => {
      for (const a of s.after ?? []) {
        const dep = running.get(a);
        if (!dep) throw new Error(`step ${s.name} comes after ${a}, which is not an earlier step`);
        const r = await dep;
        if (!r.ok) return { name: s.name, ok: false, ms: 0, out: `not run: ${a} ${r.state}`, state: 'skipped' };
      }
      if (killed) return { name: s.name, ok: false, ms: 0, out: 'not started: out of time', state: 'killed' };
      const t = performance.now();
      const child = spawn('sh', ['-c', s.cmd], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
      if (child.pid) procs.add(child.pid);
      let out = '';
      child.stdout.on('data', (d) => {
        out += d;
      });
      child.stderr.on('data', (d) => {
        out += d;
      });
      const code = await new Promise<number | null>((res) => {
        child.on('error', (e) => {
          out += `could not start: ${e}\n`;
          res(-1);
        });
        child.on('close', (c) => res(c));
      });
      if (child.pid) procs.delete(child.pid);
      const ms = Math.round(performance.now() - t);
      const state = code === 0 ? 'passed' : killed ? 'killed' : 'failed';
      return { name: s.name, ok: state === 'passed', ms, out, state, show: s.show };
    })();
    running.set(s.name, p);
    return p;
  };
  for (const s of steps) void start(s); // each outcome is awaited below
  const outcomes = await Promise.all(steps.map((s) => running.get(s.name) as Promise<Outcome>));
  if (timer) clearTimeout(timer);
  return { outcomes, ms: Math.round(performance.now() - t0), killed };
}

export const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** prints each step's time, then the failing ones' output (its tail); true if all passed */
export function report(outcomes: Outcome[], tail = 40): boolean {
  for (const o of outcomes)
    process.stdout.write(
      `  ${o.state === 'passed' ? 'ok     ' : o.state.toUpperCase().padEnd(7)} ${o.name.padEnd(11)} ${secs(o.ms)}\n`,
    );
  for (const o of outcomes.filter((x) => x.ok && x.show))
    for (const ln of o.out.split('\n').filter((row) => o.show?.test(row))) process.stdout.write(`      ${ln.trim()}\n`);
  for (const o of outcomes.filter((x) => !x.ok))
    process.stdout.write(`\n--- ${o.name} (${o.state}) ---\n${o.out.split('\n').slice(-tail).join('\n')}\n`);
  return outcomes.every((o) => o.ok);
}
