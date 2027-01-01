// @ts-check
// The paper itself: one small tile of rough painted paper, made once when paper is first asked for, and looked up ever after.
// It meets itself at its sides.

/** pixels to a side, and tiles to a whole round of looking about */
export const [TOOTH, TILES] = [512, 15];
const [STROKES, DABS] = [15000, 1300];

/** chances from 0 to 1, the same every time @param {number} seed */
export function chances(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** adds smooth noise of so many lumps a side @param {Float32Array} to @param {number} lumps @param {number} much */
function lumpy(to, lumps, much, seed) {
  const next = chances(seed);
  const own = Float32Array.from({ length: lumps * lumps }, () => next() - 0.5);
  const ease = Array.from({ length: TOOTH }, (_, i) => {
    const p = (i * lumps) / TOOTH;
    const [a, t] = [Math.floor(p), p - Math.floor(p)];
    return [a, (a + 1) % lumps, t * t * (3 - 2 * t)];
  });
  for (let y = 0; y < TOOTH; y++) {
    const [y0, y1, v] = ease[y];
    for (let x = 0; x < TOOTH; x++) {
      const [x0, x1, u] = ease[x];
      const low = own[y0 * lumps + x0] * (1 - u) + own[y0 * lumps + x1] * u;
      const high = own[y1 * lumps + x0] * (1 - u) + own[y1 * lumps + x1] * u;
      to[y * TOOTH + x] += much * (low * (1 - v) + high * v);
    }
  }
}

/** short marks of a stiff brush and the paper's fibres: each a ridge that bends a little */
function stroked(/** @type {Float32Array} */ to) {
  const next = chances(8102);
  for (let n = 0; n < STROKES; n++) {
    let [x, y, turn] = [next() * TOOTH, next() * TOOTH, next() - 0.5];
    const [bend, long, high] = [0.09 * (next() - 0.5), 4 + 13 * next() ** 2, 0.1 + 0.36 * next()];
    const wide = 0.6 + 0.7 * next();
    for (let s = 0; s < long; s++) {
      const fades = high * Math.min(1, (long - s) / 5, (s + 1) / 3);
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const [px, py] = [Math.floor(x) + i, Math.floor(y) + j];
          const off = ((px + 0.5 - x) ** 2 + (py + 0.5 - y) ** 2) / (wide * wide);
          const at = ((py + TOOTH) % TOOTH) * TOOTH + ((px + TOOTH) % TOOTH);
          to[at] = Math.max(to[at], fades * Math.exp(-off));
        }
      x = (x + Math.cos(turn) + TOOTH) % TOOTH;
      y = (y + Math.sin(turn) + TOOTH) % TOOTH;
      turn += bend;
    }
  }
}

/** Paint, put on thick with a flat brush: few broad dabs, each of one tone with its bristles just showing, over what was there. All of them
 * run along the tile, and each form says which way that goes on it (painting-wgsl.js). @param {Float32Array} to */
function painted(to) {
  const next = chances(8103);
  for (let n = 0; n < DABS; n++) {
    const [x0, y0, turn] = [next() * TOOTH, next() * TOOTH, 0.36 * (next() - 0.5)];
    const [long, wide, tone] = [34 + 76 * next(), 4 + 7 * next(), next() - 0.5];
    const [dx, dy, bend] = [Math.cos(turn), Math.sin(turn), 0.004 * (next() - 0.5)];
    const bristles = Float32Array.from({ length: 2 * Math.ceil(2 * wide) + 1 }, () => 0.14 * (next() - 0.5));
    const middle = (bristles.length - 1) / 2;
    for (let s = 0; s < long; s += 0.5) {
      const aside = bend * s * s;
      const [x, y] = [x0 + dx * s - dy * aside, y0 + dy * s + dx * aside];
      // (it is narrower where it begins, and runs out where it ends)
      const half = wide * Math.min(1, 0.4 + s / 14, (long - s) / 22);
      for (let i = -middle; i <= middle; i++) {
        const much = 0.6 * Math.min(1, Math.max(0, half - Math.abs(i / 2)));
        if (much === 0) continue;
        const [px, py] = [Math.floor(x - (dy * i) / 2), Math.floor(y + (dx * i) / 2)];
        const at = ((py + TOOTH) % TOOTH) * TOOTH + ((px + TOOTH) % TOOTH);
        to[at] += much * (tone + bristles[i + middle] - to[at]);
      }
    }
  }
}

/** The tile and its smaller copies. Of each pixel: how the light from the upper left falls across it; the strokes of its
 * paint; and two broad unevennesses, which patches of paint follow. @returns {Uint8Array<ArrayBuffer>[]} */
export function toothed() {
  const layer = () => new Float32Array(TOOTH * TOOTH);
  const [height, strokes, broad, other] = [layer(), layer(), layer(), layer()];
  stroked(height);
  lumpy(height, 64, 0.4, 1);
  lumpy(height, 170, 0.5, 2);
  lumpy(height, 256, 0.4, 3);
  painted(strokes);
  for (const [to, seed] of /** @type {[Float32Array, number][]} */ ([
    [broad, 6],
    [other, 9],
  ])) {
    lumpy(to, 4, 0.75, seed);
    lumpy(to, 9, 0.3, seed + 1);
    lumpy(to, 30, 0.1, seed + 2);
  }
  const byte = (/** @type {number} */ x) => Math.max(0, Math.min(255, Math.round(127.5 + 255 * x)));
  const first = new Uint8Array(4 * TOOTH * TOOTH);
  for (let y = 0; y < TOOTH; y++)
    for (let x = 0; x < TOOTH; x++) {
      const at = y * TOOTH + x;
      // (up the tile is up the picture)
      const lit = height[at] - height[((y + 1) % TOOTH) * TOOTH + ((x + TOOTH - 1) % TOOTH)];
      first.set([byte(0.55 * lit), byte(1.2 * strokes[at]), byte(broad[at]), byte(other[at])], 4 * at);
    }
  const all = [first];
  for (let side = TOOTH / 2; side >= 1; side /= 2) {
    const was = /** @type {Uint8Array} */ (all.at(-1));
    const now = new Uint8Array(4 * side * side);
    for (let i = 0; i < now.length; i++) {
      const [x, y, k] = [(i >> 2) % side, Math.floor((i >> 2) / side), i & 3];
      const at = (/** @type {number} */ a, /** @type {number} */ b) =>
        was[4 * ((2 * y + b) * 2 * side + 2 * x + a) + k];
      now[i] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1) + 2) >> 2;
    }
    all.push(now);
  }
  return all;
}
