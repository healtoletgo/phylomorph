import { fixture_code, fixture_samples } from './arising.js?v=1fdb0990';
import { createCoast, opening } from './coast.js?v=1fdb0990';
import { distribution } from './replay.js?v=1fdb0990';

function check(condition, reason) {
  if (!condition) throw new Error(reason);
}
const view = (patch) => ({ ...opening, ...patch });
// null when this scene keeps no hit stats: not measured, never a made-up 0.
const builds = (s) => s.stats.hits?.builds ?? null;
const since = (s, initial) => (initial === null ? null : builds(s) - initial);

async function fixtures(parent) {
  const expected = [17, -12, 17, -17, 0, 0];
  const values = new Float32Array([0.4, 0, 0, 0]);
  const target = await parent.offscreen(fixture_code(), values);
  try {
    const cpu = fixture_samples();
    const gpu = await target.compare(
      values,
      6,
      1,
      expected.map((_, i) => [i, 0]),
    );
    const difference = (get) => Math.max(...expected.map((d, i) => Math.abs(d - get(i))));
    const scalarMetres = difference((i) => cpu[i * 3] * 255 - 32);
    const gpuMetres = difference((i) => gpu[i][0] - 32);
    const air = (get) =>
      Math.max(
        ...expected.flatMap((_, i) => {
          const t = Math.exp(-0.4 * i);
          return [Math.abs(t - get(i, 1)), Math.abs(1 - t - get(i, 2))];
        }),
      );
    const scalarAir = air((i, j) => cpu[i * 3 + j]);
    const gpuAir = air((i, j) => gpu[i][j] / 255);
    check(
      scalarMetres < 1e-4 && gpuMetres === 0 && scalarAir < 1e-6 && gpuAir < 0.002,
      'Geometry or air fixture failed',
    );
    return { expected, scalarMetres, gpuMetres, scalarAir, gpuAir };
  } finally {
    target.destroy();
  }
}

async function measure(s, w, h, views) {
  const r = s.target;
  const cpu = [],
    elapsed = [];
  const stats = { ...s.stats },
    initial = builds(s);
  const timed = r.startTiming(views.length);
  for (const [i, v] of views.entries()) {
    const start = performance.now();
    check(s.draw(v, w, h), 'Repeated benchmark frame');
    cpu.push(performance.now() - start);
    if (!timed || i % 6 === 5) await s.idle();
    if (!timed) elapsed.push(performance.now() - start);
  }
  await s.idle();
  const delta = (k) => s.stats[k] - stats[k];
  const draws = delta('submissions'),
    uploads = delta('uploadedBytes'),
    prepares = since(s, initial);
  check(!delta('pipelineBuilds') && !delta('readbacks'), 'Pipeline or readback in ordinary draw');
  const times = timed ? await r.finishTiming() : elapsed;
  return {
    cpu: distribution(cpu),
    draw: distribution(times),
    draws,
    uploads,
    prepares,
    estimatedIntersections: 2 * w * h * (s.stats.hits ? prepares : draws),
    estimatedHitsReadBytes: s.stats.hits ? w * h * 8 * draws : 0,
  };
}

async function performanceRun(s, w, h) {
  const cold = await measure(s, w, h, [opening]);
  const sunset = await measure(
    s,
    w,
    h,
    Array.from({ length: 120 }, (_, i) => view({ hour: 18.5 + (2 * i) / 119 })),
  );
  const edits = await measure(
    s,
    w,
    h,
    Array.from({ length: 16 }, (_, i) => view({ tint: 0.6 + i / 16, haze: i / 8 })),
  );
  const sweep = (strength) => Array.from({ length: 24 }, (_, i) => view({ hour: 18.6 + i / 30, haze: strength }));
  const clear = await measure(s, w, h, sweep(0));
  const haze = await measure(s, w, h, sweep(1));
  const turn = await measure(
    s,
    w,
    h,
    Array.from({ length: 24 }, (_, i) => view({ yaw: i === 0 ? 1 : (i + 1) * 15 })),
  );
  const ridge = await measure(s, w, h, [view({ ridge: 1.35 }), opening]);
  const initial = s.stats.submissions;
  const start = performance.now();
  for (let i = 0; i < 12; i++) check(!s.draw(opening, w, h), 'Duplicate draw');
  await new Promise((r) => setTimeout(r, 250));
  const idle = { ms: performance.now() - start, submissions: s.stats.submissions - initial };
  if (s.stats.hits)
    check(
      cold.prepares === 1 &&
        !sunset.prepares &&
        !edits.prepares &&
        !clear.prepares &&
        !haze.prepares &&
        turn.prepares === 24 &&
        ridge.prepares === 2,
      'Invalid hits reuse',
    );
  return {
    cold,
    sunset,
    edits,
    clear,
    haze,
    turn,
    ridge,
    idle,
    stats: structuredClone(s.stats),
    expressionStats: [...s.model.stats()],
  };
}

function ownerMap(parent, s) {
  const values = s.model.hits();
  return parent.offscreen(s.model.coverageCode(), values, s.stats.hits ? { hits: s.model.hitsCode(), values } : null);
}

async function compareFrames(parent, pair) {
  const [direct, retained] = pair;
  const w = 352,
    h = 432;
  const results = [];
  const maps = [];
  try {
    for (const s of pair) maps.push(await ownerMap(parent, s));
    for (const v of [
      opening,
      view({ fov: 18, pitch: 1.5 }),
      view({ fov: 9.5, pitch: 4.6, yaw: -2 }),
      view({ fov: 9.5, pitch: 0, yaw: 8 }),
      view({ yaw: 360 }),
    ]) {
      const rgb = [],
        tags = [];
      for (const [i, s] of pair.entries()) {
        const frame = s.prepare(v, w, h);
        rgb.push(await s.target.pixels(frame, w, h));
        const hits = s.model.hits();
        maps[i].setHits?.(hits);
        tags.push(await maps[i].pixels(hits, w, h));
      }
      let maxEdge = 0,
        maxInterior = 0,
        coverageErrors = 0,
        mixed = 0,
        scalarMax = 0;
      for (let i = 0; i < rgb[0].length; i += 4) {
        const edge = tags[0][i] !== tags[0][i + 1];
        if (edge) mixed++;
        if (tags[0][i] !== tags[1][i] || tags[0][i + 1] !== tags[1][i + 1]) coverageErrors++;
        for (let j = i; j < i + 3; j++) {
          const e = Math.abs(rgb[0][j] - rgb[1][j]);
          if (edge) maxEdge = Math.max(maxEdge, e);
          else maxInterior = Math.max(maxInterior, e);
        }
      }
      for (let i = 0; i < 96; i++) {
        const x = (i * 83 + 7) % w,
          y = (i * 53 + 5) % h;
        const probe = direct.probe(x, y);
        for (let j = 0; j < 3; j++)
          scalarMax = Math.max(scalarMax, Math.abs(probe.rgb[j] - rgb[0][4 * (w * y + x) + j]));
      }
      if (v.yaw === 360) {
        const reset = await retained.target.pixels(retained.prepare(opening, w, h), w, h);
        check(
          reset.every((x, i) => x === rgb[0][i]),
          'Full turn failed',
        );
      }
      results.push({ w, h, v, mixed, coverageErrors, maxEdge, maxInterior, scalarMax });
    }
    return results;
  } finally {
    for (const m of maps) m.destroy();
  }
}

async function offscreenSun(s) {
  // Sun bearings near 300° remain outside the 266° view at both moments.
  const w = 352,
    h = 432;
  const points = [
    [176, 200],
    [176, 375],
  ];
  const sample = (hour) => s.target.compare(s.prepare(view({ yaw: -35, pitch: 2, fov: 18, hour }), w, h), w, h, points);
  const before = await sample(19);
  const initial = builds(s);
  const after = await sample(20);
  const owners = points.map(([x, y]) => s.probe(x, y).owner);
  const prepares = since(s, initial);
  check(
    owners.join() === 'Land,Sea' && !prepares && before.every((p, i) => p.some((c, j) => c !== after[i][j])),
    'Offscreen relight failed',
  );
  return { owners, before, after, prepares };
}

export async function compare(parent, canvas) {
  const { width: w, height: h } = canvas;
  const fixture = await fixtures(parent);
  const pair = [],
    runs = [];
  try {
    for (const retained of [false, true]) {
      const start = performance.now();
      const s = await createCoast(canvas, null, retained, parent);
      pair.push(s);
      const setupMs = performance.now() - start;
      const before = s.model.stats()[6];
      const hit = s.model.locate(new Float32Array([513, 513, 0, 0, 38, 1]), 256.5, 256.5);
      check(hit === -650 && before === s.model.stats()[6], 'Independent geometry request failed');
      runs.push({ setupMs, hit, ...(await performanceRun(s, w, h)) });
    }
    const frames = await compareFrames(parent, pair);
    const offscreen = await offscreenSun(pair[1]);
    const [direct, retained] = runs;
    const method = parent.timestamp ? 'GPU' : 'Queue completion';
    const line = ({ sunset: { draw } }) => [draw.medianMs, draw.p95Ms].map((n) => n.toFixed(3)).join(' / ');
    const errors = frames.reduce((n, f) => n + f.coverageErrors, 0);
    const worst = Math.max(...frames.map((f) => Math.max(f.maxEdge, f.maxInterior)));
    const summary = [
      `${w} × ${h} · ${method} median / p95 ms`,
      `Direct ${line(direct)}`,
      `Retained ${line(retained)}`,
      `120 frames · ${retained.sunset.prepares ?? 'n/a'} rebuilds`,
      `${(retained.stats.hits.activeBytes / 1048576).toFixed(2)} MiB retained`,
      `${frames[0].w} × ${frames[0].h} · ${errors} coverage errors`,
      `Max colour difference ${worst}`,
    ].join('\n');
    return { summary, w, h, method, browser: navigator.userAgent, fixture, direct, retained, frames, offscreen };
  } finally {
    for (const s of pair) s.destroy();
  }
}
