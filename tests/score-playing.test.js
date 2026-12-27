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
  const LONG = { becoming: 20, bell: 11, passing: Infinity, heart: Infinity };
  const plays = (name, needs, more = {}) => ({
    ...{ needs, uses: [], ...more },
    begin(of, _state, _view, { time }) {
      if (of.hidden) return { hidden: of.hidden };
      did.push([at - time.now(), name, 'begins', at]);
      let ends = LONG[name];
      return {
        ...{ view: of.view, moving: () => time.now() < ends },
        stop() {
          did.push([at, name, 'is let go']);
          ends = time.now() + (name === 'becoming' ? 1 : 0);
        },
        end: () => did.push([at, name, 'is ended']),
        pause: () => did.push([at, name, 'pauses']),
        resume: () => did.push([at, name, 'goes on']),
        progress: () => `${time.now()} s in`,
      };
    },
  });
  const kinds = {
    becoming: plays('becoming', ['breath']),
    bell: plays('bell', [], { uses: ['light', 'view'], ahead: true }),
    passing: plays('passing', ['hour']),
    heart: plays('heart', ['heart']),
    silence: createSilence(),
    ...others,
  };
  const owners = createOwners();
  const told = [];
  const led = [];
  const processes = createProcesses({
    ...{ owners, kinds, clock: () => at, current: () => ({ pan: 1, tilt: 2, fov: 40 }) },
    turn: (view) => led.push([at, view.pan]),
    unpin() {},
    say: (text) => told.push(text),
    speak() {},
    fail(error) {
      throw error;
    },
  });
  kinds.score = createScorePlayer({
    ...{ kinds, clock: () => at, current: () => ({ pan: 1, tilt: 2, fov: 40 }), aim: () => ({}) },
    set: (values, another) => set.push([at, Object.keys(values)[0], another('hour')]),
  });
  return {
    ...{ processes, owners, did, set, told, led },
    begin: (contents, repeat = 1, name = 'A score') =>
      processes.begin({ name, score: { contents, repeat } }, { pan: 1, tilt: 2, fov: 40 }, () => [0, 0, 0]),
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
const becoming = { becoming: { duration: 31.6 } }; // (as long as that: lengths.js)
const [bell, passing, heart] = [{ bell: {} }, { passing: {} }, { heart: {} }];

test('parts begin when they are due, and a bell is told ahead', () => {
  const one = page();
  one.begin([bell, silence(30), becoming, bell]);
  one.pass(200);
  assert.deepEqual(
    one.did.filter(([, , what]) => what === 'begins').map(([due, name, , at]) => [Math.round(due * 10) / 10, name, at]),
    [
      [0, 'bell', 0],
      [61.6, 'bell', 0],
      [30, 'becoming', 30],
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
  one.begin([bell, silence(60)], 'fill');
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
  one.begin([becoming, bell, becoming]);
  one.pass(5);
  one.processes.begin({ name: 'Another', becoming: {} }, {}, () => [0, 0, 0]);
  one.pass(1);
  assert.ok(one.names().includes('A score'));
  assert.match(messages.at(-1).label, /goes on without the breath: Another took it/);
  one.pass(80);
  assert.equal(one.did.filter(([, name, what]) => name === 'becoming' && what === 'begins').length, 2);
  const two = page();
  two.begin([becoming, silence(500), becoming], 'fill');
  two.pass(5);
  two.owners.act('breath');
  two.pass(2);
  assert.deepEqual(two.names(), []);
});
test('what only says how things are is so at its time, unless its hour is taken', () => {
  const one = page();
  const dawn = { change: { hour: 6 } };
  one.begin([
    { change: { mist: 1 } },
    dawn,
    silence(5),
    dawn,
    { change: { pan: 90, tilt: 0, fov: 50 } },
    silence(9),
    bell,
  ]);
  one.pass(3);
  one.owners.act('hour');
  one.pass(10);
  assert.deepEqual(one.set, [
    [0, 'mist', false],
    [0, 'hour', false],
  ]);
  assert.deepEqual(one.led, [[5, 90]]);
});
test('a score of what is out of sight ends', () => {
  const one = page();
  one.begin([{ becoming: { ...becoming.becoming, hidden: 'The sun is down.' } }], 'fill');
  one.pass(1);
  assert.deepEqual([one.told, one.names()], [['The sun is down.'], []]);
});
test('what was out of sight once is played when it comes round again', () => {
  const one = page();
  const seen = { ...becoming.becoming, hidden: 'The sun is down.' };
  one.begin([bell, silence(30), { becoming: seen }], 'fill');
  one.pass(35);
  assert.deepEqual(one.told, ['The sun is down.']);
  seen.hidden = undefined;
  one.pass(70);
  assert.ok(one.did.some(([, name]) => name === 'becoming'));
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
  const one = page({ passing: { ...passes, begin: (of, _state, ...rest) => passes.begin(of, DAWN, ...rest) } });
  const DAWN = { date: '2026-06-21', hour: 6 };
  one.begin([{ passing: { rate: 3600 } }, silence(5), bell]);
  one.pass(1);
  one.pass(300, 300);
  assert.deepEqual(left, [{ date: '2026-06-21', hour: 11 }]);
});
test('one let go while its score is paused still goes', () => {
  const one = page();
  one.begin([becoming, bell]);
  one.pass(3);
  one.processes.pause(one.processes.going()[0]);
  one.owners.act('breath');
  one.pass(5);
  one.processes.resume(one.processes.going()[0]);
  assert.ok(!one.did.some(([, name, what]) => name === 'becoming' && what === 'goes on'));
  assert.ok(one.did.some(([, name, what]) => name === 'bell' && what === 'goes on'));
});
test('a written view is not turned from by what begins with it, and a later bell is looked at when it rings', () => {
  const ring = { bell: { view: { pan: 33, tilt: 0, fov: 50 } } };
  const one = page();
  one.begin([{ change: { pan: 90, tilt: 0, fov: 50 } }, ring, silence(10), ring]);
  one.pass(12);
  assert.deepEqual(one.led, [
    [0, 90],
    [10, 33],
  ]);
});
test('a part nothing plays is refused as the score begins', () => {
  assert.throws(() => page().begin([bell, { name: 'Odd', dance: {} }]), /plays "Odd"/);
});

test('while attention rests, a bell neither lights nor turns the view, and each is told when it ends and what is next', () => {
  const told = [];
  const kind = (needs, uses, view) => ({
    ...{ needs, uses },
    begin(of, _state, _view, { time, lit, until, next }) {
      told.push({ of: of.on ?? 'bell', until, next: next?.attention?.on });
      let on = true;
      const stop = () => {
        on = false;
      };
      return {
        ...{ view, moving: () => on && time.now() < (of.on ? 15 : 4), stop, end: stop },
        step: () => told.push([of.on ?? 'bell', lit()]),
      };
    },
  });
  const one = page({
    attention: kind(['light'], ['view'], { pan: 7, tilt: 0, fov: 40 }),
    bell: kind([], ['light', 'view'], { pan: 33, tilt: 0, fov: 40 }),
  });
  const rest = (on) => ({ attention: { on } });
  one.begin([rest('river'), silence(3), bell, silence(5), rest('oak'), silence(6)]);
  one.pass(30);
  assert.deepEqual(
    told.filter((it) => it.of && it.of !== 'bell'),
    [
      { of: 'river', until: 8, next: 'oak' },
      { of: 'oak', until: 6, next: undefined },
    ],
  );
  const lights = told.filter(Array.isArray).filter(([of]) => of === 'bell');
  assert.ok(lights.length > 0 && lights.every(([, lit]) => !lit));
  assert.deepEqual(
    one.led.map(([, pan]) => pan),
    [7, 7],
  );
});
