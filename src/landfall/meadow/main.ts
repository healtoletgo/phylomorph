import { clamp } from '../../engine/math.ts';
import { type Follow, follow, type Look, type Point, seenAt, turnedTo } from '../follow.ts';
import { meadow } from './render.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#meadow') as HTMLCanvasElement;
const status = document.querySelector('#webgpu') as HTMLElement;
const frame = document.querySelector('#frame') as HTMLElement;
const detail = document.querySelector('#detail') as HTMLElement;
const colour = document.querySelector('#colour') as HTMLElement;
const benchmark = document.querySelector('#benchmark') as HTMLElement;
const benchButton = document.querySelector<HTMLButtonElement>('#bench') as HTMLButtonElement;

const RAD = Math.PI / 180;
const YAW = 90;
const FOVS = [5, 9, 15, 25, 40, 50];
const TILTS = [-6, 2, 6, 9];
const initial = { yaw: YAW, tilt: 9, fov: 30 };
const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));
const textOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const frameLabel = (ms: number): string => `${ms.toFixed(1)} ms · ${Math.round(1000 / ms)} fps`;

type View = typeof initial;
type Render = Awaited<ReturnType<typeof meadow>>;
type RGB = [r: number, g: number, b: number];
interface SweepRow {
  tilt: number;
  fov: number;
  rgb: RGB;
  share: RGB;
}
interface Sweep {
  yaw: number;
  seconds: number;
  rows: SweepRow[];
  worst: number;
}

function camera() {
  const view = { ...initial };
  const points = new Map<number, Point>();
  let held: { finger: Follow; ray: Look } | null = null;
  let span = 0;

  const look = (): Look => ({ yaw: view.yaw * RAD, pitch: view.tilt * RAD });
  const spot = ([x, y]: Point): Point => {
    const scale = (2 * Math.tan((view.fov * RAD) / 2)) / canvas.clientHeight;
    return [(x - canvas.clientWidth / 2) * scale, (canvas.clientHeight / 2 - y) * scale];
  };
  const zoom = (ratio: number) => {
    view.fov = clamp((2 * Math.atan(Math.tan((view.fov * RAD) / 2) * ratio)) / RAD, 5, 50);
  };
  const anchor = (time: number, regrab: boolean) => {
    const [first, second] = points.values();
    if (!first) {
      held = null;
      span = 0;
      return;
    }
    if (second) {
      const gap = Math.hypot(second[0] - first[0], second[1] - first[1]);
      if (!regrab && span > 0 && gap > 0) zoom(span / gap);
      span = gap;
    } else {
      span = 0;
    }
    const p: Point = second ? [(first[0] + second[0]) * 0.5, (first[1] + second[1]) * 0.5] : first;
    if (regrab || !held) held = { finger: follow(p, time), ray: seenAt(look(), spot(p)) };
    else held.finger.move(p, time);
  };
  const hold = (ahead: number): View => {
    if (held) {
      const next = turnedTo(held.ray, spot(held.finger.at(span > 0 ? 0 : ahead)), look());
      view.yaw = clamp(next.yaw / RAD, 80, 100);
      view.tilt = clamp(next.pitch / RAD, -28, 14);
    }
    return view;
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || points.size >= 2) return;
    canvas.setPointerCapture(event.pointerId);
    points.set(event.pointerId, [event.clientX, event.clientY]);
    anchor(event.timeStamp, true);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId, [event.clientX, event.clientY]);
    anchor(event.timeStamp, false);
  });
  const release = (event: PointerEvent) => {
    if (!points.has(event.pointerId)) return;
    hold(0);
    points.delete(event.pointerId);
    anchor(event.timeStamp, true);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('lostpointercapture', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const dy = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1);
      zoom(Math.exp(clamp(dy * 0.002, -1, 1)));
    },
    { passive: false },
  );
  return hold;
}

function resize(): void {
  const ratio = window.devicePixelRatio;
  const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
  const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}

const linear = Array.from({ length: 256 }, (_, byte) => {
  const encoded = byte / 255;
  return encoded <= 0.04045 ? encoded / 12.92 : ((encoded + 0.055) / 1.055) ** 2.4;
});

function meanColour(copy: CanvasRenderingContext2D, fov: number): RGB {
  const share = Math.tan((5 * RAD) / 2) / Math.tan((fov * RAD) / 2);
  const w = Math.max(1, Math.round(canvas.width * share));
  const h = Math.max(1, Math.round(canvas.height * share));
  copy.canvas.width = w;
  copy.canvas.height = h;
  const x = Math.round((canvas.width - w) * 0.5);
  const y = Math.round((canvas.height - h) * 0.5);
  copy.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  const bytes = copy.getImageData(0, 0, w, h).data;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    r += linear[bytes[i] as number] as number;
    g += linear[bytes[i + 1] as number] as number;
    b += linear[bytes[i + 2] as number] as number;
  }
  const pixels = w * h;
  if (r === 0 && g === 0 && b === 0) throw new Error('The canvas read back an empty image.');
  return [r / pixels, g / pixels, b / pixels];
}

async function sweepColour(render: Render, seconds: number): Promise<Sweep> {
  const copy = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!copy) throw new Error('Canvas colour readback is unavailable.');
  const rows: SweepRow[] = [];
  let worst = 0;
  for (const tilt of TILTS) {
    let reference: RGB | undefined;
    for (const fov of FOVS) {
      await nextFrame();
      render(YAW, tilt, fov, seconds);
      const rgb = meanColour(copy, fov);
      reference ??= rgb;
      const share: RGB = [rgb[0] / reference[0], rgb[1] / reference[1], rgb[2] / reference[2]];
      if (!share.every(Number.isFinite)) throw new Error('The reference image has an empty colour channel.');
      worst = Math.max(worst, ...share.map((part) => Math.abs(part - 1)));
      rows.push({ tilt, fov, rgb, share });
    }
  }
  return { yaw: YAW, seconds, rows, worst };
}

async function timedFrames(render: Render, seconds: (now: number) => number, duration: number, turning: boolean) {
  const first = await nextFrame();
  let prev = first;
  const gaps: number[] = [];
  for (let now = first; now - first < duration; now = await nextFrame()) {
    if (document.hidden) throw new Error('Keep this page visible through the benchmark.');
    const yaw = turning ? YAW + 8 * Math.sin((now - first) / 450) : YAW;
    render(yaw, initial.tilt, initial.fov, seconds(now));
    if (now > prev) gaps.push(now - prev);
    prev = now;
  }
  gaps.sort((a, b) => a - b);
  if (!gaps.length) throw new Error('The benchmark could not measure any frame intervals.');
  return gaps[gaps.length >> 1] as number;
}

function watch(render: Render, device: GPUDevice): void {
  const hold = camera();
  const opening = performance.now();
  const seconds = (now: number) => (now - opening) / 1000;
  let failed = false;
  let busy = false;
  let last = 0;
  let average = 0;
  let labelTime = 0;
  let activeSweep: Promise<Sweep> | null = null;

  const fail = (message: string) => {
    failed = true;
    frame.textContent = '';
    status.textContent = 'WebGPU stopped';
    detail.textContent = message;
    benchButton.disabled = true;
  };
  device.addEventListener('uncapturederror', (event) => fail(event.error.message));
  void device.lost.then((lost) => fail(lost.message || lost.reason));

  function setBusy(value: boolean): void {
    busy = value;
    benchButton.disabled = busy || failed;
    last = 0;
  }

  function draw(now: number): void {
    if (failed) return;
    if (!busy) {
      try {
        resize();
        const view = hold(average || 1000 / 60);
        render(view.yaw, view.tilt, view.fov, seconds(now));
      } catch (error) {
        fail(textOf(error));
        return;
      }
      const gap = now - last;
      if (last > 0 && gap > 0 && gap < 250) average = average ? average * 0.9 + gap * 0.1 : gap;
      last = now;
      if (now - labelTime >= 250 && average > 0) {
        frame.textContent = frameLabel(average);
        labelTime = now;
      }
    }
    requestAnimationFrame(draw);
  }

  function sweep(): Promise<Sweep> {
    if (activeSweep) return activeSweep;
    if (busy || failed) return Promise.reject(new Error('The meadow is unavailable for a colour sweep.'));
    setBusy(true);
    resize();
    colour.textContent = 'Measuring colour from 5° to 50°…';
    activeSweep = sweepColour(render, seconds(performance.now()))
      .then((result) => {
        colour.textContent = `Zoom colour · ${(100 * result.worst).toFixed(1)}% maximum departure`;
        return result;
      })
      .catch((error) => {
        colour.textContent = `Colour measurement failed. ${textOf(error)}`;
        throw error;
      })
      .finally(() => {
        activeSweep = null;
        setBusy(false);
      });
    return activeSweep;
  }

  async function runBench(): Promise<void> {
    if (busy || failed) return;
    setBusy(true);
    resize();
    try {
      benchmark.textContent = 'Warming up · 20 seconds';
      await timedFrames(render, seconds, 20000, false);
      benchmark.textContent = 'Measuring still frames…';
      const still = await timedFrames(render, seconds, 4000, false);
      benchmark.textContent = 'Measuring while turning…';
      const turning = await timedFrames(render, seconds, 4000, true);
      benchmark.textContent = `Still ${frameLabel(still)} · Turning ${frameLabel(turning)}`;
    } catch (error) {
      benchmark.textContent = `Benchmark failed. ${textOf(error)}`;
    } finally {
      setBusy(false);
    }
  }

  const api = window as Window & { __meadow?: { sweep: typeof sweep } };
  api.__meadow = { sweep };
  status.textContent = 'WebGPU available';
  benchButton.addEventListener('click', () => void runBench());
  requestAnimationFrame(draw);
  // Paint the normal view before the automatic reading.
  void nextFrame()
    .then(nextFrame)
    .then(() => sweep())
    .catch((error) => {
      if (!failed) colour.textContent = `Colour measurement failed. ${textOf(error)}`;
    });
}

async function start(): Promise<void> {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) {
    status.textContent = 'WebGPU unavailable';
    detail.textContent = 'This browser could not start a WebGPU adapter.';
    return;
  }
  status.textContent = 'WebGPU available';
  detail.textContent = 'Preparing the meadow…';
  const device = await adapter.requestDevice();
  resize();
  const render = await meadow(device, canvas);
  detail.textContent = '';
  watch(render, device);
}

void start().catch((error) => {
  status.textContent = 'WebGPU could not start';
  detail.textContent = textOf(error);
});
