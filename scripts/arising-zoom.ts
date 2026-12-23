// The zoom sweep on Arising's Eye: a patch of grass must keep its colour at every zoom (Shawn, 2026-12-23: a hill
// was light wide, dark at fov 12, light again closer). For each pitch it shoots the Eye at the given yaw at each fov,
// takes the part of the picture the narrowest fov holds (the same directions, so the same ground), and prints its
// mean linear colour (green pixels only: the grass; --all counts every pixel) as a share of the
// narrowest's. A share off 1 is a representation
// whose colour changes with the pixel's footprint.
//   node scripts/arising-zoom.ts [--yaw 58.66] [--pitches 7.04] [--fovs 4,6,9,12.2,15,25,40,78] [--size 1000x700]
//   [--dpr 1] [--tol 0.08] [--out /abs/prefix] [--query eye&blades=off]
// Exit 1 when any share is further from 1 than --tol. Build first (npm run arising, npm run build).
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decodePng } from './png.ts';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const fail = (msg: string): never => {
  process.stderr.write(`arising-zoom: ${msg}\n`);
  return process.exit(1);
};
const yaw = Number(flag('yaw', '58.664859219649315'));
const pitches = flag('pitches', '7.036854518028726').split(',').map(Number);
const fovs = flag('fovs', '4,6,9,12.2,15,25,40,78')
  .split(',')
  .map(Number)
  .sort((a, b) => a - b);
const size = flag('size', '1000x700');
const dpr = flag('dpr', '1');
const tol = Number(flag('tol', '0.08'));
const query = flag('query', 'eye');
const every = args.includes('--all');
// --leave blades,mean: leave the blades or the picture's per-pixel mean out, to tell which one a change of colour is
const leave = flag('leave', '').split(',');
const outPrefix = flag('out', '');
if ([yaw, tol, ...pitches, ...fovs].some((x) => !Number.isFinite(x))) fail('a number flag did not parse');
const dir = mkdtempSync(join(tmpdir(), 'arising-zoom-'));
const flags = '--enable-unsafe-webgpu --enable-features=Vulkan --use-angle=metal';

const lin = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
/** mean linear RGB of the grass pixels in the part of a picture at fov that the narrowest fov holds */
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
      if (!every && g <= b + 6) continue; // not grass (sky, haze, rock, snow)
      sr += lin(r);
      sg += lin(g);
      sb += lin(b);
      n++;
    }
  if (n === 0) throw new Error(`${png}: no grass pixels in the patch at ${fov}°`);
  return [sr / n, sg / n, sb / n];
}
const cut =
  'await new Promise((ok, no) => { const t0 = performance.now(); (function w() { ' +
  '  if (window.arisingRuntime?.target) ok(); ' +
  `else if (performance.now() - t0 > 1200) no(new Error('arisingRuntime is not there')); ` +
  'else setTimeout(w, 30); })(); });' +
  `const s = window.arisingRuntime; if (${leave.includes('blades')}) s.target.showBlades(false); ` +
  `if (${leave.includes('mean')}) { await s.buildPicture(false, true); s.showPicture(false, true); }`;
/** shot.ts once: its exit code and what it said */
const shot = (words: string[]): Promise<{ status: number | null; said: string }> =>
  new Promise((done, no) => {
    const child = spawn('npm', ['run', '-s', 'shot', '--', ...words], {
      env: { ...process.env, SHOT_FLAGS: flags },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let said = '';
    child.stderr.setEncoding('utf8').on('data', (text: string) => {
      said += text;
    });
    child.on('error', no);
    child.on('close', (status) => done({ status, said }));
  });
async function shoot(pitch: number, fov: number): Promise<string> {
  const png = outPrefix ? `${outPrefix}-p${pitch.toFixed(1)}-f${fov}.png` : join(dir, `p${pitch}-f${fov}.png`);
  const page = `arising/index.html?${query}#yaw=${yaw}&pitch=${pitch}&fov=${fov}`;
  for (const attempt of [1, 2]) {
    const r = await shot([
      page,
      ...['--out', png, '--size', size, '--dpr', dpr, '--wait', '4000', '--timeout', '60000'],
      ...(leave[0] ? ['--js', cut] : []),
    ]);
    if (r.status === 0) return png;
    process.stderr.write(
      `arising-zoom: shot at pitch ${pitch}, ${fov}° failed (attempt ${attempt}): ${r.said.slice(-300)}\n`,
    );
  }
  return fail(`shot at pitch ${pitch}, ${fov}° failed twice`);
}

// a few Chromes at once: the pictures are judged by colour, which load cannot change
const AT_ONCE = 4;
const views = pitches.flatMap((pitch) => fovs.map((fov) => ({ pitch, fov })));
const pictures = new Map<string, string>();
const queue = [...views];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let v = queue.shift(); v; v = queue.shift()) pictures.set(`${v.pitch}/${v.fov}`, await shoot(v.pitch, v.fov));
  }),
);

let worst = 0;
for (const pitch of pitches) {
  const means = fovs.map((f) => patchMean(pictures.get(`${pitch}/${f}`) as string, f));
  const ref = means[0] as [number, number, number];
  process.stdout.write(`pitch ${pitch.toFixed(2)} (share of the ${fovs[0]}° patch, linear R/G/B):\n`);
  fovs.forEach((f, i) => {
    const m = means[i] as [number, number, number];
    const share = m.map((v, c) => v / (ref[c] as number));
    worst = Math.max(worst, ...share.map((s) => Math.abs(s - 1)));
    const linear = m.map((v) => v.toFixed(4)).join(' ');
    process.stdout.write(
      `  fov ${String(f).padStart(5)}: ${share.map((s) => s.toFixed(3)).join(' / ')}  (linear ${linear})\n`,
    );
  });
}
process.stdout.write(`worst share off 1: ${worst.toFixed(3)} (tolerance ${tol})\n`);
if (worst > tol) process.exit(1);
