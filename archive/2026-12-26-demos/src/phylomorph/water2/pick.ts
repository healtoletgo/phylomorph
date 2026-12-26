// The canvas of /water2/: the camera (orbit, pan, zoom), the one pick (what is under the pointer, read from the shape kernel), the grips that move a thing, the outlines drawn over the
// water, and the two ways of making a thing (click to place it; click to lay down the places of a course). Everything it knows of a thing is shape.ts's `Thing`.

import { notice, withdraw } from '../terrain/notice.ts';
import { note } from '../terrain/problems.ts';
import { clamp } from '../terrain/ui.ts';
import type { createEngine } from '../water/engine.ts';
import { makeThing, type WaterPreset } from './add.ts';
import { type Scene, WORLD_R } from './scene.ts';
import { type Grip, snapPoint, type Thing, thingsOf } from './shape.ts';

export type What = { land?: boolean; current?: boolean; reset?: boolean };
export type Engine = ReturnType<typeof createEngine>;
/** what a page tells the canvas, and what the canvas tells it */
export type Hooks = {
  scene: () => Scene;
  /** the scene changed: its parts (for the rows), and what the engine must do again */
  changed: (parts: string[], what?: What) => void;
  /** a thing was selected (its page is to open) or none (the page is to close) */
  selected: (t: Thing | null) => void;
  nameOf: (w: Scene['water'][number]) => string;
};
export type Adding = { what: 'course' | 'pool' | 'breakwater' | 'sea' } | { what: 'water'; preset: WaterPreset };
/** the kinds drawn as a curve: click its places, Done when it ends */
const CURVES = ['course', 'breakwater', 'sea'];

const HANDLE_RGB = '242,196,109';
const toSegment = (x: number, z: number, a: [number, number], b: [number, number]) => {
  const ex = b[0] - a[0];
  const ez = b[1] - a[1];
  const k = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
  return Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k);
};
const same = (a: Thing | null, b: Thing | null) => !!a && !!b && a.of === b.of;
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

export function createPick(canvas: HTMLCanvasElement, engine: Engine, hooks: Hooks) {
  let selected: Thing | null = null;
  let hovered: { t: Thing; g?: Grip } | null = null;
  let hoverSince = 0;
  let dragging: Grip | null = null;
  let adding: Adding | null = null;
  let drawing: Thing | null = null; // the course whose places are being laid down
  let hint: ReturnType<typeof notice> | null = null;
  const things = (): Thing[] => thingsOf(hooks.scene(), hooks.nameOf);
  const thingOf = (of: unknown): Thing | null => things().find((t) => t.of === of) ?? null;

  const select = (t: Thing | null) => {
    selected = t;
    hooks.selected(t);
  };
  /** after the list changed (a thing added, removed, reordered): the same item, as a fresh thing */
  const reselect = () => {
    if (selected) selected = thingOf(selected.of);
  };

  // ---- the pick: a grip within a few pixels (the nearest), else a thing's line or edge, else the smallest thing whose body holds the pointer
  const toLine = (px: number, py: number, pts: [number, number][]) => {
    const q = pts.map(([x, z]) => engine.screenOf(x, z));
    let d = Infinity;
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1];
      const b = q[i];
      if (a && b) d = Math.min(d, toSegment(px, py, a, b));
    }
    return d;
  };
  function pickAt(px: number, py: number): { t: Thing; g?: Grip } | null {
    let near: { t: Thing; g?: Grip } | null = null;
    let nd = Infinity;
    for (const t of things()) {
      const lead = same(selected, t) ? 6 : 0; // the selection's grips win a near tie
      for (const g of t.grips()) {
        const q = engine.screenOf(g.x, g.z);
        const raw = q ? Math.hypot(q[0] - px, q[1] - py) : Infinity;
        if (raw < 12 && raw - lead < nd) {
          nd = raw - lead;
          near = { t, g };
        }
      }
      const edge = Math.min(Infinity, ...t.edges().map((e) => toLine(px, py, e)), toLine(px, py, t.line()));
      if (edge < 6 && edge + 3 < nd) {
        nd = edge + 3;
        near = { t };
      }
    }
    if (near) return near;
    const hit = engine.hit(px, py);
    if (!hit) return null;
    let best: Thing | null = null;
    let area = Infinity;
    for (const t of things()) {
      const [first] = t.places();
      if (!first) continue;
      const w = Math.max(t.width() / 2, 0.4);
      const line = t.line();
      let a = Infinity;
      if (line.length > 1) {
        let d = Infinity;
        let len = 0;
        for (let i = 1; i < line.length; i++) {
          const a0 = line[i - 1] as [number, number];
          const a1 = line[i] as [number, number];
          d = Math.min(d, toSegment(hit[0], hit[1], a0, a1));
          len += Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
        }
        if (d <= w) a = len * 2 * w;
      } else if (Math.hypot(hit[0] - first[0], hit[1] - first[1]) <= w) a = Math.PI * w * w;
      if (a < area) {
        area = a;
        best = t;
      }
    }
    return best ? { t: best } : null;
  }

  // ---- making things
  const endAdd = () => {
    adding = null;
    drawing = null;
    if (hint) withdraw(hint);
    hint = null;
    canvas.style.cursor = '';
  };
  function startAdd(a: Adding): void {
    endAdd();
    select(null);
    adding = a;
    canvas.style.cursor = 'crosshair';
    const say = CURVES.includes(a.what)
      ? `Click the water to lay down the places of a ${a.what === 'sea' ? 'coast (the sea is to its right; both ends on the edge of the world)' : a.what}; Done when it ends`
      : 'Click the water to place it';
    hint = notice('question', say, { buttons: [['Cancel', endAdd]], ms: 0 });
  }
  function place(x: number, z: number): void {
    const s = hooks.scene();
    if (!adding) return;
    if (Math.hypot(x, z) > WORLD_R) {
      note('that click is outside the world, so nothing was placed: click inside the round of water');
      return;
    }
    if (adding.what === 'sea' && !drawing && s.sea) {
      note('a world has one sea, so nothing was placed: select the sea to change it, or remove it first');
      return;
    }
    if (
      (adding.what === 'course' || adding.what === 'pool' || adding.what === 'breakwater') &&
      !(adding.what !== 'pool' && drawing) &&
      s.courses.length >= 8
    ) {
      note('a scene holds at most 8 courses, pools and breakwaters, so nothing was placed');
      return;
    }
    if (CURVES.includes(adding.what)) {
      if (!drawing) {
        const t = makeThing(s, adding.what as 'course' | 'breakwater' | 'sea', x, z);
        hooks.changed(['courses'], { land: true, current: true, reset: true });
        drawing = thingOf(t);
        if (hint) withdraw(hint);
        hint = notice(
          'question',
          `Click to add places; Done when the ${adding.what === 'sea' ? 'coast' : adding.what} ends`,
          {
            buttons: [['Done', finishDrawing]],
            ms: 0,
          },
        );
        return;
      }
      const curve = drawing.of as Scene['courses'][number];
      const i = curve.points.length;
      if (i >= 8) {
        note('a curve holds at most 8 places, so that click was not added');
        return;
      }
      (curve.points as unknown[]).push(snapPoint(s, curve, i, x, z));
      hooks.changed(['courses'], { land: true, current: true, reset: true });
      drawing = thingOf(curve);
      return;
    }
    const t = makeThing(s, adding.what === 'water' ? adding.preset : adding.what, x, z);
    endAdd();
    hooks.changed(['courses', 'water'], { land: true, current: true, reset: true });
    select(thingOf(t));
  }
  function finishDrawing(): void {
    const d = drawing;
    endAdd();
    if (d) select(thingOf(d.of));
  }

  // ---- the camera and the pointer
  const pointers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let downAt = 0;
  let panMode = false;
  const pan = (dx: number, dy: number) => {
    const cam = engine.cam;
    const k = (cam.dist / canvas.clientHeight) * 1.2;
    const yaw = (cam.yaw * Math.PI) / 180;
    cam.target = [
      clamp(cam.target[0] - (Math.cos(yaw) * dx - Math.sin(yaw) * dy) * k, 0, 50),
      clamp(cam.target[1] + (Math.sin(yaw) * dx + Math.cos(yaw) * dy) * k, 0, 50),
      cam.target[2],
    ];
  };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      moved = 0;
      downAt = performance.now();
      panMode = e.button === 2 || e.shiftKey;
      if (!adding) {
        // only the selection's grips drag it: a drag from anywhere else turns the camera, and a click selects first
        const g = pickAt(e.clientX, e.clientY);
        if (g?.g && same(selected, g.t)) dragging = g.g;
      }
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId);
    if (!was) {
      if (e.pointerType === 'mouse' && !adding) {
        const next = pickAt(e.clientX, e.clientY);
        if (next?.t.of !== hovered?.t.of) hoverSince = performance.now();
        hovered = next;
        canvas.style.cursor = hovered ? 'pointer' : '';
      }
      return;
    }
    const dx = e.clientX - was.x;
    const dy = e.clientY - was.y;
    moved += Math.abs(dx) + Math.abs(dy);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const cam = engine.cam;
    if (dragging && selected && pointers.size === 1) {
      const h = engine.hit(e.clientX, e.clientY);
      if (h) {
        dragging.drag(h[0], h[1]);
        hooks.changed(['courses', 'water'], { land: true, current: true });
        // the grips are new each time (they read the thing): the same one is found again by its index in the thing
        reselect();
      }
      return;
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const o = pointers.get(e.pointerId) as { x: number; y: number };
      const other = a === o ? b : a;
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      const after = Math.hypot(o.x - other.x, o.y - other.y);
      if (before > 0 && after > 0) cam.dist = clamp(cam.dist * (before / after), 3, 60);
      pan(dx / 2, dy / 2);
    } else if (panMode) pan(dx, dy);
    else {
      cam.yaw += dx * 0.4;
      cam.pitch = clamp(cam.pitch + dy * 0.3, 6, 88);
    }
  });
  const up = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (dragging) {
      dragging = null;
      return;
    }
    if (e.type === 'pointerup' && pointers.size === 0 && moved < 8 && performance.now() - downAt < 500) {
      const h = engine.hit(e.clientX, e.clientY);
      if (adding) {
        if (h) place(h[0], h[1]);
        else note('that click did not reach the water, so nothing was placed: click on the water');
        return;
      }
      const p = pickAt(e.clientX, e.clientY);
      select(p ? p.t : null);
    }
  };
  canvas.addEventListener('pointerleave', () => {
    hovered = null;
  });
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      engine.cam.dist = clamp(engine.cam.dist * Math.exp(e.deltaY * 0.0015), 3, 60);
    },
    { passive: false },
  );
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && adding) endAdd();
    if (e.key === 'Enter' && drawing) finishDrawing();
  });

  // ---- the outlines drawn over the water: the selection (its edges, centre line and grips), and what the pointer is on
  const ov = document.createElement('canvas');
  ov.style.cssText = 'position:fixed;pointer-events:none;z-index:3';
  document.body.append(ov);
  function draw(): void {
    const r = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    const w = Math.round(r.width * dpr);
    const h = Math.round(r.height * dpr);
    if (ov.width !== w || ov.height !== h) {
      ov.width = w;
      ov.height = h;
    }
    Object.assign(ov.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const g = ov.getContext('2d');
    if (!g) throw new Error('the selection overlay has no 2d context');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    const P = (x: number, z: number) => {
      const s = engine.screenOf(x, z);
      return s ? ([s[0] - r.left, s[1] - r.top] as const) : null;
    };
    const stroke = (poly: [number, number][], alpha: number, wide: number) => {
      const pts = poly.map(([x, z]) => P(x, z));
      if (pts.length < 2 || pts.some((p) => !p)) return;
      g.beginPath();
      pts.forEach((p, i) => {
        const q = p as readonly number[];
        if (i) g.lineTo(q[0] as number, q[1] as number);
        else g.moveTo(q[0] as number, q[1] as number);
      });
      g.lineWidth = wide;
      g.strokeStyle = `rgba(${HANDLE_RGB},${alpha})`;
      g.shadowColor = `rgba(${HANDLE_RGB},${alpha})`;
      g.shadowBlur = wide * 2;
      g.stroke();
    };
    const outline = (t: Thing, alpha: number, wide: number) => {
      for (const e of t.edges()) stroke(e, alpha, wide);
      stroke(t.line(), alpha, wide * 0.6);
    };
    const dot = (hd: Grip, alpha: number, weight: number, on = false) => {
      const p = P(hd.x, hd.z);
      if (!p) return;
      g.shadowBlur = 0;
      g.beginPath();
      g.arc(p[0], p[1], (hd.round ? 6 : 7) * weight + (on ? 2 : 0), 0, 2 * Math.PI);
      g.fillStyle = hd.round ? `rgba(255,232,180,${on ? 1 : alpha})` : `rgba(${HANDLE_RGB},${on ? 1 : alpha})`;
      g.fill();
      g.lineWidth = 1.5 * weight;
      g.strokeStyle = `rgba(0,0,0,${on ? 0.8 : 0.6 * alpha})`;
      g.stroke();
    };
    if (hovered && !same(hovered.t, selected)) {
      const a = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin((performance.now() - hoverSince) / 180));
      outline(hovered.t, a, 1.5 + 3 * ((a - 0.55) / 0.45));
      for (const hd of hovered.t.grips()) dot(hd, a, 0.8);
    }
    const shown = selected ?? drawing;
    if (shown) {
      outline(shown, 0.9, 2);
      for (const hd of shown.grips()) dot(hd, 0.95, 1);
    }
  }
  return {
    select,
    selected: () => selected,
    reselect,
    things,
    startAdd,
    endAdd,
    adding: () => adding !== null,
    draw,
    round,
  };
}
