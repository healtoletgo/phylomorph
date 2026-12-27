import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages } from '../src/arising/messages.js';
import { page, wrong } from './saying.js';

test('a part said again is changed, in its place, and what is made from it follows', async () => {
  const { on, say } = await page();
  await say('part b = paperBirch { where = @N/14m }');
  await say('part c = b { where = @E/20m }');
  const heights = () => on.added.plants.map(({ height }) => Number(height.toFixed(2)));
  const label = () => messages.at(-1).label;
  // (in the line, b is what it was)
  await say('part b = b { height = b.height * 1.5 } // tall');
  assert.deepEqual(heights(), [18, 18]);
  assert.match(
    label(),
    /^b is changed\. It stands 14 m away\.\n[\s\S]*c is made from it[\s\S]*It was: part b = paperBirch/,
  );
  await say('part b = b { height = b.height / 2 }');
  assert.deepEqual(heights(), [9, 9]);
  assert.deepEqual([on.kept.parts.length, on.kept.parts[0].before.length], [2, 2]);
  assert.equal(messages.filter((it) => it.part?.name === 'b').length, 1, 'one Remove');
  await say('part b = b {}');
  assert.match(label(), /^Nothing changes/);
  // (as it was kept, it stands the same when the page opens again, and all that was said is there)
  const from = messages.length;
  const again = await page({}, structuredClone(on.kept));
  assert.deepEqual(again.on.added.plants, on.added.plants);
  assert.equal(messages.slice(from).filter((it) => it.said && /^part b/.test(it.label)).length, 3);
  // (a mistake changes nothing, and says whose it is)
  const before = JSON.stringify(on.kept);
  await wrong(say, 'part b = c { height = 3m }', /b can’t be made from c/);
  await wrong(say, 'part b = b { height = lofty }', /lofty/);
  await say('part c = b { width = 3m }');
  await wrong(say, 'part b = words { text = "hi" }', /c is made from b, and could not be from this/);
  await wrong(say, 'part river = pine {}', /only what was said can be changed/);
  assert.equal(on.kept.parts[0].line, JSON.parse(before).parts[0].line);
});

test('words said again stand where they stood, as high as they look there', async () => {
  const { on, say } = await page();
  await say('part m = words { text = "remember"; where = @N/60m }');
  await say('part m = words { text = "we swam here" }');
  assert.deepEqual(
    on.added.words.map(({ text, x, z, height }) => [text, x, z, height]),
    [['we swam here', 0, -60, 4]],
  );
});
