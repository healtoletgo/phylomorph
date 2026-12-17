import { STREAM, streamSalt } from '../hash.ts';
import { GUSTS, windRow } from '../wind.ts';

// Keep the experiment on Landfall's current weather and world number (scene.ts).
const [speed, windX, windZ, amount] = windRow(33 * 0.3 ** 1.25, 81.5, 0.75);
const worldNumber = 1;
const gusts = (
  [
    [GUSTS[0], STREAM.WIND_GUST_A],
    [GUSTS[1], STREAM.WIND_GUST_B],
    [GUSTS[2], STREAM.WIND_GUST_C],
  ] as const
)
  .map(([{ size, across, k, weight }, stream]) => {
    const args = [size.toFixed(1), across.toFixed(1), k.toFixed(1), `${streamSalt(worldNumber, stream)}u`];
    return `wOctave(along, across, time, ${args.join(', ')}) * ${weight}`;
  })
  .join('\n    + ');

export const wind = /* wgsl */ `
const wSpeed: f32 = ${speed};
const wDirection = vec2f(${windX}, ${windZ});
const wGustAmount: f32 = ${amount};

fn wRand(cell: vec2i, salt: u32) -> f32 {
  var h = (bitcast<u32>(cell.x) * 0x27d4eb2fu) ^ (bitcast<u32>(cell.y) * 0x165667b1u) ^ (salt * 0x9e3779b1u);
  h = (h ^ (h >> 15u)) * 0x85ebca6bu;
  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;
  h ^= h >> 16u;
  return f32(h >> 8u) * (1.0 / 16777216.0);
}

fn wNoise(p: vec2f, salt: u32, shift: vec2i) -> f32 {
  let lo = floor(p);
  let f = p - lo;
  let u = f * f * (3.0 - 2.0 * f);
  let i = vec2i(lo) + shift;
  return mix(
    mix(wRand(i, salt), wRand(i + vec2i(1, 0), salt), u.x),
    mix(wRand(i + vec2i(0, 1), salt), wRand(i + vec2i(1, 1), salt), u.x),
    u.y,
  );
}

fn wOctave(along: f32, across: f32, time: f32, size: f32, width: f32, k: f32, salt: u32) -> f32 {
  let carry = wSpeed * time / size;
  let whole = floor(carry);
  let p = vec2f(along / size + k - (carry - whole), across / width + k);
  return wNoise(p, salt, vec2i(-i32(whole), 0));
}

fn meadowBend(xz: vec2f, time: f32) -> vec2f {
  let drift = 0.01 * time;
  let whole = floor(drift);
  let veerCell = vec2i(i32(whole));
  let veerNoise = wNoise(xz * 0.008 + (drift - whole), ${streamSalt(worldNumber, STREAM.WIND_VEER)}u, veerCell);
  let veer = 0.8 * (veerNoise - 0.5);
  let cv = cos(veer);
  let sv = sin(veer);
  let direction = vec2f(wDirection.x * cv - wDirection.y * sv, wDirection.x * sv + wDirection.y * cv);
  let along = dot(xz, wDirection);
  let across = dot(xz, vec2f(-wDirection.y, wDirection.x));
  // Blades sample the whole wind at their roots, with a footprint of zero.
  let gust = ${gusts};
  let g = clamp(0.5 + 1.35 * (gust - 0.5), 0.0, 1.0);
  let velocity = direction * (wSpeed * (1.0 - wGustAmount + 2.0 * wGustAmount * g));
  return velocity * 0.0329; // GRASS_LEAN in populations.ts
}
`;
