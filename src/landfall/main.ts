// Landfall next, round 8: the interface, read-only. The canvas, and over it the instruments (the compass, the time strip, the tilt band) and the drawer: Source (the scene's text),
// Forms (its parts; a part selected is drawn in gold), Views (where the eye turns), About (the messages log, Copy report). Every failure goes to the messages log (log.ts).

import { worldOf } from './form/eval.ts';
import { type Part, partsOf } from './forms.ts';
import { note, problem, report, setReady } from './log.ts';
import prelude from './prelude.form';
import { Spine } from './scene.ts';
import source from './scenes/v8.form';
import { type Cam, drawPlaced, type Placed, pixelsFrom, placedOf } from './select.ts';
import { createCompass } from './ui/compass.ts';
import { tween } from './ui/instrument.ts';
import { easeOutCubic } from './ui/math.ts';
import { block, createShell, link, para } from './ui/shell.ts';
import { createTilt } from './ui/tilt.ts';
import { createTimeStrip } from './ui/timestrip.ts';
import { el, row } from './ui/ui.ts';
import { dayNumber, isoOf } from './ui/when.ts';
import { sceneOf } from './world.ts';

const MAX_ZOOM = 5; // degrees: the least the view's height may be
const WIDEST = 70; // degrees: the most, on the shorter side of a window
const DPR_CAP = 2; // a phone's 3x canvas is more pixels than the tail's loops should be asked for

declare global {
  interface Window {
    __next: {
      /** edit the height of a named pin in the scene's text (`summit`), as an author would, and evaluate again */
      setPin(name: string, height: number): void;
      cameraTo(panDeg: number, tiltDeg: number, fovDeg?: number): void;
      /** turn the eye to a view the scene writes, by its name */
      view(name: string): void;
      counts(): ReturnType<Spine['counts']>;
      draw(): void;
      probe(): ReturnType<Spine['probe']>;
    };
  }
}

for (const g of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(g, (e) => e.preventDefault());
addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

const canvas = document.getElementById('c') as HTMLCanvasElement;
const selCanvas = document.getElementById('sel') as HTMLCanvasElement;

function fit(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function boot(): void {
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) throw new Error('WebGL 2 is not available in this browser');
  const spine = new Spine(gl, canvas);
  let text = source;
  let parts: Part[] = [];
  let views: ReturnType<typeof worldOf>['views'] = [];
  /** the evaluated parts' drawn places, read when first needed (a tap, a selection) and again after the scene changes */
  let placed: Map<string, Placed[]> | null = null;
  const set = (): void => {
    const scene = sceneOf(text, prelude, 'v8.form');
    const w = worldOf(scene);
    views = w.views;
    parts = partsOf(text, scene);
    placed = null;
    spine.setWorld(w);
    if (w.notDrawn.length) note(`not drawn yet: ${w.notDrawn.length} forms, ${w.notDrawn.slice(0, 3).join(', ')} ...`);
  };
  set();
  const placeOf = (p: Part): Placed[] => {
    placed ??= new Map();
    let got = placed.get(p.path);
    if (!got) {
      got = placedOf(p.obj, (x, z) => spine.heightAt(x, z));
      placed.set(p.path, got);
    }
    return got;
  };

  // ---- the view: the eye's pan (degrees clockwise from north), tilt (degrees, up positive) and zoom (the view's height in degrees at a reference window) ----
  let view = { zoom: 40, yaw: 0, pitch: 3 };
  const tanHalf = (deg: number) => Math.tan((deg * Math.PI) / 360);
  const fromTanHalf = (t: number) => (2 * Math.atan(t) * 180) / Math.PI;
  const ref = () => Math.max(1, Math.min(innerWidth, innerHeight));
  const widest = () => fromTanHalf((tanHalf(WIDEST) * ref()) / Math.max(1, canvas.clientWidth, canvas.clientHeight));
  const fovAt = (f: number) => fromTanHalf((tanHalf(Math.min(f, widest())) * canvas.clientHeight) / ref());
  const zoomFor = (fov: number) => fromTanHalf((tanHalf(fov) * ref()) / Math.max(1, canvas.clientHeight));
  const when = { time: 10, date: '2026-06-21', lat: 49 };
  const aim = (): void => {
    spine.camera.yaw = ((view.yaw - 90) * Math.PI) / 180;
    spine.camera.pitch = (view.pitch * Math.PI) / 180;
    spine.fov = (fovAt(view.zoom) * Math.PI) / 180;
  };
  const look = (v: Partial<typeof view>): typeof view => {
    view = { ...view, ...v };
    view.pitch = Math.min(89, Math.max(-89, view.pitch));
    view.zoom = Math.min(widest(), Math.max(MAX_ZOOM, view.zoom));
    aim();
    instruments();
    return view;
  };
  const turnTo = (v: { pan: number; tilt: number; fov: number }): typeof view =>
    look({ yaw: v.pan, pitch: v.tilt, zoom: zoomFor(v.fov) });
  const setWhen = (patch: Partial<typeof when>): void => {
    Object.assign(when, patch);
    spine.setWhen(when.time, when.date, when.lat);
    instruments();
  };
  let stopHoming = () => {};
  const compass = createCompass({
    yaw: () => view.yaw,
    turn: (deg) => look({ yaw: deg }),
    marks: () => {
      const b = spine.bodies();
      return [
        { kind: 'sun', bearing: b.sun[0], elevation: b.sun[1] },
        { kind: 'moon', bearing: b.moon[0], elevation: b.moon[1] },
      ];
    },
  });
  const strip = createTimeStrip({
    time: () => when.time,
    set: (h) => setWhen({ time: h }),
    day: () => dayNumber(when.date) ?? 0,
    setDay: (d) => setWhen({ date: isoOf(d) }),
    lat: () => when.lat,
  });
  const tilt = createTilt({
    pitch: () => view.pitch,
    fov: () => fovAt(view.zoom),
    range: () => [fovAt(MAX_ZOOM), fovAt(widest())],
    hour: () => when.time,
    set: (pitch, fov) => look({ pitch, zoom: zoomFor(fov) }),
    points: () => [],
    glideTo: (fov) => {
      stopHoming();
      const from = view.zoom;
      const to = zoomFor(fov);
      stopHoming = tween(400, easeOutCubic, (e) => look({ zoom: e === 1 ? to : from + (to - from) * e }));
    },
  });
  function instruments(): void {
    compass.update();
    strip.update();
    tilt.update();
  }

  // ---- the selection: one part, by its path; the Forms pane and a tap in the picture both set it ----
  let selected: string | null = null;
  let onSelect = (): void => {};
  const select = (path: string | null): void => {
    selected = path;
    if (path !== null && !parts.some((p) => p.path === path)) {
      note(`${path} is not a part of the scene, so nothing is selected`);
      selected = null;
    }
    selCanvas.hidden = selected === null; // (a hidden canvas is not a blank one to the smoke)
    onSelect();
  };
  const camNow = (): Cam => ({
    eye: spine.eyePosition(),
    yaw: spine.camera.yaw,
    pitch: spine.camera.pitch,
    fov: spine.fov,
    w: canvas.clientWidth,
    h: canvas.clientHeight,
  });
  /** the part whose drawn place is nearest a tap, within `reach` pixels (else none) */
  const partAt = (at: [number, number], reach: number): string | null => {
    const cam = camNow();
    let best: string | null = null;
    let near = reach;
    for (const p of parts) {
      const d = pixelsFrom(cam, placeOf(p), at);
      if (d <= near) {
        near = d;
        best = p.path;
      }
    }
    return best;
  };
  const paintSelection = (): void => {
    if (selected === null) return;
    // the picture has its own box (the instruments take the edges): the gold lies over exactly it
    const box = canvas.getBoundingClientRect();
    Object.assign(selCanvas.style, {
      inset: 'auto',
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
    });
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    const w = Math.round(selCanvas.clientWidth * dpr);
    const h = Math.round(selCanvas.clientHeight * dpr);
    if (selCanvas.width !== w || selCanvas.height !== h) {
      selCanvas.width = w;
      selCanvas.height = h;
    }
    const g = selCanvas.getContext('2d');
    if (!g) throw new Error('the selection canvas has no 2D context');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, selCanvas.clientWidth, selCanvas.clientHeight);
    const p = parts.find((x) => x.path === selected);
    if (p) drawPlaced(g, { ...camNow(), w: selCanvas.clientWidth, h: selCanvas.clientHeight }, placeOf(p));
  };

  // ---- the pointer: drag to look, two fingers or the wheel to zoom, a tap to select ----
  const touches = new Map<number, [number, number]>();
  let tap: { id: number; x: number; y: number; moved: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    tap = touches.size === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false } : null;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener('pointermove', (e) => {
    const a = touches.get(e.pointerId);
    if (!a) return;
    const was = [...touches.values()];
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap.moved = true;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    const now = [...touches.values()];
    if (now.length === 2) {
      const d = (q: typeof was) => Math.hypot((q[0]?.[0] ?? 0) - (q[1]?.[0] ?? 0), (q[0]?.[1] ?? 0) - (q[1]?.[1] ?? 0));
      if (d(now) > 0) look({ zoom: (Math.min(view.zoom, widest()) * d(was)) / d(now) });
    } else {
      const per = fovAt(view.zoom) / canvas.clientHeight;
      look({ yaw: view.yaw - (e.clientX - a[0]) * per, pitch: view.pitch + (e.clientY - a[1]) * per });
    }
  });
  for (const t of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(t, (e) => {
      const was = tap;
      tap = null;
      touches.delete(e.pointerId);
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
  addEventListener('resize', () => look({}));

  // ---- the drawer ----
  const shell = createShell({
    page: {
      built: __BUILT__,
      report: () =>
        `${report()}\n\n${JSON.stringify({ view, when, selected, window: [innerWidth, innerHeight, devicePixelRatio], counts: spine.counts() }, null, 1)}`,
    },
    widthKey: 'landfall.next.sheetWidth',
  });
  const opener = (name: string, make: () => HTMLElement): void => {
    const b = el('button', 'btn', name);
    b.type = 'button';
    b.style.cssText = 'display:block;width:100%;text-align:left;margin-bottom:6px';
    b.onclick = () => shell.drill(name, make(), b);
    shell.presets.append(b);
  };
  const sourcePane = (): HTMLElement => {
    const box = el('div');
    const flag = el('div', 'stale', 'Read-only for now: this is the text the world was built from.');
    const wrap = el('div', 'src');
    const gut = el('pre', 'gut');
    const ta = el('textarea');
    ta.readOnly = true;
    ta.spellcheck = false;
    ta.setAttribute('aria-label', "the scene's Form text");
    ta.value = text;
    gut.textContent = Array.from({ length: text.split('\n').length }, (_, i) => i + 1).join('\n');
    ta.onscroll = () => {
      gut.scrollTop = ta.scrollTop;
    };
    wrap.append(gut, ta);
    box.append(flag, wrap);
    return box;
  };
  const formsPane = (): HTMLElement => {
    const box = el('div');
    const tree = el('div', 'tree');
    const info = el('div', 'inputs');
    const none = 'Select a part to see what is written on it.';
    info.textContent = none;
    const rows = new Map<string, HTMLElement>();
    for (const p of parts) {
      const b = el('button', 'btn', `${'  '.repeat(p.depth)}${p.name}${p.kind ? ` · ${p.kind}` : ''}`);
      b.type = 'button';
      b.onclick = () => select(p.path === selected ? null : p.path);
      rows.set(p.path, b);
      tree.append(b);
    }
    onSelect = () => {
      for (const b of rows.values()) b.classList.remove('on');
      const p = parts.find((x) => x.path === selected);
      const b = selected === null ? undefined : rows.get(selected);
      if (!p || !b) {
        info.textContent = none;
        return;
      }
      b.classList.add('on');
      b.scrollIntoView({ block: 'nearest' });
      const n = placeOf(p).length;
      info.textContent = `${p.path}\n${p.written.join('\n') || '(nothing written)'}\n${n ? '' : 'it has no place of its own to draw'}`;
    };
    onSelect();
    box.append(tree, info);
    return box;
  };
  const viewsPane = (): HTMLElement => {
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
      para(
        'Landfall next is the V8 coast written in the new Form: its ground, river, rocks and grass are drawn from the scene.',
      ),
      para(link('How Landfall works, and the 2026-12-13 review', '../../landfall-review.html')),
    ],
    licence: [
      para('Phylomorph is offered under the Peer Production License.'),
      para('Grass blades after SimonDev’s Quick_Grass (MIT).'),
    ],
    debug: block(
      'Debug',
      row('Report', shell.copyBtn),
      para('Copies the build, the device, the view and the messages to the clipboard.'),
    ),
  });

  // ---- hooks: the page's, for pictures and checks ----
  const w = window as unknown as Record<string, unknown>;
  w['__views'] = (name: string) => {
    const v = views.find((x) => x.name === name);
    if (!v) throw new Error(`the scene has no view "${name}"; it has ${views.map((x) => x.name).join(', ')}`);
    return turnTo(v);
  };
  w['__world'] = () => ({ parts: parts.map((p) => p.path), views, view, when, selected });
  w['__select'] = (path: string | null) => select(path);
  w['__when'] = (patch: Partial<typeof when>) => setWhen(patch);
  w['__drawer'] = (name: string, part?: string) => {
    shell.open();
    const b = [...shell.presets.querySelectorAll('button')].find((x) => x.textContent === name);
    if (!b) throw new Error(`the drawer has no page "${name}"`);
    b.click();
    if (part !== undefined) select(part);
  };
  window.__next = {
    setPin(name, height) {
      const re = new RegExp(`(part ${name} = pin \\{ where = @[^,}]*?/)-?[0-9.]+m`);
      if (!re.test(text)) throw new Error(`the scene has no pin "${name}" with a written height`);
      text = text.replace(re, `$1${height}m`);
      set();
    },
    cameraTo(panDeg, tiltDeg, fovDeg) {
      look({ yaw: panDeg, pitch: tiltDeg, ...(fovDeg === undefined ? {} : { zoom: zoomFor(fovDeg) }) });
    },
    view(name) {
      (w['__views'] as (n: string) => void)(name);
    },
    counts: () => spine.counts(),
    draw: () => spine.draw(),
    probe: () => spine.probe(),
  };

  // ---- start on the first view (or the address's), and draw ----
  const hash = new URLSearchParams(location.hash.slice(1));
  const first = views[0];
  if (first) turnTo(first);
  else problem('the scene has no views', new Error('the eye looks north at its default'));
  if (hash.has('pan') || hash.has('tilt') || hash.has('fov'))
    look({
      yaw: Number(hash.get('pan') ?? view.yaw) || 0,
      pitch: Number(hash.get('tilt') ?? view.pitch) || 0,
      zoom: zoomFor(Number(hash.get('fov') ?? 40) || 40),
    });
  const named = hash.get('view');
  if (named) {
    if (views.some((x) => x.name === named)) (w['__views'] as (n: string) => void)(named);
    else note(`the address asks for the view "${named}", which the scene does not have`);
  }
  setWhen({});
  selCanvas.hidden = true;
  let ready = false;
  const loop = (t: number): void => {
    try {
      fit();
      aim(); // the box may have changed: the view's height is the window's
      spine.time = t / 1000;
      spine.draw();
      paintSelection();
    } catch (e) {
      problem('drawing a frame (the loop has stopped)', e);
      setReady('error');
      return;
    }
    if (!ready) {
      ready = true;
      setReady('ready');
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

try {
  boot();
} catch (e) {
  problem('starting Landfall next', e);
  setReady('error');
}
