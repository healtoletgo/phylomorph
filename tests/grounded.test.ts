// What a pose says bears a person is on the ground they are given, whatever its shape, nothing of them is under it, and
// their knees and elbows go one way (meta/design/grounded.md). Measured on the skin as the bones carry it, before any
// of it gives way to the ground.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { bearerOf, LIMB_NAMES, STANCES, stanceOf } from '../src/arising/bearing.ts';
import { movesOf } from '../src/arising/moves.ts';
import { atAge, readBody, skinned } from '../src/phylomorph/body.ts';

// (the person of src/landfall/scenes/bellstone-estuary.form)
const LOOP = 'lotus standing reach fold plank cobra dog fold reach standing tree warrior triangle'.split(' ');
const HOLD = 2;
const SURFACES: Record<string, (x: number, z: number) => number> = {
  flat: () => 0,
  'a slope of 20 degrees': (x, z) => Math.tan(Math.PI / 9) * (0.8 * x + 0.6 * z),
  'rough ground': (x, z) => 0.025 * Math.sin(x * 13 + 1) * Math.sin(z * 11 + 2) + 0.012 * Math.sin((x + z) * 23),
};
/** metres: how far off the ground what bears may be (on rough ground a sole rests on the high places), and how far
 * into it flesh may reach (it gives way there) */
const OFF = 0.01;
const OFF_ROUGH = 0.03;
const INTO = 0.02;
/** degrees a second a knee or elbow may swing about the line from its limb's root to its end */
const SWING = 250;

const file = readFileSync('scripts/phylomorph-body/body.bin');
const body = atAge(readBody(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer), 45);
const names = body.h.bones;
const flesh = { ...body.skin, fit: (pose: string) => body.fits.skin.get(pose) };
const carrier = Array.from({ length: body.skin.pos.length / 3 }, (_, v) => {
  const shares = body.skin.skinW.subarray(4 * v, 4 * v + 4);
  return names[body.skin.skinI[4 * v + shares.indexOf(Math.max(...shares))] as number] as string;
});
const where = (is: (bone: string, v: number) => boolean): number[] =>
  carrier.flatMap((bone, v) => (is(bone, v) ? [v] : []));
/** the regions of the skin each word sets down: each has to reach the ground */
function regions(word: string): number[][] {
  const [kind, side] = word.split('.');
  const own = (match: RegExp) => where((bone) => bone.endsWith(`.${side}`) && match.test(bone));
  const foot = own(/^foot/);
  const z = (v: number) => body.skin.pos[3 * v + 2] as number;
  const [back, front] = [Math.min(...foot.map(z)), Math.max(...foot.map(z))];
  const heel = foot.filter((v) => z(v) < back + 0.35 * (front - back));
  const ball = foot.filter((v) => z(v) > back + 0.7 * (front - back));
  if (kind === 'sole') return [heel, ball];
  if (kind === 'ball') return [[...ball, ...own(/^toe/)]];
  if (kind === 'instep') return [[...foot, ...own(/^toe/)]];
  if (kind === 'palm') return [own(/^wrist/), own(/^(metacarpal|finger\d-1)/), own(/^finger\d-3/)];
  if (kind === 'knee') return [own(/^lowerleg/)];
  return [where((bone) => /^(root|spine05|upperleg)/.test(bone))];
}
/** the skin at a time, with the shape its poses give it, as it is drawn */
function skin(moves: ReturnType<typeof movesOf>, poses: readonly string[], t: number): Float32Array {
  const now = moves.at(t);
  const [from, to] = [now.from, now.to].map((i) => body.fits.skin.get(poses[i] as string));
  const fit = from && to ? { from, to, amount: now.amount } : undefined;
  return skinned(body.skin, now.bones, new Float32Array(body.skin.pos.length), 0, fit);
}
function over(at: Float32Array, surface: (x: number, z: number) => number): Float32Array {
  return Float32Array.from(
    { length: at.length / 3 },
    (_, v) => (at[3 * v + 1] as number) - surface(at[3 * v] as number, at[3 * v + 2] as number),
  );
}
const least = (of: Float32Array, list?: number[]) =>
  list ? list.reduce((low, v) => Math.min(low, of[v] as number), Infinity) : of.reduce((a, b) => Math.min(a, b));
function bearing(pose: string, gaps: Float32Array, where_: string, faults: string[], off: number): void {
  const stance = stanceOf(pose);
  if ('hovers' in stance) return;
  for (const word of stance.bears)
    for (const region of regions(word)) {
      const gap = least(gaps, region);
      if (gap > (/seat|hips/.test(word) ? off + 0.005 : off))
        faults.push(`${word} of ${pose} is ${gap.toFixed(3)} m over the ground ${where_}`);
    }
}

for (const [ground, surface] of Object.entries(SURFACES)) {
  const off = ground === 'rough ground' ? OFF_ROUGH : OFF;
  test(`every pose bears on ${ground}`, () => {
    const faults: string[] = [];
    for (const pose of Object.keys(STANCES)) {
      const moves = movesOf(body, flesh, [pose], HOLD, undefined, surface);
      const gaps = over(skin(moves, [pose], 1), surface);
      bearing(pose, gaps, 'held', faults, off);
      if (least(gaps) < -INTO)
        faults.push(`${pose}: ${carrier[gaps.indexOf(least(gaps))]} is ${(-least(gaps)).toFixed(3)} m into the ground`);
    }
    assert.deepEqual(faults, []);
  });
  test(`all through the moves they stand on ${ground}`, () => {
    const moves = movesOf(body, flesh, LOOP, HOLD, undefined, surface);
    const faults: string[] = [];
    for (let t = 0; t < moves.long; t += 0.1) {
      const now = moves.at(t);
      const gaps = over(skin(moves, LOOP, t), surface);
      const at = `at ${t.toFixed(1)} s (${LOOP[now.from]} to ${LOOP[now.to]})`;
      if (now.from === now.to) bearing(LOOP[now.from] as string, gaps, at, faults, off);
      if (least(gaps) < -INTO)
        faults.push(`${carrier[gaps.indexOf(least(gaps))]} is ${(-least(gaps)).toFixed(3)} m into the ground ${at}`);
      if (least(gaps) > off) faults.push(`nothing is on the ground ${at}: ${least(gaps).toFixed(3)} m`);
      // a foot or hand that bears in both poses, and has nowhere else to go, stays down
      for (const limb of LIMB_NAMES) {
        const [a, b] = [LOOP[now.from], LOOP[now.to]].map((pose) => bearerOf(stanceOf(pose as string), limb));
        if (!(limb.startsWith('hand') && a && b)) continue;
        const gap = least(gaps, regions(a).flat());
        if (gap > off) faults.push(`${limb} lets go ${at}: ${gap.toFixed(3)} m`);
      }
    }
    assert.deepEqual(
      faults.filter((_, i) => i % Number(process.env['EVERY'] ?? 1) === 0).slice(0, 20),
      [],
      `${faults.length} faults`,
    );
  });
}

test('knees and elbows swing one way at a time, never at a jump', () => {
  const moves = movesOf(body, flesh, LOOP, HOLD);
  const faults: string[] = [];
  const HZ = 60;
  for (const chain of ['upperarm01 lowerarm01 wrist', 'upperleg01 lowerleg01 foot'])
    for (const side of ['L', 'R']) {
      const joints = chain.split(' ').map((name) => names.indexOf(`${name}.${side}`));
      let before: { axis: number[]; out: number[] } | null = null;
      for (let t = 0; t < moves.long; t += 1 / HZ) {
        const now = moves.at(t);
        const [a, b, c] = joints.map((i) => now.bones.wp[i] as number[]) as [number[], number[], number[]];
        const way = c.map((x, k) => x - (a[k] as number));
        const long = Math.hypot(...way);
        const axis = way.map((x) => x / long);
        const mid = b.map((x, k) => x - (a[k] as number));
        const along = mid.reduce((sum, x, k) => sum + x * (axis[k] as number), 0);
        const out = mid.map((x, k) => x - along * (axis[k] as number));
        // (a limb held nearly straight has no way it points)
        const bent = Math.hypot(...out) > 0.025;
        if (before && bent) {
          const dot = (p: number[], q: number[]) => p.reduce((sum, x, k) => sum + x * (q[k] as number), 0);
          const carried = before.out.map((x, k) => x - dot(before?.out as number[], axis) * (axis[k] as number));
          const cos = dot(carried, out) / (Math.hypot(...carried) * Math.hypot(...out));
          const speed = (Math.acos(Math.min(1, cos)) * 180 * HZ) / Math.PI;
          if (speed > SWING)
            faults.push(`${chain.split(' ')[1]}.${side} swings ${speed.toFixed(0)}°/s at ${t.toFixed(2)} s`);
        }
        before = bent ? { axis, out } : null;
      }
    }
  assert.deepEqual(faults.slice(0, 20), [], `${faults.length} faults`);
});

test('a pose that does not say what bears it is refused', () => {
  assert.throws(() => stanceOf('seated'), /bears.*hovers/s);
});
