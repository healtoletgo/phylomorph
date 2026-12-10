// terrain2: the page. The sky is black until the sky stage; the config comes from the address as terrain/ reads it.
import '../terrain/migrate.js';
import { TEMPLATES } from '../terrain/templates.js';
import { type Config, createRenderer } from './renderer.ts';

const marks: [string, number][] = [];
const mark = (name: string) => marks.push([name, Math.round(performance.now())]);
mark('start');

type Win = Window & Record<string, unknown> & { migrateConfig?: (c: Config, notes: string[]) => Config };
const w = window as unknown as Win;

const readConfig = (): Config => {
  const m = /^#c=(.*)$/.exec(location.hash);
  let c: Config | null = null;
  if (m?.[1]) {
    try {
      c = JSON.parse(decodeURIComponent(m[1]));
    } catch {}
  }
  if (c && (c['base'] || c['steps'])) c = null; // an old hash (the earlier language) is ignored
  if (c && (c.version === undefined || c.version < 6)) c = w.migrateConfig?.(c, []) ?? c;
  return c ?? { ...(TEMPLATES[0]?.config as unknown as Config), camera: { mode: 'walk', yaw: 0, pitch: 3 } };
};

const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = createRenderer(canvas, mark);
r.setConfig(readConfig());
const cam = readConfig().camera ?? {};
let view = { yaw: cam.yaw ?? 0, pitch: cam.pitch ?? 0, fov: 50 };
/** the page owns the view: every change is clamped here and sent whole */
const look = (v: Partial<typeof view>) => {
  view = { ...view, ...v };
  view.pitch = Math.min(89, Math.max(-89, view.pitch));
  view.fov = Math.min(100, Math.max(15, view.fov));
  r.setView(view);
  return view;
};
look({});
const perRad = () => view.fov / canvas.clientHeight; // degrees a pixel of drag turns the view: the land follows the finger
const touches = new Map<number, [number, number]>();
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, [e.clientX, e.clientY]);
});
canvas.addEventListener('pointermove', (e) => {
  const a = touches.get(e.pointerId);
  if (!a) return;
  const was = [...touches.values()];
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  const now = [...touches.values()];
  if (now.length === 2) {
    const d = (p: typeof was) => Math.hypot((p[0]?.[0] ?? 0) - (p[1]?.[0] ?? 0), (p[0]?.[1] ?? 0) - (p[1]?.[1] ?? 0));
    if (d(now) > 0) look({ fov: (view.fov * d(was)) / d(now) });
  } else look({ yaw: view.yaw - (e.clientX - a[0]) * perRad(), pitch: view.pitch + (e.clientY - a[1]) * perRad() });
});
for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, (e) => touches.delete(e.pointerId));
canvas.addEventListener('wheel', (e) => look({ fov: view.fov * Math.exp(e.deltaY * 0.001) }), { passive: true });
addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft') look({ yaw: view.yaw - 3 });
  else if (k === 'ArrowRight') look({ yaw: view.yaw + 3 });
  else if (k === 'ArrowUp') look({ pitch: view.pitch + 3 });
  else if (k === 'ArrowDown') look({ pitch: view.pitch - 3 });
  else if (k === '+' || k === '=') look({ fov: view.fov / 1.1 });
  else if (k === '-') look({ fov: view.fov * 1.1 });
});
addEventListener('resize', () => r.draw());
mark('first frame');

w['__state'] = () => r.state();
w['__sample'] = (points: [number, number][]) => r.sample(points);
w['__view'] = (v?: Partial<typeof view>) => look(v ?? {});
w['__go'] = (label: string) => r.go(label);
w['__tris'] = () => r.tris;
w['__perf'] = (n?: number) => r.perf(n);
w['__mem'] = () => r.mem();
w['__marks'] = () => marks;
w['__t1'] = marks[marks.length - 1]?.[1];
w['__ready'] = 'ready';

const stamp = document.createElement('div');
stamp.textContent = `built ${new Date(__BUILT__).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
stamp.style.cssText =
  'position:fixed;right:8px;bottom:6px;font:11px system-ui,sans-serif;color:rgba(255,255,255,.35);pointer-events:none';
document.body.append(stamp);
