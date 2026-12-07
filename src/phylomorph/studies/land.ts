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
import { heightAt, ground as makeGround, person as makePerson } from '../land.ts';
import { ambientAt, css, skyAtHeight } from '../sky.ts';
import { demo, size } from './study.ts';

const el = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
const TAU = Math.PI * 2;
const ELEVATION = (35 * Math.PI) / 180;
const BREATH_MS = 10000;
const BREATHS = 14;
const state: { turn: number; turning: boolean; phase: number; moves: boolean; squeeze: number } = {
  turn: (20 * Math.PI) / 180,
  turning: true,
  phase: 0.38,
  moves: false,
  squeeze: 1,
};

const t0 = performance.now();
let ground = makeGround();
const grown = (): number => radiusAt(state.squeeze) / COMPRESSION_RADIUS;
/** the sun and moon circle a little beyond the disk's rim, at every compression */
const orbit = (): number => 1.25 * radiusAt(state.squeeze);
const standing = makePerson();
type V = [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** the camera outside: 35 degrees above the horizontal, a long lens, looking at the centre, turned about the disk by `turn` */
function outside(turn: number, f: Frame): Camera {
  const out: V = [Math.sin(turn) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(turn) * Math.cos(ELEVATION)];
  // the disk, 2A across, fills three quarters of the width
  const k = Math.min((0.75 * f.w) / (2 * radiusAt(state.squeeze)), (0.8 * f.h) / (100 * grown()));
  const D = 2400 * grown();
  return {
    at: [out[0] * D, out[1] * D, out[2] * D],
    to: [0, 0, 0],
    fov: 2 * Math.atan(f.h / 2 / (k * D)),
    centre: [0.5, 0.53],
  };
}
/** the camera at the person's eye, level, a 60 degree lens (across the width), looking where the overview camera looks away from itself (screen-up there is forward here), so the two turn together */
function atEye(turn: number, f: Frame): Camera {
  const look: V = [-Math.sin(turn), 0, -Math.cos(turn)];
  const eye: V = [0, EYE, 0];
  return {
    at: eye,
    to: [eye[0] + look[0], eye[1], eye[2] + look[2]],
    fov: 2 * Math.atan(f.h / 2 / (f.w / 2 / Math.tan(Math.PI / 6))),
    near: 0.4,
  };
}

const sunAt = (f: Frame): V => sunWay(state.moves ? (f.t / 30000) % 1 : state.phase);
const heightOfSun = (f: Frame): number => sunAt(f)[1] / 0.55;
const scenes: Scene[] = [];
/** the tree, grown once by the plant code (growth.ts), standing 3.5 m from the person; 5.5 m tall */
const TREE_AT: [number, number] = [2.2, 2.7];
const tree = growTree(20260612, 5.5);
const WOOD = hex('#5f4d3e');
const LEAF = hex('#4b7932');

/** One view of the one land, sun and moon at the one moment: from outside, or from the person's eye, turning with it. */
function viewer(id: string, fromEye: boolean): void {
  let litKey = '';
  let lastDir: V | undefined;
  const turnAt = (f: Frame): number => (state.turning ? state.turn + (TAU * f.t) / (BREATHS * BREATH_MS) : state.turn);
  /** this view's camera: the scene's one camera, named in its inputs */
  const camera = (f: Frame): Camera => (fromEye ? atEye(turnAt(f), f) : outside(turnAt(f), f));
  const where = (l: Projection, w: V): [number, number] | undefined => {
    const up = fromEye ? EYE : 0;
    const q = l.project([w[0] * orbit(), up + w[1] * orbit(), w[2] * orbit()]);
    return q ? [q[0], q[1]] : undefined;
  };

  /** the sky is the space around: its gradient by the sun's height (indigo above, peach by a low sun), and the light the sun and moon give */
  const lit = (s: Scene, f: Frame): void => {
    const w = sunAt(f);
    const h = heightOfSun(f);
    const k = skyAtHeight(h);
    const l = projection(camera(f), f);
    const at = where(l, w);
    const day = h > 0.02;
    const dir = day ? w : (w.map((c) => -c) as V);
    const toCamera: V = [dot(dir, l.right), dot(dir, l.up), dot(dir, l.out)];
    const key = `${h.toFixed(3)}`;
    if (litKey !== key || !lastDir || lastDir.some((c, i) => Math.abs(c - (toCamera[i] ?? 0)) > 1e-3)) {
      litKey = key;
      lastDir = toCamera;
      s.set({
        night: h < 0.04,
        ambient: 0.5 * (0.45 + 0.55 * ambientAt(h)),
        key: day
          ? { direction: toCamera, strength: 0.8 + 0.6 * Math.min(1, h * 2) }
          : { direction: toCamera, strength: 0.35, colour: [0.62, 0.72, 1] },
      });
    }
    const glow = at
      ? `radial-gradient(ellipse 70% 90% at ${((at[0] / f.w) * 100).toFixed(1)}% ${((at[1] / f.h) * 100).toFixed(1)}%, ${css(k.sun, 0.55 * k.glow)} 0%, ${css(k.sun, 0)} 100%), `
      : '';
    // from the eye the horizon is the middle of the picture, so the sky's horizon colour sits there
    const sky = fromEye
      ? `linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} 50%, ${css(k.horizon)} 100%)`
      : `linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} 100%)`;
    s.canvas.style.background = `${glow}${sky}`;
  };

  const made = demo(id, build, { night: false, clock: () => performance.now() - t0 });
  scenes.push(made);

  function build(s: Scene): void {
    s.set({ camera: s.add({ camera }) });
    s.add({
      depth: 0,
      material: { colour: hex('#8a9a63') },
      mesh: () => ({
        pos: ground.pos,
        nrm: ground.nrm,
        tri: ground.tri,
        occlusion: ground.occlusion,
        colour: ground.colour,
      }),
    });
    s.add({
      depth: 0,
      material: { colour: hex('#3a7a80'), opacity: 0.82, sheen: 0.9 },
      mesh: () => ({ ...ground.sea }),
    });
    // the tree: every point at its real place, through the compression; the page's breath sways it, more toward the top
    const base = heightAt(Math.hypot(...TREE_AT), Math.atan2(TREE_AT[1], TREE_AT[0]));
    const swayed = (f: Frame) => {
      const w = Math.sin((TAU * f.t) / BREATH_MS);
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
    s.add({
      depth: 0.5,
      material: { colour: WOOD },
      drops: (f) => {
        const at = swayed(f);
        return tree.axes.flatMap((ax: { pts: V[]; w0: number }) =>
          stroke(ax.pts.map(at), (u) => ax.w0 * (1 - 0.8 * u) + 0.012),
        );
      },
    });
    s.add({
      depth: 0.5,
      material: { colour: LEAF, opacity: 0.9, translucency: 0.5 },
      drops: (f) => {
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
      },
    });
    if (!fromEye) {
      s.add({ depth: 0, material: { colour: hex('#2a2520') }, mesh: () => ({ ...ground.rim }) });
      s.add({ depth: 0, material: { colour: hex('#e6dfcc') }, mesh: () => ({ ...standing }) });
    }
    /** a disc is drawn in front of the land when it is nearer the overview camera than the land's centre, behind otherwise (depth is fixed per thing, so two things, one of which shows) */
    const disc = (colour: string, way: (f: Frame) => V, mass: number, first = false): void => {
      for (const front of fromEye ? [false] : [false, true]) {
        s.add({
          depth: front ? 3 : -3,
          material: { glow: 1, colour: hex(colour) },
          drops: (f) => {
            if (first && !front) lit(s, f);
            const w = way(f);
            if (!fromEye && dot(w, camera(f).at as V) > 0 !== front) return [];
            const at = where(projection(camera(f), f), w);
            if (!at) return [];
            return [drop(at[0], at[1], (size(f) * mass) ** 2)];
          },
        });
      }
    };
    disc('#fff3c8', sunAt, 0.03, true);
    disc('#dfe6f5', (f) => sunAt(f).map((c) => -c) as V, 0.024);
  }
}

viewer('land-view', false);
viewer('eye-view', true);
const bind = (id: string, apply: (v: HTMLInputElement) => void): void => {
  const input = el(id);
  input.addEventListener('input', () => {
    apply(input);
    for (const s of scenes) s.draw();
  });
  apply(input);
};
bind('turn-land', (v) => {
  state.turn = (Number(v.value) * Math.PI) / 180;
});
bind('compression', (v) => {
  state.squeeze = Number(v.value);
  ground = makeGround(state.squeeze);
  const words = state.squeeze <= 0 ? 'Real' : state.squeeze >= 1 ? 'Compressed' : `${Math.round(state.squeeze * 100)}%`;
  el('compression-value').textContent = words;
});
bind('turning', (v) => {
  state.turning = v.checked;
});
bind('sun-phase', (v) => {
  state.phase = Number(v.value);
});
bind('sun-moves', (v) => {
  state.moves = v.checked;
});
(window as unknown as { land: typeof state }).land = state;
// a link can set the view: land.html#turn=120&sun=0.47
for (const part of location.hash.slice(1).split('&')) {
  const [name, value] = part.split('=');
  if (name === 'turn') {
    state.turn = (Number(value) * Math.PI) / 180;
    state.turning = false;
    el('turn-land').value = String(value);
    el('turning').checked = false;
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
