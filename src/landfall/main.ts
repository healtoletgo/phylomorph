// Landfall next, round 1 (the spine): the app shell. A canvas, a messages log behind a small About button, the loop.
// Every failure goes to the messages log (log.ts), and an error opens the panel.
import { messages, note, onMessage, problem, report, setReady } from './log.ts';
import prelude from './prelude.form';
import { Spine } from './scene.ts';
import source from './scenes/v8.form';
import { world } from './world.ts';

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

const canvas = document.getElementById('view') as HTMLCanvasElement;
const panel = document.getElementById('about') as HTMLElement;
const logEl = document.getElementById('log') as HTMLElement;
const button = document.getElementById('about-button') as HTMLButtonElement;
button.addEventListener('click', () => {
  panel.hidden = !panel.hidden;
});
document.getElementById('copy')?.addEventListener('click', () => {
  navigator.clipboard.writeText(report()).catch((e) => problem('copying the report', e));
});
const buildEl = document.getElementById('build');
if (buildEl) buildEl.textContent = `${__COMMIT__}${__DIRTY__ ? ' (dirty)' : ''} · built ${__BUILT__}`;
onMessage(() => {
  logEl.textContent = messages
    .map((m) => `[${m.lv}] ${m.msg}${m.n > 1 ? ` (x${m.n})` : ''}${m.detail ? `\n${m.detail}` : ''}`)
    .join('\n');
  if (messages.some((m) => m.lv === 'err')) panel.hidden = false;
});

const DPR_CAP = 2; // a phone's 3x canvas is more pixels than the tail's loops should be asked for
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
  const hash = new URLSearchParams(location.hash.slice(1));
  const deg = (k: string, d: number) => ((Number(hash.get(k) ?? d) || 0) * Math.PI) / 180;
  // a view is a compass pan (degrees clockwise from north) and a tilt; the default is Landfall's first view, the framed saddle
  const pan = Number(hash.get('pan') ?? 0) || 0;
  spine.camera.yaw = ((pan - 90) * Math.PI) / 180;
  spine.camera.pitch = deg('tilt', 3);
  spine.fov = deg('fov', 40);
  let text = source;
  let views: ReturnType<typeof world>['views'] = [];
  const set = (): void => {
    const w = world(text, prelude, 'v8.form');
    views = w.views;
    spine.setWorld(w);
    if (w.notDrawn.length)
      note(`not drawn yet (round 5): ${w.notDrawn.length} forms, ${w.notDrawn.slice(0, 3).join(', ')} ...`);
  };
  set();
  window.__next = {
    setPin(name, height) {
      const re = new RegExp(`(part ${name} = pin \\{ where = @[^,}]*?/)-?[0-9.]+m`);
      if (!re.test(text)) throw new Error(`the scene has no pin "${name}" with a written height`);
      text = text.replace(re, `$1${height}m`);
      set();
    },
    cameraTo(panDeg, tiltDeg, fovDeg) {
      if (fovDeg !== undefined) spine.fov = (fovDeg * Math.PI) / 180;
      spine.camera.yaw = ((panDeg - 90) * Math.PI) / 180;
      spine.camera.pitch = (tiltDeg * Math.PI) / 180;
    },
    view(name) {
      const v = views.find((x) => x.name === name);
      if (!v) throw new Error(`the scene has no view "${name}"; it has ${views.map((x) => x.name).join(', ')}`);
      spine.camera.yaw = ((v.pan - 90) * Math.PI) / 180;
      spine.camera.pitch = (v.tilt * Math.PI) / 180;
      spine.fov = (v.fov * Math.PI) / 180;
    },
    counts: () => spine.counts(),
    draw: () => spine.draw(),
    probe: () => spine.probe(),
  };
  const named = hash.get('view');
  if (named) window.__next.view(named);
  // turning: drag
  canvas.addEventListener('pointermove', (e) => {
    if (!(e.buttons & 1)) return;
    spine.camera.yaw += e.movementX * 0.004;
    spine.camera.pitch = Math.max(-1.2, Math.min(1.2, spine.camera.pitch - e.movementY * 0.004));
  });
  let first = true;
  const loop = (t: number): void => {
    try {
      fit();
      spine.time = t / 1000;
      spine.draw();
    } catch (e) {
      problem('drawing a frame (the loop has stopped)', e);
      setReady('error');
      return;
    }
    if (first) {
      first = false;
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
