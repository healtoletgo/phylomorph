// The visibility: kilometres above 0 or the word infinity; Koschmieder's extinction; rain and snow do not fog.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toConfig } from '../src/phylomorph/terrain/config.ts';
import { hazeCurve } from '../src/phylomorph/terrain/sky/weather.ts';
import { extinctionOf, skyStateOf } from '../src/phylomorph/terrain/skystate.ts';
import { airOf } from '../src/phylomorph/terrain/weather.ts';

test('extinction is 3.912 over the visibility; infinity takes nothing; the rest is a fault', () => {
  assert.equal(extinctionOf('infinity'), 0);
  assert.equal(extinctionOf(undefined), 0);
  assert.ok(Math.abs(extinctionOf(300) - 3.912 / 300000) < 1e-12);
  assert.ok(Math.abs(Math.exp(-extinctionOf(5) * 5000) - 0.02) < 1e-3);
  for (const bad of [0, -1, NaN, Infinity, 'far', null]) assert.throws(() => extinctionOf(bad), /not a number of km/);
  assert.equal(hazeCurve('infinity'), 0);
  assert.ok(hazeCurve(0.02) > 0.99 && hazeCurve(300) < 0.001);
});

test('a bad visibility in a config is noted and the weather sees forever', () => {
  const { config, notes } = toConfig({ version: 8, land: [], sky: { weather: { visibility: 'far' } } });
  assert.ok(notes.some((n) => n.includes('"far"') && n.includes('sees forever')));
  assert.equal((config.sky as { weather: Record<string, unknown> }).weather['visibility'], undefined);
});

test('rain and snow do not change the air', () => {
  const air = (w: Record<string, unknown>) => airOf(skyStateOf({ weather: w }, 13)).beta;
  assert.equal(air({ visibility: 20, precipitation: 0 }), air({ visibility: 20, precipitation: 40 }));
  assert.equal(air({ visibility: 20 }), air({ visibility: 20, precipitation: 20, precipitationType: 'snow' }));
  assert.equal(air({ visibility: 'infinity', precipitation: 40 }), 0);
});
