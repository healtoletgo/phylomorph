// The stirs of a scene, as the graphics programs read them (crates/arising/src/stirs.wgsl): one list, at one binding, for all
// that they move. Every wave's phase is wrapped here, so that it stays exact for hours.
import { STIRS_MOST } from './stirs-most.ts';

/** @typedef {import('../language/eval.ts').Stir} Stir metres east and south, m/s, degrees */
const BINDING = 23;
const EACH = 16; // numbers a row
const ROUND = 2 * Math.PI;
/** how high a train of steepness 1 and 1 radian a metre is, trough to crest (stirs.wgsl, stirTrain) */
const TALL = 1.5 * (1 - Math.exp(-2));

/** What the programs read of them, `t` seconds on the clock. @param {Stir[]} all @param {number} t */
export function stirValues(all, t) {
  if (all.length > STIRS_MOST) throw new Error(`Stirs: ${all.length} are given, and ${STIRS_MOST} can be drawn.`);
  const values = new Float32Array(EACH * (1 + STIRS_MOST));
  values[0] = all.length;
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
  return values;
}

/** @param {GPUDevice} device @param {ReturnType<typeof import('./gpu.js').allocator>} gpu */
export function createStirs(device, gpu) {
  const size = [EACH / 4, 1 + STIRS_MOST];
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
  const texture = gpu.texture({ label: 'Arising stirs', size, format: 'rgba32float', usage });
  let none = true;
  return {
    /** the one binding all share, in group 0 @param {number} visibility */
    layout: (visibility) => [
      { binding: BINDING, visibility, texture: { sampleType: /** @type {const} */ ('unfilterable-float') } },
    ],
    entries: [{ binding: BINDING, resource: texture.createView() }],
    /** @param {Stir[]} all @param {number} t */
    set(all, t) {
      if (none && all.length === 0) return;
      none = all.length === 0;
      device.queue.writeTexture({ texture }, stirValues(all, t), { bytesPerRow: 4 * EACH }, size);
    },
    destroy: () => gpu.free(texture),
  };
}
