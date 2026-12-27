// The stirs of a scene, as the graphics programs read them (crates/arising/src/stirs.wgsl): one list, at one binding, for all
// that they move. Every wave's phase is wrapped here, so that it stays exact for hours.
import { BEDS_MOST } from './beds.ts';
import { BED_ROW, bedValues } from './flowers.js';
import { STIRS_MOST } from './stirs-most.ts';

/** @typedef {import('../language/eval.ts').Stir} Stir metres east and south, m/s, degrees */
const BINDING = 23;
const EACH = 16; // numbers a row
const ROUND = 2 * Math.PI;
/** how high a train of steepness 1 and 1 radian a metre is, trough to crest (stirs.wgsl, stirTrain) */
const TALL = 1.5 * (1 - Math.exp(-2));

const GRAVITY = 9.81;
/** a touch's rings: crest to crest, as a share of how far they are (seen alike near and far); the seconds they last; how
 * steep; and how many go on at once, the oldest giving way */
const TOUCH = { long: 0.1, lasts: 7, steep: 0.7, most: 4 };
const smooth = (/** @type {number} */ x) => x * x * (3 - 2 * x);

/** one that says how many there are, then one each */
const ROWS = 1 + STIRS_MOST + TOUCH.most;

/** @typedef {{east: number, north: number, long: number, at: number}} Touch where, crest to crest (m), when on the clock */
/** The touches whose rings still run, over all that lies there: water, grass and what stands in it.
 * @param {() => number} clock seconds, the stirs' own @param {() => boolean} still */
export function createTouches(clock, still) {
  /** @type {Touch[]} */
  let all = [];
  return {
    /** @param {number[]} place east, up and north of the Eye @param {number} [long] crest to crest, m: as it is seen, unless given */
    send([east, up, north], long = TOUCH.long * Math.hypot(east, up, north)) {
      if (still()) return;
      all = [...all, { east, north, long, at: clock() }].slice(-TOUCH.most);
    },
    now() {
      const t = clock();
      all = all.filter(({ at }) => t >= at && t - at < TOUCH.lasts);
      return all;
    },
  };
}

/** A touch as a stir: a few waves that travel as waves of their length do in deep water, their ring growing and flattening
 * until it is gone. @param {Touch} touch @param {number} t */
function touchValues({ east, north, long, at }, t) {
  const age = t - at;
  const k = ROUND / long;
  const pace = Math.sqrt(GRAVITY / k);
  // (waves run through their group, which goes at half their pace)
  const run = (since) => 0.5 * pace * since + 0.5 * long;
  const wide = 1.1 * long;
  const goes = 1 - smooth(Math.min(1, Math.max(0, (age / TOUCH.lasts - 0.45) / 0.55)));
  const steep = ((TOUCH.steep * smooth(Math.min(1, age / 0.2))) / Math.sqrt(1 + (0.35 * run(age)) / long)) * goes;
  return [
    // (twice as far as they ever run: a stir fades toward its edge)
    ...[east, north, 2 * (run(TOUCH.lasts) + 3 * wide), 0],
    ...[0, 0, 0, run(age)],
    ...[0, 0, k, steep],
    ...[(k * pace * age) % ROUND, 0, 0, wide],
  ];
}

/** What the programs read of them, `t` seconds on the clock. @param {Stir[]} all @param {number} t @param {Touch[]} touches */
export function stirValues(all, t, touches = []) {
  if (all.length > STIRS_MOST) throw new Error(`Stirs: ${all.length} are given, and ${STIRS_MOST} can be drawn.`);
  const values = new Float32Array(EACH * ROWS);
  values[0] = all.length + touches.length;
  for (const [i, one] of all.entries()) {
    const facing = (one.facing * Math.PI) / 180;
    const k = ROUND / one.waveLength;
    // (as fast as what turns goes where it is fastest; five rounds, for the arms' own shares of it)
    const turned = ((one.turnSpeed / (0.45 * one.radius)) * t) % (5 * ROUND);
    values.set(
      [
        ...[one.x, -one.z, one.radius, one.damping],
        ...[one.turnSpeed, one.spreadSpeed, turned, 0],
        ...(one.rings ? [0, 0] : [Math.sin(facing), Math.cos(facing)]),
        ...[k, (one.waveHeight / TALL) * k],
        ...[(k * one.waveSpeed * t) % ROUND, one.turbulence, (0.7 * t) % ROUND, 0],
      ],
      EACH * (1 + i),
    );
  }
  for (const [i, touch] of touches.entries()) values.set(touchValues(touch, t), EACH * (1 + all.length + i));
  return values;
}

/** @param {GPUDevice} device @param {ReturnType<typeof import('./gpu.js').allocator>} gpu */
export function createStirs(device, gpu) {
  const size = [EACH / 4, ROWS];
  // (the populations in the meadow lie beside them: meadow.wgsl, bedTexel and grassTexel)
  const beds = [BED_ROW / 4, BEDS_MOST + 1];
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
  const texture = gpu.texture({
    label: 'Arising stirs',
    size: [size[0] + beds[0], ROWS],
    format: 'rgba32float',
    usage,
  });
  let none = true;
  return {
    /** the one binding all share, in group 0 @param {number} visibility */
    layout: (visibility) => [
      { binding: BINDING, visibility, texture: { sampleType: /** @type {const} */ ('unfilterable-float') } },
    ],
    entries: [{ binding: BINDING, resource: texture.createView() }],
    /** @param {Stir[]} all @param {number} t @param {Touch[]} touches */
    set(all, t, touches) {
      const nothing = all.length + touches.length === 0;
      if (none && nothing) return;
      none = nothing;
      device.queue.writeTexture({ texture }, stirValues(all, t, touches), { bytesPerRow: 4 * EACH }, size);
    },
    /** the populations of flowers and grass there are now @param {import('./flowers.js').Bed[]} all */
    setBeds(all) {
      device.queue.writeTexture({ texture, origin: [size[0], 0] }, bedValues(all), { bytesPerRow: 4 * BED_ROW }, beds);
    },
    destroy: () => gpu.free(texture),
  };
}
