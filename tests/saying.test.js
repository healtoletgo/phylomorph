import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages, removeRefused } from '../src/arising/messages.js';
import { page, wrong } from './saying.js';

test('a line changes what it says and nothing else', async () => {
  const { on, say } = await page();
  assert.deepEqual(await say('weather { mist = 0.6 }'), { changed: [{ name: 'mist', from: 0, to: 0.6 }] });
  assert.equal(on.sent.mist, 0.6);
  assert.match(messages.at(-1).label, /^Changing: mist 0 to 0.6\./);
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
  assert.deepEqual([on.sent.mist, on.sent.cumulus, on.sent.windSpeed], [0.6, 0.9, 7]);
});
test('a line that changes nothing says so', async () => {
  const { say } = await page();
  assert.deepEqual(await say('weather { windFrom = 81.5° }'), { changed: [] });
  assert.match(messages.at(-1).label, /Nothing changes/);
});
test('a mistake changes nothing, and says what was wrong and what to write', async () => {
  const { on, say } = await page();
  await wrong(say, 'weather { mst = 0.6 }', /"mst".*\n.*mist/s);
  await wrong(say, 'weather { mist = 3 }', /The change "line" needs mist from 0 to 1/);
  await wrong(say, 'weather { windSpeed = 5 }', /Expected Speed, found a plain number/);
  await wrong(say, 'weather { mist = ', /./);
  await wrong(say, 'weather { mist = 0.6', /never closed/);
  await wrong(say, 'wether { mist = 1 }', /Did you mean "weather"/);
  await wrong(say, 'score { contents = [bell {}, silence { duration = 0.01s }]; repeat = fill }', /without end/);
  await wrong(say, 'river', /one of becoming, .*another value to one of pan/);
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
  assert.deepEqual(on.played, { name: 'moment', change: { hour: 21 } });
  assert.equal((await say('view { pan = 3°; tilt = 0°; fov = 20° }')).changed.length, 2);
  assert.deepEqual(await say('becoming { name = "Stone"; from = rocks.inTheMeadow; to = river }'), { began: 'Stone' });
  assert.equal(on.played.becoming.from.shown.length, 3);
  assert.deepEqual(await say('becoming { from = someone; to = words { text = "me" } }'), { began: 'becoming' });
  await say('score { contents = [weather { visibility = 40km }, view { pan = 3°; tilt = 0°; fov = 20° }, bell {}] }');
  assert.equal(on.played.score.contents[0].change.visibility, 40, 'in the page’s units');
  on.now.look = 'painted';
  assert.deepEqual(await say('look { style = "painted" }'), { changed: [] });
  // (the weather it borrowed to read the line is given back)
  assert.deepEqual((await say('weather { mist = 0.5 }')).changed.length, 1);
});
test('what cannot begin says why', async () => {
  const { on, say } = await page();
  assert.deepEqual(await say('bell {}'), { began: null, why: 'It is hidden.' });
  on.played = null;
  assert.match((await say('heart {}')).why, /Nothing here plays a heart/);
  assert.equal(on.played, null);
});
