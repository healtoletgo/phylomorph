// Where the small stones lie and what shapes they have: plain numbers, with no page and no GPU, so a worker can run it.
import { STONE_REACH } from './grid.ts';
import { hash3 } from './hash.ts';
import { icosphere, type Rock, rockConstants } from './populations.ts';

/** metres: a square of the table holds one stone at most */
export const STONE_CELL = 0.2;
/** squares to a side of the table, which wraps: over twice the reach */
export const STONE_SIDE = 512;
/** metres from the eye that stones lie under the grass too */
const UNDERFOOT = 7;
/** a stone's height over its half width, and how much of that its middle stands above the ground */
export const TALL = 0.62;
export const STANDS = 0.2;

/** what the land says of a place: the ground's height as drawn, the water's level there, the share that is meadow */
export interface Land {
  height(x: number, z: number): number;
  water(x: number, z: number): number;
  meadow(x: number, z: number): number;
  /** where somebody goes: no small stone lies there */
  taken?(x: number, z: number): boolean;
}
/** the table, and the stones as the draw takes them: x, y, z, half width, slope x, slope z, turn, tone */
export function placeStones(
  eye: readonly [number, number],
  land: Land,
  rocks: readonly Rock[],
  sea: number,
  salt: number,
): { table: Float32Array; stones: number[][] } {
  const table = new Float32Array(STONE_SIDE * STONE_SIDE * 4);
  const texel = (i: number, j: number): number => ((j & (STONE_SIDE - 1)) * STONE_SIDE + (i & (STONE_SIDE - 1))) * 4;
  const reach = Math.ceil(STONE_REACH / STONE_CELL);
  const [ci, cj] = [Math.floor(eye[0] / STONE_CELL), Math.floor(eye[1] / STONE_CELL)];
  for (const r of rocks) {
    if (Math.hypot(r.x - eye[0], r.z - eye[1]) > STONE_REACH) continue;
    // its outline on the ground, as rockFormProgram lays it: the planes cut it to about four fifths
    const k = rockConstants(r);
    const long = 0.25 * Math.sin(k[4] as number);
    const turn = k[7] as number;
    const [a, b] = [0.5 * r.width * (1 + long), 0.5 * r.width * (1 - long)];
    const n = Math.ceil((0.65 * r.width) / STONE_CELL);
    const [ri, rj] = [Math.floor(r.x / STONE_CELL), Math.floor(r.z / STONE_CELL)];
    for (let i = ri - n; i <= ri + n; i++)
      for (let j = rj - n; j <= rj + n; j++) {
        const [dx, dz] = [(i + 0.5) * STONE_CELL - r.x, (j + 0.5) * STONE_CELL - r.z];
        const ex = (Math.cos(turn) * dx + Math.sin(turn) * dz) / a;
        const ez = (-Math.sin(turn) * dx + Math.cos(turn) * dz) / b;
        if (ex * ex + ez * ez < 1) table[texel(i, j) + 2] = -1;
      }
  }
  const stones: number[][] = [];
  for (let i = ci - reach; i <= ci + reach; i++)
    for (let j = cj - reach; j <= cj + reach; j++) {
      const own = hash3(i, j, salt);
      const part = (n: number): number => (hash3(own, n, salt) >>> 8) / 16777216;
      const chance = part(0);
      if (chance > 0.4 || table[texel(i, j) + 2] !== 0) continue;
      const [x, z] = [(i + part(1)) * STONE_CELL, (j + part(2)) * STONE_CELL];
      const far = Math.hypot(x - eye[0], z - eye[1]);
      if (far > STONE_REACH || land.taken?.(x, z)) continue;
      const meadow = land.meadow(x, z);
      if (far > UNDERFOOT && meadow > 0.75) continue;
      if (chance > 0.4 - 0.2 * meadow) continue;
      const half = (0.01 + 0.085 * part(3) ** 3) * Math.min(1, (STONE_REACH - far) / 8);
      const y = land.height(x, z);
      // a stone under water would stand through its surface; on a cliff it would not lie
      if (half < 0.006 || y < Math.max(sea, land.water(x, z)) + 0.1) continue;
      const gx = (land.height(x + 0.2, z) - land.height(x - 0.2, z)) / 0.4;
      const gz = (land.height(x, z + 0.2) - land.height(x, z - 0.2)) / 0.4;
      if (Math.hypot(gx, gz) > 1.1) continue;
      table.set([x, z, half, TALL * half], texel(i, j));
      stones.push([x, y, z, half, gx, gz, part(4) * 2 * Math.PI, part(5)]);
    }
  return { table, stones };
}

/** one stone's form: a ball cut by planes; its corners, each with the way it faces (six numbers) */
export function form(variant: number, depth: number): { corners: Float32Array; tris: Uint16Array } {
  const { dirs, tris } = icosphere(depth);
  const at = (n: number): number => (hash3(variant, n, 0x5704e) >>> 8) / 16777216;
  const planes = Array.from({ length: 11 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 11;
    const a = i * 2.39996 + 6.2832 * at(90);
    const r = Math.sqrt(1 - y * y);
    const n = [r * Math.cos(a) + at(i) - 0.5, y + at(i + 20) - 0.5, r * Math.sin(a) + at(i + 40) - 0.5];
    const l = Math.hypot(...n);
    return [...n.map((v) => v / l), 0.56 + 0.34 * at(i + 60)] as [number, number, number, number];
  });
  const long = 0.75 + 0.25 * at(91);
  const count = dirs.length / 3;
  const corners = new Float32Array(count * 6);
  for (let v = 0; v < count; v++) {
    const d = [dirs[3 * v], dirs[3 * v + 1], dirs[3 * v + 2]] as [number, number, number];
    let r = 1;
    for (const [a, b, c, w] of planes) {
      const along = d[0] * a + d[1] * b + d[2] * c;
      if (along > 0.2) r = Math.min(r, w / along);
    }
    corners.set([d[0] * r, d[1] * r, d[2] * r * long], 6 * v);
  }
  // which way a corner faces: the mean of its triangles, the wide ones counting more
  const read = (v: number): [number, number, number] =>
    [corners[6 * v], corners[6 * v + 1], corners[6 * v + 2]] as [number, number, number];
  for (let t = 0; t < tris.length; t += 3) {
    const [i, j, k] = [tris[t], tris[t + 1], tris[t + 2]] as unknown as [number, number, number];
    const [p, q, s] = [read(i), read(j), read(k)];
    const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const f = [s[0] - p[0], s[1] - p[1], s[2] - p[2]] as const;
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]] as const;
    const out = Math.sign(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
    for (const v of [i, j, k])
      for (let c = 0; c < 3; c++) {
        const to = 6 * v + 3 + c;
        corners[to] = (corners[to] as number) + out * (n[c] as number);
      }
  }
  return { corners, tris };
}

export const VARIANTS = 6;
/** a stone this wide for its distance is drawn with the finer form */
export const NEAR_FINE = 0.008;
