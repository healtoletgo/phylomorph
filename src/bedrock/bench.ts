import { notes } from './notes.ts';
import {
  DIRECT_TERRAIN,
  NO_MILKY_WAY,
  NO_MOON,
  NO_SKY,
  NO_STARS,
  PANORAMA,
  RESOLVED_TERRAIN,
  RESPONSE_TERRAIN,
  SOLID,
} from './scene.ts';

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
  atlas: boolean;
  /** frames call this with their rAF timestamp */
  onFrame: (cb: ((ms: number) => void) | null, drive?: boolean) => void;
  yaw: () => number;
  zoom: () => number;
  aim: (yaw: number, solarHour: number | null, zoom?: number) => void;
  clock: (rate: number) => void;
  clearCache: () => void;
  /** the view and time, as text, and a way to put the view back */
  view: () => string;
  saveView: () => () => void;
  /** the GPU timer's latest per-pass ms, and the frames skipped so far (a frame is never queued behind another) */
  gpu: () => { timer: boolean; skipped: number; drawn: number; sample: number; times: [string, number][] };
  cache: () => { response: number; resolved: number; allocated: number; stats: Uint32Array };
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
const PHASE_MS = 650;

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
  if (!worst) return '  No completion samples\n';
  const yaw = ((worst.yaw % 360) + 360) % 360;
  const hour = worst.hour === null ? '' : ` at ${(worst.hour % 24).toFixed(2)} solar hours`;
  const p90 = sectors.map((list) => {
    list.sort((a, b) => a.ms - b.ms);
    return list[Math.floor(list.length * 0.9)]?.ms.toFixed(1) ?? 'n/a';
  });
  return `  pan: ${done.length}/360 samples, p90 completion ms per 30° from north: ${p90.join(' ')}. Peak ${worst.ms.toFixed(1)} ms at ${yaw.toFixed(1)}°${hour}\n`;
}

type Path = (step: number, steps: number) => { turn?: number; hour?: number; scale?: number };
type Phase = {
  name: string;
  mask?: number;
  yaw?: number;
  hour?: number;
  steps?: number;
  move?: Path;
  force?: boolean;
  pan?: boolean;
  clear?: boolean;
  rate?: number;
  ms?: number;
};

function cacheLine(
  before: ReturnType<Bench['cache']>,
  after: ReturnType<Bench['cache']>,
  draws: number,
  mask: number,
): string {
  const counts = Array.from(after.stats, (n, i) => n - (before.stats[i] ?? 0));
  const [
    responseHits,
    resolvedHits,
    responseEvictions,
    resolvedEvictions,
    invalidations,
    ,
    resolved,
    response,
    bypass,
    analytic,
  ] = counts;
  const other = draws - (resolved ?? 0) - (response ?? 0);
  const path = mask === SOLID ? 'solid' : mask === PANORAMA ? 'panorama' : 'direct';
  return [
    `  paths: ${resolved} resolved, ${response} response, ${other} ${path} (${bypass} capacity bypasses)`,
    `  response tiles: ${after.response - before.response} generated, ${responseHits} hits, ${responseEvictions} evictions`,
    `  resolved tiles: ${after.resolved - before.resolved} generated, ${resolvedHits} hits, ${resolvedEvictions} evictions, ${invalidations} invalidations`,
    `  analytic sky/sea page requests: ${analytic}`,
    `  cache bytes: ${after.stats[5]} occupied of ${after.allocated} allocated`,
  ].join('\n');
}

async function phase(b: Bench, spec: Phase, deadline: number): Promise<string> {
  const { name, mask = 0, hour = 10, steps = 0, move, force = false, pan = false, clear, rate = 0 } = spec;
  const yaw = spec.yaw ?? b.yaw();
  const zoom = b.zoom();
  const setup = { done: [] as Completion[], yaw, hour };
  const before = b.cache();
  const drawn0 = b.gpu().drawn;
  recording = setup;
  if (clear) b.clearCache();
  b.skip(mask);
  b.force(false);
  b.aim(yaw, hour);
  await nextFrame();
  await gpuDone();
  await nextFrame(); // deliver timestamps and pending surface changes before measuring the workload
  const g0 = b.gpu();
  const cache0 = b.cache();
  b.cpu();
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
  const capture = { done, yaw, hour };
  recording = capture;
  const started = performance.now();
  if (rate) b.clock(rate);
  b.force(force);
  if (move) {
    // Advance on accepted frames to pass through the same rays even when the GPU skips a callback.
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(resolve, Math.max(0, deadline - started));
      b.onFrame((ms) => {
        const gpu = b.gpu();
        recordTimes(gpu);
        if (last) frames.push(ms - last);
        last = ms;
        const step = gpu.drawn - g0.drawn + 1;
        if (step > steps) {
          clearTimeout(timeout);
          b.force(false);
          b.onFrame(null);
          resolve();
          return;
        }
        const pose = move(step, steps);
        capture.yaw = yaw + (pose.turn ?? 0);
        capture.hour = pose.hour ?? hour;
        b.aim(capture.yaw, capture.hour, zoom * (pose.scale ?? 1));
      });
    });
  } else {
    if (force || rate) {
      b.onFrame((ms) => {
        if (last) frames.push(ms - last);
        last = ms;
        recordTimes(b.gpu());
      }, force);
    }
    await wait(Math.max(0, Math.min(deadline - started, spec.ms ?? PHASE_MS)));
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
  const setupMs = setup.done.map((frame) => frame.ms.toFixed(1)).join(', ') || 'none';
  const setupLine = `  ${clear ? 'cold tile cache' : 'entry with cache retained'} (submit-to-done ms ${setupMs}):\n${cacheLine(before, cache0, g0.drawn - drawn0, mask)}`;
  return `${name}: ${b.canvas.width}x${b.canvas.height} px, start yaw ${yaw.toFixed(1)}°, ${hour} h solar\n${setupLine}\n  workload: ${submitted}${steps ? `/${steps}` : ''} frames submitted in ${seconds.toFixed(2)} s (${(submitted / seconds).toFixed(1)} fps), ${g.skipped - g0.skipped} callbacks skipped when GPU occupied\n  ${stats(
    frames,
    done.map((x) => x.ms),
  )}\n${pan ? bearings(done) : ''}${cacheLine(cache0, cache, submitted, mask)}\n${cpuLine(cpu)}\n${passLines(times, g.timer)}`;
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
    `configuration ${b.atlas ? 'response cache + hardware-filtered color atlas' : 'response cache only'}, suite ${b.atlas ? 'atlas comparison' : 'full response'}`,
    `UA ${navigator.userAgent}`,
    `devicePixelRatio ${window.devicePixelRatio}, canvas ${b.canvas.width}x${b.canvas.height} px, window ${innerWidth}x${innerHeight}, screen ${screen.width}x${screen.height}`,
    `adapter vendor "${info?.vendor}" architecture "${info?.architecture}" device "${info?.device}" description "${info?.description}"`,
    `features ${a ? [...a.features].sort().join(', ') || 'none' : 'unknown'}; timestamp-query ${a?.features.has('timestamp-query') ? 'yes' : 'no'}`,
    `limits ${lim ? keys.map((k) => `${k} ${lim[k]}`).join(', ') : 'unknown'}`,
    `view ${b.view()}`,
    'Full turns advance 1° per submitted frame. Comparisons use 40° latitude on June 21–22, 2026. Steady daylight is 10 h. Clocks use the page’s half-device-pixel light steps.',
    `notes ${notes.length ? `\n  ${notes.join('\n  ')}` : 'none'}`,
  ].join('\n');
}

const turn = { steps: 360, move: (step: number) => ({ turn: step }), pan: true };
const sweep =
  (start: number, hours: number, pan = false): Path =>
  (step, steps) => ({ turn: pan ? step : 0, hour: start + (hours * step) / steps });
const zoom = {
  steps: 60,
  force: true,
  move: (step: number, steps: number) => ({ scale: 1 - 0.7 * Math.sin((Math.PI * step) / steps) }),
};

const twilight = { yaw: 78, hour: 19, steps: 90, move: sweep(19, 3) };
const midnight = { ...turn, hour: 0, clear: true };

const atlasPhases: Phase[] = [
  { mask: RESOLVED_TERRAIN, name: 'Color atlas still', clear: true, force: true },
  { ...turn, mask: RESOLVED_TERRAIN, name: 'Color atlas 360°' },
  { ...zoom, mask: RESOLVED_TERRAIN, name: 'Color atlas zoom in and out' },
];

const responsePhases: Phase[] = [
  { name: 'Response still', clear: true, force: true },
  { ...turn, name: 'Response 360°' },
  { ...turn, name: 'Response 360° repeat' },
  { name: 'Recent bearings', steps: 32, move: (step) => ({ turn: -Math.min(step, 32 - step) }) },
  { ...turn, name: 'Automatic 360° · day', hour: 6, move: sweep(6, 12, true) },
  { ...turn, name: 'Automatic 360° · night', hour: 18, move: sweep(18, 12, true) },
  { ...midnight, mask: RESPONSE_TERRAIN, name: 'Response 360° · midnight' },
  { ...midnight, mask: RESPONSE_TERRAIN | NO_STARS, name: 'Response 360° · midnight, stars off' },
  { ...twilight, mask: RESPONSE_TERRAIN, name: 'Response twilight 19–22 h · yaw 78°' },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_STARS, name: 'Response twilight · stars off' },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_MOON, name: 'Response twilight · moon off' },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_MILKY_WAY, name: 'Response twilight · Milky Way off' },
  { ...twilight, mask: RESPONSE_TERRAIN | NO_SKY, name: 'Response twilight · sky off' },
  { mask: DIRECT_TERRAIN, name: 'Direct still', force: true },
  { ...turn, mask: DIRECT_TERRAIN, name: 'Direct 360°' },
  { ...turn, mask: DIRECT_TERRAIN, name: 'Direct 360° · day', hour: 6, move: sweep(6, 12, true) },
  { ...turn, mask: DIRECT_TERRAIN, name: 'Direct 360° · night', hour: 18, move: sweep(18, 12, true) },
  { mask: RESPONSE_TERRAIN, name: 'Response with moving sun, fixed view', hour: 6, steps: 120, move: sweep(6, 12) },
  { name: 'Zoom to 2×', steps: 1, force: true, move: () => ({ scale: 0.5 }) },
  { name: 'Return and repeat zoom', steps: 4, force: true, move: (step) => ({ scale: step % 2 ? 0.5 : 1 }) },
  { ...zoom, name: 'Zoom in and out' },
  {
    name: 'Turn, zoom and moving light',
    hour: 6,
    steps: 60,
    move: (step, steps) => ({ ...sweep(6, 12, true)(step, steps), ...zoom.move(step, steps) }),
  },
  {
    name: 'Interactive time edits and held light',
    hour: 6,
    steps: 30,
    force: true,
    move: (step) => ({ turn: step, hour: 6 + 4 * Math.floor(step / 10) }),
  },
  { name: 'Real-time clock', hour: 7, rate: 1, ms: 6300 },
  { name: '60× clock', hour: 7, rate: 60, ms: 1000 },
  { name: 'Automatic idle' },
  { mask: PANORAMA, name: 'Panorama still', force: true },
  { mask: SOLID, name: 'Solid still', force: true },
];

let running = false;
const STAGE_KEY = 'bedrock-bench-stage-1';
const STAGE_MAX_AGE_MS = 5 * 60_000;
type Stage = { commit: string; at: number; text: string };

/** The first stage's report, kept across the reload; a stale or foreign one is discarded and said so. */
function takeStage(show: (m: string) => void): Stage | null {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(STAGE_KEY);
  } catch (e) {
    show(`bench: sessionStorage refused a read: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
  if (raw === null) return null;
  try {
    sessionStorage.removeItem(STAGE_KEY);
  } catch (e) {
    show(
      `bench: sessionStorage would not remove the saved first report: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  try {
    const st = JSON.parse(raw) as Stage;
    const age = Date.now() - st.at;
    if (st.commit !== BUILD_COMMIT) {
      show(`bench: discarded the saved first report: it is from commit ${st.commit}, this page is ${BUILD_COMMIT}.`);
      return null;
    }
    if (!(age >= 0 && age <= STAGE_MAX_AGE_MS)) {
      show(
        `bench: discarded the saved first report: it is ${Math.round(age / 1000)} s old (the limit is ${STAGE_MAX_AGE_MS / 1000} s).`,
      );
      return null;
    }
    return st;
  } catch (e) {
    show(
      `bench: discarded the saved first report, which would not parse: ${e instanceof Error ? e.message : String(e)}`,
    );
    return null;
  }
}

/** True when this page was reloaded with ?atlas by a bench that is waiting to finish. */
export function stagePending(): boolean {
  try {
    return sessionStorage.getItem(STAGE_KEY) !== null;
  } catch {
    return false; // runBench reads the same key through takeStage and reports a refusal there
  }
}

async function runPhases(
  b: Bench,
  phases: Phase[],
  deadlineMs: number,
  progress?: (line: string) => void,
): Promise<string> {
  const out = [header(b), ''];
  const restoreView = b.saveView();
  running = true;
  try {
    const deadline = performance.now() + deadlineMs;
    for (const [i, spec] of phases.entries()) {
      if (performance.now() >= deadline) {
        out.push(`Time limit reached before ${spec.name}.`);
        break;
      }
      progress?.(`${i + 1}/${phases.length} · ${spec.name}`);
      b.clock(0);
      restoreView();
      out.push(await phase(b, spec, deadline));
    }
  } finally {
    b.clock(0);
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

/**
 * One benchmark, one report. On a page without the atlas it runs the full response suite, saves the text, and reloads
 * the same address with ?atlas (the atlas changes slot counts at create time); that page calls runBench again, runs the
 * three atlas phases and resolves with both reports. The first page's promise never resolves: the page is leaving.
 * Headless: `--js 'return await (window.bedrockBenchResult ?? window.bedrockBench())'` (shot.ts re-runs it after the reload).
 */
export async function runBench(
  b: Bench,
  progress: ((line: string) => void) | undefined,
  show: (m: string) => void,
): Promise<string> {
  if (running) throw new Error('The benchmark is already running.');
  if (!b.atlas) {
    const first = await runPhases(b, responsePhases, 89_000, progress);
    const url = new URL(location.href);
    url.searchParams.set('atlas', '');
    try {
      sessionStorage.setItem(
        STAGE_KEY,
        JSON.stringify({ commit: BUILD_COMMIT, at: Date.now(), text: first } satisfies Stage),
      );
    } catch (e) {
      show(
        `bench: sessionStorage refused the first report (${e instanceof Error ? e.message : String(e)}); the color atlas phases are skipped, this is the report without them.`,
      );
      return first;
    }
    progress?.('reloading with the color atlas');
    location.replace(url.href);
    return new Promise<string>(() => {});
  }
  const stage = takeStage(show);
  const atlas = await runPhases(b, atlasPhases, 45_000, progress);
  const url = new URL(location.href);
  url.searchParams.delete('atlas');
  history.replaceState(null, '', url.href);
  return stage ? `${stage.text}\n\n===== Color atlas (page reloaded with ?atlas) =====\n${atlas}` : atlas;
}

/** The Benchmark button: the clipboard write starts inside the tap, and its text arrives when the bench ends. */
export function wireBenchButton(bench: Bench, show: (m: string) => void): void {
  const button = document.getElementById('bench') as HTMLButtonElement;
  const note = document.getElementById('bench-note') as HTMLElement;
  const box = document.getElementById('bench-text') as HTMLTextAreaElement;
  button.addEventListener('click', () => {
    button.disabled = true;
    box.hidden = true;
    note.textContent = 'Benchmark running, about 2 minutes, with one page reload. Keep this page open and still.';
    // the clipboard write must start inside the tap; its text arrives when the bench ends
    let result!: Promise<string>;
    const text = new Promise<Blob>((resolve, reject) => {
      result = runBench(
        bench,
        (line) => {
          note.textContent = line;
        },
        show,
      );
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

/** On the page reloaded with ?atlas by a running bench: finish it by itself and show the one report. */
export function resumeBench(bench: Bench, show: (m: string) => void): Promise<string> | null {
  if (!bench.atlas || !stagePending()) return null;
  const note = document.getElementById('bench-note') as HTMLElement;
  const box = document.getElementById('bench-text') as HTMLTextAreaElement;
  const result = runBench(
    bench,
    (line) => {
      note.textContent = line;
    },
    show,
  );
  result.then(
    (t) => {
      box.value = t;
      box.hidden = false;
      note.textContent = 'Benchmark done. Tap Copy below, then paste the results into the chat.';
    },
    (e: unknown) => {
      show(`bench: the resumed benchmark failed: ${e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)}`);
      note.textContent = 'The benchmark failed (see the messages).';
    },
  );
  return result;
}
