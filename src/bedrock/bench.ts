import { notes } from './notes.ts';
import { DIRECT_TERRAIN, LIT_TERRAIN, PANORAMA, SURFACE_TERRAIN } from './scene.ts';

// Bedrock's benchmark compares the whole GPU frame timer with rAF intervals and time from submit to GPU completion.

declare const BUILD_COMMIT: string;

type Gpu = { adapter?: GPUAdapter; device?: GPUDevice };
const seen: Gpu = {};
let report: (m: string) => void = () => undefined; // set by watchGpu
// Capture the bearing at submission. The view may have moved when completion arrives.
type Completion = { ms: number; yaw: number; hour: number | null };
let recording: { done: Completion[]; yaw: number; hour: number | null } | null = null;

/** Call before Bedrock starts: remembers the adapter and device, and times each submit while a phase is recording. */
export function watchGpu(say: (message: string) => void): void {
  report = say;
  if (!('gpu' in navigator)) return;
  const gpu = navigator.gpu;
  const request = gpu.requestAdapter.bind(gpu);
  gpu.requestAdapter = async (o) => {
    const a = await request(o);
    if (a) seen.adapter = a;
    return a;
  };
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (this: GPUQueue, buffers: Iterable<GPUCommandBuffer>) {
    submit.call(this, buffers);
    const into = recording;
    if (!into) return;
    const { done, yaw, hour } = into;
    const t = performance.now();
    this.onSubmittedWorkDone().then(
      () => done.push({ ms: performance.now() - t, yaw, hour }),
      (e: unknown) => report(`bench: onSubmittedWorkDone failed: ${e}`),
    );
  };
  const requestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = async function (this: GPUAdapter, d?: GPUDeviceDescriptor) {
    const dev = await requestDevice.call(this, d);
    seen.device = dev;
    return dev;
  };
}

/** What the page lets the bench do, then put back. */
export type Bench = {
  /** frames call this with their rAF timestamp */
  onFrame: (cb: ((ms: number) => void) | null) => void;
  yaw: () => number;
  aim: (yaw: number, solarHour: number | null) => void;
  /** the view and time, as text, and a way to put the view back */
  view: () => string;
  saveView: () => () => void;
  /** the GPU timer's latest per-pass ms, and the frames skipped so far (a frame is never queued behind another) */
  gpu: () => { timer: boolean; skipped: number; drawn: number; sample: number; times: [string, number][] };
  cache: () => { frames: number; tiles: number; surfaces: number; bytes: number };
  /** the JS ms of scene evaluation and of the whole animation-frame callback since the last call; clears them */
  cpu: () => { frame: number[]; draw: number[] };
  /** A stage mask, or null to restore the address's terrain mode. */
  skip: (mask: number | null) => void;
  /** force: draw even when nothing changed */
  force: (force: boolean) => void;
  canvas: HTMLCanvasElement;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const gpuDone = async () => seen.device?.queue.onSubmittedWorkDone();
const PHASE_MS = 2000;

function stats(frames: number[], done: number[]): string {
  const s = [...frames].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  const d = [...done].sort((a, b) => a - b);
  const over = (t: number) => s.filter((x) => x > t).length;
  const f = (x: number | undefined) => x?.toFixed(1) ?? 'n/a';
  return `rAF gaps in ms p50 ${f(q(0.5))} p90 ${f(q(0.9))} p99 ${f(q(0.99))} max ${f(q(1))}  over 20 ms ${over(20)}  over 34 ms ${over(34)} (${s.length} gaps)\n  submit-to-done p50 ${f(d[d.length >> 1])} p99 ${f(d[Math.floor(d.length * 0.99)])} ms (${d.length} submits, includes cache fills)`;
}

function cpuLine(c: { frame: number[]; draw: number[] }): string {
  const q = (v: number[], p: number) => {
    const s = [...v].sort((a, b) => a - b);
    return s.length ? (s[Math.min(s.length - 1, Math.floor(p * s.length))] as number).toFixed(2) : 'n/a';
  };
  const mean = (v: number[]) => (v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(3) : 'n/a');
  return `  CPU ms a frame (JS only): scene evaluation mean ${mean(c.frame)} median ${q(c.frame, 0.5)} p90 ${q(c.frame, 0.9)}, whole rAF callback mean ${mean(c.draw)} median ${q(c.draw, 0.5)} p90 ${q(c.draw, 0.9)} (${c.draw.length} callbacks)`;
}

function passLines(times: Map<string, number[]>, timer: boolean): string {
  if (!timer) return '  no GPU timer';
  const f = (x: number | undefined) => x?.toFixed(2) ?? 'n/a';
  const lines = [...times].map(([n, v]) => {
    const s = [...v].sort((a, b) => a - b);
    return `  GPU frame including fills (${n}): p50 ${f(s[s.length >> 1])} ms, p99 ${f(s[Math.floor(0.99 * s.length)])} ms (${s.length} reads)`;
  });
  return lines.length ? lines.join('\n') : '  GPU timer present but nothing read';
}

function bearings(done: Completion[]): string {
  const sectors: Completion[][] = Array.from({ length: 12 }, () => []);
  for (const sample of done) {
    const yaw = ((sample.yaw % 360) + 360) % 360;
    sectors[Math.floor(yaw / 30)]?.push(sample);
  }
  const worst = done.reduce<Completion | undefined>((a, b) => (!a || b.ms > a.ms ? b : a), undefined);
  if (!worst) return 'No completion samples';
  const yaw = ((worst.yaw % 360) + 360) % 360;
  const hour = worst.hour === null ? '' : ` at ${(worst.hour % 24).toFixed(2)} solar hours`;
  const p90 = sectors.map((list) => {
    list.sort((a, b) => a.ms - b.ms);
    return list[Math.floor(list.length * 0.9)]?.ms.toFixed(1) ?? 'n/a';
  });
  return `  pan: ${done.length}/360 samples, p90 completion ms per 30° from north: ${p90.join(' ')}. Peak ${worst.ms.toFixed(1)} ms at ${yaw.toFixed(1)}°${hour}\n`;
}

async function phase(
  b: Bench,
  name: string,
  mask: number,
  pan: boolean,
  force: boolean,
  startHour: number | null,
): Promise<string> {
  const cold = b.cache();
  b.skip(mask);
  const yaw = b.yaw();
  b.aim(yaw, startHour);
  b.force(force);
  await wait(300);
  b.force(false);
  await nextFrame();
  await gpuDone();
  await nextFrame(); // allow timestamp readbacks from warm-up to reach the timer
  b.cpu(); // clears
  const g0 = b.gpu();
  const cache0 = b.cache();
  const times = new Map<string, number[]>();
  let lastSample = g0.sample;
  const frames: number[] = [];
  let last = 0;
  const done: Completion[] = [];
  const recordTimes = ({ sample, times: latest }: ReturnType<Bench['gpu']>) => {
    if (sample === lastSample) return;
    lastSample = sample;
    for (const [n, v] of latest) {
      if (!Number.isFinite(v)) continue;
      const a = times.get(n) ?? [];
      a.push(v);
      times.set(n, a);
    }
  };
  const capture = { done, yaw, hour: startHour };
  recording = capture;
  const started = performance.now();
  b.force(force);
  if (pan || startHour !== null) {
    // Advancing on accepted frames makes every run visit the very same rays
    // even if a slow device has to skip a callback. The last sample closes the circle.
    const steps = pan ? 360 : 120;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`${name} did not finish within 60 seconds`)), 60_000);
      b.onFrame((ms) => {
        const gpu = b.gpu();
        recordTimes(gpu);
        if (last) frames.push(ms - last);
        last = ms;
        const step = gpu.drawn - g0.drawn + 1;
        if (step > steps) {
          clearTimeout(timeout);
          resolve();
          return;
        }
        capture.yaw = yaw + (pan ? step : 0);
        capture.hour = startHour === null ? null : startHour + (12 * step) / steps;
        b.aim(capture.yaw, capture.hour);
      });
      b.aim(yaw, startHour);
    });
  } else {
    if (force) {
      b.onFrame((ms) => {
        if (last) frames.push(ms - last);
        last = ms;
        recordTimes(b.gpu());
      });
    }
    await wait(PHASE_MS);
  }
  const seconds = (performance.now() - started) / 1000;
  recording = null;
  b.onFrame(null);
  b.force(false);
  const g = b.gpu();
  const cache = b.cache();
  const cpu = b.cpu();
  await gpuDone();
  if (g.drawn > g0.drawn) recordTimes(b.gpu());
  const submitted = g.drawn - g0.drawn;
  const tiles = cache.tiles - cache0.tiles;
  const surfaces = cache.surfaces - cache0.surfaces;
  const cacheLine = `  cache: ${cache.frames - cache0.frames} cached frames, ${tiles} directional tiles of 128x128, ${surfaces} screen surface builds (warm-up ${cache0.tiles - cold.tiles} tiles and ${cache0.surfaces - cold.surfaces} surfaces), ${cache.bytes} bytes allocated`;
  const forcedCache = mask === LIT_TERRAIN || mask === SURFACE_TERRAIN;
  const fallback = forcedCache && submitted > 0 && cache.frames === cache0.frames;
  const label = fallback ? `${name} (direct fallback, view exceeds cache)` : name;
  return `${label}: ${b.canvas.width}x${b.canvas.height} px\n  ${submitted} frames submitted in ${seconds.toFixed(2)} s (${(submitted / seconds).toFixed(1)} fps), ${g.skipped - g0.skipped} callbacks skipped when GPU occupied\n  ${stats(
    frames,
    done.map((x) => x.ms),
  )}\n${pan ? bearings(done) : ''}${cacheLine}\n${cpuLine(cpu)}\n${passLines(times, g.timer)}`;
}

function header(b: Bench): string {
  const a = seen.adapter;
  const info = a?.info;
  const lim = seen.device?.limits ?? a?.limits;
  const keys = [
    'maxTextureDimension2D',
    'maxBufferSize',
    'maxStorageBufferBindingSize',
    'maxComputeInvocationsPerWorkgroup',
    'maxComputeWorkgroupStorageSize',
  ] as const;
  return [
    `Bedrock benchmark, commit ${BUILD_COMMIT}, ${new Date().toISOString()}`,
    `UA ${navigator.userAgent}`,
    `devicePixelRatio ${window.devicePixelRatio}, canvas ${b.canvas.width}x${b.canvas.height} px, window ${innerWidth}x${innerHeight}, screen ${screen.width}x${screen.height}`,
    `adapter vendor "${info?.vendor}" architecture "${info?.architecture}" device "${info?.device}" description "${info?.description}"`,
    `features ${a ? [...a.features].sort().join(', ') || 'none' : 'unknown'}; timestamp-query ${a?.features.has('timestamp-query') ? 'yes' : 'no'}`,
    `limits ${lim ? keys.map((k) => `${k} ${lim[k]}`).join(', ') : 'unknown'}`,
    `view ${b.view()}`,
    'Pans advance 1° per submitted frame. Solar sweeps at 40° latitude run 06–18 h and 18–06 h on June 21–22, 2026.',
    `notes ${notes.length ? `\n  ${notes.join('\n  ')}` : 'none'}`,
  ].join('\n');
}

let running = false;
/** Runs the phases and puts everything back. Resolves with the text to paste. */
export async function runBench(b: Bench, progress?: (line: string) => void): Promise<string> {
  if (running) throw new Error('The benchmark is already running.');
  const out = [header(b), ''];
  const restoreView = b.saveView();
  running = true;
  try {
    const phases = [
      [LIT_TERRAIN, 'Lit tiles still (forced)', false, true, null],
      [DIRECT_TERRAIN, 'Direct still (forced)', false, true, null],
      [LIT_TERRAIN, 'Lit tiles 360°', true, false, null],
      [DIRECT_TERRAIN, 'Direct 360°', true, false, null],
      [DIRECT_TERRAIN, 'Direct with moving sun', false, false, 6],
      [LIT_TERRAIN, 'Lit tiles with moving sun', false, false, 6],
      [SURFACE_TERRAIN, 'Screen surface with moving sun', false, false, 6],
      [0, 'Automatic with moving sun', false, false, 6],
      [DIRECT_TERRAIN, 'Direct 360° · day', true, false, 6],
      [DIRECT_TERRAIN, 'Direct 360° · night', true, false, 18],
      [0, 'Automatic 360° · day', true, false, 6],
      [0, 'Automatic 360° · night', true, false, 18],
      [0, 'Automatic idle', false, false, null],
      [PANORAMA, 'Panorama still (forced)', false, true, null],
    ] as const;
    for (const [i, [mask, name, pan, force, startHour]] of phases.entries()) {
      progress?.(`${i + 1}/${phases.length} · ${name}`);
      restoreView();
      out.push(await phase(b, name, mask, pan, force, startHour));
    }
  } finally {
    b.skip(null);
    b.aim(b.yaw(), null);
    b.force(false);
    b.onFrame(null);
    recording = null;
    running = false;
    restoreView();
  }
  return out.join('\n');
}

/** The Benchmark button: the clipboard write starts inside the tap, and its text arrives when the bench ends. */
export function wireBenchButton(bench: Bench, show: (m: string) => void): void {
  const button = document.getElementById('bench') as HTMLButtonElement;
  const note = document.getElementById('bench-note') as HTMLElement;
  const box = document.getElementById('bench-text') as HTMLTextAreaElement;
  button.addEventListener('click', () => {
    button.disabled = true;
    box.hidden = true;
    note.textContent = 'Benchmark running, about one minute. Keep this page open and still.';
    // the clipboard write must start inside the tap; its text arrives when the bench ends
    let result!: Promise<string>;
    const text = new Promise<Blob>((resolve, reject) => {
      result = runBench(bench, (line) => {
        note.textContent = line;
      });
      result.then((t) => resolve(new Blob([t], { type: 'text/plain' })), reject);
    });
    const copied = navigator.clipboard
      .write([new ClipboardItem({ 'text/plain': text })])
      .then(() => 'Copied. Paste the results into the chat.');
    copied
      .catch(async (e: unknown) => {
        show(`bench: could not copy to the clipboard: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
        box.value = await result;
        box.hidden = false;
        return 'The browser would not copy by itself (see the messages). Tap Copy below, or select the text.';
      })
      .then((m) => {
        note.textContent = m;
        button.disabled = false;
      })
      .catch((e: unknown) => {
        show(`bench: the benchmark failed: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)}`);
        note.textContent = 'The benchmark failed (see the messages).';
        button.disabled = false;
      });
  });
  const copyButton = document.getElementById('bench-copy') as HTMLButtonElement;
  copyButton.addEventListener('click', () => {
    navigator.clipboard.writeText(box.value).then(
      () => {
        note.textContent = 'Copied. Paste the results into the chat.';
      },
      (e: unknown) => {
        show(`bench: could not copy to the clipboard: ${e instanceof Error ? e.message : String(e)}`);
        box.select();
        note.textContent = 'Could not copy; the text is selected, so use the system Copy.';
      },
    );
  });
}
