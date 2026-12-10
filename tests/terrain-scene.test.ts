// A preset is a partial config: picking it sets the parts it holds and leaves the rest.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scenePatch } from '../src/phylomorph/terrain/config.ts';
import { LANDS, presetOf } from '../src/phylomorph/terrain/lands.ts';

const named = (n: string) => {
  const p = LANDS.find((x) => x.name === n);
  assert.ok(p, n);
  return p;
};
/** the page's setScene: the patch over the config, the view over the view */
const pick = (state: Record<string, unknown>, raw: Record<string, unknown>) => {
  const { patch, view, notes } = scenePatch(raw);
  assert.deepEqual(notes, []);
  return { ...state, ...patch, ...(view ? { view } : {}) };
};

test('the meadow sets sky, when and view; a land-only preset after it keeps them', () => {
  const start = {
    land: [],
    sea: 0,
    sky: undefined,
    time: 17.5,
    date: '2026-01-01',
    lat: 45,
    view: { yaw: 3, pitch: 0 },
  };
  const meadow = pick(start, named('Meadow below the peaks').config);
  assert.equal(meadow.time, 11.44);
  assert.equal(meadow.date, '2026-06-21');
  assert.equal(meadow.lat, -30);
  assert.deepEqual(meadow.view, { yaw: 0, pitch: 12 });
  assert.equal((meadow.sky as { weather: { visibility: number } }).weather.visibility, 300);
  const plain = pick(meadow, named('Hill in the middle of a plain').config);
  assert.equal(plain.time, 11.44);
  assert.equal(plain.date, '2026-06-21');
  assert.deepEqual(plain.view, { yaw: 0, pitch: 12 });
  assert.deepEqual(plain.sky, meadow.sky);
  assert.notDeepEqual(plain.land, meadow.land);
});

test('the current preset is found by land and sea only', () => {
  const m = named('Meadow below the peaks');
  const { patch } = scenePatch(m.config);
  assert.equal(presetOf(patch.land, patch.sea as number)?.name, m.name);
  assert.equal(presetOf(patch.land, 5), undefined);
});
