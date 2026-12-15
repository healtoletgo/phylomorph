// The star catalogue for Terrain, made once by hand (not part of the build: no network there):
//   node scripts/stars.ts
// Downloads the HYG database (v4.1, from Hipparcos, Yale Bright Star and Gliese; CC BY-SA 4.0:
// https://github.com/astronexus/HYG-Database),
// keeps stars to apparent magnitude 8 (not the Sun) and writes src/phylomorph/terrain/stars.bin:
// little-endian Float32 per star
// [x, y, z, mag, ci]: equatorial J2000 position in light years (x to the vernal equinox, z to the north pole),
// apparent magnitude, B-V (0.65 when missing).
// Every fainter star within NEAR_LY of the Sun goes to near.bin (the same layout),
// fetched only when the journey leaves the Sun: seen from far round the loop,
// the stars near it are missing from the first file. Also writes journeystars.ts:
// the named bright stars the loop passes (journey.ts), for the strip's ribbon.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { eyeAt, travelled } from '../src/phylomorph/terrain/journey.ts';

const URL = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv';
const OUT = join(import.meta.dirname, '../src/phylomorph/terrain/stars.bin');
const LY_PER_PC = 3.26156;
const NEAR_OUT = join(import.meta.dirname, '../src/phylomorph/terrain/near.bin');
const PASSES_OUT = join(import.meta.dirname, '../src/phylomorph/terrain/journeystars.ts');
const MAG_LIMIT = 8;
const NEAR_LY = 120;
const PASS_LY = 8; // a named star is on the ribbon when the loop passes within this
const PASS_MAG = 3; // and it shows this bright (apparent magnitude) from its closest point

const fields = (line: string): string[] => {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
};

const res = await fetch(URL);
if (!res.ok) throw new Error(`${URL}: HTTP ${res.status}`);
const text = await res.text();
const lines = text.split('\n').filter((l) => l.length);
const head = fields(lines[0] as string);
const col = (n: string) => head.indexOf(n);
const [iId, iMag, iCi, iX, iY, iZ, iDist, iName] = ['id', 'mag', 'ci', 'x', 'y', 'z', 'dist', 'proper'].map(
  col,
) as number[];
const rows: number[][] = [];
const near: number[][] = [];
const named: { name: string; p: number[]; mag: number }[] = [];
for (const line of lines.slice(1)) {
  const f = fields(line);
  if (f[iId as number] === '0') continue;
  const mag = Number(f[iMag as number]);
  const ci = f[iCi as number] === '' ? 0.65 : Number(f[iCi as number]);
  const p = [
    Number(f[iX as number]) * LY_PER_PC,
    Number(f[iY as number]) * LY_PER_PC,
    Number(f[iZ as number]) * LY_PER_PC,
  ];
  const row = [...p, mag, Number.isFinite(ci) ? ci : 0.65];
  if (mag <= MAG_LIMIT) rows.push(row);
  else if (Number(f[iDist as number]) * LY_PER_PC <= NEAR_LY) near.push(row);
  if (f[iName as number]) named.push({ name: f[iName as number] as string, p, mag });
}
const write = (path: string, list: number[][]) => {
  const data = new Float32Array(list.flat());
  writeFileSync(path, new Uint8Array(data.buffer));
  process.stdout.write(`${list.length} stars, ${data.byteLength} bytes -> ${path}\n`);
};
write(OUT, rows);
write(NEAR_OUT, near);

// the stars the loop passes: each named star's closest approach (to 0.02 degree),
// kept when near and bright enough from there; a pair that is one
// place (Alpha Centauri's two names) is the brighter name alone
const eyes = Array.from({ length: 18000 }, (_, k) => eyeAt(k * 0.02));
const passes: { deg: number; name: string; at: number; ly: number; mag: number; home: number }[] = [];
for (const s of named) {
  let best = Number.POSITIVE_INFINITY;
  let at = 0;
  eyes.forEach((e, k) => {
    const d = Math.hypot((s.p[0] as number) - e[0], (s.p[1] as number) - e[1], (s.p[2] as number) - e[2]);
    if (d < best) {
      best = d;
      at = k * 0.02;
    }
  });
  const mag = s.mag + 5 * Math.log10(best / Math.hypot(...(s.p as [number, number, number])));
  if (best <= PASS_LY && mag <= PASS_MAG)
    passes.push({ deg: at, name: s.name, at: best, ly: travelled(at), mag, home: s.mag });
}
passes.sort((a, b) => a.deg - b.deg || a.home - b.home);
const kept = passes.filter((p, i) => !passes.some((q, j) => j < i && Math.abs(q.deg - p.deg) < 1));
for (const p of kept)
  process.stdout.write(
    `  ${p.name}: ${p.at.toFixed(1)} ly away at ${p.deg.toFixed(1)} deg (${p.ly.toFixed(0)} ly round), magnitude ` +
      `${p.mag.toFixed(1)} there\n`,
  );
writeFileSync(
  PASSES_OUT,
  `// The named bright stars the journey's loop passes (made by scripts/stars.ts): [degrees round the loop at the ` +
    `closest approach, name, light years away then]
export const PASSES: [number, string, number][] = [
${kept.map((p) => `  [${p.deg.toFixed(2)}, ${JSON.stringify(p.name)}, ${p.at.toFixed(1)}],`).join('\n')}
];
`,
);
