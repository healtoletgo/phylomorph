// The terrain page's performance gate (ad hoc: run it when something feels slow). `npm run terrain-perf` (about 8 s).
// One headless load per case, desktop and phone (touch, 4x CPU throttle), in parallel; each loads the page, changes the template, drags a slider.
// Fails if the main thread is blocked 50 ms or more (Long Tasks) in any phase, the first frame is late, or the phone's GPU memory estimate (window.__mem, asked of the renderer) is over 150 MB.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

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
      } catch (e) {
        rej(new Error(`${name}: no result (exit ${c})`, { cause: e }));
      }
    });
  });
// ---- --compare: terrain/ and terrain2/ on the same configs (4 templates x day/night, walk view, pitch 0, yaw 0) ----
type Img = { w: number; h: number; px: Uint8Array };
const decodePng = (buf: Buffer): Img => {
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const ch = buf[25] === 6 ? 4 : 3;
  const parts: Buffer[] = [];
  for (let o = 8; o < buf.length; ) {
    const n = buf.readUInt32BE(o);
    if (buf.toString('latin1', o + 4, o + 8) === 'IDAT') parts.push(buf.subarray(o + 8, o + 8 + n));
    o += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const px = new Uint8Array(w * h * 4);
  const stride = w * ch;
  const row = new Uint8Array(stride);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)] ?? 0;
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i] ?? 0;
      const a = i >= ch ? (row[i - ch] ?? 0) : 0;
      const b = prev[i] ?? 0;
      const c = i >= ch ? (prev[i - ch] ?? 0) : 0;
      const pa = Math.abs(b - c);
      const pb = Math.abs(a - c);
      const pc = Math.abs(a + b - 2 * c);
      row[i] =
        (x +
          (f === 0
            ? 0
            : f === 1
              ? a
              : f === 2
                ? b
                : f === 3
                  ? (a + b) >> 1
                  : pa <= pb && pa <= pc
                    ? a
                    : pb <= pc
                      ? b
                      : c)) &
        255;
    }
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 4; k++) px[(y * w + x) * 4 + k] = k < ch ? (row[x * ch + k] ?? 0) : 255;
    prev = Uint8Array.from(row);
  }
  return { w, h, px };
};
const encodePng = ({ w, h, px }: Img): Buffer => {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(px.buffer, y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const chunk = (type: string, data: Buffer) => {
    const b = Buffer.alloc(12 + data.length);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'latin1');
    data.copy(b, 8);
    b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
    return b;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};
const GRID_JS = `
const sl = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 300 && !(window.__ready && window.__t1 != null); i++) await sl(50);
const pts = []; for (const w of [800, 3500]) for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) pts.push([(i / 7 - 0.5) * w, (j / 7 - 0.5) * w]);
const out = { ready: window.__ready, ttff: window.__t1, heights: await window.__sample(pts), marks: await window.__marks() };
await sl(300);
out.perf = (await window.__perf(30)).draw; out.mem = (await window.__mem()).total;
out.state = await window.__state(); out.tris = window.__tris ? window.__tris() : null;
return out;
`;
type Side = {
  state: { eye: number[] | null; places: { label: string; x: number; y?: number; z: number }[] };
  ready: string;
  ttff: number;
  heights: number[];
  perf: number;
  tris: number | null;
  mem: number;
  marks: [string, number][];
};
// ms to bake every level: terrain/ from its 'water' mark to 'levels', terrain2 from 'start' to its last level
const bakeMs = (m: [string, number][], old: boolean) => {
  const at = (n: string) => m.find((x) => x[0] === n)?.[1] ?? Number.NaN;
  return old ? at('levels') - at('water') : at('levels') - at('start');
};
const PHONE = process.argv.includes('--phone') ? ['--phone', '--cpu', '4'] : [];
const runSide = (page: string, cfg: object, out: string, tag: string) =>
  new Promise<Side>((res, rej) => {
    const file = `${out}.json`;
    const url = `${page}${page.startsWith('terrain/') ? '?inpage' : ''}#c=${encodeURIComponent(JSON.stringify(cfg))}`;
    const p = spawn(
      'node',
      [
        'scripts/shot.ts',
        url,
        '--out',
        out,
        '--wait',
        '1500',
        '--timeout',
        '60000',
        '--result',
        file,
        '--js',
        GRID_JS,
        ...PHONE,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    );
    p.on('exit', (c) => {
      try {
        const r = JSON.parse(readFileSync(file, 'utf8')) as Side | null;
        if (!r || !Array.isArray(r.heights)) throw new Error('no answer');
        res(r);
      } catch (e) {
        rej(new Error(`${tag}: no result (exit ${c})`, { cause: e }));
      }
    });
  });
async function compare(): Promise<void> {
  const t0 = Date.now();
  const dir = mkdtempSync(join(tmpdir(), 'terrain-compare-'));
  const src = readFileSync('src/phylomorph/terrain/templates.js', 'utf8');
  const templates = new Function(`${src}; return TEMPLATES;`)() as { name: string; config: Record<string, unknown> }[];
  const at = process.argv.indexOf('--time');
  const cam = { mode: 'walk', yaw: 0, pitch: 0, time: at > 0 ? Number(process.argv[at + 1]) : 13.2 };
  const cone = (distance: number, angle: number, radius: number, height: number) => ({
    op: 'cone',
    radius,
    height,
    distance,
    angle,
  });
  const pointwise: [string, unknown[]][] = [
    ...(templates.length
      ? ([
          [
            'scatter T1',
            ((templates[0] as { config: Record<string, unknown> }).config['land'] as unknown[]).slice(0, 2),
          ],
          [
            'scatter T5',
            ((templates[4] as { config: Record<string, unknown> }).config['land'] as unknown[]).slice(0, 2),
          ],
          [
            'scatter sum',
            [
              { op: 'flat', level: 0 },
              {
                op: 'scatter',
                seed: 3,
                spacing: [250, 400],
                evenness: 0.3,
                how: 'sum',
                softness: 0.02,
                with: [
                  { op: 'cone', seed: 0, radius: [100, 300], height: [50, 200], distance: [0, 900], angle: [0, 360] },
                ],
              },
            ],
          ],
        ] as [string, unknown[]][])
      : []),
    [
      'ranges',
      [
        { op: 'noise', seed: 7, type: 'gradient', scale: [300, 700], octaves: 4, gain: 0.5, height: [100, 200] },
        {
          op: 'union',
          how: 'max',
          softness: 0.05,
          lands: [
            [{ op: 'cone', radius: [200, 500], height: [150, 300], distance: [200, 900], angle: [300, 40], seed: 3 }],
          ],
        },
      ],
    ],
    ['noise', [{ op: 'noise', seed: 2, type: 'gradient', scale: 500, octaves: 5, gain: 0.5, ridge: 0.3, height: 200 }]],
    [
      'cones union',
      [
        cone(100, 30, 300, 200),
        { op: 'union', how: 'max', softness: 0.05, lands: [[cone(300, 200, 400, 150)], [cone(500, 300, 600, 250)]] },
      ],
    ],
    [
      'cells+curve',
      [
        { op: 'cells', seed: 3, mode: 'F2-F1', scale: 300, jitter: 1, sharpness: 0.5, branching: 0.5, height: 150 },
        { op: 'curve', power: 1.4, contrast: 1.1, height: 150 },
      ],
    ],
    [
      'island*noise',
      [
        { op: 'noise', seed: 1, type: 'value', scale: 400, octaves: 4, gain: 0.5, height: 120 },
        {
          op: 'multiply',
          strength: 1,
          with: [{ op: 'island', distance: 0, angle: 0, radius: 900, falloff: 0.5, height: 1 }],
        },
        { op: 'terraces', height: 30, softness: 0.3 },
      ],
    ],
    [
      'regions+blend',
      [
        { op: 'noise', seed: 4, type: 'gradient', scale: 600, octaves: 3, gain: 0.5, height: 100 },
        {
          op: 'regions',
          seed: 2,
          cell: 500,
          balance: 0.5,
          softness: 0.05,
          with: [{ op: 'cone', radius: 700, height: 300, distance: 0, angle: 0 }],
        },
        { op: 'blend', weight: 0.4, with: [{ op: 'flat', level: 20 }] },
      ],
    ],
    [
      'flat+cells smooth',
      [
        { op: 'flat', level: 10 },
        {
          op: 'union',
          how: 'sum',
          softness: 0,
          lands: [
            [
              {
                op: 'cells',
                seed: 1,
                mode: 'smooth',
                scale: 250,
                jitter: 1,
                sharpness: 0.5,
                branching: 0.5,
                height: 80,
              },
            ],
          ],
        },
      ],
    ],
    [
      'blur+sharpen+round',
      [
        { op: 'noise', seed: 5, type: 'gradient', scale: 400, octaves: 5, gain: 0.5, height: 150 },
        { op: 'blur', radius: 12 },
        { op: 'sharpen', radius: 8, amount: 1 },
        { op: 'round', radius: 10, amount: 1 },
      ],
    ],
    [
      'detail',
      [
        { op: 'noise', seed: 5, type: 'gradient', scale: 400, octaves: 5, gain: 0.5, height: 150 },
        {
          op: 'detail',
          cutoff: 40,
          strength: 1,
          with: [{ op: 'noise', seed: 9, type: 'value', scale: 60, octaves: 3, gain: 0.5, height: 20 }],
        },
      ],
    ],
    [
      'replace+mask',
      [
        { op: 'noise', seed: 5, type: 'gradient', scale: 400, octaves: 5, gain: 0.5, height: 150 },
        { op: 'replace', slope: 15, height: 8000, softness: 0.2, with: [{ op: 'flat', level: 60 }] },
        { op: 'mask', strength: 1, with: [{ op: 'cone', radius: 500, height: 1, distance: 0, angle: 0 }] },
      ],
    ],
    [
      'warp+carve',
      [
        { op: 'noise', seed: 5, type: 'gradient', scale: 400, octaves: 5, gain: 0.5, height: 150 },
        {
          op: 'warp',
          strength: 60,
          with: [{ op: 'noise', seed: 8, type: 'gradient', scale: 300, octaves: 3, gain: 0.5, height: 100 }],
        },
        {
          op: 'carve',
          depth: 0.3,
          with: [{ op: 'noise', seed: 6, type: 'gradient', scale: 200, octaves: 3, gain: 0.5, height: 40 }],
        },
      ],
    ],
  ];
  const cases = [
    ...pointwise.map(([name, land]) => ({ name, config: { version: 6, land, sea: 0, camera: cam } })),
    ...templates.slice(0, 4).map((tpl, i) => ({ name: `t${i + 1}`, config: { ...tpl.config, camera: cam } })),
  ];
  const rows: string[][] = [
    [
      'case',
      'dh near m',
      'dh far m',
      'pix mean',
      'pix p99',
      'bake old/new ms',
      'ttff old/new ms',
      'MB old/new',
      'frame ms old/new',
      'tris new',
    ],
  ];
  const marks: string[] = [];
  const queue = [...cases];
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const base = join(dir, c.name.replace(' ', '-'));
      let a: Side;
      let b: Side;
      try {
        a = await runSide('terrain/index.html', c.config, `${base}-old.png`, `${c.name} old`);
        b = await runSide('terrain2/index.html', c.config, `${base}-new.png`, `${c.name} new`);
      } catch (e) {
        rows.push([c.name, String(e)]);
        continue;
      }
      const ia = decodePng(readFileSync(`${base}-old.png`));
      const ib = decodePng(readFileSync(`${base}-new.png`));
      const same = ia.w === ib.w && ia.h === ib.h;
      const d: number[] = [];
      if (same)
        for (let i = 0; i < ia.px.length; i += 4)
          d.push(
            (Math.abs((ia.px[i] ?? 0) - (ib.px[i] ?? 0)) +
              Math.abs((ia.px[i + 1] ?? 0) - (ib.px[i + 1] ?? 0)) +
              Math.abs((ia.px[i + 2] ?? 0) - (ib.px[i + 2] ?? 0))) /
              3,
          );
      d.sort((x, y) => x - y);
      const mean = d.length ? d.reduce((x, y) => x + y, 0) / d.length : Number.NaN;
      const p99 = d[Math.floor(d.length * 0.99)] ?? Number.NaN;
      const dd = a.heights.map((h, i) => Math.abs(h - (b.heights[i] ?? 0)));
      const dh = Math.max(...dd.slice(0, 64));
      const dfar = Math.max(...dd.slice(64));
      const sbs = new Uint8Array(ia.w * 2 * ia.h * 4);
      for (let y = 0; y < ia.h; y++) {
        sbs.set(ia.px.subarray(y * ia.w * 4, (y + 1) * ia.w * 4), y * ia.w * 8);
        if (ib.h > y && ib.w === ia.w)
          sbs.set(ib.px.subarray(y * ib.w * 4, (y + 1) * ib.w * 4), y * ia.w * 8 + ia.w * 4);
      }
      writeFileSync(`${base}-side.png`, encodePng({ w: ia.w * 2, h: ia.h, px: sbs }));
      const pk = (x: Side) => x.state.places.find((p) => p.label.startsWith('peak'));
      const f = (v: number | undefined) => (v === undefined ? '?' : v.toFixed(1));
      const pp = (x: Side) => `(${f(pk(x)?.x)},${f(pk(x)?.z)}) ${f(pk(x)?.y)}`;
      marks.push(`${c.name}: eye y ${f(a.state.eye?.[1])} / ${f(b.state.eye?.[1])}; peak x,z h ${pp(a)} / ${pp(b)}`);
      rows.push([
        c.name,
        dh.toFixed(3),
        dfar.toFixed(1),
        mean.toFixed(1),
        p99.toFixed(0),
        `${bakeMs(a.marks, true)} / ${bakeMs(b.marks, false)}`,
        `${a.ttff} / ${b.ttff}`,
        `${a.mem} / ${b.mem}`,
        `${a.perf} / ${b.perf}`,
        String(b.tris ?? '?'),
      ]);
    }
  };
  await Promise.all([worker(), worker()]); // at most two at a time
  rows.splice(1, rows.length, ...rows.slice(1).sort((x, y) => (x[0] ?? '').localeCompare(y[0] ?? '')));
  const cw = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => r[i]?.length ?? 0)));
  for (const r of rows) process.stdout.write(`${r.map((c, i) => c.padEnd(cw[i] ?? 0)).join('  ')}\n`);
  for (const l of marks) process.stdout.write(`${l}\n`);
  process.stdout.write(`pictures: ${dir}\ncompare in ${((Date.now() - t0) / 1000).toFixed(1)} s\n`);
}
if (process.argv.includes('--compare')) {
  await compare();
  process.exit(0);
}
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
const widths = (rows[0] ?? []).map((_, i) => Math.max(...rows.map((r) => r[i]?.length ?? 0)));
for (const r of rows) process.stdout.write(`${r.map((c, i) => c.padEnd(widths[i] ?? 0)).join('  ')}\n`);
if (fails.length)
  process.stdout.write(
    `slowest timed phases (ms): desktop ${JSON.stringify(desktop.ph)} phone ${JSON.stringify(phone.ph)}\n`,
  );
process.stdout.write(`${fails.length ? 'FAIL' : 'ok'} in ${((Date.now() - t) / 1000).toFixed(1)} s\n`);
process.exit(fails.length ? 1 : 0);
