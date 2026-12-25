import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { messages, removeRefused } from '../src/arising/messages.js';
import { createSaying } from '../src/arising/saying.js';

// A line said to the running scene (src/arising/saying.js), on the estuary itself.
const read = (name) => readFileSync(new URL(`../src/landfall/${name}`, import.meta.url), 'utf8');
const files = { read: async () => read('scenes/bellstone-estuary.form'), library: async () => read('prelude.form') };
/** a page whose weather is `now`, and on its way to `coming` */
async function page(more = {}) {
  const now = { cumulus: 0.28, windSpeed: 7, windFrom: 81.5, windGust: 0.75, visibility: 300, aurora: 0.45, mist: 0 };
  const on = { sent: null, coming: {}, now: { ...now, ...more } };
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
  const room = ({ height }) => ({ x: 0, z: -12, height: height ?? 0.8 });
  const place = (one) => {
    if (one.text === 'no') return Promise.reject(new Error('It is too long.'));
    on.placed = one;
    return Promise.resolve({ wet: false, hidden: null, cut: false, off: one.x > 20 ? [100, -3] : null });
  };
  return { on, say: await createSaying({ written: files, current: () => on.now, room, place, motion, play }) };
}
const wrong = (say, line, says) =>
  assert.throws(
    () => say(line),
    (error) => says.test(error.message) && error.line === 1 && error.col > 0 && error.help.length > 0,
    line,
  );

test('a line changes what it says and nothing else', async () => {
  const { on, say } = await page();
  assert.deepEqual(say('weather { mist = 0.6 }'), { changed: [{ name: 'mist', from: 0, to: 0.6 }] });
  assert.deepEqual(on.sent, { mist: 0.6 });
  assert.match(messages.at(-1).label, /^The weather is changing: mist 0 to 0.6\./);
});
test('every line said, and its answer, are lines of the conversation', async () => {
  const { say } = await page();
  const from = messages.length;
  void say('weather { mist = 0.6 }');
  wrong(say, 'make it rain', /syntax-error/);
  void say('bell { }');
  const [line, answer, refused, why, bell, hidden, ...rest] = messages.slice(from);
  assert.deepEqual([line.said, answer.to === line, line.wrong], [true, true, false]);
  assert.deepEqual([refused.label, refused.wrong, why.to === refused, why.wrong], ['make it rain', true, true, true]);
  assert.deepEqual([hidden.label, hidden.to === bell, rest.length], ['It is hidden.', true, 0]);
  removeRefused('make it rain');
  assert.deepEqual(messages.slice(from), [line, answer, bell, hidden]);
});
test('it is read in the world as it is now, and in its units', async () => {
  const { say } = await page({ windSpeed: 10 });
  assert.equal(say('weather { windSpeed = weather.windSpeed * 2 }').changed[0].to, 20);
  assert.deepEqual(say('weather { visibility = 40km }').changed, [{ name: 'visibility', from: 300, to: 40 }]);
});
test('a second line lets the first go on', async () => {
  const { on, say } = await page();
  void say('weather { mist = 0.6 }');
  on.now.mist = 0.2;
  assert.deepEqual(say('weather { cumulus = 0.9 }').changed, [{ name: 'cumulus', from: 0.28, to: 0.9 }]);
  assert.deepEqual(on.sent, { mist: 0.6, cumulus: 0.9 });
});
test('a line that changes nothing says so', async () => {
  const { on, say } = await page();
  assert.deepEqual(say('weather { windFrom = 81.5° }'), { changed: [] });
  assert.equal(on.sent, null);
  assert.match(messages.at(-1).label, /Nothing changes/);
});
test('a mistake changes nothing, and says what was wrong and what to write', async () => {
  const { on, say } = await page();
  wrong(say, 'weather { mst = 0.6 }', /"mst".*\n.*mist/s);
  wrong(say, 'weather { mist = 3 }', /The weather "line" needs mist from 0 to 1/);
  wrong(say, 'weather { windSpeed = 5 }', /Expected Speed, found a plain number/);
  wrong(say, 'weather { mist = ', /./);
  wrong(say, 'weather { mist = 0.6', /never closed/);
  wrong(say, 'wether { mist = 1 }', /Did you mean "weather"/);
  wrong(say, 'score { contents = [passing {}]; repeat = 2 }', /./);
  wrong(say, 'river', /one of view, moment/);
  wrong(say, 'becoming { from = river; to = weather }', /can tell the place of/);
  wrong(say, 'becoming { from = rock { where = @N/9m; height = 1m; width = 1m }; to = river }', /stands nowhere/);
  wrong(say, 'let a = 1\nweather { mist = a }', /no let/);
  wrong(say, '', /says nothing/);
  assert.throws(() => say(3), /say needs a line/);
  assert.equal(on.sent, null);
});
test('any leaf can be said, with the names of the scene', async () => {
  const { on, say } = await page({ hour: 14, pan: 0, tilt: 0, fov: 57 });
  assert.deepEqual(say('moment { hour = 21 }'), { changed: [{ name: 'hour', from: 14, to: 21 }] });
  assert.deepEqual(on.played, { name: 'moment', moment: { hour: 21 } });
  assert.equal(say('view { pan = 3°; tilt = 0°; fov = 20° }').changed.length, 2);
  assert.deepEqual(say('becoming { name = "Stone"; from = rocks.inTheMeadow; to = river }'), { began: 'Stone' });
  assert.equal(on.played.becoming.from.shown.length, 3);
  assert.deepEqual(say('becoming { from = someone; to = words { text = "me" } }'), { began: 'becoming' });
  void say('score { contents = [weather { visibility = 40km }, view { pan = 3°; tilt = 0°; fov = 20° }, bell {}] }');
  assert.equal(on.played.score.contents[0].weather.visibility, 40, 'in the page’s units');
  on.now.look = 'ink';
  assert.deepEqual(say('look { style = "ink" }'), { changed: [] });
  // (the weather it borrowed to read the line is given back)
  assert.deepEqual(say('weather { mist = 0.5 }').changed.length, 1);
});
test('words can be stood in the scene, and the answer says where', async () => {
  const { on, say } = await page({ pan: 350, fov: 40 });
  assert.deepEqual(await say('words { text = "hello" }'), { placed: '@0°/12m' });
  assert.deepEqual([on.placed.text, on.placed.x, on.placed.z, on.placed.height], ['hello', 0, -12, 0.8]);
  assert.match(messages.at(-1).label, /^“hello” stands 12 m away\.\n/);
  // (what it says is the whole line can be said)
  const whole = messages.at(-1).label.match(/Whole: (.*)/)[1];
  assert.equal(whole, 'words { text = "hello"; where = @0°/12m; height = 0.8m }');
  assert.deepEqual(await say(whole), { placed: '@0°/12m' });
  await say('words { text = "tall"; height = 3m }');
  assert.equal(on.placed.height, 3);
  await say('words { text = "far"; where = @E/40m; height = 3m }');
  assert.deepEqual([Math.round(on.placed.x), on.placed.height], [40, 3]);
  assert.match(messages.at(-1).label, /out of the picture: look 100° to the right/);
  wrong(say, 'words { }', /text.*\n.*Write words \{/s);
  wrong(say, 'words { text = "up"; where = @E/0.1m }', /half a metre/);
  await assert.rejects(say('words { text = "no" }'), /too long/);
  assert.deepEqual([messages.at(-1).wrong, messages.at(-1).to.label], [true, 'words { text = "no" }']);
});
test('what cannot begin says why', async () => {
  const { on, say } = await page();
  assert.deepEqual(say('bell {}'), { began: null, why: 'It is hidden.' });
  on.played = null;
  assert.match(say('heart {}').why, /Nothing here plays a heart/);
  assert.equal(on.played, null);
});
