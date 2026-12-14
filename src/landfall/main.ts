// Landfall next, round 1 (the spine): the app shell. A canvas, a messages log behind a small About button, the loop.
// Every failure goes to the messages log (log.ts), and an error opens the panel.
import { messages, onMessage, problem, report, setReady } from './log.ts';
import { Spine } from './scene.ts';
import source from './scenes/round2.form';
import { defaults, type Settings, world } from './world.ts';

declare global {
  interface Window {
    __next: {
      settings: Settings;
      set(key: keyof Settings, value: number): void;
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
  const settings = { ...defaults };
  const hash = new URLSearchParams(location.hash.slice(1));
  const deg = (k: string, d: number) => ((Number(hash.get(k) ?? d) || 0) * Math.PI) / 180;
  spine.camera.yaw = deg('yaw', 0);
  spine.camera.pitch = deg('pitch', 1);
  spine.setField(world(source, settings));
  window.__next = {
    settings,
    set(key, value) {
      settings[key] = value;
      spine.setField(world(source, settings));
    },
    counts: () => spine.counts(),
    draw: () => spine.draw(),
    probe: () => spine.probe(),
  };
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
