import { boundedTilt, project } from './lens.js';
import { message } from './messages.js';
import { measureMoved } from './moved-test.js';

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
async function frame(runtime, v, signal) {
  signal?.throwIfAborted();
  const rgba = await runtime.target.pixels(runtime.prepare(v, w, h), w, h);
  signal?.throwIfAborted();
  const hits = await runtime.target.readHits();
  signal?.throwIfAborted();
  return { rgba, hits, owners: owners(hits) };
}
async function timed(runtime, count, patch, { signal, sample }) {
  const { target } = runtime;
  const host = [];
  signal?.throwIfAborted();
  if (target.timestamp) target.startTiming(count);
  try {
    for (let i = 0; i < count; i++) {
      signal?.throwIfAborted();
      const start = performance.now();
      drawn(runtime, patch(i));
      host.push(performance.now() - start);
      if (i % 3 === 2) await runtime.idle();
    }
    signal?.throwIfAborted();
    await runtime.idle();
    signal?.throwIfAborted();
    const gpu = target.timestamp ? await target.finishTiming() : null;
    signal?.throwIfAborted();
    sample?.(0, host.at(-1));
    if (gpu) sample?.(1, gpu.at(-1));
    return { host: distribution(host), gpu: gpu ? distribution(gpu) : null };
  } finally {
    target.cancelTiming();
  }
}

// At 0.25° per pixel, crossing north by 8° and tilting up 4° should
// translate all terrain silhouettes left 32 pixels and down 16 pixels.
async function checkTranslation(runtime, view, signal) {
  const start = { ...view, lens: 'canvas', fov: 80, pan: 356, tilt: 6, hour: 10 };
  const a = await frame(runtime, start, signal);
  const b = await frame(runtime, { ...start, pan: 4, tilt: 10 }, signal);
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
/** a slow phone's rows would take minutes: each has as many frames as fit in so many ms, and 2 at the least */
const ROW_MS = 500;
const framesIn = (/** @type {number} */ first) => Math.min(FRAMES, Math.max(2, Math.round(ROW_MS / first)));
// a row with the blades off is compared with others, so the GPU must run at one speed for all of them: waiting for each
// frame let its clock fall, the lighter the row the lower (2026-12-24: one picture read 0.95 and 2.20 ms). Its frames are
// all queued at once, and the row is the whole span over their number; a first lot, not counted, brings the clock up.
// Every row but the reference is measured with the blades off, so the picture's own cost shows. The switches are values
// in one table (true = as normal), compiled out, never branched on: grassCode (all the Eye's grass and its wind left
// out of the picture: the kernel's nearest to the picture before the grass). The hits pass marches the bare ground (no
// raised grass layer), so it has no switch. The reference row has the blades on, for their listing.
// The layers are switched by leaving one's draws out.
// Only what draws in the view they are timed in has a row: the others read 0 there (2026-12-24, the phone: 0.24 ms or
// less) and took the run past its budget.
const LAYERS = ['water', 'plants', 'rocks', 'stones', 'clouds', 'people'];
// `detail`: the ground's own detail (off: its means alone). `standing`: every layer, and all shadows. `finding`: how far the
// land is at each pixel (off: the view is held still, so that it is not found again). `pixels`: off, a quarter of them.
const WHOLE = ['detail', 'standing', 'finding', 'pixels'];
const SWITCHES = ['grassCode', ...WHOLE, ...LAYERS];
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
    patch: (i) => ({ fov: 78, pan: 8 + i, tilt: 4 + 0.6 * i }),
  },
  {
    name: 'pan+tilt, canvas 78°',
    lens: 'canvas',
    rows: BOTH.slice(0, 1),
    patch: (i) => ({ fov: 78, pan: 8 + i, tilt: 4 + 0.6 * i }),
  },
  {
    name: 'zoom on far hill, perspective 5°',
    lens: 'perspective',
    rows: BOTH,
    patch: (i) => ({ fov: 5, pan: 74.21656816885464 + 0.02 * i, tilt: 8.980723932513198 }),
  },
  // Shawn's phone report: staring at the Sun (no ground on screen) and down at his feet were both heavy
  {
    name: 'sun (tilt 61)',
    lens: 'perspective',
    rows: BOTH,
    patch: (i) => ({ fov: 57, pan: 114.72508131138646 + 0.02 * i, tilt: 61.15264020640577 }),
  },
  {
    name: 'feet (tilt -80)',
    lens: 'perspective',
    rows: BOTH,
    patch: (i) => ({ fov: 57, pan: 9 + 0.02 * i, tilt: -80 }),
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
function nextFrame(signal) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const request = requestAnimationFrame(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    });
    const stop = () => {
      cancelAnimationFrame(request);
      reject(signal.reason);
    };
    signal?.addEventListener('abort', stop, { once: true });
  });
}

function apply(runtime, row) {
  runtime.target.showBlades(row.blades);
  runtime.showPicture(row.grassCode);
  runtime.model.setDetail(row.detail);
  runtime.target.showLayers(row.standing);
  if (row.standing) runtime.target.leaveOut(LAYERS.find((name) => !row[name]) ?? null);
}
/** the canvas at its own size, or at half of it each way @param {HTMLCanvasElement} canvas @param {number[]} size */
function sized(canvas, [width, height], whole) {
  [canvas.width, canvas.height] = whole ? [width, height] : [Math.round(width / 2), Math.round(height / 2)];
}

/** Draws a frame, also one that is as the last was: where the view is held only the clock tells two apart, and Safari's
 * moves once a millisecond. */
function drawn(runtime, view) {
  runtime.target.redraw();
  // (its rows are switches of the grass and of what stands on the land, which Painted draws none of)
  check(runtime.draw({ ...runtime.opening, look: 'realistic', ...view }), 'Missing benchmark frame');
}

/** What one frame takes, waited for, ms. */
async function once(runtime, patch, signal) {
  const start = performance.now();
  drawn(runtime, patch(0.005));
  await runtime.idle();
  signal?.throwIfAborted();
  return performance.now() - start;
}
/** A row's cost with the GPU kept busy: WARM frames, then FRAMES frames queued at once and timed as one span; fewer, where
 * they are slow. */
async function load(runtime, patch, { signal, sample }) {
  const { target } = runtime;
  let cpu = 0;
  let span = null;
  const many = framesIn(await once(runtime, patch, signal));
  for (const [lot, frames] of [Math.min(WARM, many - 2), many].entries()) {
    if (!frames) continue; // (the one that was waited for has warmed it)
    signal?.throwIfAborted();
    if (target.timestamp) target.startTiming(frames);
    const start = performance.now();
    for (let i = 0; i < frames; i++) drawn(runtime, patch((i * FRAMES) / frames + 0.01 * lot));
    cpu = (performance.now() - start) / frames;
    if (target.timestamp) {
      const measured = await target.finishTiming();
      signal?.throwIfAborted();
      const { parts } = measured;
      sample?.(1, measured.at(-1));
      span = (parts.at(-1).end - parts[0].start) / frames;
    } else {
      await runtime.idle();
      signal?.throwIfAborted();
      span = (performance.now() - start) / frames;
    }
    sample?.(0, cpu);
    await nextFrame(signal);
  }
  return { n: many, gpu: target.timestamp ? { median: span } : null, cpu, interval: span };
}

/** One timed segment: a warm draw, then FRAMES frames, each drawn, waited for, and shown (one animation frame). */
async function segment(runtime, patch, { signal, sample }) {
  const { target } = runtime;
  const many = framesIn(await once(runtime, patch, signal));
  if (target.timestamp) target.startTiming(many);
  const host = [],
    listing = [],
    writing = [],
    interval = [];
  let last = null;
  for (let i = 0; i < many; i++) {
    signal?.throwIfAborted();
    const start = performance.now();
    drawn(runtime, patch((i * FRAMES) / many));
    host.push(performance.now() - start);
    listing.push(target.bladeStats?.listMs ?? null);
    writing.push(target.bladeStats?.writeMs ?? null);
    if (last !== null) interval.push(start - last);
    last = start;
    await runtime.idle();
    await nextFrame(signal);
  }
  signal?.throwIfAborted();
  const measured = target.timestamp ? await target.finishTiming() : null;
  signal?.throwIfAborted();
  sample?.(0, host.at(-1));
  if (measured) sample?.(1, measured.at(-1));
  const gpu = measured?.parts.map(({ start, end }) => end - start);
  const parts = (name) =>
    percentile(
      measured.parts.map((part) => part[name]),
      0.5,
    );
  return {
    n: many,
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

/** @param {{signal?: AbortSignal, sample?: (side: number, ms: number) => void, progress?: (row: number, rows: number) => void}} [run] */
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the benchmark reads as one run
export async function measure(runtime, canvas, view, run = {}) {
  const { signal, progress = () => {} } = run;
  signal?.throwIfAborted();
  const { stats } = runtime;
  const { revision } = stats;
  const { width, height } = canvas;
  const started = performance.now();
  const seconds = () => (performance.now() - started) / 1000;
  const total = VIEWS.reduce((n, v) => n + v.rows.length, 0) + 3;
  // first the kept picture that is only moved, in the view of the first rows: to be set beside `blades` there
  progress(1, total);
  const same = { ...view, lens: VIEWS[0].lens, ...VIEWS[0].patch(FRAMES / 2), hour: 10 };
  /** @type {string[]} */
  const moved = [];
  const kept = await measureMoved(runtime, canvas, same, {
    signal,
    say(line) {
      moved.push(line);
      message(`${VIEWS[0].name} · ${line}`);
    },
  });
  if (kept) {
    // (this device never waits for a whole picture: what one costs, and each switch in it, is no longer what is felt)
    const took = seconds();
    moved.push(`Whole pictures not timed: here the page turns what is kept. Took ${took.toFixed(1)} s`);
    message(moved.at(-1));
    progress(total, total);
    const nothing = { results: [], costs: [], light: null, translation: null, probes: 0, ownerErrors: 0, rebuilds: 0 };
    return { summary: moved.join('\n'), ...nothing, seconds: took, over: took > BUDGET_S, stopped: null };
  }
  const buildsBefore = stats.pipelineBuilds;
  // every picture the rows need is built here, before the first timed row (the terrain and the device are shared)
  const built = performance.now();
  const wanted = new Set(ROWS.map((row) => row.grassCode));
  for (const grass of wanted) {
    await runtime.buildPicture(grass);
    signal?.throwIfAborted();
  }
  const pipelineBuilds = stats.pipelineBuilds;
  message(
    `Built ${wanted.size - 1} extra pictures, ${pipelineBuilds - buildsBefore} pipelines (switches compiled out) in ${((performance.now() - built) / 1000).toFixed(1)} s, before the first timed row`,
  );
  const lines0 = runtime.pictureLines();
  message(
    `Picture WGSL lines: ${lines0.shipped} shipped, ${lines0.noGrass} with no grass code (blades' shader ${lines0.blades})`,
  );
  const results = [];
  try {
    for (const [v, { lens, rows }] of VIEWS.entries()) {
      for (const row of rows) {
        signal?.throwIfAborted();
        progress(results.length + 2, total);
        signal?.throwIfAborted();
        apply(runtime, row);
        sized(canvas, [width, height], row.pixels);
        const patch = (i) => ({ ...view, lens, ...VIEWS[v].patch(row.finding ? i : FRAMES / 2), hour: 10 });
        const result = {
          ...(await (row.blades ? segment : load)(runtime, patch, run)),
          ...{ row, view: v, at: seconds() },
        };
        signal?.throwIfAborted();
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
    runtime.target.cancelTiming();
    runtime.target.showBlades(true);
    runtime.showPicture(true);
    runtime.model.setDetail(true);
    runtime.target.showLayers(true);
    sized(canvas, [width, height], true);
  }
  const lines = [
    `${width} × ${height} · GPU ms a frame by switch, blades off, up to ${FRAMES} frames queued at once, each switch against the rows beside it; blades on, the median of as many waited for`,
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
  const quiet = runtime
    .layerNames()
    .filter((name) => !LAYERS.includes(name))
    .join(', ');
  lines.push(`Not timed (they draw next to nothing in these views): ${quiet}`);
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
    for (const end = performance.now() + 1000; performance.now() < end; await nextFrame(signal)) {
      signal?.throwIfAborted();
      if (runtime.moving?.(shown)) still++;
    }
    signal?.throwIfAborted();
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
  // only the rows that wait for each frame
  const intervals = results.filter((r) => r.row.blades).map((r) => r.interval);
  progress(total - 1, total);
  signal?.throwIfAborted();
  runtime.draw(view);
  await runtime.idle();
  signal?.throwIfAborted();
  const before = stats.hits.builds;
  const builtByNow = stats.pipelineBuilds;
  const hours = intervals.length ? Math.max(4, framesIn(percentile(intervals, 0.5))) : FRAMES;
  const light = await timed(runtime, hours, (i) => ({ ...view, hour: (view.hour + (24 * i) / hours + 0.5) % 24 }), run);
  signal?.throwIfAborted();
  const rebuilds = stats.hits.builds - before;
  if (stats.revision !== revision || stats.pipelineBuilds !== builtByNow || rebuilds)
    throw new Error('Unexpected rebuild');
  message(
    `24 h relight · ${light.gpu ? `${ms(light.gpu.medianMs)} / ${ms(light.gpu.p95Ms)} ms GPU median / p95` : 'GPU n/a'} · 0 terrain or pipeline rebuilds`,
  );
  progress(total, total);
  signal?.throwIfAborted();
  let probes = 0,
    ownerErrors = 0,
    maxPixelError = 0,
    maxChannel = 0,
    translation = null;
  let probeNote;
  if (seconds() >= BUDGET_S * 0.8) {
    probeNote = `Correctness probes skipped: ${seconds().toFixed(1)} s of the ${BUDGET_S} s budget were already used`;
    message(`${probeNote}.`);
  } else {
    // the CPU probes know the picture and its mean, not what is drawn over it: compare without the blades,
    // the layers and the ground's detail
    runtime.target.showBlades(false);
    runtime.target.showLayers(false);
    runtime.model.setDetail(false);
    try {
      for (const lens of ['perspective', 'canvas']) {
        for (const [fov, tilt] of [
          [50, 8],
          [78, -20],
          [120, 53],
        ]) {
          const v = { ...view, lens, fov, tilt, pan: 9 };
          v.tilt = boundedTilt(v, 320, 200);
          const image = await frame(runtime, v, signal);
          signal?.throwIfAborted();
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
    translation = await checkTranslation(runtime, view, signal);
    signal?.throwIfAborted();
    probeNote = `320 × 200 · ${probes} probes · ${ownerErrors} owner errors · canvas shift ${translation.changed} owner changes · projection error ≤ ${Math.ceil(maxPixelError * 1000) / 1000} px · max colour difference ${maxChannel} (blades, layers and the ground's detail left out)`;
  }
  const took = seconds();
  const over = took > BUDGET_S;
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
    ...moved,
    ...lines,
    `24 h relight · ${light.gpu ? ms(light.gpu.medianMs) : 'n/a'} ms · 0 terrain or pipeline rebuilds`,
    probeNote,
    `Took ${time}`,
  ].join('\n');
  return {
    summary,
    results,
    costs,
    seconds: took,
    over,
    stopped: null,
    light,
    translation,
    probes,
    ownerErrors,
    rebuilds,
  };
}
