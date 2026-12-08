// The Land study's ground cover, drawn by the originals' code (growth.ts): each tuft is the vegetation study's `drawTuft`
// (`blade`s and foxtail `culm`s from `tuftGenome`), recorded once in its own frame per kind, then placed on dry land by one
// number per tuft. Near tufts are the full grass (blades and heads); beyond a few metres the far row's seven-blade tuft
// (`farTufts`' genome), so detail goes by distance from the eye. All drops are world drops, like the tree's leaves.
import { type Drop, stroke } from '../../ink/index.ts';
import { drawTuft, partNo, record, rng, tuftGenome } from '../growth.ts';
import { itemsOf } from './grown.ts';

type V = [number, number, number];
/** the drawn grass colour against the ground's: the ground's grass is about 1.5x the drawing's */
const GRASS_LIFT = 1.5;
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
const smooth = (t: number): number => {
  const u = Math.min(1, t);
  return u * u * (3 - 2 * u);
};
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

/** the tufts within `reach` of the eye (x, z): dense near it, in clumps with gaps, thinning far off; `dry` says where land is above the beach.
 * Each one comes from its own world cell (a metre square) and the one number, so the same plant stands at the same world place whichever
 * eye sees it: moving the eye reveals the world, it does not reshuffle it. `count` is the tufts tried within the reach. */
export function makeTufts(
  no: number,
  count: number,
  reach: number,
  eye: [number, number],
  dry: (x: number, z: number) => boolean,
): Tufts {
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
  // clumps: one soft patch per 8 m world cell, centre and width from the cell; the ground between them is thin
  const CELL = 8;
  const clumpAt = (i: number, j: number): { x: number; z: number; w: number } => {
    const r = rng(no, `clump:${i}:${j}`);
    return { x: (i + r()) * CELL, z: (j + r()) * CELL, w: 1.2 + 3.5 * r() };
  };
  const thick = (x: number, z: number): number => {
    let m = 0;
    const ci = Math.floor(x / CELL);
    const cj = Math.floor(z / CELL);
    for (let i = ci - 2; i <= ci + 2; i++)
      for (let j = cj - 2; j <= cj + 2; j++) {
        const c = clumpAt(i, j);
        m = Math.max(m, Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (2 * c.w * c.w)));
      }
    return 0.12 + 0.88 * m;
  };
  // tufts per square metre by distance from the eye: the old radial law (d from 1.4 out to the reach, to the power 1.25)
  const span = reach - 1.4;
  const density = (d: number): number => {
    const u = Math.max(d - 1.4, 0.4) / span;
    return (count * 0.8 * u ** -0.2) / (span * 2 * Math.PI * Math.max(d, 1.4));
  };
  const tufts: Tuft[] = [];
  const [ex, ez] = eye;
  for (let i = Math.floor(ex - reach); i < ex + reach; i++)
    for (let j = Math.floor(ez - reach); j < ez + reach; j++) {
      const d = Math.hypot(i + 0.5 - ex, j + 0.5 - ez);
      if (d < 1.4 || d > reach) continue;
      const r = rng(no, `cell:${i}:${j}`);
      const lam = density(d);
      for (let n = Math.floor(lam + r()); n > 0; n--) {
        const x = i + r();
        const z = j + r();
        const keep = r();
        const yaw = r() * Math.PI * 2;
        const size = 1 + 1.1 * r();
        const kind = Math.floor(r() * KINDS);
        if (!dry(x, z) || keep > thick(x, z)) continue;
        tufts.push({ at: [x, 0, z], yaw, size, kind });
      }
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
    const k = tf.size * (level(tf) >= 2 ? 1.5 : 1); // far tufts are larger, for the detail they lack
    const lag = (b[0] * 0.55 + b[2] * 0.3) % (Math.PI * 2);
    const normal: V = [s, 0, c];
    for (const d of set) {
      const x = d.x * k;
      const z = (d.z ?? 0) * k;
      const dy = (d.y as number) * k;
      // low in a tuft the blades shade each other and the sky is hidden: its colour is dimmer at the root, by the height on the tuft
      const dim = 0.6 + 0.4 * smooth(Math.max(0, (d.y as number) / 0.5) / 0.6);
      // a blade is the same grass as the ground it stands in: the drawing's colour is lifted to the ground's level
      // (its own hue kept), or after the radiance pass's gamma a blade at .6 of the ground reads at .37: a silhouette
      const own = (d.colour ?? [90, 120, 60]).map((v) => Math.min(255, v * GRASS_LIFT)) as [number, number, number];
      out.push({
        ...d,
        mass: d.mass * k * k,
        colour: [own[0] * dim, own[1] * dim, own[2] * dim],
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
