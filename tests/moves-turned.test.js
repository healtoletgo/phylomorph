import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pairsOf } from '../scripts/movement/generate.ts';
import { poseOf } from '../scripts/movement/library.ts';
import { everyPose } from '../scripts/movement/library-files.ts';
import { body } from '../scripts/movement/rig.ts';
import { beside, moved } from '../scripts/movement/route.ts';
import { fk } from '../src/arising/body.ts';

/** degrees that the hips turn from one pose to another */
const root = body.h.bones.indexOf('root');
const hips = (pose) => fk(body, pose).wq[root];
const between = (a, b) =>
  (360 / Math.PI) * Math.acos(Math.min(1, Math.abs(a.reduce((sum, x, i) => sum + x * b[i], 0))));
/** turned over altogether, one heading is nearly as good as another */
const AS_GOOD = 20;

// (it once set Dolphin down facing the other way from Table, and nothing that is counted about a way shows that)
test('no pose is set down turned round for nothing', () => {
  const entries = everyPose();
  const pairs = pairsOf(entries).flat();
  const asked = new Set(pairs.flatMap(({ from, to }) => [from, to]));
  const stands = new Map([...asked].map((i) => [i, poseOf(body, entries[i])]));
  const turned = pairs.flatMap(({ from, to }) => {
    const first = stands.get(from);
    const set = beside(body, first, stands.get(to));
    const start = hips(first);
    const is = between(start, hips(set));
    const least = Math.min(
      ...[60, 90, 120, 180, 240, 270, 300].map((by) =>
        between(start, hips(moved(body, set, (by * Math.PI) / 180, [0, 0, 0], [0, 0, 0]))),
      ),
    );
    return is > least + AS_GOOD
      ? [`${entries[from].name} → ${entries[to].name}: ${is.toFixed()}, not ${least.toFixed()}`]
      : [];
  });
  assert.deepEqual(turned, []);
});
