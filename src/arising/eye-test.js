import { boundedPitch, project } from './lens.js';
import { message } from './messages.js';

const w = 320,
  h = 200;
function check(ok, text) {
  if (!ok) throw new Error(text);
}
function owners(hits) {
  return Uint8Array.from({ length: hits.length / 4 }, (_, i) => (hits[4 * i] < 0 ? 1 : hits[4 * i] > 0 ? 2 : 0));
}
function distribution(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return {
    medianMs: (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
    samples: sorted.length,
  };
}
async function frame(runtime, v) {
  const rgba = await runtime.target.pixels(runtime.prepare(v, w, h), w, h);
  const hits = await runtime.target.readHits();
  return { rgba, hits, owners: owners(hits) };
}
async function timed(runtime, count, patch, samples = { host: [], gpu: [] }) {
  const { target } = runtime;
  if (target.timestamp) target.startTiming(count);
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    check(runtime.draw({ ...runtime.opening, ...patch(i) }), 'Missing benchmark frame');
    samples.host.push(performance.now() - start);
    if (i % 3 === 2) await runtime.idle();
  }
  await runtime.idle();
  if (target.timestamp) samples.gpu.push(...(await target.finishTiming()));
  return { host: distribution(samples.host), gpu: target.timestamp ? distribution(samples.gpu) : null };
}

// At 0.25° per pixel, crossing north by 8° and tilting up 4° should
// translate all terrain silhouettes left 32 pixels and down 16 pixels.
async function checkTranslation(runtime, view) {
  const start = { ...view, lens: 'canvas', fov: 80, yaw: 356, pitch: 6, hour: 10 };
  const a = await frame(runtime, start);
  const b = await frame(runtime, { ...start, yaw: 4, pitch: 10 });
  let changed = 0;
  for (let y = 0; y < 184; y++)
    for (let x = 32; x < 320; x++) {
      if (a.owners[y * 320 + x] !== b.owners[(y + 16) * 320 + x - 32]) changed++;
    }
  return { pixels: 288 * 184, changed };
}

const BUDGET_S = 30;
const FRAMES = 20;
const WARM = 6;
// a row with the blades off is compared with others, so the GPU must run at one speed for all of them: waiting for each
// frame let its clock fall, the lighter the row the lower (2026-12-24: one picture read 0.95 and 2.20 ms). Its frames are
// all queued at once, and the row is the whole span over their number; a first lot, not counted, brings the clock up.
// Every row but the reference is measured with the blades off, so the picture's own cost shows. The switches are values
// in one table (true = as normal), compiled out, never branched on: grassCode (all the Eye's grass, wind and waves left
// out of the picture: the kernel's nearest to the picture before the grass). The hits pass marches the bare ground (no
// raised grass layer), so it has no switch. The reference row has the blades on, for their listing.
// The layers are switched by leaving one's draws out.
const LAYERS = [
  'water',
  'plants',
  'rocks',
  'stones',
  'clouds',
  'airborne',
  'people',
  'seed',
  'breathing',
  'falling',
  'night',
  'within',
  'becoming',
  'attending',
  'bell',
  'attention',
  'mist',
  'moons',
  'walking',
  'look',
];
const SWITCHES = ['grassCode', ...LAYERS];
const switched = (blades, off) => ({ blades, ...Object.fromEntries(SWITCHES.map((s) => [s, s !== off])) });
/** everything on, with the blades and without */
const BOTH = [switched(true), switched(false)];
// A phone slows down as it warms, within the run (2026-12-24: one picture read 23.0 ms and, 16 s on, 32.8): each switch's
// row has a row with everything on right before and right after it, and is compared with those two alone.
const ROWS = [...BOTH, ...SWITCHES.flatMap((off) => [switched(false, off), switched(false)]), switched(true)];
// `rows` are the switches measured in a view. The zoom view is a far hill at fov 5 (a phone's Frame Pressure
// ring went purple there): the blades' listing is bounded by the screen, so the frame's blades follow its pixels.
const VIEWS = [
  {
    name: 'pan+tilt, perspective 78°',
    lens: 'perspective',
    rows: ROWS,
    patch: (i) => ({ fov: 78, yaw: 8 + i, pitch: 4 + 0.6 * i }),
  },
  {
    name: 'pan+tilt, canvas 78°',
    lens: 'canvas',
    rows: BOTH.slice(0, 1),
    patch: (i) => ({ fov: 78, yaw: 8 + i, pitch: 4 + 0.6 * i }),
  },
  {
    name: 'zoom on far hill, perspective 5°',
    lens: 'perspective',
    rows: BOTH,
    patch: (i) => ({ fov: 5, yaw: 74.21656816885464 + 0.02 * i, pitch: 8.980723932513198 }),
  },
  // Shawn's phone report: staring at the Sun (no ground on screen) and down at his feet were both heavy
  {
    name: 'sun (pitch 61)',
    lens: 'perspective',
    rows: BOTH,
    patch: (i) => ({ fov: 57, yaw: 114.72508131138646 + 0.02 * i, pitch: 61.15264020640577 }),
  },
  {
    name: 'feet (pitch -80)',
    lens: 'perspective',
    rows: BOTH,
    patch: (i) => ({ fov: 57, yaw: 9 + 0.02 * i, pitch: -80 }),
  },
];

const label = (row) =>
  [row.blades ? 'blades' : '-blades', ...SWITCHES.filter((name) => !row[name]).map((name) => `-${name}`)].join('·');
function percentile(values, p) {
  if (values.includes(null)) return null; // not measured on this build: n/a, never a made-up 0
  const sorted = values.toSorted((a, b) => a - b);
  if (p === 0.5) return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
}
const ms = (n) => (n === null || n === undefined ? 'n/a' : n.toFixed(2));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

function apply(runtime, row) {
  runtime.target.showBlades(row.blades);
  runtime.showPicture(row.grassCode);
  runtime.target.leaveOut(LAYERS.find((name) => !row[name]) ?? null);
}

/** A row's cost with the GPU kept busy: WARM frames, then FRAMES frames queued at once and timed as one span. */
async function load(runtime, patch) {
  const { target } = runtime;
  let cpu = 0;
  let span = null;
  for (const [lot, frames] of [WARM, FRAMES].entries()) {
    if (target.timestamp) target.startTiming(frames);
    const start = performance.now();
    for (let i = 0; i < frames; i++)
      if (!runtime.draw({ ...runtime.opening, ...patch(i + 0.01 * lot) })) throw new Error('Missing benchmark frame');
    cpu = (performance.now() - start) / frames;
    if (target.timestamp) {
      const { parts } = await target.finishTiming();
      span = (parts.at(-1).end - parts[0].start) / frames;
    } else {
      await runtime.idle();
      span = (performance.now() - start) / frames;
    }
    await nextFrame();
  }
  return { n: FRAMES, gpu: target.timestamp ? { median: span } : null, cpu, interval: span };
}

/** One timed segment: a warm draw, then FRAMES frames, each drawn, waited for, and shown (one animation frame). */
async function segment(runtime, patch) {
  const { target } = runtime;
  const draw = (i) => {
    if (!runtime.draw({ ...runtime.opening, ...patch(i) })) throw new Error('Missing benchmark frame');
  };
  draw(-1);
  await runtime.idle();
  if (target.timestamp) target.startTiming(FRAMES);
  const host = [],
    listing = [],
    writing = [],
    interval = [];
  let last = null;
  for (let i = 0; i < FRAMES; i++) {
    const start = performance.now();
    draw(i);
    host.push(performance.now() - start);
    listing.push(target.bladeStats?.listMs ?? null);
    writing.push(target.bladeStats?.writeMs ?? null);
    if (last !== null) interval.push(start - last);
    last = start;
    await runtime.idle();
    await nextFrame();
  }
  const measured = target.timestamp ? await target.finishTiming() : null;
  const gpu = measured?.parts.map(({ start, end }) => end - start);
  const parts = (name) =>
    percentile(
      measured.parts.map((part) => part[name]),
      0.5,
    );
  return {
    n: FRAMES,
    gpu: gpu && {
      median: percentile(gpu, 0.5),
      p10: percentile(gpu, 0.1),
      p90: percentile(gpu, 0.9),
      p95: percentile(gpu, 0.95),
      hits: parts('hits'),
      picture: parts('picture'),
    },
    cpu: percentile(host, 0.5),
    listMs: percentile(listing, 0.5),
    writeMs: percentile(writing, 0.5),
    interval: percentile(interval, 0.5),
  };
}

/**
 * The other drawing order (depth.js, createMask: what is solid first, the land only where it shows) against the page's: its
 * cost with everything on, and its picture. It becomes the page's own once a phone shows the two alike: a first form of it
 * left land black there and nowhere else (307ed21b).
 */
async function orders(runtime, view) {
  const { target } = runtime;
  const full = (patch) => ({ ...view, lens: 'perspective', hour: 10, ...patch });
  const spans = [[], []];
  let differ = 0;
  let black = 0;
  let pixels = 0;
  const { held } = runtime.windClock;
  try {
    for (const on of [false, true, false, true]) {
      await target.coverFirst(on);
      const { interval } = await load(runtime, (i) => full({ fov: 78, yaw: 8 + 15 * i, pitch: 0 }));
      spans[Number(on)].push(interval);
    }
    runtime.windClock.held = 20; // (one moment for both pictures: the grass moves)
    for (const patch of [
      { fov: 78, yaw: 0, pitch: 0 },
      { fov: 57, yaw: 9, pitch: -80 },
      { fov: 40, yaw: 200, pitch: -8 },
      { fov: 5, yaw: 74, pitch: 9 },
    ]) {
      const shown = [];
      for (const on of [false, true]) {
        await target.coverFirst(on);
        shown.push(await target.pixels(runtime.prepare(full(patch), w, h), w, h));
      }
      const [one, two] = shown;
      for (let i = 0; i < one.length; i += 4) {
        const most = (rgba) => Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
        if ([0, 1, 2].some((c) => Math.abs(one[i + c] - two[i + c]) > 8)) differ++;
        if (most(two) < 4 && most(one) >= 12) black++;
        pixels++;
      }
    }
  } finally {
    runtime.windClock.held = held;
    await target.coverFirst(false);
  }
  const [land, solid] = spans.map((all) => Math.min(...all));
  return `Solid things first, land where it shows · ${ms(solid)} ms, the page's order ${ms(land)} · of ${pixels} pixels ${differ} differ, ${black} turned black`;
}

/** @param {{signal?: AbortSignal, progress?: (row: number, rows: number) => void}} [run] */
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the benchmark reads as one run
export async function measure(runtime, canvas, view, run = {}) {
  const { signal, progress = () => {} } = run;
  const { stats } = runtime;
  const { revision } = stats;
  const buildsBefore = stats.pipelineBuilds;
  const { width, height } = canvas;
  const started = performance.now();
  const seconds = () => (performance.now() - started) / 1000;
  // every picture the rows need is built here, before the first timed row (the terrain and the device are shared)
  const built = performance.now();
  const wanted = new Set(ROWS.map((row) => row.grassCode));
  for (const grass of wanted) await runtime.buildPicture(grass);
  const pipelineBuilds = stats.pipelineBuilds;
  message(
    `Built ${wanted.size - 1} extra pictures, ${pipelineBuilds - buildsBefore} pipelines (switches compiled out) in ${((performance.now() - built) / 1000).toFixed(1)} s, before the first timed row`,
  );
  const lines0 = runtime.pictureLines();
  message(
    `Picture WGSL lines: ${lines0.shipped} shipped, ${lines0.noGrass} with no grass code (blades' shader ${lines0.blades})`,
  );
  const total = VIEWS.reduce((n, v) => n + v.rows.length, 0) + 2;
  const results = [];
  let stopped = null;
  try {
    for (const [v, { lens, rows }] of VIEWS.entries()) {
      for (const row of rows) {
        if (stopped !== null) break;
        if (signal?.aborted) {
          stopped = results.length + 1;
          break;
        }
        progress(results.length + 1, total);
        apply(runtime, row);
        const patch = (i) => ({ ...view, lens, ...VIEWS[v].patch(i), hour: 10 });
        const result = {
          ...(await (row.blades ? segment : load)(runtime, patch)),
          ...{ row, view: v, at: seconds() },
        };
        result.drawn = { ...runtime.target.bladeStats };
        results.push(result);
        const g = result.gpu;
        if (row.blades)
          message(
            `CPU split · ${VIEWS[v].name}: listing ${ms(result.listMs)} + buffer writes ${ms(result.writeMs)} + rest ${ms(result.listMs === null || result.writeMs === null ? null : result.cpu - result.listMs - result.writeMs)} = ${ms(result.cpu)} ms`,
          );
        const spread =
          g && row.blades
            ? ` (median; p10 ${ms(g.p10)}, p90 ${ms(g.p90)}, p95 ${ms(g.p95)}) = hits ${ms(g.hits)} + picture ${ms(g.picture)}`
            : ' (the span of all, queued at once, over their number)';
        message(
          `${label(row)} · ${VIEWS[v].name} · n ${result.n} · GPU ${ms(g?.median)} ms${spread} · CPU ${ms(result.cpu)} ms · frame ${ms(result.interval)} ms · ${result.at.toFixed(1)} s`,
        );
      }
    }
  } finally {
    runtime.target.showBlades(true);
    runtime.showPicture(true);
    runtime.target.leaveOut(null);
  }
  const lines = [
    `${width} × ${height} · GPU ms a frame by switch, blades off, ${FRAMES} frames queued at once, each switch against the rows beside it; blades on, the median of ${FRAMES} waited for`,
  ];
  // each switch's cost: (all on, the mean of the rows beside it) - (that one off)
  const costs = [];
  const metric = {
    total: (r) => r.gpu?.median ?? r.interval,
    hits: (r) => r.gpu?.hits ?? null,
    picture: (r) => r.gpu?.picture ?? null,
  };
  for (const [v, { name }] of VIEWS.entries()) {
    const of = (test) => results.filter((r) => r.view === v && !r.row.blades && test(r.row));
    const mean = (rs, get) => {
      const values = rs.map(get).filter((x) => x !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    const show = (rs) =>
      Object.keys(metric)
        .filter((k) => mean(rs, metric[k]) !== null)
        .map((k) => `${k} ${ms(mean(rs, metric[k]))}`)
        .join(' · ');
    const allOn = of((row) => SWITCHES.every((s) => row[s]));
    if (allOn.length) lines.push(`${name} · picture all on · ${show(allOn)}`);
    // one flat list, the dearest first
    const measured = SWITCHES.flatMap((s) => {
      const at = results.findIndex((r) => r.view === v && !r.row[s]);
      if (at < 0) return [];
      const beside = [results[at - 1], results[at + 1]].filter((r) => r?.view === v && allOn.includes(r));
      const on = mean(beside, metric.total);
      return [{ s, on, cost: on - metric.total(results[at]) }];
    }).toSorted((a, b) => b.cost - a.cost);
    for (const { s, on, cost } of measured) {
      costs.push({ view: name, switch: s, ms: cost });
      lines.push(`${name} · ${s} · costs ${ms(cost)} of ${ms(on)} ms`);
    }
    const ref = results.filter((r) => r.view === v && r.row.blades);
    lines.push(`${name} · blades on (reference) · ${show(ref)}`);
  }
  for (const line of lines.slice(1)) message(line);
  // what the blades are: counted by the draw, for the last frame of the first blades-on row
  const count = (n) => n.toLocaleString('en-US');
  const everything = results.find((r) => r.view === 0 && r.row.blades);
  const zoom = results.find((r) => r.view === 2 && r.row.blades);
  if (zoom?.drawn)
    message(
      `Zoom on far hill, blades on: ${count(zoom.drawn.instances)} block instances, ${count(zoom.drawn.blades)} blades listed, ${count(zoom.drawn.vertices)} vertices if all stood`,
    );
  for (const [v, { name }] of VIEWS.entries()) {
    if (v < 3) continue;
    const on = results.find((r) => r.view === v && r.row.blades);
    // the viewer draws a frame on each animation frame while `moving` says the wind has something to move in the view
    const shown = { ...view, lens: VIEWS[v].lens, ...VIEWS[v].patch(0), hour: 10 };
    let still = 0;
    for (const end = performance.now() + 1000; performance.now() < end; await nextFrame())
      if (runtime.moving?.(shown)) still++;
    message(`${name}: frames the viewer would draw while the view is held still for 1 s: ${still}`);
    if (on?.drawn)
      message(
        `${name}, blades on: ${count(on.drawn.instances)} cell instances, ${count(on.drawn.blades)} blades listed, ${count(on.drawn.vertices)} vertices if all stood`,
      );
  }
  if (everything?.drawn)
    message(
      `Blades all on: ${count(everything.drawn.instances)} cell instances in ${everything.drawn.rings} rings, ${count(everything.drawn.blades)} blades listed, ${count(everything.drawn.vertices)} vertices (${count(everything.drawn.vertices / 3)} triangles) if all stood; 3 to 15 vertices a blade by ring. Share of pixels covered: not measured (it needs a coverage pass).\n${everything.drawn.report.map((line) => `Blades ${line}`).join('\n')}`,
    );
  let light = null,
    rebuilds = 0;
  const order = stopped === null ? await orders(runtime, view) : 'Drawing orders not compared (stopped)';
  message(order);
  // only the rows that wait for each frame
  const intervals = results.filter((r) => r.row.blades).map((r) => r.interval);
  if (stopped === null) {
    progress(total - 1, total);
    runtime.draw(view);
    await runtime.idle();
    const before = stats.hits.builds;
    const builtByNow = stats.pipelineBuilds;
    light = await timed(runtime, 24, (i) => ({ ...view, hour: (view.hour + i + 0.5) % 24 }));
    rebuilds = stats.hits.builds - before;
    if (stats.revision !== revision || stats.pipelineBuilds !== builtByNow || rebuilds)
      throw new Error('Unexpected rebuild');
    message(
      `24 h relight · ${light.gpu ? `${ms(light.gpu.medianMs)} / ${ms(light.gpu.p95Ms)} ms GPU median / p95` : 'GPU n/a'} · 0 terrain or pipeline rebuilds`,
    );
    progress(total, total);
  }
  let probes = 0,
    ownerErrors = 0,
    maxPixelError = 0,
    maxChannel = 0,
    translation = null;
  let probeNote = 'Correctness probes not run (stopped)';
  if (stopped === null && seconds() >= BUDGET_S * 0.8) {
    probeNote = `Correctness probes skipped: ${seconds().toFixed(1)} s of the ${BUDGET_S} s budget were already used`;
    message(`${probeNote}.`);
  } else if (stopped === null) {
    // the CPU probes know the picture and its mean, not what is drawn over it: compare without the blades,
    // the layers and the ground's detail
    runtime.target.showBlades(false);
    runtime.target.showLayers(false);
    runtime.model.setDetail(false);
    try {
      for (const lens of ['perspective', 'canvas']) {
        for (const [fov, pitch] of [
          [50, 8],
          [78, -20],
          [120, 53],
        ]) {
          const v = { ...view, lens, fov, pitch, yaw: 9 };
          v.pitch = boundedPitch(v, 320, 200);
          const image = await frame(runtime, v);
          for (let y = 1; y < 200; y += 22)
            for (let x = 1; x < 320; x += 29) {
              const p = runtime.probe(x, y);
              const pixel = project(v, p.ray, 320, 200);
              if (!pixel) throw new Error('Ray behind Eye');
              maxPixelError = Math.max(maxPixelError, Math.hypot(pixel[0] - x - 0.5, pixel[1] - y - 0.5));
              const i = y * 320 + x;
              if (p.owner !== ['Sky', 'Land', 'Sea'][image.owners[i]]) ownerErrors++;
              for (let j = 0; j < 3; j++) maxChannel = Math.max(maxChannel, Math.abs(p.rgb[j] - image.rgba[4 * i + j]));
              probes++;
            }
        }
      }
    } finally {
      runtime.target.showBlades(true);
      runtime.target.showLayers(true);
      runtime.model.setDetail(true);
    }
    translation = await checkTranslation(runtime, view);
    probeNote = `320 × 200 · ${probes} probes · ${ownerErrors} owner errors · canvas shift ${translation.changed} owner changes · projection error ≤ ${Math.ceil(maxPixelError * 1000) / 1000} px · max colour difference ${maxChannel} (blades, layers and the ground's detail left out)`;
  }
  const took = seconds();
  const over = took > BUDGET_S;
  if (stopped !== null)
    message(`Benchmark stopped at row ${stopped} of ${total}${signal?.reason ? ` (${signal.reason})` : ''}`);
  if (intervals.length && percentile(intervals, 0.5) >= 30)
    message(
      `Frame interval median ${ms(percentile(intervals, 0.5))} ms (30 ms or more): the phone may be in Low Power Mode (a 30 fps cap), or its frames take over 30 ms; either way these are not 60 fps numbers.`,
    );
  const loaded = results.filter((r) => r.gpu && r.row.blades);
  if (loaded.length && intervals.length) {
    const gpu = percentile(
      loaded.map((r) => r.gpu.median),
      0.5,
    );
    const every = percentile(intervals, 0.5);
    if (every > 2 * gpu)
      message(
        `GPU lightly loaded (${ms(gpu)} ms of a ${ms(every)} ms frame): its clock may drop; the phone's numbers are the measure`,
      );
  }
  const time = `${took.toFixed(1)} s${over ? ` · over the ${BUDGET_S} s budget` : ''}`;
  message(`Eye benchmark took ${time}`);
  const summary = [
    ...lines,
    light
      ? `24 h relight · ${light.gpu ? ms(light.gpu.medianMs) : 'n/a'} ms · 0 terrain or pipeline rebuilds`
      : '24 h relight · not run',
    order,
    probeNote,
    stopped !== null ? `Stopped at row ${stopped} of ${total} · ${time}` : `Took ${time}`,
  ].join('\n');
  return { summary, results, costs, seconds: took, over, stopped, light, translation, probes, ownerErrors, rebuilds };
}
