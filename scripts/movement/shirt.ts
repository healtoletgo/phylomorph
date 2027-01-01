// The shirt over a shoulder, which bones alone pull out of shape: it is relaxed after it has been moved, and the folds it has at rest are
// put back on (“delta mush”: Mancewicz and others, 2014). And which of the skin it covers, so that none of that shows through it.
import type { Body } from '../../src/arising/body.ts';
import { cross, ease, less, plus, unit, type V } from '../../src/arising/turns.ts';

/** how often each point goes half way to the middle of those beside it */
const PASSES = 14;
/** from the shoulder's joint: whole as near as the first of these, metres, and none from the second */
const ABOUT = [0.13, 0.24] as const;
/** the shirt lies this near to the skin under it, metres */
const LIES = 0.008;

const at = (list: ArrayLike<number>, i: number): V => [0, 1, 2].map((k) => list[3 * i + k] as number) as V;
/** each edge of some triangles, by how many of them have it: one, at the rim */
function edgesOf(tri: Uint16Array): Map<number, number> {
  const out = new Map<number, number>();
  for (let t = 0; t < tri.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [tri[t + k] as number, tri[t + ((k + 1) % 3)] as number];
      const edge = Math.min(a, b) * 65536 + Math.max(a, b);
      out.set(edge, (out.get(edge) ?? 0) + 1);
    }
  return out;
}
/** the points at the rims */
function rimOf(edges: Map<number, number>): Set<number> {
  const out = new Set<number>();
  for (const [edge, many] of edges) if (many === 1) out.add(Math.floor(edge / 65536)).add(edge % 65536);
  return out;
}

/** for each point of the clothes the point of the skin it lies on, or -1; no skin point is given twice */
function skinUnder(body: Body): Int32Array {
  const { clothes, skin } = body;
  const taken = new Uint8Array(skin.pos.length / 3);
  // (only what is in the cells beside it is near enough: to ask every point of every other takes most of half a second)
  const cellOf = (x: number): number => Math.floor(x / LIES) + 512;
  const keyOf = (x: number, y: number, z: number): number => (x * 1024 + y) * 1024 + z;
  const cells = new Map<number, number[]>();
  for (let j = 0; j < taken.length; j++) {
    const key = keyOf(...(at(skin.pos, j).map(cellOf) as V));
    const cell = cells.get(key);
    if (cell) cell.push(j);
    else cells.set(key, [j]);
  }
  const beside = (i: number): number[] => {
    const [x, y, z] = at(clothes.pos, i).map(cellOf) as V;
    const out: number[] = [];
    for (let k = 0; k < 27; k++)
      out.push(
        ...(cells.get(keyOf(x + (k % 3) - 1, y + (Math.floor(k / 3) % 3) - 1, z + Math.floor(k / 9) - 1)) ?? []),
      );
    return out;
  };
  return Int32Array.from({ length: clothes.pos.length / 3 }, (_, i) => {
    let [best, least] = [-1, LIES * LIES];
    for (const j of beside(i)) {
      if (taken[j]) continue;
      let far = 0;
      for (let k = 0; k < 3; k++) far += ((clothes.pos[3 * i + k] as number) - (skin.pos[3 * j + k] as number)) ** 2;
      if (far < least || (far === least && j < best)) [best, least] = [j, far];
    }
    if (best >= 0) taken[best] = 1;
    return best;
  });
}

/** Relax the shirt about both shoulders, in place, after it is skinned. */
export function relaxer(body: Body): (moved: Float32Array, skin: Float32Array) => void {
  const { pos } = body.clothes;
  const edges = edgesOf(body.clothTriangles);
  const rim = rimOf(edges);
  const beside: number[][] = Array.from({ length: pos.length / 3 }, () => []);
  for (const [edge, many] of edges) {
    const [a, b] = [Math.floor(edge / 65536), edge % 65536];
    // (a hem goes along itself: what is on its one side would draw it in)
    if (!rim.has(a) || many === 1) beside[a]?.push(b);
    if (!rim.has(b) || many === 1) beside[b]?.push(a);
  }
  const joint = (name: string): V => at(body.rest, body.h.bones.indexOf(name));
  const shoulders = [joint('upperarm01.L'), joint('upperarm01.R')];
  const much = beside.map((_, i) => {
    const p = at(pos, i);
    return 1 - ease(ABOUT[0], ABOUT[1], Math.min(...shoulders.map((shoulder) => Math.hypot(...less(p, shoulder)))));
  });
  // (only these are worked on: the rest of the shirt is as its bones have it)
  const those = much.flatMap((x, i) => (x > 0 ? [i] : []));
  const list = Int32Array.from(those);
  const starts = new Int32Array(those.length + 1);
  those.forEach((i, n) => {
    starts[n + 1] = (starts[n] as number) + (beside[i] as number[]).length;
  });
  const near = Int32Array.from(those.flatMap((i) => beside[i] as number[]));
  let [now, next] = [new Float32Array(pos.length), new Float32Array(pos.length)];
  const relaxed = (moved: Float32Array): Float32Array => {
    now.set(moved);
    next.set(moved);
    for (let pass = 0; pass < PASSES; pass++) {
      for (let n = 0; n < list.length; n++) {
        const [from, to] = [starts[n] as number, starts[n + 1] as number];
        let [x, y, z] = [0, 0, 0];
        for (let e = from; e < to; e++) {
          const j = 3 * (near[e] as number);
          x += now[j] as number;
          y += now[j + 1] as number;
          z += now[j + 2] as number;
        }
        const i = 3 * (list[n] as number);
        const share = 0.5 / (to - from);
        next[i] = 0.5 * (now[i] as number) + share * x;
        next[i + 1] = 0.5 * (now[i + 1] as number) + share * y;
        next[i + 2] = 0.5 * (now[i + 2] as number) + share * z;
      }
      [now, next] = [next, now];
    }
    return now;
  };
  /** three ways square to each other at a point: off the cloth, and along it */
  const frame = (P: Float32Array, i: number): [V, V, V] => {
    const o = at(P, i);
    let off: V = [0, 0, 0];
    for (const [a, b] of fans[i] as [number, number][]) off = plus(off, cross(less(at(P, a), o), less(at(P, b), o)));
    const up = unit(off);
    const side = unit(cross(up, less(at(P, beside[i]?.[0] as number), o)));
    return [up, side, cross(side, up)];
  };
  const fans: [number, number][][] = beside.map(() => []);
  const tri = body.clothTriangles;
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t] as number, tri[t + 1] as number, tri[t + 2] as number];
    fans[a]?.push([b, c]);
    fans[b]?.push([c, a]);
    fans[c]?.push([a, b]);
  }
  const still = relaxed(Float32Array.from(pos));
  const folds = new Map(
    those.map((i) => {
      const fold = less(at(pos, i), at(still, i));
      return [i, frame(still, i).map((way) => fold[0] * way[0] + fold[1] * way[1] + fold[2] * way[2]) as V] as const;
    }),
  );
  // (the skin under it goes with it, so that a sleeve's hem still lies on the arm)
  const lain = skinUnder(body);
  return (moved, skin) => {
    const smooth = relaxed(moved);
    for (const i of those) {
      const ways = frame(smooth, i);
      const fold = folds.get(i) as V;
      const by = much[i] as number;
      const under = lain[i] as number;
      for (let k = 0; k < 3; k++) {
        const to =
          (smooth[3 * i + k] as number) +
          ways.reduce((sum, way, w) => sum + (way[k] as number) * (fold[w] as number), 0);
        const goes = (to - (moved[3 * i + k] as number)) * by;
        moved[3 * i + k] = (moved[3 * i + k] as number) + goes;
        if (under >= 0) skin[3 * under + k] = (skin[3 * under + k] as number) + goes;
      }
    }
  };
}

/** The skin's triangles without those that lie wholly under the clothes, away from their rims. */
export function uncovered(body: Body): Uint16Array {
  const { skin, triangles } = body;
  const rim = rimOf(edgesOf(body.clothTriangles));
  const under = new Uint8Array(skin.pos.length / 3);
  skinUnder(body).forEach((j, i) => {
    if (j >= 0 && !rim.has(i)) under[j] = 1;
  });
  const out: number[] = [];
  for (let t = 0; t < triangles.length; t += 3) {
    const three = [...triangles.subarray(t, t + 3)];
    if (!three.every((i) => under[i])) out.push(...three);
  }
  return Uint16Array.from(out);
}
