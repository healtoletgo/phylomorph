import assert from 'node:assert/strict';
import { test } from 'node:test';
import { messages } from '../src/arising/messages.js';
import { createOwners } from '../src/arising/owners.js';
import { createProcesses } from '../src/arising/processes.js';

/** Everything a page gives the processes, in the plainest form: each kind goes on for 100 s, or 1 s more once let go. */
function page() {
  const told = [];
  const turned = [];
  const steps = [];
  let at = 0;
  const TAKES = {
    ...{ breathing: ['breath'], attending: ['light', 'breath'], walking: ['steps'], becoming: ['drops'], bell: [] },
  };
  const kind = {
    begin(of, _state, _view, { time, alone, lit, lead }) {
      if (of.hidden) return { hidden: of.hidden };
      const began = time.now();
      let ends = 100;
      let dropped = false;
      steps.push(() =>
        alone(() => {
          if (of.breaks && !dropped) throw new Error('it broke');
        }),
      );
      return {
        ...{ view: of.view, lead, lit, moving: () => !dropped && time.now() - began < ends },
        stop: () => {
          ends = time.now() - began + 1;
        },
        end: () => {
          dropped = true;
          if (of.breaks === 'twice') throw new Error('and again');
        },
      };
    },
  };
  const owners = createOwners();
  const processes = createProcesses({
    ...{ owners, clock: () => at, current: () => ({}), turn: (to) => turned.push(to) },
    kinds: Object.fromEntries(
      Object.entries(TAKES).map(([name, needs]) => [
        name,
        { ...kind, needs, uses: name === 'bell' ? ['light', 'view'] : ['view'] },
      ]),
    ),
    unpin: () => told.push('unpin'),
    say: (text) => told.push(text),
    speak() {},
    fail: (error, action) => told.push(`${action}: ${error.message}`),
  });
  return {
    ...{ processes, owners, told, turned },
    begin: (name, of = {}) => processes.begin({ name, [name]: of }, {}, () => [0, 0, 0]),
    pass(seconds) {
      at += seconds;
      for (const step of steps) step();
    },
    names: () => processes.going().map(({ name, stopped }) => (stopped ? `${name}, stopped` : name)),
  };
}

test('several go on at once, and one that needs what another needs ends it', () => {
  const { begin, names, pass } = page();
  for (const name of ['walking', 'becoming', 'breathing', 'bell', 'bell']) begin(name);
  assert.deepEqual(names(), ['walking', 'becoming', 'breathing', 'bell', 'bell']);
  begin('attending');
  assert.deepEqual(names(), ['walking', 'becoming', 'breathing, stopped', 'bell', 'bell', 'attending']);
  pass(1.1);
  assert.deepEqual(names(), ['walking', 'becoming', 'bell', 'bell', 'attending']);
});
test('a bell never puts out the light of an attending, and goes on without its own', () => {
  const { processes, begin, told, names, owners, pass } = page();
  const lit = () => processes.going().map(({ playing }) => playing.lit());
  begin('bell');
  assert.deepEqual([lit(), told.length], [[true], 1]);
  begin('attending');
  assert.deepEqual([lit(), told.length], [[false, true], 2]);
  begin('bell');
  assert.deepEqual([lit(), told.length], [[false, true, false], 2]);
  owners.act('light');
  assert.deepEqual(names(), ['bell', 'attending, stopped', 'bell']);
  assert.equal(messages.at(-1).label, 'attending ended: you took the light.');
  pass(2);
  // what is lost does not come back, and what no one has is there for the next
  assert.deepEqual(lit(), [false, false]);
  begin('bell');
  assert.deepEqual(lit(), [false, false, true]);
  // one that is stopped needs it no more
  begin('attending');
  processes.stopNewest();
  begin('bell');
  assert.equal(lit().at(-1), true);
});
test('one is paused, resumed and stopped by itself, and a paused one can be stopped', () => {
  const { processes, begin, names, pass } = page();
  begin('walking');
  begin('breathing');
  const [walk] = processes.going();
  pass(60);
  processes.pause(walk);
  pass(60);
  assert.deepEqual(names(), ['walking']);
  processes.resume(walk);
  pass(39);
  assert.deepEqual(names(), ['walking']);
  processes.pause(walk);
  assert.equal(processes.stopNewest(), true);
  assert.equal(processes.stopNewest(), false);
  processes.pause(walk);
  pass(1.1);
  assert.deepEqual(names(), []);
});
test('an error in one ends it and no other, and is told with its name', () => {
  const { begin, names, told, pass } = page();
  begin('breathing');
  begin('walking', { breaks: true });
  pass(1);
  assert.deepEqual(names(), ['breathing']);
  assert.deepEqual(told, ['Playing "walking": it broke']);
  begin('walking', { breaks: 'twice' });
  pass(1);
  assert.deepEqual(told.slice(1), ['Playing "walking": it broke', 'Playing "walking": and again']);
  begin('walking');
  assert.deepEqual(names(), ['breathing', 'walking']);
});
test('what cannot be seen does not begin, and takes nothing', () => {
  const { begin, names, told } = page();
  begin('attending');
  assert.equal(begin('attending', { hidden: 'The sun is under the horizon.' }), 'The sun is under the horizon.');
  assert.deepEqual(names(), ['attending']);
  assert.equal(told.at(-1), 'The sun is under the horizon.');
});

test('a practice leads the view until a person or a newer one takes it, and goes on without it', () => {
  const { processes, begin, names, owners, turned } = page();
  const lead = (k, to) => processes.going()[k].playing.lead(to);
  begin('attending', { view: 'the oak' });
  lead(0, 'the hill');
  assert.deepEqual(turned, ['the oak', 'the hill']);
  begin('bell', { view: 'the stone' });
  lead(0, 'the sky');
  assert.deepEqual(turned, ['the oak', 'the hill', 'the stone']);
  owners.act('view');
  lead(0, 'the sky');
  lead(1, 'the sky');
  assert.equal(turned.length, 3);
  assert.deepEqual(names(), ['attending', 'bell']);
});
