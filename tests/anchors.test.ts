import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { anchorsOf, drawnOf } from '../scripts/arising-anchors.ts';
import { anchored, chainsOf, FINE, limbsOf, SHIFTS } from '../src/arising/anchored.ts';
import { movesOf } from '../src/arising/moves.ts';
import { atAge, readBody } from '../src/phylomorph/body.ts';

// (the person of src/landfall/scenes/bellstone-estuary.form)
const POSES = 'lotus standing reach fold plank cobra dog fold reach standing tree warrior triangle'.split(' ');
/** metres each part's flesh gives under it, as the page flattens it: feet, hands, shins, seat, trunk */
const GIVES = [0, 0, 0.004, 0.004, 0.004, 0.004, 0.022, 0.012];

test('what bears a person is on the ground all through their moves, and does not slide', () => {
  const file = readFileSync('scripts/phylomorph-body/body.bin');
  const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
  const body = atAge(readBody(buffer), 45);
  const moves = movesOf(body, POSES, 5);
  const { count, shifts } = anchorsOf(body, moves, POSES);
  const chains = chainsOf(limbsOf(body.h.bones), body.h.parents);
  const drawn = drawnOf(body, POSES);
  const step = moves.long / count;
  const places = (i: number) => {
    const now = moves.at(i * step);
    const by = Array.from(shifts.subarray(SHIFTS * i, SHIFTS * (i + 1)), (x) => x * FINE);
    return drawn.at(anchored(body, chains, now.bones, by), now);
  };
  const faults: string[] = [];
  let before = places(0);
  for (let i = 1; i < count; i++) {
    const here = places(i);
    const low = GIVES.map(() => Number.POSITIVE_INFINITY);
    const slid = GIVES.map(() => [0, 0] as [number, number]);
    drawn.parts.forEach((of, layer) => {
      const [now, was] = [here[layer], before[layer]] as [Float32Array, Float32Array];
      of.forEach((part, v) => {
        const [x, y, z] = now.subarray(3 * v, 3 * v + 3) as unknown as [number, number, number];
        low[part] = Math.min(low[part] as number, y);
        // (what is pressed to the ground at both moments)
        if (y > 0.003 || (was[3 * v + 1] as number) > 0.003) return;
        const sum = slid[part] as [number, number];
        sum[0] += Math.hypot(x - (was[3 * v] as number), z - (was[3 * v + 2] as number));
        sum[1]++;
      });
    });
    before = here;
    const now = `at ${(i * step).toFixed(2)} s`;
    // (a seat about to land is in the air for a moment)
    if (Math.min(...low) > 0.006) faults.push(`nothing touches the ground ${now}: ${Math.min(...low).toFixed(4)} m`);
    low.forEach((y, part) => {
      if (y < -0.004 - (GIVES[part] as number))
        faults.push(`part ${part} is ${(-y).toFixed(4)} m under the ground ${now}`);
    });
    // (one rolls a little as it is set down)
    slid.slice(2, 4).forEach(([sum, n], hand) => {
      const fast = n ? sum / n / step : 0;
      if (fast > 0.17) faults.push(`hand ${hand} slides at ${fast.toFixed(2)} m/s ${now}`);
    });
  }
  assert.deepEqual(faults, []);
});
