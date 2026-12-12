// The water lab, rewritten, at /water2/ (design: meta/design/water-lab-rewrite.md): the same shell as /water/ (the sheet, the compass, the time strip, the person), the same water and
// engine (water/), but the scene is Terrain's config with a path of river beds, edited as courses. This file wires the parts: scene.ts (the scene and its address), scenes.ts (the
// scenes to open), shape.ts and pick.ts (things on the canvas), ui.ts (the sheet), and the engine's frame.

import { createCompass } from '../terrain/compass.ts';
import { tween } from '../terrain/instrument.ts';
import { easeOutCubic } from '../terrain/math.ts';
import { notice } from '../terrain/notice.ts';
import { fatal, install, line, log, note, previous, problem } from '../terrain/problems.ts';
import { block, createShell, para } from '../terrain/shell.ts';
import { WEATHER_PRESETS } from '../terrain/skystate.ts';
import { createTilt } from '../terrain/tilt.ts';
import { createTimeStrip } from '../terrain/timestrip.ts';
import { chip, clamp, lit, row } from '../terrain/ui.ts';
import { dayNumber, heaven, isoOf } from '../terrain/when.ts';
import { createEngine, type Look } from '../water/engine.ts';
import { WATER_PRESETS, waterPresetOf } from '../water/features.ts';
import { createPick, type What } from './pick.ts';
import { addressOf, readScene, type Scene, swellOf, type View, worldOf } from './scene.ts';
import { DEFAULT_SCENE, defOf, SCENE_DEFS, sceneOf } from './scenes.ts';
import { createPages } from './ui.ts';

declare const __BUILT__: string;

install();
const start = readScene(location.hash, () => sceneOf(defOf(DEFAULT_SCENE)).scene);
let scene: Scene = start.scene;
const notes = [...start.notes];

const canvas = document.getElementById('c') as HTMLCanvasElement;
let engine: ReturnType<typeof createEngine>;
try {
  // the fast wave step; its field is 512 texels (10 cm) on every device: at 256 (20 cm) a phone lost the fine ripples and the beach wash, and the look comes before speed
  // until Shawn accepts it (the 512 step is about 0.8 ms; a smaller field by device waits for a quality governor)
  // scripts/water-cost.ts sets globalThis.phyWaterStep = 'old' and phyWaterDraw = 'old' (the old step and the old marches, for the before of a cost) and phyWaterGrid (a size)
  const knobs = globalThis as { phyWaterStep?: string; phyWaterGrid?: number; phyWaterDraw?: string };
  engine = createEngine(canvas, {
    currentWorker: `current.js?v=${encodeURIComponent(__BUILT__)}`,
    fast: knobs.phyWaterStep !== 'old',
    mesh: knobs.phyWaterDraw !== 'old', // the land and water as tiles and a mirror pass; 'old' (the cost script's before): the marches
    grid: knobs.phyWaterGrid ?? 512,
  });
} catch (e) {
  fatal(`the water lab cannot start: ${e instanceof Error ? e.message : String(e)}`);
  throw e;
}
/** the camera of a view: the eye looks at a place on the water (m from the middle) */
const setView = (v: View): void => {
  Object.assign(engine.cam, { yaw: v.yaw, pitch: v.pitch, dist: v.dist, target: [25 + v.at[0], 25 + v.at[1], 0.3] });
};
if (start.orbit && typeof start.orbit === 'object')
  Object.assign(engine.cam, start.orbit); // a camera given in the address (yaw, pitch, dist, target): for pictures
else setView(defOf(DEFAULT_SCENE).view);

// ---- the sky
const dirOf = (elev: number, bearing: number): [number, number, number] => {
  const b = (bearing * Math.PI) / 180;
  return [Math.sin(b) * Math.cos(elev), Math.cos(b) * Math.cos(elev), Math.sin(elev)];
};
type Sky = {
  sunDir: [number, number, number];
  moonDir: [number, number, number];
  sunUp: number;
  light: [number, number, number];
  lightCol: [number, number, number];
};
let skyKey = '';
let skyVal: Sky | null = null;
function skyNow(): Sky {
  const c = scene.config;
  const key = `${c.date}|${c.time}|${c.lat}`;
  if (key === skyKey && skyVal) return skyVal;
  const h = heaven(c.date, c.time, c.lat);
  const sunDir = dirOf(h.sun.elevation, h.sun.bearing);
  const moonDir = dirOf(h.moon.elevation, h.moon.bearing);
  const e = Math.sin(h.sun.elevation);
  const day = clamp((e + 0.05) / 0.3, 0, 1);
  const low = 1 - clamp(e / 0.5, 0, 1);
  const sunCol: [number, number, number] = [1.5 * day, (1.25 - 0.5 * low) * day, (1.0 - 0.7 * low) * day];
  const moonK = clamp(Math.sin(h.moon.elevation) * 4, 0, 1) * (0.25 + 0.75 * h.moon.phase) * (1 - day);
  const light = day > 0.01 ? sunDir : moonDir;
  const lc: [number, number, number] = day > 0.01 ? sunCol : [0.35 * moonK, 0.42 * moonK, 0.6 * moonK];
  skyKey = key;
  skyVal = {
    sunDir,
    moonDir,
    sunUp: h.sun.elevation,
    light: [light[0], light[1], Math.max(light[2], 0.03)],
    lightCol: lc,
  };
  return skyVal;
}
const weather = (): Record<string, unknown> => {
  const w = scene.config.sky?.weather;
  if (typeof w === 'string') {
    const p = WEATHER_PRESETS[w] as Record<string, unknown> | undefined;
    if (!p) throw new Error(`the weather ${JSON.stringify(w)} is not a named weather`);
    return p;
  }
  return w && typeof w === 'object' ? (w as Record<string, unknown>) : {};
};
const weatherNum = (k: string, dflt: number): number => {
  const v = weather()[k];
  return typeof v === 'number' ? v : dflt;
};
const lookNow = (): Look => {
  const s = skyNow();
  return {
    gain: 3,
    wind: weatherNum('windSpeed', 2),
    windDir: weatherNum('windDirection', 0),
    mirror: scene.mirror,
    swell: swellOf(scene),
    visibility: scene.config.visibility,
    sunDir: s.sunDir,
    moonDir: s.moonDir,
    clouds: Math.min(1, weatherNum('cloudCover', 0) * 1.6),
    lightDir: s.light,
    lightCol: s.lightCol,
  };
};
const skyName = (): 'Clear' | 'Clouds' | 'Night' =>
  skyNow().sunUp < -0.05 ? 'Night' : weatherNum('cloudCover', 0) > 0.2 ? 'Clouds' : 'Clear';
const setSky = (id: string): void => {
  const wind = weatherNum('windSpeed', 2);
  const put = (cover: number) => {
    scene.config = {
      ...scene.config,
      sky: {
        ...(scene.config.sky ?? {}),
        weather: { cloudCover: cover, windSpeed: wind, windDirection: weatherNum('windDirection', 0) },
      },
    };
  };
  if (id === 'Night') {
    put(0);
    if (skyNow().sunUp >= -0.05) scene.config = { ...scene.config, time: 1 };
  } else {
    put(id === 'Clouds' ? 0.38 : 0);
    if (skyNow().sunUp < 0.1) scene.config = { ...scene.config, time: 17 };
  }
  changed(['sky', 'time']);
};

// ---- the sheet
let shell: ReturnType<typeof createShell>;
let pages: ReturnType<typeof createPages>;
const changed = (parts: string[], what: What = {}): void => {
  engine.setWorld(worldOf(scene, note), what);
  history.replaceState(null, '', addressOf(scene));
  if (parts.includes('courses') || parts.includes('water')) pages?.lists();
  shell?.refresh(parts);
};
shell = createShell({
  page: {
    built: __BUILT__,
    messages: () => {
      for (const n of notes.splice(0)) note(n);
      return { log, previous };
    },
    report: () => ({
      built: __BUILT__,
      scene,
      camera: engine.cam,
      messages: log.map(line),
      previous: previous.map(line),
      userAgent: navigator.userAgent,
      window: [innerWidth, innerHeight, devicePixelRatio],
    }),
  },
  widthKey: 'terrain.sheetWidth',
  messageParts: ['courses', 'water'],
  onUp: () => pick.select(null),
});
const pick = createPick(canvas, engine, {
  scene: () => scene,
  changed,
  selected: (t) => pages?.onSelected(t),
  nameOf: (w) => WATER_PRESETS[waterPresetOf(w)].label,
});
let stopGlide = () => {};
/** a scene of the picker: it replaces the scene, and the camera glides to frame it */
const openScene = (id: string): void => {
  const def = defOf(id);
  pick.select(null);
  pick.endAdd();
  const made = sceneOf(def);
  for (const n of made.notes) note(n);
  const keep = scene.config;
  scene = made.scene;
  scene.config = {
    ...scene.config,
    time: keep.time,
    date: keep.date,
    lat: keep.lat,
    sky: keep.sky,
    visibility: keep.visibility,
  };
  changed(['courses', 'water', 'scene', 'sky'], { land: true, current: true, reset: true });
  stopGlide();
  const from = {
    yaw: engine.cam.yaw,
    pitch: engine.cam.pitch,
    dist: engine.cam.dist,
    target: [...engine.cam.target] as [number, number, number],
  };
  const to = {
    yaw: def.view.yaw,
    pitch: def.view.pitch,
    dist: def.view.dist,
    target: [25 + def.view.at[0], 25 + def.view.at[1], 0.3] as [number, number, number],
  };
  // the heading takes the short way round
  const dyaw = ((((to.yaw - from.yaw) % 360) + 540) % 360) - 180;
  stopGlide = tween(500, easeOutCubic, (e) => {
    engine.cam.yaw = from.yaw + dyaw * e;
    engine.cam.pitch = from.pitch + (to.pitch - from.pitch) * e;
    engine.cam.dist = from.dist + (to.dist - from.dist) * e;
    engine.cam.target = [0, 1, 2].map(
      (i) => (from.target[i] as number) + ((to.target[i] as number) - (from.target[i] as number)) * e,
    ) as [number, number, number];
  });
  notice('hint', `${def.name}: ${def.help}`, { ms: 2500 });
};
pages = createPages({
  shell,
  pick,
  scene: () => scene,
  changed,
  openScene,
  still: () => {
    engine.reset();
    notice('hint', 'The water is still; what drives it starts again', { ms: 2500 });
  },
  skyName,
  setSky,
});

// ---- the time strip, the compass and the tilt over the orbit camera
const strip = createTimeStrip({
  time: () => scene.config.time,
  set: (h) => {
    scene.config = { ...scene.config, time: h };
    changed(['time', 'sky']);
  },
  day: () => dayNumber(scene.config.date) ?? 0,
  setDay: (d) => {
    scene.config = { ...scene.config, date: isoOf(d) };
    changed(['time', 'sky']);
  },
  lat: () => scene.config.lat,
  journey: () => 0,
  setJourney: () => {},
});
const REACH = 3;
const fovOf = (dist: number) => (2 * Math.atan(REACH / dist) * 180) / Math.PI;
const distOf = (fov: number) => REACH / Math.tan((fov * Math.PI) / 360);
const compass = createCompass({
  yaw: () => engine.cam.yaw,
  turn: (d) => (engine.cam.yaw = d),
  marks: () => {
    const h = heaven(scene.config.date, scene.config.time, scene.config.lat);
    return [
      { kind: 'sun', bearing: h.sun.bearing, elevation: (h.sun.elevation * 180) / Math.PI },
      { kind: 'moon', bearing: h.moon.bearing, elevation: (h.moon.elevation * 180) / Math.PI },
    ];
  },
});
const tilt = createTilt({
  pitch: () => -engine.cam.pitch,
  fov: () => fovOf(engine.cam.dist),
  range: () => [fovOf(60), fovOf(3)],
  hour: () => scene.config.time,
  set: (pitch, fov) => {
    engine.cam.pitch = clamp(-pitch, 6, 88);
    engine.cam.dist = clamp(distOf(fov), 3, 60);
  },
  points: () => [],
  glideTo: (fov) => {
    stopGlide();
    const from = engine.cam.dist;
    const to = clamp(distOf(fov), 3, 60);
    stopGlide = tween(400, easeOutCubic, (e) => (engine.cam.dist = e === 1 ? to : from + (to - from) * e));
  },
});

// ---- About: the scale figure, on or off, remembered on this device (not in the address)
const PERSON_KEY = 'water.person';
let personOn = true;
try {
  personOn = localStorage.getItem(PERSON_KEY) !== 'off';
} catch (e) {
  note(`the saved choice of the scale figure could not be read, so it is on: ${e}`);
}
engine.person(personOn);
const personChip = chip('', () => {
  personOn = !personOn;
  engine.person(personOn);
  showPerson();
  try {
    localStorage.setItem(PERSON_KEY, personOn ? 'on' : 'off');
  } catch (e) {
    note(`the choice of the scale figure could not be saved: ${e}`);
  }
});
function showPerson(): void {
  personChip.textContent = personOn ? 'On' : 'Off';
  lit(personChip, personOn);
}
showPerson();
shell.finish({
  intro: [
    para(
      'Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms arise, transform and dissolve.',
    ),
    para('This page is its water lab, rewritten: the scene is Terrain’s land, with rivers as courses.'),
    row('Person', personChip),
    para('A blue person, 1.75 m tall, stands on the shore as a reference for size.'),
  ],
  licence: [
    para('Phylomorph is offered under the Peer Production License.'),
    para('The wave field follows iWave (Tessendorf, 2004), written from the paper.'),
  ],
  debug: block(
    'Debug',
    row('Report', shell.copyBtn),
    para('Copies the build, the device, the scene and its messages to the clipboard.'),
  ),
});
shell.refresh([]);
changed(['courses', 'water', 'scene'], { land: true, current: true, reset: true });

// ---- the frame
const win = window as unknown as Record<string, unknown>;
win['__messages'] = log;
win['__ready'] = 'ready';
win['__cam'] = engine.cam;
win['__mesh'] = () => engine.meshStats();
win['__clock'] = (T: number) => engine.clockTo(T);
win['__waiting'] = () => [];
/** for pictures: open a scene of the picker by its id, at once (no glide) */
win['__open'] = (id: string) => {
  openScene(id);
  stopGlide();
  setView(defOf(id).view);
  return SCENE_DEFS.map((d) => d.id);
};
/** for pictures: the hour of the day (0..24) */
win['__hour'] = (h: number) => {
  scene.config = { ...scene.config, time: h };
  changed(['time', 'sky']);
};
let paused = false;
win['__pause'] = (p: boolean) => (paused = p);
const frame = () => {
  requestAnimationFrame(frame);
  if (paused) return;
  try {
    engine.step();
    engine.draw(lookNow());
    pick.draw();
    compass.update();
    strip.update();
    tilt.update();
  } catch (e) {
    problem(`a frame failed: ${e instanceof Error ? e.message : String(e)}`, e instanceof Error ? e.stack : undefined);
  }
};
requestAnimationFrame(frame);
