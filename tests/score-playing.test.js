import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages } from '../src/arising/messages.js';
import { createOwners } from '../src/arising/owners.js';
import { createPassing } from '../src/arising/passing.js';
import { createProcesses } from '../src/arising/processes.js';
import { createScorePlayer } from '../src/arising/score-playing.js';
import { createSilence } from '../src/arising/silence.js';

/** A page whose kinds write down when, by the page's clock, each begins, is let go and is over. */
function page(others = {}) {
  let at = 0;
  const did = [];
  const set = [];
  const LONG = { breathing: 20, bell: 11, passing: Infinity, heart: Infinity };
  const plays = (name, needs, more = {}) => ({
    ...{ needs, uses: [], ...more },
    begin(of, view, _gaze, { time }) {
      if (of.hidden) return { hidden: of.hidden };
      did.push([at - time.now(), name, 'begins', at]);
      let ends = LONG[name];
      return {
        ...{ gaze: of.gaze, moving: () => time.now() < ends, view },
        stop() {
          did.push([at, name, 'is let go']);
          ends = time.now() + (name === 'breathing' ? 1 : 0);
        },
        end: () => did.push([at, name, 'is ended']),
        pause: () => did.push([at, name, 'pauses']),
        resume: () => did.push([at, name, 'goes on']),
        progress: () => `${time.now()} s in`,
      };
    },
  });
  const kinds = {
    breathing: plays('breathing', ['breath']),
    bell: plays('bell', [], { uses: ['light'], ahead: true }),
    passing: plays('passing', ['hour']),
    heart: plays('heart', ['heart']),
    silence: createSilence(),
    ...others,
  };
  const owners = createOwners();
  const told = [];
  const led = [];
  const processes = createProcesses({
    ...{ owners, kinds, clock: () => at, current: () => ({ yaw: 1, pitch: 2, fov: 40 }) },
    turn() {},
    lead: (gaze, first) => led.push([at, gaze.yaw, first]),
    unpin() {},
    say: (text) => told.push(text),
    speak() {},
    fail(error) {
      throw error;
    },
  });
  const states = ['view', 'moment', 'weather'];
  kinds.score = createScorePlayer({
    ...{ kinds, clock: () => at, current: () => ({ yaw: 1, pitch: 2, fov: 40 }), aim: () => ({}) },
    sets: (leaf) => states.some((one) => leaf[one]),
    set: (leaf, another) => set.push([at, Object.keys(leaf)[0], another('hour')]),
  });
  return {
    ...{ processes, owners, did, set, told, led },
    begin: (contents, repeat = 1, name = 'A score') =>
      processes.begin({ name, score: { contents, repeat } }, { yaw: 1, pitch: 2, fov: 40 }, () => [0, 0, 0]),
    pass(seconds, by = 0.5) {
      for (let t = 0; t < seconds; t += by) {
        at += by;
        processes.going();
      }
    },
    names: () => processes.going().map(({ name }) => name),
  };
}
const silence = (duration) => ({ silence: { duration } });
const breathing = { breathing: { count: 1, inhale: 4, exhale: 6 } }; // (31.6 s: lengths.js)
const [bell, passing, heart] = [{ bell: {} }, { passing: {} }, { heart: {} }];

test('parts begin when they are due, and a bell is told ahead', () => {
  const one = page();
  one.begin([bell, silence(30), breathing, bell]);
  one.pass(200);
  assert.deepEqual(
    one.did.filter(([, , what]) => what === 'begins').map(([due, name, , at]) => [Math.round(due * 10) / 10, name, at]),
    [
      [0, 'bell', 0],
      [61.6, 'bell', 0],
      [30, 'breathing', 30],
    ],
  );
  assert.deepEqual(one.names(), []);
  assert.match(messages.at(-1).label, /A score ended/);
});
test('the last bell rings out, and a pause holds the rest', () => {
  const one = page();
  one.begin([silence(5), bell]);
  one.pass(4);
  one.processes.pause(one.processes.going()[0]);
  one.pass(60);
  one.processes.resume(one.processes.going()[0]);
  one.pass(11);
  assert.deepEqual(one.names(), ['A score']);
  one.pass(2);
  assert.deepEqual(one.names(), []);
});
test('a bell now and then goes on until it is stopped', () => {
  const one = page();
  one.begin([bell, silence(60)], 'forever');
  one.pass(600);
  assert.equal(one.did.filter(([due, , what]) => what === 'begins' && due <= 600).length, 11);
  one.processes.stopNewest();
  one.pass(1);
  assert.deepEqual(one.names(), []);
});
test('a passing after a silence goes on by itself, and ends beside what has a length', () => {
  const one = page();
  one.begin([silence(5), passing]);
  one.pass(100);
  assert.deepEqual(one.names(), ['A score']);
  one.owners.act('hour');
  one.pass(1);
  assert.deepEqual(one.names(), []);
  const two = page();
  two.begin([passing, heart, silence(5)]);
  two.pass(6);
  assert.deepEqual(two.names(), []);
  assert.deepEqual(
    two.did.filter(([, , what]) => what === 'is let go').map(([at, name]) => [at, name]),
    [
      [5, 'passing'],
      [5, 'heart'],
    ],
  );
});
test('what another takes passes as silence, and with nothing else left the score ends', () => {
  const one = page();
  one.begin([breathing, bell, breathing]);
  one.pass(5);
  one.processes.begin({ name: 'Another', breathing: {} }, {}, () => [0, 0, 0]);
  one.pass(1);
  assert.ok(one.names().includes('A score'));
  assert.match(messages.at(-1).label, /goes on without the breath: Another took it/);
  one.pass(80);
  assert.equal(one.did.filter(([, name, what]) => name === 'breathing' && what === 'begins').length, 2);
  const two = page();
  two.begin([breathing, silence(500), breathing], 'forever');
  two.pass(5);
  two.owners.act('breath');
  two.pass(2);
  assert.deepEqual(two.names(), []);
});
test('what only says how things are is so at its time, unless its hour is taken', () => {
  const one = page();
  const dawn = { moment: { hour: 6 } };
  one.begin([{ weather: {} }, dawn, silence(5), dawn, { view: { pan: 90, tilt: 0, fov: 50 } }, silence(9), bell]);
  one.pass(3);
  one.owners.act('hour');
  one.pass(10);
  assert.deepEqual(one.set, [
    [0, 'weather', false],
    [0, 'moment', false],
  ]);
  assert.deepEqual(one.led, [[5, 90, true]]);
});
test('a score of what is out of sight ends', () => {
  const one = page();
  one.begin([{ breathing: { ...breathing.breathing, hidden: 'The sun is down.' } }], 'forever');
  one.pass(1);
  assert.deepEqual([one.told, one.names()], [['The sun is down.'], []]);
});
test('what was out of sight once is played when it comes round again', () => {
  const one = page();
  const seen = { ...breathing.breathing, hidden: 'The sun is down.' };
  one.begin([bell, silence(30), { breathing: seen }], 'forever');
  one.pass(35);
  assert.deepEqual(one.told, ['The sun is down.']);
  seen.hidden = undefined;
  one.pass(70);
  assert.ok(one.did.some(([, name]) => name === 'breathing'));
});
/** a page's select, as far as the rate's control needs it */
globalThis.document ??= { createElement: () => ({ add() {}, append() {} }) };
globalThis.Option ??= class {};
test('a passing that ended while the page slept has still moved the hour', () => {
  const left = [];
  const passes = createPassing(
    () => true,
    (at) => left.push(at),
  );
  const one = page({ passing: { ...passes, begin: (of, _view, ...rest) => passes.begin(of, DAWN, ...rest) } });
  const DAWN = { date: '2026-06-21', hour: 6 };
  one.begin([{ passing: { rate: 3600 } }, silence(5), bell]);
  one.pass(1);
  one.pass(300, 300);
  assert.deepEqual(left, [{ date: '2026-06-21', hour: 11 }]);
});
test('one let go while its score is paused still goes', () => {
  const one = page();
  one.begin([breathing, bell]);
  one.pass(3);
  one.processes.pause(one.processes.going()[0]);
  one.owners.act('breath');
  one.pass(5);
  one.processes.resume(one.processes.going()[0]);
  assert.ok(!one.did.some(([, name, what]) => name === 'breathing' && what === 'goes on'));
  assert.ok(one.did.some(([, name, what]) => name === 'bell' && what === 'goes on'));
});
test('a written view is not turned from by what begins with it, and a later bell is looked at when it rings', () => {
  const ring = { bell: { gaze: { yaw: 33, pitch: 0, fov: 50 } } };
  const one = page();
  one.begin([{ view: { pan: 90, tilt: 0, fov: 50 } }, ring, silence(10), ring]);
  one.pass(12);
  assert.deepEqual(one.led, [
    [0, 90, true],
    [10, 33, false],
  ]);
});
test('a part nothing plays is refused as the score begins', () => {
  assert.throws(() => page().begin([bell, { name: 'Odd', dance: {} }]), /plays "Odd"/);
});
