import { exposureFromAir, lightFromAir, type SkyLight } from '../../ink/air.ts';
import { diagnosticsButton } from '../../ink/diag.ts';
import {
  type Camera,
  COMPRESSION_RADIUS,
  compress,
  drop,
  EYE,
  type Frame,
  hex,
  type Projection,
  projection,
  radiusAt,
  type Scene,
  stroke,
} from '../../ink/index.ts';
import { growTree } from '../growth.ts';
import { sunWay } from '../home-kit.ts';
import { heightAt, landHeights, ground as makeGround, person as makePerson } from '../land.ts';
import { demo, size } from './study.ts';

const el = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
const TAU = Math.PI * 2;
const ELEVATION = (35 * Math.PI) / 180;
const BREATH_MS = 10000;
/** the breath in steps of a cycle: the scene draws when something changes, so the sway is a change 15 times a second */
const BREATH_STEPS = 150;
let breathStep = 0;
const state: { turn: number; phase: number; squeeze: number } = {
  turn: (20 * Math.PI) / 180,
  phase: 0.38,
  squeeze: 1,
};

const DEG = Math.PI / 180;
/** the viewers' own cameras: the eye's lens (degrees across the width) and tilt (degrees, up is positive); the overview's distance (a multiple of the usual) and the point it looks at, on the ground */
const FOV0 = 60;
const view: { fov: number; tilt: number; dist: number; pan: [number, number] } = {
  fov: FOV0,
  tilt: 0,
  dist: 1,
  pan: [0, 0],
};
const scenes: Scene[] = [];
const drawAll = (): void => {
  for (const s of scenes) s.draw();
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
    const k = Math.floor(((performance.now() - t0) / BREATH_MS) * BREATH_STEPS) % BREATH_STEPS;
    if (k === breathStep) return;
    breathStep = k;
    drawAll();
  }, 33);
let ground = makeGround();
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
  const [px, pz] = view.pan;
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
/** the camera at the person's eye, level, a 60 degree lens (across the width), looking where the overview camera looks away from itself (screen-up there is forward here), so the two turn together */
function atEye(turn: number, f: Frame): Camera {
  const p = view.tilt * DEG;
  const look: V = [-Math.sin(turn) * Math.cos(p), Math.sin(p), -Math.cos(turn) * Math.cos(p)];
  const eye: V = [0, EYE, 0];
  return {
    at: eye,
    to: [eye[0] + look[0], eye[1] + look[1], eye[2] + look[2]],
    fov: 2 * Math.atan(f.h / 2 / (f.w / 2 / Math.tan((view.fov * DEG) / 2))),
    near: 0.4,
  };
}

let airLit: { at: number; light: SkyLight } | undefined;
/** the one light from the air for a sun direction (kept while the sun stays put) */
const skyLightAt = (w: V): SkyLight => {
  if (!airLit || Math.abs(airLit.at - w[1]) > 1e-4) airLit = { at: w[1], light: lightFromAir(w) };
  return airLit.light;
};
const sunAt = (_f: Frame): V => sunWay(state.phase);
const heightOfSun = (f: Frame): number => sunAt(f)[1] / 0.55;
/** the tree, grown once by the plant code (growth.ts), standing 3.5 m from the person; 5.5 m tall */
const TREE_AT: [number, number] = [2.2, 2.7];
const tree = growTree(20260612, 5.5);
const WOOD = hex('#5f4d3e');
const LEAF = hex('#4b7932');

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
    const up = fromEye ? EYE : 0;
    const q = l.project([w[0] * orbit(), up + w[1] * orbit(), w[2] * orbit()]);
    return q ? [q[0], q[1]] : undefined;
  };

  /** the light the sun and moon give (the sky itself is a thing in the scene) */
  const lit = (s: Scene, f: Frame): void => {
    const w = sunAt(f);
    const h = heightOfSun(f);
    const l = projection(camera(f), f);
    const air = skyLightAt(w);
    const dir = air.key.direction;
    const toCamera: V = [dot(dir, l.right), dot(dir, l.up), dot(dir, l.out)];
    const key = `${h.toFixed(3)}`;
    if (litKey !== key || !lastDir || lastDir.some((c, i) => Math.abs(c - (toCamera[i] ?? 0)) > 1e-3)) {
      litKey = key;
      lastDir = toCamera;
      s.set({
        night: h < 0.04,
        // one light from the air: the key's colour and the ambient's colour and share are the air's; the amount is still today's
        ambient: air.ambient.share,
        ambientColour: air.ambient.colour,
        key: { direction: toCamera, strength: 1, colour: air.key.colour }, // how much light there is, the exposure and the light at the eye say
      });
    }
  };

  const made = demo(id, build, { night: false, live: false, clock: () => performance.now() - t0 });
  scenes.push(made);
  made.canvas.style.background = '#000';
  steer(made.canvas, fromEye);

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
    s.set({ camera: s.add({ camera }) });
    // the air: sunlight scattered by a gas, about the person's eye at the centre; the dark beyond is the canvas, black
    s.add({ air: { sun: sunAt, land: landHeights() } });
    // the stars: drops that glow, on a sphere far beyond the air, placed by one number; never smaller than a pixel
    s.add({
      depth: -4,
      material: { glow: 1, colour: hex('#9aa4b8') },
      drops: starsKept((f) => {
        const l = projection(camera(f), f);
        const R = 20 * radiusAt(state.squeeze);
        const up = fromEye ? EYE : 0;
        return STARS.flatMap((d) => {
          const q = l.project([d[0] * R, up + d[1] * R, d[2] * R]);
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
    s.add({
      depth: 0,
      material: { colour: hex('#3a7a80'), opacity: 0.82, sheen: 0.9 },
      mesh: () => ({ ...ground.sea }),
    });
    // the tree: every point at its real place, through the compression; the page's breath sways it, more toward the top
    const base = heightAt(Math.hypot(...TREE_AT), Math.atan2(TREE_AT[1], TREE_AT[0]));
    const swayed = (_f: Frame) => {
      const w = Math.sin((TAU * breathStep) / BREATH_STEPS);
      return (p: V): V => {
        const k = (p[1] / 5.5) ** 2 * 0.18 * w;
        return compress(
          TREE_AT[0] + p[0] + k,
          base + p[1],
          TREE_AT[1] + p[2] + 0.4 * k,
          COMPRESSION_RADIUS,
          state.squeeze,
        );
      };
    };
    /** a tree layer laid out again only when the breath step, the compression or the eye's place changes (not for the sun, turn or size) */
    const kept = <T>(make: (f: Frame) => T): ((f: Frame) => T) => {
      let key = '';
      let out: T;
      return (f) => {
        const k = `${breathStep}|${state.squeeze}|${camera(f).at.join(',')}`;
        if (k !== key || out === undefined) {
          key = k;
          out = make(f);
        }
        return out;
      };
    };
    s.add({
      depth: 0.5,
      material: { colour: WOOD },
      drops: kept((f) => {
        const at = swayed(f);
        return tree.axes.flatMap((ax: { pts: V[]; w0: number }) =>
          stroke(ax.pts.map(at), (u) => ax.w0 * (1 - 0.8 * u) + 0.012),
        );
      }),
    });
    s.add({
      depth: 0.5,
      material: { colour: LEAF, opacity: 0.9, translucency: 0.5 },
      drops: kept((f) => {
        const at = swayed(f);
        const eye = camera(f).at;
        return tree.leaves.flatMap((lf: { at: V; dir: V; n: V; len: number }) => {
          const along = (q: number): V => [
            lf.at[0] + lf.dir[0] * lf.len * q,
            lf.at[1] + lf.dir[1] * lf.len * q - 0.25 * lf.len * q * q,
            lf.at[2] + lf.dir[2] * lf.len * q,
          ];
          const path = [0, 0.25, 0.5, 0.75, 1].map((q) => at(along(q)));
          const mid = path[2] as V;
          const toEye: V = [eye[0] - mid[0], eye[1] - mid[1], eye[2] - mid[2]];
          const l = Math.hypot(...toEye) || 1;
          // the leaf's facing, as a turn from the camera: its blade narrows as it turns edge-on, and shows its back when it faces away
          const turn = Math.acos(Math.max(-1, Math.min(1, dot(lf.n, toEye) / l)));
          return stroke(path, (u) => 0.42 * lf.len * Math.sin(Math.PI * u) ** 0.8, {
            orientation: () => turn,
          });
        });
      }),
    });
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
    disc('#dfe6f5', (f) => sunAt(f).map((c) => -c) as V, 0.024, 0); // the moon: a plain disc, no glow
  }
}

const isFull = (frame: HTMLElement): boolean =>
  document.fullscreenElement === frame || frame.classList.contains('full');

/** One finger or the mouse looks (the eye) or turns the land (the overview); two fingers pinch to zoom, and pan the overview; Ctrl+wheel zooms; double-tap resets. Each view has a Full screen and a Reset button. */
function steer(canvas: HTMLCanvasElement, fromEye: boolean): void {
  const frame = canvas.closest('figure') as HTMLElement;
  const touchAction = (): void => {
    canvas.style.touchAction = isFull(frame) ? 'none' : 'pan-y';
  };
  touchAction();
  const reset = (): void => {
    if (fromEye) {
      view.fov = FOV0;
      view.tilt = 0;
    } else {
      view.dist = 1;
      view.pan = [0, 0];
    }
    redraw();
  };
  // the buttons
  const bar = document.createElement('div');
  bar.className = 'viewbar';
  const button = (text: string, label: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', act);
    bar.append(b);
    return b;
  };
  button('Reset', fromEye ? 'Reset the eye view' : 'Reset the overview', reset);
  const full = button('Full screen', 'Full screen', () => {
    void (async () => {
      if (isFull(frame)) {
        frame.classList.remove('full');
        if (document.fullscreenElement === frame) await document.exitFullscreen();
      } else if (document.fullscreenEnabled && frame.requestFullscreen) {
        try {
          await frame.requestFullscreen();
        } catch {
          frame.classList.add('full');
        }
      } else frame.classList.add('full');
      changed();
    })();
  });
  const changed = (): void => {
    full.textContent = isFull(frame) ? 'Exit full screen' : 'Full screen';
    touchAction();
  };
  frame.append(bar);
  document.addEventListener('fullscreenchange', changed);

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
      const across = view.fov / canvas.clientWidth;
      setTurn(start.turn + dx * across);
      // a mouse tilts anywhere; a finger only in full screen, since inline its vertical drag scrolls the page
      if (isFull(frame) || e.pointerType === 'mouse') setTilt(start.tilt + dy * across);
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
      if (!e.ctrlKey && !isFull(frame)) return;
      e.preventDefault();
      const zoom = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
      if (fromEye) setFov(view.fov * zoom);
      else setDist(view.dist * zoom);
    },
    { passive: false },
  );
}

viewer('land-view', false);
viewer('eye-view', true);
const bind = (id: string, apply: (v: HTMLInputElement) => void): void => {
  const input = el(id);
  input.addEventListener('input', () => {
    apply(input);
    drawAll();
  });
  apply(input);
};
bind('compression', (v) => {
  state.squeeze = Number(v.value);
  ground = makeGround(state.squeeze);
  const words = state.squeeze <= 0 ? 'Real' : state.squeeze >= 1 ? 'Compressed' : `${Math.round(state.squeeze * 100)}%`;
  el('compression-value').textContent = words;
});
bind('sun-phase', (v) => {
  state.phase = Number(v.value);
});
// one step of the sun at either end of its range; the sun's way is a circle, so a step past either end comes round
for (const [id, dir] of [
  ['sun-back', -1],
  ['sun-on', 1],
] as const) {
  el(id).addEventListener('click', () => {
    const r = el('sun-phase');
    const step = Number(r.step);
    r.value = String((((Number(r.value) + dir * step) % 1) + 1) % 1);
    r.dispatchEvent(new Event('input'));
  });
}
(window as unknown as { land: typeof state & { view: typeof view } }).land = Object.assign(state, { view });
// a link can set the view: land.html#turn=120&sun=0.47
for (const part of location.hash.slice(1).split('&')) {
  const [name, value] = part.split('=');
  if (name === 'turn') {
    setTurn(Number(value));
  }
  if (name === 'compression') {
    el('compression').value = String(value);
    el('compression').dispatchEvent(new Event('input'));
  }
  if (name === 'sun') {
    state.phase = Number(value);
    el('sun-phase').value = String(value);
  }
}
if (location.hash.includes('shot')) {
  const c = document.getElementById('land-view') as HTMLCanvasElement;
  c.style.cssText += ';position:fixed;left:0;top:0;width:1280px;height:720px;z-index:9;border-radius:0';
}

const r3 = (v: readonly number[]): string => v.map((x) => Number(x.toPrecision(5))).join(' ');
diagnosticsButton(() => {
  const w = sunWay(state.phase);
  const l = lightFromAir(w);
  const e = exposureFromAir(w, l);
  return [
    ['sun phase', state.phase],
    ['compression', state.squeeze],
    ['turn (degrees, both views)', Number((state.turn / DEG).toFixed(2))],
    ['eye tilt (degrees)', view.tilt],
    ['eye zoom (lens degrees across)', view.fov],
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
});
