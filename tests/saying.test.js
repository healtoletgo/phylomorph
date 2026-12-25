import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { messages, removeRefused } from '../src/arising/messages.js';
import { createReader } from '../src/arising/reader.js';
import { createSaying } from '../src/arising/saying.js';

// A line said to the running scene (src/arising/saying.js), on the estuary itself.
const read = (name) => readFileSync(new URL(`../src/landfall/${name}`, import.meta.url), 'utf8');
const files = [read('scenes/bellstone-estuary.form'), read('prelude.form')];
/** a page whose weather is `now`, and on its way to `coming` */
async function page(more = {}, before = { next: 1, parts: [] }) {
  const now = { cumulus: 0.28, windSpeed: 7, windFrom: 81.5, windGust: 0.75, visibility: 300, aurora: 0.45, mist: 0 };
  const on = { sent: null, coming: {}, now: { ...now, ...more } };
  on.kept = before;
  const motion = {
    coming: () => on.coming,
    weather: (patch) => {
      on.sent = patch;
      on.coming = patch;
    },
  };
  const play = {
    can: (leaf) => !leaf.heart,
    sets: (leaf) => ['moment', 'view', 'look'].some((kind) => kind in leaf),
    begin(leaf) {
      on.played = leaf;
      return leaf.bell ? 'It is hidden.' : '';
    },
  };
  // (how the page tells where there is room, and what a layer that can't draw something does)
  const room = {
    ready: () => true,
    highAt: ({ x, z }) => Math.hypot(x, z) / 15,
    find: ({ height }) => ({ x: 0, z: -12, height: height ?? 0.8 }),
    seen: ({ x }) => ({ wet: false, hidden: null, inside: null, cut: false, off: x > 20 ? [100, -3] : null }),
  };
  const show = (added) => {
    if (added.words.some(({ text }) => text === 'no')) return Promise.reject(new Error('It is too long.'));
    on.added = added;
    return Promise.resolve();
  };
  const kept = {
    read: () => on.kept,
    write(next) {
      on.kept = next;
      return '';
    },
  };
  // (read here and not in a worker)
  const asked = createReader(...files);
  const later =
    (name) =>
    async (...of) =>
      structuredClone(asked[name](...of));
  const reader = { line: later('line'), named: later('named'), added: later('added'), own: later('own') };
  const say = await createSaying({
    ...{ reader, current: () => on.now, room, kept, show, motion, play },
  });
  return { on, say };
}
const wrong = (say, line, says) =>
  assert.rejects(
    () => say(line),
    (error) => says.test(error.message) && error.line === 1 && error.col > 0 && error.help.length > 0,
    line,
  );

test('a line changes what it says and nothing else', async () => {
  const { on, say } = await page();
  assert.deepEqual(await say('weather { mist = 0.6 }'), { changed: [{ name: 'mist', from: 0, to: 0.6 }] });
  assert.deepEqual(on.sent, { mist: 0.6 });
  assert.match(messages.at(-1).label, /^The weather is changing: mist 0 to 0.6\./);
});
test('every line said, and its answer, are lines of the conversation', async () => {
  const { say } = await page();
  const from = messages.length;
  await say('weather { mist = 0.6 }');
  await wrong(say, 'make it rain', /syntax-error/);
  assert.match(messages.at(-1).label, /can’t read plain words yet/);
  await say('bell { }');
  const [line, answer, refused, why, bell, hidden, ...rest] = messages.slice(from);
  assert.deepEqual([line.said, answer.to === line, line.wrong], [true, true, false]);
  assert.deepEqual([refused.label, refused.wrong, why.to === refused, why.wrong], ['make it rain', true, true, true]);
  assert.deepEqual([hidden.label, hidden.to === bell, rest.length], ['It is hidden.', true, 0]);
  removeRefused('make it rain');
  assert.deepEqual(messages.slice(from), [line, answer, bell, hidden]);
});
test('it is read in the world as it is now, and in its units', async () => {
  const { say } = await page({ windSpeed: 10 });
  assert.equal((await say('weather { windSpeed = weather.windSpeed * 2 }')).changed[0].to, 20);
  assert.deepEqual((await say('weather { visibility = 40km }')).changed, [{ name: 'visibility', from: 300, to: 40 }]);
});
test('a second line lets the first go on', async () => {
  const { on, say } = await page();
  await say('weather { mist = 0.6 }');
  on.now.mist = 0.2;
  assert.deepEqual((await say('weather { cumulus = 0.9 }')).changed, [{ name: 'cumulus', from: 0.28, to: 0.9 }]);
  assert.deepEqual(on.sent, { mist: 0.6, cumulus: 0.9 });
});
test('a line that changes nothing says so', async () => {
  const { on, say } = await page();
  assert.deepEqual(await say('weather { windFrom = 81.5° }'), { changed: [] });
  assert.equal(on.sent, null);
  assert.match(messages.at(-1).label, /Nothing changes/);
});
test('a mistake changes nothing, and says what was wrong and what to write', async () => {
  const { on, say } = await page();
  await wrong(say, 'weather { mst = 0.6 }', /"mst".*\n.*mist/s);
  await wrong(say, 'weather { mist = 3 }', /The weather "line" needs mist from 0 to 1/);
  await wrong(say, 'weather { windSpeed = 5 }', /Expected Speed, found a plain number/);
  await wrong(say, 'weather { mist = ', /./);
  await wrong(say, 'weather { mist = 0.6', /never closed/);
  await wrong(say, 'wether { mist = 1 }', /Did you mean "weather"/);
  await wrong(say, 'score { contents = [passing {}]; repeat = 2 }', /./);
  await wrong(say, 'river', /one of view, moment/);
  await wrong(say, 'becoming { from = river; to = weather }', /can tell the place of/);
  await wrong(say, 'becoming { from = rock { where = @N/9m; height = 1m; width = 1m }; to = river }', /stands nowhere/);
  await wrong(say, 'let a = 1\nweather { mist = a }', /no let/);
  await wrong(say, '', /says nothing/);
  assert.throws(() => say(3), /say needs a line/);
  assert.equal(on.sent, null);
});
test('any leaf can be said, with the names of the scene', async () => {
  const { on, say } = await page({ hour: 14, pan: 0, tilt: 0, fov: 57 });
  assert.deepEqual(await say('moment { hour = 21 }'), { changed: [{ name: 'hour', from: 14, to: 21 }] });
  assert.deepEqual(on.played, { name: 'moment', moment: { hour: 21 } });
  assert.equal((await say('view { pan = 3°; tilt = 0°; fov = 20° }')).changed.length, 2);
  assert.deepEqual(await say('becoming { name = "Stone"; from = rocks.inTheMeadow; to = river }'), { began: 'Stone' });
  assert.equal(on.played.becoming.from.shown.length, 3);
  assert.deepEqual(await say('becoming { from = someone; to = words { text = "me" } }'), { began: 'becoming' });
  await say('score { contents = [weather { visibility = 40km }, view { pan = 3°; tilt = 0°; fov = 20° }, bell {}] }');
  assert.equal(on.played.score.contents[0].weather.visibility, 40, 'in the page’s units');
  on.now.look = 'ink';
  assert.deepEqual(await say('look { style = "ink" }'), { changed: [] });
  // (the weather it borrowed to read the line is given back)
  assert.deepEqual((await say('weather { mist = 0.5 }')).changed.length, 1);
});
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
  assert.deepEqual([birch.height, birch.crownWidth, birch.crownBase, birch.x, birch.z], [10, 4.5, 3.5, 0, -12]);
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
    ['part thought = words { text = "x" }', /There is a “thought” already/],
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
test('what cannot begin says why', async () => {
  const { on, say } = await page();
  assert.deepEqual(await say('bell {}'), { began: null, why: 'It is hidden.' });
  on.played = null;
  assert.match((await say('heart {}')).why, /Nothing here plays a heart/);
  assert.equal(on.played, null);
});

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
  await wrong(say, 'part b = b { height = tall }', /tall/);
  await say('part c = b { crownWidth = 3m }');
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
