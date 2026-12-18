// Bedrock's page: the canvas, the drag that turns the head, and the messages. Rust (crates/bedrock) draws.

import { whenOfAddress } from './air.ts';
import init, { Bedrock } from './bedrock.js';
import { type Bench, resumeBench, runBench, watchGpu, wireBenchButton } from './bench.ts';
import { type Follow, follow, type Look, type Point, type Spot, seenAt, turnedTo } from './follow.ts';
import { note } from './notes.ts';
import {
  clockLight,
  DIRECT_TERRAIN,
  FALLBACK_TERRAIN,
  PANORAMA,
  REFERENCE_TERRAIN,
  RESOLVED_TERRAIN,
  RESPONSE_TERRAIN,
  SOLID,
  sceneEvaluator,
  summerLight,
} from './scene.ts';
import { BUILD_TIME, wireVersion } from './version.ts';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const messages = document.getElementById('messages') as HTMLElement;
const frameMs = document.getElementById('frame-ms') as HTMLElement;

function pairs(flat: (string | number)[]): [string, number][] {
  const out: [string, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([String(flat[i]), Number(flat[i + 1])]);
  return out;
}

function show(text: string): void {
  // biome-ignore lint/suspicious/noConsole: the page shows it too; the console keeps it for the copied report
  console.error(text);
  messages.textContent += `${text}\n`;
}

wireVersion(note);

let sizeChanged = true; // the canvas's size is only read when the window, the canvas or the density may have changed it
let wake: () => void = () => undefined; // asks for a frame: the loop runs only while something moves (set in start)
function size(): { w: number; h: number } {
  const dpr = window.devicePixelRatio || 1;
  return {
    w: Math.max(1, Math.round(canvas.clientWidth * dpr)),
    h: Math.max(1, Math.round(canvas.clientHeight * dpr)),
  };
}

for (const g of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(g, (e) => e.preventDefault());
addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

type SceneView = { name: string; pan: number; tilt: number; fov: number };

/** V8's views (scripts/bedrock-land.ts writes them from v8.form): `#view=Name` picks one, else the scene's first */
async function chosenView(): Promise<SceneView | undefined> {
  const landUrl = new URL(`land.json?v=${BUILD_TIME}`, import.meta.url); // ?v: never a cached older build's
  const landReply = await fetch(landUrl);
  if (!landReply.ok) throw new Error(`could not read ${landUrl}: ${landReply.status} ${landReply.statusText}`);
  const land = (await landReply.json()) as { views: SceneView[] };
  const wanted = new URLSearchParams(location.hash.slice(1)).get('view');
  if (wanted === null) return land.views[0];
  const found = land.views.find((v) => v.name === wanted);
  if (found) return found;
  show(
    `the address says view=${wanted}, which the scene has none of; it has: ${land.views.map((v) => v.name).join(', ')}. The first is used.`,
  );
  return land.views[0];
}

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the page is one closure over the view; splitting it is its own change
async function start(): Promise<void> {
  if (!('gpu' in navigator)) {
    throw new Error('This browser has no WebGPU, which Bedrock needs. Try a current Chrome, Edge or Safari.');
  }
  watchGpu(show);
  await init({ module_or_path: new URL(`bedrock_bg.wasm?v=${BUILD_TIME}`, import.meta.url) });
  let footprint = size();
  new ResizeObserver(() => {
    sizeChanged = true;
    wake();
  }).observe(canvas);
  canvas.width = footprint.w;
  canvas.height = footprint.h;
  const query = new URLSearchParams(location.search);
  const startHash = new URLSearchParams(location.hash.slice(1));
  const atlas = query.has('atlas') || startHash.has('resolved') || startHash.has('lit');
  const bedrock = await Bedrock.create(canvas, show, atlas);
  const evaluate = sceneEvaluator(bedrock, canvas);
  const openedAt = new Date();
  const readAddress = () => {
    const words = new URLSearchParams(location.hash.slice(1));
    const asked = whenOfAddress(words, openedAt);
    for (const m of asked.mistakes) show(m);
    const modes = [
      ['reference', REFERENCE_TERRAIN],
      ['direct', DIRECT_TERRAIN],
      ['fallback', FALLBACK_TERRAIN],
      ['resolved', RESOLVED_TERRAIN],
      ['lit', RESOLVED_TERRAIN],
      ['response', RESPONSE_TERRAIN],
      ['surface', RESPONSE_TERRAIN],
      ['solid', SOLID],
      ['panorama', PANORAMA],
    ] as const;
    const mask = modes.find(([name]) => words.has(name))?.[1] ?? 0;
    const rate = Number(words.get('rate'));
    if (words.has('rate') && rate !== 1 && rate !== 60) show('rate must be 1 or 60');
    return { when: asked.when, mask, sun: words.has('sun'), rate: rate === 1 || rate === 60 ? rate : 0 };
  };

  // ---- looking about, ported from Landfall (src/landfall/main.ts, pointer section; follow.ts) ----
  // The view: yaw to the right and pitch up (degrees), zoom the view's height in degrees at a reference window.
  const SCROLL_TURNS = 2.5; // how many times as far a scroll turns the view as a drag of as many pixels
  const COAST_MS = 325; // how long flung land takes to slow to a third: about as a Mac's two-finger scroll does
  const MAX_ZOOM = 5; // degrees: the least the view's height may be
  const WIDEST = 50; // degrees: the most, on the longer side of a window
  const RAD = Math.PI / 180;
  let view = { zoom: 40, yaw: 0, pitch: 7 };
  const chosen = await chosenView();
  if (chosen) view = { zoom: chosen.fov, yaw: chosen.pan, pitch: chosen.tilt };
  let address = readAddress();
  let addressChanged = false;
  let sunStarted: number | undefined;
  let sunPaused: number | undefined;
  let benchMask: number | null = null;
  addEventListener('hashchange', () => {
    addressChanged = true;
    wake();
  });
  const tanHalf = (deg: number) => Math.tan((deg * Math.PI) / 360);
  const fromTanHalf = (t: number) => (2 * Math.atan(t) * 180) / Math.PI;
  const ref = () => Math.max(1, Math.min(innerWidth, innerHeight));
  const widest = () => fromTanHalf((tanHalf(WIDEST) * ref()) / Math.max(1, canvas.clientWidth, canvas.clientHeight));
  const fovAt = (f: number) => fromTanHalf((tanHalf(Math.min(f, widest())) * canvas.clientHeight) / ref());
  const look = (v: Partial<typeof view>): typeof view => {
    view = { ...view, ...v };
    wake();
    view.pitch = Math.min(89, Math.max(-89, view.pitch));
    view.zoom = Math.min(widest(), Math.max(MAX_ZOOM, view.zoom));
    return view;
  };
  const carry = (right: number, down: number): void => {
    const per = ((360 / Math.PI) * tanHalf(fovAt(view.zoom))) / canvas.clientHeight;
    const turn = per / Math.max(0.2, Math.cos(view.pitch * RAD));
    look({ yaw: view.yaw - right * turn, pitch: view.pitch + down * per });
  };
  const magnify = (times: number): void => {
    look({ zoom: Math.min(view.zoom, widest()) / times });
  };
  const touches = new Map<number, [number, number]>();
  const lookNow = (): Look => ({ yaw: view.yaw * RAD, pitch: view.pitch * RAD });
  const spotOf = ([x, y]: Point): Spot => {
    const t = (2 * tanHalf(fovAt(view.zoom))) / canvas.clientHeight;
    return [(x - canvas.clientWidth / 2) * t, (canvas.clientHeight / 2 - y) * t];
  };
  const gaps: number[] = []; // recent frame intervals, ms
  let grabbed: { finger: Follow; what: Look } | null = null;
  const grab = (p: Point, t: number): void => {
    grabbed = { finger: follow(p, t), what: seenAt(lookNow(), spotOf(p)) };
  };
  const keepUnder = (): void => {
    if (!grabbed) return;
    const recent = gaps.slice(-9).sort((a, b) => a - b);
    const p = grabbed.finger.at(recent[recent.length >> 1] ?? 1000 / 60);
    const to = turnedTo(grabbed.what, spotOf(p), lookNow());
    const [yaw, pitch] = [to.yaw / RAD, to.pitch / RAD];
    if (Math.abs(yaw - view.yaw) > 1e-6 || Math.abs(pitch - view.pitch) > 1e-6) look({ yaw, pitch });
  };
  let coasting: { yaw: number; pitch: number; at: typeof view } | null = null;
  const fling = (now: number): void => {
    if (!grabbed) return;
    const v = grabbed.finger.flung(now);
    if (v[0] === 0 && v[1] === 0) return;
    const from = lookNow();
    const [x, y] = grabbed.finger.at(0);
    const a = turnedTo(grabbed.what, spotOf([x, y]), from);
    const b = turnedTo(grabbed.what, spotOf([x + 8 * v[0], y + 8 * v[1]]), from);
    coasting = { yaw: (b.yaw - a.yaw) / RAD / 8, pitch: (b.pitch - a.pitch) / RAD / 8, at: view };
  };
  const coast = (ms: number): void => {
    if (!coasting) return;
    if (view !== coasting.at) {
      coasting = null;
      return;
    }
    const dt = Math.min(50, ms);
    const fall = Math.exp(-dt / COAST_MS);
    const gone = COAST_MS * (1 - fall);
    const at = look({ yaw: view.yaw + coasting.yaw * gone, pitch: view.pitch + coasting.pitch * gone });
    const next = { yaw: coasting.yaw * fall, pitch: coasting.pitch * fall, at };
    const aPixel = (360 / Math.PI / canvas.clientHeight) * tanHalf(fovAt(view.zoom));
    coasting = Math.hypot(next.yaw, next.pitch) > 0.006 * aPixel ? next : null;
  };
  const pointerAt = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (benchMask !== null) return;
    coasting = null; // (a finger laid on land that is going stops it)
    canvas.setPointerCapture(e.pointerId);
    wake();
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) grab(pointerAt(e), e.timeStamp);
    else grabbed = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    const was = [...touches.values()];
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    const now = [...touches.values()];
    if (now.length === 2) {
      const d = (q: typeof was) => Math.hypot((q[0]?.[0] ?? 0) - (q[1]?.[0] ?? 0), (q[0]?.[1] ?? 0) - (q[1]?.[1] ?? 0));
      if (d(now) > 0 && d(was) > 0) magnify(d(now) / d(was));
    } else grabbed?.finger.move(pointerAt(e), e.timeStamp); // the frame carries the land there (keepUnder)
  });
  for (const t of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(t, (e) => {
      touches.delete(e.pointerId);
      if (t === 'pointerup' && touches.size === 0) fling(e.timeStamp);
      const [left] = touches.values(); // (of a pinch's two, the one still down takes hold)
      grabbed = null;
      if (touches.size === 1 && left) {
        const box = canvas.getBoundingClientRect();
        grab([left[0] - box.left, left[1] - box.top], e.timeStamp);
      }
    });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (benchMask !== null) return;
      // a trackpad's pinch comes as a wheel with Ctrl held
      if (e.ctrlKey) magnify(Math.exp(-0.01 * Math.max(-25, Math.min(25, e.deltaY))));
      else {
        const px = SCROLL_TURNS * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
        carry(-e.deltaX * px, -e.deltaY * px);
      }
    },
    { passive: false },
  );
  // Safari tells of a trackpad's pinch in events of its own
  let pinched = 1;
  canvas.addEventListener('gesturestart', () => {
    pinched = 1;
  });
  canvas.addEventListener('gesturechange', (e) => {
    const { scale } = e as Event & { scale: number };
    if (benchMask !== null || touches.size > 0 || !(scale > 0)) return;
    magnify(scale / pinched);
    pinched = scale;
  });
  addEventListener('keydown', (e) => {
    if (benchMask !== null) return;
    const k = e.key;
    if (k === 'ArrowLeft') look({ yaw: view.yaw - 3 });
    else if (k === 'ArrowRight') look({ yaw: view.yaw + 3 });
    else if (k === 'ArrowUp') look({ pitch: view.pitch + 3 });
    else if (k === 'ArrowDown') look({ pitch: view.pitch - 3 });
    else if (k === '+' || k === '=') magnify(1.1);
    else if (k === '-') magnify(1 / 1.1);
  });
  addEventListener('resize', () => {
    sizeChanged = true; // (the device's pixel ratio may have changed with it)
    look({});
  });
  // for the picture check (scripts/shot.ts --js)
  (window as unknown as { bedrockView: () => typeof view }).bedrockView = () => ({ ...view });

  let lastT = 0;
  let onFrame: ((ms: number) => void) | null = null;
  let driveFrames = true;
  let benchHour: number | null = null;
  let benchRate = 0;
  let benchStarted: number | undefined;
  let sampledMs = 0;
  let benchSampledMs = 0;
  let clockTimer: number | undefined;
  const bench: Bench = {
    atlas,
    onFrame: (cb, drive = true) => {
      onFrame = cb;
      driveFrames = drive;
      if (cb && drive) wake();
    },
    yaw: () => view.yaw,
    zoom: () => view.zoom,
    aim: (yaw, hour, zoom) => {
      look({ yaw, zoom: zoom ?? view.zoom });
      benchHour = hour;
    },
    clock: (rate) => {
      benchRate = rate;
      benchStarted = undefined;
      benchSampledMs = 0;
      wake();
    },
    clearCache: () => bedrock.clear_cache(),
    cpu: () => {
      const out = { frame: cpuFrame.slice(), draw: cpuDraw.slice() };
      cpuFrame.length = 0;
      cpuDraw.length = 0;
      return out;
    },
    skip: (mask) => {
      if (benchMask === null && mask !== null) {
        grabbed = null;
        coasting = null;
        touches.clear();
        sunPaused = performance.now();
      } else if (mask === null && sunPaused !== undefined) {
        if (sunStarted !== undefined) sunStarted += performance.now() - sunPaused;
        sunPaused = undefined;
      }
      benchMask = mask;
      wake();
    },
    view: () =>
      `zoom ${view.zoom.toFixed(1)} yaw ${view.yaw.toFixed(1)} pitch ${view.pitch.toFixed(1)} fov ${fovAt(view.zoom).toFixed(1)} deg, ${address.when.date} at ${address.when.time.toFixed(2)} h, latitude ${address.when.lat} deg`,
    gpu: () => ({
      timer: bedrock.has_gpu_timer(),
      skipped: bedrock.skipped(),
      drawn: bedrock.drawn(),
      sample: bedrock.gpu_sample(),
      times: pairs(bedrock.gpu_times()),
    }),
    cache: () => ({
      response: bedrock.response_tiles(),
      resolved: bedrock.resolved_tiles(),
      allocated: bedrock.cache_bytes(),
      stats: bedrock.cache_stats(),
    }),
    force: (force) => {
      bedrock.set_bench(force, benchMask !== null);
      if (force) wake();
    },
    saveView: () => {
      const saved = view;
      return () => look(saved);
    },
    canvas,
  };
  // for the picture check, and the Benchmark button
  const w = window as unknown as {
    bedrockBench: () => Promise<string>;
    bedrockBenchResult: Promise<string> | undefined;
  };
  w.bedrockBench = () => w.bedrockBenchResult ?? runBench(bench, undefined, show);
  // for the picture check: turns the view a fixed step a frame, `frames` frames, drawing every frame; resolves when done
  (window as unknown as { bedrockTurnTest: (frames: number, stepDeg: number) => Promise<void> }).bedrockTurnTest = (
    frames,
    stepDeg,
  ) =>
    new Promise((resolve) => {
      let n = 0;
      bedrock.set_bench(true, true);
      wake();
      driveFrames = true;
      onFrame = () => {
        if (n++ >= frames) {
          onFrame = null;
          bedrock.set_bench(false, false);
          resolve();
        } else look({ yaw: view.yaw + stepDeg });
      };
    });
  wireBenchButton(bench, show);
  w.bedrockBenchResult = resumeBench(bench, show) ?? undefined;
  const frameGaps: number[] = [];
  const gpuMs: number[] = []; // the land pass's GPU time, recent frames
  const cpuFrame: number[] = []; // ms of JS the wasm frame() call took, recent frames (the benchmark reads and clears them)
  const cpuDraw: number[] = []; // ms of JS the whole animation-frame callback took
  let shown = 0;
  let queued = false;
  /** Coalesce input before evaluating the latest view, footprint and light. */
  const draw = (ms: number) => {
    const t0 = performance.now();
    if (addressChanged) {
      addressChanged = false;
      address = readAddress();
      sunStarted = undefined;
      sampledMs = 0;
    }
    if (sizeChanged) {
      sizeChanged = false;
      footprint = size();
      if (footprint.w !== canvas.width || footprint.h !== canvas.height) look({});
    }
    if (lastT) gaps.push(ms - lastT);
    if (gaps.length > 240) gaps.shift();
    coast(lastT ? ms - lastT : 16);
    onFrame?.(ms);
    if (lastT) frameGaps.push(ms - lastT);
    lastT = ms;
    keepUnder();
    if (frameGaps.length > 60) frameGaps.shift();
    if (++shown % 15 === 0) {
      // (the footer's numbers: read every 15th frame, as the timer's names and numbers are strings made on each read)
      if (bedrock.has_gpu_timer()) {
        const land = pairs(bedrock.gpu_times()).find(([pass]) => pass.startsWith('land'));
        if (land) gpuMs.push(land[1]);
        if (gpuMs.length > 8) gpuMs.shift();
      }
      if (frameGaps.length) {
        const sorted = [...frameGaps].sort((a, b) => a - b);
        const g = [...gpuMs].sort((a, b) => a - b);
        const gpu = g.length ? `, GPU ${(g[g.length >> 1] ?? 0).toFixed(1)} ms` : '';
        frameMs.textContent = `${(sorted[sorted.length >> 1] ?? 0).toFixed(1)} ms${gpu}`;
      }
    }
    const t1 = performance.now();
    const loopSun = address.sun && benchMask === null;
    let when = address.when;
    const rate = benchMask === null ? address.rate : benchRate;
    if (clockTimer !== undefined) {
      clearTimeout(clockTimer);
      clockTimer = undefined;
    }
    if (benchHour !== null) {
      when = summerLight(benchHour % 24);
      if (benchHour >= 24) when.date = '2026-06-22';
    } else if (loopSun) {
      sunStarted ??= ms;
      // A 24-second round trip, slowing continuously at 06:00 and 18:00.
      when = summerLight(12 - 6 * Math.cos(((ms - sunStarted) * Math.PI) / 12000));
    }
    const fov = fovAt(view.zoom) * RAD;
    if (rate && !loopSun) {
      const atPage = benchMask === null;
      const started = (atPage ? sunStarted : benchStarted) ?? ms;
      const clock = clockLight(when, ms - started, atPage ? sampledMs : benchSampledMs, rate, fov, footprint);
      if (atPage) {
        sunStarted = started;
        sampledMs = clock.sampledMs;
      } else {
        benchStarted = started;
        benchSampledMs = clock.sampledMs;
      }
      when = clock.when;
      clockTimer = window.setTimeout(schedule, Math.max(1, started + clock.nextMs - performance.now()));
    }
    const pending = evaluate({ view: { ...lookNow(), fov }, footprint, when }, benchMask ?? address.mask);
    const t2 = performance.now();
    cpuFrame.push(t2 - t1);
    if (cpuFrame.length > 600) cpuFrame.shift();
    cpuDraw.push(performance.now() - t0);
    if (cpuDraw.length > 600) cpuDraw.shift();
    queued = false;
    if (coasting || grabbed || touches.size > 0 || (onFrame && driveFrames) || loopSun || pending) schedule();
    else {
      lastT = 0; // the next frame after a rest has no interval to speak of
      gaps.length = 0;
      frameGaps.length = 0;
    }
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  wake = schedule;
  document.addEventListener('visibilitychange', schedule);
  schedule();
}

start().catch((e: unknown) => {
  show(e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e));
});
