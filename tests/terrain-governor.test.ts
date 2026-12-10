// The governor's climbing rule, driven with frame intervals only (no GPU timer): a clean tier is probed upward, a probe that shows misses steps back and is not retried for a while,
// a held finger stops every move, and a saved tier is only a start.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const store = new Map<string, string>();
(globalThis as Record<string, unknown>)['localStorage'] = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
};
const { createGovernor, TIERS } = await import('../src/phylomorph/terrain/governor.ts');

const gl = { getExtension: () => null } as unknown as WebGL2RenderingContext;
/** frames at `dt` ms from `now` for `ms`, `slow(i)` says a frame is a miss (3 display frames); returns the end time */
const run = (
  g: ReturnType<typeof createGovernor>,
  from: number,
  ms: number,
  slow: (t: number) => boolean = () => false,
) => {
  let now = from;
  const end = from + ms;
  while (now < end) {
    now += slow(now) ? 50 / 1.5 : 1000 / 60;
    g.end(now);
  }
  return now;
};

test('a clean tier is probed upward, step by step, to the best', () => {
  store.clear();
  const g = createGovernor(gl, true, () => {});
  assert.equal(g.tier, 2);
  const t = run(g, 1000, 30000);
  assert.equal(g.tier, 0);
  assert.deepEqual(
    g.history.moves.map((m) => m.why),
    ['start', 'probe', 'probe'],
  );
  assert.equal(store.get('terrain.tiers'), '0');
  assert.ok(t > 0);
});

test('a probe that shows misses steps back and is not tried again soon', () => {
  store.clear();
  let tier = -1;
  const g = createGovernor(gl, true, () => {});
  let now = run(g, 1000, 6000); // climbs to 1
  assert.equal(g.tier, 1);
  tier = g.tier;
  // from here the better tier cannot be held: every 4th frame misses once the tier is below 1
  const slow = () => g.tier < tier;
  now = run(g, now, 6000, slow);
  assert.equal(g.tier, 1, 'stepped back');
  assert.equal(g.history.moves.at(-1)?.why, 'back');
  now = run(g, now, 20000);
  assert.equal(g.tier, 1, 'not probed again within the wait');
  now = run(g, now, 60000);
  assert.equal(g.tier, 0, 'probed again later');
});

test('no move while a finger is down', () => {
  store.clear();
  const g = createGovernor(gl, true, () => {});
  g.hold(true);
  run(g, 1000, 20000);
  assert.equal(g.tier, 2);
  g.hold(false);
  run(g, 30000, 8000);
  assert.ok(g.tier < 2);
});

test("a saved tier is a start, and the tiers go from the device's own dpr down", () => {
  store.clear();
  store.set('terrain.tiers', '4');
  const g = createGovernor(gl, true, () => {});
  assert.equal(g.tier, 4);
  run(g, 1000, 8000);
  assert.ok(g.tier < 4);
  assert.equal(TIERS[0]?.dpr, Infinity);
  assert.ok(TIERS.every((k, i) => i === 0 || k.dpr <= (TIERS[i - 1] as { dpr: number }).dpr));
});

test('on a 120 Hz display, a steady 60 fps is not a miss', () => {
  store.clear();
  const g = createGovernor(gl, true, () => {});
  const start = g.tier;
  // the display runs at 120 Hz: some frames come at its 8.3 ms, most at 60 fps
  let now = 1000;
  for (let i = 0; i < 3000; i++) {
    now += i % 4 === 0 ? 1000 / 120 : 1000 / 60;
    g.end(now);
  }
  assert.ok(g.tier <= start, `dropped to tier ${g.tier}: ${JSON.stringify(g.history.moves)}`);
  assert.ok(!g.history.moves.some((m) => m.why === 'slow'), 'no move for being slow');
});

test('a phone with an odd hiccup still climbs from a saved low tier', () => {
  store.clear();
  store.set('terrain.tiers', String(TIERS.length - 1));
  const g = createGovernor(gl, true, () => {});
  assert.equal(g.tier, TIERS.length - 1);
  // 60 fps, and one frame in 150 takes two display frames (a collection, a touch): about one every 2.5 s
  let now = 1000;
  for (let i = 0; i < 60 * 60; i++) {
    now += i % 150 === 75 ? 2000 / 60 : 1000 / 60;
    g.end(now);
  }
  assert.ok(g.tier <= 2, `stuck at tier ${g.tier}: ${JSON.stringify(g.history.moves)}`);
});
