// Terrain: the page. The sky is black until the sky stage; the config comes from the address as the first page read it.

import { readAddress } from './address.ts';
import { type BenchResult, lines, runBench, type Stop } from './bench.ts';
import { createCompass } from './compass.ts';
import { type Config, DEFAULT_VISIBILITY, scenePatch, toConfig, WIDEST } from './config.ts';
import { tween } from './instrument.ts';
import { LANDS } from './lands.ts';
import { easeOutCubic, R_EARTH, wrapDeg } from './math.ts';
import { notice, withdraw } from './notice.ts';
import { bad, fatal, install, limits, line, log, note, previous, problem, problems } from './problems.ts';
import { createRenderer } from './renderer.ts';
import { createSheet } from './sheet.ts';
import type { SkyConfig } from './skystate.ts';
import { createTilt } from './tilt.ts';
import { createTimeStrip } from './timestrip.ts';
import { dayNumber, heaven, isoOf } from './when.ts';
import { lifeSize, ONE, thisDevice, zoomReport } from './zoom.ts';

install(); // the log takes the browser's errors and the console from here on
const marks: [string, number][] = [];
const mark = (name: string) => marks.push([name, Math.round(performance.now())]);
mark('start');

const w = window as unknown as Window & Record<string, unknown>;

// the page never zooms, as an app does not: the viewport says so, and these hold where the browser does not listen to it
// (Safari's pinch is a gesture event; a trackpad pinch and Ctrl+scroll are a wheel with ctrlKey, which the view takes as its own zoom; Ctrl +, - and 0)
for (const g of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(g, (e) => e.preventDefault());
addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey) e.preventDefault();
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
});

const readConfig = () => readAddress(location.hash, LANDS[0]?.config);

const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = createRenderer(canvas, mark);
const start = readConfig();
let config: Config = start.config;
r.setConfig(config);
/** the page owns the config: the renderer, the sheet, the instruments and the address read it */
const send = () => {
  const changed = r.setConfig(config);
  sheet.refresh(changed);
  instruments();
  save();
};
/** a change is made whole and sent */
const apply = (patch: Partial<Config>) => {
  if (bad(patch, 'the config')) return;
  config = { ...config, ...patch };
  send();
};
/** a new world: says "Building..." first (a frame is painted before the work starts) */
const build = (patch: Partial<Config>) => {
  if (bad(patch, 'the config')) return;
  config = { ...config, ...patch };
  const saying = notice('hint', 'Building...', { ms: 60000 });
  requestAnimationFrame(() =>
    setTimeout(() => {
      try {
        send();
      } finally {
        withdraw(saying); // the process ended, well or not (a failure is thrown to the page's error handler)
      }
    }, 30),
  );
};
let view = { zoom: ONE, yaw: start.view.yaw, pitch: start.view.pitch };
/** the zoom is on Life size (the address then holds the word, not the number, which is this device's own) */
let lifeSnap = start.view.zoom === 'life';
if (typeof start.view.zoom === 'number') view.zoom = start.view.zoom;
/** the address holds the config and the view, ~300 ms after the last change: a reload keeps them and the address is a link */
let saved = 0;
const save = () => {
  clearTimeout(saved);
  saved = window.setTimeout(() => {
    try {
      history.replaceState(null, '', `#c=${encodeURIComponent(JSON.stringify(snapshot()))}`);
    } catch (e) {
      problem(`the address could not be updated, so a reload or a link will not keep this view: ${e}`);
    }
  }, 300);
};
const round = (x: number, n = 2) => +x.toFixed(n);
const snapshot = () => {
  const p = config.place;
  return {
    version: 11,
    land: config.land,
    sea: config.sea,
    ...(config.flow ? { flow: config.flow } : {}),
    ...(config.surge ? { surge: config.surge } : {}),
    ...(config.visibility !== DEFAULT_VISIBILITY ? { visibility: config.visibility } : {}),
    ...(config.seed ? { seed: config.seed } : {}),
    sky: config.sky,
    place: typeof p === 'string' ? p : { distance: round(p.distance, 1), angle: round(p.angle) },
    view: {
      yaw: round(view.yaw),
      pitch: round(view.pitch),
      ...(lifeSnap ? { zoom: 'life' } : Math.abs(view.zoom - ONE) < 0.05 ? {} : { zoom: round(view.zoom, 1) }),
    },
    when: { date: config.date, time: round(config.time, 3), lat: round(config.lat, 2) },
    journey: round(config.journey, 2),
  };
};
// The zoom (view.zoom) is the degrees across the shorter side of the window: one scale (pixels to a degree at the middle) whatever the view's
// shape, so turning a phone, opening the sheet or resizing shows more or less at the sides and nothing changes size. The widest the view's
// wider side may span (WIDEST, no fish eye) limits what is drawn, and a zoom by the user; never the zoom itself on a turn.
const tanHalf = (deg: number) => Math.tan((deg * Math.PI) / 360);
const fromTanHalf = (t: number) => (2 * Math.atan(t) * 180) / Math.PI;
const ref = () => Math.max(1, Math.min(innerWidth, innerHeight));
/** the widest zoom this view allows */
const widest = () => fromTanHalf((tanHalf(WIDEST) * ref()) / Math.max(1, canvas.clientWidth, canvas.clientHeight));
/** the view's height in degrees at zoom `f` */
const fovAt = (f: number) => fromTanHalf((tanHalf(Math.min(f, widest())) * canvas.clientHeight) / ref());
const fovNow = () => fovAt(view.zoom);
/** the zoom of Life size in this window */
const life = () => lifeSize(ref(), thisDevice());
if (lifeSnap) view.zoom = life();
/** the page owns the view: every change is clamped here and sent whole */
const above = () => config.place === 'above';
/** the closest zoom: from Above, a few metres of land across the screen; on the ground, a telephoto */
const closest = () => (above() ? 0.0005 : 8);
// From Above the eye stays put, and the land's detail follows the view: when the view settles, the levels and rings are made again round the
// ground it looks at (once it has moved off their centre by a part of what the view shows)
let focusAt: [number, number] = [0, 0];
let focusTimer = 0;
const gaze = (): [number, number, number] | null => {
  const e = r.state().eye;
  const yaw = (view.yaw * Math.PI) / 180;
  const pit = (view.pitch * Math.PI) / 180;
  const fy = Math.sin(pit);
  const fh = Math.cos(pit);
  if (fy > -0.05) return null;
  let t = e[1] / -fy;
  let x = e[0];
  let z = e[2];
  for (let i = 0; i < 4; i++) {
    // the ground there, fallen away with the Earth's curve: the ray meets it
    x = e[0] + Math.sin(yaw) * fh * t;
    z = e[2] - Math.cos(yaw) * fh * t;
    const s = fh * t;
    const g = (r.sample([[x, z]])[0] ?? 0) - (s * s) / (2 * R_EARTH);
    t = (e[1] - g) / -fy;
  }
  return [x, z, t];
};
const refocus = () => {
  if (!above()) return;
  const g = gaze();
  if (!g) return;
  const across = 2 * g[2] * tanHalf(fovNow());
  if (Math.hypot(g[0] - focusAt[0], g[1] - focusAt[1]) < 0.15 * across + 1) return;
  focusAt = [g[0], g[1]];
  r.focus(g[0], g[1]);
};
const look = (v: Partial<typeof view>) => {
  if (bad(v, 'the view')) return view;
  view = { ...view, ...v };
  view.pitch = Math.min(89, Math.max(-89, view.pitch));
  if (v.zoom !== undefined) {
    view.zoom = Math.min(widest(), Math.max(closest(), view.zoom));
    lifeSnap = Math.abs(view.zoom - life()) < 0.01;
  }
  r.setView({ yaw: view.yaw, pitch: view.pitch, fov: fovNow() });
  instruments();
  save();
  clearTimeout(focusTimer);
  if (above()) focusTimer = window.setTimeout(refocus, 250);
  return view;
};
const rad = 180 / Math.PI;
const perRad = () => fovNow() / canvas.clientHeight; // degrees a pixel of drag turns the view: the land follows the finger
const touches = new Map<number, [number, number]>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  r.hold(true);
});
canvas.addEventListener('pointermove', (e) => {
  const a = touches.get(e.pointerId);
  if (!a) return;
  const was = [...touches.values()];
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  const now = [...touches.values()];
  if (now.length === 2) {
    const d = (p: typeof was) => Math.hypot((p[0]?.[0] ?? 0) - (p[1]?.[0] ?? 0), (p[0]?.[1] ?? 0) - (p[1]?.[1] ?? 0));
    if (d(now) > 0) look({ zoom: (Math.min(view.zoom, widest()) * d(was)) / d(now) });
  } else look({ yaw: view.yaw - (e.clientX - a[0]) * perRad(), pitch: view.pitch + (e.clientY - a[1]) * perRad() });
});
for (const t of ['pointerup', 'pointercancel'] as const)
  canvas.addEventListener(t, (e) => {
    if (touches.delete(e.pointerId)) r.hold(false);
  });
// a double tap (or double click) on the scene: zoom all the way out, face the sun (the moon when the sun is down, else stay), and tilt
// so the horizon lies on the line a third up from the bottom: the land in the lowest third, the sky above
let down: { x: number; y: number; t: number } | null = null;
let tap: { x: number; y: number; t: number } | null = null;
let stopHoming = () => {};
canvas.addEventListener('pointerdown', (e) => {
  stopHoming();
  down = touches.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
});
canvas.addEventListener('pointerup', (e) => {
  const d = down;
  down = null;
  const now = performance.now();
  if (!d || now - d.t > 300 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) return;
  const second = tap && now - tap.t < 350 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30;
  tap = second ? null : { x: e.clientX, y: e.clientY, t: now };
  if (!second) return;
  if (above()) wholeLand();
  else home();
});
/** from Above: the whole land in view, straight down over its middle */
function wholeLand() {
  r.move(null);
  focusAt = [0, 0];
  r.focus(0, 0);
  look({ pitch: -89, zoom: widest() });
}
/** from Above, the bar tilts the land: the eye swings round the ground it looks at, at the same distance, and looks at it still */
function tiltLand(pitch: number, fov: number) {
  const g = gaze();
  if (!g) {
    look({ zoom: zoomFor(fov) });
    return;
  }
  const p = (Math.max(-89.5, Math.min(-10, pitch)) * Math.PI) / 180;
  const yaw = (view.yaw * Math.PI) / 180;
  const dist = g[2]; // the eye's distance from that ground, along the view
  const h = r.sample([[g[0], g[1]]])[0] ?? 0;
  const s = dist * Math.cos(p); // across
  const eye: [number, number, number] = [g[0] - Math.sin(yaw) * s, h + dist * Math.sin(-p), g[1] + Math.cos(yaw) * s];
  // that ground as the moved eye sees it, fallen away with the Earth's curve: the view looks straight at it
  const drop = (s * s) / (2 * R_EARTH);
  const seen = -Math.atan2(eye[1] - (h - drop), s) * rad;
  r.move(eye);
  look({ pitch: seen, zoom: zoomFor(fov) });
}
function home() {
  const s = r.skyNow();
  const up = s.sunElevation > 0 ? s.sunBearing : s.moonElevation > 0 ? s.moonBearing : view.yaw;
  const zoom = widest();
  const pitch = Math.atan(tanHalf(fovAt(zoom)) / 3) * rad;
  const from = { ...view };
  const by = wrapDeg(up - from.yaw);
  stopHoming = tween(600, easeOutCubic, (e) =>
    look({
      yaw: from.yaw + by * e,
      pitch: from.pitch + (pitch - from.pitch) * e,
      zoom: from.zoom + (zoom - from.zoom) * e,
    }),
  );
}
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault(); // also a trackpad pinch (ctrl + wheel): the scene zooms, the page does not
    look({ zoom: Math.min(view.zoom, widest()) * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.001)) });
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (t !== document.body && t !== canvas) return; // a control in focus keeps its own keys
  const k = e.key;
  if (k === 'ArrowLeft') look({ yaw: view.yaw - 3 });
  else if (k === 'ArrowRight') look({ yaw: view.yaw + 3 });
  else if (k === 'ArrowUp') look({ pitch: view.pitch + 3 });
  else if (k === 'ArrowDown') look({ pitch: view.pitch - 3 });
  else if (k === '+' || k === '=') look({ zoom: Math.min(view.zoom, widest()) / 1.1 });
  else if (k === '-') look({ zoom: Math.min(view.zoom, widest()) * 1.1 });
});
addEventListener('resize', () => {
  look(lifeSnap ? { zoom: life() } : {}); // a turned phone: the zoom stays, the screen's height in degrees changes
  r.invalidate();
});
const compass = createCompass({
  yaw: () => view.yaw,
  turn: (deg) => look({ yaw: deg }),
  marks: () => {
    const s = r.skyNow();
    return [
      { kind: 'sun', bearing: s.sunBearing, elevation: s.sunElevation * rad },
      { kind: 'moon', bearing: s.moonBearing, elevation: s.moonElevation * rad },
    ];
  },
});
const strip = createTimeStrip({
  time: () => config.time,
  set: (h) => apply({ time: h }),
  day: () => dayNumber(config.date) ?? 0,
  setDay: (d) => apply({ date: isoOf(d) }),
  lat: () => config.lat,
  journey: () => config.journey,
  setJourney: (deg) => apply({ journey: deg }),
});
/** the zoom that makes the view `fov` degrees high */
const zoomFor = (fov: number) => fromTanHalf((tanHalf(fov) * ref()) / Math.max(1, canvas.clientHeight));
const tilt = createTilt({
  pitch: () => view.pitch,
  fov: fovNow,
  range: () => [fovAt(closest()), fovAt(widest())],
  hour: () => config.time,
  set: (pitch, fov) => (above() ? tiltLand(pitch, fov) : look({ pitch, zoom: zoomFor(fov) })),
  points: () =>
    above()
      ? []
      : [
          { label: '1\u00d7', fov: fovAt(ONE) },
          { label: 'Life', fov: fovAt(life()) },
        ],
  glideTo: (fov) => {
    stopHoming();
    const from = view.zoom;
    const to = zoomFor(fov);
    stopHoming = tween(400, easeOutCubic, (e) => look({ zoom: e === 1 ? to : from + (to - from) * e }));
  },
});
/** the compass, the strip and the tilt draw when the page tells them */
const instruments = () => {
  compass.update();
  strip.update();
  tilt.update();
};
look({});
/** to a place: a new world (Above is the straight-down widest view; off it, the ground's own pitch and closest zoom again) */
const go = (label: string) => {
  if (label === 'above')
    look({ pitch: -89, zoom: widest() }); // straight down, the widest zoom: the whole land in view
  else if (view.pitch < -20) look({ pitch: 3 });
  focusAt = [0, 0]; // a new world: its detail round its own place
  build({ place: label });
  look({ zoom: view.zoom }); // off Above, the ground's closest zoom again
};
/** a whole or partial config (a preset, or a snapshot to restore): the parts it holds are set, the rest left; what toConfig says goes to the log */
const setScene = (raw: Record<string, unknown>) => {
  const { patch, view: v, notes } = scenePatch(raw);
  for (const n of notes) note(n);
  if (v) look(v);
  apply(patch);
};
const sheet = createSheet({
  config: () => config,
  scene: () => snapshot(),
  setScene,
  setSky: (sky: NonNullable<SkyConfig>) => apply({ sky }),
  setLand: (patch) => apply(patch),
  setWhen: (patch) => apply(patch),
  moonAgeOn: (date) => heaven(date, config.time, config.lat).moon.age,
  go,
  places: () => r.state().places.map((p) => p.label),
  built: __BUILT__,
  bench: () => bench(),
  messages: () => {
    // the config's and the renderer's notes join the log when first seen
    for (const n of [...start.notes, ...r.state().notes]) if (!problems.includes(n) && !limits.includes(n)) note(n);
    return { log, previous };
  },
  report: () => ({
    built: __BUILT__,
    config,
    view,
    zoom: zoomReport(ref()),
    state: r.state(),
    messages: log.map(line),
    previous: previous.map(line),
    perf: r.perf(10),
    bench: benchResult,
    userAgent: navigator.userAgent,
    window: [innerWidth, innerHeight, devicePixelRatio],
  }),
});
// A frame that throws is recorded and the loop goes on drawing; many in a row is fatal, with a way out.
const FATAL_FRAMES = 60;
let failed = 0;
let before = 0;
let gapNoted = false;
addEventListener('visibilitychange', () => {
  before = 0; // a hidden page is not drawn: the time away is no stall
});
// the checks' hook: a page that begins with window.__pin set (a number of ms) draws at that clock and no other, so frames repeat exactly
let pinned: number | null = typeof w['__pin'] === 'number' ? w['__pin'] : null;
const frame = (ms: number) => {
  requestAnimationFrame(frame);
  if (before && ms - before > 250 && !document.hidden && !gapNoted) {
    gapNoted = true;
    note(`the page stopped drawing for over 250 ms (first seen: ${Math.round(ms - before)} ms)`);
  }
  before = ms;
  try {
    r.tick(pinned ?? ms);
    failed = 0;
  } catch (e) {
    failed++;
    problem(`a frame failed: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}`.slice(0, 280) : String(e)}`);
    if (failed === FATAL_FRAMES) fatal(`${FATAL_FRAMES} frames in a row failed: drawing has stopped working`);
  }
};
requestAnimationFrame(frame);
mark('first frame');
// the first time on this device: one hint, once
try {
  if (!localStorage.getItem('terrain.hint')) {
    localStorage.setItem('terrain.hint', '1');
    notice('hint', 'Drag to look, pinch or scroll to zoom. Settings: the button at the corner.', { ms: 12000 });
  }
} catch (e) {
  note(`whether the hint was shown could not be kept on this device: ${e}`);
}

w['__messages'] = log; // the smoke test reads what the page reported
w['__notice'] = notice; // the picture and the smoke test say each variant
w['__withdraw'] = withdraw;
w['__state'] = () => r.state();
w['__sample'] = (points: [number, number][]) => r.sample(points);
w['__view'] = (v?: Partial<typeof view>) => look(v ?? {});
w['__go'] = (label: string) => build({ place: label });
w['__sheet'] = (n: number) => sheet.detent(n);
w['__sky'] = (sky: Config['sky']) => apply({ sky });
w['__ambient'] = () => r.ambient();
w['__shadowMap'] = (k: number) => r.shadowMap(k);
w['__tris'] = () => r.tris;
w['__time'] = (h: number) => apply({ time: h });
w['__flow'] = (v: number) => apply({ flow: v });
w['__surge'] = (v: number) => apply({ surge: v });
w['__visibility'] = (v: number) => apply({ visibility: v });
w['__when'] = (p: { lat?: number; date?: string; journey?: number }) => apply(p);
w['__shade'] = () => r.shadeMs();
w['__perf'] = (n?: number) => r.perf(n);
w['__seaDrawn'] = (on: boolean) => r.seaDrawn(on);
w['__sim'] = () => r.sim();
w['__mirrorMs'] = (n?: number, share?: number) => r.mirrorMs(n, share);
w['__mirror'] = (on: boolean, share?: number) => r.mirrorMade(on, share);
/** the GPU time of each pass (sim, land, water, ...) over `n` frames, p50 and p90 in ms: null where the device has no timer */
w['__passes'] = async (n = 40) => {
  if (!r.passes.timer) return null;
  r.passes.start();
  for (let i = 0; i < n; i++) {
    r.invalidate();
    await new Promise((ok) => requestAnimationFrame(ok));
  }
  return (await r.passes.stop()).passes;
};
w['__mem'] = () => r.mem();
w['__waiting'] = () => r.waiting(); // the checks' wait: empty once nothing is loading or waiting to be drawn
w['__tier'] = (n?: number | null) => r.tier(n);
w['__marks'] = () => marks;
w['__t1'] = marks[marks.length - 1]?.[1];
/** pins the frame clock at `s` seconds (the clouds step by at most 0.1 s to reach it, once); draws */
w['__clock'] = (s: number) => {
  pinned = s * 1000;
  r.invalidate();
};
w['__ready'] = 'ready';

// The bench (the sheet's Debug page): a fixed tour on this device, one message per stop, the numbers also in the copied report
let benchResult: BenchResult | null = null;
const bench = async () => {
  const fresh = toConfig(LANDS[0]?.config);
  const was = { config, view };
  /** a view of the home land: the camera as `v` says, the config as the patch says (a new world) */
  const set = (patch: Partial<Config>, v: Partial<typeof view> = {}) => {
    const z = fresh.view.zoom;
    look({
      yaw: fresh.view.yaw,
      pitch: fresh.view.pitch,
      ...(z === undefined ? {} : { zoom: z === 'life' ? life() : z }),
      ...v,
    });
    focusAt = [0, 0];
    build({ ...fresh.config, ...patch });
  };
  const tour: Stop[] = [
    { name: 'day', set: () => set({ time: 13 }) },
    { name: 'night', set: () => set({ time: 23 }) },
    { name: 'peak, looking down', set: () => set({ time: 13, place: 'peak' }, { pitch: -35 }) },
    { name: 'above', set: () => set({ time: 13, place: 'above' }, { pitch: -89, zoom: widest() }) },
  ];
  const running = notice('hint', 'Running the bench: about 40 s. Please leave the page alone.', { ms: 120000 });
  try {
    benchResult = await runBench(r, canvas, tour, () => marks);
    for (const l of lines(benchResult)) note(l);
    notice('hint', 'Bench done: open Messages or copy', { ms: 0 }); // a hint that stays until its ×: not an error, so not red
  } catch (e) {
    problem(`the bench failed: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    withdraw(running);
    build({ ...was.config });
    look(was.view);
  }
};
w['__bench'] = async () => {
  await bench();
  return { result: benchResult, messages: log.map(line) };
};
