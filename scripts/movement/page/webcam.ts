// biome-ignore-all lint/correctness/noUndeclaredDependencies: mediapipe-vision is esbuild's name for @mediapipe/tasks-vision (mediapipe.d.ts)
// The camera, read in the page by MediaPipe's models, and what it sees kept as a take on request. The picture goes nowhere. The body
// is looked for in every picture, and hands and the face by turns, so that all of it keeps up with the camera.
import {
  FaceLandmarker,
  FilesetResolver,
  type Found,
  HandLandmarker,
  type Options,
  PoseLandmarker,
} from 'mediapipe-vision';
import { ease, type V } from '../../../src/arising/turns.ts';
import { BLENDSHAPES, type Face } from '../face.ts';
import { LANDMARKS, pointsOfHand, pointsOfLandmarks, SEEN } from '../landmarks.ts';
import { fingersOf, type Point, type Points, SIDES, type Side } from '../points.ts';
import { element, get, say, words } from './messages.ts';

/** hands and a face seen longer ago than this are not seen now, ms */
const STALE = 250;
/** a hand is of the arm whose wrist is this near to its own, as a share of the picture */
const NEAR = 0.12;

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
const NAMES = [
  ...new Set([...(Object.keys(LANDMARKS) as Point[]), ...SIDES.flatMap((side) => fingersOf(side).flat())]),
];

/** what the models see in one picture; `taken` is how long that took, ms */
export interface Sight {
  points: Points;
  face: Face | null;
  taken: number;
}
export interface Camera {
  /** what is seen now, if the camera has a new picture */
  look: () => Sight | null;
  stop: () => void;
}
interface Models {
  pose: PoseLandmarker;
  hands: HandLandmarker;
  face: FaceLandmarker;
}
async function models(): Promise<Models> {
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', location.href).href);
  async function one<T>(what: string, file: string, make: (options: Options) => Promise<T>): Promise<T> {
    const bytes = new Uint8Array(await (await get(file)).arrayBuffer());
    const on = (delegate: 'GPU' | 'CPU') =>
      make({ baseOptions: { modelAssetBuffer: bytes.slice(), delegate }, runningMode: 'VIDEO' });
    return on('GPU').catch((error: unknown) => {
      say(
        `The model of ${what} would not run on the graphics chip (${words(error)}), so it runs on the processor, slower.`,
        'note',
      );
      return on('CPU');
    });
  }
  return {
    pose: await one('the body', 'pose.task', (options) => PoseLandmarker.createFromOptions(files, options)),
    hands: await one('hands', 'hand.task', (options) =>
      HandLandmarker.createFromOptions(files, { ...options, numHands: 2 }),
    ),
    face: await one('the face', 'face.task', (options) =>
      FaceLandmarker.createFromOptions(files, { ...options, outputFaceBlendshapes: true }),
    ),
  };
}
/** MediaPipe says that an eye wide open is a third shut, and one that is shut hardly more than two thirds */
const shut = (score: number): number => ease(0.35, 0.65, score);
/** Hands and the face, one of them looked for in each picture, and the other as it was in the one before. */
function byTurns({ hands, face }: Models) {
  let turn = 0;
  let told = false;
  let had: { at: Found[][]; world: Found[][]; ms: number } = { at: [], world: [], ms: -Infinity };
  let was: { at: Found[]; does: Face | null; ms: number } = { at: [], does: null, ms: -Infinity };
  return (video: HTMLVideoElement, ms: number) => {
    if (turn++ % 2) {
      const found = face.detectForVideo(video, ms);
      const does = found.faceBlendshapes[0]?.categories.map(({ categoryName: name, score }): [string, number] => [
        name,
        name.startsWith('eyeBlink') ? shut(score) : score,
      ]);
      const missing = does?.length ? BLENDSHAPES.filter((name) => !does.some(([one]) => one === name)) : [];
      if (missing.length && !told) {
        told = true;
        say(`The face’s model does not give ${missing.join(', ')}, so our face never does them.`, 'note');
      }
      if (does?.length) was = { at: found.faceLandmarks[0] ?? [], does: Object.fromEntries(does), ms };
    } else {
      const found = hands.detectForVideo(video, ms);
      if (found.landmarks.length) had = { at: found.landmarks, world: found.worldLandmarks, ms };
    }
    return {
      hands: ms - had.ms < STALE ? had : { at: [], world: [] },
      face: ms - was.ms < STALE ? was : { at: [], does: null },
    };
  };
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
let loaded: Promise<Models> | null = null;
let last = 0;

/** Which hand is of which arm: the nearest pair first. (The hands' own model takes left for right now and then.) */
function ofArms(hands: readonly Found[][], left?: Found, right?: Found): Map<Side, number> {
  const pairs = hands.flatMap((hand, k) =>
    ([['L', left] as const, ['R', right] as const] as const).flatMap(([side, wrist]) => {
      const own = hand[0];
      return own && wrist ? [{ side, k, far: Math.hypot(own.x - wrist.x, own.y - wrist.y) }] : [];
    }),
  );
  const out = new Map<Side, number>();
  for (const { side, k, far } of pairs.sort((a, b) => a.far - b.far))
    if (far < NEAR && !out.has(side) && ![...out.values()].includes(k)) out.set(side, k);
  return out;
}
type At = { x: number; y: number };
function drawn(
  pen: CanvasRenderingContext2D,
  lines: readonly { start: number; end: number }[],
  at: (k: number) => At | undefined,
  colour: string,
  wide: number,
): void {
  const { width, height } = pen.canvas;
  Object.assign(pen, { strokeStyle: colour, lineWidth: wide });
  pen.beginPath();
  for (const { start, end } of lines) {
    const [p, q] = [at(start), at(end)];
    if (!p || !q) continue;
    pen.moveTo(p.x * width, p.y * height);
    pen.lineTo(q.x * width, q.y * height);
  }
  pen.stroke();
}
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
  let made: Models;
  try {
    video.srcObject = stream;
    await video.play();
    say('Loading the models…', 'note');
    loaded ??= models().catch((error: unknown) => {
      loaded = null;
      throw error;
    });
    made = await loaded;
  } catch (error) {
    stop();
    throw error;
  }
  for (const track of stream.getTracks())
    track.addEventListener('ended', () => say('The camera stopped. Press Webcam twice to start it again.'));
  const pen = marks.getContext('2d');
  if (!pen) say('The landmarks cannot be drawn over the picture: this browser gives no 2d canvas.');
  const steady = oneEuro();
  const looks = byTurns(made);
  let seenAt = -1;
  return {
    stop,
    look() {
      if (video.readyState < 2 || video.currentTime === seenAt) return null;
      seenAt = video.currentTime;
      const start = performance.now();
      // (the model wants times that only go up, over every start of the camera)
      last = Math.max(last + 1, start);
      const found = made.pose.detectForVideo(video, last);
      const { hands, face } = looks(video, last);
      const taken = performance.now() - start;
      if (pen) {
        if (marks.width !== video.videoWidth)
          Object.assign(marks, { width: video.videoWidth, height: video.videoHeight });
        pen.clearRect(0, 0, marks.width, marks.height);
        const body = found.landmarks[0];
        if (body) {
          const sure = (k: number) => ((body[k]?.visibility ?? 0) >= SEEN ? body[k] : undefined);
          drawn(pen, PoseLandmarker.POSE_CONNECTIONS, sure, '#ffd25a', 3);
        }
        drawn(pen, FaceLandmarker.FACE_LANDMARKS_CONTOURS, (k) => face.at[k], '#7fe0d0', 1.5);
        for (const hand of hands.at) drawn(pen, HandLandmarker.HAND_CONNECTIONS, (k) => hand[k], '#7fe0d0', 1.5);
      }
      const world = found.worldLandmarks[0];
      const points = world ? pointsOfLandmarks(world) : {};
      const flat = found.landmarks[0] ?? [];
      for (const [side, hand] of ofArms(hands.at, flat[15], flat[16])) {
        const wrist = points[`wrist.${side}`];
        const seen = hands.world[hand];
        if (wrist && seen) Object.assign(points, pointsOfHand(seen, side, wrist));
      }
      return { points: steady(points, start / 1000), face: face.does, taken };
    },
  };
}

/** A recording: what was seen at each time, sent to be kept as a take when it ends. */
export function recording(first: string) {
  let name = first;
  const times: number[] = [];
  const frames: (V | null)[][] = [];
  const faces: (number[] | null)[] = [];
  let begun = 0;
  return {
    add(points: Points, face: Face | null) {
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
      faces.push(face && BLENDSHAPES.map((n) => Math.round(Math.min(1, Math.max(0, face[n] ?? 0)) * 1e3) / 1e3));
    },
    async keep(): Promise<string> {
      const body = JSON.stringify({
        name,
        points: NAMES,
        times,
        frames,
        face: { blendshapes: BLENDSHAPES, frames: faces },
      });
      const answer = await get('take', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      return ((await answer.json()) as { file: string }).file;
    },
    frames: () => frames.length,
    rename(to: string) {
      name = to;
    },
  };
}
