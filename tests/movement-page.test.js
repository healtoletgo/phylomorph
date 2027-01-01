// The movement library's page is made only when it is shown, so nothing else would say that it cannot be.
import assert from 'node:assert/strict';
import test from 'node:test';
import { poseOf } from '../scripts/movement/library.ts';
import { everyPose } from '../scripts/movement/library-files.ts';
import { choosers } from '../scripts/movement/page/choosing.ts';
import { body } from '../scripts/movement/rig.ts';
import { pageScripts } from '../scripts/movement/show.ts';
import { bytesOf, stoodFrom, stoodOf } from '../scripts/movement/stood.ts';

test('the page of the movement library can be made, with nothing in it that only Node has', async () => {
  const { main, worker } = await pageScripts();
  assert.ok(main.length > 0 && worker.length > 0);
});

test('the poses that the page is given stand exactly as they are worked out, every one and on both sides', () => {
  const entries = everyPose();
  const stood = stoodOf(body, entries);
  const bytes = bytesOf(stood);
  const given = stoodFrom(body, entries, bytes.buffer);
  const same = (a, b) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const alike = (one, now) => same([...one.p], [...now.p]) && same(one.q, now.q);
  assert.equal(given.length, 2 * entries.length);
  given.forEach((one, i) => {
    assert.ok(alike(one, stood[i]), `${entries[i >> 1].name}, other side ${i % 2 === 1}`);
  });
  // (and each is in its place: to work them all out again takes as long as the first time)
  for (let i = 0; i < given.length; i += 97)
    assert.ok(alike(given[i], poseOf(body, entries[i >> 1], i % 2 === 1)), entries[i >> 1].name);
  assert.throws(() => stoodFrom(body, entries, bytes.buffer.slice(4)), /bytes, not the/);
});
/** a worker that answers when it is told to */
function slowly() {
  const asked = [];
  const worker = { postMessage: (one) => asked.push(one) };
  return { worker, asked, answer: (told) => worker.onmessage({ data: told }) };
}
test('a new question of where to go takes the place of the one before, and none queue up', async () => {
  const { worker, asked, answer } = slowly();
  const chooser = choosers(() => worker);
  const [go, compare] = [chooser(), chooser()];
  const pose = { p: [0, 1, 0], q: new Float32Array(4) };
  const [first, second, third, beside] = [
    go(pose, 1, false),
    go(pose, 2, false),
    go(pose, 3, false),
    compare(pose, 9, false),
  ];
  assert.equal(asked.length, 1);
  assert.equal(await first, null);
  assert.equal(await second, null);
  answer({ id: asked[0].id, choice: { by: [1] } });
  assert.equal(asked[1].entry, 3);
  answer({ id: asked[1].id, choice: { by: [3] } });
  assert.deepEqual(await third, { by: [3] });
  answer({ id: asked[2].id, error: 'no way there' });
  await assert.rejects(beside, /no way there/);
  assert.equal(asked.length, 3);
});
