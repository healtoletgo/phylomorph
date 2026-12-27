import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockOf } from '../src/arising/score.js';

const silence = (duration) => ({ silence: { duration } });
const bell = { bell: {} };
const passing = (rate) => ({ passing: { rate } });
const score = (contents, repeat) => ({ score: { contents, ...(repeat && { repeat }) } });
const heart = { heart: {} };
const lengthOf = (leaf) =>
  leaf.passing || leaf.heart || leaf.breath ? 'beside' : (leaf.silence?.duration ?? leaf.breathing?.lasts ?? 0);
const clock = (leaf) => clockOf(leaf, lengthOf);
const kind = ({ leaf }) => Object.keys(leaf)[0];
const begins = (of, from, to) => [...clock(of).between(from, to)].map((part) => [part.began, kind(part)]);
const on = (of, time) =>
  clock(of)
    .at(time)
    .map((part) => part.leaf);

const breathing = { breathing: { lasts: 60 } };
const settling = score([{ view: {} }, bell, silence(30), breathing, bell]);

test('parts follow one another, and what has no length holds nothing up', () => {
  assert.equal(clock(settling).length, 90);
  assert.deepEqual(begins(settling, 0, 1000), [
    [0, 'view'],
    [0, 'bell'],
    [0, 'silence'],
    [30, 'breathing'],
    [90, 'bell'],
  ]);
  assert.deepEqual(on(settling, 29.9), [settling.score.contents[2]]);
  assert.deepEqual(on(settling, 30), [breathing]);
  assert.deepEqual(on(settling, 90), []);
});
test('a leaf by itself is a score of one part', () => {
  assert.equal(clock(breathing).length, 60);
  assert.deepEqual(on(breathing, 10), [breathing]);
  assert.equal(clock(bell).length, 0);
  assert.deepEqual(begins(bell, 0, 1), [[0, 'bell']]);
});
test('a score that goes on forever begins its parts again and again', () => {
  const now = score([bell, silence(600)], 'fill');
  assert.equal(clock(now).length, Infinity);
  assert.deepEqual(begins(now, 6e6, 6e6 + 600), [
    [6e6, 'bell'],
    [6e6, 'silence'],
  ]);
  assert.deepEqual(on(now, 1e9 + 1), [now.score.contents[1]]);
  assert.deepEqual(on(score([silence(5), now]), 700), [now.score.contents[1]]);
});
test('each beginning is told once, however the time is cut', () => {
  const inner = score([silence(0.1), bell], 3);
  const all = score([passing(60), inner, silence(0.7), bell], 40);
  const whole = begins(all, 0, 100);
  assert.equal(whole.length, 40 * (1 + 6 + 2));
  for (const step of [0.016, 0.1, 0.33, 1, 7]) {
    const cut = [];
    for (let k = 0; k * step < 100; k++) cut.push(...begins(all, k * step, (k + 1) * step));
    assert.deepEqual(cut, whole, `cut every ${step} s`);
  }
});
test('a passing goes on beside the parts after it, until another or the end of its score', () => {
  const [slow, fast] = [passing(1), passing(1000)];
  const two = score([slow, silence(10), fast, silence(10)]);
  assert.deepEqual(on(two, 5), [two.score.contents[1], slow]);
  assert.deepEqual(on(two, 15), [two.score.contents[3], fast]);
  assert.deepEqual(on(two, 20), []);
  // it ends with the score it is in, and the one it took the hour from does not come back
  const within = score([slow, silence(10), score([fast, silence(10)]), silence(10)]);
  assert.deepEqual(on(within, 15).at(-1), fast);
  assert.deepEqual(on(within, 25), [within.score.contents[3]]);
  // the run before's goes on until this run's begins
  const round = score([silence(10), fast, silence(10)], 2);
  assert.deepEqual(on(round, 5), [round.score.contents[0]]);
  assert.deepEqual(on(round, 25), [round.score.contents[0], fast]);
});
test('a passing in a score with no length goes on until it is stopped', () => {
  assert.equal(clock(passing(60)).length, 0);
  assert.deepEqual(on(score([passing(60)]), 1e6), [passing(60)]);
  assert.deepEqual(on(score([score([passing(60)]), silence(5)]), 4), [silence(5), passing(60)]);
  assert.deepEqual(on(score([score([passing(60)]), silence(5)]), 5), []);
});
test('a passing with nothing of any length after it goes on until it is stopped', () => {
  const [slow, last] = [passing(1), passing(60)];
  const waits = score([slow, silence(5), last]);
  assert.equal(clock(waits).length, 5);
  assert.deepEqual(on(waits, 4), [waits.score.contents[1], slow]);
  assert.deepEqual(on(waits, 1e6), [last]);
  assert.deepEqual(on(score([passing(1), breathing]), 60), []);
  // into the next round, and beside what comes after its score
  const rounds = score([silence(5), last], 2);
  assert.deepEqual(on(rounds, 3), [rounds.score.contents[0]]);
  assert.deepEqual(on(rounds, 7), [rounds.score.contents[0], last]);
  assert.deepEqual(on(rounds, 1e6), [last]);
  const followed = score([score([silence(5), last]), silence(5)]);
  assert.deepEqual(on(followed, 7), [followed.score.contents[1], last]);
  assert.deepEqual(on(followed, 10), []);
});
test('what could never be played is refused, by name', () => {
  assert.throws(() => clock(score([])), /no contents/);
  assert.throws(() => clock({ name: 'Quick', ...score([silence(0.01)], 'fill') }), /"Quick" repeats without end/);
  for (const repeat of [-1, 1.5, Number.NaN, '3'])
    assert.throws(() => clock({ score: { contents: [silence(1)], repeat } }), /whole number/);
  assert.throws(() => clock(score([bell, silence(Number.NaN)])), /part 2 is NaN seconds/);
});
test('a time a part began or ends at is that time when it is asked about', () => {
  assert.deepEqual(on(silence(4.1), 4.1), []);
  assert.deepEqual(begins(score([silence(2.007), bell]), 2.007, 3), [[2.007, 'bell']]);
});
test('a time that is no time is refused, never a hang or nothing', () => {
  const twice = clock(score([silence(1)], 2));
  for (const time of [Number.NaN, Infinity, undefined]) {
    assert.throws(() => twice.at(time), /the time "at"/);
    assert.throws(() => twice.between(time, 9), /the time "from"/);
  }
  assert.throws(() => twice.between(0, Number.NaN), /the time "to"/);
  assert.throws(() => twice.between(5, 1), /must come before/);
  assert.equal([...twice.between(0, Infinity)].length, 2);
});
test('what is no leaf, or no length, is refused by its place', () => {
  assert.throws(() => clock(score([bell, null])), /part 2 is null/);
  assert.throws(() => clock(score([{ name: 'More', plant: {} }])), /"More" is a plant that opens/);
  for (const length of ['5', 1e-7, -1])
    assert.throws(() => clock(score([silence(length)])), /part 1 is .* seconds long/);
});
test('a heart goes on beside a passing, each until another of its own kind', () => {
  const fast = passing(1000);
  const both = score([heart, passing(1), silence(10), fast, silence(10)]);
  assert.deepEqual(on(both, 5), [both.score.contents[2], heart, passing(1)]);
  assert.deepEqual(on(both, 15), [both.score.contents[4], heart, fast]);
  assert.deepEqual(on(both, 20), []);
});
test('what may still begin', () => {
  const left = (of, time) =>
    clock(of)
      .left(time)
      .map((leaf) => Object.keys(leaf)[0]);
  assert.deepEqual(left(settling, 0), ['view', 'bell', 'silence', 'breathing']);
  assert.deepEqual(left(settling, 30.1), ['bell']);
  assert.deepEqual(left(settling, 91), []);
  const forever = score([breathing, score([bell, silence(5)], 'fill')]);
  assert.deepEqual(left(forever, 1e6), ['bell', 'silence']);
  const twice = score([bell, silence(5)], 2);
  assert.deepEqual(left(twice, 3), ['bell', 'silence']);
  assert.deepEqual(left(twice, 8), []);
});

// (as Bell & Silence lays them out: ~/projects/bellandsilence/src/score/time.ts)
const given = (duration, contents, repeat) => ({ score: { contents, duration, ...(repeat && { repeat }) } });
const rings = (of) => begins(of, 0, 1e5).flatMap(([at, what]) => (what === 'bell' ? [at] : []));
const fill = silence('fill');

const notes = (of) => clock(of).notes.join(' ');

test('a silence that fills takes the time that is left, and what closes ends at the end', () => {
  assert.deepEqual(rings(given(600, [bell, fill, bell])), [0, 600]);
  assert.deepEqual(rings(given(600, [bell, fill, bell, fill, bell])), [0, 300, 600]);
  assert.deepEqual(on(given(60, [{ breath: {} }, fill]), 60), []);
  // with no time given, it has no end
  assert.equal(clock(fill).length, Infinity);
  assert.match(notes(score([bell, fill, bell])), /Part 3 never comes/);
});
test('a score repeats as many times as fit, and the rest comes before what closes', () => {
  const each = (repeat) => score([silence(240), bell], repeat);
  assert.deepEqual(rings(given(1000, [each('fill'), bell])), [240, 480, 720, 960, 1000]);
  assert.deepEqual(rings(given(1000, [each('fill'), fill, bell])), [240, 480, 720, 960, 1000]);
  assert.deepEqual(on(given(1000, [each('fill'), bell]), 980), []);
  // a number is up to that many, and what does not fit is told
  assert.deepEqual(rings(given(1000, [each(2), fill, bell])), [240, 480, 1000]);
  assert.deepEqual(rings(given(1000, [each(9), fill, bell])), [240, 480, 720, 960, 1000]);
  assert.match(notes(given(1000, [each(9), fill, bell])), /Part 1 plays 4 of its 9 times: no more fit/);
  assert.deepEqual(rings(given(100, [each('fill'), fill, bell])), [100]);
  assert.match(notes(given(100, [each('fill'), fill, bell])), /Part 1 is left out/);
});
test('in a round of a repeat nothing is left to fill: a fill takes no time, a repeat plays once', () => {
  assert.deepEqual(rings(given(60, [score([bell, fill], 3), bell])), [0, 0, 0, 60]);
  assert.match(notes(given(60, [score([bell, fill], 3), bell])), /takes no time/);
  const inner = score([silence(5), bell], 'fill');
  assert.deepEqual(rings(given(60, [score([inner, silence(4)], 2), fill, bell])), [5, 14, 60]);
  assert.deepEqual(rings(given(60, [score([score([silence(5), bell], 3), silence(4)], 2), fill, bell])).length, 7);
});
test('a score inside another takes what its place gives it', () => {
  const sit = given(1800, [bell, fill, bell]);
  assert.deepEqual(rings(sit), [0, 1800]);
  assert.deepEqual(rings(given(60, [sit, silence(1), bell])), [0, 59, 60]);
  assert.match(notes(given(60, [sit, silence(1), bell])), /takes the time its place gives it, not 30 min of its own/);
});
test('a bell right after a bell waits a second, and those played together do not', () => {
  assert.deepEqual(rings(score([bell, bell, bell])), [0, 1, 2]);
  assert.deepEqual(rings(score([bell], 3)), [0, 1, 2]);
  assert.deepEqual(rings({ score: { contents: [bell, bell], together: true } }), [0, 0]);
});
test('a time that can not be kept is refused, or told when it only ends early', () => {
  assert.throws(() => clock(given(600, [silence(700), fill, bell])), /given 10 min, and needs at least 11 min 40 s/);
  assert.deepEqual(rings(given(60, [bell, silence(10), bell])), [0, 10]);
  assert.match(notes(given(60, [bell, silence(10), bell])), /takes 10 s, not the 60 s|takes 10 s, not the 1 min/);
});

test('a silence between two times is drawn anew each round, the same whenever it is asked about', () => {
  const sometime = score([silence([15, 45]), bell], 'fill');
  const one = clockOf(sometime, lengthOf, 7);
  const at = [...one.between(0, 3600)].flatMap((part) => (kind(part) === 'bell' ? [part.began] : []));
  const waits = at.map((when, i) => when - (at[i - 1] ?? 0));
  assert.ok(waits.every((wait) => wait >= 15 && wait <= 45) && new Set(waits).size > 0.9 * waits.length);
  // however it is cut, and begun again with the same seed; another playing is another
  const again = clockOf(sometime, lengthOf, 7);
  const cut = [];
  for (let k = 0; k < 360; k++) cut.push(...again.between(10 * k, 10 * (k + 1)));
  assert.deepEqual(cut, [...one.between(0, 3600)]);
  assert.notDeepEqual([...clockOf(sometime, lengthOf, 8).between(0, 3600)], cut);
  for (const part of cut.filter(({ ends }) => ends !== null))
    assert.deepEqual(one.at((part.began + part.ends) / 2), [part]);
});
test('chance never moves the end, nor makes what was said to fit not fit', () => {
  for (let seed = 0; seed < 50; seed++) {
    const whole = given(1000, [bell, score([silence([90, 200]), bell], 'fill'), silence([5, 50]), fill, bell]);
    const told = [...clockOf(whole, lengthOf, seed).between(0, 2000)];
    assert.equal(told.at(-1).began, 1000);
    assert.equal(kind(told.at(-1)), 'bell');
    for (const { leaf, began, ends } of told)
      if (leaf.silence) assert.ok(Math.abs(ends - began - leaf.silence.duration) < 1e-9);
  }
  assert.throws(() => clock(given(60, [silence([10, 90]), fill])), /needs at least 90 s/);
});
test('whether a score can be played never hangs on chance', () => {
  // (the breath comes last there only when one round fits)
  const inner = given([104, 451], [{ breath: {} }, silence([7, 9]), score([silence(25)], 2), bell], 'fill');
  for (let seed = 0; seed < 50; seed++) {
    clockOf(given(735, [silence(26), inner], 'fill'), lengthOf, seed);
    assert.throws(() => clockOf(given(60, [silence([1, 61]), fill]), lengthOf, seed), /needs at least 61 s|1 min 1 s/);
  }
});
