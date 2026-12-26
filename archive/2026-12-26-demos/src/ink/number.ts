// One number per thing, a stream per part (ink and light, Things: streams). The random source is the app's own
// rng(number, stream), so there is one; noise is the language's shared, deterministic noise for things two devices draw alike.
import { hashString, type Random, rng } from '../engine/math.ts';

export { rng };

/** 0..1 from a whole number: the same on every device. */
export function hash01(n: number): number {
  let h = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * noise(number, channel, t, period): a value 0..1 for each whole period of time, from the number and the channel only,
 * smoothed between periods. No Math.random: two devices with one number and one clock draw the same.
 */
export function noise(number: number, channel: number | string, t: number, period: number): number {
  const ch = typeof channel === 'string' ? hashString(channel) : channel;
  const x = t / period;
  const i = Math.floor(x);
  const f = x - i;
  const k = (number * 31 + ch * 977) | 0;
  const a = hash01(k + i * 7919);
  const b = hash01(k + (i + 1) * 7919);
  return a + (b - a) * f * f * (3 - 2 * f);
}

// The world's number, and one resolver for every part's number (design 17): numberOf(part) = overrides[part] ?? rng(world, part).
// Each part (land, weather, trees, stars, clouds, ...) draws from its own stream, so changing one part's algorithm moves no other.
let world = 0;
const overrides = new Map<string, string | number>();
/** the world's number (default 0) */
export function worldNumber(): number {
  return world;
}
export function setWorld(n: number): void {
  world = Math.round(n);
}
/** a part's own number while set; clearing returns the part to the world's stream */
export function setOverride(part: string, n: string | number | null): void {
  if (n === null) overrides.delete(part);
  else overrides.set(part, n);
}
/** the part's random source: from its override while set, else from the world's number */
export function numberOf(part: string): Random {
  const o = overrides.get(part);
  return o === undefined ? rng(world, part) : rng(o, part);
}
