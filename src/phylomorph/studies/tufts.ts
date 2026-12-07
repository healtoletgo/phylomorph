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
  /** per kind: the tuft's drops in its own frame (x across, y up, z toward the eye; metres), full then far */
  pieces: Drop[][][];
}

const KINDS = 6;
/** the tuft recorded and turned to drops in a metre-sized frame; S is its height in metres */
function piece(G: unknown, S: number, kind: 'foxtail'): Drop[] {
  const parts = record((E) => drawTuft(E, G, 1e3, 0, 0, 0.9, S, kind));
  const out: Drop[] = [];
  for (const it of itemsOf(parts as never)) {
    if (it.section === 'round') continue; // the parallel veins: far finer than a pixel at this size
    const own = (it.own ?? [90, 120, 60]) as [number, number, number];
    const ds = stroke(
      it.path.map((p) => [p[0], -p[1], 0] as V),
      { left: (u) => it.left(u), right: (u) => it.right(u) },
      { normal: [0, 0, 1] },
    );
    for (const d of ds) out.push({ ...d, colour: own });
  }
  return out;
}

/** `count` tufts scattered about the eye from one number: nearer is denser; `dry` says where land is above the beach */
export function makeTufts(no: number, count: number, reach: number, dry: (x: number, z: number) => boolean): Tufts {
  const full = Array.from({ length: KINDS }, (_, i) =>
    piece(tuftGenome(partNo(no, `full:${i}`), 11, 2, 1), 0.5, 'foxtail'),
  );
  const far = Array.from({ length: KINDS }, (_, i) =>
    piece(tuftGenome(partNo(no, `far:${i}`), 7, 0, 1), 0.5, 'foxtail'),
  );
  const tufts: Tuft[] = [];
  for (let i = 0; tufts.length < count && i < count * 4; i++) {
    const r = rng(no, `tuft:${i}`);
    const d = 1.4 + (reach - 1.4) * r() ** 2.2;
    const a = r() * Math.PI * 2;
    const x = d * Math.cos(a);
    const z = d * Math.sin(a);
    if (!dry(x, z)) continue;
    tufts.push({ at: [x, 0, z], yaw: r() * Math.PI * 2, size: 1 + 1.1 * r(), kind: Math.floor(r() * KINDS) });
  }
  return { tufts, pieces: [full, far] };
}

/** every tuft's drops placed in the world: `base` is the ground point (already through the compression); `near` says full or far */
export function tuftsAt(t: Tufts, base: (tf: Tuft) => V, near: (tf: Tuft) => boolean): Drop[] {
  const out: Drop[] = [];
  for (const tf of t.tufts) {
    const b = base(tf);
    const c = Math.cos(tf.yaw);
    const s = Math.sin(tf.yaw);
    const set = (t.pieces[near(tf) ? 0 : 1] as Drop[][])[tf.kind] as Drop[];
    const k = tf.size;
    const normal: V = [s, 0, c];
    for (const d of set) {
      const x = d.x * k;
      const z = (d.z ?? 0) * k;
      out.push({
        ...d,
        mass: d.mass * k * k,
        x: b[0] + c * x + s * z,
        y: b[1] + (d.y as number) * k,
        z: b[2] - s * x + c * z,
        normal,
      });
    }
  }
  return out;
}
