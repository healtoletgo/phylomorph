// The Land study's ground cover, drawn by the originals' code (growth.ts): each tuft is the vegetation study's `drawTuft`
// (`blade`s and foxtail `culm`s from `tuftGenome`), recorded once in its own frame per kind, then placed on dry land by one
// number per tuft. Near tufts are the full grass (blades and heads); beyond a few metres the far row's seven-blade tuft
// (`farTufts`' genome), so detail goes by distance from the eye. All drops are world drops, like the tree's leaves.
import { type Drop, stroke } from '../../ink/index.ts';
import { drawTuft, partNo, record, rng, tuftGenome } from '../growth.ts';
import { itemsOf } from './grown.ts';

type V = [number, number, number];
export interface Tuft {
  at: V;
  yaw: number;
  size: number;
  kind: number;
}
export interface Tufts {
  tufts: Tuft[];
  /** per level (0 close, 1 full, 2 far, 3 texture) and kind: the tuft's drops in its own frame (x across, y up, z toward the eye; metres) */
  pieces: Drop[][][];
}

const KINDS = 6;
/** the tuft recorded and turned to drops in a metre-sized frame; S is its height in metres */
function piece(G: unknown, S: number, kind: 'foxtail', f = 1): Drop[] {
  // seen large, a blade is recorded `f` times larger (its drops then lie closer than their size, so they merge) and
  // given back at its own size: detail goes by how large the thing is seen
  const parts = record((E) => drawTuft(E, G, 1e3, 0, 0, 0.9, S * f, kind));
  const out: Drop[] = [];
  for (const it of itemsOf(parts as never)) {
    if (it.section === 'round') continue; // the parallel veins: far finer than a pixel at this size
    const own = (it.own ?? [90, 120, 60]) as [number, number, number];
    const ds = stroke(
      it.path.map((p) => [p[0], -p[1], 0] as V),
      { left: (u) => it.left(u), right: (u) => it.right(u) },
      { normal: [0, 0, 1] },
    );
    for (const d of ds)
      out.push({ ...d, x: d.x / f, y: (d.y as number) / f, z: (d.z ?? 0) / f, mass: d.mass / (f * f), colour: own });
  }
  return out;
}

/** `count` tufts scattered about the eye from one number: dense near, in clumps with gaps (the same number places the clumps), thinning far off; `dry` says where land is above the beach */
export function makeTufts(no: number, count: number, reach: number, dry: (x: number, z: number) => boolean): Tufts {
  const levels: [number, number, number, number][] = [
    [11, 2, 2, 0.5], // close: 11 blades and 2 heads, recorded at twice the size so its drops merge
    [11, 2, 1, 0.5],
    [7, 0, 1, 0.5],
    [3, 0, 1, 0.5], // texture
  ];
  const pieces = levels.map(([blades, heads, f, S], l) =>
    Array.from({ length: KINDS }, (_, i) =>
      piece(tuftGenome(partNo(no, `lv${l}:${i}`), blades, heads, 1), S, 'foxtail', f),
    ),
  );
  // clumps: soft patches whose centres and widths come from the number; the ground between them is thin
  const cr = rng(no, 'clumps');
  const clumps = Array.from({ length: 70 }, () => {
    const d = 1 + (reach - 1) * cr() ** 1.5;
    const a = cr() * Math.PI * 2;
    return { x: d * Math.cos(a), z: d * Math.sin(a), w: 1.2 + 3.5 * cr() };
  });
  const thick = (x: number, z: number): number => {
    let m = 0;
    for (const c of clumps) m = Math.max(m, Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (2 * c.w * c.w)));
    return 0.12 + 0.88 * m;
  };
  const tufts: Tuft[] = [];
  for (let i = 0; tufts.length < count && i < count * 12; i++) {
    const r = rng(no, `tuft:${i}`);
    const d = 1.4 + (reach - 1.4) * r() ** 1.25;
    const a = r() * Math.PI * 2;
    const x = d * Math.cos(a);
    const z = d * Math.sin(a);
    const keep = r();
    if (!dry(x, z) || keep > thick(x, z)) continue;
    tufts.push({
      at: [x, 0, z],
      yaw: r() * Math.PI * 2,
      size: (1 + 1.1 * r()) * (d > 7 ? 1.5 : 1),
      kind: Math.floor(r() * KINDS),
    });
  }
  return { tufts, pieces };
}

/** every tuft's drops placed in the world: `base` is the ground point (already through the compression); `level` says how large it is seen: 0 close, 1 full, 2 far, 3 texture */
export function tuftsAt(t: Tufts, base: (tf: Tuft) => V, level: (tf: Tuft) => number): Drop[] {
  const out: Drop[] = [];
  for (const tf of t.tufts) {
    const b = base(tf);
    const c = Math.cos(tf.yaw);
    const s = Math.sin(tf.yaw);
    const set = (t.pieces[level(tf)] as Drop[][])[tf.kind] as Drop[];
    const k = tf.size;
    const lag = (b[0] * 0.55 + b[2] * 0.3) % (Math.PI * 2);
    const normal: V = [s, 0, c];
    for (const d of set) {
      const x = d.x * k;
      const z = (d.z ?? 0) * k;
      const dy = (d.y as number) * k;
      out.push({
        ...d,
        mass: d.mass * k * k,
        x: b[0] + c * x + s * z,
        y: b[1] + dy,
        z: b[2] - s * x + c * z,
        normal,
        // the blade swings about its foot: the offset from the foot is the height on the blade (tips move, roots stay), and
        // the tuft's place lags the swing so the meadow ripples in a wave across the wind
        sway: [c * x + s * z, dy, -s * x + c * z, lag],
      });
    }
  }
  return out;
}
