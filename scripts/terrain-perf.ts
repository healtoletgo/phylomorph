// The terrain page's performance gate (ad hoc: run it when something feels slow). `npm run terrain-perf` (about 8 s).
// One headless load per case, desktop and phone (touch, 4x CPU throttle), in parallel; each loads the page, changes the template, drags a slider.
// Fails if the main thread is blocked 50 ms or more (Long Tasks) in any phase, the first frame is late, or the phone's GPU memory estimate (window.__mem, asked of the renderer) is over 150 MB.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BUDGET = { desktop: { ttff: 4000 }, phone: { ttff: 12000 } };
const MEM_MB = 150;
const PHASES_JS = `
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { phases: {} };
const t0 = performance.now();
for (let i = 0; i < 200 && !window.__ready; i++) await sl(50);
out.ready = window.__ready; out.loadMs = Math.round(performance.now() - t0); out.ttff = window.__t1;
const cut = (name, from) => { const to = performance.now(); out.phases[name] = { long: window.__long.filter((e) => e[0] + e[1] > from && e[0] < to).map((e) => e[1]), gaps: window.__gaps.filter((e) => e[0] + e[1] > from && e[0] < to).map((e) => e[1]) }; };
cut('load', 0);
let a = performance.now();
await window.__test([['t', { version: 6, land: [{ op: 'noise', seed: 1, type: 'gradient', scale: 625, octaves: 2, gain: 0.5, height: 72 }, { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.45, depth: 12.6, sharpness: 0.3, branching: 0, slope: 0 }], sea: -36 }]]);
await sl(200); cut('template', a);
a = performance.now();
for (let i = 0; i < 24; i++) { window.__edit((c) => { c.land[0].scale = 400 + i * 10; }); await sl(33); }
await sl(300); cut('slider', a);
out.mem = (await window.__mem()).total; out.ph = Object.entries(await window.__phases()).map(([k, v]) => [k, v.max]).sort((x, y) => y[1] - x[1]).slice(0, 6);
return out;
`;
type Phase = { long: number[]; gaps: number[] };
type Result = { phases: Record<string, Phase>; ttff: number; mem: number; ready: boolean; ph?: unknown };
const run = (name: string, extra: string[]) =>
  new Promise<Result>((res, rej) => {
    const file = join(tmpdir(), `terrain-perf-${name}-${process.pid}.json`);
    const p = spawn(
      'node',
      [
        'scripts/shot.ts',
        'terrain/index.html',
        '--out',
        `${file}.png`,
        '--wait',
        '100',
        '--timeout',
        '40000',
        '--result',
        file,
        '--js',
        PHASES_JS,
        ...extra,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    p.on('exit', (c) => {
      try {
        res(JSON.parse(readFileSync(file, 'utf8')));
      } catch {
        rej(new Error(`${name}: no result (exit ${c})`));
      }
    });
  });
const t = Date.now();
const [desktop, phone] = await Promise.all([run('desktop', []), run('phone', ['--phone', '--cpu', '4'])]);
const fails: string[] = [];
const rows: string[][] = [['case', 'phase', 'worst task ms', 'worst frame gap ms', 'verdict']];
for (const [name, r] of [
  ['desktop', desktop],
  ['phone x4', phone],
] as const) {
  for (const [ph, v] of Object.entries<Phase>(r.phases)) {
    const lt = Math.max(0, ...v.long),
      gp = Math.max(0, ...v.gaps),
      ok = lt < 50;
    if (!ok) fails.push(`${name} ${ph}`);
    rows.push([name, ph, String(lt), String(gp), ok ? 'ok' : 'FAIL']);
  }
  const b = name === 'desktop' ? BUDGET.desktop : BUDGET.phone,
    ok = r.ready && r.ttff <= b.ttff && (name === 'desktop' || r.mem <= MEM_MB);
  if (!ok) fails.push(`${name} first frame`);
  rows.push([
    name,
    'first frame ms / gpu mb',
    String(r.ttff),
    `${r.mem} mb`,
    ok ? 'ok' : `FAIL (ready ${r.ready}, budget ${b.ttff} ms, ${MEM_MB} mb)`,
  ]);
}
const w = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => r[i]?.length ?? 0)));
for (const r of rows) process.stdout.write(`${r.map((c, i) => c.padEnd(w[i] ?? 0)).join('  ')}\n`);
if (fails.length)
  process.stdout.write(
    `slowest timed phases (ms): desktop ${JSON.stringify(desktop.ph)} phone ${JSON.stringify(phone.ph)}\n`,
  );
process.stdout.write(`${fails.length ? 'FAIL' : 'ok'} in ${((Date.now() - t) / 1000).toFixed(1)} s\n`);
process.exit(fails.length ? 1 : 0);
