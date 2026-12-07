import { COMPRESSION_RADIUS, drop, EYE, type Frame, hex, type Mesh, radiusAt, type Scene } from '../../ink/index.ts';
import { sunWay } from '../home-kit.ts';
import { type Ground, ground as makeGround, person as makePerson } from '../land.ts';
import { ambientAt, css, skyAtHeight } from '../sky.ts';
import { demo, size } from './study.ts';

const el = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
const TAU = Math.PI * 2;
const ELEVATION = (35 * Math.PI) / 180;
const SKY = 52;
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
const standing = makePerson();
type V = [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A camera on the one land: `out` points from what it looks at back to the camera; `project` gives screen x, y and a depth
 * (larger is nearer); `behind` is how far in front of the camera a point must be to be drawn (none for the outside view). */
interface Camera {
  out: V;
  right: V;
  up: V;
  project: (p: V) => V;
  near: number;
}
function basis(out: V): { out: V; right: V; up: V } {
  const right = unit(cross([0, 1, 0], out));
  return { out, right, up: cross(out, right) };
}

/** the camera outside: 35 degrees above the horizontal, a long lens, looking at the centre, turned about the disk by `turn` */
function outside(turn: number, w: number, h: number): Camera {
  const out: V = [Math.sin(turn) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(turn) * Math.cos(ELEVATION)];
  const b = basis(out);
  // the disk, 2A across, fills three quarters of the width
  const k = Math.min((0.75 * w) / (2 * radiusAt(state.squeeze)), (0.8 * h) / (100 * grown()));
  const cx = w / 2;
  const cy = h * 0.53;
  const D = 2400 * grown();
  return {
    ...b,
    near: Number.NEGATIVE_INFINITY,
    project: (p) => {
      const z = dot(p, out);
      const s = D / (D - z);
      return [cx + k * dot(p, b.right) * s, cy - k * dot(p, b.up) * s, z * k];
    },
  };
}
/** the camera at the person's eye, level, a 60 degree lens, looking along `bearing` */
function atEye(bearing: number, w: number, h: number): Camera {
  const b = basis([-Math.sin(bearing), 0, -Math.cos(bearing)]);
  const f = w / 2 / Math.tan(Math.PI / 6);
  const eye: V = [0, EYE, 0];
  return {
    ...b,
    near: 0.4,
    project: (p) => {
      const q: V = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
      const d = -dot(q, b.out);
      if (d < 0.05) return [0, 0, -1e6];
      return [w / 2 + (f * dot(q, b.right)) / d, h / 2 - (f * dot(q, b.up)) / d, -d * 6];
    },
  };
}

/** the land as one camera sees it: its vertices moved to the screen; a camera at the eye drops what is behind it */
function seen(
  c: Camera,
  pos: Float32Array,
  nrm: Float32Array,
  tri?: Uint32Array,
): { pos: Float32Array; nrm: Float32Array; tri?: Uint32Array } {
  const p = new Float32Array(pos.length);
  const n = new Float32Array(nrm.length);
  const eyeY = c.near > 0 ? EYE : 0;
  const ahead = new Uint8Array(pos.length / 3);
  for (let i = 0; i < pos.length; i += 3) {
    const q: V = [pos[i] ?? 0, pos[i + 1] ?? 0, pos[i + 2] ?? 0];
    p.set(c.project(q), i);
    if (c.near > 0) ahead[i / 3] = -dot([q[0], q[1] - eyeY, q[2]], c.out) > c.near ? 1 : 0;
    const v: V = [nrm[i] ?? 0, nrm[i + 1] ?? 0, nrm[i + 2] ?? 0];
    n.set([dot(v, c.right), dot(v, c.up), dot(v, c.out)], i);
  }
  if (!tri || c.near <= 0) return tri ? { pos: p, nrm: n, tri } : { pos: p, nrm: n };
  const keep: number[] = [];
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, d] = [tri[t] ?? 0, tri[t + 1] ?? 0, tri[t + 2] ?? 0];
    if (ahead[a] && ahead[b] && ahead[d]) keep.push(a, b, d);
  }
  return { pos: p, nrm: n, tri: new Uint32Array(keep) };
}

const sunAt = (f: Frame): V => sunWay(state.moves ? (f.t / 30000) % 1 : state.phase);
const heightOfSun = (f: Frame): number => sunAt(f)[1] / 0.55;
const scenes: Scene[] = [];

/** One view of the one land, sun and moon at the one moment: from outside, or from the person's eye turning the other way. */
function viewer(id: string, fromEye: boolean): void {
  let kept:
    | {
        key: string;
        whole: { pos: Float32Array; nrm: Float32Array; tri?: Uint32Array };
        rim: Mesh;
        mark: Mesh;
        c: Camera;
      }
    | undefined;
  let litKey = '';
  let lastDir: V | undefined;
  const turnAt = (f: Frame): number => (state.turning ? state.turn + (TAU * f.t) / (BREATHS * BREATH_MS) : state.turn);
  const view = (f: Frame, g: Ground): NonNullable<typeof kept> => {
    const turn = turnAt(f);
    const key = `${f.w}x${f.h}@${turn.toFixed(4)}:${state.squeeze}`;
    if (kept?.key === key) return kept;
    const c = fromEye ? atEye(-turn, f.w, f.h) : outside(turn, f.w, f.h);
    const whole = seen(c, g.pos, g.nrm, g.tri);
    const wall = seen(c, g.rim.pos, g.rim.nrm);
    const mark = seen(c, standing.pos, standing.nrm);
    kept = { key, whole, rim: { ...wall, tri: g.rim.tri }, mark: { ...mark, tri: standing.tri }, c };
    return kept;
  };
  const where = (c: Camera, w: V): [number, number] | undefined => {
    if (!fromEye)
      return c.project([w[0] * SKY * grown(), w[1] * SKY * grown(), w[2] * SKY * grown()]).slice(0, 2) as [
        number,
        number,
      ];
    if (-dot(w, c.out) < 0.05) return undefined;
    return c.project([w[0] * SKY * grown(), EYE + w[1] * SKY * grown(), w[2] * SKY * grown()]).slice(0, 2) as [
      number,
      number,
    ];
  };

  /** the sky is the space around: its gradient by the sun's height (indigo above, peach by a low sun), and the light the sun and moon give */
  const lit = (s: Scene, f: Frame, g: Ground): void => {
    const w = sunAt(f);
    const h = heightOfSun(f);
    const k = skyAtHeight(h);
    const v = view(f, g);
    const at = where(v.c, w);
    const day = h > 0.02;
    const dir = day ? w : (w.map((c) => -c) as V);
    const toCamera: V = [dot(dir, v.c.right), dot(dir, v.c.up), dot(dir, v.c.out)];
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
    s.add({
      depth: 0,
      material: { colour: hex('#8a9a63') },
      mesh: (f) => {
        const v = view(f, ground);
        return {
          pos: v.whole.pos,
          nrm: v.whole.nrm,
          tri: v.whole.tri ?? ground.tri,
          occlusion: ground.occlusion,
          colour: ground.colour,
        };
      },
    });
    if (!fromEye) {
      s.add({ depth: 0, material: { colour: hex('#2a2520') }, mesh: (f) => view(f, ground).rim });
      s.add({ depth: 0, material: { colour: hex('#e6dfcc') }, mesh: (f) => view(f, ground).mark });
    }
    const disc = (colour: string, way: (f: Frame) => V, mass: number, first = false): void => {
      s.add({
        depth: -3,
        material: { glow: 1, colour: hex(colour) },
        drops: (f) => {
          if (first) lit(s, f, ground);
          const v = view(f, ground);
          const at = where(v.c, way(f));
          if (!at) return [];
          const m = size(f) * mass * 1.5;
          const x = fromEye ? at[0] : Math.min(f.w - m, Math.max(m, at[0]));
          const y = fromEye ? at[1] : Math.min(f.h - m, Math.max(m, at[1]));
          return [drop(x, y, (size(f) * mass) ** 2)];
        },
      });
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
