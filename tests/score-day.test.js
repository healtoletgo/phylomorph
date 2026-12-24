// The hour a score comes to is what it says, however the picture gets there, and a long sleep never holds the page up. Played by
// the page's own play.js, its frames and its clock given by hand.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOwners } from '../src/arising/owners.js';
import { createPlay } from '../src/arising/play.js';
import { createScorePlayer } from '../src/arising/score-playing.js';
import { createSilence } from '../src/arising/silence.js';

/** Any element: what is asked of it is there, and does nothing. */
function element() {
  const own = {
    value: '',
    textContent: '',
    children: [],
    labels: [],
    style: {},
    dataset: {},
    classList: { toggle() {} },
  };
  return new Proxy(own, { get: (of, key) => of[key] ?? (() => element()) });
}

/** A page at an hour, its picture free to move or still. @param {boolean} still @param {number} hour */
function page(t, still, hour) {
  let [at, id] = [0, 0];
  const frames = new Map();
  t.mock.method(performance, 'now', () => at * 1000);
  const globals = {
    document: { createElement: element, getElementById: element, body: element() },
    window: { setInterval() {} },
    Option: element,
    requestAnimationFrame(step) {
      frames.set(++id, step);
      return id;
    },
    cancelAnimationFrame: (one) => frames.delete(one),
  };
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const name of Object.keys(globals)) delete globalThis[name];
  });
  let view = { pan: 0, tilt: 0, fov: 50, date: '2026-06-21', hour, sun: null };
  const move = (patch) => {
    view = { ...view, ...patch };
  };
  const given = [];
  const play = createPlay({
    ...{
      owners: createOwners(),
      clock: () => at,
      rows: element(),
      current: () => view,
      change: move,
      move,
      arrive: move,
    },
    ...{ still: () => still, busy: () => false, unpin() {}, told() {} },
    fail(error) {
      throw error;
    },
  });
  play.add({
    // (what attends to the stars asks what hour it is, and there are none by day)
    attending: {
      ...{ needs: ['breath'], uses: [] },
      begin(_of, state) {
        given.push(state.hour);
        return { moving: () => false, stop() {}, end() {} };
      },
    },
  });
  return {
    given,
    hour: () => view.hour,
    begin: (contents) => play.processes.begin({ name: 'A score', score: { contents } }, view, () => [0, 0, 0]),
    pass(seconds, by = 0.1) {
      for (const end = at + seconds; at < end - 1e-9; ) {
        at += by;
        const due = [...frames.values()];
        frames.clear();
        for (const step of due) step(at * 1000);
        play.processes.going();
        const day = play.passing.at();
        if (day) move(day);
      }
    },
  };
}
const midnight = { moment: { hour: 0 } };
const near = (is, hour) => Math.min(Math.abs(is - hour), 24 - Math.abs(is - hour)) < 0.01;

for (const still of [false, true]) {
  const how = still ? 'still' : 'in motion';
  test(`${how}: an hour written after a passing is the one it comes to`, (t) => {
    const one = page(t, still, 12);
    one.begin([{ passing: { rate: 3600 } }, { silence: { duration: 5 } }, midnight]);
    one.pass(30);
    assert.ok(near(one.hour(), 0), `it ended at ${one.hour()}`);
  });
  test(`${how}: what follows a written hour begins at that hour`, (t) => {
    const one = page(t, still, 12);
    one.begin([midnight, { attending: { on: ['stars'], breaths: 1, inhale: 4, exhale: 6 } }]);
    one.pass(10);
    assert.equal(one.given.length, 1);
    assert.ok(near(one.given[0], 0), `it was told ${one.given[0]}`);
    assert.ok(near(one.hour(), 0), `it ended at ${one.hour()}`);
  });
}

test('hours asleep are caught up in few parts a step', () => {
  for (const count of [1, 200]) {
    let [now, asked] = [0, 0];
    const kinds = { silence: createSilence() };
    const contents = Array.from({ length: count }, () => ({
      get silence() {
        asked++;
        return { duration: 0.1 / count };
      },
    }));
    const player = createScorePlayer({
      kinds,
      clock: () => now,
      current: () => ({}),
      sets: () => false,
      aim: () => ({}),
    });
    const time = { now: () => now, paused: () => false };
    const run = player.begin({ contents, repeat: 'forever' }, {}, {}, { time, say() {} });
    run.step();
    now = 4 * 3600;
    asked = 0;
    run.step();
    // (four hours of these are 144,000 rounds)
    assert.ok(asked < 20000, `${count} a round: its parts were read ${asked} times`);
    assert.ok(run.moving());
  }
});
