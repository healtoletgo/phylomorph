// The seam check on Landfall: where the picture changes how it is drawn (a hand-off) both sides must look the same there. For each hand-off distance it shoots the view, takes a narrow band of ground just
// inside and just outside the distance (the ground rows at d*(1-w) .. d and d .. d*(1+w) along the canvas's middle column, 300 px wide, at least 6 px high) and prints each band's mean OKLab L/a/b, contrast (std of L)
// and detail (mean |gradient of L| per pixel), and the outside minus the inside. A line that moves with zoom is a threshold on the pixel's footprint: --sweep shoots the same place at several fovs.
//   node scripts/landfall-seams.ts --out /abs/prefix [--view "Rolling grass hills"] [--pitch 2] [--fov 60 | --sweep 60,30,15,8,5] [--dist 12,30,75,150] [--w 0.08] [--size 1086x1448] [--hold 3.0] [--wait 3000]
// writes prefix-fov<N>.png per fov and prints a table (and prefix.json). Noise: compare with the same table at a distance with no hand-off (e.g. add 400 to --dist). Build first (npm run build).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const fail = (msg: string): never => {
  process.stderr.write(`landfall-seams: ${msg}\n`);
  return process.exit(1);
};
const out = flag('out', '');
if (!out.startsWith('/')) fail('--out /absolute/prefix is needed');
const view = flag('view', 'Rolling grass hills');
const pitch = Number(flag('pitch', '2'));
const fovs = (args.includes('--sweep') ? flag('sweep', '60') : flag('fov', '60')).split(',').map(Number);
const dists = flag('dist', '12,30,75,150').split(',').map(Number);
const w = Number(flag('w', '0.08'));
const size = flag('size', '1086x1448');
const hold = flag('hold', '');
const wait = flag('wait', '3000');
const [W, H] = size.split('x').map(Number) as [number, number];

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG to RGBA bytes. */
function decodePng(buf: Buffer): { w: number; h: number; px: Uint8Array } {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let iw = 0;
  let ih = 0;
  let ch = 0;
  const idat: Buffer[] = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      iw = data.readUInt32BE(0);
      ih = data.readUInt32BE(4);
      const depth = data[8];
      const ctype = data[9];
      if (depth !== 8 || (ctype !== 2 && ctype !== 6) || data[12] !== 0)
        throw new Error(`unsupported PNG (depth ${depth}, colour type ${ctype}, interlace ${data[12]})`);
      ch = ctype === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = iw * ch;
  const px = new Uint8Array(iw * ih * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < ih; y++) {
    const f = raw[y * (stride + 1)] as number;
    const line = new Uint8Array(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? (line[i - ch] as number) : 0;
      const b = prev[i] as number;
      const c = i >= ch ? (prev[i - ch] as number) : 0;
      let add = 0;
      if (f === 1) add = a;
      else if (f === 2) add = b;
      else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      line[i] = ((line[i] as number) + add) & 255;
    }
    for (let x = 0; x < iw; x++) {
      px.set([line[x * ch] as number, line[x * ch + 1] as number, line[x * ch + 2] as number, 255], (y * iw + x) * 4);
    }
    prev = line;
  }
  return { w: iw, h: ih, px };
}

const lin = (c: number): number => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** sRGB bytes to OKLab. */
function oklab(r: number, g: number, b: number): [number, number, number] {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

type Stat = { L: number; a: number; b: number; contrast: number; detail: number };
function band(img: { w: number; px: Uint8Array }, x0: number, x1: number, y0: number, y1: number): Stat {
  const n = (x1 - x0) * (y1 - y0);
  const Ls = new Float64Array(n);
  let sa = 0;
  let sb = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * img.w + x) * 4;
      const [L, a, b] = oklab(img.px[i] as number, img.px[i + 1] as number, img.px[i + 2] as number);
      Ls[(y - y0) * (x1 - x0) + (x - x0)] = L;
      sa += a;
      sb += b;
    }
  }
  const bw = x1 - x0;
  const bh = y1 - y0;
  let mean = 0;
  for (const v of Ls) mean += v;
  mean /= n;
  let vr = 0;
  for (const v of Ls) vr += (v - mean) ** 2;
  let gr = 0;
  let gn = 0;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const v = Ls[y * bw + x] as number;
      if (x + 1 < bw) {
        gr += Math.abs((Ls[y * bw + x + 1] as number) - v);
        gn++;
      }
      if (y + 1 < bh) {
        gr += Math.abs((Ls[(y + 1) * bw + x] as number) - v);
        gn++;
      }
    }
  }
  return { L: mean, a: sa / n, b: sb / n, contrast: Math.sqrt(vr / n), detail: gr / Math.max(gn, 1) };
}

const tmp = mkdtempSync(join(tmpdir(), 'lf-seams-'));
const table: Record<string, unknown>[] = [];
const f3 = (v: number): string => v.toFixed(4).padStart(8);
for (const fov of fovs) {
  const png = `${out}-fov${fov}.png`;
  const result = join(tmp, `rows-${fov}.json`);
  const all = dists.flatMap((d) => [d * (1 - w), d, d * (1 + w)]);
  const js = `window.__landfall.cameraTo(window.__world().view.yaw, ${pitch}, ${fov}); ${hold ? `window.__landfall.hold(${hold});` : ''} await new Promise(r => setTimeout(r, 1500)); return window.__landfall.groundRows(${Math.floor(W / 2)}, ${JSON.stringify(all)});`;
  const r = spawnSync(
    'npm',
    [
      'run',
      'shot',
      '--',
      `landfall/index.html#view=${encodeURIComponent(view)}`,
      '--out',
      png,
      '--size',
      size,
      '--wait',
      wait,
      '--timeout',
      '120000',
      '--js',
      js,
      '--result',
      result,
    ],
    { encoding: 'utf8' },
  );
  if (r.status !== 0) fail(`the shot failed at fov ${fov} (exit ${r.status}): ${r.stderr.slice(-400)}`);
  const rows = JSON.parse(readFileSync(result, 'utf8')) as number[];
  const img = decodePng(readFileSync(png));
  if (img.w !== W || img.h !== H) fail(`the picture is ${img.w}x${img.h}, not ${W}x${H}`);
  dists.forEach((d, i) => {
    const yFar = Math.round(rows[i * 3 + 2] as number);
    const yD = Math.round(rows[i * 3 + 1] as number);
    const yNear = Math.round(rows[i * 3] as number);
    const x0 = Math.round(W / 2 - 150);
    const x1 = x0 + 300;
    // y grows downward: farther ground is higher up. outside = farther, inside = nearer
    const clampY = (y: number): number => Math.min(H, Math.max(0, y));
    let o0 = clampY(Math.min(yFar, yD - 6));
    const o1 = clampY(yD);
    let i0 = clampY(yD);
    let i1 = clampY(Math.max(yNear, yD + 6));
    if (o1 - o0 < 2 || i1 - i0 < 2 || yD <= 0 || yD >= H) {
      table.push({ fov, dist: d, offPicture: true });
      process.stdout.write(`fov ${String(fov).padStart(3)}  d ${String(d).padStart(5)} m  ground off the picture\n`);
      return;
    }
    o0 = Math.max(0, o0);
    i0 = Math.min(H - 1, i0);
    i1 = Math.min(H, i1);
    const out2 = band(img, x0, x1, o0, o1);
    const in2 = band(img, x0, x1, i0, i1);
    const diff = {
      L: out2.L - in2.L,
      a: out2.a - in2.a,
      b: out2.b - in2.b,
      contrast: out2.contrast - in2.contrast,
      detail: out2.detail - in2.detail,
    };
    table.push({ fov, dist: d, y: yD, inside: in2, outside: out2, diff });
    process.stdout.write(
      `fov ${String(fov).padStart(3)}  d ${String(d).padStart(5)} m  y ${String(yD).padStart(4)}  dL${f3(diff.L)} da${f3(diff.a)} db${f3(diff.b)}  dContrast${f3(diff.contrast)}  dDetail${f3(diff.detail)}   (inside L${f3(in2.L)} contrast${f3(in2.contrast)} detail${f3(in2.detail)})\n`,
    );
  });
}
writeFileSync(`${out}.json`, `${JSON.stringify(table)}\n`);
