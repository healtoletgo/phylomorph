// The camera, read in the page by MediaPipe's pose model, and what it sees kept as a take on request. The picture goes nowhere.
// biome-ignore lint/correctness/noUndeclaredDependencies: esbuild's name for @mediapipe/tasks-vision (mediapipe.d.ts)
import { FilesetResolver, PoseLandmarker } from 'mediapipe-vision';
import type { V } from '../../../src/arising/turns.ts';
import { LANDMARKS, pointsOfLandmarks, SEEN } from '../landmarks.ts';
import type { Point, Points } from '../points.ts';
import { element, get, say, words } from './messages.ts';

/** the one-euro filter's settings (Casiez and others, 2012): cutoff at rest (Hz), how much speed raises it, speed's own cutoff */
const [REST, BETA, SPEED] = [1.5, 0.6, 1];
const share = (cutoff: number, dt: number) => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));

function oneEuro() {
  const had = new Map<Point, { at: V; speed: V; t: number }>();
  return (points: Points, t: number): Points => {
    const out: Points = {};
    for (const [name, now] of Object.entries(points) as [Point, V][]) {
      const was = had.get(name);
      const dt = was ? t - was.t : 0;
      let at: V = [...now];
      const speed: V = [0, 0, 0];
      if (was && dt > 0 && dt < 0.5)
        for (let k = 0; k < 3; k++) {
          const raw = ((now[k] as number) - (was.at[k] as number)) / dt;
          speed[k] = (was.speed[k] as number) + share(SPEED, dt) * (raw - (was.speed[k] as number));
          const by = share(REST + BETA * Math.abs(speed[k] as number), dt);
          at[k] = (was.at[k] as number) + by * ((now[k] as number) - (was.at[k] as number));
        }
      else at = [...now];
      had.set(name, { at, speed, t });
      out[name] = at;
    }
    for (const name of had.keys()) if (!points[name]) had.delete(name);
    return out;
  };
}
const NAMES = Object.keys(LANDMARKS) as Point[];

export interface Camera {
  /** what the model sees now, if the camera has a new picture; `taken` is how long that took, ms */
  look: () => { points: Points; taken: number } | null;
  stop: () => void;
}
async function model(): Promise<PoseLandmarker> {
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', location.href).href);
  const modelAssetBuffer = new Uint8Array(await (await get('model.task')).arrayBuffer());
  const made = (delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
      runningMode: 'VIDEO',
    });
  return made('GPU').catch((error: unknown) => {
    say(
      `The pose model would not run on the graphics chip (${words(error)}), so it runs on the processor, slower.`,
      'note',
    );
    return made('CPU');
  });
}
function refused(error: unknown): Error {
  const name = error instanceof Error ? error.name : '';
  const what: Record<string, string> = {
    NotAllowedError:
      'The camera was refused. Allow it for this page in the browser’s address bar, then press Webcam again.',
    NotFoundError: 'No camera was found. Connect one, then press Webcam again.',
    NotReadableError: 'The camera could not be read. Close whatever else is using it, then press Webcam again.',
  };
  return new Error(`${what[name] ?? 'The camera could not be started.'} (${words(error)})`);
}
let loaded: Promise<PoseLandmarker> | null = null;
let last = 0;

export async function camera(): Promise<Camera> {
  if (!navigator.mediaDevices)
    throw new Error('This browser gives this page no camera. Open it in a current Chrome or Safari.');
  const video = element<HTMLVideoElement>('video');
  const marks = element<HTMLCanvasElement>('marks');
  const stream = await navigator.mediaDevices
    .getUserMedia({ video: { width: 640, height: 480 }, audio: false })
    .catch((error: unknown) => {
      throw refused(error);
    });
  const stop = () => {
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
  let landmarker: PoseLandmarker;
  try {
    video.srcObject = stream;
    await video.play();
    say('Loading the pose model…', 'note');
    loaded ??= model().catch((error: unknown) => {
      loaded = null;
      throw error;
    });
    landmarker = await loaded;
  } catch (error) {
    stop();
    throw error;
  }
  for (const track of stream.getTracks())
    track.addEventListener('ended', () => say('The camera stopped. Press Webcam twice to start it again.'));
  const pen = marks.getContext('2d');
  if (!pen) say('The landmarks cannot be drawn over the picture: this browser gives no 2d canvas.');
  const steady = oneEuro();
  let seenAt = -1;
  return {
    stop,
    look() {
      if (video.readyState < 2 || video.currentTime === seenAt) return null;
      seenAt = video.currentTime;
      const start = performance.now();
      // (the model wants times that only go up, over every start of the camera)
      last = Math.max(last + 1, start);
      const found = landmarker.detectForVideo(video, last);
      const taken = performance.now() - start;
      if (pen) {
        if (marks.width !== video.videoWidth)
          Object.assign(marks, { width: video.videoWidth, height: video.videoHeight });
        pen.clearRect(0, 0, marks.width, marks.height);
        const flat = found.landmarks[0];
        if (flat) {
          pen.strokeStyle = pen.fillStyle = '#ffd25a';
          pen.lineWidth = 3;
          const sure = (k: number) => ((flat[k]?.visibility ?? 0) >= SEEN ? flat[k] : undefined);
          for (const { start: a, end: b } of PoseLandmarker.POSE_CONNECTIONS) {
            const [p, q] = [sure(a), sure(b)];
            if (!p || !q) continue;
            pen.beginPath();
            pen.moveTo(p.x * marks.width, p.y * marks.height);
            pen.lineTo(q.x * marks.width, q.y * marks.height);
            pen.stroke();
          }
        }
      }
      const world = found.worldLandmarks[0];
      return { points: world ? steady(pointsOfLandmarks(world), start / 1000) : {}, taken };
    },
  };
}

/** A recording: what was seen at each time, sent to be kept as a take when it ends. */
export function recording(first: string) {
  let name = first;
  const times: number[] = [];
  const frames: (V | null)[][] = [];
  let begun = 0;
  return {
    add(points: Points) {
      const now = performance.now() / 1000;
      begun ||= now;
      // (what is lowest is on the floor: a jump is not seen)
      const low = Math.min(...Object.values(points).map((p) => p[1]));
      times.push(Math.round((now - begun) * 1e5) / 1e5);
      frames.push(
        NAMES.map((n) => {
          const p = points[n];
          return p ? (p.map((x, k) => Math.round((k === 1 ? x - low : x) * 1e5) / 1e5) as V) : null;
        }),
      );
    },
    async keep(): Promise<string> {
      const body = JSON.stringify({ name, points: NAMES, times, frames });
      const answer = await get('take', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      return ((await answer.json()) as { file: string }).file;
    },
    frames: () => frames.length,
    rename(to: string) {
      name = to;
    },
  };
}
