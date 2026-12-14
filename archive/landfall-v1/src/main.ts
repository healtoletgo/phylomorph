// Landfall: the V8 coast, written in Form Language 0.2, drawn through Terrain (design: meta/design/landfall.md). The page: the eye is fixed at V8's (1.65 m above the ground), drag to look, wheel or pinch
// for the field of view. The drawer: Source (the scene's text, editable), Forms (the part tree), Views (where the eye turns), About (messages, Copy report).
import { createCompass } from '../terrain/compass.ts';
import { MAX_ZOOM, WIDEST } from '../terrain/config.ts';
import { tween } from '../terrain/instrument.ts';
import { easeOutCubic } from '../terrain/math.ts';
import { notice } from '../terrain/notice.ts';
import { bad, fatal, install, line, log, note, previous, problem, problems } from '../terrain/problems.ts';
import { createRenderer } from '../terrain/renderer.ts';
import { block, createShell, link, para } from '../terrain/shell.ts';
import { createTilt } from '../terrain/tilt.ts';
import { createTimeStrip } from '../terrain/timestrip.ts';
import { el, row } from '../terrain/ui.ts';
import { dayNumber, isoOf } from '../terrain/when.ts';
import { compile, groundRiver, toTerrain, type View, viewsOf, type World } from './compile.ts';
import { type CheckResult, check, edit, type Form, type Forms, show as showValue } from './form/index.ts';
import { centreOf, glyph, type Handle, handlesOf, moved } from './handles.ts';
import {
  type Cam,
  type Ctx,
  groundUnder,
  overlayOf,
  pixelsFrom,
  pointNear,
  REF_PX,
  spaceOf,
  tapLines,
} from './select.ts';
import v8 from './v8.form';

declare const __BUILT__: string;
install();

for (const g of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(g, (e) => e.preventDefault());
addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = createRenderer(canvas);
const WHEN = { time: 10, date: '2026-06-21', lat: 49, journey: 0 };
let source = v8;
const first0 = check(source);
if (!first0.forms)
  throw new Error(
    `landfall: the built-in scene does not check: ${first0.diagnostics.map((d) => d.message).join('; ')}`,
  );
let good: Forms = first0.forms;
let stale = false;
/** the one Source text: every edit of the scene, typed or dragged, goes through it */
const ta = el('textarea');
ta.value = source;
let views: View[] = viewsOf(good);
// the selection's state (the rest, below)
let selected: string | null = null;
let drag: Drag | null = null;
/** the text in Source is the text the world was built from (a drag's previews stand in for it while it runs): only then do the spans of handles mean anything */
const fresh = () => drag !== null || (ta.value === source && !stale);
/** the handles of the selection, each with its glyph's centre in Terrain's world */
let handles: { h: Handle; c: [number, number, number]; ground: number }[] = [];
let onSelect = () => {};
let targets: Map<string, [number, number, number][][]> | null = null;
const said = new Set<string>();
let world: World;
const build = (c: Forms, coarse = false) => {
  world = compile(c, WHEN);
  r.setWater(world.sources);
  r.setRocks(world.rocks);
  const changed = r.setConfig({ ...(world.config as object), ...WHEN } as never, { preview: coarse });
  const bed = r.groundBeds()[0]; // the river's trench took the ground's levels when the land was baked: the near water and the world read those, the one source
  if (bed) {
    world.sources.river = groundRiver(world, bed);
    r.setWater(world.sources);
  }
  if (changed.length) note(`landfall: the world was rebuilt (${world.stats})`);
  targets = null;
  reselect();
};
build(good);
note('landfall: trees are not drawn in this version (the woodland is declared and checked, not drawn)');

// ---- the selection: one form, by its path (design: meta/design/landfall.md, "Selection"); the Forms pane and a tap in the view both set it, and it is drawn from the form's Space by select.ts
const ctx = (): Ctx => ({
  toTerrain: (x, y, h) => toTerrain(x, y, h, world.seaLevel),
  ground: (points) => r.sample(points),
});
/** the selection's overlay is made again (a new selection, or a rebuilt world under the same path) */
function reselect() {
  handles = [];
  if (selected === null) {
    r.setOverlay(null);
    return;
  }
  try {
    if (!good.find(selected)) {
      note(`landfall: ${selected} is no longer in the scene, so it is deselected`);
      selected = null;
      r.setOverlay(null);
      onSelect();
      return;
    }
    // S3: the handles of the selection, drawn with its overlay
    const found = fresh() ? handlesOf(good, source, selected) : { handles: [] };
    const ys = found.handles.length ? r.sample(found.handles.map((h) => [h.x, -h.y])) : [];
    handles = found.handles.map((h, i) => {
      const g = ys[i];
      if (g === undefined) throw new Error(`landfall: the ground gave no height under the handle of ${h.path}`);
      const c = centreOf(h.x, g, -h.y, REF_PX);
      return { h, c, ground: g };
    });
    const marks = new Float32Array(handles.flatMap((x) => glyph(x.h.kind, x.c, x.ground, REF_PX)));
    const join = (a: Float32Array | null) => {
      if (!a) return marks.length ? marks : null;
      const both = new Float32Array(a.length + marks.length);
      both.set(a);
      both.set(marks, a.length);
      return both;
    };
    const space = spaceOf(good, selected);
    if (!space) {
      r.setOverlay(join(null)); // a form with no place stays selected and draws nothing
      return;
    }
    const rock = world.rocks.findIndex((x) => x.path === selected);
    if (rock >= 0) {
      r.setOverlay(join(null), rock); // a rock is an object: its outline, not a pin
      return;
    }
    const o = overlayOf(space, ctx());
    for (const k of o.unsupported)
      if (!said.has(k)) {
        said.add(k);
        note(`landfall: selecting ${k}: not drawn yet`);
      }
    r.setOverlay(join(o.segments));
  } catch (e) {
    problem(`the selection could not be drawn: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)}`);
    r.setOverlay(null);
  }
}
const camNow = (): Cam => ({
  yaw: view.yaw,
  pitch: view.pitch,
  fov: fovAt(view.zoom),
  eye: r.state().eye,
  w: canvas.clientWidth,
  h: canvas.clientHeight,
});
/** the handle under a point of the picture, within `reach` pixels */
function handleAt(at: [number, number], reach: number) {
  return handles[
    pointNear(
      camNow(),
      handles.map((x) => x.c),
      at,
      reach,
    )
  ];
}

// ---- a drag (S3): the pointer's ground position moves a written literal; every preview is the drag's start text with the literal replaced, rebuilt at most once in 100 ms, and the release writes it into Source as one edit
type Drag = {
  h: Handle;
  source0: string;
  forms0: Forms;
  start: [number, number] | null; // the pointer's ground (Terrain's x, z) at the start; null for a scripted drag
  delta: [number, number]; // east, north (m)
  shown: string | null; // the text last previewed
  said: string; // the failing check last reported, so a drag says it once
  at: number; // when it was
  timer: number;
};
let slowSaid = false;
const textOf = (d: Drag) => edit(d.source0, d.h.span, moved(d.h, d.delta[0], d.delta[1]));
/** the drag's start text with the literal moved to the drag's delta, rebuilt and shown; false when that text does not check (said once a drag) */
function preview(d: Drag): boolean {
  clearTimeout(d.timer);
  d.timer = 0;
  const text = textOf(d);
  if (text === d.shown) return true;
  const c = check(text);
  if (!c.forms) {
    const why = c.diagnostics.map((x) => x.message).join('; ');
    if (why !== d.said) problem(`the dragged position does not check: ${why}`);
    d.said = why;
    return false;
  }
  d.said = '';
  const t0 = performance.now();
  source = text;
  good = c.forms;
  build(c.forms, true);
  d.shown = text;
  d.at = performance.now();
  if (d.at - t0 > 100) {
    if (!slowSaid) {
      slowSaid = true;
      note(
        `landfall: one rebuild took ${Math.round(d.at - t0)} ms, over the 100 ms budget, so a drag previews slower than live`,
      );
    }
  }
  return true;
}
function moveDrag(d: Drag, east: number, north: number) {
  d.delta = [east, north];
  const wait = 100 - (performance.now() - d.at);
  if (wait <= 0) preview(d);
  else if (!d.timer) d.timer = window.setTimeout(() => preview(d), wait);
}
/** back to the text and world the drag started from (nothing was written to Source) */
function cancelDrag(d: Drag, why?: string) {
  drag = null;
  clearTimeout(d.timer);
  r.hold(false);
  if (d.shown !== null) {
    source = d.source0;
    good = d.forms0;
    build(d.forms0);
  }
  if (why) note(`landfall: the drag of ${d.h.path} was cancelled: ${why}`);
}
/** the release: the moved text goes into Source as one edit through the browser's own editing, so undo holds it */
function endDrag(d: Drag) {
  if (textOf(d) === d.source0) return cancelDrag(d); // it came back to where it started
  if (!preview(d)) return cancelDrag(d, 'the moved position does not check');
  drag = null;
  r.hold(false);
  const lit = moved(d.h, d.delta[0], d.delta[1]);
  const text = textOf(d);
  source = d.source0;
  // the textarea must be on the page and showing for the browser to edit it: if the pane has been closed or left, it waits off screen
  if (!ta.isConnected || getComputedStyle(ta).visibility !== 'visible' || ta.closest('[inert]'))
    parking.append(sourceBox);
  ta.focus();
  ta.setSelectionRange(d.h.span.start, d.h.span.end);
  if (!document.execCommand('insertText', false, lit)) {
    ta.setRangeText(lit, d.h.span.start, d.h.span.end, 'end');
    ta.dispatchEvent(new Event('input'));
    note(
      'landfall: the browser would not do the edit itself, so Source was changed directly and undo cannot reverse it',
    );
  }
  source = ta.value;
  if (ta.value !== text)
    problem(
      `the edit did not give the text that was previewed (Source has ${ta.value.length} characters, expected ${text.length})`,
    );
}
const beginDrag = (x: (typeof handles)[number], start: [number, number] | null): Drag | null => {
  if (ta.value !== source || stale) {
    note(`landfall: ${x.h.path} was not picked up: the Source text is not the text the world was built from`);
    return null;
  }
  drag = {
    h: x.h,
    source0: source,
    forms0: good,
    start,
    delta: [0, 0],
    shown: null,
    said: '',
    at: 0,
    timer: 0,
  };
  r.hold(true);
  return drag;
};
const groundFn = (x: number, z: number) => {
  const y = r.sample([[x, z]])[0];
  if (y === undefined) throw new Error('landfall: the ground gave no height');
  return y;
};
const select = (path: string | null) => {
  selected = path;
  reselect();
  onSelect();
};
/** the part whose drawn overlay or anchor is nearest a tap, within `reach` pixels (else none) */
function partAt(at: [number, number], reach: number): string | null {
  if (!targets) {
    const spaces: [string, NonNullable<ReturnType<typeof spaceOf>>][] = [];
    good.walk((_f, path) => {
      const s = spaceOf(good, path);
      if (s) spaces.push([path, s]);
    });
    targets = tapLines(spaces, ctx());
  }
  const cam: Cam = {
    yaw: view.yaw,
    pitch: view.pitch,
    fov: fovAt(view.zoom),
    eye: r.state().eye,
    w: canvas.clientWidth,
    h: canvas.clientHeight,
  };
  let best: string | null = null;
  let near = reach;
  for (const [path, lines] of targets)
    for (const l of lines) {
      const d = pixelsFrom(cam, l, at);
      if (d <= near) {
        near = d;
        best = path;
      }
    }
  return best;
}

// ---- the view
let view = { zoom: 40, yaw: 0, pitch: 3 };
const tanHalf = (deg: number) => Math.tan((deg * Math.PI) / 360);
const fromTanHalf = (t: number) => (2 * Math.atan(t) * 180) / Math.PI;
const ref = () => Math.max(1, Math.min(innerWidth, innerHeight));
const widest = () => fromTanHalf((tanHalf(WIDEST) * ref()) / Math.max(1, canvas.clientWidth, canvas.clientHeight));
const fovAt = (f: number) => fromTanHalf((tanHalf(Math.min(f, widest())) * canvas.clientHeight) / ref());
const zoomFor = (fov: number) => fromTanHalf((tanHalf(fov) * ref()) / Math.max(1, canvas.clientHeight));
const look = (v: Partial<typeof view>) => {
  if (bad(v, 'the view')) return view;
  view = { ...view, ...v };
  view.pitch = Math.min(89, Math.max(-89, view.pitch));
  view.zoom = Math.min(widest(), Math.max(MAX_ZOOM, view.zoom));
  r.setView({ yaw: view.yaw, pitch: view.pitch, fov: fovAt(view.zoom) });
  instruments();
  return view;
};
const turnTo = (v: { pan: number; tilt: number; fov: number }) =>
  look({ yaw: v.pan, pitch: v.tilt, zoom: zoomFor(v.fov) });
/** the time, date and journey: the page owns them, the renderer is told */
const when = (patch: Partial<typeof WHEN>) => {
  if (bad(patch, 'the time')) return;
  Object.assign(WHEN, patch);
  r.setConfig({ ...(world.config as object), ...WHEN } as never);
  instruments();
};
let stopHoming = () => {};
const compass = createCompass({
  yaw: () => view.yaw,
  turn: (deg) => look({ yaw: deg }),
  marks: () => {
    const s = r.skyNow();
    return [
      { kind: 'sun', bearing: s.sunBearing, elevation: s.sunElevation * (180 / Math.PI) },
      { kind: 'moon', bearing: s.moonBearing, elevation: s.moonElevation * (180 / Math.PI) },
    ];
  },
});
const strip = createTimeStrip({
  time: () => WHEN.time,
  set: (h) => when({ time: h }),
  day: () => dayNumber(WHEN.date) ?? 0,
  setDay: (d) => when({ date: isoOf(d) }),
  lat: () => WHEN.lat,
  journey: () => WHEN.journey,
  setJourney: (deg) => when({ journey: deg }),
});
const tilt = createTilt({
  pitch: () => view.pitch,
  fov: () => fovAt(view.zoom),
  range: () => [fovAt(MAX_ZOOM), fovAt(widest())],
  hour: () => WHEN.time,
  set: (pitch, fov) => look({ pitch, zoom: zoomFor(fov) }),
  points: () => [],
  glideTo: (fov) => {
    stopHoming();
    const from = view.zoom;
    const to = zoomFor(fov);
    stopHoming = tween(400, easeOutCubic, (e) => look({ zoom: e === 1 ? to : from + (to - from) * e }));
  },
});
function instruments() {
  compass.update();
  strip.update();
  tilt.update();
}
const touches = new Map<number, [number, number]>();
/** a tap: one pointer down and up that did not move (a drag still looks around) */
let tap: { id: number; x: number; y: number; moved: boolean } | null = null;
canvas.addEventListener('pointerdown', (e) => {
  if (touches.size === 0 && handles.length) {
    const box = canvas.getBoundingClientRect();
    const at: [number, number] = [e.clientX - box.left, e.clientY - box.top];
    const x = handleAt(at, e.pointerType === 'touch' ? 44 : 24);
    if (x) {
      const g = groundUnder(camNow(), at, groundFn);
      if (!g) {
        note(`landfall: the pointer is not over the ground, so ${x.h.path} was not picked up`);
        return;
      }
      if (!beginDrag(x, g)) return;
      canvas.setPointerCapture(e.pointerId);
      dragId = e.pointerId;
      return;
    }
  }
  tap = touches.size === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false } : null;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  r.hold(true);
});
let dragId = -1;
canvas.addEventListener('pointermove', (e) => {
  if (drag && e.pointerId === dragId) {
    const box = canvas.getBoundingClientRect();
    const g = drag.start ? groundUnder(camNow(), [e.clientX - box.left, e.clientY - box.top], groundFn) : null;
    if (g && drag.start) moveDrag(drag, g[0] - drag.start[0], -(g[1] - drag.start[1]));
    return;
  }
  const a = touches.get(e.pointerId);
  if (!a) return;
  const was = [...touches.values()];
  if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap.moved = true;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  const now = [...touches.values()];
  if (now.length === 2) {
    const d = (p: typeof was) => Math.hypot((p[0]?.[0] ?? 0) - (p[1]?.[0] ?? 0), (p[0]?.[1] ?? 0) - (p[1]?.[1] ?? 0));
    if (d(now) > 0) look({ zoom: (Math.min(view.zoom, widest()) * d(was)) / d(now) });
  } else {
    const per = fovAt(view.zoom) / canvas.clientHeight;
    look({ yaw: view.yaw - (e.clientX - a[0]) * per, pitch: view.pitch + (e.clientY - a[1]) * per });
  }
});
for (const t of ['pointerup', 'pointercancel'] as const)
  canvas.addEventListener(t, (e) => {
    if (drag && e.pointerId === dragId) {
      if (t === 'pointerup') endDrag(drag);
      else cancelDrag(drag);
      return;
    }
    const was = tap;
    tap = null;
    if (touches.delete(e.pointerId)) r.hold(false);
    if (t === 'pointerup' && was && was.id === e.pointerId && !was.moved) {
      const box = canvas.getBoundingClientRect();
      select(partAt([e.clientX - box.left, e.clientY - box.top], e.pointerType === 'touch' ? 44 : 24));
    }
  });
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    look({ zoom: Math.min(view.zoom, widest()) * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.001)) });
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  if (drag && e.key === 'Escape') {
    cancelDrag(drag);
    return;
  }
  const t = e.target as HTMLElement;
  if (t !== document.body && t !== canvas) return;
  const k = e.key;
  if (k === 'ArrowLeft') look({ yaw: view.yaw - 3 });
  else if (k === 'ArrowRight') look({ yaw: view.yaw + 3 });
  else if (k === 'ArrowUp') look({ pitch: view.pitch + 3 });
  else if (k === 'ArrowDown') look({ pitch: view.pitch - 3 });
  else if (k === '+' || k === '=') look({ zoom: Math.min(view.zoom, widest()) / 1.1 });
  else if (k === '-') look({ zoom: Math.min(view.zoom, widest()) * 1.1 });
});
addEventListener('resize', () => {
  look({});
  r.invalidate();
});

// ---- the drawer
const shell = createShell({
  page: {
    built: __BUILT__,
    messages: () => ({ log, previous }),
    report: () => ({
      built: __BUILT__,
      view,
      stale,
      world: world.stats,
      messages: log.map(line),
      previous: previous.map(line),
      state: r.state(),
      userAgent: navigator.userAgent,
      window: [innerWidth, innerHeight, devicePixelRatio],
    }),
  },
  widthKey: 'landfall.sheetWidth',
  messageParts: [],
});
const opener = (name: string, make: () => HTMLElement) => {
  const b = el('button', 'btn', name);
  b.type = 'button';
  b.style.cssText = 'display:block;width:100%;text-align:left;margin-bottom:6px';
  b.onclick = () => shell.drill(name, make(), b);
  shell.presets.append(b);
};
const sourceBox = (() => {
  const box = el('div');
  const flag = el('div', 'stale');
  const wrap = el('div', 'src');
  const gut = el('pre', 'gut');
  ta.spellcheck = false;
  ta.setAttribute('aria-label', "the scene's Form text");
  const out = el('div');
  const numbers = () => {
    gut.textContent = Array.from({ length: ta.value.split('\n').length }, (_, i) => i + 1).join('\n');
  };
  const show = (c: CheckResult) => {
    flag.textContent = stale ? 'Stale: the world drawn is the last valid text' : '';
    out.replaceChildren(
      ...c.diagnostics.map((d) => {
        const p = el('div', d.severity === 'warning' ? 'diag warn' : 'diag');
        const b = el('b', '', `${d.span.line}:${d.span.col} ${d.code}`);
        p.append(b, ` ${d.message}\n  ${d.help}`);
        return p;
      }),
    );
  };
  let timer = 0;
  ta.oninput = () => {
    numbers();
    reselect(); // the text is no longer what the handles were read from
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      try {
        source = ta.value;
        const c = check(source);
        stale = !c.forms;
        if (c.forms) {
          good = c.forms;
          views = viewsOf(c.forms);
          build(c.forms);
        }
        show(c);
      } catch (e) {
        problem(
          `the source could not be checked: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}`.slice(0, 400) : String(e)}`,
        );
      }
    }, 400);
  };
  ta.onscroll = () => {
    gut.scrollTop = ta.scrollTop;
  };
  numbers();
  show(check(source));
  wrap.append(gut, ta);
  box.append(flag, wrap, out);
  return box;
})();
/** where the Source text waits, on the page but off screen, when its pane is not showing (a drag still edits it, with undo) */
const parking = el('div');
parking.style.cssText = 'position:fixed;left:-10000px;top:0;width:400px;height:300px';
parking.append(sourceBox);
document.body.append(parking);
const sourcePane = () => sourceBox;
const formsPane = () => {
  const box = el('div');
  const tree = el('div', 'tree');
  const info = el('div', 'inputs');
  info.textContent = 'Select a part to see what is written on it.';
  const rows: HTMLElement[] = [];
  const byPath = new Map<string, { b: HTMLElement; f: Form }>();
  const F = good;
  F.walk((f, path) => {
    const depth = path.split('.').length - 1;
    const b = el('button', 'btn', `${' '.repeat(depth)}${f.name} · ${F.kind(f)}`);
    b.type = 'button';
    b.onclick = () => select(path);
    byPath.set(path, { b, f });
    rows.push(b);
  });
  /** the row of the selection is marked, and what is written on it shown */
  onSelect = () => {
    for (const o of tree.children) o.classList.remove('on');
    const entry = selected === null ? undefined : byPath.get(selected);
    if (!entry || selected === null) {
      info.textContent = 'Select a part to see what is written on it.';
      return;
    }
    entry.b.classList.add('on');
    entry.b.scrollIntoView({ block: 'nearest' });
    const d = F.describe(entry.f);
    const written = d.inputs
      .filter((i) => i.source === 'written')
      .map((i) => {
        const got = F.get(entry.f, i.name);
        return `${i.name} = ${got.value ? showValue(got.value) : got.diagnostics.map((x) => x.message).join('; ')}`;
      });
    const hs = handlesOf(good, source, selected);
    const mover = hs.none
      ? `no handle: ${hs.none}`
      : `${hs.handles.length} ${hs.handles[0]?.kind === 'knot' ? 'knots' : 'move handle'}: drag to move it (the source text is edited)`;
    info.textContent = `${selected}\n${written.join('\n') || '(nothing written)'}\n${mover}`;
  };
  tree.append(...rows);
  onSelect();
  box.append(tree, info);
  return box;
};
const viewsPane = () => {
  const box = el('div', 'tree');
  for (const v of views) {
    const b = el('button', 'btn', v.name);
    b.type = 'button';
    b.onclick = () => turnTo(v);
    box.append(b);
  }
  return box;
};
opener('Source', sourcePane);
opener('Forms', formsPane);
opener('Views', viewsPane);
shell.finish({
  intro: [
    para(
      'Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms arise, transform and dissolve.',
    ),
    para('Landfall is the V8 coast written in Form Language 0.2: edit the Source and the world is rebuilt.'),
    para(link('How Landfall works, and the 2026-12-13 review', '../landfall-review.html')),
  ],
  licence: [
    para('Phylomorph is offered under the Peer Production License.'),
    para(
      'Grass blades after SimonDev’s Quick_Grass (MIT). The water is a pipe-model shallow-water simulation (Mei, Decaudin and Hu, 2007), rewritten.',
    ),
  ],
  debug: block(
    'Debug',
    row('Report', shell.copyBtn),
    para('Copies the build, the device, the scene and its messages to the clipboard.'),
  ),
});
shell.refresh([]);

// ---- start on the first view, and draw
const first = views[0];
if (first) turnTo(first);
else problem('the scene has no views, so the eye looks north at its default');
const hash = new URLSearchParams(location.hash.slice(1));
const named = hash.get('view');
if (named) {
  const v = views.find((x) => x.name === named);
  if (v) turnTo(v);
  else note(`the address asks for the view "${named}", which the scene does not have`);
}
let failed = 0;
const frame = (ms: number) => {
  requestAnimationFrame(frame);
  try {
    r.tick(ms);
    failed = 0;
  } catch (e) {
    failed++;
    problem(`a frame failed: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}`.slice(0, 280) : String(e)}`);
    if (failed === 60) fatal('60 frames in a row failed: drawing has stopped working');
  }
};
requestAnimationFrame(frame);
const w = window as unknown as Record<string, unknown>;
w['__messages'] = log;
w['__notice'] = notice;
w['__view'] = (v?: Partial<typeof view>) => look(v ?? {});
w['__when'] = (patch: Partial<typeof WHEN>) => when(patch); // the time, date and journey, as the time strip sets them
w['__sky'] = () => r.skyNow();
w['__views'] = (name: string) => {
  const v = views.find((x) => x.name === name);
  if (!v) throw new Error(`no view named ${name}`);
  return turnTo(v);
};
w['__select'] = (path: string | null) => select(path);
// a scripted drag of one handle by (dx, dz) metres in Terrain's axes (x east, z south), pressed, previewed and released as a pointer would; { undo: true } follows with the browser's own undo
w['__drag'] = (path: string, dx: number, dz: number) => {
  if (!handles.some((k) => k.h.path === path)) select(path); // a knot is dragged under its course's selection
  const x = handles.find((k) => k.h.path === path) ?? handles[0];
  if (!x) throw new Error(`landfall: ${path} has no handle`);
  const d = beginDrag(x, null);
  if (!d) throw new Error(`landfall: ${path} could not be picked up (see the messages)`);
  moveDrag(d, dx, -dz);
  preview(d);
  const during = source;
  endDrag(d);
  return { during, after: source, handle: x.h };
};
w['__handles'] = () => handles.map((x) => ({ path: x.h.path, kind: x.h.kind, x: x.h.x, y: x.h.y, c: x.c }));
w['__tap'] = (x: number, y: number) => partAt([x, y], 24);
w['__state'] = () => r.state();
w['__tier'] = (n?: number | null) => r.tier(n); // pins a quality tier (null lets the governor run again); reproductions and checks use it
w['__world'] = () => world;
w['__sample'] = (points: [number, number][]) => r.sample(points); // the land's height at points (Terrain's, the smoke and a measurement read it)
w['__waterAt'] = (points: [number, number][]) => r.waterAt(points); // the water's baked level above the sea at places (Terrain's x, z)
w['__flow'] = (x: number, z: number) => r.flowAt([[x, z]])[0]; // the water's baked velocity at a place (Terrain's x, z), m/s
w['__problems'] = problems;
w['__ready'] = 'ready';
