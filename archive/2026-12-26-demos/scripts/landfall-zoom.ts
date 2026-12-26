// The zoom sweep on Landfall: a patch of the world must keep its colour at every zoom (Shawn, 2026-12-15:
// a hill changed colour as it was zoomed). For each patch (a bearing
// and a tilt) it shoots the view at each fov, takes the part of the picture the narrowest fov holds (the same
// directions, so the same ground), and prints its mean linear
// colour (green pixels only: the meadow) as a share of the narrowest's.
// A share far from 1 is a representation whose mean changes with the pixel's footprint.
//   node scripts/landfall-zoom.ts [--yaw -43.16] [--tilts -6,2,6] [--fovs 9,15,25,40,50] [--leave blades] [--size
//   393x671] [--dpr 2] [--tol 0.08] [--all]
// --yaw is a bearing, as a view's pan. --all counts every pixel, for a patch that is all land with flowers in it: the
// green test leaves out most flowers where they are drawn one by one.
// Exit 1 when any share is further from 1 than --tol. Build first (npm run build).
// About 2.5 minutes for the default three patches.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MEASURED } from '../src/landfall/ui/now.ts';
import { decodePng } from './png.ts';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const fail = (msg: string): never => {
  process.stderr.write(`landfall-zoom: ${msg}\n`);
  return process.exit(1);
};
const yaw = Number(flag('yaw', '-43.16'));
const tilts = flag('tilts', '-6,2,6').split(',').map(Number);
const fovs = flag('fovs', '9,15,25,40,50')
  .split(',')
  .map(Number)
  .sort((a, b) => a - b);
const leave = flag('leave', '');
const size = flag('size', '393x671');
const dpr = flag('dpr', '2');
const tol = Number(flag('tol', '0.08'));
const every = args.includes('--all');
if ([yaw, tol, ...tilts, ...fovs].some((x) => !Number.isFinite(x))) fail('a number flag did not parse');
const dir = mkdtempSync(join(tmpdir(), 'landfall-zoom-'));

const lin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
/** mean linear RGB of the meadow's pixels in the part of a picture at fov that the narrowest fov holds */
function patchMean(png: string, fov: number): [number, number, number] {
  const { w, h, px } = decodePng(readFileSync(png));
  const k = Math.tan(((fovs[0] as number) * Math.PI) / 360) / Math.tan((fov * Math.PI) / 360);
  const x0 = Math.floor(w / 2 - (w * k) / 2);
  const x1 = Math.ceil(w / 2 + (w * k) / 2);
  const y0 = Math.floor(h / 2 - (h * k) / 2);
  const y1 = Math.ceil(h / 2 + (h * k) / 2);
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let n = 0;
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      const r = px[i] as number;
      const g = px[i + 1] as number;
      const b = px[i + 2] as number;
      if (!every && g <= b + 15) continue; // not meadow (sky, water, snow, rock)
      sr += lin(r);
      sg += lin(g);
      sb += lin(b);
      n++;
    }
  if (n === 0) throw new Error(`${png}: no meadow pixels in the patch at ${fov}°`);
  return [sr / n, sg / n, sb / n];
}
function shoot(tilt: number, fov: number): string {
  const png = join(dir, `t${tilt}-f${fov}.png`);
  const js =
    `window.__when(${JSON.stringify(MEASURED)}); window.__landfall.cameraTo(${yaw}, ${tilt}, ${fov}); ` +
    `window.__landfall.leaveOut(${JSON.stringify(leave ? leave.split(',') : [])}); window.__landfall.hold(10); await ` +
    'new Promise(r => setTimeout(r, 2500));' +
    // (the page has a closest and a widest view for its window: asked for more, it stops there, and the patch cut for
    // what was asked would be another piece of ground)
    `const got = document.querySelector('[aria-label^="tilt and zoom"]').getAttribute('aria-valuetext'); ` +
    `if (Math.abs(Number(/(\\d+) degrees fov/.exec(got)?.[1]) - ${fov}) > 0.51) ` +
    `throw new Error('asked for ${fov} degrees from top to bottom, the page shows: ' + got);`;
  for (const attempt of [1, 2]) {
    const r = spawnSync(
      'npm',
      [
        'run',
        '-s',
        'shot',
        '--',
        'landfall/index.html',
        '--out',
        png,
        '--size',
        size,
        '--dpr',
        dpr,
        '--timeout',
        '90000',
        '--js',
        js,
      ],
      { encoding: 'utf8' },
    );
    if (r.status === 0) return png;
    process.stderr.write(
      `landfall-zoom: shot at tilt ${tilt}, ${fov}° failed (attempt ${attempt}): ${(r.stderr || '').slice(-300)}\n`,
    );
  }
  return fail(`shot at tilt ${tilt}, ${fov}° failed twice`);
}

let worst = 0;
for (const tilt of tilts) {
  const means = fovs.map((f) => patchMean(shoot(tilt, f), f));
  const ref = means[0] as [number, number, number];
  const row = fovs.map((f, i) => {
    const m = means[i] as [number, number, number];
    const share = m.map((v, c) => v / (ref[c] as number));
    worst = Math.max(worst, ...share.map((s) => Math.abs(s - 1)));
    return `${f}°:${share.map((s) => s.toFixed(3)).join('/')}`;
  });
  process.stdout.write(
    `tilt ${tilt}: ${row.join('  ')}  (narrowest, linear RGB: ${ref.map((v) => v.toFixed(4)).join(' ')})\n`,
  );
}
process.stdout.write(`worst share off 1: ${worst.toFixed(3)} (tolerance ${tol})\n`);
if (worst > tol) process.exit(1);
