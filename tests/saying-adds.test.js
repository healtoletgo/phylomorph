import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages } from '../src/arising/messages.js';
import { page, wrong } from './saying.js';

test('what a line makes becomes a part of the scene, by a name', async () => {
  const { on, say } = await page();
  assert.deepEqual(await say('words { text = "hello" }'), { added: 'words1' });
  const [first] = on.added.words;
  assert.deepEqual([first.text, first.x, first.z, first.height], ['hello', 0, -12, 0.8]);
  const whole = 'part words1 = words { text = "hello"; where = @0°/12m; height = 0.8m }';
  assert.equal(messages.at(-1).label, `“hello” stands 12 m away.\n${whole}`);
  // (a mushroom is two round things, and comes by the same path)
  assert.deepEqual(await say('part hat = mushroom { where = @E/40m }'), { added: 'hat' });
  assert.deepEqual([on.added.words.length, on.added.rocks.length], [1, 2]);
  assert.match(messages.at(-1).label, /^hat stands 40 m away, out of the picture: look 100° to the right\./);
  await say('rock { height = 1m; width = 1m }');
  assert.equal(on.added.rocks.length, 3);
  assert.deepEqual(
    on.kept.parts.map(({ name }) => name),
    ['words1', 'hat', 'rock2'],
  );
  // (so does a plant, as big as its kind grows)
  assert.deepEqual(await say('part b = paperBirch { height = 10m }'), { added: 'b' });
  const [birch] = on.added.plants;
  assert.deepEqual([birch.height, birch.width, birch.crownBase, birch.x, birch.z], [10, 4.5, 3.5, 0, -12]);
  assert.equal(birch.look.leafFall, 1);
  // (its name means it from now on)
  await say('part beside = words { text = "beside"; where = hat.where }');
  assert.equal(Math.round(on.added.words[1].x), 40);
  assert.deepEqual(await say('becoming { from = words1; to = stars }'), { began: 'becoming' });
  assert.equal(messages.at(-1).label, 'becoming: words1 becomes stars.');
  assert.deepEqual([on.played.becoming.from.shown[0].z, on.played.becoming.from.shown[0].on], [-12, 0.8]);
});
test('what a line added can be removed, unless another names it', async () => {
  const { on, say } = await page();
  await say('part one = words { text = "one"; where = @N/9m }');
  const line = messages.findLast((it) => it.said);
  await say('part two = words { text = "two"; where = one.where }');
  await line.part.remove();
  assert.match(messages.at(-1).label, /one can’t be removed\. Another line uses it/);
  assert.equal(on.added.words.length, 2);
  await messages.findLast((it) => it.said).part.remove();
  await line.part.remove();
  assert.deepEqual([on.added.words.length, on.kept.parts.length, line.part], [0, 0, undefined]);
});
test('a line that can’t add anything changes nothing', async () => {
  const { on, say } = await page();
  await wrong(say, 'words { text = 3 }', /./);
  for (const [line, says] of [
    ['words { }', /text.*Write part words1 = words/],
    ['words { text = "up"; where = @E/0.1m }', /half a metre/],
    ['part words = words { text = "x" }', /There is a “words” already/],
    ['part river = words { text = "x" }', /There is a “river” already/],
    ['person { where = @N/9m }', /person can’t be added/],
    ['words { text = "no" }', /too long/],
  ]) {
    await assert.rejects(async () => say(line), line);
    assert.match(messages.at(-1).label, says, line);
    assert.equal(messages.at(-1).wrong, true);
  }
  assert.deepEqual([on.kept.parts.length, on.added?.words.length ?? 0], [0, 0]);
});
test('what lines added stands again when the page opens, without one that no longer reads', async () => {
  const part = (name, rest) => ({ name, line: `part ${name} = ${rest}`, time: 5 });
  const parts = [
    part('a', 'words { text = "a"; where = @N/9m }'),
    part('b', 'gone {}'),
    part('c', 'mushroom { where = @N/9m }'),
  ];
  const from = messages.length;
  const { on, say } = await page({}, { next: 4, parts });
  assert.deepEqual([on.added.words.length, on.added.rocks.length, on.kept.parts.length], [1, 2, 3]);
  assert.match(
    messages.filter((it) => it.to).find((it) => it.to.label === parts[1].line).label,
    /no longer stands.*gone/,
  );
  assert.equal(messages.findLast((it) => it.label === parts[0].line).part.name, 'a');
  // (a line more, or one less, keeps the one that stands nowhere; and it can be removed)
  const names = () => on.kept.parts.map(({ name }) => name).join();
  const [a] = on.added.words;
  await say('words { text = "new" }');
  assert.equal(names(), 'a,b,c,words4');
  assert.equal(on.added.words[0], a, 'the same thing, for a layer may be moving it');
  // (and to say it again mends it)
  assert.match((await say('part b = mushroom {}')).changed[0].from, /gone/);
  assert.equal(on.added.rocks.length, 4);
  assert.equal(messages.slice(from).find((it) => it.label === parts[1].line).part, undefined);
  await messages.findLast((it) => it.part?.name === 'b').part.remove();
  assert.equal(names(), 'a,c,words4');
});
