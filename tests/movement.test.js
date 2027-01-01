// The movement library: what is committed stands on our body, and the body gets to it (meta/design/movement-library.md).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { elbowsOf } from '../scripts/movement/elbow.ts';
import { BLENDSHAPES, facer } from '../scripts/movement/face.ts';
import { over } from '../scripts/movement/floor.ts';
import { checkedPoses, traveller } from '../scripts/movement/library.ts';
import { wholeLinks, wholeRules } from '../scripts/movement/library-files.ts';
import { fingerPointsOf, pointsOf } from '../scripts/movement/points.ts';
import { jointsOf } from '../scripts/movement/ranges.ts';
import { relaxing } from '../scripts/movement/relax.ts';
import { retargeter } from '../scripts/movement/retarget.ts';
import { body } from '../scripts/movement/rig.ts';
import { rolledBy } from '../scripts/movement/rolls.ts';
import { between, shaper } from '../scripts/movement/shape.ts';
import { stoodOf } from '../scripts/movement/stood.ts';
import { checked } from '../scripts/movement/take.ts';
import { harmonicsAt, harmonicsIn } from '../scripts/movement/variation.ts';
import { fk } from '../src/arising/body.ts';
import { plus as add } from '../src/arising/turns.ts';

const folder = new URL('../scripts/movement/library/', import.meta.url);
const read = (name) => JSON.parse(fs.readFileSync(new URL(name, folder), 'utf8'));
const files = fs
  .readdirSync(folder)
  .filter((name) => name.startsWith('poses'))
  .sort();
const poses = files.flatMap((name) => read(name).poses);
// (each stands on the floor once for all the tests, as that takes the longest)
const stood = stoodOf(body, poses);
const stands = (entry, mirrored = false) => {
  const { p, q } = stood[2 * entry + Number(mirrored)];
  return { p: [...p], q: q.slice() };
};
const travel = traveller(body, wholeRules(), poses, wholeLinks(), stood);
const shape = shaper(body);
const blendshapes = read('blendshapes.json');

test('every pose of the library stands on the floor, and says where it comes from', () => {
  for (const name of files) checkedPoses(read(name), name);
  assert.equal(
    new Set(files.flatMap((name) => read(name).poses.map((pose) => `${name} ${pose.name}`))).size,
    poses.length,
  );
  for (const [i, pose] of poses.entries()) {
    const low = Math.min(...fk(body, stands(i)).wp.map((at) => at[1]));
    // (a chest that lies on the floor is this deep, and the crown of a head over the joints of the eyes)
    assert.ok(low > 0 && low < 0.13, `${pose.name}: its lowest bone is ${low.toFixed(3)} m over the floor`);
  }
});
test('a body rests on its skin: none of its poses is over the floor, and only a seat is pressed into it', () => {
  for (const [i, pose] of poses.entries()) {
    const { hands, rest, under } = over(body, stands(i));
    const high = Math.min(hands, rest);
    assert.ok(
      high < 0.015 && under < 0.01,
      `${pose.name}: ${high.toFixed(3)} m over the floor, ${under.toFixed(3)} under`,
    );
  }
});
test('onto the shoulders and off them the body rolls over its back, never over its head', () => {
  const root = 4 * body.h.parents.indexOf(-1);
  const at = (name) => poses.findIndex((pose) => pose.name === name);
  for (const [from, to, back] of [
    ['Lying on the back', 'Plow', 190],
    ['Plow', 'Staff', -260],
  ]) {
    const way = travel.to(stands(at(from)), at(to));
    const hips = Array.from({ length: 41 }, (_, i) => [...way.at((way.seconds * i) / 40).q.subarray(root, root + 4)]);
    const rolled = hips.slice(1).reduce((sum, q, i) => sum + rolledBy(hips[i], q), 0);
    assert.ok(Math.abs(rolled - back) < 40, `${from} → ${to}: rolled back ${rolled.toFixed(0)}°, not ${back}°`);
  }
});
test('nor does it leave the floor from one low pose to another', () => {
  const at = (name) => poses.findIndex((pose) => pose.name === name);
  for (const [from, to] of [
    ['Garland', 'Seated forward bend I'],
    ['Lying on the back', 'Happy baby'],
  ]) {
    const way = travel.to(stands(at(from)), at(to));
    for (let t = 0; t <= way.seconds; t += 1 / 10) {
      const { hands, rest } = over(body, way.at(t));
      assert.ok(
        Math.min(hands, rest) < 0.03,
        `${from} → ${to}: ${Math.min(hands, rest).toFixed(3)} m up at ${t.toFixed(1)} s`,
      );
    }
  }
});
test('poses that do not say what they were made from are refused', () => {
  const whole = read('poses.json');
  const one = whole.poses[0];
  const of = (pose, from = whole.from) => ({ ...whole, from, poses: [pose] });
  assert.ok(checkedPoses(of(one), 'one'));
  assert.throws(() => checkedPoses({ ...whole, format: 'poses 1' }, 'one'), /poses 1/);
  assert.throws(() => checkedPoses(of(one, []), 'one'), /Nothing says where/);
  assert.throws(() => checkedPoses(of({ ...one, takes: undefined }), 'one'), /its takes or its page/);
  assert.throws(() => checkedPoses(of({ ...one, holds: one.holds + 1 }), 'one'), /holds/);
});
test('the other side of a pose has each hand and foot as high as the other one was', () => {
  for (const [i, pose] of poses.entries()) {
    const [a, b] = [stands(i), stands(i, true)].map((made) => pointsOf(body, fk(body, made)));
    for (const name of ['wrist', 'ankle', 'knee', 'elbow'])
      assert.ok(Math.abs(a[`${name}.L`][1] - b[`${name}.R`][1]) < 0.03, `${pose.name}: ${name}`);
  }
});
test('the body gets to a pose from another, over the floor and without a jump', () => {
  let now = stands(0);
  for (let k = 1; k <= 4; k++) {
    const entry = (k * 211) % poses.length;
    const trip = travel.to(now, entry, k % 2 === 0);
    assert.ok(trip.seconds > 0.2 && trip.seconds < 20);
    let last = null;
    for (let t = 0; t < trip.seconds + 1 / 30; t += 1 / 30) {
      now = trip.at(Math.min(t, trip.seconds));
      const { wp } = fk(body, now);
      assert.ok(
        Math.min(...wp.map((at) => at[1])) > 0.005,
        `${poses[entry].name}: under the floor at ${t.toFixed(2)} s`,
      );
      if (last) {
        const far = Math.max(
          ...wp.map((at, i) => Math.hypot(at[0] - last[i][0], at[1] - last[i][1], at[2] - last[i][2])),
        );
        assert.ok(far < 0.4, `${poses[entry].name}: a bone jumps ${far.toFixed(2)} m at ${t.toFixed(2)} s`);
      }
      last = wp;
    }
    const there = shape(fk(body, now));
    // (a foot with hardly anywhere to go stays where it is, which turns the legs a few degrees: over 3 in 1 of 300 moves)
    const off = between(there, shape(fk(body, stands(entry, k % 2 === 0))));
    assert.ok(off < 5, `${poses[entry].name}: ${off.toFixed(1)} degrees off`);
  }
});
test('a seed draws a way of its own, the same each time, between the same poses', () => {
  const from = stands(0);
  const far = (a, b) => between(shape(fk(body, a)), shape(fk(body, b)));
  const [usual, one, again, other] = [undefined, 1, 1, 2].map((seed) => travel.to(from, 211, false, seed));
  assert.deepEqual(one.by, usual.by);
  assert.equal(one.seconds, again.seconds);
  assert.notEqual(one.seconds, other.seconds);
  const half = (trip) => trip.at(trip.seconds / 2);
  assert.deepEqual(half(one), half(again));
  assert.ok(far(half(one), half(other)) > 0.5);
  for (const trip of [one, other]) {
    // (the angle between two poses that are one comes out at a hundredth of a degree)
    assert.ok(far(trip.at(0), from) < 0.05);
    assert.ok(far(trip.at(trip.seconds), usual.at(usual.seconds)) < 1);
  }
});
test('a drift at the end of a move is not learned as waves, and a wave is learned as itself', () => {
  const seen = (stray) => harmonicsIn(Array.from({ length: 21 }, (_, i) => stray(i / 20)));
  for (const size of seen((x) => x * (1 - x) ** 2)) assert.ok(Math.abs(size) < 1e-6);
  seen((x) => harmonicsAt(x)[2]).forEach((size, k) => {
    assert.ok(Math.abs(size - (k === 2 ? 1 : 0)) < 1e-6);
  });
});
test('the points of our own body put it back in the pose they are of', () => {
  const retarget = retargeter(body);
  const sk = fk(body, stands(0));
  const made = fk(body, retarget(pointsOf(body, sk)).pose);
  assert.ok(between(shape(made), shape(sk)) < 6);
});
test('a take that is not whole is refused, and says what is wrong', () => {
  const take = {
    ...{ format: 'take 1', name: 'one', person: 'one', says: '', sizes: 'measured', worked: [], points: ['head'] },
    source: { url: 'a', licence: 'b', credit: 'c', sha256: '0'.repeat(64) },
    ...{ times: [0, 1], frames: [[[0, 1, 0]], [[0, 1, 0]]] },
  };
  assert.equal(checked(take), take);
  assert.throws(() => checked({ ...take, source: { ...take.source, licence: '' } }), /licence/);
  assert.throws(() => checked({ ...take, times: [1, 0] }), /time/);
  assert.throws(() => checked({ ...take, frames: [[[0, 1, 0]]] }), /frame/);
});
test('an arm that the camera does not see comes to hang, and one seen again is where it is seen', () => {
  const standing = pointsOf(body, fk(body, stands(0)));
  const raised = { ...standing, 'elbow.L': add(standing['shoulder.L'], [0.1, 0.27, 0]) };
  raised['wrist.L'] = add(raised['elbow.L'], [0, 0.25, 0]);
  const hidden = { ...raised };
  for (const name of ['elbow.L', 'wrist.L', 'knuckle.index.L', 'knuckle.little.L']) delete hidden[name];
  const relax = relaxing(body, stands(0), elbowsOf(body, poses));
  const down = ({ points }) => points['wrist.L'][1] < points['shoulder.L'][1] - 0.4;
  assert.deepEqual(relax(raised, 0).points['wrist.L'], raised['wrist.L']);
  assert.deepEqual(relax(hidden, 0.1).points['wrist.L'], raised['wrist.L']);
  let last = null;
  for (let t = 0.2; t < 2; t += 0.033) {
    const now = relax(hidden, t);
    const step = last ? Math.hypot(...now.points['wrist.L'].map((x, k) => x - last.points['wrist.L'][k])) : 0;
    assert.ok(step < 0.15, `the wrist went ${step} m in one frame`);
    last = now;
  }
  assert.ok(down(last));
  assert.ok(last.relaxed.includes('wrist.L') && !last.relaxed.includes('wrist.R'));
  relax(raised, 2);
  const back = relax(raised, 2.5).points['wrist.L'];
  for (const [k, x] of back.entries()) assert.ok(Math.abs(x - raised['wrist.L'][k]) < 1e-6);
  // (nobody at all in the picture: the whole body is at ease, and every point is somewhere)
  for (const at of Object.values(relax({}, 5).points)) assert.ok(at.every(Number.isFinite));
});
test('fingers go where their points are', () => {
  const pose = stands(0);
  const at = body.h.bones.indexOf('finger2-2.L');
  // (about its own hinge: one bent sideways is put back to what a finger can do)
  const { bends } = jointsOf(body).get('finger2-2.L');
  pose.q.set([...bends.map((x) => x * Math.sin(0.4)), Math.cos(0.4)], 4 * at);
  const sk = fk(body, pose);
  const points = { ...pointsOf(body, sk), ...fingerPointsOf(body, sk) };
  const made = fingerPointsOf(body, fk(body, retargeter(body)(points).pose));
  const way = (all, a, b) => all[b].map((x, k) => x - all[a][k]);
  const [is, was] = [made, points].map((all) => way(all, 'pip.index.L', 'dip.index.L'));
  assert.ok(Math.hypot(...is.map((x, k) => x - was[k])) < 0.003);
});
test('every blendshape turns bones that the body has, and a face at ease changes nothing', () => {
  const faced = facer(body, blendshapes);
  const pose = stands(0);
  assert.deepEqual(faced(pose, {}).q, pose.q);
  assert.notDeepEqual(faced(pose, { jawOpen: 1 }).q, pose.q);
  for (const name of Object.keys(blendshapes.turns)) assert.ok(BLENDSHAPES.includes(name), name);
});
test('a hand that bears the body lies flat, and one that only touches the floor as the body stands does not', async () => {
  const { everyPose } = await import('../scripts/movement/library-files.ts');
  const { poseOf } = await import('../scripts/movement/library.ts');
  const entries = everyPose();
  const heights = (name, side) => {
    const { wp } = fk(
      body,
      poseOf(
        body,
        entries.find((entry) => entry.name === name),
      ),
    );
    return ['wrist', 'finger3-1', 'finger3-3'].map((bone) => wp[body.h.bones.indexOf(`${bone}.${side}`)][1]);
  };
  for (const name of ['Plank', 'Downward-facing dog', 'Lying face down, hands by the shoulders', 'Upward dog', 'Table'])
    for (const side of ['L', 'R']) {
      const [wrist, knuckle, tip] = heights(name, side);
      assert.ok(wrist < 0.1 && knuckle < 0.1 && tip < 0.08, `${name}, ${side}: ${[wrist, knuckle, tip]}`);
      assert.ok(wrist - tip < 0.06, `${name}, ${side}: the hand stands on its fingertips`);
    }
  const [wrist, , tip] = heights('Crouching, hands to the floor', 'L');
  assert.ok(wrist - tip > 0.1, 'who squats only reaches down to the floor');
});
test('the arms of Boat and the hands of Skull-shining breath are beside or on the legs, not in them', async () => {
  const { everyPose } = await import('../scripts/movement/library-files.ts');
  const { poseOf } = await import('../scripts/movement/library.ts');
  const entries = everyPose();
  const mix = (a, b, share) => a.map((x, i) => x + (b[i] - x) * share);
  const steps = Array.from({ length: 21 }, (_, i) => i / 20);
  for (const name of ['Boat', 'Skull-shining breath']) {
    const { wp } = fk(
      body,
      poseOf(
        body,
        entries.find((entry) => entry.name === name),
      ),
    );
    const at = (bone) => wp[body.h.bones.indexOf(bone)];
    const line = (from, to) => steps.map((share) => mix(at(from), at(to), share));
    for (const side of ['L', 'R']) {
      const arm = [...line(`lowerarm01.${side}`, `wrist.${side}`), ...line(`wrist.${side}`, `finger3-1.${side}`)];
      const leg = [...line(`upperleg01.${side}`, `lowerleg01.${side}`), ...line(`lowerleg01.${side}`, `foot.${side}`)];
      const gap = Math.min(...arm.flatMap((a) => leg.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))));
      assert.ok(gap > 0.06, `${name}, ${side}: the arm is ${gap.toFixed(3)} m from the middle of the leg`);
    }
  }
});
