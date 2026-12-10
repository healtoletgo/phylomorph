// terrain2: the page. The frame is black until the sky stage; the config comes from the address as terrain/ reads it.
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
r.setView({ yaw: cam.yaw ?? 0, pitch: cam.pitch ?? 0, fov: 60 });
addEventListener('resize', () => r.draw());
mark('first frame');

w['__state'] = () => r.state();
w['__sample'] = (points: [number, number][]) => r.sample(points);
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
