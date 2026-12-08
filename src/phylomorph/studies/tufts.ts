// The Land study's ground cover, drawn by the originals' code (growth.ts): each tuft is the vegetation study's `drawTuft`
// (`blade`s and foxtail `culm`s from `tuftGenome`), recorded once in its own frame per kind, then placed on dry land by one
// number per tuft. Near tufts are the full grass (blades and heads); beyond a few metres the far row's seven-blade tuft
// (`farTufts`' genome), so detail goes by distance from the eye. All drops are world drops, like the tree's leaves.
import { type Drop, stroke } from '../../ink/index.ts';
import { drawFlower, drawTuft, partNo, record, rng, tuftGenome } from '../growth.ts';
import { scatter } from '../scatter.ts';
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
/** a drawing recorded and turned to drops in a metre-sized frame; seen large, it is recorded `f` times larger (its drops then lie
 * closer than their size, so they merge) and given back at its own size: detail goes by how large the thing is seen */
function pieceOf(draw: (E: unknown, f: number) => void, f: number): Drop[] {
  const parts = record((E) => draw(E, f));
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
const piece = (G: unknown, S: number, kind: 'foxtail', f = 1): Drop[] =>
  pieceOf((E, k) => drawTuft(E, G, 1e3, 0, 0, 0.9, S * k, kind), f);

/** the wildflowers, in the vegetation study's plant kinds: the flower (lupin-like violet spike, white umbel head, gold buttercup)
 * and the foxtail's culms alone for the pale seed heads. Index KINDS + i in a Tuft's kind; S is the height in metres */
const BLOOMS: { draw: (E: unknown, no: number, S: number) => void; S: number; f: number }[] = [
  {
    S: 1.0,
    f: 12,
    draw: (E, no, S) => drawFlower(E, no, 1e3, 0, 0, 0.9, S, { leaves: false, head: 'spike', colour: 'violet' }),
  },
  {
    S: 0.9,
    f: 12,
    draw: (E, no, S) => drawFlower(E, no, 1e3, 0, 0, 0.9, S, { leaves: false, head: 'umbel', colour: 'white' }),
  },
  {
    S: 0.8,
    f: 200,
    draw: (E, no, S) => {
      // a few cups on thin branching stems from one base
      for (const [i, k] of [1, 0.78, 0.6].entries())
        drawFlower(E, no + i * 7919, 1e3, (i - 1) * S * 0.17, 0, 0.9 - i * 0.01, S * k, {
          leaves: false,
          petals: 5,
          petal: 'round',
          colour: 'gold',
          cup: true,
        });
    },
  },
  { S: 0.7, f: 2, draw: (E, no, S) => drawTuft(E, tuftGenome(no, 0, 3, 1), 1e3, 0, 0, 0.9, S, 'foxtail') },
];
/** the far form of the same drawing: the head's drops (the top fifth) gathered to one drop of their mean colour */
function oneDrop(set: Drop[]): Drop[] {
  const top = set.reduce((a, d) => Math.max(a, d.y as number), 0);
  const h = set.filter((d) => (d.y as number) > top * 0.8);
  const m = h.reduce((a, d) => a + d.mass, 0);
  const at = (f: (d: Drop) => number): number => h.reduce((a, d) => a + f(d) * d.mass, 0) / m;
  const c = [0, 1, 2].map((i) => at((d) => ((d.colour ?? [0, 0, 0]) as unknown as number[])[i] ?? 0));
  return [
    {
      ...(h[0] as Drop),
      x: at((d) => d.x),
      y: at((d) => d.y as number),
      z: at((d) => d.z ?? 0),
      mass: m * 1.2,
      colour: c as V,
    },
  ];
}

/** the same drawing at a coarser size: drops in one cell (`cell` metres, on the flower's own scale) are gathered to one drop of
 * their mass, mean place and mean colour, so the count follows the size the flower is seen at (a floret one drop, a stem a short row) */
function gather(set: Drop[], cell: number): Drop[] {
  const bins = new Map<string, Drop[]>();
  for (const d of set) {
    const key = [d.x, d.y as number, d.z ?? 0].map((v) => Math.floor(v / cell)).join(':');
    const g = bins.get(key) ?? [];
    g.push(d);
    bins.set(key, g);
  }
  return [...bins.values()].map((g) => {
    const m = g.reduce((a, d) => a + d.mass, 0);
    const at = (f: (d: Drop) => number): number => g.reduce((a, d) => a + f(d) * d.mass, 0) / m;
    const c = [0, 1, 2].map((i) => at((d) => ((d.colour ?? [0, 0, 0]) as unknown as number[])[i] ?? 0));
    return {
      ...(g[0] as Drop),
      x: at((d) => d.x),
      y: at((d) => d.y as number),
      z: at((d) => d.z ?? 0),
      mass: m,
      colour: c as V,
    };
  });
}

/** low-frequency noise of the world (0..1), one lattice number per 16 m: the drifts of a kind */
const drift = (no: number, salt: string, x: number, z: number): number => {
  const i = Math.floor(x / 16);
  const j = Math.floor(z / 16);
  const fx = smooth(x / 16 - i);
  const fz = smooth(z / 16 - j);
  const v = (a: number, b: number): number => rng(no, `${salt}:${a}:${b}`)();
  return (v(i, j) * (1 - fx) + v(i + 1, j) * fx) * (1 - fz) + (v(i, j + 1) * (1 - fx) + v(i + 1, j + 1) * fx) * fz;
};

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
  // the wildflowers' kinds follow the grass's: close and full (levels 0, 1), then one drop of the head's colour
  BLOOMS.forEach((b, i) => {
    const bn = partNo(no, `bloom:${i}`);
    const full = pieceOf((E, f) => b.draw(E, bn, b.S * f), b.f);
    const far = oneDrop(full);
    // by size seen: close, the florets and petals each one drop (a cell of a fiftieth of the height); full, coarser; far, a few; beyond, one
    const coarse = [gather(full, b.S / 110), gather(full, b.S / 60), gather(full, b.S / 18), far];
    for (const [l, lv] of pieces.entries()) lv.push(coarse[l] as Drop[]);
  });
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
  const tufts = scatter(rng, no, eye, 1.4, reach, density, (r, x, z) => {
    const keep = r();
    const yaw = r() * Math.PI * 2;
    const size = 1 + 1.1 * r();
    const kind = Math.floor(r() * KINDS);
    return dry(x, z) && keep <= thick(x, z) ? { at: [x, 0, z] as V, yaw, size, kind } : undefined;
  });
  // the wildflowers: another number's cell stream (a sub-stream of the world's), a few near the eye, in drifts of one kind
  const wn = partNo(no, 'blooms');
  const bloomReach = Math.min(reach, 22);
  const blooms = scatter(
    rng,
    wn,
    eye,
    1.2,
    bloomReach,
    (d) => 1.6 * Math.exp(-d / 8),
    (r, x, z) => {
      const keep = r();
      const yaw = r() * Math.PI * 2;
      const size = 0.8 + 0.5 * r();
      const k = drift(wn, 'kind', x, z) * 4 + (r() - 0.5) * 0.5;
      const kind = KINDS + Math.max(0, Math.min(3, Math.floor(k)));
      const patch = smooth((drift(wn, 'patch', x, z) - 0.45) / 0.2);
      return dry(x, z) && keep <= patch ? { at: [x, 0, z] as V, yaw, size, kind } : undefined;
    },
  );
  return { tufts: [...tufts, ...blooms], pieces };
}

/** every tuft's drops placed in the world: `base` is the ground point (already through the compression); `level` says how large it is seen: 0 close, 1 full, 2 far, 3 texture */
export function tuftsAt(t: Tufts, base: (tf: Tuft) => V, level: (tf: Tuft) => number): Drop[] {
  const out: Drop[] = [];
  for (const tf of t.tufts) {
    const b = base(tf);
    const c = Math.cos(tf.yaw);
    const s = Math.sin(tf.yaw);
    const set = (t.pieces[level(tf)] as Drop[][])[tf.kind] as Drop[];
    const bloom = tf.kind >= KINDS;
    const k = tf.size * (level(tf) >= 2 && !bloom ? 1.5 : 1); // far tufts are larger, for the detail they lack
    const lag = (b[0] * 0.55 + b[2] * 0.3) % (Math.PI * 2);
    const normal: V = [s, 0, c];
    for (const d of set) {
      const x = d.x * k;
      const z = (d.z ?? 0) * k;
      const dy = (d.y as number) * k;
      // low in a tuft the blades shade each other and the sky is hidden: its colour is dimmer at the root, by the height on the tuft
      const dim = bloom ? 1 : 0.6 + 0.4 * smooth(Math.max(0, (d.y as number) / 0.5) / 0.6);
      // a blade is the same grass as the ground it stands in: the drawing's colour is lifted to the ground's level
      // (its own hue kept), or after the radiance pass's gamma a blade at .6 of the ground reads at .37: a silhouette
      const own = (d.colour ?? [90, 120, 60]).map((v) => Math.min(255, v * (bloom ? 1.15 : GRASS_LIFT))) as [
        number,
        number,
        number,
      ];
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
