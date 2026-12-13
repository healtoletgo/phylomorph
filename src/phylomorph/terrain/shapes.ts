// shapes.ts: the three general steps Landfall's forms lower to, in TypeScript (the shaders in land.ts and sector.glsl are these, and a test checks them): `pin` (the land is bent to meet a height at each place),
// `sector` (a plain factor in a compass sector and a radial band) and `trench` (the ground cut down to a level bed along a course). The same arithmetic, so a page, a test or a probe reads what the picture shows.
import type { Vertex } from './course.ts';

export type Pin = { x: number; z: number; height: number; radius: number };
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the land `h` at (x, z) bent to meet each pin's height at its place: the heights are met there exactly (the correction at a place is its pin's own: modified Shepard weights, which grow without bound toward a place and are 0 at the pin's radius), and the correction fades to 0 over the outer half of the nearest pin's radius. `base` is the land before the bend */
export function pinned(pins: readonly Pin[], base: (x: number, z: number) => number, x: number, z: number): number {
  const h = base(x, z);
  let sw = 0;
  let sd = 0;
  let near = 0;
  for (const p of pins) {
    const r = Math.hypot(x - p.x, z - p.z);
    if (r >= p.radius) continue;
    const w = (1 / Math.max(r, 1e-3) - 1 / p.radius) ** 2;
    sw += w;
    sd += w * (p.height - base(p.x, p.z));
    near = Math.max(near, 1 - r / p.radius);
  }
  return sw <= 0 ? h : h + (sd / sw) * smooth(0, 0.5, near);
}

/** the factor of a sector at (x, z): the angle range counter-clockwise (0 along +x, toward +z; equal ends are all the way round), within the distance range from the origin, rising from 0 at its edge to `height` over `edge` metres inside it */
export function sectorFactor(
  s: { distance: readonly [number, number]; angle: readonly [number, number]; edge: number; height: number },
  x: number,
  z: number,
): number {
  const r = Math.hypot(x, z);
  const a = ((((Math.atan2(z, x) * 180) / Math.PI) % 360) + 360) % 360;
  const [from, to] = s.angle;
  let span = (((to - from) % 360) + 360) % 360;
  if (span === 0) span = 360;
  const da = (((a - from) % 360) + 360) % 360;
  const within = da <= span ? Math.min(da, span - da) : -Math.min(da - span, 360 - da);
  const edge = span >= 360 ? 1e9 : ((within * Math.PI) / 180) * r;
  const d = Math.min(edge, r - s.distance[0], s.distance[1] - r);
  return smooth(0, Math.max(s.edge, 1e-3), d) * s.height;
}

/** the height of the ground `h` at (x, z) after a trench along a sampled course (vertices with width, depth and v = [level, radius]): a round channel (its floor, level minus depth, in the middle, the level at the half width), the ground rising from the level there over radius; never raises the ground */
export function trenched(verts: readonly Vertex[], h: number, x: number, z: number): number {
  let best = 1e9;
  let hw = 0;
  let floor = 0;
  let dp = 0;
  let valley = 1;
  for (let i = 1; i < verts.length; i++) {
    const a = verts[i - 1] as Vertex;
    const b = verts[i] as Vertex;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const rx = x - a.x;
    const rz = z - a.z;
    const t = Math.min(1, Math.max(0, (rx * dx + rz * dz) / Math.max(dx * dx + dz * dz, 1e-6)));
    const e = Math.hypot(rx - dx * t, rz - dz * t);
    if (e < best) {
      const av = a.v ?? [0, 1];
      const bv = b.v ?? [0, 1];
      best = e;
      hw = 0.5 * (a.w + (b.w - a.w) * t);
      dp = a.d + (b.d - a.d) * t;
      floor = (av[0] as number) + ((bv[0] as number) - (av[0] as number)) * t - dp;
      valley = (av[1] as number) + ((bv[1] as number) - (av[1] as number)) * t;
    }
  }
  const lv = floor + dp; // the water's level: the bed is a round channel with its water edge at the half width, the bank climbs from the level there to the ground over the radius
  if (best < hw) return Math.min(h, lv - dp * (1 - (best * best) / Math.max(hw * hw, 1e-6)));
  const s = smooth(hw, Math.max(valley, hw + 1e-3), best);
  return Math.min(h, lv + (h - lv) * s);
}
