// Where the stage is looked at from: a hand turns it and comes nearer, and by itself it sees the whole of a move.
import { ease, mix, type V } from '../../../src/arising/turns.ts';

/** where the stage is looked at from at first: a little to the side and from above */
const AT_FIRST = { yaw: 0.45, pitch: 0.18, far: 3.4 };
/** how wide it sees: where it is narrow there is still room for a body with its arms out */
const lensOf = (aspect: number): number => 2.4 * Math.min(1, aspect / 0.8);
/** degrees round and up, and metres off where it isn't as near as it can be and see the whole move */
export type Looked = readonly [yaw: number, pitch: number, far?: number];
/** how much room there is round the joints, for the flesh, metres; and the share of the stage that the whole move has */
const [ROUND, FILLS] = [0.1, 0.84];
/** and it comes no nearer than this by itself */
const NEAREST = 1.5;
/** how soon it is where it should be, ms: two thirds of the way in this time */
const SOON = 260;
/** what a move is looked at about, and how far off, so that all of it is seen */
function framing(
  points: readonly V[],
  aspect: number,
  { yaw, pitch }: { yaw: number; pitch: number },
): { over: V; far: number } {
  const over = [0, 1, 2].map((k) => {
    const along = points.map((p) => p[k] as number);
    return (Math.min(...along) + Math.max(...along)) / 2;
  }) as V;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  const needs = points.map((p) => {
    const [x, y, z] = p.map((at, k) => (at as number) - (over[k] as number)) as V;
    const [aside, up] = [Math.abs(cy * x - sy * z), Math.abs(-sy * sp * x + cp * y - cy * sp * z)];
    return (
      sy * cp * x + sp * y + cy * cp * z + (lensOf(aspect) / FILLS) * Math.max((aside + ROUND) / aspect, up + ROUND)
    );
  });
  return { over, far: Math.max(NEAREST, Math.min(12, Math.max(...needs))) };
}
/** where it is looked at from: drag turns, scrolling or two fingers come nearer */
export function lookingOn(canvas: HTMLCanvasElement) {
  let eyeAt = { ...AT_FIRST };
  let [held, mirrored]: [[number, number] | null, boolean] = [null, false];
  /** whether a hand has said how far off it is: that stays until the next move */
  let byHand = false;
  let all: readonly V[] | false = false;
  let stands: { over: V; far: number; when: number } | null = null;
  const nearer = (by: number): void => {
    byHand = true;
    eyeAt.far = Math.max(0.45, Math.min(12, eyeAt.far * by));
  };
  /** the fingers that are down; two come nearer or go further off */
  const fingers = new Map<number, [number, number]>();
  const spread = (): number => {
    const [a, b] = [...fingers.values()];
    return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  };
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    held = fingers.size === 1 ? [e.clientX, e.clientY] : null;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const was = spread();
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (was && spread()) nearer(was / spread());
    if (!held) return;
    // (what is under the finger goes with it, in a mirror too)
    eyeAt.yaw += (e.clientX - held[0]) * (mirrored ? 0.008 : -0.008);
    eyeAt.pitch = Math.max(-0.1, Math.min(1.4, eyeAt.pitch + (e.clientY - held[1]) * 0.008));
    held = [e.clientX, e.clientY];
  });
  for (const end of ['pointerup', 'pointercancel'])
    canvas.addEventListener(end, (e) => {
      fingers.delete((e as PointerEvent).pointerId);
      // (the finger that stays goes on turning it, from where it is)
      held = fingers.size === 1 ? ([...fingers.values()][0] as [number, number]) : null;
    });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      nearer(Math.exp(e.deltaY * 0.001));
    },
    { passive: false },
  );

  const looked = () => ({ ...eyeAt, mirrored });
  /** projection times the turn and place of the eye, column by column */
  function viewing(
    over: V,
    aspect: number,
    from: ReturnType<typeof looked> = looked(),
  ): { view: Float32Array; eye: V } {
    const { yaw, pitch, far } = from;
    const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const back: V = [sy * cp, sp, cy * cp];
    const right: V = [cy, 0, -sy];
    const up: V = [-sy * sp, cp, -cy * sp];
    const eye = over.map((x, i) => x + (back[i] as number) * far) as V;
    const d = (a: V) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
    const [f, near, end] = [lensOf(aspect), 0.1, 60];
    const rows = [
      [...right, -d(right)].map((x) => ((from.mirrored ? -x : x) * f) / aspect),
      [...up, -d(up)].map((x) => x * f),
      [...back, -d(back)].map(
        (x, i) => (-x * (end + near)) / (end - near) - (i === 3 ? (2 * end * near) / (end - near) : 0),
      ),
      [...back, -d(back)].map((x) => -x),
    ];
    const view = new Float32Array(16);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) view[c * 4 + r] = rows[r]?.[c] as number;
    return { view, eye: back };
  }
  /** What it is looked at about, as wide as the part of the stage is for its height: all that the body goes through on its move, or where that
   * is not known the body itself; from near by, the head. It gets there in a moment, and then stands still. */
  function framed(over: V, head: V, aspect: number): V {
    const wants = all ? framing(all, aspect, eyeAt) : { over, far: AT_FIRST.far };
    const when = performance.now();
    const share = stands ? 1 - Math.exp((stands.when - when) / SOON) : 1;
    const far = stands && !byHand ? stands.far + (wants.far - stands.far) * share : byHand ? eyeAt.far : wants.far;
    stands = { over: stands ? mix(stands.over, wants.over, share) : wants.over, far, when };
    eyeAt.far = far;
    return mix(stands.over, head, byHand ? 1 - ease(0.25, 0.65, far / wants.far) : 0);
  }
  return {
    viewing,
    framed,
    looked: () => ({ ...looked(), byHand }),
    /** look at all of these places @param kept whether it stays as far off as a hand or an address has it */
    fit(points: readonly V[] | false, kept: boolean): void {
      all = points;
      if (!kept) byHand = false;
    },
    look([yaw, pitch, far]: Looked): void {
      const within = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));
      eyeAt = {
        yaw: (yaw * Math.PI) / 180,
        pitch: within((pitch * Math.PI) / 180, -0.1, 1.4),
        far: within(far ?? AT_FIRST.far, 0.45, 12),
      };
      [byHand, stands] = [far !== undefined, null];
    },
    mirrorView(on: boolean): void {
      mirrored = on;
    },
  };
}
