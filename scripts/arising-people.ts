// The people of the scene as finished surfaces: the Human Form's body (docs/phylomorph/body.bin, MakeHuman's, CC0) at
// an age and in a pose, read and skinned by the code the earlier pages drew it with (src/phylomorph/body.ts). A corner
// holds its place from the person's own on the ground (metres: east, up, north), the way it faces, how open it lies to
// the sky, and which of WAYS ways of the sky the rest of the body leaves free (people.js reads them for its own shade).
import { readFileSync } from 'node:fs';
import { atAge, type Body, fitOf, fk, type Layer, poseOf, readBody, skinned } from '../src/phylomorph/body.ts';
import type { Stood } from './arising-within.ts';

/** the ways of the sky a corner knows: spread evenly over the half of it above. people.js is
 * told how many, and lays them the same way */
const WAYS = 64;
const TURN = 2.399963229728653;
const ways = Array.from({ length: WAYS }, (_, i) => {
  const up = (i + 0.5) / WAYS;
  const level = Math.sqrt(1 - up * up);
  return [level * Math.cos(i * TURN), up, level * Math.sin(i * TURN)] as const;
});
/** metres: the side of a box of the body's volume the ways are followed through, and how far off the skin they start */
const BOX = 0.012;
const OFF = 0.022;
/** bytes a corner */
export const CORNER = 24;

export interface Person {
  x: number;
  z: number;
  facing: number;
  pose: string;
  age: number;
  skin: { color: readonly number[] };
  clothes: { color: readonly number[] };
}
/** a person as the page draws them: where, how tall and wide, their colours (sRGB), and their run of people.bin */
export interface Shown {
  x: number;
  z: number;
  height: number;
  width: number;
  skin: number[];
  clothes: number[];
  corners: [number, number];
  indices: [number, number];
}

let read: Body | undefined;
const body = (): Body => {
  if (!read) {
    const file = readFileSync('docs/phylomorph/body.bin');
    read = readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  }
  return read;
};

/** a layer's corners, posed, in the Eye's axes and turned to the bearing they face (the body's own front is +z) */
function placed(from: Body, layer: Exclude<Layer, 'bones'>, pose: string, facing: number): Float32Array {
  const clip = { kind: 'pose', key: pose } as const;
  const mesh = from[layer];
  const out = skinned(
    mesh,
    fk(from, poseOf(from, clip, 0)),
    new Float32Array(mesh.pos.length),
    0,
    fitOf(from, layer, clip, 0),
  );
  return turned(out, facing);
}
/** places in the body's own axes, in place, in the Eye's and turned to a bearing */
export function turned(out: Float32Array, facing: number): Float32Array {
  const [c, s] = [Math.cos((facing * Math.PI) / 180), Math.sin((facing * Math.PI) / 180)];
  for (let i = 0; i < out.length; i += 3) {
    const [x, z] = [out[i] as number, out[i + 2] as number];
    out[i] = -x * c + z * s;
    out[i + 2] = x * s + z * c;
  }
  return out;
}
/** the way each corner faces: its triangles', by their area (the Eye's axes are left handed: the turn is reversed) */
export function facings(at: Float32Array, triangles: Uint16Array): Float32Array {
  const n = new Float32Array(at.length);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * (triangles[t + k] as number)) as [number, number, number];
    const u = [0, 1, 2].map((k) => (at[b + k] as number) - (at[a + k] as number)) as [number, number, number];
    const v = [0, 1, 2].map((k) => (at[c + k] as number) - (at[a + k] as number)) as [number, number, number];
    const cross = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
    for (const corner of [a, b, c])
      for (let k = 0; k < 3; k++) n[corner + k] = (n[corner + k] as number) + (cross[k] as number);
  }
  for (let i = 0; i < n.length; i += 3) {
    const long = Math.hypot(n[i] as number, n[i + 1] as number, n[i + 2] as number) || 1;
    for (let k = 0; k < 3; k++) n[i + k] = (n[i + k] as number) / long;
  }
  return n;
}

/** The skin's triangles that show: the clothes lie so close over the rest that it would come through them. A triangle
 * is left out when all of it is under the cloth and none of it near a hem. Worked out on the body at rest. */
function bare(from: Body): Uint16Array {
  const cloth = from.clothTriangles;
  const edges = new Map<string, [number, number]>();
  for (let t = 0; t < cloth.length; t += 3)
    for (const k of [0, 1, 2]) {
      const [a, b] = [cloth[t + k], cloth[t + ((k + 1) % 3)]] as [number, number];
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      if (!edges.delete(key)) edges.set(key, [a, b]);
    }
  const [skin, over] = [from.skin.pos, from.clothes.pos];
  // how far apart, squared (tens of millions are asked for: no arrays, no roots)
  const apart = (a: Float32Array, v: number, b: Float32Array, c: number): number => {
    const x = (a[3 * v] as number) - (b[3 * c] as number);
    const y = (a[3 * v + 1] as number) - (b[3 * c + 1] as number);
    const z = (a[3 * v + 2] as number) - (b[3 * c + 2] as number);
    return x * x + y * y + z * z;
  };
  // each garment is one joined piece; where one's edge lies on another (a shirt over trousers) no skin shows
  const piece = Array.from({ length: over.length / 3 }, (_, i) => i);
  const root = (i: number): number => {
    let at = i;
    while (piece[at] !== at) at = piece[at] as number;
    return at;
  };
  for (let t = 0; t < cloth.length; t += 3)
    for (const k of [1, 2]) piece[root(cloth[t + k] as number)] = root(cloth[t] as number);
  const garment = piece.map((_, i) => root(i));
  const edge = [...new Set([...edges.values()].flat())];
  const hems = new Set(
    edge.filter((h) => !garment.some((g, c) => g !== garment[h] && apart(over, h, over, c) < 0.05 ** 2)),
  );
  const isHem = Uint8Array.from(garment, (_, c) => Number(hems.has(c)));
  const under = Array.from({ length: skin.length / 3 }, (_, v) => {
    let [near, hem] = [Infinity, Infinity];
    for (let c = 0; c < over.length / 3; c++) {
      const away = apart(skin, v, over, c);
      if (away < near) near = away;
      if (isHem[c] && away < hem) hem = away;
    }
    return near < 0.03 ** 2 && hem > 0.03 ** 2;
  });
  const shows: number[] = [];
  for (let t = 0; t < from.triangles.length; t += 3) {
    const corners = [0, 1, 2].map((k) => from.triangles[t + k] as number);
    if (!corners.every((v) => under[v])) shows.push(...corners);
  }
  return Uint16Array.from(shows);
}
type Spot = [number, number, number];
/** which boxes of space the surface passes through */
function volume(at: Float32Array, triangles: Uint16Array): (x: number, y: number, z: number) => boolean | undefined {
  const lo = [0, 1, 2].map((k) => at.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), Infinity) - BOX);
  const hi = [0, 1, 2].map((k) => at.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -Infinity) + BOX);
  const [w, h, d] = [0, 1, 2].map((k) => Math.ceil(((hi[k] as number) - (lo[k] as number)) / BOX)) as [
    number,
    number,
    number,
  ];
  const full = new Uint8Array(w * h * d);
  const [left, low, back] = lo as [number, number, number];
  // (asked for at every step of every way: no arrays)
  const box = (x: number, y: number, z: number): number | undefined => {
    const i = Math.floor((x - left) / BOX);
    const j = Math.floor((y - low) / BOX);
    const k = Math.floor((z - back) / BOX);
    return i < 0 || j < 0 || k < 0 || i >= w || j >= h || k >= d ? undefined : (k * h + j) * w + i;
  };
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => {
      const v = 3 * (triangles[t + k] as number);
      return [at[v], at[v + 1], at[v + 2]] as [number, number, number];
    }) as [Spot, Spot, Spot];
    const long = Math.max(
      ...[0, 1, 2].map((k) =>
        Math.max(Math.abs((b[k] as number) - (a[k] as number)), Math.abs((c[k] as number) - (a[k] as number))),
      ),
    );
    const steps = Math.max(1, Math.ceil((2 * long) / BOX));
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps - i; j++) {
        const on = (k: 0 | 1 | 2) => a[k] + ((b[k] - a[k]) * i + (c[k] - a[k]) * j) / steps;
        const here = box(on(0), on(1), on(2));
        if (here !== undefined) full[here] = 1;
      }
  }
  return (x, y, z) => {
    const i = box(x, y, z);
    return i === undefined ? undefined : full[i] === 1;
  };
}

/** Every person's surface, one after another: the corners, then the triangles (counted from their own first corner). */
export function people(given: readonly Person[]): { ways: number; shown: Shown[]; bin: Uint8Array; stood: Stood[] } {
  const corners: ArrayBuffer[] = [];
  const indices: Uint16Array[] = [];
  const stood: Stood[] = [];
  let [corner, index] = [0, 0];
  const shown = given.map((person): Shown => {
    const { poses } = body().h;
    if (!poses.includes(person.pose))
      throw new Error(
        `v8.form: a person's pose is "${person.pose}". Write one of ${poses.map((p) => `"${p}"`).join(', ')}.`,
      );
    const from = atAge(body(), person.age);
    const layers = (['skin', 'clothes'] as const).map((layer) => {
      const triangles = layer === 'skin' ? from.triangles : from.clothTriangles;
      const at = placed(from, layer, person.pose, person.facing);
      return { layer, at, triangles, facing: facings(at, triangles) };
    });
    const [skin, clothes] = layers as [(typeof layers)[number], (typeof layers)[number]];
    const count = skin.at.length / 3;
    const at = Float32Array.from([...skin.at, ...clothes.at]);
    const facing = Float32Array.from([...skin.facing, ...clothes.facing]);
    const triangles = Uint16Array.from([...bare(from), ...clothes.triangles.map((i) => i + count)]);
    // they rest on the ground, the middle of what they cover over their place
    const ends = [0, 1, 2].map((k) => {
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = k; i < at.length; i += 3) [lo, hi] = [Math.min(lo, at[i] as number), Math.max(hi, at[i] as number)];
      return k === 1 ? lo : (lo + hi) / 2;
    });
    for (let i = 0; i < at.length; i++) at[i] = (at[i] as number) - (ends[i % 3] as number);
    stood.push({ person, from, skin: at.slice(0, 3 * count), ends });
    const inside = volume(at, triangles);
    const data = new ArrayBuffer((at.length / 3) * CORNER);
    const view = new DataView(data);
    let [height, reach] = [0, 0];
    for (let v = 0; v < at.length / 3; v++) {
      const p = [at[3 * v], at[3 * v + 1], at[3 * v + 2]] as [number, number, number];
      const n = [facing[3 * v], facing[3 * v + 1], facing[3 * v + 2]] as [number, number, number];
      const free = [0, 0];
      let [open, all] = [0, 0];
      for (const [w, way] of ways.entries()) {
        const toward = way[0] * n[0] + way[1] * n[1] + way[2] * n[2];
        let hit: boolean | undefined = toward <= 0;
        for (let s = 0; hit === false; s += BOX)
          hit = inside(p[0] + n[0] * OFF + way[0] * s, p[1] + n[1] * OFF + way[1] * s, p[2] + n[2] * OFF + way[2] * s);
        if (toward > 0) all += toward;
        if (hit) continue; // (undefined: it left the body's box, so nothing hides it)
        open += toward;
        free[w >> 5] = ((free[w >> 5] as number) | (1 << (w & 31))) >>> 0;
      }
      for (const [k, x] of p.entries()) view.setFloat32(v * CORNER + 4 * k, x, true);
      for (const [k, x] of n.entries()) view.setInt8(v * CORNER + 12 + k, Math.round(127 * x));
      // (the sign says what it is: the skin's over 0, the clothes' under it)
      const share = Math.max(1, Math.round((127 * open) / Math.max(all, 1e-6)));
      view.setInt8(v * CORNER + 15, v < count ? share : -share);
      for (const [k, x] of free.entries()) view.setUint32(v * CORNER + 16 + 4 * k, x, true);
      height = Math.max(height, p[1]);
      reach = Math.max(reach, Math.hypot(p[0], p[2]));
    }
    corners.push(data);
    indices.push(triangles);
    const run: Shown = {
      ...{ x: person.x, z: person.z, height, width: 2 * reach },
      ...{ skin: [...person.skin.color], clothes: [...person.clothes.color] },
      ...{ corners: [corner, at.length / 3], indices: [index, triangles.length] },
    };
    corner += at.length / 3;
    index += triangles.length;
    return run;
  });
  const bin = new Uint8Array(corner * CORNER + 2 * (index + (index % 2)));
  let to = 0;
  for (const c of corners) {
    bin.set(new Uint8Array(c), to);
    to += c.byteLength;
  }
  for (const t of indices) {
    bin.set(new Uint8Array(t.buffer, t.byteOffset, t.byteLength), to);
    to += t.byteLength;
  }
  return { ways: WAYS, shown, bin, stood };
}
