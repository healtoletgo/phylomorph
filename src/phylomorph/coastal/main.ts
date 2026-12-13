// The coastal world's page: loads V8's own files, draws the live view, keeps the view in the address (#pan=..&tilt=..&fov=..),
// and always shows, beside it, the originals of the current preset: the painted aspiration and V8's rendered picture, with a slider between them. Every failure goes to the page's messages, the smoke's window.__messages.

import { loadWorld, type Preset, type World } from './data.ts';
import { type Cam, createRenderer, type Renderer } from './view.ts';

type Msg = { lv: 'err' | 'note'; msg: string; n: number };
const log: Msg[] = [];
(window as unknown as { __messages: Msg[] }).__messages = log;
const box = document.getElementById('messages') as HTMLElement;

function say(lv: 'err' | 'note', msg: string, detail?: string): void {
  log.push({ lv, msg, n: log.length });
  const d = document.createElement('div');
  if (lv === 'note') d.className = 'note';
  d.textContent = `${new Date().toISOString().slice(11, 19)} ${lv === 'err' ? 'error' : 'note'}: ${msg}${detail ? `\n${detail}` : ''}`;
  box.append(d);
}
function problem(msg: string, e?: unknown): void {
  const cause = e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : e === undefined ? undefined : String(e);
  say('err', msg, cause);
}
addEventListener('error', (e) => problem(`${e.message} (${(e.filename ?? '').split('/').pop()}:${e.lineno})`, e.error));
addEventListener('unhandledrejection', (e) =>
  problem(e.reason instanceof Error ? e.reason.message : String(e.reason), e.reason),
);

// The aspiration contact sheet (aspiration.png, 1448x1086): a 4x4 grid, rows N..WSW etc. in the order of DIRS. Measured from the image:
// panel columns start at x = 1, 363, 725, 1087, each 360 wide; panel rows are [top, height] below, each ending in a 32 px caption strip
// that is left out. The painting is level at ~62 degrees wide, so each panel is cut to 16:9 about its centre (360 x 202.5) to fill the
// same box as the rendered picture; the rows are 204 to 230 px tall without the caption, so only a little is lost.
const SHEET = 'aspiration.png';
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const PANEL_X = [1, 363, 725, 1087];
const PANEL_W = 360;
const PANEL_ROWS: [number, number][] = [
  [82, 262],
  [348, 244],
  [595, 236],
  [834, 245],
];
const CAPTION = 32;
function panelRect(direction: string): { x: number; y: number; w: number; h: number } | null {
  const i = DIRS.indexOf(direction);
  if (i < 0) return null;
  const [top, height] = PANEL_ROWS[Math.floor(i / 4)] as [number, number];
  const h = (PANEL_W * 9) / 16;
  return { x: PANEL_X[i % 4] as number, y: top + (height - CAPTION - h) / 2, w: PANEL_W, h };
}
const clampFov = (f: number) => Math.min(120, Math.max(4, f));
const wrap = (p: number) => ((p % 360) + 360) % 360;
const r1 = (v: number) => Math.round(v * 100) / 100;

function readAddress(world: World): Cam {
  const first = world.presets[0] as Preset;
  const cam: Cam = { pan: first.pan, tilt: first.tilt, fov: first.fov };
  const q = new URLSearchParams(location.hash.replace(/^#/, ''));
  for (const [k, v] of q) {
    if (k === 'pan' || k === 'tilt' || k === 'fov') {
      const n = Number(v);
      if (!Number.isFinite(n)) say('note', `the address says ${k}=${v}, which is not a number; ${k} stays ${cam[k]}`);
      else cam[k] = n;
    } else if (k === 'show')
      say(
        'note',
        `the address has show=${v}; the page no longer has that key (it always shows the originals beside the live view); it is ignored`,
      );
    else say('note', `the address has "${k}", which this page does not know; it is ignored`);
  }
  cam.pan = wrap(cam.pan);
  cam.tilt = Math.min(89, Math.max(-89, cam.tilt));
  cam.fov = clampFov(cam.fov);
  return cam;
}

async function main(): Promise<void> {
  const world = await loadWorld();
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const select = document.getElementById('preset') as HTMLSelectElement;
  const img = document.getElementById('orig') as HTMLImageElement;
  const painted = document.getElementById('painted') as HTMLCanvasElement;
  const pane = document.getElementById('pane') as HTMLElement;
  const split = document.getElementById('split') as HTMLElement;
  const noPainting = document.getElementById('no-painting') as HTMLElement;
  const readout = document.getElementById('readout') as HTMLElement;
  const origCap = document.getElementById('orig-cap') as HTMLElement;
  const cam = readAddress(world);
  let renderer: Renderer;
  renderer = createRenderer(canvas, world, (m) => problem(m));

  select.append(new Option('Custom view', ''));
  world.presets.forEach((p, i) => {
    select.append(new Option(p.label, String(i)));
  });
  const matching = () =>
    world.presets.findIndex(
      (p) => Math.abs(p.pan - cam.pan) < 0.05 && Math.abs(p.tilt - cam.tilt) < 0.05 && Math.abs(p.fov - cam.fov) < 0.05,
    );
  let shown = Math.max(0, matching());
  img.addEventListener('error', () => problem(`the original picture ${img.src} did not load`));

  // the painting: the sheet is loaded once, then each panel is cut out into the canvas
  const sheet = new Image();
  let sheetReady = false;
  sheet.addEventListener('load', () => {
    sheetReady = true;
    sync();
  });
  sheet.addEventListener('error', () => problem(`the aspiration sheet ${sheet.src} did not load`));
  sheet.src = SHEET;
  const paint = (direction: string) => {
    const r = panelRect(direction);
    pane.classList.toggle('bare', !r);
    if (!r || !sheetReady) return;
    painted.width = 960;
    painted.height = 540;
    const g = painted.getContext('2d');
    if (!g) return problem('the painting canvas has no 2d context');
    g.imageSmoothingQuality = 'high';
    g.drawImage(sheet, r.x, r.y, r.w, r.h, 0, 0, 960, 540);
  };
  // the slider: where the bar stands, in percent from the left; the painting is shown left of it
  let bar = 50;
  const setBar = (pct: number) => {
    bar = Math.min(100, Math.max(0, pct));
    pane.style.setProperty('--bar', `${bar}%`);
    split.setAttribute('aria-valuenow', String(Math.round(bar)));
  };
  const dragTo = (e: PointerEvent) => {
    const r = pane.getBoundingClientRect();
    setBar(((e.clientX - r.left) / r.width) * 100);
  };
  split.addEventListener('pointerdown', (e) => {
    split.setPointerCapture(e.pointerId);
    dragTo(e);
  });
  split.addEventListener('pointermove', (e) => {
    if (split.hasPointerCapture(e.pointerId)) dragTo(e);
  });
  split.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') setBar(bar - step);
    else if (e.key === 'ArrowRight') setBar(bar + step);
    else if (e.key === 'Home') setBar(0);
    else if (e.key === 'End') setBar(100);
    else return;
    e.preventDefault();
  });
  setBar(50);

  let queued = false;
  const frame = () => {
    queued = false;
    try {
      renderer.draw(cam);
      (window as unknown as { __ready: string }).__ready = 'ready';
    } catch (e) {
      problem('drawing the live view failed', e);
    }
  };
  const redraw = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(frame);
    }
  };
  const sync = () => {
    const m = matching();
    if (m >= 0) shown = m;
    select.value = m >= 0 ? String(m) : '';
    const p = world.presets[shown] as Preset;
    if (!img.src.endsWith(p.picture)) img.src = p.picture;
    paint(p.direction);
    noPainting.hidden = panelRect(p.direction) !== null;
    origCap.textContent = `Originals, ${p.label}: pan ${p.pan}, tilt ${p.tilt}, HFOV ${p.fov}${m >= 0 ? '' : ' (the live view has moved from it)'}`;
    readout.textContent = `pan ${r1(cam.pan)}°  tilt ${r1(cam.tilt)}°  HFOV ${r1(cam.fov)}°`;
    history.replaceState(null, '', `#pan=${r1(cam.pan)}&tilt=${r1(cam.tilt)}&fov=${r1(cam.fov)}`);
  };
  const change = () => {
    sync();
    redraw();
  };
  select.addEventListener('change', () => {
    const p = world.presets[Number(select.value)];
    if (!p) return;
    cam.pan = p.pan;
    cam.tilt = p.tilt;
    cam.fov = p.fov;
    change();
  });

  // size: the canvas follows its frame (16:9 whatever the shape of the page: the horizontal field of view means what it says)
  const resize = () => {
    const w = Math.min(1920, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
    if (w < 16) return;
    renderer.resize(w, Math.round((w * 9) / 16));
    redraw();
  };
  new ResizeObserver(resize).observe(canvas);

  // drag turns and tilts, two fingers or the wheel change the field of view
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (pointers.size === 1) {
      const k = cam.fov / canvas.clientWidth;
      cam.pan = wrap(cam.pan - (e.clientX - p.x) * k);
      cam.tilt = Math.min(89, Math.max(-89, cam.tilt + (e.clientY - p.y) * k));
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0 && d > 0) cam.fov = clampFov((cam.fov * pinch) / d);
      pinch = d;
    }
    change();
  });
  const up = (e: PointerEvent) => pointers.delete(e.pointerId);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      cam.fov = clampFov(cam.fov * Math.exp(e.deltaY * 0.001));
      change();
    },
    { passive: false },
  );
  addEventListener('hashchange', () => {
    Object.assign(cam, readAddress(world));
    change();
  });
  // for the comparison shots: the page's own state, set from outside
  (window as unknown as { coastal: unknown }).coastal = { cam, redraw, presets: world.presets };
  sync();
  resize();
  redraw();
}

main().catch((e) => problem('the coastal page could not start', e));
