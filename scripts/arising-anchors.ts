// What bears a person's weight stays where it is on the ground, all through their moves. The Human Form's routes float
// by up to 3 cm, sink as far, and slide a little on the feet and hands they stand on. Here each moment of the whole
// round of moves is looked at once, on flat ground: what touches it, and what only brushes over it. The page moves the
// body and bends its limbs by what is found (src/arising/anchored.ts), and lays it all over the land (bodies.js).
import { anchored, type Chains, chainsOf, FINE, LIMBS, limbsOf, SHIFTS } from '../src/arising/anchored.ts';
import type { Anchors, movesOf } from '../src/arising/moves.ts';
import { type Body, type Skeleton, skinned } from '../src/phylomorph/body.ts';

/** moments a second */
export const PACE = 20;
/** the parts that can bear weight: the limbs' ends as LIMBS, then the knees and shins, the seat, and the trunk.
 * `soft`: metres its flesh gives under it; `pull`: how much the body goes with it */
const PARTS = [
  ...[0, 1].map(() => ({ soft: 0, pull: 1 })),
  ...[0, 1].map(() => ({ soft: 0.004, pull: 1 })),
  ...[0, 1].map(() => ({ soft: 0.004, pull: 1 })),
  { soft: 0.02, pull: 4 },
  { soft: 0.01, pull: 4 },
];
const [HANDS, SHINS, SEAT, TRUNK] = [2, 4, 6, 7];
/** metres over the lowest: down to the first a part is on the ground, and from the second it is off it */
const NEAR = [0.022, 0.05] as const;
/** metres a second: a part slower than the first over the ground bears weight, faster than the second is lifted */
const GOES = [0.12, 0.3] as const;
/** the moments round one, to soften what begins and ends */
const AROUND = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
/** metres: the routes raise the whole body, and what it stands on, by up to this for a foot that would go under */
const WIDE = 0.25;
const LIFT = 0.025; // metres a part is lifted that goes over the ground
const PATCH = 0.008; // metres over its lowest that a part's sole reaches

const ease = (a: number, b: number, x: number): number => {
  const v = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return v * v * (3 - 2 * v);
};
/** which part each point of a mesh is of, by the joint that carries most of it */
function partsOf(bones: readonly string[], mesh: { skinI: Uint8Array; skinW: Uint8Array }): Uint8Array {
  const of = bones.map((name) => {
    const right = Number(name.endsWith('.R'));
    if (/^(foot|toe)/.test(name)) return right;
    if (/^(wrist|finger|metacarpal)/.test(name)) return HANDS + right;
    if (/^lowerleg/.test(name)) return SHINS + right;
    return /^(upperleg|root|spine05)/.test(name) ? SEAT : TRUNK;
  });
  return Uint8Array.from({ length: mesh.skinI.length / 4 }, (_, v) => {
    const shares = mesh.skinW.subarray(4 * v, 4 * v + 4);
    return of[mesh.skinI[4 * v + shares.indexOf(Math.max(...shares))] as number] as number;
  });
}
const num = (from: Float64Array | undefined, i: number) => from?.[i] as number;
/** a round of numbers, softened over so many moments */
function soften(row: Float64Array, over: number): Float64Array {
  const wide = Math.ceil(3 * over);
  const shares = Array.from({ length: 2 * wide + 1 }, (_, k) => Math.exp(-0.5 * ((k - wide) / over) ** 2));
  const all = shares.reduce((a, b) => a + b);
  const n = row.length;
  return row.map((_, i) => shares.reduce((sum, s, k) => sum + s * (row[(i + k - wide + n) % n] as number), 0) / all);
}
type Moves = ReturnType<typeof movesOf>;
/** the body as it is drawn: its skin and its clothes */
export function drawnOf(body: Body, names: readonly string[]) {
  const layers = [body.skin, body.clothes] as const;
  const fits = [body.fits.skin, body.fits.clothes] as const;
  const parts = layers.map((mesh) => partsOf(body.h.bones, mesh));
  return {
    parts,
    at: (bones: Skeleton, now: { from: number; to: number; amount: number }): Float32Array[] =>
      layers.map((mesh, l) => {
        const [from, to] = [now.from, now.to].map((k) => fits[l]?.get(names[k] as string));
        const fit = from && to ? { from, to, amount: now.amount } : undefined;
        return skinned(mesh, bones, new Float32Array(mesh.pos.length), 0, fit);
      }),
  };
}
interface Seen {
  /** each part's lowest, metres */
  low: Float64Array[];
  /** how far each part's sole goes until the next moment, across and out */
  goes: [Float64Array, Float64Array][];
}
type Moment = ReturnType<Moves['at']>;
/** what the routes do, a moment at a time */
function look(moments: Moment[], drawn: ReturnType<typeof drawnOf>): Seen {
  const count = moments.length;
  const low = PARTS.map(() => new Float64Array(count).fill(Infinity));
  const goes = PARTS.map(() => [new Float64Array(count), new Float64Array(count)] as [Float64Array, Float64Array]);
  const at = (i: number) => {
    const now = moments[i % count] as Moment;
    return drawn.at(now.bones, now);
  };
  // (a pose that is held is looked at once)
  const same = (a: number, b: number) => {
    const [p, q] = [moments[a % count] as Moment, moments[b % count] as Moment];
    return (
      p.from === p.to && q.from === q.to && p.bones.dq.every((x, k) => Math.abs(x - (q.bones.dq[k] as number)) < 1e-6)
    );
  };
  let here = at(0);
  for (let i = 0; i < count; i++) {
    if (i > 0 && same(i - 1, i) && same(i, i + 1)) {
      for (const one of low) one[i] = num(one, i - 1);
      continue;
    }
    const next = at(i + 1);
    const each = (does: (part: number, layer: number, v: number) => void) =>
      drawn.parts.forEach((of, layer) => {
        for (let v = 0; v < of.length; v++) does(of[v] as number, layer, v);
      });
    each((part, l, v) => {
      const y = here[l]?.[3 * v + 1] as number;
      const lows = low[part] as Float64Array;
      if (y < (lows[i] as number)) lows[i] = y;
    });
    const sums = PARTS.map(() => [0, 0, 0] as [number, number, number]);
    each((part, l, v) => {
      const [a, b] = [here[l], next[l]] as [Float32Array, Float32Array];
      if ((a[3 * v + 1] as number) > ((low[part] as Float64Array)[i] as number) + PATCH) return;
      const sum = sums[part] as [number, number, number];
      sum[0] += (b[3 * v] as number) - (a[3 * v] as number);
      sum[1] += (b[3 * v + 2] as number) - (a[3 * v + 2] as number);
      sum[2]++;
    });
    sums.forEach(([x, z, n], part) => {
      for (const [k, sum] of [x, z].entries()) (goes[part]?.[k] as Float64Array)[i] = sum / Math.max(n, 1);
    });
    here = next;
  }
  return { low, goes };
}
/** For each moment, how far the body is moved and each limb's end (SHIFTS numbers, FINE metres to one). */
export function anchorsOf(body: Body, moves: Moves, names: readonly string[]): Anchors {
  const count = Math.round(moves.long * PACE);
  const step = moves.long / count;
  const at = Array.from({ length: count }, (_, i) => moves.at(i * step));
  const { low, goes } = look(at, drawnOf(body, names));
  const row = (of: (i: number) => number) => Float64Array.from({ length: count }, (_, i) => of(i));
  // (a part whose flesh gives counts as higher)
  const over = PARTS.map(({ soft }, p) => row((i) => num(low[p], i) + soft));
  // how far each part is standing rather than going, 0 to 1: always the slowest there, as something must
  const speeds = goes.map(([x, z]) => row((i) => Math.hypot(num(x, i), num(z, i)) / step));
  const slowest = row((i) => {
    const lowest = Math.min(...over.map((one) => num(one, i)));
    return Math.min(...speeds.map((one, p) => num(one, i) + 100 * ease(WIDE / 2, WIDE, num(over[p], i) - lowest)));
  });
  const stands = speeds.map((one) =>
    soften(
      row((i) => 1 - ease(...GOES, num(one, i) - num(slowest, i))),
      1.5,
    ),
  );
  // the body's floor: the lowest of what stands on it (one that goes over it counts as higher)
  const floor = soften(
    row((i) => Math.min(...PARTS.map((_, p) => num(over[p], i) + WIDE * (1 - num(stands[p], i))))),
    1.5,
  );
  const near = PARTS.map((_, p) => row((i) => 1 - ease(...NEAR, num(over[p], i) - num(floor, i))));
  const bears = PARTS.map((_, p) => row((i) => num(near[p], i) * num(stands[p], i)));
  const up = PARTS.map((_, p) =>
    row((i) => {
      const high = num(over[p], i) - num(floor, i);
      // (it is lifted only while something else bears them)
      const others = Math.max(...bears.map((one, q) => (q === p ? 0 : num(one, i))));
      const lifted = LIFT * num(near[p], i) * (1 - num(stands[p], i)) * others;
      const wanted = (1 - num(bears[p], i)) * Math.max(high, lifted);
      return wanted - num(over[p], i);
    }),
  );
  // where a part that bears weight is kept: against all its sole would slide, and let go of as it is lifted
  // (twice round, so that the end meets the beginning)
  const kept = PARTS.map((_, p) => {
    const place = [new Float64Array(count), new Float64Array(count)] as const;
    let now = [0, 0] as [number, number];
    for (let k = 0; k < 3 * count; k++) {
      const i = k % count;
      const share = num(bears[p], i);
      place[0][i] = now[0];
      place[1][i] = now[1];
      const holds = Math.exp((-(1 - share) * step) / 0.12);
      now = [0, 1].map((a) => ((now[a] as number) - share * num(goes[p]?.[a], i)) * holds) as [number, number];
    }
    return place;
  });
  // the body goes with what bears it
  const mean = (of: (p: number, i: number) => number) =>
    soften(
      row((i) => {
        let [sum, all] = [0, 1e-6];
        PARTS.forEach(({ pull }, p) => {
          const share = pull * num(bears[p], i);
          sum += share * of(p, i);
          all += share;
        });
        return sum / all;
      }),
      1.5,
    );
  const whole = [
    mean((p, i) => num(kept[p]?.[0], i)),
    mean((p, i) => num(up[p], i)),
    mean((p, i) => num(kept[p]?.[1], i)),
  ] as const;
  // (and no seat, trunk or shin is left under the ground by it: the limbs' ends are set down by themselves)
  const under = row((i) => Math.max(0, ...over.slice(SHINS).map((one) => -(num(one, i) + num(whole[1], i)))));
  const raised = soften(
    row((i) => Math.max(...AROUND.slice(2, -2).map((k) => num(under, (i + k + count) % count)))),
    1,
  );
  for (let i = 0; i < count; i++) whole[1][i] = num(whole[1], i) + num(raised, i);
  return {
    limbs: limbsOf(body.h.bones),
    count,
    shifts: shiftsOf(
      body,
      at.map((now) => now.bones),
      { count, whole, over, floor, kept, up, bears },
    ),
  };
}
interface Found {
  count: number;
  /** how far the body goes: across, up and out */
  whole: readonly Float64Array[];
  over: Float64Array[];
  floor: Float64Array;
  /** and each part: where on the ground it is kept, and how far up it goes */
  kept: (readonly [Float64Array, Float64Array])[];
  up: Float64Array[];
  bears: Float64Array[];
}
/** The numbers the page has, of what was found. */
function shiftsOf(body: Body, bones: Skeleton[], found: Found): Int16Array {
  const { count, whole, over, floor, kept, up, bears } = found;
  const chains = chainsOf(limbsOf(body.h.bones), body.h.parents);
  const height = (of: Skeleton, joint: number) => of.wp[joint]?.[1] as number;
  /** how much lower the body has to be for every leg that bears it to reach the ground */
  const short = bones.map((now, i) => {
    const [across, high, out] = whole.map((w) => num(w, i)) as [number, number, number];
    const by = [across, high, out, ...LIMBS.flatMap((_, p) => [across, num(up[p], i), out])];
    const moved = anchored(body, chains, now, by);
    const lacks = chains.slice(0, HANDS).map(({ at: [, , foot] }, p) => {
      return num(bears[p], i) * (height(moved, foot) - height(now, foot) - num(up[p], i));
    });
    return Math.max(0, ...lacks);
  });
  const drop = soften(Float64Array.from(short), 1);
  /** each moment's numbers, a leg going with the body as far as `free` says and not kept where it stands */
  const numbers = (i: number, free: (leg: number) => number): number[] => {
    const all = whole.map((w, a) => num(w, i) - (a === 1 ? num(drop, i) : 0));
    const of = LIMBS.map((_, p) => {
      const off = ease(0.05, 0.2, num(over[p], i) - num(floor, i));
      const own = [num(kept[p]?.[0], i), num(up[p], i), num(kept[p]?.[1], i)];
      return own.map((x, a) => x + (a === 1 ? off : Math.max(off, free(p))) * ((all[a] as number) - x));
    });
    // (never in the air: down by what is left under the lowest)
    const least = Math.min(...PARTS.map((_, p) => num(over[p], i) + ((of[p] ?? all)[1] as number)));
    return [all, ...of].flatMap(([x, y, z]) => [x, (y as number) - Math.max(least, 0), z] as number[]);
  };
  // a leg nearly straight along the ground, held by its foot, would bend its knee through it: it goes with the body
  const dips = [0, 1].map((leg) =>
    bones.map((now, i) => {
      const knee = (chains[leg] as Chains[number]).at[1];
      const by = numbers(i, () => 0);
      const goes = height(anchored(body, chains, now, by), knee) - height(now, knee);
      return goes < 0 ? ease(0.004, -0.004, num(over[SHINS + leg], i) + goes) : 0;
    }),
  );
  const loose = dips.map((dip) =>
    soften(
      Float64Array.from(dip, (_, i) => Math.max(...AROUND.map((k) => dip[(i + k + count) % count] as number))),
      2,
    ),
  );
  const shifts = new Int16Array(SHIFTS * count);
  for (let i = 0; i < count; i++)
    numbers(i, (leg) => (leg < HANDS ? num(loose[leg], i) : 0)).forEach((x, k) => {
      const value = Math.round(x / FINE);
      if (Math.abs(value) > 32767)
        throw new Error(`A person would have to be moved ${x.toFixed(2)} m to stay on the ground.`);
      shifts[SHIFTS * i + k] = value;
    });
  return shifts;
}
