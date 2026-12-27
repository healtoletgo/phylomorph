// The people of the scene as the page needs them: the Human Form's body (scripts/phylomorph-body/body.bin,
// MakeHuman's, CC0) at an age, at rest, with the shape each of their poses gives it, its bones, and its routes between
// those poses, read by the code the earlier pages drew it with (src/arising/body.ts). The page works out the bones
// for every picture (src/arising/bodies.js) and lays the skin and the clothes over them (people.js).
import { readFileSync } from 'node:fs';
import { atAge, type Body, fitOf, fk, type Layer, poseOf, readBody, skinned } from '../src/arising/body.ts';
import { FLESH, type Played, played } from '../src/arising/playback.ts';
import { settled } from '../src/arising/settles.ts';
import { dressed } from './arising-clothes.ts';
import { facings } from './arising-facings.ts';
import { motionOf } from './arising-motion.ts';
import type { Within } from './arising-within.ts';

/** the ways of the sky a corner is asked about, spread evenly over the half of it above */
const WAYS = 40;
const TURN = 2.399963229728653;
const ways = Array.from({ length: WAYS }, (_, i) => {
  const up = (i + 0.5) / WAYS;
  const level = Math.sqrt(1 - up * up);
  return [level * Math.cos(i * TURN), up, level * Math.sin(i * TURN)] as const;
});
/** metres: the side of a box of the body's volume the ways are followed through, and how far off the skin they start */
const BOX = 0.012;
const OFF = 0.022;
/** metres: the most the skin under the clothes is tucked in, so that it does not come through them as they move */
const TUCK = 0.006;
/** what a point of the head is, in the body's own numbers (the bake's `face`) */
const EYE = 1;

export interface Person {
  x: number;
  z: number;
  facing: number;
  round: readonly string[];
  age: number;
  chance: number;
  skin: Paint;
  clothes: Paint;
}
/** a colour, and the program that paints with it (src/arising/painted.ts) */
interface Paint {
  color: readonly number[];
  program: string;
}
const paint = ({ color, program }: Paint): Paint => ({ color, program });
/** a run of people.bin or motion.bin: where it starts, in bytes, and how many numbers it has */
export type Run = [number, number];
/** A person as the page draws them: where, the most they ever stand and reach (metres), their colours (sRGB), and
 * their runs of people.bin. A corner has a place at rest and the way it faces (its 4th number: 1 skin, a half an eye,
 * under 0 clothes), four joints and their shares, and how a breath moves it (its 4th number: how much it is a lip, or
 * under 0 a brow); and for each of `shapes`, how that pose moves it at rest (10 µm), and how open it lies to
 * the sky there. */
export interface Shown {
  x: number;
  z: number;
  facing: number;
  /** the middle of what their first pose covers (across the body and out from it), metres */
  middle: [number, number];
  height: number;
  width: number;
  /** their own chance, 0 to 1 (src/language/hash.ts, formChance) */
  chance: number;
  skin: Paint;
  clothes: Paint;
  /** the poses they go through, in turn from the one they open in */
  round: readonly string[];
  /** each of `round`'s number among the shapes */
  shapes: number[];
  corners: number;
  runs: Record<'places' | 'facings' | 'joints' | 'shares' | 'breath' | 'shapes' | 'triangles', Run>;
  rig: { bones: string[]; parents: number[]; rest: Run };
  /** their moves, solved on their ground (playback.ts): all of them, a run of motion.bin, and the pose they open in, a
   * run of people.bin */
  motion: Run;
  opens: Run;
  within?: Within;
}

let read: Body | undefined;
const body = (): Body => {
  if (!read) {
    const file = readFileSync('scripts/phylomorph-body/body.bin');
    read = settled(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
  }
  return read;
};

/** The skin's triangles that show: the clothes lie so close over the rest that it would come through them. A triangle
 * is left out when all of it is under the cloth and none of it near a hem. Worked out on the body at rest.
 * And the skin's places, tucked in where the clothes are over it, less and less toward a hem. */
function bare(from: Body): { triangles: Uint16Array; places: Float32Array } {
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
  const [outward, clothward] = [facings(skin, from.triangles), facings(over, cloth)];
  const places = skin.slice();
  const under = Array.from({ length: skin.length / 3 }, (_, v) => {
    let [near, hem, at] = [Infinity, Infinity, 0];
    for (let c = 0; c < over.length / 3; c++) {
      const away = apart(skin, v, over, c);
      if (away < near) [near, at] = [away, c];
      if (isHem[c] && away < hem) hem = away;
    }
    const proud = [0, 1, 2].reduce(
      (sum, k) =>
        sum + ((skin[3 * v + k] as number) - (over[3 * at + k] as number)) * (clothward[3 * at + k] as number),
      0,
    );
    if (near < 0.03 ** 2 && !isHem[at] && proud < 0.003) {
      const tuck = Math.min(TUCK, Math.sqrt(hem) / 3);
      for (let k = 0; k < 3; k++)
        places[3 * v + k] = (skin[3 * v + k] as number) - tuck * (outward[3 * v + k] as number);
    }
    return near < 0.03 ** 2 && hem > 0.03 ** 2;
  });
  const shows: number[] = [];
  for (let t = 0; t < from.triangles.length; t += 3) {
    const corners = [0, 1, 2].map((k) => from.triangles[t + k] as number);
    if (!corners.every((v) => under[v])) shows.push(...corners);
  }
  return { triangles: Uint16Array.from(shows), places };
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

/** the share of the sky the rest of the body leaves each corner, 0 to 1 */
function openness(at: Float32Array, triangles: Uint16Array): Float32Array {
  const inside = volume(at, triangles);
  const facing = facings(at, triangles);
  return Float32Array.from({ length: at.length / 3 }, (_, v) => {
    const p = [at[3 * v], at[3 * v + 1], at[3 * v + 2]] as Spot;
    const n = [facing[3 * v], facing[3 * v + 1], facing[3 * v + 2]] as Spot;
    let [open, all] = [0, 0];
    for (const way of ways) {
      const toward = way[0] * n[0] + way[1] * n[1] + way[2] * n[2];
      if (toward <= 0) continue;
      all += toward;
      let hit: boolean | undefined = false;
      for (let s = 0; hit === false; s += BOX)
        hit = inside(p[0] + n[0] * OFF + way[0] * s, p[1] + n[1] * OFF + way[1] * s, p[2] + n[2] * OFF + way[2] * s);
      if (!hit) open += toward; // (undefined: it left the body's box, so nothing hides it)
    }
    return open / Math.max(all, 1e-6);
  });
}

/** how much blood shows through the skin, 0 to 1 (a lip is 1): where a body is thin or worked, more than elsewhere */
const BLOOM: { bone: string; at: readonly [number, number, number]; wide: number; much: number }[] = [
  { bone: 'head', at: [0.082, 0.035, -0.012], wide: 0.03, much: 0.3 }, // the ears
  { bone: 'head', at: [0.045, 0.0, 0.095], wide: 0.024, much: 0.16 }, // the cheeks
  { bone: 'head', at: [0, 0.003, 0.121], wide: 0.016, much: 0.2 }, // the nose
  { bone: 'finger1-3.L', at: [0, 0, 0], wide: 0.022, much: 0.22 },
  { bone: 'finger2-3.L', at: [0, -0.012, 0.01], wide: 0.022, much: 0.22 },
  { bone: 'finger3-3.L', at: [0, -0.012, 0.01], wide: 0.022, much: 0.22 },
  { bone: 'finger4-3.L', at: [0, -0.012, 0.01], wide: 0.022, much: 0.22 },
  { bone: 'finger5-3.L', at: [0, -0.012, 0.01], wide: 0.022, much: 0.22 },
  { bone: 'lowerarm01.L', at: [0, 0, -0.03], wide: 0.035, much: 0.14 }, // the elbows
  { bone: 'foot.L', at: [0, -0.06, -0.03], wide: 0.04, much: 0.2 }, // the heels
  { bone: 'foot.L', at: [0.02, -0.06, 0.15], wide: 0.06, much: 0.16 }, // the toes
];
function bloom(from: Body): Float32Array {
  const spots = BLOOM.flatMap(({ bone, at, wide, much }) => {
    const i = from.bone[bone];
    if (i === undefined) throw new Error(`body.bin has no bone ${bone}, where blood shows through the skin.`);
    const middle = at.map((x, k) => (from.rest[3 * i + k] as number) + x) as Spot;
    return [1, -1].map((side) => ({ middle: [side * middle[0], middle[1], middle[2]] as Spot, wide, much }));
  });
  return Float32Array.from({ length: from.skin.pos.length / 3 }, (_, v) => {
    const p = from.skin.pos.subarray(3 * v, 3 * v + 3);
    return Math.max(
      ...spots.map(({ middle, wide, much }) => {
        const far = Math.hypot(...middle.map((m, k) => m - (p[k] as number)));
        return much * Math.exp(-((far / wide) ** 2));
      }),
    );
  });
}

/** an eye's corners face straight out from its middle, so the page can paint the iris by the way they face at rest */
function roundEyes(from: Body, face: Uint8Array, facing: Float32Array): void {
  const middles = ['eye.L', 'eye.R'].map((name) => {
    const bone = from.bone[name];
    if (bone === undefined) throw new Error(`body.bin has no bone ${name}. Bake it with scripts/phylomorph-body.ts.`);
    return from.rest.subarray(3 * bone, 3 * bone + 3);
  });
  for (let v = 0; v < face.length / 4; v++) {
    if (face[4 * v + 3] !== EYE) continue;
    const at = from.skin.pos.subarray(3 * v, 3 * v + 3);
    const off = middles.map((middle) => middle.map((m, k) => (at[k] as number) - m));
    const [left, right] = off.map((o) => Math.hypot(...o)) as [number, number];
    const out = off[left < right ? 0 : 1] as Float32Array;
    facing.set(
      out.map((o) => o / Math.min(left, right)),
      3 * v,
    );
  }
}

const both = <T extends Float32Array | Uint8Array | Int16Array>(a: T, b: T): T => {
  const out = new (a.constructor as new (n: number) => T)(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};
/** the numbers of a corner's four 16-bit ones: three of a move, and one more */
const fours = (moves: Int16Array | undefined, count: number, last: (v: number) => number): Int16Array =>
  Int16Array.from({ length: 4 * count }, (_, i) =>
    i % 4 === 3 ? last(i >> 2) : (moves?.[3 * (i >> 2) + (i % 4)] ?? 0),
  );

/** Every person, and the bodies they are made from (scripts/arising-within.ts lays what is within over the same). */
export function people(
  given: readonly Person[],
  height: (east: number, north: number) => number,
  inTime: (person: number, moves: Played) => void,
): { shown: Shown[]; bin: Uint8Array; motion: Uint8Array; bodies: Body[] } {
  const motions: Uint8Array[] = [];
  let moved = 0;
  const pieces: Uint8Array[] = [];
  let size = 0;
  const put = (numbers: Float32Array | Uint8Array | Int8Array | Int16Array | Uint16Array): Run => {
    const run: Run = [size, numbers.length];
    const bytes = new Uint8Array(4 * Math.ceil(numbers.byteLength / 4));
    bytes.set(new Uint8Array(numbers.buffer, numbers.byteOffset, numbers.byteLength));
    pieces.push(bytes);
    size += bytes.length;
    return run;
  };
  const bodies: Body[] = [];
  const shown = given.map((person, who): Shown => {
    const { h } = body();
    const plain = atAge(body(), person.age);
    const { body: from, creased } = dressed(plain);
    bodies.push(from);
    const { skin, clothes } = from;
    const count = skin.pos.length / 3;
    const shows = bare(plain);
    const places = both(shows.places, clothes.pos);
    const corners = places.length / 3;
    const triangles = Uint16Array.from([...shows.triangles, ...from.clothTriangles.map((i) => i + count)]);
    const facing = both(facings(skin.pos, from.triangles), facings(clothes.pos, from.clothTriangles));
    const { face } = skin;
    if (!face) throw new Error('body.bin has no face. Bake it with scripts/phylomorph-body.ts.');
    roundEyes(from, face, facing);
    const what = (v: number) => (v >= count ? -127 : face[4 * v + 3] === EYE ? 64 : 127);
    const rosy = bloom(from);
    const tone = (v: number) =>
      v >= count
        ? 0
        : Math.max(face[4 * v + 2] as number, 255 * (rosy[v] as number)) / 255 - (face[4 * v + 1] as number) / 255;
    const names = [...new Set(person.round)];
    const posed = (layer: Exclude<Layer, 'bones'>, key: string): Float32Array => {
      const clip = { kind: 'pose', key } as const;
      const out = new Float32Array(from[layer].pos.length);
      return skinned(from[layer], fk(from, poseOf(from, clip, 0)), out, 0, fitOf(from, layer, clip, 0));
    };
    const shaped = names.map((key) => both(posed('skin', key), posed('clothes', key)));
    const shapes = names.map((key, i) => {
      const open = openness(shaped[i] as Float32Array, triangles);
      const fits = both(
        from.fits.skin.get(key) ?? new Int16Array(3 * count),
        from.fits.clothes.get(key) ?? new Int16Array(clothes.pos.length),
      );
      return fours(fits, corners, (v) =>
        Math.round(32767 * (open[v] as number) * (v < count ? 1 : 1 - 0.55 * (creased[v - count] as number))),
      );
    });
    const spans = (at: Float32Array, k: number): [number, number] => {
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = k; i < at.length; i += 3) [lo, hi] = [Math.min(lo, at[i] as number), Math.max(hi, at[i] as number)];
      return [lo, hi];
    };
    // they rest on the ground, the middle of what the first pose covers over their place
    const middle = [0, 2].map((k) => {
      const [lo, hi] = spans(shaped[0] as Float32Array, k);
      return (lo + hi) / 2;
    }) as [number, number];
    const frame = { rest: from.rest, parents: h.parents };
    const { whole, opens: opening } = motionOf(from, person, middle, height);
    const moves = played(frame, whole);
    inTime(who, moves);
    for (const { pose, bearer, gap } of moves.floating)
      process.stderr.write(
        `A person cannot be grounded: in ${pose} their ${bearer} is ${(100 * gap).toFixed(1)} cm off.\n`,
      );
    const run: Run = [moved, whole.length];
    motions.push(whole, new Uint8Array(-whole.length & 3));
    moved += whole.length + (-whole.length & 3);
    const opens = put(opening);
    // the most they stand and reach, by their bones, a tenth of a second at a time (and the flesh over them)
    let [tall, reach] = [0, 0];
    for (let t = 0; t < moves.long; t += 0.1)
      for (const [x, y, z] of moves.at(t).bones.wp) {
        tall = Math.max(tall, y + FLESH);
        reach = Math.max(reach, Math.hypot(x - middle[0], z - middle[1]) + FLESH);
      }
    const breath = both(skin.breath ?? new Int16Array(3 * count), clothes.breath ?? new Int16Array(clothes.pos.length));
    return {
      ...{ x: person.x, z: person.z, facing: person.facing, middle, height: tall, width: 2 * reach },
      ...{ chance: person.chance, skin: paint(person.skin), clothes: paint(person.clothes) },
      ...{ round: person.round, shapes: person.round.map((name) => names.indexOf(name)) },
      corners,
      runs: {
        places: put(places),
        facings: put(
          Int8Array.from({ length: 4 * corners }, (_, i) =>
            i % 4 === 3 ? what(i >> 2) : Math.round(127 * (facing[3 * (i >> 2) + (i % 4)] as number)),
          ),
        ),
        joints: put(both(skin.skinI, clothes.skinI)),
        shares: put(both(skin.skinW, clothes.skinW)),
        breath: put(fours(breath, corners, (v) => Math.round(32767 * tone(v)))),
        shapes: put(shapes.reduce((a, b) => both(a, b))),
        triangles: put(triangles),
      },
      rig: { bones: h.bones, parents: h.parents, rest: put(from.rest) },
      ...{ motion: run, opens },
    };
  });
  const bin = new Uint8Array(size);
  let to = 0;
  for (const piece of pieces) {
    bin.set(piece, to);
    to += piece.length;
  }
  const motion = new Uint8Array(moved);
  let into = 0;
  for (const piece of motions) {
    motion.set(piece, into);
    into += piece.length;
  }
  return { shown, bin, motion, bodies };
}
