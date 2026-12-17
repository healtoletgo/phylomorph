// Landfall, round 8: the interface, read-only. The canvas, and over it the instruments (the compass, the strip,
// the tilt band) and the drawer: Source (the scene's text),
// Forms (its parts; a part selected is drawn in gold), Views (where the eye turns), About (the messages log,
// Copy report). Every failure goes to the messages log (log.ts).

import { viewOfAddress } from './address.ts';
import { dayAndNight, durationOf, paced } from './daynight.ts';
import { type Follow, follow, type Look, type Point, type Spot, seenAt, turnedTo } from './follow.ts';
import { DiagError, type Diagnostic, formatDiagnostic } from './form/diagnostics.ts';
import { evaluate, type World, worldOf } from './form/eval.ts';
import { edit, printPolar } from './form/print.ts';
import { type Handle, type Part, partsOf } from './forms.ts';
import { loadingPicture } from './loading.ts';
import { hold, info, messages, note, onMessage, problem, release, report, setReady } from './log.ts';
import prelude from './prelude.form';
import { type FramePart, type Plants, Spine } from './scene.ts';
import source from './scenes/v8.form';
import { type Cam, drawHandle, drawPlaced, handleAt, type Placed, pixelsFrom, placedOf, planeAt } from './select.ts';
import { startTrail, frame as trailFrame, step as trailStep } from './trail.ts';
import { createCompass } from './ui/compass.ts';
import { tween } from './ui/instrument.ts';
import { easeOutCubic } from './ui/math.ts';
import { notice } from './ui/notice.ts';
import { clockNow, dateNow, latitudeHere, MEASURED } from './ui/now.ts';
import { createPlayer, type PlayerState } from './ui/player.ts';
import { block, createShell, link, para } from './ui/shell.ts';
import { createStrip } from './ui/strip.ts';
import { createTilt } from './ui/tilt.ts';
import { el, row } from './ui/ui.ts';
import { dayNumber, isoOf } from './ui/when.ts';

const SCROLL_TURNS = 2.5; // how many times as far a scroll turns the view as a drag of as many pixels
const COAST_MS = 325; // how long flung land takes to slow to a third: about as a Mac's two-finger scroll does
const MAX_ZOOM = 5; // degrees: the least the view's height may be
// degrees: the most, on the longer side of a window. A flat picture draws what is off its middle larger, by 1/cos^2
// of the angle: at 70 the edges were half as large again, and things swelled and slid as the view turned (Shawn,
// 2026-12-15)
const WIDEST = 50;
// the canvas's density while the view moves: a phone's 3x canvas is more pixels than the tail's loops should be asked
// for then
const DPR_CAP = 2;
// Adaptive density: once the view has been still for STILL_MS the canvas goes to the screen's own density (to 3x),
// so a 3x phone is as crisp as the desktop when looked at;
// only if the frames at rest at DPR_CAP already come at the refresh's rate (FULL_RATE_MS);
// and if its own first SHARP_FRAMES (the first few left out) take longer,
// it goes back to DPR_CAP until the view moves again
const DPR_SHARP = 3;
const STILL_MS = 500;
const SHARP_MS = 33;
const FULL_RATE_MS = 18; // a frame interval at the refresh's own rate (60 Hz: 16.7 ms)
// the bench's still and part-by-part stages draw each frame this many times,
// so a cost under the refresh's 16.7 ms shows (the refresh's step, over 8, is 2 ms)
const REPEAT = 8;
const SHARP_FRAMES = 20;
let movedAt = 0;
let sharp: 'no' | 'trying' | 'yes' | 'refused' = 'no';
let sharpGaps: number[] = [];
let sharpRefusals = 0;
// a density the measuring holds (holdDensity), so its numbers compare across runs
let densityHeld: number | null = null;
const moved = (): void => {
  movedAt = performance.now();
  sharp = 'no';
};

interface DragStats {
  moves: number;
  /** ms to rebuild the world and draw it, each move: the check, the evaluation, the constants, the bake, the frame */
  ms: number[];
  /** the mean of where it went, per move */
  split: { check: number; set: number; eye: number; store: number; draw: number };
  medianMs: number;
  /** GLSL programs compiled during the drag (0 when only constants moved) */
  compiles: number;
  bakes: number;
}

interface Drag {
  path: string;
  index: number;
  h: Handle;
  /** the text when the drag began: every move is made from it, so a cancel is putting it back */
  base: string;
  /** the level the handle is dragged over, and the pointer's offset from the handle's place at the start */
  y: number;
  grab: [number, number];
  /** the pointer's latest place, until the next frame builds it */
  at: [number, number] | null;
  literal: string;
  ms: number[];
  programs0: number;
  bakes0: number;
}

declare global {
  interface Window {
    __landfall: {
      /** edit the height of a named pin in the scene's text (`summit`), as an author would, and evaluate again */
      setPin(name: string, height: number): void;
      /**
       * drag a handle of a part (`ground.alpine.summit`, handle 0) by (east, north) metres in `steps` moves,
       * through the same path as the pointer's; the drag's numbers
       */
      drag(path: string, index: number, east: number, north: number, steps?: number): DragStats;
      /**
       * replace the Source box's text as typing would (and check it at once, not after the pause);
       * the diagnostics, if it has a mistake
       */
      type(text: string): Diagnostic[];
      text(): string;
      stale(): boolean;
      cameraTo(panDeg: number, tiltDeg: number, fovDeg?: number): void;
      /** turn the eye to a view the scene writes, by its name */
      view(name: string): void;
      counts(): ReturnType<Spine['counts']>;
      draw(): void;
      probe(): ReturnType<Spine['probe']>;
      /** the ground's height (metres above the datum) under a place: x east, z south */
      heightAt(x: number, z: number): number;
      groundAt(x: number, z: number): number;
      /**
       * the canvas rows where the ground is at each horizontal distance from the eye,
       * along the ray through a canvas column (the look's measuring)
       */
      groundRows(col: number, distances: number[]): number[];
      /** hold the page clock at a time in seconds (null lets it run) */
      hold(seconds: number | null): void;
      /** the day and night paused at a share (0 to 1) of its time, for pictures */
      dayAndNight(share: number): void;
      /** the benchmark of About → Debug (its numbers go to the messages) */
      bench(): Promise<void>;
      holdDensity(dpr: number | null): void;
      /** how far the plants are grown, 0 to 1: from where they are, over seconds; `now`: at once (for pictures) */
      grow(to: Partial<Record<Plants, number>>, now?: boolean): void;
      blades(): { slots: number; cells: number; baked: number; takeCost(): unknown };
      /**
       * leave parts of the frame out (the benchmark's FramePart names:
       * blades, volume, ...), to measure what each draws; [] puts all back
       */
      leaveOut(parts: FramePart[]): void;
      /** the study: draw the undergrowth as pictures (true) or as the marched volume (false) */
      pictures(on: boolean): void;
      /** the layers of pictures blended per undergrowth pixel after a frame: mean, worst, pixels */
      layers(): { mean: number; worst: number; pixels: number };
      density(): { width: number; height: number; sharp: string; sinceMoved: number; judged: number };
    };
  }
}

for (const g of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(g, (e) => e.preventDefault());
addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

const canvas = document.getElementById('c') as HTMLCanvasElement;
const selCanvas = document.getElementById('sel') as HTMLCanvasElement;

let canvasDpr = 1; // the canvas's density, as fit() last set it
function fit(): void {
  const dpr =
    densityHeld ?? Math.min(window.devicePixelRatio || 1, sharp === 'trying' || sharp === 'yes' ? DPR_SHARP : DPR_CAP);
  canvasDpr = dpr;
  const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

/** how much of a frame the opening's steps may take (ms); a step itself can be longer */
const STEP_MS = 8;

// backlog 4, split boot():
// the bench first, then the source and the drag
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the reason is in the comment above
function boot(): void {
  startTrail(`${__COMMIT__}${__DIRTY__ ? ' (dirty)' : ''}, built ${__BUILT__}`);
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) throw new Error('WebGL 2 is not available in this browser');
  const spine = new Spine(gl, canvas);
  // a lost context (iOS drops it when the GPU is kept too long, and the page then looks hung):
  // stop, say so on screen and in the log; when it returns the page is rebuilt
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    problem('the GPU context was lost (the frame loop is stopped)', new Error('webglcontextlost'));
    setReady('error');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    note('the GPU context came back: the page is rebuilt');
    location.reload();
  });
  let text = source;
  let parts: Part[] = [];
  let saidNotDrawn = '';
  let views: World['views'] = [];
  let lastWorld: World | null = null;
  /**
   * the evaluated parts' drawn places, read when first needed (a tap, a selection) and again after the scene changes
   */
  let placed: Map<string, Placed[]> | null = null;
  /**
   * the Source box's state: the diagnostics of the text last checked (a mistake keeps the last good world drawn,
   * and says so)
   */
  let diags: Diagnostic[] = [];
  let stale = false;
  let onSource = (): void => {};
  let onParts = (): void => {};
  let drag: Drag | null = null;
  /**
   * where a rebuild's time goes (ms since last read): checking the text (evaluate, the world, the parts),
   * giving the world to the renderer (constants, the field's CPU body), the frame (the bakes and the draw)
   */
  const lap = { check: 0, set: 0, draw: 0 };
  /**
   * The text, checked and drawn. A mistake (a diagnostic at a span,
   * or any failure) leaves the last good world as it was. True when the text is now the world.
   */
  const tryText = (t: string, opening = false): boolean => {
    let built: { w: World; parts: Part[] };
    const t0 = performance.now();
    try {
      const scene = evaluate(t, {}, prelude);
      built = { w: worldOf(scene, undefined, lastWorld), parts: partsOf(t, scene) };
    } catch (e) {
      diags = e instanceof DiagError ? [e.diag] : [];
      if (!(e instanceof DiagError)) problem('checking the edited text (the last good world stays)', e);
      stale = true;
      onSource();
      return false;
    }
    lap.check += performance.now() - t0;
    const t1 = performance.now();
    try {
      spine.setWorld(built.w, opening);
    } catch (e) {
      let again: unknown = null;
      if (lastWorld) {
        try {
          spine.setWorld(lastWorld);
        } catch (e2) {
          again = e2;
        }
      }
      if (again === null) problem('drawing the edited text (the last good world is drawn again)', e);
      else
        problem(
          'drawing the edited text, then the last good world again (nothing is drawn; the second error is the cause)',
          new Error(e instanceof Error ? e.message : String(e), { cause: again }),
        );
      diags = [];
      stale = true;
      onSource();
      return false;
    }
    lap.set += performance.now() - t1;
    text = t;
    lastWorld = built.w;
    views = built.w.views;
    const was = parts.map((p) => p.path).join();
    parts = built.parts;
    placed = null;
    diags = [];
    stale = false;
    // said when it changes, not on every rebuild (a drag rebuilds on every move)
    const notDrawn = built.w.notDrawn.length
      ? `not drawn yet: ${built.w.notDrawn.length} forms, ${built.w.notDrawn.slice(0, 3).join(', ')} ...`
      : '';
    if (notDrawn && notDrawn !== saidNotDrawn) note(notDrawn);
    saidNotDrawn = notDrawn;
    onSource();
    if (parts.map((p) => p.path).join() !== was) onParts();
    return true;
  };
  // (in steps: the page's own controls are there at once, and the loop makes the world a little a frame)
  if (!tryText(text, true)) throw new Error('the scene text does not check (its diagnostic is in the messages)');
  /**
   * the ground under a part's drawn place: the store's (thousands of places are read at a tap; the field's CPU body, at
   * tens of ms each, froze the page for a minute), but while a handle is dragged the level it stands at
   */
  const ground = (x: number, z: number): number => (drag ? drag.y : spine.groundAt(x, z));
  const placeOf = (p: Part): Placed[] => {
    placed ??= new Map();
    let got = placed.get(p.path);
    if (!got) {
      got = placedOf(p.obj, ground);
      placed.set(p.path, got);
    }
    return got;
  };

  // ---- the view: the eye's pan (degrees clockwise from north), tilt (degrees,
  // up positive) and zoom (the view's height in degrees at a reference window) ----
  let view = { zoom: 40, yaw: 0, pitch: 3 };
  const tanHalf = (deg: number) => Math.tan((deg * Math.PI) / 360);
  const fromTanHalf = (t: number) => (2 * Math.atan(t) * 180) / Math.PI;
  const ref = () => Math.max(1, Math.min(innerWidth, innerHeight));
  const widest = () => fromTanHalf((tanHalf(WIDEST) * ref()) / Math.max(1, canvas.clientWidth, canvas.clientHeight));
  const fovAt = (f: number) => fromTanHalf((tanHalf(Math.min(f, widest())) * canvas.clientHeight) / ref());
  const zoomFor = (fov: number) => fromTanHalf((tanHalf(fov) * ref()) / Math.max(1, canvas.clientHeight));
  const when = { time: clockNow(), date: dateNow(), lat: latitudeHere() ?? MEASURED.lat }; // it opens at now
  spine.setWhen(when.time, when.date, when.lat);
  const aim = (): void => {
    spine.camera.yaw = ((view.yaw - 90) * Math.PI) / 180;
    spine.camera.pitch = (view.pitch * Math.PI) / 180;
    spine.fov = (fovAt(view.zoom) * Math.PI) / 180;
    spine.finestFov = (fovAt(MAX_ZOOM) * Math.PI) / 180;
  };
  const look = (v: Partial<typeof view>): typeof view => {
    view = { ...view, ...v };
    moved();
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
    moved();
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
  const strip = createStrip({
    time: () => when.time,
    set: (d, h) => setWhen({ date: isoOf(d), time: h }),
    day: () => {
      const d = dayNumber(when.date);
      if (d === null) throw new Error(`the date ${JSON.stringify(when.date)} is not an ISO date (YYYY-MM-DD)`);
      return d;
    },
    setDay: (d) => setWhen({ date: isoOf(d) }),
    lat: () => when.lat,
    setLat: (lat) => setWhen({ lat }),
  });
  const tilt = createTilt({
    pitch: () => view.pitch,
    fov: () => fovAt(view.zoom),
    range: () => [fovAt(MAX_ZOOM), fovAt(widest())],
    sun: () => spine.bodies().sun[1],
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
    if (!p) return;
    const cam = { ...camNow(), w: selCanvas.clientWidth, h: selCanvas.clientHeight };
    drawPlaced(g, cam, placeOf(p));
    if (stale) return; // the handles write into the text the world was built from, which the box no longer holds
    // while a handle is dragged only it is drawn (the others' heights are not read each frame)
    if (drag) drawHandle(g, cam, handleGround, drag.h.x, drag.h.z, drag.h.kind, true);
    else for (const hd of handlesCache(p)) drawHandle(g, cam, handleGround, hd.x, hd.z, hd.kind, false);
  };
  /** the handles of a part, their heights read once for the scene (the field's CPU body is slow) */
  const handleHeights = new Map<string, number>();
  const handleGround = (x: number, z: number): number => {
    if (drag) return drag.y;
    const y = handleHeights.get(`${x},${z}`);
    if (y === undefined) throw new Error(`a handle at ${x},${z} was drawn before its ground height was read`);
    return y;
  };
  const handlesCache = (p: Part): Handle[] => {
    for (const h of p.handles) {
      const key = `${h.x},${h.z}`;
      if (!handleHeights.has(key)) handleHeights.set(key, spine.groundAt(h.x, h.z));
    }
    return p.handles;
  };

  // ---- dragging a handle: each move prints the new literal into its span and builds the world from that text,
  // by the value hash (constants move, no program compiles) ----
  const wrap360 = (d: number): number => ((d % 360) + 360) % 360;
  const dragStart = (index: number, at: [number, number] | null): Drag | null => {
    const p = parts.find((x) => x.path === selected);
    const h = p?.handles[index];
    if (!p || !h) return null;
    if (stale) {
      note('the text has a mistake, so there is nothing to drag: fix it first');
      return null;
    }
    const y = handleHeights.get(`${h.x},${h.z}`) ?? spine.groundAt(h.x, h.z);
    drag = {
      path: p.path,
      index,
      h,
      base: text,
      y,
      grab: at ? [h.x - at[0], h.z - at[1]] : [0, 0],
      at: null,
      literal: '',
      ms: [],
      programs0: spine.counts().programs[0],
      bakes0: spine.counts().bakes[0],
    };
    hold(); // each move rebuilds the world: its bake lines are counted, and the drag's own line says the total
    placed = null;
    lap.check = lap.set = lap.draw = 0;
    spine.lap.eye = spine.lap.store = 0;
    return drag;
  };
  /**
   * build the world with the handle at (x, z): the moved literal in the text, checked, evaluated, drawn; the ms it took
   */
  const dragTo = (x: number, z: number): void => {
    const d = drag;
    if (!d) return;
    trailStep('a handle drag: the world rebuilt from the moved text');
    const t0 = performance.now();
    const east = x + d.grab[0];
    const north = -(z + d.grab[1]);
    d.literal = printPolar({
      bearing: {
        lo: wrap360((Math.atan2(east, north) * 180) / Math.PI),
        hi: wrap360((Math.atan2(east, north) * 180) / Math.PI),
      },
      distance: { lo: Math.hypot(east, north), hi: Math.hypot(east, north) },
      elevation: d.h.elevation,
    });
    if (!tryText(edit(d.base, d.h.span, d.literal))) {
      problem(
        'moving the handle',
        new Error(`the moved literal ${d.literal} made a text that does not check; the drag is cancelled`),
      );
      dragEnd(false);
      return;
    }
    const nowPart = parts.find((q) => q.path === d.path)?.handles[d.index];
    // the glyph follows the literal (the span stays the one in the text the drag began from)
    if (nowPart) d.h = { ...d.h, x: nowPart.x, z: nowPart.z };
    const t2 = performance.now();
    spine.draw();
    spine.finish();
    lap.draw += performance.now() - t2;
    d.ms.push(performance.now() - t0);
  };
  const stats = (d: Drag): DragStats => {
    const sorted = [...d.ms].sort((a, b) => a - b);
    const n = Math.max(1, d.ms.length);
    return {
      moves: d.ms.length,
      ms: d.ms,
      split: {
        check: lap.check / n,
        set: lap.set / n,
        eye: spine.lap.eye / n,
        store: spine.lap.store / n,
        draw: lap.draw / n,
      },
      medianMs: sorted[Math.floor(sorted.length / 2)] ?? 0,
      compiles: spine.counts().programs[0] - d.programs0,
      bakes: spine.counts().bakes[0] - d.bakes0,
    };
  };
  let lastDrag: DragStats | null = null;
  let onDrag = (): void => {};
  /** let go: the moved literal goes into the Source box through its own undo history; or put the text back (Escape) */
  const dragEnd = (keep: boolean): DragStats | null => {
    const d = drag;
    if (!d) return null;
    drag = null;
    placed = null;
    handleHeights.clear();
    const out = stats(d);
    if (!keep) tryText(d.base);
    const quiet = release();
    if (!keep)
      info(
        `handle drag of ${d.path} undone: ${out.moves} moves, the text put back (${quiet} rebuild lines not listed)`,
      );
    else if (d.ms.length) {
      writeBack(d.base, d.h.span, d.literal);
      lastDrag = out;
      info(
        `handle drag of ${d.path}: ${out.moves} moves, median ${out.medianMs.toFixed(1)} ms, ${out.compiles} ` +
          `programs compiled, ${out.bakes} baked (${quiet} rebuild lines not listed)`,
      );
    }
    onDrag();
    return out;
  };
  /**
   * the box shows the text of the drag's end, written as typing would (selecting the old literal and inserting the new
   * keeps the box's undo)
   */
  let writeBack = (_base: string, _span: { start: number; end: number }, _literal: string): void => {};

  // ---- the pointer: drag or scroll to look, pinch to zoom, a tap to select ----
  /**
   * Turns the eye so that what is in the middle moves so many pixels right and down. Looking up or down, a turn carries
   * the middle less far, so it turns more.
   */
  const carry = (right: number, down: number): void => {
    const per = ((360 / Math.PI) * tanHalf(fovAt(view.zoom))) / canvas.clientHeight; // the degrees a pixel spans there
    const turn = per / Math.max(0.2, Math.cos((view.pitch * Math.PI) / 180));
    look({ yaw: view.yaw - right * turn, pitch: view.pitch + down * per });
  };
  /** things look so many times as big as they did */
  const magnify = (times: number): void => {
    look({ zoom: Math.min(view.zoom, widest()) / times });
  };
  const touches = new Map<number, [number, number]>();
  const RAD = Math.PI / 180;
  const lookNow = (): Look => ({ yaw: view.yaw * RAD, pitch: view.pitch * RAD });
  const spotOf = ([x, y]: Point): Spot => {
    const t = (2 * tanHalf(fovAt(view.zoom))) / canvas.clientHeight;
    return [(x - canvas.clientWidth / 2) * t, (canvas.clientHeight / 2 - y) * t];
  };
  /** the one finger the land is under, and the way to what it holds */
  let grabbed: { finger: Follow; what: Look } | null = null;
  const grab = (p: Point, t: number): void => {
    grabbed = { finger: follow(p, t), what: seenAt(lookNow(), spotOf(p)) };
  };
  /** turns the view so that what the finger holds is where the finger is when the frame now begun is shown */
  const keepUnder = (): void => {
    if (!grabbed) return;
    const recent = gaps.slice(-9).sort((a, b) => a - b);
    const p = grabbed.finger.at(recent[recent.length >> 1] ?? 1000 / 60);
    const to = turnedTo(grabbed.what, spotOf(p), lookNow());
    const [yaw, pitch] = [to.yaw / RAD, to.pitch / RAD];
    if (Math.abs(yaw - view.yaw) > 1e-6 || Math.abs(pitch - view.pitch) > 1e-6) look({ yaw, pitch });
  };
  /** the view turning by itself after a flick, degrees a ms, and where it has turned to */
  let coasting: { yaw: number; pitch: number; at: typeof view } | null = null;
  /** let go: the view goes on turning as fast as the finger was turning it */
  const fling = (now: number): void => {
    if (!grabbed) return;
    const v = grabbed.finger.flung(now);
    if (v[0] === 0 && v[1] === 0) return;
    const from = lookNow();
    const [x, y] = grabbed.finger.at(0);
    const a = turnedTo(grabbed.what, spotOf([x, y]), from);
    const b = turnedTo(grabbed.what, spotOf([x + 8 * v[0], y + 8 * v[1]]), from);
    coasting = { yaw: (b.yaw - a.yaw) / RAD / 8, pitch: (b.pitch - a.pitch) / RAD / 8, at: view };
  };
  /** a frame of it, slower and slower, until it rests or anything else moves the view */
  const coast = (ms: number): void => {
    if (!coasting) return;
    if (view !== coasting.at) {
      coasting = null;
      return;
    }
    const dt = Math.min(50, ms);
    const fall = Math.exp(-dt / COAST_MS);
    const gone = COAST_MS * (1 - fall);
    const at = look({ yaw: view.yaw + coasting.yaw * gone, pitch: view.pitch + coasting.pitch * gone });
    const next = { yaw: coasting.yaw * fall, pitch: coasting.pitch * fall, at };
    const aPixel = (360 / Math.PI / canvas.clientHeight) * tanHalf(fovAt(view.zoom));
    coasting = Math.hypot(next.yaw, next.pitch) > 0.006 * aPixel ? next : null;
  };
  let tap: { id: number; x: number; y: number; moved: boolean } | null = null;
  const pointerAt = (e: PointerEvent): [number, number] => {
    const box = canvas.getBoundingClientRect();
    return [e.clientX - box.left, e.clientY - box.top];
  };
  /** the handle of the selected part under the pointer, if any */
  const handleUnder = (e: PointerEvent): number => {
    const p = parts.find((x) => x.path === selected);
    if (!p || stale) return -1;
    const cam = camNow();
    const at = pointerAt(e);
    const reach = e.pointerType === 'touch' ? 28 : 16;
    let best = -1;
    let near = reach;
    handlesCache(p).forEach((h, i) => {
      const q = handleAt(cam, handleGround, h.x, h.z);
      const d = q ? Math.hypot(q[0] - at[0], q[1] - at[1]) : Number.POSITIVE_INFINITY;
      if (d <= near) {
        near = d;
        best = i;
      }
    });
    return best;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (playing) return;
    const hi = handleUnder(e);
    if (hi >= 0 && touches.size === 0) {
      const p = parts.find((x) => x.path === selected);
      const h = p?.handles[hi];
      const start = h ? planeAt(camNow(), handleGround(h.x, h.z), ...pointerAt(e)) : null;
      if (dragStart(hi, start)) {
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
    // (a finger laid on land that is going stops it, and selects nothing)
    const caught = coasting !== null;
    coasting = null;
    tap = touches.size === 0 && !caught ? { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false } : null;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 1) grab(pointerAt(e), e.timeStamp);
    else grabbed = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      drag.at = planeAt(camNow(), drag.y, ...pointerAt(e));
      return;
    }
    const a = touches.get(e.pointerId);
    if (!a) return;
    const was = [...touches.values()];
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 6) tap.moved = true;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    const now = [...touches.values()];
    if (now.length === 2) {
      const d = (q: typeof was) => Math.hypot((q[0]?.[0] ?? 0) - (q[1]?.[0] ?? 0), (q[0]?.[1] ?? 0) - (q[1]?.[1] ?? 0));
      if (d(now) > 0 && d(was) > 0) magnify(d(now) / d(was));
    } else grabbed?.finger.move(pointerAt(e), e.timeStamp); // the frame carries the land there (keepUnder)
  });
  for (const t of ['pointerup', 'pointercancel'] as const)
    canvas.addEventListener(t, (e) => {
      if (drag) {
        dragEnd(t === 'pointerup');
        return;
      }
      const was = tap;
      tap = null;
      touches.delete(e.pointerId);
      if (t === 'pointerup' && touches.size === 0) fling(e.timeStamp);
      const [left] = touches.values(); // (of a pinch's two, the one still down takes hold)
      grabbed = null;
      if (touches.size === 1 && left) {
        const box = canvas.getBoundingClientRect();
        grab([left[0] - box.left, left[1] - box.top], e.timeStamp);
      }
      if (t === 'pointerup' && was && was.id === e.pointerId && !was.moved) {
        const box = canvas.getBoundingClientRect();
        select(partAt([e.clientX - box.left, e.clientY - box.top], e.pointerType === 'touch' ? 44 : 24));
      }
    });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (playing) return;
      // a trackpad's pinch comes as a wheel with Ctrl held (a mouse's wheel with Ctrl too: its notch is a big step)
      if (e.ctrlKey) magnify(Math.exp(-0.01 * Math.max(-25, Math.min(25, e.deltaY))));
      else {
        // two fingers on a trackpad, or a wheel: the land goes the way they do, and farther
        const px = SCROLL_TURNS * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
        carry(-e.deltaX * px, -e.deltaY * px);
      }
    },
    { passive: false },
  );
  // Safari tells of a trackpad's pinch in events of its own (on a touch screen too, where the two touches have it)
  let pinched = 1;
  canvas.addEventListener('gesturestart', () => {
    pinched = 1;
  });
  canvas.addEventListener('gesturechange', (e) => {
    const { scale } = e as Event & { scale: number };
    if (playing || touches.size > 0 || !(scale > 0)) return;
    magnify(scale / pinched);
    pinched = scale;
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag) {
      dragEnd(false);
      return;
    }
    if (playing) {
      if (e.key === 'Escape') pausePlay();
      else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) press();
      return;
    }
    const t = e.target as HTMLElement;
    if (t !== document.body && t !== canvas) return;
    const k = e.key;
    if (k === 'ArrowLeft') look({ yaw: view.yaw - 3 });
    else if (k === 'ArrowRight') look({ yaw: view.yaw + 3 });
    else if (k === 'ArrowUp') look({ pitch: view.pitch + 3 });
    else if (k === 'ArrowDown') look({ pitch: view.pitch - 3 });
    else if (k === '+' || k === '=') magnify(1.1);
    else if (k === '-') magnify(1 / 1.1);
  });
  addEventListener('resize', () => look({}));

  /** the last 240 frames' intervals, ms (the report's frame rate: a phone's report must say how fast it drew) */
  const gaps: number[] = [];
  const frames = () => {
    if (!gaps.length) return null;
    const s = [...gaps].sort((a, b) => a - b);
    const at = (q: number) => +(s[Math.min(s.length - 1, Math.floor(q * s.length))] as number).toFixed(1);
    return { n: s.length, medianMs: at(0.5), p90Ms: at(0.9), worstMs: at(1) };
  };
  // ---- the benchmark (About → Debug): a fixed tour on the page's own frame loop, as the person sees it.
  // Each stage's frame intervals
  // and the loop's own work go to the messages (so Copy report carries them);
  // the view, the time and the text are put back after ----
  // repeat: the frame drawn this many times each frame (a stage's), so a cost under the screen's refresh shows:
  // the interval is then the draws' cost, not the refresh's
  const bench: { sample: { gap: number; work: number }[] | null; running: boolean; repeat: number } = {
    sample: null,
    running: false,
    repeat: 1,
  };
  /**
   * a fixed CPU task's time (ms, the best of three): the same at the start and end of a cool run;
   * slower at the end when the phone throttled
   */
  const heat = (): number => {
    let best = Infinity;
    let sink = 0;
    for (let k = 0; k < 3; k++) {
      const t = performance.now();
      for (let i = 0; i < 2_000_000; i++) sink += Math.sqrt(i + sink * 1e-9) % 7;
      best = Math.min(best, performance.now() - t);
    }
    if (!Number.isFinite(sink)) throw new Error('the heat probe overflowed');
    return best;
  };
  const nextFrame = () => new Promise<number>((ok) => requestAnimationFrame(ok));
  const spread = (xs: number[]): string => {
    if (!xs.length) return 'none';
    const s = [...xs].sort((a, b) => a - b);
    const at = (q: number) => (s[Math.min(s.length - 1, Math.floor(q * s.length))] as number).toFixed(1);
    return `${at(0.5)}/${at(0.9)}/${at(1)}`;
  };
  /**
   * before each frame for `ms`, step(f) with f from 0 to 1, the frame drawn `repeat` times;
   * then the stage's numbers, as a line in the messages
   */
  const stage = async (name: string, ms: number, step: (f: number) => void, repeat = 1): Promise<void> => {
    spine.clearAir(); // (the opening's fog is not what is timed)
    spine.grassCost = null;
    bench.sample = [];
    bench.repeat = repeat;
    const t0 = performance.now();
    try {
      for (let f = 0; f < 1; f = (performance.now() - t0) / ms) {
        step(f);
        await nextFrame();
      }
    } finally {
      bench.repeat = 1;
    }
    const got = bench.sample;
    bench.sample = null;
    const ownWork = (): string => {
      const c = spine.grassCost;
      spine.grassCost = null;
      return c
        ? `; the costliest listing's own work ${c.total.toFixed(1)} ms (${(c.rows / 1000).toFixed(0)}k rows): ` +
            `listing ${c.list.toFixed(1)}, pool ${c.pool.toFixed(1)}, upload ${c.upload.toFixed(1)}, ` +
            `bake calls ${c.bake.toFixed(1)} (${c.draws} draws, ~${c.calls} GL calls)`
        : '; no listing baked rows';
    };
    const fps = got.length / (ms / 1000);
    // drawn `repeat` times a frame: a draw's cost is the mean interval over repeat (the mean, not the median:
    // an interval is a whole number of refreshes, and only the mean
    // of a run of them reads between), unless the frames still came at the refresh's rate (then a draw costs that or
    // less)
    const mean = got.length ? got.reduce((a, x) => a + x.gap, 0) / got.length : 0;
    const each =
      repeat > 1
        ? `; drawn ${repeat} times a frame: ${mean <= FULL_RATE_MS ? 'under ' : ''}${(mean / repeat).toFixed(1)} ms ` +
          'a draw'
        : '';
    info(
      `bench ${name}: ${got.length} frames in ${(ms / 1000).toFixed(1)} s (${fps.toFixed(0)} fps); interval ` +
        `${spread(got.map((x) => x.gap))} ms, the loop's own work ${spread(got.map((x) => x.work))} ms ` +
        `(median/p90/worst)${each}; blade slots ${(spine.grassSlots / 1000).toFixed(0)}k in ${spine.grassCellCount} ` +
        `cells (the last frame; ${(spine.grassBaked / 1000).toFixed(0)}k rows baked by the last listing)` +
        ownWork(),
    );
  };
  /**
   * one part's cost: the view held, the part switched on, off, off, on ... within a fraction of a second, each side
   * a few draws timed until the GPU has finished them (a frame's interval is whole refreshes: too coarse for a part).
   * Says the cost (the median of the neighbouring on-and-off differences, and their spread) and what a draw takes
   * with the part.
   */
  const pair = async (name: string, off: FramePart): Promise<void> => {
    const [COUPLES, DRAWS] = [9, 6];
    const side = async (without: boolean): Promise<number> => {
      await nextFrame();
      if (without) spine.off.add(off);
      else spine.off.delete(off);
      spine.draw(); // the switch's own work (a list made again) and what the GPU still had in hand: not counted
      spine.finish();
      const t = performance.now();
      for (let i = 0; i < DRAWS; i++) spine.draw();
      spine.finish();
      return (performance.now() - t) / DRAWS;
    };
    const costs: number[] = [];
    const whole: number[] = [];
    try {
      for (let c = 0; c < COUPLES; c++) {
        const first = await side(c % 2 === 1);
        const second = await side(c % 2 === 0);
        const [on, without] = c % 2 === 0 ? [first, second] : [second, first];
        costs.push(on - without);
        whole.push(on);
      }
    } finally {
      spine.off.delete(off);
    }
    const sorted = (xs: number[]): number[] => [...xs].sort((a, b) => a - b);
    const mid = (xs: number[]): number => sorted(xs)[xs.length >> 1] as number;
    const all = sorted(costs);
    info(
      `bench ${name}, ${off} on and off: costs ${mid(costs).toFixed(1)} ms a draw ` +
        `(${(all[0] as number).toFixed(1)} to ` +
        `${(all[all.length - 1] as number).toFixed(1)}) of ${mid(whole).toFixed(1)}, ` +
        `${((100 * mid(costs)) / mid(whole)).toFixed(0)}%`,
    );
  };
  const runBench = async (say: (s: string) => void): Promise<void> => {
    if (playing) throw new Error('the day and night is playing: leave it first (Done)');
    const keep = { view: { ...view }, when: { ...when }, selected };
    const t0 = performance.now();
    // the canvas held at the moving density for the whole run (a still stage would otherwise try the sharp one midway),
    // so every run times the same pixels
    const densityWas = densityHeld;
    densityHeld = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    fit();
    setWhen(MEASURED);
    for (let i = 0; i < 20; i++) await nextFrame(); // the sky's cube redrawn for the hour, a step a frame
    const heatStart = heat();
    info(
      `bench: started; canvas ${canvas.width}x${canvas.height} at ${devicePixelRatio}x, ${views.length} views, the ` +
        'meadow still at 60° and 5°, five zooms turning, the parts switched on and off at 60° and 5°, two turns, ' +
        'a day and a handle drag',
    );
    try {
      for (const v of views) {
        say(`view ${v.name}`);
        await stage(`view "${v.name}"`, 500, () => turnTo(v));
      }
      // zooming in (Shawn, 2026-12-14: smooth zoomed out, sluggish zoomed far in):
      // the meadow's view held still at the widest and tightest zoom (early, while the phone is
      // cool: a still view keeps its blade table, the frame's work when looked at), then turning slowly at each zoom,
      // then at the widest and tightest zoom with each part left
      // out in turn, so the frame time each part costs shows on a device with no GPU timer
      const meadowView = views.find((v) => v.name === 'Rolling grass hills') ?? views[0];
      if (!meadowView) note('bench: the scene has no views, so no zoom stages');
      else {
        for (const fov of [60, 5]) {
          say(`zoom ${fov}°, still`);
          look({ yaw: meadowView.pan, pitch: meadowView.tilt, zoom: zoomFor(fov) });
          await stage(`zoom ${fov}° on "${meadowView.name}", still`, 2000, () => {}, REPEAT);
        }
        for (const fov of [60, 30, 15, 8, 5]) {
          say(`zoom ${fov}°`);
          await stage(`zoom ${fov}° on "${meadowView.name}", turning`, 2000, (f) =>
            look({ yaw: meadowView.pan + 20 * f, pitch: meadowView.tilt, zoom: zoomFor(fov) }),
          );
        }
        // each part switched off and on in turn within seconds, so both sides are equally warm and the difference
        // is the part's own cost (two runs, or two stages, differ more by the phone's heat than by a part).
        // 'grass pictures' off is the marched volume they replaced: its cost is new less old, below zero a saving
        const parts60: FramePart[] = ['grass pictures', 'volume', 'blades', 'rocks', 'trees', 'cloud shadows'];
        for (const [fov, offs] of [
          [60, parts60],
          [5, ['grass pictures', 'volume', 'blades']],
        ] as [number, FramePart[]][]) {
          look({ yaw: meadowView.pan, pitch: meadowView.tilt, zoom: zoomFor(fov) });
          for (const off of offs) {
            say(`${fov}°, ${off} on and off`);
            await pair(`zoom ${fov}°`, off);
          }
        }
        // the trees again where they are most of the view: a near grove, and a forest far off
        for (const name of ['Woodland refuge', 'Layered mountains']) {
          const v = views.find((x) => x.name === name);
          if (!v) {
            note(`bench: the scene has no view "${name}", so its trees were not timed`);
            continue;
          }
          say(`${name}, trees on and off`);
          turnTo(v);
          await pair(`"${name}"`, 'trees');
        }
        say('midnight, night on and off');
        look({ yaw: meadowView.pan, pitch: meadowView.tilt, zoom: zoomFor(60) });
        setWhen({ time: 0 });
        for (let i = 0; i < 20; i++) await nextFrame(); // the sky's cube redrawn for the hour, a step a frame
        await pair('zoom 60° at midnight', 'night');
        setWhen(MEASURED);
      }
      say('a turn, wide');
      await stage('a turn, wide', 4000, (f) => look({ yaw: keep.view.yaw + 360 * f, pitch: 3, zoom: widest() }));
      say('a turn, the tightest zoom');
      await stage('a turn, the tightest zoom', 4000, (f) =>
        look({ yaw: keep.view.yaw + 360 * f, pitch: 0, zoom: MAX_ZOOM }),
      );
      look(keep.view);
      say('a day');
      await stage('a day, midnight to midnight', 4000, (f) => setWhen({ time: 24 * f }));
      setWhen(MEASURED);
      const pin = parts.find((p) => p.kind === 'pin' && p.handles.length) ?? parts.find((p) => p.handles.length);
      if (!pin) note('bench: the scene has no part with a handle, so no drag was timed');
      else {
        say(`a drag of ${pin.path}`);
        select(pin.path);
        const d = dragStart(0, null);
        if (!d) throw new Error(`the drag of ${pin.path} did not start`);
        const { x, z } = d.h;
        bench.sample = [];
        for (let i = 1; i <= 20 && drag; i++) {
          dragTo(x + i, z);
          await nextFrame();
        }
        bench.sample = null;
        const out = dragEnd(false); // the text is put back: the benchmark leaves the scene as it found it
        if (!out) throw new Error('the drag ended without numbers');
        lastDrag = out;
        paintDrag();
        info(
          `bench a drag of ${pin.path}: ${out.moves} moves, ${spread(out.ms)} ms (median/p90/worst); check ` +
            `${out.split.check.toFixed(1)}, renderer ${out.split.set.toFixed(1)} (eye ground ` +
            `${out.split.eye.toFixed(1)}, stores ${out.split.store.toFixed(1)}), frame ` +
            `${out.split.draw.toFixed(1)}; ${out.compiles} programs compiled, ${out.bakes} baked`,
        );
      }
      const heatEnd = heat();
      const slower = heatEnd / heatStart;
      info(
        `bench: done in ${((performance.now() - t0) / 1000).toFixed(0)} s; a fixed CPU task took ` +
          `${heatStart.toFixed(1)} ms at the start and ${heatEnd.toFixed(1)} ms at the end (${slower.toFixed(2)}x)`,
      );
      if (slower > 1.3)
        note(
          `bench: the phone slowed ${slower.toFixed(1)}x during the run (its fixed CPU task, start to end): it ` +
            'throttled, as it will in use, so the later lines are the warm phone; compare them with the same lines ' +
            'of another run',
        );
    } finally {
      densityHeld = densityWas;
      bench.sample = null;
      spine.off.clear();
      if (drag) dragEnd(false);
      look(keep.view);
      setWhen(keep.when);
      select(keep.selected);
    }
  };

  // ---- day and night (About): daynight.ts played over a length of time, the picture alone on the screen ----
  // `gone`: the ms played before `since`, the moment it last began or went on (null while it is paused)
  let playing: { ms: number; gone: number; since: number | null } | null = null;
  let latWas = when.lat; // the latitude before the film
  const goneMs = (p: NonNullable<typeof playing>): number =>
    Math.min(p.ms, p.gone + (p.since === null ? 0 : performance.now() - p.since));
  const stateOf = (p: NonNullable<typeof playing>): PlayerState =>
    goneMs(p) >= p.ms ? 'complete' : p.since === null ? 'paused' : 'playing';
  let awake: WakeLockSentinel | null = null;
  /** the screen kept on while it plays (a phone left alone would lock itself) */
  const stayAwake = async (): Promise<void> => {
    if (!navigator.wakeLock) {
      note('this browser cannot keep the screen on, so the device may lock during the day and night');
      return;
    }
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (playing && stateOf(playing) === 'playing' && !awake) awake = lock;
      else await lock.release();
    } catch (e) {
      note(`the screen may turn off during the day and night: keeping it on was refused (${e})`);
    }
  };
  const letSleep = (): void => {
    const lock = awake;
    awake = null;
    lock?.release().catch((e: unknown) => note(`letting the screen turn off again was refused (${e})`));
  };
  // the browser drops the lock when the page is hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) letSleep();
    else if (playing && stateOf(playing) === 'playing') void stayAwake();
  });
  /** the player's one button: pause; play on; or, complete, from the start again */
  const press = (): void => {
    const p = playing;
    if (!p) return;
    const state = stateOf(p);
    p.gone = state === 'complete' ? 0 : goneMs(p);
    p.since = state === 'playing' ? null : performance.now();
    if (state === 'playing') letSleep();
    else void stayAwake();
  };
  const pausePlay = (): void => {
    if (playing && stateOf(playing) === 'playing') press();
  };
  /** plays it over `ms`; with `at`, paused at that share of the time (for pictures) */
  const play = (ms: number, at: number | null = null): void => {
    if (bench.running) {
      notice('hint', 'The benchmark is running: wait for it to finish.');
      return;
    }
    if (playing) return;
    stopHoming();
    strip.stop();
    latWas = when.lat;
    if (drag) dragEnd(false);
    touches.clear();
    tap = null;
    shell.shut();
    playing = { ms, gone: (at ?? 0) * ms, since: at === null ? performance.now() : null };
    posed = '';
    select(null);
    document.body.classList.add('playing', 'quiet');
    if (at !== null) return;
    void stayAwake();
    const root = document.documentElement;
    if (root.requestFullscreen)
      root
        .requestFullscreen()
        .then(() => (playing ? undefined : document.exitFullscreen()))
        .catch((e: unknown) => note(`the day and night plays in the window: full screen was refused (${e})`));
    else note('the day and night plays in the window: this browser has no full screen for a page');
  };
  /**
   * the page's instruments come back over the picture as it stands: the view, the day and the hour stay, and the
   * latitude is the viewer's own again (the film has one of its own)
   */
  const leave = (): void => {
    if (!playing) return;
    playing = null;
    setWhen({ lat: latWas });
    document.body.classList.remove('playing', 'quiet');
    player.hide();
    letSleep();
    if (document.fullscreenElement)
      document.exitFullscreen().catch((e: unknown) => note(`leaving full screen was refused (${e})`));
  };
  const player = createPlayer({ press, done: leave });
  // the notices open before Go wait until the end; an error while it plays shows them at once
  onMessage(() => {
    if (messages.at(-1)?.lv === 'err') document.body.classList.remove('quiet');
  });
  // Escape pauses, as in Bell & Silence; in full screen it goes to the browser, which only leaves full screen
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) pausePlay();
  });
  let posed = ''; // the moment and the frame last posed: paused or complete, the view is at rest and draws as one
  const playStep = (): void => {
    if (!playing) return;
    const gone = goneMs(playing);
    const state = stateOf(playing);
    player.show(state, playing.ms - gone);
    if (state === 'complete' && awake) letSleep();
    const high = fovAt(widest());
    const across = fromTanHalf((tanHalf(high) * canvas.clientWidth) / Math.max(1, canvas.clientHeight));
    const pose = `${gone} ${high} ${across}`;
    if (pose === posed) return;
    posed = pose;
    const m = dayAndNight(paced(gone / playing.ms), { high, across });
    turnTo(m.view);
    setWhen(m.when);
  };
  // the last presses, where the browser says they were and on what (the report's): a button that does not answer is
  // then told from a press that never came, or came elsewhere
  const taps: string[] = [];
  addEventListener(
    'pointerdown',
    (e) => {
      const on = e.target instanceof Element ? (e.target.closest('[id]')?.id ?? e.target.tagName) : 'the window';
      taps.push(`${Math.round(e.clientX)},${Math.round(e.clientY)} of ${innerWidth}x${innerHeight} on ${on}`);
      if (taps.length > 12) taps.shift();
    },
    { capture: true },
  );
  // ---- the drawer ----
  const shell = createShell({
    page: {
      built: __BUILT__,
      report: () =>
        `${report()}\n\n${JSON.stringify(
          {
            view,
            when,
            selected,
            window: [innerWidth, innerHeight, devicePixelRatio],
            screen: [screen.width, screen.height],
            visible: visualViewport && [visualViewport.width, visualViewport.height, visualViewport.offsetTop],
            installed: matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches,
            taps,
            canvas: [canvas.width, canvas.height, sharp],
            frames: frames(),
            counts: spine.counts(),
            lastDrag,
          },
          null,
          1,
        )}`,
    },
    widthKey: 'landfall.sheetWidth',
  });
  const opener = (name: string, make: () => HTMLElement): void => {
    const b = el('button', 'btn', name);
    b.type = 'button';
    b.style.cssText = 'display:block;width:100%;text-align:left;margin-bottom:6px';
    b.onclick = () => shell.drill(name, make(), b);
    shell.presets.append(b);
  };
  // The Source box: one textarea, which is the document (its own undo is the undo).
  // Typing is checked after a pause; a mistake is shown at its span and the last good world stays drawn.
  const srcBox = el('div');
  const flag = el('div', 'stale');
  const wrap = el('div', 'src');
  const gut = el('pre', 'gut');
  const ta = el('textarea');
  const diagList = el('div', 'diag');
  ta.spellcheck = false;
  ta.setAttribute('aria-label', "the scene's Form text");
  ta.value = text;
  wrap.append(gut, ta);
  srcBox.append(flag, wrap, diagList);
  ta.onscroll = () => {
    gut.scrollTop = ta.scrollTop;
  };
  let checked = text; // the text the diagnostics were made from
  const paintSource = (): void => {
    flag.textContent = stale
      ? 'This text has a mistake, so the world drawn is from the last good text.'
      : 'The world follows what is typed here; a mistake keeps the last good world.';
    flag.style.color = stale ? '#ff8a80' : '';
    const bad = new Set(diags.map((d) => d.span.line));
    const lines = ta.value.split('\n').length;
    const nodes: (HTMLElement | string)[] = [];
    for (let i = 1; i <= lines; i++) {
      const n = el('span', '', String(i));
      if (bad.has(i)) {
        n.style.cssText = 'color:#ff8a80;font-weight:bold';
        n.title = diags.find((d) => d.span.line === i)?.message ?? '';
      }
      nodes.push(n, '\n');
    }
    gut.replaceChildren(...nodes);
    diagList.replaceChildren(
      ...diags.map((d) => {
        const b = el('button', 'btn');
        b.type = 'button';
        b.style.cssText = 'display:block;width:100%;text-align:left;white-space:pre-wrap';
        b.textContent = formatDiagnostic(d);
        b.onclick = () => {
          ta.focus();
          if (ta.value === checked) ta.setSelectionRange(d.span.start, Math.max(d.span.end, d.span.start + 1));
        };
        return b;
      }),
    );
  };
  onSource = paintSource;
  let pause: ReturnType<typeof setTimeout> | undefined;
  const checkBox = (): Diagnostic[] => {
    clearTimeout(pause);
    checked = ta.value;
    if (checked === text) {
      diags = [];
      stale = false;
      paintSource();
    } else tryText(checked);
    return diags;
  };
  ta.oninput = () => {
    clearTimeout(pause);
    paintSource();
    pause = setTimeout(() => {
      if (!drag) checkBox();
    }, 250);
  };
  writeBack = (base, span, literal) => {
    const t = edit(base, span, literal);
    if (ta.value === t) return;
    if (ta.value !== base) {
      note('the Source box was changed during the drag, so the dragged literal is not written into it');
      return;
    }
    // inserting through the focused box keeps its undo; a box that is not shown cannot be focused, and is set instead
    const keep = document.activeElement;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(span.start, span.end);
    const ok = document.activeElement === ta && document.execCommand('insertText', false, literal);
    if (!ok) {
      ta.value = t;
      note('the Source box is not shown, so the dragged literal was set in it without its undo history');
    }
    if (keep instanceof HTMLElement && keep !== ta) keep.focus({ preventScroll: true });
    checked = t;
    paintSource();
  };
  onDrag = () => paintSource();
  paintSource();
  const sourcePane = (): HTMLElement => srcBox;
  const formsPane = (): HTMLElement => {
    const box = el('div');
    const tree = el('div', 'tree');
    const detail = el('div', 'inputs');
    const none = 'Select a part to see what is written on it.';
    detail.textContent = none;
    const rows = new Map<string, HTMLElement>();
    const fill = (): void => {
      rows.clear();
      tree.replaceChildren();
      for (const p of parts) {
        const b = el('button', 'btn', `${'  '.repeat(p.depth)}${p.name}${p.kind ? ` · ${p.kind}` : ''}`);
        b.type = 'button';
        b.onclick = () => select(p.path === selected ? null : p.path);
        rows.set(p.path, b);
        tree.append(b);
      }
    };
    fill();
    onSelect = () => {
      for (const b of rows.values()) b.classList.remove('on');
      const p = parts.find((x) => x.path === selected);
      const b = selected === null ? undefined : rows.get(selected);
      if (!p || !b) {
        detail.textContent = none;
        return;
      }
      b.classList.add('on');
      b.scrollIntoView({ block: 'nearest' });
      const n = placeOf(p).length;
      detail.textContent =
        `${p.path}\n${p.written.join('\n') || '(nothing written)'}\n` +
        `${n ? '' : 'it has no place of its own to draw'}`;
    };
    onParts = () => {
      fill();
      onSelect();
    };
    onSelect();
    box.append(tree, detail);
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
  const dragLine = para('Handle drag: none yet.');
  const benchLine = para(
    'Runs a fixed tour of about 55 s: every view, five zooms, the tightest zoom with each part left out, two full ' +
      'turns, a day, a handle drag. Leave the page alone while it runs; then Copy report.',
  );
  const benchBtn = el('button', 'btn', 'Run benchmark');
  benchBtn.type = 'button';
  benchBtn.onclick = () => {
    if (bench.running) return;
    bench.running = true;
    benchBtn.disabled = true;
    shell.shut(); // the whole screen is the canvas while it runs: a drawer left open would time a smaller picture
    runBench((st) => {
      benchLine.textContent = `Running: ${st}…`;
    })
      .then(() => {
        benchLine.textContent = 'Done: the numbers are in the messages. Copy report to send them.';
        notice('hint', 'Benchmark done: copy the report to send the numbers.', { ms: 0 });
      })
      .catch((e: unknown) => {
        problem('the benchmark (stopped; the view and the text are put back)', e);
        benchLine.textContent = 'Stopped by an error: see the messages.';
        notice('error', 'The benchmark stopped on an error: copy the report to send it.');
      })
      .finally(() => {
        bench.running = false;
        benchBtn.disabled = false;
      });
  };
  const growButtons = (what: Plants): HTMLButtonElement[] =>
    (
      [
        ['Grow', 1],
        ['Shrink', 0],
      ] as const
    ).map(([name, to]) => {
      const b = el('button', 'btn', name);
      b.type = 'button';
      b.setAttribute('aria-label', `${name.toLowerCase()} the ${what}`);
      b.onclick = () => spine.grow({ [what]: to });
      return b;
    });
  const durationIn = el('input', 'duration');
  durationIn.type = 'text';
  durationIn.autocomplete = 'off';
  durationIn.autocapitalize = 'off';
  durationIn.spellcheck = false;
  durationIn.value = '10m';
  durationIn.setAttribute('aria-label', 'duration');
  const durationBad = para('Write a time above 0, like 17m, 17s or 1m 30s. A number alone is seconds.');
  durationBad.style.color = 'var(--bad-ink)';
  durationBad.hidden = true;
  const goBtn = el('button', 'btn', 'Go');
  goBtn.type = 'button';
  goBtn.setAttribute('aria-label', 'play the day and night');
  goBtn.onclick = () => {
    const ms = durationOf(durationIn.value);
    durationBad.hidden = ms !== null;
    if (ms !== null) play(ms);
  };
  durationIn.onkeydown = (e) => {
    if (e.key === 'Enter') goBtn.click();
  };
  const paintDrag = (): void => {
    dragLine.textContent = lastDrag
      ? `Handle drag: ${lastDrag.moves} moves, median ${lastDrag.medianMs.toFixed(1)} ms (worst ` +
        `${Math.max(...lastDrag.ms).toFixed(1)}; check ${lastDrag.split.check.toFixed(1)}, renderer ` +
        `${lastDrag.split.set.toFixed(1)} (eye ground ${lastDrag.split.eye.toFixed(1)}, stores ` +
        `${lastDrag.split.store.toFixed(1)}), frame ${lastDrag.split.draw.toFixed(1)}), ${lastDrag.compiles} ` +
        `programs compiled, ${lastDrag.bakes} baked.`
      : 'Handle drag: none yet.';
  };
  const afterDrag = onDrag;
  onDrag = () => {
    afterDrag();
    paintDrag();
  };
  opener('Source', sourcePane);
  opener('Forms', formsPane);
  opener('Views', viewsPane);
  shell.finish({
    extra: block(
      'Day and night',
      para(
        'One day and one night, the eye following the sun from its rise and then the moon until it is gone. The ' +
          'duration is like 17m or 17s.',
      ),
      row('Duration', durationIn, goBtn),
      durationBad,
    ),
    intro: [
      para(
        'Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms ' +
          'arise, transform and dissolve.',
      ),
      para(
        'Landfall is the V8 coast written in the new Form: its ground, river, rocks, grass and trees are drawn ' +
          'from the ' +
          'scene.',
      ),
      para(link('Landfall field notes, visual review and earlier studies', './notes/')),
      para(link('How Landfall works, and the 2026-12-13 review', '../../landfall-review.html')),
    ],
    licence: [
      para(
        'Phylomorph is offered under the ',
        link('Peer Production License', 'https://raw.githubusercontent.com/healtoletgo/phylomorph/main/LICENSE'),
        '.',
      ),
      para(
        'Grass blades after SimonDev’s ',
        link('Quick_Grass', 'https://github.com/simondevyoutube/Quick_Grass'),
        ' (',
        link('MIT', 'https://raw.githubusercontent.com/simondevyoutube/Quick_Grass/main/LICENSE'),
        ').',
      ),
      para(
        'The player’s words are set in ',
        link('Montserrat', 'https://github.com/JulietaUla/Montserrat'),
        ' (',
        link('SIL Open Font License 1.1', 'https://openfontlicense.org/open-font-license-official-text/'),
        ').',
      ),
    ],
    debug: block(
      'Debug',
      row('Report', shell.copyBtn),
      para('Copies the build, the device, the view and the messages to the clipboard.'),
      row('Trees', ...growButtons('trees')),
      row('Grass', ...growButtons('grass')),
      row('Flowers', ...growButtons('flowers')),
      para('Grow from the ground to their full size, or shrink back into it.'),
      row('Benchmark', benchBtn),
      benchLine,
      dragLine,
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
  /**
   * the place on the level plane at height `y` under a point of the picture (CSS pixels from the canvas's corner):
   * where a pixel is, for pictures and checks
   */
  w['__planeAt'] = (px: number, py: number, y: number) => planeAt(camNow(), y, px, py);
  w['__select'] = (path: string | null) => select(path);
  w['__when'] = (patch: Partial<typeof when>) => setWhen(patch);
  w['__drawer'] = (name: string, part?: string) => {
    shell.open();
    const b = [...shell.presets.querySelectorAll('button')].find((x) => x.textContent === name);
    if (!b) throw new Error(`the drawer has no page "${name}"`);
    b.click();
    if (part !== undefined) select(part);
  };
  window.__landfall = {
    setPin(name, height) {
      const re = new RegExp(`(part ${name} = pin \\{ where = @[^,}]*?/)-?[0-9.]+m`);
      if (!re.test(text)) throw new Error(`the scene has no pin "${name}" with a written height`);
      if (!tryText(text.replace(re, `$1${height}m`)))
        throw new Error(`the edited scene does not check: ${diags.map(formatDiagnostic).join('; ')}`);
    },
    drag(path, index, east, north, steps = 4) {
      select(path);
      if (!dragStart(index, null)) throw new Error(`${path} has no handle ${index} to drag`);
      const d = drag as Drag | null;
      if (!d) throw new Error('the drag did not start');
      const { x, z } = d.h;
      for (let i = 1; i <= steps; i++) {
        dragTo(x + (east * i) / steps, z - (north * i) / steps);
        if (!drag) break;
      }
      const out = dragEnd(true);
      if (!out) throw new Error('the drag ended without numbers');
      return out;
    },
    type(t) {
      ta.value = t;
      return checkBox();
    },
    text: () => text,
    stale: () => stale,
    cameraTo(panDeg, tiltDeg, fovDeg) {
      spine.clearAir();
      look({ yaw: panDeg, pitch: tiltDeg, ...(fovDeg === undefined ? {} : { zoom: zoomFor(fovDeg) }) });
    },
    view(name) {
      (w['__views'] as (n: string) => void)(name);
    },
    counts: () => spine.counts(),
    draw: () => spine.draw(),
    probe: () => spine.probe(),
    heightAt: (x, z) => spine.heightAt(x, z),
    groundAt: (x, z) => spine.groundAt(x, z),
    groundRows: (col, distances) => spine.groundRows(col, distances),
    hold(seconds) {
      spine.clearAir();
      held = seconds;
    },
    bench: () => runBench(() => {}),
    dayAndNight(share) {
      leave();
      play(600_000, share);
    },
    blades: () => ({
      slots: spine.grassSlots,
      cells: spine.grassCellCount,
      baked: spine.grassBaked,
      takeCost() {
        const c = spine.grassCost;
        spine.grassCost = null;
        return c;
      },
    }),
    pictures(on) {
      spine.pictures = on;
    },
    layers: () => spine.countLayers(),
    leaveOut(off) {
      spine.off.clear();
      for (const o of off) spine.off.add(o);
    },
    grow: (to, now) => spine.grow(to, now),
    holdDensity(dpr) {
      spine.clearAir();
      densityHeld = dpr;
    },
    density: () => ({
      width: canvas.width,
      height: canvas.height,
      sharp,
      sinceMoved: performance.now() - movedAt,
      judged: sharpGaps.length,
    }),
  };

  // ---- start on the first view (or the address's), and draw ----
  const hash = new URLSearchParams(location.hash.slice(1));
  const first = views[0];
  if (first) turnTo(first);
  else problem('the scene has no views', new Error('the eye looks north at its default'));
  const asked = viewOfAddress(hash, { fov: [MAX_ZOOM, WIDEST] });
  for (const m of asked.mistakes) note(m);
  if (asked.pan !== undefined || asked.tilt !== undefined || asked.fov !== undefined)
    look({
      yaw: asked.pan ?? view.yaw,
      pitch: asked.tilt ?? view.pitch,
      zoom: asked.fov !== undefined ? zoomFor(asked.fov) : view.zoom,
    });
  const named = hash.get('view');
  if (named) {
    if (views.some((x) => x.name === named)) (w['__views'] as (n: string) => void)(named);
    else note(`the address asks for the view "${named}", which the scene does not have`);
  }
  setWhen({});
  selCanvas.hidden = true;
  let ready = false;
  let lastT: number | null = null;
  // a hidden page draws no frames: the time it was hidden is not a frame's (a report once showed a 23.7 s "frame" from
  // a tab left in the background)
  document.addEventListener('visibilitychange', () => {
    lastT = null;
  });
  // the look's measuring holds the page's clock at a time (seconds), so two pictures differ only by the wind
  let held: number | null = null;
  const loop = (t: number): void => {
    if (lost) return;
    let loading: HTMLElement | null = null;
    trailFrame(
      lastT === null ? null : t - lastT,
      `view yaw ${view.yaw.toFixed(1)}, pitch ${view.pitch.toFixed(1)}, zoom ${view.zoom.toFixed(1)}; canvas ` +
        `${canvas.width}x${canvas.height}`,
    );
    if (lastT !== null) {
      gaps.push(t - lastT);
      if (gaps.length > 240) gaps.shift();
    }
    const sinceLast = lastT === null ? 0 : t - lastT;
    lastT = t;
    const t0 = performance.now();
    // adaptive density (DPR_SHARP): still long enough, try the screen's own; judge it on its frames;
    // moving (moved()) goes back at once
    if (densityHeld === null && (window.devicePixelRatio || 1) > DPR_CAP && !drag) {
      if (sharp === 'no' && t0 - movedAt > STILL_MS && gaps.length >= 10) {
        // tried only when the frames at rest already come at the screen's full rate (a frame's interval is the
        // refresh's, however little it does, so a slower view's cost at the
        // sharp density cannot be read from it, and a view slower than the refresh would not hold 2.25 times the
        // pixels): no second of slow frames and visible switch each time it comes to rest
        const recent = gaps.slice(-10).sort((x, y) => x - y);
        const median = recent[5] as number;
        if (median <= FULL_RATE_MS) {
          sharp = 'trying';
          sharpGaps = [];
        } else {
          sharp = 'refused';
          if (sharpRefusals++ === 0)
            note(
              `the canvas stays at ${DPR_CAP}x: frames here take ${median.toFixed(0)} ms, slower than the screen's ` +
                `refresh, so its own density (${Math.min(window.devicePixelRatio, DPR_SHARP)}x, more than twice the ` +
                'pixels) is not tried; it looks again each time the view comes to rest',
            );
        }
      } else if (sharp === 'trying' && gaps.length) {
        sharpGaps.push(gaps[gaps.length - 1] as number);
        if (sharpGaps.length >= SHARP_FRAMES + 3) {
          const judged = sharpGaps.slice(3).sort((a, b) => a - b);
          const median = judged[Math.floor(judged.length / 2)] as number;
          if (median <= SHARP_MS) sharp = 'yes';
          else {
            sharp = 'refused';
            if (sharpRefusals++ === 0)
              note(
                `the canvas stays at ${DPR_CAP}x: still frames at the screen's ${Math.min(
                  window.devicePixelRatio,
                  DPR_SHARP,
                )}x took ${median.toFixed(0)} ms (over ${SHARP_MS});
                  it tries again each time the view comes to rest`,
              );
          }
        }
      }
    }
    try {
      coast(sinceLast);
      keepUnder(); // first: a moving view is drawn at its own density (fit)
      fit();
      playStep();
      aim(); // the box may have changed: the view's height is the window's
      spine.time = held ?? t / 1000;
      // detail chosen at the moving density, whatever the canvas's
      spine.detailScale = Math.min(canvasDpr, DPR_CAP) / canvasDpr;
      spine.step(STEP_MS);
      if (spine.reach === 0) {
        trailStep(`opening: ${spine.last}`);
        requestAnimationFrame(loop);
        return;
      }
      loading = document.getElementById('loading');
      if (loading) spine.dissolve(loadingPicture(loading));
      if (drag?.at) {
        // a handle moved: the world is built from the moved text and drawn, and the frame's cost is the whole of it
        const [x, z] = drag.at;
        drag.at = null;
        dragTo(x, z);
      } else for (let i = 0; i < bench.repeat; i++) spine.draw();
      paintSelection();
    } catch (e) {
      problem('drawing a frame (the loop has stopped)', e);
      setReady('error');
      return;
    }
    const took = performance.now() - t0;
    if (bench.sample && gaps.length) bench.sample.push({ gap: gaps[gaps.length - 1] as number, work: took });
    if (took > 1000)
      problem(
        `a frame took ${took.toFixed(0)} ms (the page was frozen that long)`,
        new Error(`the frame's own work: ${spine.last}`),
      );
    loading?.remove(); // (the first frame is the same fog, and has its words)
    if (!ready && spine.reach === Number.POSITIVE_INFINITY) {
      ready = true;
      setReady('ready');
    }
    trailStep('the frame done: waiting for the browser to give the next one');
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// after the browser has painted once, so that it says it is loading before the work begins
requestAnimationFrame(() =>
  setTimeout(() => {
    try {
      boot();
    } catch (e) {
      problem('starting Landfall', e);
      setReady('error');
    }
  }),
);
