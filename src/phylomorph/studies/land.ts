import { drop, type Frame, hex, type Mesh, type Scene } from '../../ink/index.ts';
import { sunWay } from '../home-kit.ts';
import { type Ground, ground as makeGround } from '../land.ts';
import { ambientAt, css, skyAtHeight } from '../sky.ts';
import { demo, size } from './study.ts';

const el = (id: string): HTMLInputElement => document.getElementById(id) as HTMLInputElement;
const TAU = Math.PI * 2;
const ELEVATION = (35 * Math.PI) / 180;
const SKY = 92;
const BREATH_MS = 10000;
const BREATHS = 14;
const state: { turn: number; turning: boolean; phase: number; moves: boolean } = {
  turn: (20 * Math.PI) / 180,
  turning: true,
  phase: 0.38,
  moves: false,
};

const t0 = performance.now();
const ground = makeGround();
type V = [number, number, number];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** the camera outside: 35 degrees above the horizontal, a long lens, looking at the centre, turned about the disk by `turn` */
function camera(turn: number, w: number, h: number) {
  const out: V = [Math.sin(turn) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(turn) * Math.cos(ELEVATION)];
  const right = unit(cross([0, 1, 0], out));
  const up = cross(out, right);
  const k = Math.min(w / 225, h / 196);
  return { out, right, up, k, cx: w / 2, cy: h * 0.52, D: 2400 };
}
type Camera = ReturnType<typeof camera>;
const project = (c: Camera, p: V): V => {
  const x = dot(p, c.right);
  const y = dot(p, c.up);
  const z = dot(p, c.out);
  const s = c.D / (c.D - z);
  return [c.cx + c.k * x * s, c.cy - c.k * y * s, z * c.k];
};

function seen(c: Camera, pos: Float32Array, nrm: Float32Array): { pos: Float32Array; nrm: Float32Array } {
  const p = new Float32Array(pos.length);
  const n = new Float32Array(nrm.length);
  for (let i = 0; i < pos.length; i += 3) {
    p.set(project(c, [pos[i] ?? 0, pos[i + 1] ?? 0, pos[i + 2] ?? 0]), i);
    const v: V = [nrm[i] ?? 0, nrm[i + 1] ?? 0, nrm[i + 2] ?? 0];
    n.set([dot(v, c.right), dot(v, c.up), dot(v, c.out)], i);
  }
  return { pos: p, nrm: n };
}

let kept: { key: string; whole: { pos: Float32Array; nrm: Float32Array }; rim: Mesh; c: Camera } | undefined;
function view(f: Frame, g: Ground): NonNullable<typeof kept> {
  const turn = state.turning ? state.turn + (TAU * f.t) / (BREATHS * BREATH_MS) : state.turn;
  const key = `${f.w}x${f.h}@${turn.toFixed(4)}`;
  if (kept?.key === key) return kept;
  const c = camera(turn, f.w, f.h);
  const whole = seen(c, g.pos, g.nrm);
  const wall = seen(c, g.rim.pos, g.rim.nrm);
  kept = { key, whole, rim: { ...wall, tri: g.rim.tri }, c };
  return kept;
}

const sunAt = (f: Frame): V => sunWay(state.moves ? (f.t / 30000) % 1 : state.phase);
const heightOfSun = (f: Frame): number => sunAt(f)[1] / 0.55;

/** the sky is the space around: its gradient by the sun's height (indigo above, peach by a low sun), and the light the sun and moon give */
function lit(s: Scene, f: Frame, g: Ground): void {
  const w = sunAt(f);
  const h = heightOfSun(f);
  const k = skyAtHeight(h);
  const v = view(f, g);
  const [x, y] = project(v.c, [w[0] * SKY, w[1] * SKY, w[2] * SKY]);
  const day = h > 0.02;
  const dir = day ? w : (w.map((c) => -c) as V);
  const toCamera: V = [dot(dir, v.c.right), dot(dir, v.c.up), dot(dir, v.c.out)];
  const key = `${h.toFixed(3)}`;
  if (litKey !== key || !lastDir || lastDir.some((c, i) => Math.abs(c - (toCamera[i] ?? 0)) > 1e-3)) {
    litKey = key;
    lastDir = toCamera;
    s.set({
      night: h < 0.04,
      ambient: ambientAt(h),
      key: day
        ? { direction: toCamera, strength: 0.55 + 0.45 * Math.min(1, h * 2) }
        : { direction: toCamera, strength: 0.35, colour: [0.62, 0.72, 1] },
    });
  }
  const glow = `radial-gradient(ellipse 70% 90% at ${((x / f.w) * 100).toFixed(1)}% ${((y / f.h) * 100).toFixed(1)}%, ${css(k.sun, 0.55 * k.glow)} 0%, ${css(k.sun, 0)} 100%)`;
  s.canvas.style.background = `${glow}, linear-gradient(180deg, ${css(k.top)} 0%, ${css(k.horizon)} 100%)`;
}
let litKey = '';
let lastDir: V | undefined;

function build(s: Scene): void {
  const g = ground;
  const slices = g.bands.map((b) => {
    const a = b.from * g.across;
    const z = (b.to + 1) * g.across;
    const tri = g.tri.slice(b.from * g.across * 6, b.to * g.across * 6).map((v) => v - a);
    return { a, z, tri, occlusion: g.occlusion.slice(a, z) };
  });
  g.bands.forEach((b, i) => {
    const part = slices[i];
    if (!part) return;
    s.add({
      depth: 0,
      material: { colour: b.colour },
      mesh: (f) => {
        const v = view(f, g);
        return {
          pos: v.whole.pos.slice(part.a * 3, part.z * 3),
          nrm: v.whole.nrm.slice(part.a * 3, part.z * 3),
          tri: part.tri,
          occlusion: part.occlusion,
        };
      },
    });
  });
  s.add({ depth: 0, material: { colour: hex('#2a2520') }, mesh: (f) => view(f, g).rim });
  const disc = (colour: string, way: (f: Frame) => V, mass: number, first = false): void => {
    s.add({
      depth: -3,
      material: { glow: 1, colour: hex(colour) },
      drops: (f) => {
        if (first) lit(s, f, g);
        const v = view(f, g);
        const w = way(f);
        const [x, y] = project(v.c, [w[0] * SKY, w[1] * SKY, w[2] * SKY]);
        return [drop(x, y, (size(f) * mass) ** 2)];
      },
    });
  };
  disc('#fff3c8', sunAt, 0.03, true);
  disc('#dfe6f5', (f) => sunAt(f).map((c) => -c) as V, 0.024);
}

const scene = demo('land-view', build, { night: false, clock: () => performance.now() - t0 });
const bind = (id: string, apply: (v: HTMLInputElement) => void): void => {
  const input = el(id);
  input.addEventListener('input', () => {
    apply(input);
    scene.draw();
  });
  apply(input);
};
bind('turn-land', (v) => {
  state.turn = (Number(v.value) * Math.PI) / 180;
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
  if (name === 'sun') {
    state.phase = Number(value);
    el('sun-phase').value = String(value);
  }
}
if (location.hash.includes('shot')) {
  const c = document.getElementById('land-view') as HTMLCanvasElement;
  c.style.cssText += ';position:fixed;left:0;top:0;width:1280px;height:720px;z-index:9;border-radius:0';
}
if (location.hash.includes('bench')) {
  let n = 0;
  let t = performance.now();
  const tick = (): void => {
    if (++n === 120)
      (document.getElementById('land-status') as HTMLElement).textContent =
        `land frame ${((performance.now() - t) / n).toFixed(1)} ms, ground built by ${(t - t0).toFixed(0)} ms`;
    if (n < 121) requestAnimationFrame(tick);
  };
  t = performance.now();
  requestAnimationFrame(tick);
}
