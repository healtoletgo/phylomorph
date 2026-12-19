import { Checkpoint } from './arising.js';
import { distribution } from './replay.js';

const sampler = `
@group(0) @binding(1) var fieldTexture: texture_2d<f32>;
@group(0) @binding(2) var fieldSampler: sampler;
`;

function shader(source, retained, disc = false) {
  return `
${retained ? sampler : source}
${disc ? source : ''}
@group(0) @binding(0) var<uniform> frame: vec4f;
@vertex fn vs(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let points = array<vec2f, 3>(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(points[index], 0, 1);
}
@fragment fn fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  var uv = (pixel.xy - 0.5) / max(vec2f(1), frame.xy - 1)
    + vec2f(frame.z, 0.0);
  if (frame.y > 3.0) { uv.y = (pixel.y - 1.5) / (frame.y - 3.0); }
  let value = ${
    retained
      ? 'textureSampleLevel(fieldTexture, fieldSampler, uv, 0.0)'
      : 'field(vec2f(fract(uv.x), clamp(uv.y, 0.0, 1.0)), frame.w)'
  };
  ${
    disc
      ? `
  return vec4f(value.rg, field(uv, frame.w).b, 1);
  `
      : 'return vec4f(value.rgb, 1);'
  }
}
`;
}

function verify(ok, message) {
  if (!ok) throw new Error(message);
}

function errorBetween(a, b) {
  let max = 0;
  let squares = 0;
  for (const [i, rgb] of a.entries()) {
    for (const [channel, value] of rgb.entries()) {
      const error = Math.abs(value - b[i][channel]);
      max = Math.max(max, error);
      squares += error ** 2;
    }
  }
  return { max8Bit: max, rms8Bit: Math.sqrt(squares / (a.length * 3)), points: a.length };
}

function slice(target, values, points) {
  return target.compare(values, values[0], values[1], points);
}

async function cost(direct, retained, values) {
  const targets = [direct, retained];
  const timing = targets.map(() => []);
  const frames = 24;
  const draw = (target, index) => {
    const next = new Float32Array(values);
    next[2] = index / frames;
    verify(target.draw(next, next[0], next[1]), 'Field rotation draw was skipped.');
  };
  for (const target of targets) {
    draw(target, -1);
    await target.idle();
    if (target.timestamp) target.startTiming(frames);
  }
  for (let index = 0; index < frames; index++) {
    for (const type of index % 2 ? [1, 0] : [0, 1]) {
      const target = targets[type];
      const start = performance.now();
      draw(target, index);
      if (!target.timestamp || index % 8 === 7) await target.idle();
      if (!target.timestamp) timing[type].push(performance.now() - start);
    }
  }
  const [directCost, retainedCost] = await Promise.all(
    targets.map(async (target, index) => distribution(target.timestamp ? await target.finishTiming() : timing[index])),
  );
  return {
    source: direct.timestamp ? 'GPU timestamp' : 'submit to completion',
    direct: directCost,
    retained: retainedCost,
  };
}

async function checkGalaxy(renderer, source, seed) {
  const values = new Float32Array([513, 257, 0, seed]);
  const [width, height] = values;
  const interior = Array.from({ length: 256 }, (_, i) => [
    1 + ((i * 173) % (width - 2)),
    2 + ((i * 73) % (height - 4)),
  ]);
  const left = Array.from({ length: 32 }, (_, i) => [0, 4 + i * 7]);
  const right = left.map(([, y]) => [width - 1, y]);
  const top = Array.from({ length: 32 }, (_, i) => [3 + i * 16, 1]);
  const bottom = top.map(([x]) => [x, height - 2]);
  const spec = { source, seed, width: 128, height: 64 };
  const direct = await renderer.offscreen(shader(source, false), values);
  let retained;
  try {
    retained = await renderer.offscreen(shader(source, true), values, spec);
    const measurements = [];
    for (const [w, h] of [
      [128, 64],
      [512, 256],
      [1024, 512],
    ]) {
      const descriptor = { ...spec, width: w, height: h };
      const handle = await retained.prepare(descriptor);
      const before = retained.stats.field.builds;
      const blocks = [interior, [...left, ...right], [...top, ...bottom]];
      const agreement = [];
      for (const points of blocks) {
        const [a, b] = await Promise.all([slice(direct, values, points), slice(retained, values, points)]);
        agreement.push(errorBetween(a, b));
      }
      const [leftRgb, rightRgb] = await Promise.all([slice(retained, values, left), slice(retained, values, right)]);
      verify(errorBetween(leftRgb, rightRgb).max8Bit === 0, 'Retained field has a longitude seam.');
      const outerPoles = [...top.map(([x]) => [x, 0]), ...bottom.map(([x]) => [x, height - 1])];
      const [poleRgb, outerRgb] = await Promise.all([
        slice(retained, values, [...top, ...bottom]),
        slice(retained, values, outerPoles),
      ]);
      verify(errorBetween(poleRgb, outerRgb).max8Bit === 0, 'Retained field did not clamp at the poles.');
      const timing = await cost(direct, retained, values);
      verify(retained.stats.field.builds === before, 'Rotating rebuilt the retained field.');
      verify((await retained.prepare(descriptor)) === handle, 'Preparing the same descriptor replaced its handle.');
      measurements.push({
        size: [w, h],
        interior: agreement[0],
        seam: agreement[1],
        poles: agreement[2],
        timing,
        field: { ...retained.stats.field },
      });
    }
    const before = await slice(retained, values, interior);
    const prior = { ...retained.stats.field };
    retained.evict();
    verify(
      retained.stats.field.activeBytes === 0 && retained.stats.field.handle === null,
      'Eviction retained a field.',
    );
    const handle = await retained.prepare();
    const after = await slice(retained, values, interior);
    const reproduction = errorBetween(before, after);
    verify(reproduction.max8Bit === 0 && handle.id !== prior.handle.id, 'Rebuilt field differs after eviction.');
    const recreated = { ...retained.stats.field };
    await retained.prepare({ ...spec, width: handle.width, height: handle.height, seed: seed + 1 });
    const reseeded = { ...retained.stats.field };
    verify(
      recreated.builds === prior.builds + 1 && reseeded.builds === recreated.builds + 1,
      'Field build count missed an invalidation.',
    );
    verify(reseeded.pipelineBuilds === 1, 'Field seed or resolution recompiled the kernel.');
    return { measurements, reproduction, recreated, reseeded };
  } finally {
    direct.destroy();
    retained?.destroy();
  }
}

async function checkGenerality(renderer) {
  const values = new Float32Array([32, 16, 0, 0]);
  const points = Array.from({ length: 32 }, (_, i) => [2 + (i % 8) * 4, 1 + Math.floor(i / 8) * 4]);
  const strip = Array.from({ length: 256 }, (_, i) => [i, 0]);
  const hills = new Checkpoint(false, false);
  const fixed = new Checkpoint(true, false);
  const moving = new Checkpoint(true, true);
  const bumps = hills.code();
  const spec = { source: bumps, seed: 0, width: 128, height: 128 };
  const direct = await renderer.offscreen(shader(bumps, false), values);
  let retained;
  let brush;
  try {
    retained = await renderer.offscreen(shader(bumps, true), values, spec);
    brush = await renderer.offscreen(shader(moving.code(), true, true), values, spec);
    const [a, b] = await Promise.all([slice(direct, values, points), slice(retained, values, points)]);
    const scalar = points.map(([x, y]) => hills.sample(x / 31, (y - 1) / 13, 0));
    const scalarError = errorBetween(a, scalar);
    verify(scalarError.max8Bit <= 1, 'Scalar bump disagreement');
    const bumpsError = errorBetween(a, b);
    verify(bumpsError.max8Bit <= 2, 'Retained smooth bumps differ from direct values.');
    const still = await slice(brush, new Float32Array([256, 1, 0, 0]), strip);
    const mid = await slice(brush, new Float32Array([256, 1, 0, 0.5]), strip);
    const moved = await slice(brush, new Float32Array([256, 1, 0, 1]), strip);
    const peakCenter = (colors) => {
      const hits = strip.filter(([i]) => colors[i][2] === 255);
      return (hits[0][0] + hits.at(-1)[0]) / (2 * (strip.length - 1));
    };
    const staticCenter = peakCenter(still);
    const midCenter = peakCenter(mid);
    for (const [frame, t, plan] of [
      [still, 0, fixed],
      [mid, 0.5, moving],
      [moved, 1, moving],
    ]) {
      verify(
        strip.every(([i]) => Math.abs(plan.sample(i / 255, 0, t)[2] - frame[i][2]) <= 1),
        'Brush scalar disagreement',
      );
    }
    const movingCenter = peakCenter(moved);
    const unaffected = still.every(([r, g], i) => moved[i][0] === r && moved[i][1] === g);
    verify(
      Math.abs(staticCenter - 0.25) < 1 / 255 &&
        Math.abs(midCenter - 0.46) < 1 / 255 &&
        Math.abs(movingCenter - 0.67) < 1 / 255 &&
        unaffected &&
        brush.stats.field.builds === 1,
      'Moving brush failed to preserve the retained field.',
    );
    return {
      bumps: bumpsError,
      scalarError,
      brush: {
        samples: strip.length,
        staticCenter,
        midCenter,
        movingCenter,
        unaffected,
        builds: brush.stats.field.builds,
      },
    };
  } finally {
    direct.destroy();
    retained?.destroy();
    brush?.destroy();
    hills.free();
    fixed.free();
    moving.free();
  }
}

export async function checkFields(renderer, source, seed = 23) {
  return { galaxy: await checkGalaxy(renderer, source, seed), generality: await checkGenerality(renderer) };
}
