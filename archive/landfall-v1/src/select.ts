// Selection (meta/design/landfall.md, "Selection"): what is selected is a form, by its path; what is drawn is read from the form's Space value, never from its prototype. One recursive function gives the
// Space's dimension (`dim`): 0 a pin, 1 a band with posts, 2 a fence, 3 a cage. One function makes overlay geometry from a Space (`overlayOf`), with a case for every kind of Space node; a kind not drawn yet is
// named in `unsupported` for the page to say once. This file knows nothing of GL: its segments are the overlay's (terrain/overlay.ts).
import type { Forms } from './form/index.ts';
import type { SpaceNode } from './form/values.ts';

type Polar = SpaceNode & { kind: 'polar' };

/** the Space's dimension: of a polar literal the bearing and distance that are not a single value and an elevation that is a bounded range, 1 for a course, 3 for a column; a union is its largest part, an intersection its smallest */
export function dim(s: SpaceNode): number {
  switch (s.kind) {
    case 'polar':
      // bearing and distance count unless a single value (a `*` bearing is the full turn, a `*` distance the whole reach); elevation only as a bounded range (`*` is "on the ground")
      return (
        (!s.bearing || s.bearing.lo !== s.bearing.hi ? 1 : 0) +
        (!s.distance || s.distance.lo !== s.distance.hi ? 1 : 0) +
        (s.elevation && s.elevation.lo !== s.elevation.hi ? 1 : 0)
      );
    case 'course':
    case 'riverCourse':
      return 1;
    case 'ellipticColumn': // its footprint (2), or a volume when its centre has a bounded elevation range
      return (
        2 + (s.center.kind === 'polar' && s.center.elevation && s.center.elevation.lo !== s.center.elevation.hi ? 1 : 0)
      );
    case 'union':
      return Math.max(0, ...s.parts.map(dim));
    case 'intersect':
      return s.parts.length ? Math.min(...s.parts.map(dim)) : 0;
    case 'expand':
      return Math.max(2, dim(s.of));
    case 'atDatum':
    case 'filter':
      return dim(s.of);
    case 'sideOf': // a region on one side of a course
    case 'surface':
    case 'channel':
    case 'meanSurface': // a surface: drawn by a shader, not here
      return 2;
  }
}

/** the Space a form is drawn by: its `where`, else its one Space output (undefined: it has none) */
export function spaceOf(F: Forms, path: string): SpaceNode | undefined {
  const f = F.find(path);
  if (!f) return undefined;
  const d = F.describe(f);
  const names = d.inputs.some((i) => i.name === 'where') ? ['where'] : d.outputs;
  for (const n of names) {
    const v = F.get(f, n).value;
    if (v?.t === 'space') return v.s;
  }
  return undefined;
}

/** where things are put: the language's (x east, y north, h in the eye datum) to Terrain's (x, y up, z), by the one function in compile.ts */
export type ToTerrain = (x: number, y: number, h?: number) => { x: number; y?: number | undefined; z: number };
export type Ctx = {
  toTerrain: ToTerrain;
  /** the land's height at Terrain's (x, z) points */
  ground: (points: [number, number][]) => number[];
};

/** a Space's drawn parts before the ground is read: points and lines in Terrain's x, z (metres from the eye) */
type Prim =
  | { kind: 'point'; x: number; z: number; y?: number | undefined }
  | {
      kind: 'line';
      pts: [number, number][];
      closed: boolean;
      fence: boolean;
      /** the line's own heights (Terrain's y, one a point), when its Space has them: it is drawn there, not on the ground */
      ys?: number[] | undefined;
    };

const RAD = Math.PI / 180;
const MAX_SPOKE = 5000; // an unbounded distance is drawn this far

/** the primitives a Space is drawn as, and the kinds it cannot be drawn as yet */
function primitives(s: SpaceNode, ctx: Ctx, unsupported: Set<string>): Prim[] {
  const out: Prim[] = [];
  const no = (what: string) => unsupported.add(what);
  const at: At = (b, d) => {
    const t = ctx.toTerrain(d * Math.sin(b * RAD), d * Math.cos(b * RAD));
    return [t.x, t.z];
  };
  const walk = (n: SpaceNode) => {
    switch (n.kind) {
      case 'polar': {
        const k = dim(n);
        if (k === 0) {
          if (n.bearing && n.distance) {
            const t = ctx.toTerrain(
              n.distance.lo * Math.sin(n.bearing.lo * RAD),
              n.distance.lo * Math.cos(n.bearing.lo * RAD),
              n.elevation && n.elevation.lo === n.elevation.hi ? n.elevation.lo : undefined,
            );
            out.push({ kind: 'point', x: t.x, z: t.z, y: t.y });
          } else no('a polar place with a bearing or distance left as *');
        } else if (k === 1) polarLine(n, out, no, at);
        else if (k === 2) polarRegion(n, out, no, at);
        else no('a polar volume (a cage)');
        break;
      }
      case 'course':
        out.push({
          kind: 'line',
          pts: n.anchors.map((a) => {
            const t = ctx.toTerrain(a.x, a.y);
            return [t.x, t.z];
          }),
          closed: false,
          fence: false,
        });
        break;
      case 'riverCourse': {
        // the river's sections carry the water's level h: the band lies there, not on the trench walls the ground climbs at a bend
        const ts = n.sections.map((a) => ctx.toTerrain(a.x, a.y, a.h));
        out.push({
          kind: 'line',
          pts: ts.map((t) => [t.x, t.z]),
          ys: ts.map((t) => {
            if (t.y === undefined) throw new Error('select: toTerrain gave no height for a river section');
            return t.y;
          }),
          closed: false,
          fence: false,
        });
        break;
      }
      case 'union':
        for (const p of n.parts) walk(p);
        break;
      case 'intersect': {
        // the intersection is drawn by its smallest parts
        const k = dim(n);
        for (const p of n.parts.filter((x) => dim(x) === k)) walk(p);
        break;
      }
      case 'expand':
      case 'atDatum':
        walk(n.of);
        break;
      case 'filter':
        no('a filter (its edge on the ground)');
        break;
      case 'ellipticColumn': {
        if (dim(n) === 3) {
          no('an elliptic column with an elevation range (a cage)');
          break;
        }
        // a column without an elevation range is its footprint, a fence
        const c = n.center.kind === 'polar' && dim(n.center) === 0 ? n.center : undefined;
        if (!c?.bearing || !c.distance) {
          no('an elliptic column whose centre is not a place');
          break;
        }
        const cx = c.distance.lo * Math.sin(c.bearing.lo * RAD);
        const cy = c.distance.lo * Math.cos(c.bearing.lo * RAD);
        const pts = Array.from({ length: 96 }, (_, i): [number, number] => {
          const a = (i / 96) * 2 * Math.PI;
          const t = ctx.toTerrain(cx + n.rx * Math.cos(a), cy + n.ry * Math.sin(a));
          return [t.x, t.z];
        });
        out.push({
          kind: 'line',
          pts,
          closed: true,
          fence: true,
        });
        break;
      }
      case 'sideOf':
        no('the side of a course');
        break;
      case 'surface':
      case 'channel':
      case 'meanSurface':
        no(`a ${n.kind} (drawn by a shader)`);
        break;
    }
  };
  walk(s);
  return out;
}

type At = (bearing: number, distance: number) => [number, number];
/** a polar literal of dimension 1: an arc or circle (a bearing range at one distance), a spoke (a distance range on one bearing) or, with an elevation range, a pin */
function polarLine(n: Polar, out: Prim[], no: (w: string) => void, at: At) {
  const { bearing: b, distance: d } = n;
  if ((!b || b.lo !== b.hi) && d && d.lo === d.hi) {
    const ring = !b;
    out.push({ kind: 'line', pts: arc(b ? b.lo : 0, b ? b.hi : 360, d.lo, at), closed: ring, fence: false });
  } else if (d && d.lo !== d.hi && b && b.lo === b.hi)
    out.push({ kind: 'line', pts: [at(b.lo, d.lo), at(b.lo, d.hi)], closed: false, fence: false });
  else if (b && d && b.lo === b.hi && d.lo === d.hi) {
    const [x, z] = at(b.lo, d.lo);
    out.push({ kind: 'point', x, z });
  } else no('a polar line with an unbounded side');
}

/** a polar literal of dimension 2: a sector (bearings and distances) or a disc (a `*` bearing) as a closed fence; other pairs are not drawn yet */
function polarRegion(n: Polar, out: Prim[], no: (w: string) => void, at: At) {
  const { bearing: b, distance: d } = n;
  if ((b && b.lo === b.hi) || (d && d.lo === d.hi)) return no('a polar region that is not a sector or disc');
  const far = d && Number.isFinite(d.hi) ? d.hi : MAX_SPOKE;
  const near = d ? d.lo : 0;
  if (!b) {
    out.push({ kind: 'line', pts: arc(0, 360, far, at), closed: true, fence: true });
    if (near > 0) out.push({ kind: 'line', pts: arc(0, 360, near, at), closed: true, fence: true });
    return;
  }
  const pts = [...arc(b.lo, b.hi, far, at)];
  if (near > 0) pts.push(...arc(b.lo, b.hi, near, at).reverse());
  else pts.push(at(0, 0));
  out.push({ kind: 'line', pts, closed: true, fence: true });
}

/** points along a bearing range at a distance, a degree or so a step (the range may cross north) */
function arc(from: number, to: number, d: number, at: At): [number, number][] {
  const hi = to < from ? to + 360 : to;
  const n = Math.max(2, Math.ceil((hi - from) / 2));
  return Array.from({ length: n + 1 }, (_, i) => at(from + ((hi - from) * i) / n, d));
}

// ---- the look at a distance: spacing and height of posts, and how dots run, from the distance from the eye (the eye stays put: only the view turns)

export const REF_PX = (40 * RAD) / 900; // radians a pixel at the reference view (40 degrees over 900 px)
/** metres between posts at a distance: about 60 projected pixels apart, at least 3 m */
const spacingAt = (d: number) => Math.max(3, Math.min(600, 60 * REF_PX * d));
/** a post's height: the nominal 0.65 m at 3 m spacing, grown with the spacing */
const heightAt = (d: number) => (0.65 / 3) * spacingAt(d);
/** metres between dots: 8 projected pixels */
const dotPitchAt = (d: number) => Math.max(0.02, 8 * REF_PX * d);

export type Overlay = {
  /** the segments for terrain/overlay.ts (12 floats each) */
  segments: Float32Array;
  /** kinds of Space this selection could not draw */
  unsupported: string[];
};

/** the land's heights for points: as many as asked, or an error (a missing height is never read as 0) */
function groundOf(ctx: Ctx, pts: [number, number][]): number[] {
  if (pts.length === 0) return [];
  const ys = ctx.ground(pts);
  if (ys.length !== pts.length)
    throw new Error(`select: the ground gave ${ys.length} heights for ${pts.length} points`);
  return ys;
}
const at1 = (a: number[], i: number): number => {
  const v = a[i];
  if (v === undefined) throw new Error(`select: no height at point ${i} of ${a.length}`);
  return v;
};

const LIFT = 0.05; // a band lies this far above the ground, so it is not lost in it

/** the geometry that draws a Space: pins, bands with posts, fences; `ground` is read once for everything */
export function overlayOf(s: SpaceNode, ctx: Ctx): Overlay {
  const unsupported = new Set<string>();
  const prims = primitives(s, ctx, unsupported);
  // densify each line so it follows the ground: a step by its distance from the eye
  type Dense = { prim: Prim; pts: [number, number][]; yAbs?: number | undefined; ys?: number[] };
  const dense: Dense[] = prims.map((p) => {
    if (p.kind === 'point') return { prim: p, pts: [[p.x, p.z]], yAbs: p.y };
    const pts: [number, number][] = [];
    const ys: number[] = [];
    const ring = p.closed ? [...p.pts, p.pts[0] as [number, number]] : p.pts;
    let total = 0;
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i] as [number, number];
      const b = ring[i - 1] as [number, number];
      total += Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    for (let i = 0; i + 1 < ring.length; i++) {
      const a = ring[i] as [number, number];
      const b = ring[i + 1] as [number, number];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const near = Math.min(Math.hypot(...a), Math.hypot(...b));
      const step = Math.max(1, Math.min(60, 0.03 * near), total / 1500);
      const k = Math.max(1, Math.ceil(len / step));
      const ya = p.ys?.[i % p.pts.length];
      const yb = p.ys?.[(i + 1) % p.pts.length];
      for (let j = 0; j < k; j++) {
        pts.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
        if (ya !== undefined && yb !== undefined) ys.push(ya + ((yb - ya) * j) / k);
      }
    }
    pts.push(ring[ring.length - 1] as [number, number]);
    if (p.ys) ys.push(p.ys[(ring.length - 1) % p.pts.length] as number);
    return { prim: p, pts, ...(p.ys ? { ys } : {}) };
  });
  const flat = dense.flatMap((d) => d.pts);
  const ys = groundOf(ctx, flat);
  const segs: number[] = [];
  const seg = (a: number[], ua: number, b: number[], ub: number, k = 1, role = 0) =>
    segs.push(
      a[0] as number,
      a[1] as number,
      a[2] as number,
      ua,
      b[0] as number,
      b[1] as number,
      b[2] as number,
      ub,
      k,
      role,
      0,
      0,
    );
  const post = (x: number, y: number, z: number, h: number, pitch: number) => {
    seg([x, y, z], 0.5, [x, y + h, z], 0.5 + h / pitch, 1, 1);
    seg([x, y, z], 0, [x, y + h, z], 0, 1.8, 2); // the cap: at the post's top, however the post is cut
  };
  let at = 0;
  for (const d of dense) {
    const own = ys.slice(at, at + d.pts.length);
    at += d.pts.length;
    if (d.prim.kind === 'point') {
      const [x, z] = d.pts[0] as [number, number];
      const y = (d.yAbs ?? at1(own, 0)) + LIFT;
      const dist = Math.hypot(x, z);
      const h = Math.max(1.5, 0.03 * dist);
      post(x, y, z, h, dotPitchAt(dist));
      continue;
    }
    const p3 = d.pts.map(([x, z], i): [number, number, number] => [x, (d.ys ? at1(d.ys, i) : at1(own, i)) + LIFT, z]);
    let arcLen = 0;
    let u = 0;
    let nextPost = 0;
    for (let i = 0; i + 1 < p3.length; i++) {
      const a = p3[i] as [number, number, number];
      const b = p3[i + 1] as [number, number, number];
      const dist = Math.hypot(a[0], a[2]);
      const ds = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const du = ds / dotPitchAt(dist);
      seg(a, u, b, u + du);
      if (d.prim.fence) {
        const ra = [a[0], a[1] + 0.8 * heightAt(dist), a[2]];
        const rb = [b[0], b[1] + 0.8 * heightAt(Math.hypot(b[0], b[2])), b[2]];
        seg(ra, u, rb, u + du);
      }
      u += du;
      arcLen += Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (arcLen >= nextPost) {
        post(a[0], a[1], a[2], heightAt(dist), dotPitchAt(dist));
        nextPost += spacingAt(dist);
      }
    }
    if (!d.prim.closed) {
      const e = p3[p3.length - 1] as [number, number, number];
      post(e[0], e[1], e[2], heightAt(Math.hypot(e[0], e[2])), dotPitchAt(Math.hypot(e[0], e[2])));
    }
  }
  return { segments: new Float32Array(segs), unsupported: [...unsupported] };
}

// ---- a tap: the part whose drawn overlay or anchor is nearest

export type Cam = { yaw: number; pitch: number; fov: number; eye: [number, number, number]; w: number; h: number };
/** a world point in CSS pixels on the picture, or null behind the eye (the maths of terrain/frame.ts `aim`) */
function project(c: Cam, p: [number, number, number]): [number, number] | null {
  const yaw = c.yaw * RAD;
  const pit = c.pitch * RAD;
  const cp = Math.cos(pit);
  const fwd = [Math.sin(yaw) * cp, Math.sin(pit), -Math.cos(yaw) * cp] as const;
  const right = [Math.cos(yaw), 0, Math.sin(yaw)] as const;
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ] as const;
  const v = [p[0] - c.eye[0], p[1] - c.eye[1], p[2] - c.eye[2]] as const;
  const d = v[0] * fwd[0] + v[1] * fwd[1] + v[2] * fwd[2];
  if (d < 0.05) return null;
  const tn = Math.tan((c.fov * RAD) / 2);
  const x = (v[0] * right[0] + v[1] * right[1] + v[2] * right[2]) / d / (tn * (c.w / c.h));
  const y = (v[0] * up[0] + v[1] * up[1] + v[2] * up[2]) / d / tn;
  return [((x + 1) / 2) * c.w, ((1 - y) / 2) * c.h];
}

/** the direction (Terrain's x, y up, z) of the ray through a point of the picture, in CSS pixels (the inverse of `project`) */
function rayThrough(c: Cam, at: [number, number]): [number, number, number] {
  const yaw = c.yaw * RAD;
  const pit = c.pitch * RAD;
  const cp = Math.cos(pit);
  const fwd = [Math.sin(yaw) * cp, Math.sin(pit), -Math.cos(yaw) * cp] as const;
  const right = [Math.cos(yaw), 0, Math.sin(yaw)] as const;
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ] as const;
  const tn = Math.tan((c.fov * RAD) / 2);
  const x = ((at[0] / c.w) * 2 - 1) * tn * (c.w / c.h);
  const y = (1 - (at[1] / c.h) * 2) * tn;
  return [fwd[0] + right[0] * x + up[0] * y, fwd[1] + right[1] * x + up[1] * y, fwd[2] + right[2] * x + up[2] * y];
}

/** where a pointer's ray meets the ground (Terrain's x, z), by meeting a level plane at the ground's height under the last guess; null when the ray does not go down to it */
export function groundUnder(
  c: Cam,
  at: [number, number],
  ground: (x: number, z: number) => number,
): [number, number] | null {
  const d = rayThrough(c, at);
  let y = ground(c.eye[0], c.eye[2]);
  let hit: [number, number] | null = null;
  for (let i = 0; i < 6; i++) {
    if (d[1] >= -1e-6) return null;
    const t = (y - c.eye[1]) / d[1];
    if (t <= 0) return null;
    hit = [c.eye[0] + d[0] * t, c.eye[2] + d[2] * t];
    y = ground(hit[0], hit[1]);
  }
  return hit;
}

/** the index of the point (Terrain's world) nearest a tap, within `reach` pixels, or -1: the hit-test of a handle */
export function pointNear(c: Cam, points: [number, number, number][], at: [number, number], reach: number): number {
  let best = -1;
  let near = reach;
  points.forEach((p, i) => {
    const q = project(c, p);
    const d = q ? Math.hypot(q[0] - at[0], q[1] - at[1]) : Number.POSITIVE_INFINITY;
    if (d <= near) {
      near = d;
      best = i;
    }
  });
  return best;
}

/** the distance in pixels from a tap to the nearest of a line's pieces on screen (Infinity: none shows) */
export function pixelsFrom(c: Cam, line: [number, number, number][], at: [number, number]): number {
  let best = Number.POSITIVE_INFINITY;
  let prev: [number, number] | null = null;
  for (const p of line) {
    const q = project(c, p);
    if (q) {
      best = Math.min(best, prev ? toSegment(at, prev, q) : Math.hypot(q[0] - at[0], q[1] - at[1]));
      prev = q;
    } else prev = null;
  }
  return best;
}
function toSegment(p: [number, number], a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const t = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
}

/** every part's drawn outline in Terrain's world, coarse (a course's anchors, a sector's corners and arc), for a tap to be matched against; the ground is read once */
export function tapLines(spaces: [string, SpaceNode][], ctx: Ctx): Map<string, [number, number, number][][]> {
  const found = spaces.map(([path, s]): [string, Prim[]] => [path, primitives(s, ctx, new Set<string>())]);
  const xz = found.flatMap(([, ps]) =>
    ps.flatMap((p) => (p.kind === 'point' ? [[p.x, p.z] as [number, number]] : p.pts)),
  );
  const ys = groundOf(ctx, xz);
  let at = 0;
  const out = new Map<string, [number, number, number][][]>();
  for (const [path, ps] of found) {
    const lines: [number, number, number][][] = [];
    for (const p of ps) {
      if (p.kind === 'point') {
        const y = p.y ?? at1(ys, at);
        at++;
        lines.push([
          [p.x, y, p.z],
          [p.x, y + Math.max(1.5, 0.03 * Math.hypot(p.x, p.z)), p.z],
        ]);
      } else {
        const l = p.pts.map(([x, z], i): [number, number, number] => [x, at1(ys, at + i), z]);
        at += p.pts.length;
        lines.push(p.closed ? [...l, l[0] as [number, number, number]] : l);
      }
    }
    if (lines.length) out.set(path, lines);
  }
  return out;
}
