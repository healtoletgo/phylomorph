// The coastal world's page: loads V8's own files, draws the live view, keeps the view in the address (#pan=..&tilt=..&fov=..&show=..),
// and shows the original picture of the current preset for comparison. Every failure goes to the page's messages, the smoke's window.__messages.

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

type Show = 'live' | 'both' | 'original';
const SHOWS: Show[] = ['live', 'both', 'original'];
const clampFov = (f: number) => Math.min(120, Math.max(4, f));
const wrap = (p: number) => ((p % 360) + 360) % 360;
const r1 = (v: number) => Math.round(v * 100) / 100;

function readAddress(world: World): { cam: Cam; show: Show } {
  const first = world.presets[0] as Preset;
  const cam: Cam = { pan: first.pan, tilt: first.tilt, fov: first.fov };
  let show: Show = 'live';
  const q = new URLSearchParams(location.hash.replace(/^#/, ''));
  for (const [k, v] of q) {
    if (k === 'pan' || k === 'tilt' || k === 'fov') {
      const n = Number(v);
      if (!Number.isFinite(n)) say('note', `the address says ${k}=${v}, which is not a number; ${k} stays ${cam[k]}`);
      else cam[k] = n;
    } else if (k === 'show') {
      if ((SHOWS as string[]).includes(v)) show = v as Show;
      else say('note', `the address says show=${v}; the choices are ${SHOWS.join(', ')}; showing the live view`);
    } else say('note', `the address has "${k}", which this page does not know; it is ignored`);
  }
  cam.pan = wrap(cam.pan);
  cam.tilt = Math.min(89, Math.max(-89, cam.tilt));
  cam.fov = clampFov(cam.fov);
  return { cam, show };
}

async function main(): Promise<void> {
  const world = await loadWorld();
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const views = document.getElementById('views') as HTMLElement;
  const select = document.getElementById('preset') as HTMLSelectElement;
  const img = document.getElementById('orig') as HTMLImageElement;
  const readout = document.getElementById('readout') as HTMLElement;
  const origCap = document.getElementById('orig-cap') as HTMLElement;
  const { cam, show: show0 } = readAddress(world);
  let show = show0;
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

  let queued = false;
  const frame = () => {
    queued = false;
    if (show === 'original') return;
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
    origCap.textContent = `Original, ${p.label}: pan ${p.pan}, tilt ${p.tilt}, HFOV ${p.fov}${m >= 0 ? '' : ' (the live view has moved from it)'}`;
    readout.textContent = `pan ${r1(cam.pan)}°  tilt ${r1(cam.tilt)}°  HFOV ${r1(cam.fov)}°`;
    views.className = `views ${show}`;
    for (const s of SHOWS) document.getElementById(`show-${s}`)?.setAttribute('aria-pressed', String(s === show));
    history.replaceState(
      null,
      '',
      `#pan=${r1(cam.pan)}&tilt=${r1(cam.tilt)}&fov=${r1(cam.fov)}${show === 'live' ? '' : `&show=${show}`}`,
    );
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
  for (const s of SHOWS)
    document.getElementById(`show-${s}`)?.addEventListener('click', () => {
      show = s;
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
    const a = readAddress(world);
    Object.assign(cam, a.cam);
    show = a.show;
    change();
  });
  // for the comparison shots: the page's own state, set from outside
  (window as unknown as { coastal: unknown }).coastal = { cam, redraw, presets: world.presets };
  sync();
  resize();
  redraw();
}

main().catch((e) => problem('the coastal page could not start', e));
