import { notes } from './notes.ts';
import { REFERENCE_TERRAIN } from './scene.ts';

// Bedrock's benchmark: what a phone really does, as text to paste. The GPU timer (timestamp-query) is used when the device has it:
// frames are also timed by the rAF interval, and the GPU by how long a submitted frame takes to report done.
// All from the page: the WebGPU calls Rust makes are watched here, so the Rust side has no bench code.

declare const BUILD_COMMIT: string;

type Gpu = { adapter?: GPUAdapter; device?: GPUDevice };
const seen: Gpu = {};
let report: (m: string) => void = () => undefined; // set by watchGpu
let doneMs: number[] | null = null; // submit-to-done latencies, while a phase records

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
    const into = doneMs;
    if (!into) return;
    const t = performance.now();
    this.onSubmittedWorkDone().then(
      () => into.push(performance.now() - t),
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
  report: (message: string) => void;
  /** frames call this with their rAF timestamp */
  onFrame: (cb: ((ms: number) => void) | null) => void;
  /** canvas pixels per CSS pixel; null is the device's own */
  density: (d: number | null) => void;
  /** degrees a second of added yaw; 0 is still */
  turn: (degPerS: number) => void;
  /** the view and time, as text, and a way to put the view back */
  view: () => string;
  saveView: () => () => void;
  /** the GPU timer's latest per-pass ms, and the frames skipped so far (a frame is never queued behind another) */
  gpu: () => { timer: boolean; skipped: number; drawn: number; times: [string, number][] };
  /** the JS ms of scene evaluation and of the whole animation-frame callback since the last call; clears them */
  cpu: () => { frame: number[]; draw: number[] };
  /** A stage mask, or null to restore the address's terrain mode. */
  skip: (mask: number | null) => void;
  /** the land march capped at 16 steps, or back */
  cheapMarch: (on: boolean) => void;
  /** force: draw even when nothing changed */
  march: (force: boolean) => void;
  canvas: HTMLCanvasElement;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function stats(frames: number[], done: number[]): string {
  const s = [...frames].sort((a, b) => a - b);
  const q = (p: number) => (s.length ? (s[Math.min(s.length - 1, Math.floor(p * s.length))] as number) : NaN);
  const d = [...done].sort((a, b) => a - b);
  const dm = d.length ? (d[d.length >> 1] as number) : NaN;
  const over = (t: number) => s.filter((x) => x > t).length;
  const f = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : 'n/a');
  return `frames ${s.length}  rAF ms median ${f(q(0.5))} p90 ${f(q(0.9))} p99 ${f(q(0.99))} max ${f(s[s.length - 1] ?? NaN)}  over 20 ms ${over(20)}  over 34 ms ${over(34)}  submit-to-done median ${f(dm)} ms (${d.length} frames)`;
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
  const f = (x: number) => x.toFixed(2);
  const lines = [...times].map(([n, v]) => {
    const s = [...v].sort((a, b) => a - b);
    return `  GPU ${n}: median ${f(s[s.length >> 1] ?? NaN)} ms, p90 ${f(s[Math.min(s.length - 1, Math.floor(0.9 * s.length))] ?? NaN)} ms (${s.length} reads)`;
  });
  return lines.length ? lines.join('\n') : '  GPU timer present but nothing read';
}

async function phase(
  b: Bench,
  name: string,
  density: number | null,
  turn: number,
  cheap = false,
  force = true,
): Promise<string> {
  b.density(density);
  b.march(force);
  b.turn(turn);
  b.cheapMarch(cheap);
  await wait(500);
  b.cpu(); // clears
  const skipped0 = b.gpu().skipped;
  const drawn0 = b.gpu().drawn;
  const times = new Map<string, number[]>();
  let lastRead = b.gpu().times;
  const frames: number[] = [];
  let last = 0;
  const done: number[] = [];
  b.onFrame((ms) => {
    if (last) frames.push(ms - last);
    last = ms;
    const now = b.gpu().times;
    // a read that has not changed since the last rAF is the same read; count each only once
    for (const [n, v] of now) {
      const before = lastRead.find(([m]) => m === n);
      if (!before || before[1] !== v) {
        const a = times.get(n) ?? [];
        a.push(v);
        times.set(n, a);
      }
    }
    lastRead = now;
  });
  doneMs = done;
  await wait(3000);
  doneMs = null;
  b.onFrame(null);
  await wait(100); // the last reports
  b.cheapMarch(false);
  b.march(false);
  const g = b.gpu();
  const cpu = b.cpu();
  return `${name}: ${b.canvas.width}x${b.canvas.height} px\n  ${stats(frames, done)}\n  skipped rAFs (two frames on the GPU) ${g.skipped - skipped0}, frames drawn ${g.drawn - drawn0}\n${cpuLine(cpu)}\n${passLines(times, g.timer)}`;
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
    `notes ${notes.length ? `\n  ${notes.join('\n  ')}` : 'none'}`,
  ].join('\n');
}

/** Runs the phases and puts everything back. Resolves with the text to paste. */
export async function runBench(b: Bench): Promise<string> {
  const out = [header(b), ''];
  const restoreView = b.saveView();
  try {
    for (const [mask, what] of [
      [0, 'terrain'],
      [16, 'solid color'],
      [32, 'panorama texture'],
      [REFERENCE_TERRAIN, 'horizon lookup and march'],
    ] as const) {
      b.skip(mask);
      restoreView();
      out.push(await phase(b, `native density, still, forced: ${what}`, null, 0));
    }
    b.skip(0);
    out.push(await phase(b, '2 turning 20 deg/s', null, 20, false, false));
    restoreView();
    out.push(await phase(b, '2c idle: still, not forced (frames drawn should be about 0)', null, 0, false, false));
    out.push(await phase(b, '3 still, density 1', 1, 0));
    out.push(await phase(b, '4 still, density 2', 2, 0));
    for (const [mask, what] of [
      [1, 'no sky'],
      [2, 'no fine relief'],
      [4, 'no shading'],
      [5, 'no shading, no sky: terrain visibility alone'],
    ] as const) {
      b.skip(mask);
      out.push(await phase(b, `stage: still, forced, ${what}`, null, 0));
    }
    b.skip(REFERENCE_TERRAIN);
    out.push(await phase(b, '5 density 3, land march only cheap (16 steps)', 3, 0, true));
  } finally {
    b.skip(null);
    b.turn(0);
    b.density(null);
    b.cheapMarch(false);
    b.march(false);
    b.onFrame(null);
    doneMs = null;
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
    note.textContent = 'Benchmark running, about 50 s. Keep this page open and still.';
    // the clipboard write must start inside the tap; its text arrives when the bench ends
    let result!: Promise<string>;
    const text = new Promise<Blob>((resolve, reject) => {
      result = runBench(bench);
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
