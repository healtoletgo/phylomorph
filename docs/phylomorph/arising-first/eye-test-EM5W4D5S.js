import {
  boundedTilt,
  project
} from "./chunk-76DNJUL3.js";
import {
  message
} from "./chunk-4IKX3TAF.js";

// src/arising/eye-test.js
var w = 320;
var h = 200;
function check(ok, text) {
  if (!ok) throw new Error(text);
}
function owners(hits) {
  return Uint8Array.from({ length: hits.length / 4 }, (_, i) => hits[4 * i] < 0 ? 1 : hits[4 * i] > 0 ? 2 : 0);
}
function distribution(times) {
  const sorted = times.toSorted((a, b) => a - b);
  return {
    medianMs: (sorted[sorted.length - 1 >> 1] + sorted[sorted.length >> 1]) / 2,
    p95Ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
    samples: sorted.length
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
      check(runtime.draw({ ...runtime.opening, ...patch(i) }), "Missing benchmark frame");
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
async function checkTranslation(runtime, view, signal) {
  const start = { ...view, lens: "canvas", fov: 80, pan: 356, tilt: 6, hour: 10 };
  const a = await frame(runtime, start, signal);
  const b = await frame(runtime, { ...start, pan: 4, tilt: 10 }, signal);
  let changed = 0;
  for (let y = 0; y < 184; y++)
    for (let x = 32; x < 320; x++) {
      if (a.owners[y * 320 + x] !== b.owners[(y + 16) * 320 + x - 32]) changed++;
    }
  return { pixels: 288 * 184, changed };
}
var BUDGET_S = 30;
var FRAMES = 20;
var WARM = 6;
var LAYERS = ["water", "plants", "rocks", "stones", "clouds", "people"];
var SWITCHES = ["grassCode", ...LAYERS];
var switched = (blades, off) => ({ blades, ...Object.fromEntries(SWITCHES.map((s) => [s, s !== off])) });
var BOTH = [switched(true), switched(false)];
var ROWS = [...BOTH, ...SWITCHES.flatMap((off) => [switched(false, off), switched(false)]), switched(true)];
var VIEWS = [
  {
    name: "pan+tilt, perspective 78\xB0",
    lens: "perspective",
    rows: ROWS,
    patch: (i) => ({ fov: 78, pan: 8 + i, tilt: 4 + 0.6 * i })
  },
  {
    name: "pan+tilt, canvas 78\xB0",
    lens: "canvas",
    rows: BOTH.slice(0, 1),
    patch: (i) => ({ fov: 78, pan: 8 + i, tilt: 4 + 0.6 * i })
  },
  {
    name: "zoom on far hill, perspective 5\xB0",
    lens: "perspective",
    rows: BOTH,
    patch: (i) => ({ fov: 5, pan: 74.21656816885464 + 0.02 * i, tilt: 8.980723932513198 })
  },
  // Shawn's phone report: staring at the Sun (no ground on screen) and down at his feet were both heavy
  {
    name: "sun (tilt 61)",
    lens: "perspective",
    rows: BOTH,
    patch: (i) => ({ fov: 57, pan: 114.72508131138646 + 0.02 * i, tilt: 61.15264020640577 })
  },
  {
    name: "feet (tilt -80)",
    lens: "perspective",
    rows: BOTH,
    patch: (i) => ({ fov: 57, pan: 9 + 0.02 * i, tilt: -80 })
  }
];
var label = (row) => [row.blades ? "blades" : "-blades", ...SWITCHES.filter((name) => !row[name]).map((name) => `-${name}`)].join("\xB7");
function percentile(values, p) {
  if (values.includes(null)) return null;
  const sorted = values.toSorted((a, b) => a - b);
  if (p === 0.5) return (sorted[sorted.length - 1 >> 1] + sorted[sorted.length >> 1]) / 2;
  return sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
}
var ms = (n) => n === null || n === void 0 ? "n/a" : n.toFixed(2);
function nextFrame(signal) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const request = requestAnimationFrame(() => {
      signal?.removeEventListener("abort", stop);
      resolve();
    });
    const stop = () => {
      cancelAnimationFrame(request);
      reject(signal.reason);
    };
    signal?.addEventListener("abort", stop, { once: true });
  });
}
function apply(runtime, row) {
  runtime.target.showBlades(row.blades);
  runtime.showPicture(row.grassCode);
  runtime.target.leaveOut(LAYERS.find((name) => !row[name]) ?? null);
}
async function load(runtime, patch, { signal, sample }) {
  const { target } = runtime;
  let cpu = 0;
  let span = null;
  for (const [lot, frames] of [WARM, FRAMES].entries()) {
    signal?.throwIfAborted();
    if (target.timestamp) target.startTiming(frames);
    const start = performance.now();
    for (let i = 0; i < frames; i++)
      if (!runtime.draw({ ...runtime.opening, ...patch(i + 0.01 * lot) })) throw new Error("Missing benchmark frame");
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
  return { n: FRAMES, gpu: target.timestamp ? { median: span } : null, cpu, interval: span };
}
async function segment(runtime, patch, { signal, sample }) {
  const { target } = runtime;
  const draw = (i) => {
    if (!runtime.draw({ ...runtime.opening, ...patch(i) })) throw new Error("Missing benchmark frame");
  };
  draw(-1);
  await runtime.idle();
  signal?.throwIfAborted();
  if (target.timestamp) target.startTiming(FRAMES);
  const host = [], listing = [], writing = [], interval = [];
  let last = null;
  for (let i = 0; i < FRAMES; i++) {
    signal?.throwIfAborted();
    const start = performance.now();
    draw(i);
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
  const parts = (name) => percentile(
    measured.parts.map((part) => part[name]),
    0.5
  );
  return {
    n: FRAMES,
    gpu: gpu && {
      median: percentile(gpu, 0.5),
      p10: percentile(gpu, 0.1),
      p90: percentile(gpu, 0.9),
      p95: percentile(gpu, 0.95),
      hits: parts("hits"),
      picture: parts("picture")
    },
    cpu: percentile(host, 0.5),
    listMs: percentile(listing, 0.5),
    writeMs: percentile(writing, 0.5),
    interval: percentile(interval, 0.5)
  };
}
async function measure(runtime, canvas, view, run = {}) {
  const { signal, progress = () => {
  } } = run;
  signal?.throwIfAborted();
  const { stats } = runtime;
  const { revision } = stats;
  const buildsBefore = stats.pipelineBuilds;
  const { width, height } = canvas;
  const started = performance.now();
  const seconds = () => (performance.now() - started) / 1e3;
  const built = performance.now();
  const wanted = new Set(ROWS.map((row) => row.grassCode));
  for (const grass of wanted) {
    await runtime.buildPicture(grass);
    signal?.throwIfAborted();
  }
  const pipelineBuilds = stats.pipelineBuilds;
  message(
    `Built ${wanted.size - 1} extra pictures, ${pipelineBuilds - buildsBefore} pipelines (switches compiled out) in ${((performance.now() - built) / 1e3).toFixed(1)} s, before the first timed row`
  );
  const lines0 = runtime.pictureLines();
  message(
    `Picture WGSL lines: ${lines0.shipped} shipped, ${lines0.noGrass} with no grass code (blades' shader ${lines0.blades})`
  );
  const total = VIEWS.reduce((n, v) => n + v.rows.length, 0) + 2;
  const results = [];
  try {
    for (const [v, { lens, rows }] of VIEWS.entries()) {
      for (const row of rows) {
        signal?.throwIfAborted();
        progress(results.length + 1, total);
        signal?.throwIfAborted();
        apply(runtime, row);
        const patch = (i) => ({ ...view, lens, ...VIEWS[v].patch(i), hour: 10 });
        const result = {
          ...await (row.blades ? segment : load)(runtime, patch, run),
          ...{ row, view: v, at: seconds() }
        };
        signal?.throwIfAborted();
        result.drawn = { ...runtime.target.bladeStats };
        results.push(result);
        const g = result.gpu;
        if (row.blades)
          message(
            `CPU split \xB7 ${VIEWS[v].name}: listing ${ms(result.listMs)} + buffer writes ${ms(result.writeMs)} + rest ${ms(result.listMs === null || result.writeMs === null ? null : result.cpu - result.listMs - result.writeMs)} = ${ms(result.cpu)} ms`
          );
        const spread = g && row.blades ? ` (median; p10 ${ms(g.p10)}, p90 ${ms(g.p90)}, p95 ${ms(g.p95)}) = hits ${ms(g.hits)} + picture ${ms(g.picture)}` : " (the span of all, queued at once, over their number)";
        message(
          `${label(row)} \xB7 ${VIEWS[v].name} \xB7 n ${result.n} \xB7 GPU ${ms(g?.median)} ms${spread} \xB7 CPU ${ms(result.cpu)} ms \xB7 frame ${ms(result.interval)} ms \xB7 ${result.at.toFixed(1)} s`
        );
      }
    }
  } finally {
    runtime.target.cancelTiming();
    runtime.target.showBlades(true);
    runtime.showPicture(true);
    runtime.target.leaveOut(null);
  }
  const lines = [
    `${width} \xD7 ${height} \xB7 GPU ms a frame by switch, blades off, ${FRAMES} frames queued at once, each switch against the rows beside it; blades on, the median of ${FRAMES} waited for`
  ];
  const costs = [];
  const metric = {
    total: (r) => r.gpu?.median ?? r.interval,
    hits: (r) => r.gpu?.hits ?? null,
    picture: (r) => r.gpu?.picture ?? null
  };
  for (const [v, { name }] of VIEWS.entries()) {
    const of = (test) => results.filter((r) => r.view === v && !r.row.blades && test(r.row));
    const mean = (rs, get) => {
      const values = rs.map(get).filter((x) => x !== null);
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    const show = (rs) => Object.keys(metric).filter((k) => mean(rs, metric[k]) !== null).map((k) => `${k} ${ms(mean(rs, metric[k]))}`).join(" \xB7 ");
    const allOn = of((row) => SWITCHES.every((s) => row[s]));
    if (allOn.length) lines.push(`${name} \xB7 picture all on \xB7 ${show(allOn)}`);
    const measured = SWITCHES.flatMap((s) => {
      const at = results.findIndex((r) => r.view === v && !r.row[s]);
      if (at < 0) return [];
      const beside = [results[at - 1], results[at + 1]].filter((r) => r?.view === v && allOn.includes(r));
      const on = mean(beside, metric.total);
      return [{ s, on, cost: on - metric.total(results[at]) }];
    }).toSorted((a, b) => b.cost - a.cost);
    for (const { s, on, cost } of measured) {
      costs.push({ view: name, switch: s, ms: cost });
      lines.push(`${name} \xB7 ${s} \xB7 costs ${ms(cost)} of ${ms(on)} ms`);
    }
    const ref = results.filter((r) => r.view === v && r.row.blades);
    lines.push(`${name} \xB7 blades on (reference) \xB7 ${show(ref)}`);
  }
  const quiet = runtime.layerNames().filter((name) => !LAYERS.includes(name)).join(", ");
  lines.push(`Not timed (they draw next to nothing in these views): ${quiet}`);
  for (const line of lines.slice(1)) message(line);
  const count = (n) => n.toLocaleString("en-US");
  const everything = results.find((r) => r.view === 0 && r.row.blades);
  const zoom = results.find((r) => r.view === 2 && r.row.blades);
  if (zoom?.drawn)
    message(
      `Zoom on far hill, blades on: ${count(zoom.drawn.instances)} block instances, ${count(zoom.drawn.blades)} blades listed, ${count(zoom.drawn.vertices)} vertices if all stood`
    );
  for (const [v, { name }] of VIEWS.entries()) {
    if (v < 3) continue;
    const on = results.find((r) => r.view === v && r.row.blades);
    const shown = { ...view, lens: VIEWS[v].lens, ...VIEWS[v].patch(0), hour: 10 };
    let still = 0;
    for (const end = performance.now() + 1e3; performance.now() < end; await nextFrame(signal)) {
      signal?.throwIfAborted();
      if (runtime.moving?.(shown)) still++;
    }
    signal?.throwIfAborted();
    message(`${name}: frames the viewer would draw while the view is held still for 1 s: ${still}`);
    if (on?.drawn)
      message(
        `${name}, blades on: ${count(on.drawn.instances)} cell instances, ${count(on.drawn.blades)} blades listed, ${count(on.drawn.vertices)} vertices if all stood`
      );
  }
  if (everything?.drawn)
    message(
      `Blades all on: ${count(everything.drawn.instances)} cell instances in ${everything.drawn.rings} rings, ${count(everything.drawn.blades)} blades listed, ${count(everything.drawn.vertices)} vertices (${count(everything.drawn.vertices / 3)} triangles) if all stood; 3 to 15 vertices a blade by ring. Share of pixels covered: not measured (it needs a coverage pass).
${everything.drawn.report.map((line) => `Blades ${line}`).join("\n")}`
    );
  const intervals = results.filter((r) => r.row.blades).map((r) => r.interval);
  progress(total - 1, total);
  signal?.throwIfAborted();
  runtime.draw(view);
  await runtime.idle();
  signal?.throwIfAborted();
  const before = stats.hits.builds;
  const builtByNow = stats.pipelineBuilds;
  const light = await timed(runtime, 24, (i) => ({ ...view, hour: (view.hour + i + 0.5) % 24 }), run);
  signal?.throwIfAborted();
  const rebuilds = stats.hits.builds - before;
  if (stats.revision !== revision || stats.pipelineBuilds !== builtByNow || rebuilds)
    throw new Error("Unexpected rebuild");
  message(
    `24 h relight \xB7 ${light.gpu ? `${ms(light.gpu.medianMs)} / ${ms(light.gpu.p95Ms)} ms GPU median / p95` : "GPU n/a"} \xB7 0 terrain or pipeline rebuilds`
  );
  progress(total, total);
  signal?.throwIfAborted();
  let probes = 0, ownerErrors = 0, maxPixelError = 0, maxChannel = 0, translation = null;
  let probeNote;
  if (seconds() >= BUDGET_S * 0.8) {
    probeNote = `Correctness probes skipped: ${seconds().toFixed(1)} s of the ${BUDGET_S} s budget were already used`;
    message(`${probeNote}.`);
  } else {
    runtime.target.showBlades(false);
    runtime.target.showLayers(false);
    runtime.model.setDetail(false);
    try {
      for (const lens of ["perspective", "canvas"]) {
        for (const [fov, tilt] of [
          [50, 8],
          [78, -20],
          [120, 53]
        ]) {
          const v = { ...view, lens, fov, tilt, pan: 9 };
          v.tilt = boundedTilt(v, 320, 200);
          const image = await frame(runtime, v, signal);
          signal?.throwIfAborted();
          for (let y = 1; y < 200; y += 22)
            for (let x = 1; x < 320; x += 29) {
              const p = runtime.probe(x, y);
              const pixel = project(v, p.ray, 320, 200);
              if (!pixel) throw new Error("Ray behind Eye");
              maxPixelError = Math.max(maxPixelError, Math.hypot(pixel[0] - x - 0.5, pixel[1] - y - 0.5));
              const i = y * 320 + x;
              if (p.owner !== ["Sky", "Land", "Sea"][image.owners[i]]) ownerErrors++;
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
    probeNote = `320 \xD7 200 \xB7 ${probes} probes \xB7 ${ownerErrors} owner errors \xB7 canvas shift ${translation.changed} owner changes \xB7 projection error \u2264 ${Math.ceil(maxPixelError * 1e3) / 1e3} px \xB7 max colour difference ${maxChannel} (blades, layers and the ground's detail left out)`;
  }
  const took = seconds();
  const over = took > BUDGET_S;
  if (intervals.length && percentile(intervals, 0.5) >= 30)
    message(
      `Frame interval median ${ms(percentile(intervals, 0.5))} ms (30 ms or more): the phone may be in Low Power Mode (a 30 fps cap), or its frames take over 30 ms; either way these are not 60 fps numbers.`
    );
  const loaded = results.filter((r) => r.gpu && r.row.blades);
  if (loaded.length && intervals.length) {
    const gpu = percentile(
      loaded.map((r) => r.gpu.median),
      0.5
    );
    const every = percentile(intervals, 0.5);
    if (every > 2 * gpu)
      message(
        `GPU lightly loaded (${ms(gpu)} ms of a ${ms(every)} ms frame): its clock may drop; the phone's numbers are the measure`
      );
  }
  const time = `${took.toFixed(1)} s${over ? ` \xB7 over the ${BUDGET_S} s budget` : ""}`;
  message(`Eye benchmark took ${time}`);
  const summary = [
    ...lines,
    `24 h relight \xB7 ${light.gpu ? ms(light.gpu.medianMs) : "n/a"} ms \xB7 0 terrain or pipeline rebuilds`,
    probeNote,
    `Took ${time}`
  ].join("\n");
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
    rebuilds
  };
}
export {
  measure
};
