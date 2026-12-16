// The look's yardstick on Landfall: shoots a view of the built page and writes the distance bands (rects in pixels of
// the picture, as the reference's ref-bands.json) beside it.
//   node scripts/landfall-bands.ts --out /abs/prefix [--view "Rolling grass hills"] [--pan 0] [--tilt 2] [--fov 60]
//   [--size 1086x1448] [--hold 3.0] [--wait 3000]
// writes prefix.png and prefix.bands.json; then: python3 -I meadow_stats.py prefix.png prefix.bands.json.
// A band is the ground at that horizontal distance from the eye, along the
// canvas's middle column, 300 px wide (150 from 500 m), as high as the reference's band of that distance (scaled to the
// picture); a distance whose ground is off the picture is clamped to its edge.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MEASURED } from '../src/landfall/ui/now.ts';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const out = flag('out', '');
if (!out.startsWith('/')) {
  process.stderr.write('landfall-bands: --out /absolute/prefix is needed\n');
  process.exit(2);
}
const view = flag('view', 'Rolling grass hills');
const pan = Number(flag('pan', '0'));
const tilt = Number(flag('tilt', '2'));
const fov = Number(flag('fov', '60'));
const size = flag('size', '1086x1448');
const hold = flag('hold', '');
const wait = flag('wait', '3000');
const [W, H] = size.split('x').map(Number) as [number, number];
const DIST = [1, 5, 10, 50, 100, 500, 1000, 5000];
const REF_H = [120, 70, 47, 30, 20, 12, 8, 5]; // the reference's band heights at 1448 px
const tmp = mkdtempSync(join(tmpdir(), 'lf-bands-'));
const result = join(tmp, 'rows.json');
const js =
  `window.__when(${JSON.stringify(MEASURED)}); ` +
  `window.__landfall.cameraTo(window.__world().view.yaw + ${pan}, ${tilt}, ${fov}); ` +
  `${hold ? `window.__landfall.hold(${hold});` : ''} await new Promise(r => setTimeout(r, 1500)); return ` +
  `window.__landfall.groundRows(${Math.floor(W / 2)}, ${JSON.stringify(DIST)});`;
const r = spawnSync(
  'npm',
  [
    'run',
    'shot',
    '--',
    `landfall/index.html#view=${encodeURIComponent(view)}`,
    '--out',
    `${out}.png`,
    '--size',
    size,
    '--wait',
    wait,
    '--js',
    js,
    '--result',
    result,
  ],
  { stdio: ['ignore', 'inherit', 'inherit'] },
);
if (r.status !== 0) {
  process.stderr.write(`landfall-bands: the shot failed (exit ${r.status})\n`);
  process.exit(1);
}
const rows = JSON.parse(readFileSync(result, 'utf8')) as number[];
const bands: Record<string, number[]> = {};
DIST.forEach((d, i) => {
  const hgt = Math.max(4, Math.round(((REF_H[i] as number) * H) / 1448));
  const w2 = d >= 500 ? 150 : 300;
  const y1 = Math.min(H, Math.max(hgt, Math.round((rows[i] as number) + hgt / 2)));
  const x0 = Math.round(W / 2 - w2 / 2);
  bands[String(d)] = [x0, y1 - hgt, x0 + w2, y1];
});
writeFileSync(`${out}.bands.json`, `${JSON.stringify(bands)}\n`);
process.stdout.write(`${JSON.stringify({ rows, bands })}\n`);
