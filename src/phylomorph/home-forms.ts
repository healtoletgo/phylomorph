// The home page's leaf, ensō and form examples: drawn by the ink library from the plant study's own leaf (plants.ts).
import {
  type Drop,
  divide,
  drop,
  type Frame,
  hex,
  type Material,
  massOf,
  narrowing,
  type Point,
  type Rgb,
  type Scene,
  stroke,
  TAU,
} from '../ink/index.ts';
import { beadSpots, breathing, circling, cycle, demo, gold, paler, parting, rainbow } from './home-kit.ts';
import { at as along, C, leaf, mixC, type Part, type Pt, spine, twig } from './plants.ts';
import { size } from './studies/study.ts';

const swing = (f: Frame, k = 1): number => (f.still ? 0 : (2 * breathing(f) - 1) * k);
/** a leaf rises as the drops swell and drifts down as they shrink, in the breath's own phase (up is negative y) */
const drift = (f: Frame): number => -swing(f, size(f) * 0.05);
const tintOf = (pt: Part): Rgb => [pt.T[0] * 255, pt.T[1] * 255, pt.T[2] * 255];
const ink: Rgb = [30, 45, 25];
const bare = { opacity: 0 } satisfies Material;
type Make = (f: Frame) => Part[];
type Look = (pt: Part, f: Frame) => Material | null;
type Shaper = (drops: Drop[], pt: Part, f: Frame, parts: Part[]) => readonly Drop[];

/** a part list worked out once per frame, however many things read it */
function once(make: Make): Make {
  let key = '';
  let kept: Part[] = [];
  return (f) => {
    const k = `${f.w}|${f.h}|${f.t}`;
    if (k !== key) {
      key = k;
      kept = make(f);
    }
    return kept;
  };
}

/** each part of the plant study's leaf is a thing of its own material, except its veins: they lie on their tissue as raised
 *  strokes of that thing (one surface, ridged), in the paler colour their own look gives them */
function layers(s: Scene, parts: Make, look: Look, slots = 16, shape?: Shaper, turn?: (f: Frame) => number): void {
  const get = once(parts);
  const veined = (pt: Part): boolean => pt.kind === 'midrib' || pt.kind === 'vein';
  for (let i = 0; i < slots; i++)
    s.add({
      depth: 0,
      material: (f) => {
        const pt = get(f)[i];
        return (pt && !veined(pt) ? look(pt, f) : null) ?? bare;
      },
      drops: (f) => {
        const all = get(f);
        const pt = all[i];
        if (!pt || veined(pt) || !look(pt, f)) return [];
        const drops = stroke(
          pt.path,
          { left: pt.right, right: pt.left },
          { ...(turn ? { orientation: () => turn(f) } : {}), ...(pt.section ? { crossSection: pt.section } : {}) },
        );
        for (let j = i + 1; j < all.length && veined(all[j] as Part); j++) {
          const v = all[j] as Part;
          const m = look(v, f);
          if (!m?.colour) continue;
          const c = mixC(pt.colour, m.colour as Rgb, m.opacity ?? 1);
          for (const d of stroke(v.path, { left: v.right, right: v.left }, { crossSection: 'raised' })) {
            d.colour = c;
            drops.push(d);
          }
        }
        return shape ? shape(drops, pt, f, all) : drops;
      },
    });
}

const veinOf = (pt: Part, extra: Material = {}): Material => ({
  colour: mixC(pt.colour, ink, 0.55),
  merge: 0,
  translucency: 0.05,
  opacity: pt.kind === 'midrib' ? 0.55 : 0.35,
  ...extra,
});
const tissueOf = (pt: Part, extra: Material = {}): Material => ({
  colour: pt.colour,
  merge: 0,
  translucency: pt.through,
  tint: tintOf(pt),
  ...extra,
});

/** the leaf of the grid: from the lower left, bending in the air */
const bigLeaf = (f: Frame): Part[] =>
  leaf(f.w * 0.22, f.h * 0.84 + drift(f), -0.78 + swing(f, 0.02), {
    len: size(f) * 0.8,
    shape: 'oval',
    droop: 0.34 + swing(f, 0.08),
  });
/** the leaf of the build strip */
const strip = (f: Frame): Part[] =>
  leaf(f.w * 0.2, f.h * 0.84 + drift(f), -0.95 + swing(f, 0.02), {
    len: size(f) * 0.78,
    shape: 'oval',
    droop: 0.34 + swing(f, 0.08),
  });

// Every look, on every thing: a leaf
demo('l-plain', (s) =>
  layers(s, bigLeaf, (pt, f) =>
    pt.kind === 'tissue'
      ? { colour: rainbow(f), merge: 0, glow: 0 }
      : { colour: paler(rainbow(f), 0.75), merge: 0, glow: 0, opacity: pt.kind === 'midrib' ? 0.8 : 0.5 },
  ),
);
demo('l-glow', (s) =>
  layers(s, bigLeaf, (pt, f) => {
    const g = 0.2 + 0.7 * breathing(f);
    if (pt.kind === 'tissue') return { colour: rainbow(f), merge: 0, glow: Math.min(1, g * 1.4) };
    return {
      colour: paler(rainbow(f), 0.75),
      merge: 0,
      opacity: pt.kind === 'midrib' ? 0.8 : 0.5,
      glow: g * 0.5,
    };
  }),
);
demo('l-lit', (s) => {
  layers(s, bigLeaf, (pt, f) =>
    pt.kind === 'tissue' ? tissueOf(pt, { colour: rainbow(f), tint: rainbow(f, 0.5) }) : veinOf(pt),
  );
});
demo('l-clear', (s) =>
  layers(s, bigLeaf, (pt, f) =>
    pt.kind === 'tissue'
      ? { colour: rainbow(f), merge: 0, glow: 0, opacity: 0.45 }
      : { colour: paler(rainbow(f), 0.75), merge: 0, glow: 0, opacity: pt.kind === 'midrib' ? 0.8 : 0.5 },
  ),
);
demo('l-gloss', (s) =>
  layers(s, bigLeaf, (pt, f) =>
    pt.kind === 'tissue'
      ? { colour: rainbow(f), merge: 0, glow: 0, sheen: 1 }
      : { colour: paler(rainbow(f), 0.75), merge: 0, glow: 0, opacity: pt.kind === 'midrib' ? 0.8 : 0.5 },
  ),
);
const veinWeight = (pt: Part): number => (pt.kind === 'midrib' ? 0.8 : 0.5);
const veinColour = (f: Frame): Rgb => paler(rainbow(f), 0.75);
/** the leaf's ink, as the mass of one drop of the same real mass: what the drop cell's drop holds, so both part into the same beads */
let inkKey = '';
let inkKept = 0;
export const leafInk = (f: Frame): number => {
  const k = `${f.w}|${f.h}|${f.t}`;
  if (k !== inkKey) {
    inkKey = k;
    inkKept = massOf(bigLeaf(f).flatMap((q) => stroke(q.path, { left: q.right, right: q.left })));
  }
  return inkKept;
};

demo('l-parts', (s) => {
  // Drawn as the plain leaf at rest. As it loosens, every part's merge goes 0 to 1 and the parts, at one depth, run
  // together as one pool, each drop keeping its colour. Then one divide takes all their drops to the five beads, and back.
  const loose = (f: Frame) => Math.min(1, parting(f, leafInk(f)).apart / 0.2);
  const away = (f: Frame) => Math.max(0, (parting(f, leafInk(f)).apart - 0.2) / 0.8);
  layers(
    s,
    bigLeaf,
    (pt, f) =>
      pt.kind === 'tissue'
        ? { colour: rainbow(f), merge: loose(f), glow: 0 }
        : { colour: veinColour(f), merge: loose(f), glow: 0, opacity: veinWeight(pt) },
    16,
    (d, pt, f, parts) => {
      const u = away(f);
      if (u === 0) return d;
      if (pt.kind !== 'tissue') return [];
      const all = parts.flatMap((q) =>
        stroke(q.path, { left: q.right, right: q.left }).map((p) =>
          q.kind === 'tissue' ? { ...p, colour: rainbow(f) } : { ...p, colour: veinColour(f) },
        ),
      );
      return divide(all, beadSpots(f), u, f, 0);
    },
  );
});

// An ensō, step by step
const arc = (f: Frame, share = 1, n = 48): Point[] => {
  const k = size(f) / 160;
  const a0 = (50 * Math.PI) / 180;
  const a1 = (355 * Math.PI) / 180;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + (a1 - a0) * share * (i / n);
    return [(80 + 50 * Math.cos(a)) * k, (80 + 50 * Math.sin(a)) * k];
  });
};
const brush =
  (f: Frame) =>
  (s: number): number =>
    (size(f) / 160) * (0.8 + 5 * Math.sin(Math.PI * s ** 0.6) ** 1.1) * (1 + 0.12 * (f.still ? 0 : swing(f)));
const ensoOf =
  (options = {}) =>
  (f: Frame): Drop[] =>
    stroke(arc(f), brush(f), options);

demo('e1', (s) =>
  s.add({
    material: { colour: hex('#9aa190'), merge: 0 },
    drops: (f) => {
      const k = size(f) / 160;
      const share = f.still ? 1 : 0.8 + 0.2 * breathing(f);
      const p = arc(f, share, 44);
      return [
        ...p.filter((_, i) => i % 2 === 0).map(([x, y]) => drop(x, y, (1.1 * k) ** 2, {})),
        ...[p[0], p[p.length - 1]].map((q) => drop((q as Point)[0], (q as Point)[1], (3.2 * k) ** 2, {})),
      ];
    },
  }),
);
demo('e2', (s) => s.add({ material: { colour: hex('#c9c6b8') }, drops: ensoOf() }));
demo('e3', (s) => s.add({ material: {}, drops: ensoOf(gold) }));
demo('e4', (s) => {
  s.add({ material: (f) => ({ glow: 0.25 + 0.6 * breathing(f) }), drops: ensoOf(gold) });
});
demo('e5', (s) => {
  s.add({
    material: (f) => ({ glow: 0.25 + 0.6 * breathing(f) }),
    drops: (f) => {
      const c: Point = [f.w / 2, f.h / 2];
      return divide(ensoOf(gold)(f), {
        amount: f.still ? 0.5 : 0.62 * breathing(f),
        number: 142,
        radius: (size(f) / 160) * 3.4,
        budget: 40,
        drift: (x, y) => [(c[0] - x) * 0.45, (c[1] - y) * 0.45],
        still: f.still,
      });
    },
  });
});

// A leaf, step by step
demo('b1', (s) =>
  layers(s, strip, (pt) =>
    pt.kind === 'tissue' ? null : { colour: hex('#9aa190'), merge: 0, opacity: pt.kind === 'midrib' ? 0.95 : 0.7 },
  ),
);
demo('b2', (s) =>
  layers(s, strip, (pt) => (pt.kind === 'tissue' ? { colour: hex('#c9c6b8'), merge: 0, opacity: 0.9 } : null)),
);
demo('b3', (s) => layers(s, strip, (pt) => (pt.kind === 'tissue' ? tissueOf(pt, { translucency: 0.7 }) : veinOf(pt))));
demo('b4', (s) => {
  layers(s, strip, (pt) => (pt.kind === 'tissue' ? tissueOf(pt, { translucency: 0.15 }) : veinOf(pt)));
});
demo('b5', (s) => {
  layers(s, strip, (pt) => (pt.kind === 'tissue' ? tissueOf(pt) : veinOf(pt)));
});

// Form: ink, loose drops along a path running together; a plant, crisp leaves swaying in the air
demo('f-ink', (s) =>
  s.add({
    material: (f) => ({ glow: 0.25 + 0.2 * breathing(f) }),
    drops: (f) => {
      const k = f.w / 150;
      const bez = (u: number): Point => {
        const v = 1 - u;
        const x = v ** 3 * 14 + 3 * v * v * u * 40 + 3 * v * u * u * 90 + u ** 3 * 136;
        const y = v ** 3 * 74 + 3 * v * v * u * 30 + 3 * v * u * u * 84 + u ** 3 * 30;
        return [x * k, y * k];
      };
      const radii = [8, 10.5, 7, 9.5, 6.5];
      return radii.map((r, i) => {
        const u = (i + 0.5) / radii.length + (f.still ? 0 : 0.07 * Math.sin(TAU * cycle(f) + i * 1.9));
        const [x, y] = bez(u);
        return drop(x, y, (r * k) ** 2, gold);
      });
    },
  }),
);
demo('f-plant', (s) => {
  const parts = (f: Frame): Part[] => {
    const k = f.w / 150;
    const sway = swing(f, 0.08);
    const stem = spine(75 * k, 98 * k, 74 * k, 8, (u) => -Math.PI / 2 + sway * u + 0.06 * Math.sin(u * 3));
    const out: Part[] = twig(stem, f.w * 0.5, 0.5);
    const arm = (s0: number, side: number, len: number): Pt[] => {
      const p = along(stem, s0);
      return spine(p.x, p.y, len * k, 5, (u) => p.a + side * (0.9 - 0.5 * u) + sway * (0.6 + u));
    };
    const a1 = arm(0.45, 1, 40);
    const a2 = arm(0.28, -1, 34);
    out.push(...twig(a1, f.w * 0.4, 0.5), ...twig(a2, f.w * 0.4, 0.5));
    const tip = (P: Pt[], size1: number, turn: number): Part[] => {
      const e = P[P.length - 1] as Pt;
      return leaf(e.x, e.y, e.a + turn, { len: size1 * k, shape: 'oval', droop: 0.2 });
    };
    out.push(...tip(stem, 30, 0), ...tip(a1, 26, 0.1), ...tip(a2, 24, -0.1));
    return out;
  };
  layers(
    s,
    parts,
    (pt) =>
      pt.kind === 'tissue' ? { colour: pt.colour, merge: 0, translucency: pt.through, tint: tintOf(pt) } : veinOf(pt),
    48,
  );
});

// Back face: the leaf turns over about its midrib with the breath: front, narrowing to 0.12 of its width, its paler
// underside, and back. Every part of it turns: tissue and veins alike.
const turning = (f: Frame): number => Math.PI * Math.min(1, Math.max(0, (breathing(f) - 0.15) / 0.7));
const about = (drops: Drop[], f: Frame, parts: Part[]): Drop[] => {
  const mid = parts.find((q) => q.kind === 'midrib')?.path ?? [];
  const k = narrowing(turning(f));
  return drops.map((d) => {
    let best = 0;
    let far = Number.POSITIVE_INFINITY;
    mid.forEach((m, i) => {
      const r = (m[0] - d.x) ** 2 + (m[1] - d.y) ** 2;
      if (r < far) {
        far = r;
        best = i;
      }
    });
    const a = mid[Math.max(0, best - 1)];
    const b = mid[Math.min(mid.length - 1, best + 1)];
    const q = mid[best];
    if (!a || !b || !q) return d;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const run = (d.x - q[0]) * (u[0] as number) + (d.y - q[1]) * (u[1] as number);
    const x = d.x - q[0] - run * (u[0] as number);
    const y = d.y - q[1] - run * (u[1] as number);
    return { ...d, x: d.x - x * (1 - k), y: d.y - y * (1 - k) };
  });
};
demo('m-backface', (s) => {
  layers(
    s,
    (f) => leaf(f.w * 0.5, f.h * 0.92, -Math.PI / 2, { len: size(f) * 0.84, shape: 'oval', droop: 0.1 }),
    (pt) => (pt.kind === 'tissue' ? tissueOf(pt, { backFace: { colour: C.under } }) : veinOf(pt)),
    16,
    (drops, _pt, f, parts) => about(drops, f, parts),
    turning,
  );
  circling(s);
});
