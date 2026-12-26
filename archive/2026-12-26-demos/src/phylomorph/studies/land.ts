import { study } from '../../ink/gl.ts';
import '../terrain-debug.ts';
import { exposureFromAir, lightFromAir, phaseLevel, type SkyLight } from '../../ink/air.ts';
import { loadMoonMap, MOON_TILT, moonSky, placeMoon, SYNODIC_DAYS } from '../../ink/bodies.ts';
import { type CloudLayer, type CloudSky, weather as weatherOf } from '../../ink/clouds.ts';
import { copyText, report } from '../../ink/diag.ts';
import {
  type Camera,
  COMPRESSION_RADIUS,
  cameraAtEye,
  compress,
  DEFAULT_EYE,
  drop,
  type Eye,
  type Frame,
  hex,
  NO_SWAY,
  type Projection,
  projection,
  radiusAt,
  type Scene,
  type Wind,
} from '../../ink/index.ts';
import { setOverride, setWorld, worldNumber } from '../../ink/number.ts';
import { sunWay } from '../home-kit.ts';
import { landHeights, ground as makeGround, person as makePerson, readHeight, rebuildWorld } from '../land.ts';
import { demo, page, size } from './study.ts';
import { LEAF_COLOUR, LEAF_MATERIAL, leavesAt, makeTree, WOOD_COLOUR, WOOD_MATERIAL, woodAt } from './tree.ts';
import { makeTufts, tuftsAt } from './tufts.ts';

const TAU = Math.PI * 2;
const add3 = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const ELEVATION = (35 * Math.PI) / 180;
const BREATH_MS = 10000;
/** the breath's steps a second: the scene draws when something changes, so the sway is a change this often (the GPU bends the drops; nothing is laid out again) */
const BREATH_RATE = 15;
let breath = 0;
/** a portrait screen is narrow across the lens: the default look turns toward the bay and the range, and tilts up so the crown and sky fit */
const portrait = (): boolean => innerHeight > innerWidth;
const TURN0 = (238 * Math.PI) / 180;
const turnDefault = (): number => TURN0 + (portrait() ? (PORTRAIT_TURN * Math.PI) / 180 : 0);
const tiltDefault = (): number => (portrait() ? PORTRAIT_TILT : 8); // up: the mountains fill the view while their shape is worked on
const PORTRAIT_TURN = 6;
const PORTRAIT_TILT = 4;
const state: {
  turn: number;
  phase: number;
  squeeze: number;
  clouds: number;
  weather: number;
  age: number;
  latitude: number;
} = {
  clouds: -1,
  weather: worldNumber(),
  turn: turnDefault(),
  phase: 0.38,
  squeeze: 1,
  /** the moon's age in days since new (keeps counting; read modulo 29.5) and its latitude in degrees off the sun's path: a full moon a little off the path, as most are */
  age: 14.77,
  latitude: 3,
};

const DEG = Math.PI / 180;
/** the viewers' own cameras: the eye's lens (degrees across the longer side) and tilt (degrees, up is positive); the overview's distance (a multiple of the usual) and the point it looks at, on the ground */
const FOV0 = 60;
const view: { fov: number; tilt: number; dist: number; pan: [number, number] } = {
  fov: FOV0,
  tilt: tiltDefault(),
  dist: 1,
  pan: [0, 0],
};
/** each view's scene, camera reset and own turn; only the view on show is drawn */
const scenes: Record<string, Scene> = {};
const resets: Record<string, () => void> = {};
const turns: Record<string, number> = {};
let showing = 'eye';
let drawn = (): void => undefined;
const drawAll = (): void => {
  scenes[showing]?.draw();
  drawn();
};
const redraw = drawAll;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** one setter for each value, holding its limits; everything that moves the value calls it */
function setTurn(deg: number): void {
  const d = ((deg % 360) + 360) % 360;
  state.turn = d * DEG;
  redraw();
}
function setFov(deg: number): void {
  view.fov = clamp(deg, 20, 90);
  redraw();
}
function setTilt(deg: number): void {
  view.tilt = clamp(deg, -80, 80);
  redraw();
}
function setDist(multiple: number): void {
  view.dist = clamp(multiple, 0.3, 3);
  redraw();
}
function setPan(x: number, z: number): void {
  const r = radiusAt(state.squeeze);
  const m = Math.hypot(x, z);
  const k = m > r ? r / m : 1;
  view.pan = [x * k, z * k];
  redraw();
}
/** the angle on screen, in radians */
const turnAt = (_f: { t: number }): number => state.turn;

const t0 = performance.now();
if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
  setInterval(() => {
    breath = (((performance.now() - t0) / BREATH_MS) * TAU) % TAU;
    drawAll();
  }, 1000 / BREATH_RATE);
setWorld(Number(new URLSearchParams(location.hash.slice(1)).get('world') ?? 0));
/** `shape=1` (the default for now; `shape=0` turns it off) lowers the ambient on land to about 0.35 and halves the aerial haze, so lit and shaded faces read: a study switch */
study.shape = new URLSearchParams(location.hash.slice(1)).get('shape') === '0' ? 0 : 1;
/** the plants (tree, grass, flowers) are drawn only when the hash says `plants=1`: off while the land's shape is worked on */
const PLANTS = new URLSearchParams(location.hash.slice(1)).get('plants') === '1';
/** where the person stands: the one eye of the page. A link can move it: land.html#eye=40,-25 (x east, z north, in metres; stands on the ground there) */
const eye: Eye = (() => {
  const [x = 0, z = 0] = (new URLSearchParams(location.hash.slice(1)).get('eye') ?? '0,0').split(',').map(Number);
  return x || z
    ? { at: [x, DEFAULT_EYE.at[1] + readHeight(Math.hypot(x, z), Math.atan2(z, x)), z], up: DEFAULT_EYE.up }
    : DEFAULT_EYE;
})();
let ground = makeGround(1, eye);
let landAir = landHeights();
const grown = (): number => radiusAt(state.squeeze) / COMPRESSION_RADIUS;
/** the sun and moon circle a little beyond the disk's rim, at every compression */
const orbit = (): number => 1.25 * radiusAt(state.squeeze);
const standing = makePerson();
type V = [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** pixels to the metre at the disk's centre in the usual overview */
const scaleOutside = (w: number, h: number): number =>
  Math.min((0.75 * w) / (2 * radiusAt(state.squeeze)), (0.8 * h) / (100 * grown()));
/** the camera outside: 35 degrees above the horizontal, a long lens, looking at the centre, turned about the disk by `turn` */
function outside(turn: number, f: Frame): Camera {
  const px = eye.at[0] + view.pan[0];
  const pz = eye.at[2] + view.pan[1];
  const out: V = [Math.sin(turn) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(turn) * Math.cos(ELEVATION)];
  // the disk, 2A across, fills three quarters of the width
  const k = scaleOutside(f.w, f.h);
  const D = 2400 * grown();
  const Z = D * view.dist;
  return {
    at: [px + out[0] * Z, out[1] * Z, pz + out[2] * Z],
    to: [px, 0, pz],
    fov: 2 * Math.atan(f.h / 2 / (k * D)),
    centre: [0.5, 0.53],
  };
}
/** the camera at the person's eye, level, an equirectangular lens, 60 degrees across the longer side (the picture pans: turning shifts it sideways), looking where the overview camera looks away from itself (screen-up there is forward here), so the two turn together */
function atEye(turn: number, f: Frame): Camera {
  const p = view.tilt * DEG;
  const look: V = [-Math.sin(turn) * Math.cos(p), Math.sin(p), -Math.cos(turn) * Math.cos(p)];
  return cameraAtEye(eye, look, {
    fov: 2 * Math.atan(f.h / 2 / (Math.max(f.w, f.h) / 2 / Math.tan((view.fov * DEG) / 2))),
    near: 0.4,
    lens: 'equirectangular',
  });
}

let airLit: { at: string; light: SkyLight } | undefined;
/** the one light from the air for the sun's and moon's places (kept while they stay put) */
const skyLightAt = (w: V, m: V): SkyLight => {
  const at = `${w.map((c) => c.toFixed(4))}|${m.map((c) => c.toFixed(4))}`;
  if (!airLit || airLit.at !== at) airLit = { at, light: lightFromAir(w, moonSky(w, m), eye) };
  return airLit.light;
};
/** the weather: the day's cloud layers and dust from its number; Clouds (0 to 1) replaces every layer's coverage, below 0 it is the day's */
let todays: { key: string; w: ReturnType<typeof weatherOf> } | undefined;
const weatherNow = (): ReturnType<typeof weatherOf> => {
  const n = state.weather;
  const key = `${n}|${state.clouds}`;
  if (todays?.key !== key) todays = { key, w: weatherOf(n, state.clouds < 0 ? undefined : state.clouds) };
  return todays.w;
};
/** the wind drifts the clouds with the sun's time: one turn of the sun is a day */
const skyAt = (_f: Frame): CloudSky => ({
  layers: covered(withCirrus(weatherNow().layers)),
  time: state.phase * 86400,
});
/** Clouds, when set, is every layer's coverage, the high one's too; a layer with none is not drawn (0 is a clear sky) */
const covered = (layers: readonly CloudLayer[]): readonly CloudLayer[] =>
  state.clouds < 0 ? layers : layers.map((l) => ({ ...l, coverage: state.clouds })).filter((l) => l.coverage > 0);
/** a thin high layer on the day's wind: 9 km, long cells combed along it, feathered; added when the day has none that high */
const withCirrus = (layers: readonly CloudLayer[]): readonly CloudLayer[] => {
  if (layers.some((l) => l.height > 5000)) return layers;
  const w = layers[0]?.wind ?? [6, 2];
  const k = 3 / Math.max(Math.hypot(w[0], w[1]), 1e-3);
  return [
    ...layers,
    {
      height: 9000,
      coverage: 0.3,
      shape: 0.58,
      density: 0.05,
      wind: [w[0] * k, w[1] * k],
      offset: [31000, 17000],
      stretch: 6,
      fibre: 1,
    },
  ];
};
/** the sun's value keeps counting through the days; its way is one circle a day */
const sunAt = (_f: Frame): V => sunWay(((state.phase % 1) + 1) % 1);
/** the moon: on the sun's path run back by its age, then off the path by its latitude. The path turns about (-0.8, 0, 0.6), sunrise x up. */
const moonAt = (f: Frame): V => placeMoon(sunAt(f), [-0.8, 0, 0.6], state.age, state.latitude).direction;
const heightOfSun = (f: Frame): number => sunAt(f)[1] / 0.55;
/** the tree, grown once by the plant code (growth.ts), standing 3.5 m from the person; 5.5 m tall */
const TREE_AT: [number, number] = [1.85, 2.97];
const tree = makeTree(20260612, 5.5);
/** the ground cover: tufts of grass within 40 m of the eye, each from its world cell, on land above the beach band, from one number */
const tufts = makeTufts(
  20260613,
  1800,
  40,
  [eye.at[0], eye.at[2]],
  (x, z) => readHeight(Math.hypot(x, z), Math.atan2(z, x)) > -7.5,
);

/** the stars' directions: one number, 800 points on a sphere */
const STARS: V[] = (() => {
  let n = 20260612;
  const rnd = (): number => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 800 }, (): V => {
    const y = 2 * rnd() - 1;
    const a = TAU * rnd();
    const r = Math.sqrt(1 - y * y);
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });
})();

/** One view of the one land, sun and moon at the one moment: from outside, or from the person's eye, turning with it. */
function viewer(id: string, fromEye: boolean): void {
  let litKey = '';
  let lastDir: V | undefined;
  /** this view's camera: the scene's one camera, named in its inputs */
  const camera = (f: Frame): Camera => (fromEye ? atEye(turnAt(f), f) : outside(turnAt(f), f));
  const where = (l: Projection, w: V): [number, number] | undefined => {
    const [ox, oy, oz] = fromEye ? eye.at : [0, 0, 0];
    const q = l.project([ox + w[0] * orbit(), oy + w[1] * orbit(), oz + w[2] * orbit()]);
    return q ? [q[0], q[1]] : undefined;
  };

  /** the light the sun and moon give (the sky itself is a thing in the scene) */
  const lit = (s: Scene, f: Frame): void => {
    const w = sunAt(f);
    const h = heightOfSun(f);
    const l = projection(camera(f), f);
    const air = skyLightAt(w, moonAt(f));
    const dir = air.key.direction;
    const toCamera: V = [dot(dir, l.right), dot(dir, l.up), dot(dir, l.out)];
    const key = `${h.toFixed(3)}|${state.age}|${state.latitude}`;
    if (litKey !== key || !lastDir || lastDir.some((c, i) => Math.abs(c - (toCamera[i] ?? 0)) > 1e-3)) {
      litKey = key;
      lastDir = toCamera;
      s.set({
        night: h < 0.04 || moonSky(w, moonAt(f)).sunShare < 0.05, // the sun is down, or covered by the moon
        // one light from the air: the key's colour and the ambient's colour and share are the air's; the amount is still today's
        ambient: study.shape && h >= 0.04 ? air.ambient.share * 0.43 : air.ambient.share,
        ambientColour: air.ambient.colour,
        key: { direction: toCamera, strength: study.shape && h >= 0.04 ? 0.75 : 1, colour: air.key.colour }, // how much light there is, the exposure and the light at the eye say
      });
    }
  };

  const made = demo(id, build, { night: false, live: false, clock: () => performance.now() - t0 });
  const name = fromEye ? 'eye' : 'overview';
  scenes[name] = made;
  made.canvas.style.background = '#000';
  resets[name] = steer(made.canvas, fromEye);

  function build(s: Scene): void {
    /** the stars laid out again only when the camera, the size or the compression changes (not for the sun) */
    const starsKept = <T>(make: (f: Frame) => T): ((f: Frame) => T) => {
      let key = '';
      let out: T;
      return (f) => {
        const k = `${projection(camera(f), f).key}|${state.squeeze}`;
        if (k !== key || out === undefined) {
          key = k;
          out = make(f);
        }
        return out;
      };
    };
    s.set({ camera: s.add({ camera }), eye });
    // the air: sunlight scattered by a gas, about the person's eye at the centre; the dark beyond is the canvas, black
    s.add({
      air: {
        sun: sunAt,
        moon: moonAt,
        get land() {
          return landAir;
        },
        dust: () => weatherNow().dust,
        clouds: skyAt,
      },
    });
    // the stars: drops that glow, on a sphere far beyond the air, placed by one number; never smaller than a pixel
    s.add({
      depth: -4,
      material: { glow: 1, colour: hex('#9aa4b8') },
      drops: starsKept((f) => {
        const l = projection(camera(f), f);
        const R = 20 * radiusAt(state.squeeze);
        const [ox, oy, oz] = fromEye ? eye.at : [0, 0, 0];
        return STARS.flatMap((d) => {
          const q = l.project([ox + d[0] * R, oy + d[1] * R, oz + d[2] * R]);
          return q ? [drop(q[0], q[1], 1.6)] : [];
        });
      }),
    });
    s.add({
      depth: 0,
      material: { colour: hex('#8a9a63') },
      mesh: () => ({
        pos: ground.pos,
        nrm: ground.nrm,
        tri: ground.tri,
        occlusion: ground.occlusion,
        colour: ground.colour,
        world: ground.world,
      }),
    });
    // no sea for now: ground.sea is kept for when it comes back
    if (PLANTS) {
      // `plants=1` in the hash brings them: the land, the water, the sky's bodies and the light alone
      // the tree: every point at its real place, through the compression; the page's breath sways it, more toward the top
      const base = readHeight(Math.hypot(...TREE_AT), Math.atan2(TREE_AT[1], TREE_AT[0]));
      const origin: V = [TREE_AT[0], base, TREE_AT[1]];
      // the wind: the tree leans more toward its top, and each leaf swings on its own bone with its own lag (on the GPU, ink/sway.ts)
      const wind = (): Wind => ({
        amount: Math.sin(breath),
        phase: breath,
        base: origin[1],
        height: 5.5,
        lean: 0.18,
        toward: [1, 0.4],
        swing: 0.28,
        across: [-0.37, 0, 0.93],
      });
      // the grass: the same wind with no lean of its own; each blade drop swings about its tuft's foot, tips more than roots
      const grassWind = (): Wind => ({ ...wind(), lean: 0, swing: 0.3 });
      const shift = (p: V): V => compress(p[0], p[1], p[2], COMPRESSION_RADIUS, state.squeeze, eye) as V;
      /** detail by size on the page: a leaf's drops are its whole self when it is more than a few pixels, its blade alone when small, a few drops when tiny */
      const lodOf = (f: Frame): { key: number; level: (i: number) => number } => {
        const cam = camera(f);
        const unit = f.h / 2 / Math.tan(cam.fov / 2);
        const at = cam.at as V;
        const level = (i: number): number => {
          const lf = tree.leaves[i] as { at: V; len: number };
          const d = Math.hypot(
            origin[0] + lf.at[0] - at[0],
            origin[1] + lf.at[1] - at[1],
            origin[2] + lf.at[2] - at[2],
          );
          const px = (lf.len * unit) / Math.max(d, 0.3);
          return px >= 26 ? 0 : px >= 8 ? 1 : 2;
        };
        return { key: Math.round(Math.log2(unit) * 3), level };
      };
      /** a tree layer laid out again only when the compression or the size step on the page changes (not for the sun, light, turn: the renderer puts those on the page) */
      const kept = <T>(make: (f: Frame, lod: ReturnType<typeof lodOf>) => T, byLod = false): ((f: Frame) => T) => {
        let key = '';
        let out: T;
        return (f) => {
          const lod = lodOf(f);
          const k = `${state.squeeze}|${byLod ? lod.key : ''}`;
          if (k !== key || out === undefined) {
            key = k;
            out = make(f, lod);
          }
          return out;
        };
      };
      s.add({
        depth: 0.5,
        material: { colour: WOOD_COLOUR, ...WOOD_MATERIAL },
        wind,
        drops: kept(() => woodAt(tree, (p: V) => shift(add3(origin, p))).map((d) => ({ ...d, sway: NO_SWAY }))),
      });
      s.add({
        depth: 0.5,
        material: { colour: LEAF_COLOUR, opacity: 1, ...LEAF_MATERIAL },
        wind,
        drops: kept((_f, lod) => leavesAt(tree, origin, shift, lod.level), true),
      });
      // the grass: full tufts within 7 m of the eye, the far row's tuft beyond
      s.add({
        depth: 0.5,
        material: { colour: LEAF_COLOUR, ...LEAF_MATERIAL },
        wind: grassWind,
        drops: kept((f) => {
          const at = camera(f).at as V;
          return tuftsAt(
            tufts,
            (tf) =>
              shift([tf.at[0], readHeight(Math.hypot(tf.at[0], tf.at[2]), Math.atan2(tf.at[2], tf.at[0])), tf.at[2]]),
            (tf) => {
              const d = Math.hypot(tf.at[0] - at[0], tf.at[2] - at[2]);
              return d < 1.8 ? 0 : d < 5 ? 1 : d < 14 ? 2 : 3;
            },
          );
        }, true),
      });
    }
    if (!fromEye) {
      s.add({ depth: 0, material: { colour: hex('#2a2520') }, mesh: () => ({ ...ground.rim }) });
      s.add({ depth: 0, material: { colour: hex('#e6dfcc') }, mesh: () => ({ ...standing }) });
    }
    /** a disc is drawn in front of the land when it is nearer the overview camera than the land's centre, behind otherwise (depth is fixed per thing, so two things, one of which shows) */
    const disc = (colour: string, way: (f: Frame) => V, mass: number, glow: number, first = false): void => {
      for (const front of fromEye ? [false] : [false, true]) {
        s.add({
          depth: front ? 3 : -3,
          material: { glow, colour: hex(colour) },
          drops: (f) => {
            if (first && !front) lit(s, f);
            if (fromEye) return []; // the air draws the eye's sun and moon
            const w = way(f);
            if (!fromEye && dot(w, camera(f).at as V) > 0 !== front) return [];
            const at = where(projection(camera(f), f), w);
            if (!at) return [];
            return [drop(at[0], at[1], (size(f) * mass) ** 2)];
          },
        });
      }
    };
    disc('#fff3c8', sunAt, 0.03, 1, true);
    disc('#dfe6f5', moonAt, 0.024, 0); // the moon: a plain disc, no glow
  }
}

/** One finger or the mouse looks (the eye) or turns the land (the overview); two fingers pinch to zoom, and pan the overview; Ctrl+wheel zooms; double-tap resets. Returns the view's reset. */
function steer(canvas: HTMLCanvasElement, fromEye: boolean): () => void {
  const reset = (): void => {
    if (fromEye) {
      view.fov = FOV0;
      view.tilt = tiltDefault();
    } else {
      view.dist = 1;
      view.pan = [0, 0];
    }
    redraw();
  };

  // pointers
  const down = new Map<number, [number, number]>();
  type Start = {
    x: number;
    y: number;
    turn: number;
    tilt: number;
    fov: number;
    dist: number;
    pan: [number, number];
    span: number;
  };
  let start: Start = { x: 0, y: 0, turn: 0, tilt: 0, fov: 0, dist: 1, pan: [0, 0], span: 1 };
  let moved = false;
  let panning = false;
  let lastTap = { t: -1e9, x: 0, y: 0 };
  const centre = (): [number, number] => {
    const ps = [...down.values()];
    return [ps.reduce((a, p) => a + p[0], 0) / ps.length, ps.reduce((a, p) => a + p[1], 0) / ps.length];
  };
  const spread = (): number => {
    const [a = [0, 0], b = [0, 0]] = [...down.values()];
    return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
  };
  const rebase = (): void => {
    const [x, y] = centre();
    start = {
      x,
      y,
      turn: state.turn / DEG,
      tilt: view.tilt,
      fov: view.fov,
      dist: view.dist,
      pan: [...view.pan],
      span: spread(),
    };
  };
  /** move the point the overview looks at, so the land follows a drag of (dx, dy) pixels */
  const panBy = (dx: number, dy: number): void => {
    const t = state.turn;
    const k = scaleOutside(canvas.clientWidth, canvas.clientHeight);
    const across = (start.dist / k) * dx;
    const along = (start.dist / k / Math.sin(ELEVATION)) * dy;
    // the land moves right by dx and up the picture by -dy; the look-at point moves the other way
    setPan(
      start.pan[0] - (Math.cos(t) * across + Math.sin(t) * along),
      start.pan[1] - (-Math.sin(t) * across + Math.cos(t) * along),
    );
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    down.set(e.pointerId, [e.clientX, e.clientY]);
    moved = down.size > 1;
    panning = !fromEye && e.pointerType === 'mouse' && e.shiftKey;
    rebase();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId)) return;
    down.set(e.pointerId, [e.clientX, e.clientY]);
    const [cx, cy] = centre();
    const dx = cx - start.x;
    const dy = cy - start.y;
    if (down.size >= 2) {
      moved = true;
      const zoom = start.span / spread();
      if (fromEye) setFov(start.fov * zoom);
      else {
        setDist(start.dist * zoom);
        panBy(dx, dy);
      }
      return;
    }
    if (!moved) {
      if (Math.hypot(dx, dy) < 4) return;
      moved = true;
      rebase();
      return;
    }
    if (panning) panBy(dx, dy);
    else if (fromEye) {
      // the scene follows the finger: dragging right looks left (turn grows), dragging down looks up
      const across = view.fov / Math.max(canvas.clientWidth, canvas.clientHeight);
      setTurn(start.turn + dx * across);
      setTilt(start.tilt + dy * across);
    } else setTurn(start.turn - (dx * 180) / canvas.clientWidth);
  });
  const lift = (e: PointerEvent): void => {
    if (!down.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && !moved && down.size === 0) {
      const t = performance.now();
      if (t - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        reset();
        lastTap = { t: -1e9, x: 0, y: 0 };
      } else lastTap = { t, x: e.clientX, y: e.clientY };
    }
    if (down.size > 0) {
      rebase();
      moved = true;
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const zoom = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
      if (fromEye) setFov(view.fov * zoom);
      else setDist(view.dist * zoom);
    },
    { passive: false },
  );
  return reset;
}

viewer('land-view', false);
viewer('eye-view', true);
const hash = new URLSearchParams(location.hash.slice(1));
showing = hash.get('view') === 'overview' ? 'overview' : 'eye';
turns['eye'] = turns['overview'] = state.turn;
const clock = (v: number): string => {
  const m = Math.round(((((v * 24 + 6) % 24) + 24) % 24) * 60) % 1440;
  if (m === 0) return 'midnight';
  if (m === 720) return 'noon';
  const hour = Math.floor(m / 60) % 12 || 12;
  return `${hour}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${m < 720 ? 'am' : 'pm'}`;
};
const shell = page({
  views: ['eye', 'overview'],
  view: showing,
  change: (v, was) => {
    turns[was] = state.turn;
    showing = v;
    state.turn = turns[v] ?? state.turn;
    drawAll();
  },
  reset: (v) => resets[v]?.(),
  about: (document.getElementById('about') as HTMLTemplateElement).innerHTML,
  diagnostics: () => diagnosticsLines(),
  report,
  pose: {
    get: () => ({ turn: state.turn / DEG, tilt: view.tilt }),
    set: (turn, tilt) => {
      if (turn !== undefined) setTurn(turn);
      if (tilt !== undefined) setTilt(tilt);
    },
  },
  copy: copyText,
});
drawn = shell.drawn;
drawn();
const sun = shell.control({
  name: 'sun',
  value: state.phase,
  steps: { min: -Infinity, max: Infinity, step: 1 / 48 },
  views: ['eye', 'overview'],
  cycle: 1,
  show: clock,
  set: (v) => {
    state.phase = v;
    drawAll();
  },
});
const weatherControl = shell.control({
  name: 'weather',
  value: state.weather,
  steps: { min: -Infinity, max: Infinity, step: 1 },
  views: ['eye', 'overview'],
  show: (v) => String(Math.round(v)),
  set: (v) => {
    state.weather = Math.round(v);
    setOverride('weather', state.weather);
    drawAll();
  },
});
const cloudsControl = shell.control({
  name: 'clouds',
  value: state.clouds,
  steps: { min: -0.05, max: 1, step: 0.05 },
  views: ['eye', 'overview'],
  show: (v) => (v < 0 ? "The day's" : `${Math.round(v * 100)}%`),
  set: (v) => {
    state.clouds = v < 0 ? -1 : v;
    drawAll();
  },
});
const moonAge = shell.control({
  name: 'moon',
  value: state.age,
  steps: { min: -Infinity, max: Infinity, step: 0.5 },
  views: ['eye', 'overview'],
  cycle: SYNODIC_DAYS,
  show: (v) => `day ${(Math.round(v * 10) / 10).toFixed(1)}`,
  set: (v) => {
    state.age = v;
    drawAll();
  },
});
const moonLatitude = shell.control({
  name: 'latitude',
  value: state.latitude,
  steps: { min: -MOON_TILT, max: MOON_TILT, step: 0.1 },
  views: ['eye', 'overview'],
  show: (v) => `${v.toFixed(1)}\u00b0`,
  set: (v) => {
    state.latitude = v;
    drawAll();
  },
});
const squeeze = shell.control({
  name: 'compression',
  value: state.squeeze,
  steps: { min: 0, max: 1, step: 0.01 },
  views: ['overview'],
  show: (v) => (v <= 0 ? 'Real' : v >= 1 ? 'Compressed' : `${Math.round(v * 100)}%`),
  set: (v) => {
    state.squeeze = v;
    ground = makeGround(v, eye);
    drawAll();
  },
});
const world = shell.control({
  name: 'world',
  value: worldNumber(),
  steps: { min: 0, max: 99999, step: 1 },
  typed: true,
  views: ['eye', 'overview'],
  set: (v) => {
    setWorld(v);
    const ms = rebuildWorld();
    ground = makeGround(state.squeeze, eye);
    landAir = landHeights();
    (window as unknown as { worldMs: number }).worldMs = ms;
    const h = new URLSearchParams(location.hash.slice(1));
    h.set('world', String(v));
    history.replaceState(null, '', `#${h}`);
    drawAll();
  },
});
(window as unknown as { land: typeof state & { view: typeof view } }).land = Object.assign(state, {
  view,
  setSun: sun.set,
});
// a link can set the view: land.html#turn=120&sun=0.47&view=overview
if (hash.has('turn')) setTurn(Number(hash.get('turn')));
turns['eye'] = turns['overview'] = state.turn;
if (hash.has('compression')) squeeze.set(Number(hash.get('compression')));
if (hash.has('sun')) sun.set(Number(hash.get('sun')));
if (hash.has('weather')) weatherControl.set(Number(hash.get('weather')));
if (hash.has('clouds')) cloudsControl.set(Number(hash.get('clouds')));
if (hash.has('tilt')) view.tilt = Number(hash.get('tilt'));
if (hash.has('fov')) setFov(Number(hash.get('fov')));
if (hash.has('age')) moonAge.set(Number(hash.get('age')));
if (hash.has('latitude')) moonLatitude.set(Number(hash.get('latitude')));
void loadMoonMap().then(() => drawAll()); // the moon's map has arrived: draw it
void world;
if (location.hash.includes('shot')) {
  const c = document.getElementById('land-view') as HTMLCanvasElement;
  c.style.cssText += ';position:fixed;left:0;top:0;width:1280px;height:720px;z-index:9;border-radius:0';
}

const r3 = (v: readonly number[]): string => v.map((x) => Number(x.toPrecision(5))).join(' ');
function diagnosticsLines(): [string, string | number][] {
  const w = sunWay(((state.phase % 1) + 1) % 1);
  const m = moonAt(undefined as unknown as Frame);
  const l = lightFromAir(w, moonSky(w, m), eye);
  const e = exposureFromAir(w, l, phaseLevel(moonSky(w, m)), eye);
  return [
    ['sun phase (keeps counting; read modulo 1)', state.phase],
    ['moon age (days; read modulo 29.5)', state.age],
    ['moon latitude (degrees)', state.latitude],
    [
      'debug term (hash #debug=N paints one term of the light: 1 albedo, 2 key x vis, 3 reach, 4 ambient, 5 open, 6 ridge/deck vis, 7 air, 8 mesh coverage, 9 kind; 10 no deck shadow, 11 no ridge shadow, 12 key visibility, 13 height)',
      location.hash.match(/debug=(\d+)/)?.[1] ?? 'off',
    ],
    ['eye (hash #eye=x,z moves it: metres east, north)', r3(eye.at)],
    ['view', showing],
    ['compression', state.squeeze],
    ['turn (degrees, both views)', Number((state.turn / DEG).toFixed(2))],
    ['eye tilt (degrees)', view.tilt],
    ['eye zoom (lens degrees across the longer side)', view.fov],
    ['overview zoom (distance multiple)', view.dist],
    ['overview pan', r3(view.pan)],
    ['key colour', r3(l.key.colour)],
    ['key amount', Number(l.key.amount.toPrecision(5))],
    ['key direction', r3(l.key.direction)],
    ['ambient colour', r3(l.ambient.colour)],
    ['ambient share', Number(l.ambient.share.toPrecision(5))],
    ['ambient amount', Number(l.ambient.amount.toPrecision(5))],
    ['exposure light', Number(e.light.toPrecision(5))],
    ['exposure', Number(e.exposure.toPrecision(5))],
    ['night', Number(e.night.toPrecision(5))],
  ];
}
