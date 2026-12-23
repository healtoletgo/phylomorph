const SIZE = 513;
const UPDATES = 600;
const WARMUP = 24;
const LIMB_SPAN = 32;
const VIEWS = [
  [0, 0, 6],
  [16, 9, 24],
  [0, 0, 0.3],
  [0, 0, -0.8],
  [90, 0, -10],
];

function probes(sun) {
  const [x, y] = sun.length ? Array.from(sun, Math.floor) : [256, 256];
  const fixed = [
    [256, 256],
    [256, 255],
    [256, 257],
    [32, 256],
    [480, 256],
    [16, 16],
    [496, 16],
    [16, 496],
    [496, 496],
    [256, 500],
    [256, 12],
    [x, y],
    [x - 4, y],
    [x + 4, y],
    [x, y - 4],
    [x, y + 4],
  ];
  const seeded = [];
  let state = 0x8d26e4cb;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * SIZE);
  };
  for (let i = 0; i < 256; i++) seeded.push([next(), next()]);

  // Sample a horizontal slice through the solar disc and its immediate surroundings.
  const limb = sun.length ? Array.from({ length: 2 * LIMB_SPAN + 1 }, (_, i) => [x + i - LIMB_SPAN, y]) : [];
  return { points: [...fixed, ...seeded, ...limb], fixedCount: fixed.length, limbStart: fixed.length + seeded.length };
}

function limbDisplacement(cpu, gpu) {
  if (!cpu.length) return null;
  // Source the threshold from the scalar center and the nearby background.
  const edge = (cpu[0][2] + cpu.at(-1)[2]) / 2;
  const threshold = (edge + cpu[LIMB_SPAN][2]) / 2;
  const hits = (colors) => colors.map((rgb, i) => (rgb[2] >= threshold ? i : -1)).filter((i) => i >= 0);
  const expected = hits(cpu);
  const actual = hits(gpu);
  if (!expected.length || !actual.length) return { threshold, pixels: null, missing: true };
  return {
    threshold,
    pixels: Math.max(Math.abs(actual[0] - expected[0]), Math.abs(actual.at(-1) - expected.at(-1))),
    missing: false,
  };
}

async function compare(sky, renderer, direct) {
  const comparisons = [];
  for (const [yaw, pitch, elevation] of VIEWS) {
    const uniforms = sky.observe(new Float64Array([SIZE, SIZE, yaw, pitch, elevation]));
    const sun = sky.sun();
    const { points, fixedCount, limbStart } = probes(sun);
    const cpu = points.map(([x, y]) => Array.from(sky.pixel(x, y)));
    const gpu = await renderer.compare(uniforms, SIZE, SIZE, points);
    const control = await direct.compare(uniforms, SIZE, SIZE, points);
    let maxChannelError = 0;
    let maxControlError = 0;
    let maxSmoothChannelError = 0;
    const outliers = [];
    const fixed = [];
    points.forEach((point, i) => {
      const error = Math.max(...cpu[i].map((value, channel) => Math.abs(value - gpu[i][channel])));
      const controlError = Math.max(...gpu[i].map((value, channel) => Math.abs(value - control[i][channel])));
      const limb =
        i >= limbStart || (sun.length > 0 && Math.hypot(point[0] + 0.5 - sun[0], point[1] + 0.5 - sun[1]) < 18);
      const result = { point, cpu: cpu[i], gpu: gpu[i], direct: control[i], error, controlError };
      if (i < fixedCount) fixed.push(result);
      if (error > 2 || controlError > 2) outliers.push({ ...result, limb });
      maxChannelError = Math.max(maxChannelError, error);
      maxControlError = Math.max(maxControlError, controlError);
      if (!limb) maxSmoothChannelError = Math.max(maxSmoothChannelError, error);
    });
    comparisons.push({
      view: { yaw, pitch, elevation },
      size: [SIZE, SIZE],
      samples: points.length,
      maxChannelError,
      maxSmoothChannelError,
      maxControlError,
      limb: limbDisplacement(cpu.slice(limbStart), gpu.slice(limbStart)),
      fixed,
      outliers,
    });
  }
  return comparisons;
}

function observation(sky, width, height, i) {
  return sky.observe(
    new Float64Array([width, height, i * 0.53, 1.5 * Math.sin(i * 0.17), -12 + ((i % 120) / 119) * 42]),
  );
}

export function distribution(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return {
    medianMs: (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
    samples: sorted.length,
  };
}

function statsDelta(before, after, scalarBefore, scalarAfter) {
  return {
    submissions: after.submissions - before.submissions,
    pipelineBuilds: after.pipelineBuilds - before.pipelineBuilds,
    readbacks: after.readbacks - before.readbacks,
    liveAllocations: after.liveAllocations - before.liveAllocations,
    frameEvaluations: scalarAfter[2] - scalarBefore[2],
    perSampleHostCalls: scalarAfter[4] - scalarBefore[4],
  };
}

async function ordinary(sky, renderer, width, height) {
  const warm = observation(sky, width, height, UPDATES);
  renderer.draw(warm, width, height);
  await renderer.idle();
  const before = { ...renderer.stats };
  const scalarBefore = sky.stats();
  for (let i = 0; i < UPDATES; i++) {
    renderer.draw(observation(sky, width, height, i), width, height);
    if (i % 12 === 11) await renderer.idle();
  }
  await renderer.idle();
  const after = { ...renderer.stats };
  const delta = statsDelta(before, after, scalarBefore, sky.stats());

  const idleStart = performance.now();
  await new Promise((resolve) => setTimeout(resolve, 10000));
  return {
    ...delta,
    idleMs: performance.now() - idleStart,
    idleSubmissions: renderer.stats.submissions - after.submissions,
  };
}

// Alternate the order of equal batches so a clock change cannot favour the second program.
async function benchmark(sky, pair, width, height, withTimestamp) {
  const runs = pair.map((renderer) => ({ renderer, host: [], completed: [] }));
  for (const { renderer } of runs) {
    for (let i = 0; i < WARMUP; i++) renderer.draw(observation(sky, width, height, i), width, height);
    await renderer.idle();
    if (withTimestamp) renderer.startTiming(UPDATES);
  }
  const batch = 12;
  for (let base = 0; base < UPDATES; base += batch) {
    for (const { renderer, host, completed } of (base / batch) % 2 ? [runs[1], runs[0]] : runs) {
      for (let i = base; i < base + batch; i++) {
        const start = performance.now();
        renderer.draw(observation(sky, width, height, i), width, height);
        host.push(performance.now() - start);
        if (!withTimestamp) {
          await renderer.idle();
          completed.push(performance.now() - start);
        }
      }
      await renderer.idle();
    }
  }
  return Promise.all(
    runs.map(async ({ renderer, host, completed }) => ({
      host: distribution(host),
      draw: distribution(withTimestamp ? await renderer.finishTiming() : completed),
    })),
  );
}

export async function replay(sky, renderer, canvas, directCode) {
  const { width, height } = canvas;
  const uniforms = observation(sky, width, height, 0);
  const generated = await renderer.offscreen(sky.code(), uniforms);
  let direct;
  try {
    direct = await renderer.offscreen(directCode, uniforms);
    const comparisons = await compare(sky, generated, direct);
    const ordinaryFrames = await ordinary(sky, generated, width, height);
    const timestamps = generated.timestamp && direct.timestamp;
    const [generatedResult, directResult] = await benchmark(sky, [generated, direct], width, height, timestamps);
    const ratio = (key) => (directResult.draw[key] ? generatedResult.draw[key] / directResult.draw[key] : null);
    const [reachableNodes, eliminatedNodes, frameEvaluations, emittedSampleOps, perSampleHostCalls] = sky.stats();
    return {
      browser: navigator.userAgent,
      adapter: renderer.stats.adapter,
      resolution: [width, height],
      comparisons,
      diagnostics: {
        reachableNodes,
        eliminatedNodes,
        frameEvaluations,
        emittedSampleOps,
        perSampleHostCalls,
        emittedWgsl: sky.code(),
        ...renderer.stats,
      },
      ordinaryFrames,
      timings: {
        method: timestamps ? 'GPU render-pass timestamps' : 'CPU wall clock through queue completion',
        generated: generatedResult,
        direct: directResult,
        medianRatio: ratio('medianMs'),
        p95Ratio: ratio('p95Ms'),
      },
    };
  } finally {
    direct?.destroy();
    generated.destroy();
  }
}

// Handwritten sample math using the same frame values listed in Sky.dump().
export function directShader(code) {
  return (
    code.slice(0, code.indexOf('@group')) +
    `
@group(0) @binding(0) var<uniform> b: array<vec4f, 25>;

fn unit(x: f32) -> f32 {
  return clamp(x, 0., 1.);
}

fn decode(rgb: vec3f) -> vec3f {
  return select(pow((rgb + 0.055) / 1.055, vec3f(2.4)), rgb / 12.92, rgb < vec3f(0.04045));
}

fn gradient(ray: vec3f) -> vec3f {
  let height = ray.y;
  let elevation = max(0., asin(clamp(height, -1., 1.)));
  let zenith = b[5].xyz;
  let horizon = b[6].xyz;
  var sky = mix(horizon, zenith, 1. - exp(-2.6 * elevation));
  let toward = clamp(dot(normalize(vec3f(ray.x, 0., ray.z) + 1e-5), b[7].xyz), -1., 1.);
  let warmth = b[8].x;
  if b[9].x != 0. {
    let side = 0.22 + 0.78 * smoothstep(-0.55, 0.85, toward);
    let y = unit(elevation * 0.63661975) / b[10].x;
    var warm = mix(vec3f(1., 0.36, 0.14), vec3f(1., 0.58, 0.22), unit(y / 0.35));
    warm = mix(warm, vec3f(1., 0.86, 0.5), unit((y - 0.35) / 0.65));
    warm = mix(warm, warm * vec3f(1., 0.72, 0.55), b[11].x);
    let pink = mix(warm, vec3f(0.95, 0.62, 0.62), 0.5);
    warm = mix(pink, warm, smoothstep(-0.3, 0.6, toward));
    let wedge = (1. - smoothstep(0.45, 1., y)) * side * warmth;
    sky = mix(sky, warm, 0.85 * wedge);
    let band = smoothstep(0.6, 1.05, y) * (1. - smoothstep(1.3, 2., y)) * warmth;
    sky = mix(sky, vec3f(0.60, 0.42, 0.62), band * (0.12 + 0.18 * side));
  }
  let twilight = b[12].x * (1. - smoothstep(-0.55, 0.45, toward));
  if twilight > 0.001 {
    let edge = b[13].x * max(0., -toward);
    let shadow = 1. - smoothstep(edge - 0.025, edge + 0.035, height);
    let dark = mix(vec3f(1.), vec3f(0.72, 0.78, 0.94), 0.8 * (shadow * twilight));
    let centre = edge + 0.04;
    let width = select(0.035, 0.085, centre < height);
    let d = (height - centre) / width;
    let belt = exp(-d * d) * smoothstep(-0.02, 0.01, height);
    sky = mix(sky * dark, b[14].xyz, 0.36 * (belt * twilight));
  }
  let washed = mix(sky, b[15].xyz, 0.1575);
  return mix(washed, b[16].xyz, 1. - smoothstep(-0.05, 0., height));
}

fn sunlight(ray: vec3f, air: vec3f) -> vec3f {
  if b[19].x == 0. {
    return air;
  }
  let angle = acos(clamp(dot(ray, b[4].xyz), -1., 1.));
  let core = unit(2.2 * exp(-(angle * angle * b[18].x)));
  let halo = b[22].x * exp(-4. * angle);
  return mix(air, b[20].xyz, core * b[17].x) + b[21].xyz * halo;
}

@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let offset = p.xy - b[0].xy;
  let ray = normalize(b[2].xyz + b[1].xyz * offset.x - b[3].xyz * offset.y);
  let air = decode(gradient(ray));
  let transmission = smoothstep(-0.05, 0.035, ray.y);
  let light = mix(air, sunlight(ray, air), transmission * transmission);
  let excess = max(light - 0.8, vec3f(0.));
  let shoulder = clamp(light, vec3f(0.), vec3f(0.8)) + 0.2 * excess / (excess + 0.2);
  return vec4f(display((shoulder + b[23].xyz) * b[24].x), 1.);
}`
  );
}
