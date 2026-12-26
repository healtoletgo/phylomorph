// Vendored from Terrain's sky/noise.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// the baked value-noise lattice.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export var NOISE_SIZE = 256;
export var f = Math.fround;
export var K = f(0.1031);
export var C = f(33.33);
export var fract = (x) => f(x - Math.floor(x));
export function hash12(x, y) {
  let a = fract(f(x * K));
  let b = fract(f(y * K));
  let c = a;
  const d = f(f(f(a * f(b + C)) + f(b * f(c + C))) + f(c * f(a + C)));
  a = f(a + d);
  b = f(b + d);
  c = f(c + d);
  return fract(f(f(a + b) * c));
}
export var cached = null;
export function noiseLattice() {
  if (cached) return cached;
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE);
  for (let y = 0; y < NOISE_SIZE; y++) {
    for (let x = 0; x < NOISE_SIZE; x++) {
      data[y * NOISE_SIZE + x] = Math.round(hash12(x, y) * 255);
    }
  }
  cached = data;
  return data;
}
export var cachedQuads = null;
export function noiseQuads() {
  if (cachedQuads) return cachedQuads;
  const l = noiseLattice();
  const n = NOISE_SIZE;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    const y1 = (y + 1) % n;
    for (let x = 0; x < n; x++) {
      const x1 = (x + 1) % n;
      const o = (y * n + x) * 4;
      data[o] = l[y * n + x];
      data[o + 1] = l[y * n + x1];
      data[o + 2] = l[y1 * n + x];
      data[o + 3] = l[y1 * n + x1];
    }
  }
  cachedQuads = data;
  return data;
}

