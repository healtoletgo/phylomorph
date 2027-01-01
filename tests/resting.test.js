// Who sits, sits on the floor: in each of these something hung in the air, by as much as the heel in Staff, 12 cm.
import assert from 'node:assert/strict';
import test from 'node:test';
import { endsOf } from '../scripts/movement/floor.ts';
import { poseOf } from '../scripts/movement/library.ts';
import { everyPose } from '../scripts/movement/library-files.ts';
import { body } from '../scripts/movement/rig.ts';
import { fk, skinned } from '../src/arising/body.ts';

const entries = everyPose();
const ends = endsOf(body);
/** how high the lowest skin of some bones is, metres */
function low(pose, which) {
  const sk = fk(
    body,
    poseOf(
      body,
      entries.find(({ name }) => name === pose),
    ),
  );
  const heights = ends
    .filter(({ name }) => which.test(name))
    .flatMap(({ mesh, placed }) => [...skinned(mesh, sk, placed)].filter((_, i) => i % 3 === 1));
  return Math.min(...heights);
}
const rests = (pose, which, most = 0.01) => {
  const high = low(pose, which);
  assert.ok(high < most && high > -0.045, `${pose}: ${which} is ${(100 * high).toFixed(1)} cm over the floor`);
};
test('a seat, and the legs and knees that lie beside it, are on the floor', () => {
  for (const side of ['L', 'R']) {
    rests('Staff', new RegExp(`^foot.*\\.${side}$`));
    rests('Lotus', new RegExp(`^lowerleg.*\\.${side}$`));
    rests('Bound angle', new RegExp(`^lowerleg.*\\.${side}$`));
  }
  for (const pose of ['Staff', 'Lotus', 'Half pigeon', 'Bellows breath']) rests(pose, /^(root|spine05|upperleg01)/);
});
test('a leg that is held up stays up', () => {
  assert.ok(low('Boat', /^foot/) > 0.3);
});
