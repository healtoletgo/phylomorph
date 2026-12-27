// What the grounding tests share. What a pose says bears a person is on the ground they are given, whatever its shape, nothing of them is under it, and
// their knees and elbows go one way (meta/design/grounded.md). Measured here on the skin as the bones carry it, with
// regions of the test's own.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { meetings, partsOf } from '../src/arising/apart.ts';
import { bearerOf, STANCES, type Stance, stanceOf } from '../src/arising/bearing.ts';
import { atAge, readBody, skinned } from '../src/arising/body.ts';
import { movesOf } from '../src/arising/moves.ts';
import { bake, played, type Solved } from '../src/arising/playback.ts';
import { settled } from '../src/arising/settles.ts';

// (the person of src/arising/bellstone-estuary.form)
const LOOP =
  'lotus standing reach fold plank cobra dog fold reach standing tree warrior triangle warrior standing'.split(' ');
const HOLD = 2;
type Surface = (x: number, z: number) => number;
export const SURFACES: Record<string, Surface> = {
  flat: () => 0,
  'a slope of 20 degrees': (x, z) => Math.tan(Math.PI / 9) * (0.8 * x + 0.6 * z),
  'rough ground': (x, z) => 0.025 * Math.sin(x * 13 + 1) * Math.sin(z * 11 + 2) + 0.012 * Math.sin((x + z) * 23),
};
/** metres: how far off the ground what bears may be (less than the 3 cm the last test lifts it by; on rough ground a
 * sole rests on the high places), and how far into it flesh may reach (it gives way there) */
const OFF = 0.01;
const OFF_ROUGH = 0.018;
const INTO = 0.02;
/** degrees a second a knee or elbow may swing about the line from its limb's root to its end */
const SWING = 250;
/** metres a second a joint may go: past this it has jumped */
const FAST = 4;
const HZ = 20;
/** how often the skin is measured, in those */
const EVERY = 4;

const file = readFileSync('scripts/phylomorph-body/body.bin');
const body = atAge(
  settled(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)),
  45,
);
const names = body.h.bones;
const flesh = { ...body.skin, fit: (pose: string) => body.fits.skin.get(pose) };
const carrier = Array.from({ length: body.skin.pos.length / 3 }, (_, v) => {
  const shares = body.skin.skinW.subarray(4 * v, 4 * v + 4);
  return names[body.skin.skinI[4 * v + shares.indexOf(Math.max(...shares))] as number] as string;
});
const rest = (v: number, k: number) => body.skin.pos[3 * v + k] as number;
const where = (is: (bone: string, v: number) => boolean): number[] =>
  carrier.flatMap((bone, v) => (is(bone, v) ? [v] : []));

/** the regions of the skin a bearer sets down: each has to reach the ground */
function regions(bearer: string): number[][] {
  const [kind, side] = bearer.split('.');
  const own = (match: RegExp) => where((bone) => bone.endsWith(`.${side}`) && match.test(bone));
  if (kind === 'seat' || kind === 'hips') return [where((bone) => /^(root|spine05|upperleg)/.test(bone))];
  if (kind === 'palm') return [own(/^wrist/), own(/^(metacarpal|finger\d-1)/), own(/^finger\d-3/)];
  if (kind === 'knee') {
    // (where the shin begins: the middle of what it and the thigh both carry)
    const shared = own(/^(upperleg|lowerleg)/).filter((v) => {
      const bones = [...body.skin.skinI.subarray(4 * v, 4 * v + 4)].filter((_, k) => body.skin.skinW[4 * v + k]);
      return ['upperleg', 'lowerleg'].every((bone) => bones.some((i) => (names[i] as string).startsWith(bone)));
    });
    const joint = [0, 1, 2].map((k) => shared.reduce((sum, v) => sum + rest(v, k), 0) / shared.length);
    return [own(/^(upperleg|lowerleg)/).filter((v) => Math.hypot(...joint.map((x, k) => rest(v, k) - x)) < 0.09)];
  }
  const foot = own(/^foot/);
  const [back, front] = [Math.min(...foot.map((v) => rest(v, 2))), Math.max(...foot.map((v) => rest(v, 2)))];
  const heel = foot.filter((v) => rest(v, 2) < back + 0.35 * (front - back));
  const ball = foot.filter((v) => rest(v, 2) > back + 0.7 * (front - back));
  if (kind === 'sole') return [heel, ball];
  return kind === 'ball' ? [[...ball, ...own(/^toe/)]] : [[...foot, ...own(/^toe/)]];
}
/** the places measured: every region, and every third of the rest, as a mesh of their own */
const PARTS = ['sole', 'ball', 'instep', 'palm', 'knee'].flatMap((kind) => [`${kind}.L`, `${kind}.R`]);
const picked = new Set([...PARTS, 'seat'].flatMap((bearer) => regions(bearer).flat()));
for (let v = 0; v < carrier.length; v += 3) picked.add(v);
const kept = [...picked];
const index = new Map(kept.map((v, i) => [v, i]));
/** what is kept of a list that has `each` numbers for a place, in the order of the places kept */
const some = (of: ArrayLike<number>, each: number): number[] =>
  kept.flatMap((v) => Array.from({ length: each }, (_, k) => of[each * v + k] as number));
const mesh = {
  pos: Float32Array.from(some(body.skin.pos, 3)),
  skinI: Uint8Array.from(some(body.skin.skinI, 4)),
  skinW: Uint8Array.from(some(body.skin.skinW, 4)),
} as unknown as Parameters<typeof skinned>[0];
const shapes = new Map([...body.fits.skin].map(([pose, fit]) => [pose, Int16Array.from(some(fit, 3))]));
const found = new Map<string, number[][]>();
const places = (bearer: string): number[][] => {
  const known = found.get(bearer) ?? regions(bearer).map((list) => list.map((v) => index.get(v) as number));
  found.set(bearer, known);
  return known;
};

type Moves = Pick<Solved, 'at' | 'long'>;
/** the measured places at a time, with the shape their poses give them */
function skin(moves: Moves, poses: readonly string[], t: number): Float32Array {
  const now = moves.at(t);
  const [from, to] = [now.from, now.to].map((i) => shapes.get(poses[i] as string));
  const fit = from && to ? { from, to, amount: now.amount } : undefined;
  return skinned(mesh, now.bones, new Float32Array(mesh.pos.length), 0, fit);
}
const heights = (at: Float32Array, surface: Surface): Float32Array =>
  Float32Array.from(
    { length: at.length / 3 },
    (_, i) => (at[3 * i + 1] as number) - surface(at[3 * i] as number, at[3 * i + 2] as number),
  );
const least = (of: Float32Array, list?: number[]) =>
  list !== undefined
    ? list.reduce((low, i) => Math.min(low, of[i] as number), Infinity)
    : of.reduce((a, b) => Math.min(a, b));
function bearing(pose: string, gaps: Float32Array, off: number, when: string): string[] {
  const stance = stanceOf(pose);
  if ('hovers' in stance) return [];
  return stance.bears.flatMap((bearer) =>
    places(bearer).flatMap((region) => {
      const gap = least(gaps, region);
      const most = bearer === 'seat' || bearer === 'hips' ? off + 0.005 : off;
      return gap > most ? [`${bearer} of ${pose} is ${gap.toFixed(3)} m over the ground ${when}`] : [];
    }),
  );
}
function under(gaps: Float32Array, when: string): string[] {
  const low = least(gaps);
  if (low >= -INTO) return [];
  return [`${carrier[kept[gaps.indexOf(low)] as number]} is ${(-low).toFixed(3)} m into the ground ${when}`];
}
const held = (pose: string, surface: Surface): Float32Array =>
  heights(skin(movesOf(body, flesh, [pose], HOLD, undefined, surface), [pose], 1), surface);
/** a stance in place of a pose's own, while `run` runs */
function stood<T>(pose: string, stance: Stance, run: () => T): T {
  const table = STANCES as Record<string, Stance>;
  const own = table[pose] as Stance;
  table[pose] = stance;
  try {
    return run();
  } finally {
    table[pose] = own;
  }
}

/** the parts of a body that stay down or are lifted, each by the bearer a stance names for it */
const LIMBED = ['foot.L', 'foot.R', 'hand.L', 'hand.R', 'knee.L', 'knee.R', 'seat', 'hips'];
const KINDS: Record<string, string[]> = { foot: ['sole', 'ball', 'instep'], hand: ['palm'] };
function whole(part: string): number[] {
  const [kind, side] = part.split('.') as [string, string | undefined];
  const bearers = (KINDS[kind] ?? [kind]).map((one) => (side ? `${one}.${side}` : one));
  return [...new Set(bearers.flatMap((bearer) => places(bearer).flat()))];
}
interface Sample {
  t: number;
  from: number;
  to: number;
  /** for each part that bears in both its poses: how far off the ground, and where each of its places is over it */
  parts: Map<string, { gap: number; over: number[] }>;
}
function measured(at: Float32Array, gaps: Float32Array, a: string, b: string): Sample['parts'] {
  const parts: Sample['parts'] = new Map();
  for (const part of LIMBED) {
    const [one, two] = [a, b].map((pose) => bearerOf(stanceOf(pose), part));
    if (!(one && two)) continue;
    // (all of the limb's end, the same places however each pose bears it)
    const list = whole(part);
    parts.set(part, {
      gap: least(gaps, list),
      over: list.flatMap((i) => [at[3 * i] as number, at[3 * i + 2] as number]),
    });
  }
  return parts;
}
/** the furthest any place of a part is over the ground from where it was (with the same places each time) */
const gone = (now: number[], was: number[]): number =>
  was.reduce(
    (far, x, k) =>
      k % 2 ? far : Math.max(far, Math.hypot((now[k] as number) - x, (now[k + 1] as number) - (was[k + 1] as number))),
    0,
  );
/** what bears in both poses of a move and is let go: it is down all through, unless it has somewhere to go, and then it
 * is down till any of it has left and from when all of it has come */
function lets(samples: Sample[], off: number): string[] {
  const faults: string[] = [];
  const stills = samples.filter((one) => one.from === one.to);
  for (const one of samples) {
    if (one.from === one.to) continue;
    const [start, end] = [one.from, one.to].map((pose) => stills.find((s) => s.from === pose));
    for (const [part, now] of one.parts) {
      const [p, q] = [start?.parts.get(part), end?.parts.get(part)];
      if (!(p && q)) continue;
      const steps = gone(q.over, p.over) > 0.04;
      if (steps && Math.min(gone(now.over, p.over), gone(now.over, q.over)) > 0.01) continue;
      if (now.gap > off)
        faults.push(
          `${part} lets go at ${one.t.toFixed(1)} s (${LOOP[one.from]} to ${LOOP[one.to]}): ${now.gap.toFixed(3)} m`,
        );
    }
  }
  return faults;
}

/** a knee or elbow's place about the line from its limb's root to its end, or null where the limb is nearly straight */
function about(wp: ArrayLike<ArrayLike<number>>, joints: number[]): { axis: number[]; out: number[] } | null {
  const [a, b, c] = joints.map((i) => Array.from(wp[i] as ArrayLike<number>)) as [number[], number[], number[]];
  const way = c.map((x, k) => x - (a[k] as number));
  const axis = way.map((x) => x / Math.hypot(...way));
  const mid = b.map((x, k) => x - (a[k] as number));
  const along = dot(mid, axis);
  const out = mid.map((x, k) => x - along * (axis[k] as number));
  return Math.hypot(...out) > 0.025 ? { axis, out } : null;
}
const dot = (p: number[], q: number[]) => p.reduce((sum, x, k) => sum + x * (q[k] as number), 0);
const CHAINS = ['upperarm01 lowerarm01 wrist', 'upperleg01 lowerleg01 foot'].flatMap((chain) =>
  ['L', 'R'].map((side) => ({
    name: `${chain.split(' ')[1]}.${side}`,
    joints: chain.split(' ').map((name) => names.indexOf(`${name}.${side}`)),
  })),
);
function swings(before: ReturnType<typeof about>[], now: ReturnType<typeof about>[], t: number): string[] {
  return CHAINS.flatMap(({ name }, i) => {
    const [a, b] = [before[i], now[i]];
    if (!(a && b)) return [];
    const carried = a.out.map((x, k) => x - dot(a.out, b.axis) * (b.axis[k] as number));
    const cos = dot(carried, b.out) / (Math.hypot(...carried) * Math.hypot(...b.out));
    const speed = (Math.acos(Math.min(1, cos)) * 180 * HZ) / Math.PI;
    return speed > SWING ? [`${name} swings ${speed.toFixed(0)}°/s at ${t.toFixed(2)} s`] : [];
  });
}
/** the body's own parts, and metres one may be deeper in another than flesh gives */
const BARS = partsOf(body, flesh);
const THROUGH = 0.015;
/** the solved round as the build keeps it and the page plays it (playback.ts) */
function playedBack(surface: Surface): Moves {
  const frame = { rest: body.rest, parents: body.h.parents };
  const made = { key: 'a test', x: 0, z: 0, facing: 0, round: LOOP, body: 0, ground: [] };
  return played(frame, bake(frame, movesOf(body, flesh, LOOP, HOLD, undefined, surface), made));
}
function jumps(was: number[][], now: number[][], t: number): string[] {
  const far = was.reduce(
    (most, p, i) => Math.max(most, Math.hypot(...p.map((x, k) => x - (now[i]?.[k] as number)))),
    0,
  );
  return far * HZ > FAST ? [`a joint jumps ${far.toFixed(2)} m at ${t.toFixed(2)} s`] : [];
}
/** all round the loop once, as played, at times between the moments kept: what is off the ground or under it, and what
 * swings */
function round(surface: Surface, off: number): string[] {
  const moves = playedBack(surface);
  const faults: string[] = [];
  const samples: Sample[] = [];
  let before: ReturnType<typeof about>[] = [];
  let was: number[][] = [];
  for (let step = 0; step < moves.long * HZ; step++) {
    const t = (step + 1 / 6) / HZ;
    const now = moves.at(t);
    const limbs = CHAINS.map(({ joints }) => about(now.bones.wp, joints));
    faults.push(...swings(before, limbs, t), ...jumps(was, now.bones.wp, t));
    for (const { a, b, deep } of meetings(BARS, now.bones.wp))
      if (deep > THROUGH)
        faults.push(
          `${BARS.all[a]?.name} is ${deep.toFixed(3)} m into ${BARS.all[b]?.name} at ${t.toFixed(1)} s (${LOOP[now.from]} to ${LOOP[now.to]})`,
        );
    was = now.bones.wp;
    before = limbs;
    if (step % EVERY) continue;
    const at = skin(moves, LOOP, t);
    const gaps = heights(at, surface);
    const when = `at ${t.toFixed(1)} s (${LOOP[now.from]} to ${LOOP[now.to]})`;
    if (now.from === now.to) faults.push(...bearing(LOOP[now.from] as string, gaps, off, when));
    faults.push(...under(gaps, when));
    if (least(gaps) > off) faults.push(`nothing is on the ground ${when}: ${least(gaps).toFixed(3)} m`);
    const [a, b] = [LOOP[now.from], LOOP[now.to]] as [string, string];
    samples.push({ t, from: now.from, to: now.to, parts: measured(at, gaps, a, b) });
  }
  return [...faults, ...lets(samples, off)];
}

/** the tests of one ground: a file each, so that they run beside each other */
export function ground(name: string): void {
  const surface = SURFACES[name] as Surface;
  const off = name === 'rough ground' ? OFF_ROUGH : OFF;
  test(`every pose bears on ${name}, and lifting what bears by 3 cm is found`, () => {
    for (const pose of Object.keys(STANCES)) {
      const gaps = held(pose, surface);
      assert.deepEqual([...bearing(pose, gaps, off, 'held'), ...under(gaps, `in ${pose}`)], []);
    }
    for (const [pose, bearer] of [
      ['fold', 'palm.L'],
      ['standing', 'sole.R'],
      ['lotus', 'knee.L'],
    ] as const) {
      const gaps = held(pose, surface);
      for (const i of places(bearer).flat()) gaps[i] = (gaps[i] as number) + 0.03;
      assert.match(bearing(pose, gaps, off, 'lifted').join(), new RegExp(`${bearer.replace('.', '\\.')} of ${pose}`));
    }
  });
  test(`all through the moves they stand on ${name}, and knees and elbows never jump`, () => {
    const faults = round(surface, off);
    assert.deepEqual(faults.slice(0, 20), [], `${faults.length} faults`);
  });
}
export { bearing, held, stood };
