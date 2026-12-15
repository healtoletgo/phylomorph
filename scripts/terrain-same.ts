// "Identical" made checkable: the Terrain page rendered at a pinned clock in fixed views (desktop and phone:
// day, night, rain, Above, a
// journey angle) and compared pixel by pixel with the stored baseline (tests/terrain-same/*.png).
//   node scripts/terrain-same.ts            compare; exit 1 if any view differs beyond the tolerance (builds nothing:
//   run npm run build first)
//   node scripts/terrain-same.ts --record   write the baseline from this build (after a change that is meant to change
//   pixels)
// The page is pinned from its first frame (window.__pin, main.ts) and the quality tier is fixed at 0,
// so a view is the same on every run.
// Tolerance: a view fails when more than TOL_PIXELS pixels differ,
// or any channel differs by more than TOL_LEVEL out of 255.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodePng } from './png.ts';

// levels of 255 a channel may differ by (the same machine and Chrome draw the same bytes; a looser one is stated here)
const TOL_LEVEL = 0;
const TOL_PIXELS = 0; // how many pixels may differ at all
const BASE = new URL('../tests/terrain-same/', import.meta.url).pathname;
const SHOT = new URL('./shot.ts', import.meta.url).pathname;

const views: [string, string][] = [
  ['day', 'window.__time(13);'],
  ['night', 'window.__time(23);'],
  ['rain', "window.__time(13);window.__sky({weather:'rain'});"],
  ['above', "window.__time(13);window.__go('above');window.__view({pitch:-70});"],
  ['journey', 'window.__time(23);window.__when({journey:120});'],
];
const devices: [string, string[]][] = [
  ['desktop', ['--size', '1000x640', '--dpr', '1']],
  ['phone', ['--phone', '--dpr', '1']],
];
const record = process.argv.includes('--record');
const sleep = 'await new Promise(r=>setTimeout(r,';

/**
 * the page's own wait, not a time: true once nothing is loading, compiling or waiting to be drawn (window.__waiting,
 * main.ts); a view not settled in 60 s is a failure, said
 */
const until =
  'const until=async(what)=>{const t0=performance.now();while(window.__waiting().length){' +
  `if(performance.now()-t0>60000)throw new Error(what+' did not settle in 60 s, still waiting for: ` +
  `'+window.__waiting().join(', '));${sleep}50));}};`;

/**
 * a picture of one view: the page pinned, the tier fixed, the view set and settled,
 * the clock moved in half seconds to a fixed second (the water's simulation counts its steps from the clock)
 * and settled
 */
const shoot = (name: string, set: string, extra: string[], out: string) =>
  new Promise<void>((done, fail) => {
    const result = `${out}.json`;
    const js =
      `return (async()=>{try{${until}for(let i=0;i<300&&window.__ready!=='ready';i++)${sleep}100));` +
      `if(window.__ready!=='ready')throw new Error('the page was not ready in 30 s');window.__tier(2);${set}await ` +
      `until('the view');for(let s=0.5;s<=5.001;s+=0.5){window.__clock(s);await until('the clock');}${sleep}100));` +
      `return 'ok';}catch(e){return String(e);}})()`;
    execFile(
      process.execPath,
      [
        SHOT,
        'terrain/index.html',
        '--out',
        out,
        '--wait',
        '1700',
        '--pre',
        "window.__pin=0;localStorage.setItem('terrain.hint','1');",
        '--js',
        js,
        '--timeout',
        '120000',
        '--result',
        result,
        ...extra,
      ],
      { timeout: 130_000 },
      (e, _o, err) => {
        if (e) return fail(new Error(`${name}: ${e.message}\n${err}`));
        const said = existsSync(result) ? readFileSync(result, 'utf8') : '(no result)';
        if (JSON.parse(said) !== 'ok') return fail(new Error(`${name}: ${said}`));
        done();
      },
    );
  });

const t0 = performance.now();
const jobs = devices.flatMap(([d, extra]) => views.map(([v, set]) => ({ name: `${d}-${v}`, set, extra })));
const tmp = mkdtempSync(join(tmpdir(), 'terrain-same-'));
mkdirSync(BASE, { recursive: true });
const WIDTH = 3; // shots at once: the page is GPU-bound, and more only slows each
const failures: string[] = [];
let next = 0;
await Promise.all(
  Array.from({ length: WIDTH }, async () => {
    for (let j = jobs[next++]; j; j = jobs[next++]) {
      const now = join(tmp, `${j.name}.png`);
      const base = `${BASE}${j.name}.png`;
      try {
        await shoot(j.name, j.set, j.extra, now);
      } catch (e) {
        failures.push(`${e}`);
        continue;
      }
      if (record) {
        writeFileSync(base, readFileSync(now));
        continue;
      }
      if (!existsSync(base)) {
        failures.push(`${j.name}: no baseline (node scripts/terrain-same.ts --record)`);
        continue;
      }
      const a = decodePng(readFileSync(base));
      const b = decodePng(readFileSync(now));
      if (a.w !== b.w || a.h !== b.h) {
        failures.push(`${j.name}: size ${b.w}x${b.h}, baseline ${a.w}x${a.h}`);
        continue;
      }
      let differing = 0;
      let worst = 0;
      for (let i = 0; i < a.px.length; i += 4) {
        let d = 0;
        for (let k = 0; k < 3; k++) d = Math.max(d, Math.abs((a.px[i + k] ?? 0) - (b.px[i + k] ?? 0)));
        if (d > 0) differing++;
        worst = Math.max(worst, d);
      }
      process.stdout.write(`terrain-same: ${j.name}: ${differing} pixels differ, worst channel ${worst}\n`);
      if (differing > TOL_PIXELS || worst > TOL_LEVEL)
        failures.push(`${j.name}: ${differing} pixels differ (worst ${worst}/255); this picture: ${now}`);
    }
  }),
);
const secs = ((performance.now() - t0) / 1000).toFixed(1);
if (failures.length) {
  process.stdout.write(`terrain-same: FAILED in ${secs} s\n${failures.join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(
  `terrain-same: ${record ? 'baseline recorded' : 'identical'} (${jobs.length} views) in ${secs} s\n`,
);
