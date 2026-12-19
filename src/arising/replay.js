const SIZE = 513;
const UPDATES = 600;
const WARMUP = 24;
const VIEWS = [
  [0, 0, 6],
  [16, 9, 24],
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
  const limb = sun.length ? Array.from({ length: 25 }, (_, i) => [x + i - 12, y]) : [];
  return [...fixed, ...seeded, ...limb];
}

function limbDisplacement(cpu, gpu) {
  if (!cpu.length) return null;
  // Source the threshold from the scalar center and the nearby background.
  const edge = (cpu[0][2] + cpu.at(-1)[2]) / 2;
  const threshold = (edge + cpu[12][2]) / 2;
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
    const uniforms = sky.observe(SIZE, SIZE, yaw, pitch, elevation);
    const sun = sky.sun();
    const points = probes(sun);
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
      const limb = i >= 272 || (sun.length > 0 && Math.hypot(point[0] + 0.5 - sun[0], point[1] + 0.5 - sun[1]) < 7);
      const result = { point, cpu: cpu[i], gpu: gpu[i], direct: control[i], error, controlError };
      if (i < 16) fixed.push(result);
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
      limb: limbDisplacement(cpu.slice(272), gpu.slice(272)),
      fixed,
      outliers,
    });
  }
  return comparisons;
}

function observation(sky, width, height, i) {
  return sky.observe(width, height, i * 0.53, 1.5 * Math.sin(i * 0.17), -12 + ((i % 120) / 119) * 42);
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
    const comparisons = await compare(sky, renderer, direct);
    const ordinaryFrames = await ordinary(sky, renderer, width, height);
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

// Independent handwritten control using the twelve slots listed in Sky.dump().
export function directShader(code) {
  return (
    code.slice(0, code.indexOf('@group')) +
    `
@group(0) @binding(0) var<uniform> b:array<vec4f,12>;
@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
 let offset=p.xy-b[0].xy;
 let ray=normalize(b[2].xyz+b[1].xyz*offset.x-b[3].xyz*offset.y);
 let delta=ray-b[4].xyz;
 let chord=dot(delta,delta);
 let core=1.-smoothstep(b[5].x,b[6].x,chord);
 let upper=mix(b[8].xyz,b[7].xyz,smoothstep(0.,0.64,ray.y));
 let air=mix(b[9].xyz,upper,smoothstep(-0.082,0.068,ray.y));
 let haze=1.10*exp(-15.*abs(ray.y))+1.45*exp(-36.*chord);
 let halo=1.65*exp(-550.*chord);
 let warm=smoothstep(-0.066,0.,ray.y)*(haze+halo)+core*b[11].x;
 return vec4f(display(air+b[10].xyz*warm),1.);
}`
  );
}
