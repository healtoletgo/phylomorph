import { DaySky, moon_direction } from './arising.js?v=1fdb0990';
import { advance } from './clock.js?v=1fdb0990';
import { checkFields } from './field-test.js?v=1fdb0990';
import { distribution } from './replay.js?v=1fdb0990';

const dayMs = 86400000;
function observe(sky, w, h, v) {
  return sky.observe(
    new Float64Array([w, h, v.yaw, v.pitch, v.fov, Date.parse(v.date) / dayMs, v.hour, v.latitude, v.brightness, 23]),
  );
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}

const base = { yaw: 208, pitch: 27, fov: 52, date: '2026-06-21', hour: 0, latitude: 40, brightness: 1, animation: 0 };

async function compare(target, sky) {
  const points = Array.from({ length: 256 }, (_, i) => [20 + 40 * (i % 16), 20 + 40 * Math.floor(i / 16)]);
  points.push([320, 320]);
  const results = [];
  for (const [hour, yaw, pitch] of [
    [12, 180, 60],
    [19.5, 301, 18],
    [0, 175, 37],
    [19.5, 208, 27],
  ]) {
    const values = observe(sky, 640, 640, { ...base, hour, yaw, pitch, fov: 50 });
    const gpu = await target.compare(values, 640, 640, points);
    const errors = points.flatMap(([x, y], i) => {
      const cpu = sky.pixel(x, y);
      return gpu[i].map((v, j) => Math.abs(v - cpu[j]));
    });
    results.push({
      hour,
      yaw,
      pitch,
      points: points.length,
      maxError: Math.max(...errors),
      meanError: errors.reduce((a, b) => a + b) / errors.length,
    });
  }
  return results;
}

async function scrub(target, sky, values, w, h) {
  const steps = 120;
  const positions = [...sky.body(2)];
  const before = { ...target.stats };
  const builds = before.field.builds;
  const times = [];
  const tints = new Set();
  if (target.timestamp) target.startTiming(steps);
  for (let i = 0; i < steps; i++) {
    const start = performance.now();
    const frame = values({ hour: 17 + (5 * i) / (steps - 1), animation: i / 60 });
    check(target.draw(frame, w, h), 'Missing scrub frame');
    tints.add(sky.tint().join());
    check(
      positions.every((v, j) => sky.body(2)[j] === v),
      'Second moon moved',
    );
    if (!target.timestamp || i % 8 === 7) await target.idle();
    if (!target.timestamp) times.push(performance.now() - start);
  }
  const rebuilds = target.stats.field.builds - builds;
  const pipelines = target.stats.pipelineBuilds - before.pipelineBuilds;
  const readbacks = target.stats.readbacks - before.readbacks;
  check(!rebuilds && !pipelines && !readbacks && tints.size > 1, 'Sky dependencies failed');
  const samples = target.timestamp ? await target.finishTiming() : times;
  return {
    steps,
    rebuilds,
    pipelines,
    readbacks,
    tints: tints.size,
    uploadedBytes: target.stats.uploadedBytes - before.uploadedBytes,
    source: target.timestamp ? 'GPU' : 'Submit to completion',
    ...distribution(samples),
  };
}

export async function replay(renderer, canvas) {
  const { width: w, height: h } = canvas;
  const rollover = advance({ ...base, hour: 23.5 }, 60000, '60');
  check(
    rollover.date === '2026-06-22' && rollover.hour === 0.5 && rollover.animation === 60,
    'Midnight rollover failed',
  );
  const direction = moon_direction(Date.parse(base.date) / 86400000, base.hour, base.latitude);
  const sky = new DaySky(true, false, false);
  const [width, height] = DaySky.resolution();
  const spec = { source: DaySky.field(), width, height, seed: 23 };
  const values = (v) => observe(sky, w, h, { ...base, ...v });
  const target = await renderer.offscreen(sky.code(), values({}), spec);
  try {
    const start = sky.stats()[5];
    const moon = [...sky.body(1)];
    check(
      Math.abs(moon[1] - (Math.asin(direction[1]) * 180) / Math.PI) < 0.0001 &&
        Math.abs(moon[0] - (Math.atan2(direction[0], direction[2]) * 180) / Math.PI) < 0.0001,
      'Moon-only query disagrees',
    );
    for (let i = 0; i <= 24; i++) {
      target.draw(values({ yaw: i * 30, fov: 52 - i, brightness: 1 + i / 48 }), w, h);
      if (i % 8 === 0) await target.idle();
    }
    await target.idle();
    check(sky.stats()[5] === start && target.stats.field.builds === 1, 'View changes invalidated astronomy or galaxy');
    const timing = await scrub(target, sky, values, w, h);
    check(sky.stats()[4] === 0, 'Unexpected scalar work');
    const ambient = [...sky.ambient()];
    values({ pitch: -35 });
    for (let i = 0; i < 16; i++) {
      const d = sky.direction(((i + 0.5) * w) / 16, h * 0.9);
      d[1] = -d[1];
      check(sky.sample(d).every(Number.isFinite), 'Invalid reflection');
    }
    const comparisons = await compare(target, sky);
    const daylight = new DaySky(false, false, true);
    const code = daylight.code();
    check(!code.includes('textureSample'), 'Daylight uses night field');
    const data = observe(daylight, 64, 64, { ...base, hour: 12 });
    const sun = await renderer.offscreen(code, data);
    try {
      check(sun.draw(data, 64, 64) && !sun.stats.field, 'Daylight specialization failed');
      await sun.idle();
    } finally {
      sun.destroy();
      daylight.free();
    }
    return {
      size: [w, h],
      ...timing,
      moon,
      ambient,
      reflections: 16,
      daylightField: false,
      comparisons,
      maxError: Math.max(...comparisons.map((r) => r.maxError)),
      ...(await checkFields(renderer, spec.source)),
    };
  } finally {
    target.destroy();
    sky.free();
  }
}
