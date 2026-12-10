// The star catalogue for terrain2, made once by hand (not part of the build: no network there):
//   node scripts/stars.ts
// Downloads the HYG database (v4.1, from Hipparcos, Yale Bright Star and Gliese; CC BY-SA 4.0: https://github.com/astronexus/HYG-Database),
// keeps stars to apparent magnitude 8 (not the Sun) and writes src/phylomorph/terrain2/stars.bin: little-endian Float32 per star
// [x, y, z, mag, ci]: equatorial J2000 position in light years (x to the vernal equinox, z to the north pole), apparent magnitude, B-V (0.65 when missing).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const URL = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv';
const OUT = join(import.meta.dirname, '../src/phylomorph/terrain2/stars.bin');
const LY_PER_PC = 3.26156;
const MAG_LIMIT = 8;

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
const [iId, iMag, iCi, iX, iY, iZ] = ['id', 'mag', 'ci', 'x', 'y', 'z'].map(col) as number[];
const rows: number[][] = [];
for (const line of lines.slice(1)) {
  const f = fields(line);
  if (f[iId as number] === '0') continue;
  const mag = Number(f[iMag as number]);
  if (!(mag <= MAG_LIMIT)) continue;
  const ci = f[iCi as number] === '' ? 0.65 : Number(f[iCi as number]);
  rows.push([
    Number(f[iX as number]) * LY_PER_PC,
    Number(f[iY as number]) * LY_PER_PC,
    Number(f[iZ as number]) * LY_PER_PC,
    mag,
    Number.isFinite(ci) ? ci : 0.65,
  ]);
}
const data = new Float32Array(rows.flat());
writeFileSync(OUT, new Uint8Array(data.buffer));
process.stdout.write(`${rows.length} stars, ${data.byteLength} bytes -> ${OUT}\n`);
