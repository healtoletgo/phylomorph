import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airOf } from '../src/sound/breath.ts';
import { heartbeat } from '../src/sound/heart.ts';

const CALM = { interval: 1.07, variability: 0.06, coherence: 0.9 };
const BREATHS = { count: 10, inhale: 4, exhale: 6 };
const beats = (heart, until) =>
  heart
    .until(until)
    .filter(({ first }) => first)
    .map(({ t }) => t);
const gaps = (all) => all.slice(1).map((t, i) => t - all[i]);

test("it beats as Bell & Silence's own does, for the same breath and seed", () => {
  // (the first beats of that app's Body(1), told this heart and these breaths: src/physio/engine.ts at 2026-12-24)
  const theirs = [0.8883, 1.8663, 2.8075, 3.7519, 4.775, 5.9232, 7.1109, 8.2597, 9.3479, 10.4179, 11.4413, 12.3963];
  const ours = beats(heartbeat(CALM, airOf(BREATHS), BREATHS), 12.5);
  assert.equal(ours.length, theirs.length);
  for (const [i, t] of theirs.entries()) assert.ok(Math.abs(t - ours[i]) < 1e-4, `beat ${i}: ${ours[i]}, not ${t}`);
});
test('it quickens on the breath in, and steadies when no air moves', () => {
  const [follows, still] = [airOf(BREATHS), () => 0].map((air) => beats(heartbeat(CALM, air, BREATHS), 90));
  const at = (from, to) => {
    const some = follows.slice(1).flatMap((t, i) => (t % 10 >= from && t % 10 < to ? [t - follows[i]] : []));
    return some.reduce((sum, x) => sum + x, 0) / some.length;
  };
  assert.ok(at(2, 5) < at(6, 9) - 0.1);
  const spread = (all) => Math.max(...gaps(all).slice(20)) - Math.min(...gaps(all).slice(20));
  assert.ok(spread(still) < spread(follows) / 2);
});
test('with no variability every beat is alike', () => {
  const all = gaps(
    beats(
      heartbeat({ ...CALM, variability: 0 }, () => null, null),
      30,
    ),
  );
  for (const gap of all) assert.ok(Math.abs(gap - 1.07) < 0.002);
});
