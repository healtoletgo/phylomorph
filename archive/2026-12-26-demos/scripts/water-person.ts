// One-time bake of the water lab's scale figure: the default body (MakeHuman's, CC0, as body.ts says) standing at rest,
// from docs/phylomorph/body.bin,
// simplified by vertex clustering to a few thousand triangles, scaled to 1.75 m with the feet at z = 0 and the face
// toward +y (z up), and written to
// src/phylomorph/water/person.bin. Run by hand when the figure should change (`node scripts/water-person.ts`);
// the output is committed and the page never loads body.bin.
// person.bin: 'PRSN', u32 vertex count, u32 index count, u32 0; then f32 positions (3 each), f32 normals (3 each),
// u16 indices.
import { readFileSync, writeFileSync } from 'node:fs';
import { fk, poseOf, readBody, skinned } from '../src/phylomorph/body.ts';

const HEIGHT = 1.75; // metres
const CELL = 0.034; // metres: the clustering grid, tuned for 2 to 4 thousand triangles
const src = new URL('../docs/phylomorph/body.bin', import.meta.url).pathname;
const out = new URL('../src/phylomorph/water/person.bin', import.meta.url).pathname;

const raw = readFileSync(src);
const body = readBody(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
if (!body.h.poses.includes('standing'))
  throw new Error(`body.bin has no 'standing' pose (it has ${body.h.poses.join(', ')})`);
const sk = fk(body, poseOf(body, { kind: 'pose', key: 'standing' }, 0));
const P = skinned(body.skin, sk, new Float32Array(body.skin.pos.length));

// body space: x right, y up, z forward. world: X = -x, Y = z (facing +y), Z = y (up)
const n = P.length / 3;
let lo = Infinity;
let hi = -Infinity;
for (let i = 0; i < n; i++) {
  const y = P[i * 3 + 1] as number;
  lo = Math.min(lo, y);
  hi = Math.max(hi, y);
}
let cx = 0;
let cz = 0;
let nf = 0;
for (let i = 0; i < n; i++) {
  if ((P[i * 3 + 1] as number) < lo + 0.05) {
    cx += P[i * 3] as number;
    cz += P[i * 3 + 2] as number;
    nf++;
  }
}
cx /= nf;
cz /= nf;
const s = HEIGHT / (hi - lo);
const W = new Float32Array(P.length);
for (let i = 0; i < n; i++) {
  W[i * 3] = -((P[i * 3] as number) - cx) * s;
  W[i * 3 + 1] = ((P[i * 3 + 2] as number) - cz) * s;
  W[i * 3 + 2] = ((P[i * 3 + 1] as number) - lo) * s;
}

// vertex clustering
const key = new Map<string, number>();
const cell = new Int32Array(n);
const sum: number[] = [];
const cnt: number[] = [];
for (let i = 0; i < n; i++) {
  const k = [0, 1, 2].map((a) => Math.floor((W[i * 3 + a] as number) / CELL)).join(',');
  let c = key.get(k);
  if (c === undefined) {
    c = cnt.length;
    key.set(k, c);
    cnt.push(0);
    sum.push(0, 0, 0);
  }
  cell[i] = c;
  cnt[c] = (cnt[c] as number) + 1;
  for (let a = 0; a < 3; a++) sum[c * 3 + a] = (sum[c * 3 + a] as number) + (W[i * 3 + a] as number);
}
const m = cnt.length;
const pos = new Float32Array(m * 3);
for (let c = 0; c < m; c++)
  for (let a = 0; a < 3; a++) pos[c * 3 + a] = (sum[c * 3 + a] as number) / (cnt[c] as number);
const seen = new Set<string>();
const idx: number[] = [];
const T = body.triangles;
for (let t = 0; t < T.length; t += 3) {
  const a = cell[T[t] as number] as number;
  const b = cell[T[t + 1] as number] as number;
  const c = cell[T[t + 2] as number] as number;
  if (a === b || b === c || a === c) continue;
  const k = [a, b, c].sort((x, y) => x - y).join(',');
  if (seen.has(k)) continue;
  seen.add(k);
  idx.push(a, b, c);
}
// area-weighted normals; the winding flips with the mirrored X, so test it against the outward direction from the
// body's axis
const nor = new Float32Array(m * 3);
for (let t = 0; t < idx.length; t += 3) {
  const [a, b, c] = [idx[t] as number, idx[t + 1] as number, idx[t + 2] as number];
  const u = [0, 1, 2].map((q) => (pos[b * 3 + q] as number) - (pos[a * 3 + q] as number));
  const v = [0, 1, 2].map((q) => (pos[c * 3 + q] as number) - (pos[a * 3 + q] as number));
  const f = [
    (u[1] as number) * (v[2] as number) - (u[2] as number) * (v[1] as number),
    (u[2] as number) * (v[0] as number) - (u[0] as number) * (v[2] as number),
    (u[0] as number) * (v[1] as number) - (u[1] as number) * (v[0] as number),
  ];
  for (const w of [a, b, c]) for (let q = 0; q < 3; q++) nor[w * 3 + q] = (nor[w * 3 + q] as number) + (f[q] as number);
}
// on average the normals should point away from the vertical axis through the middle; flip every triangle if not
let agree = 0;
for (let i = 0; i < m; i++)
  agree += (nor[i * 3] as number) * (pos[i * 3] as number) + (nor[i * 3 + 1] as number) * (pos[i * 3 + 1] as number);
if (agree < 0) {
  for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2] as number, idx[t + 1] as number];
  for (let i = 0; i < nor.length; i++) nor[i] = -(nor[i] as number);
}
for (let i = 0; i < m; i++) {
  const l = Math.hypot(nor[i * 3] as number, nor[i * 3 + 1] as number, nor[i * 3 + 2] as number) || 1;
  for (let q = 0; q < 3; q++) nor[i * 3 + q] = (nor[i * 3 + q] as number) / l;
}
const head = new Uint32Array([0x4e535250, m, idx.length, 0]); // 'PRSN'
const file = Buffer.concat([
  Buffer.from(head.buffer),
  Buffer.from(pos.buffer),
  Buffer.from(nor.buffer),
  Buffer.from(new Uint16Array(idx).buffer),
]);
writeFileSync(out, file);
process.stdout.write(`${m} vertices, ${idx.length / 3} triangles, ${file.length} bytes, ${HEIGHT} m, to ${out}\n`);
