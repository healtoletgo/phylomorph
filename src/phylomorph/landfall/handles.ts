// Selection, third stage (meta/design/landfall.md, "S3"): a move handle on a part whose position is written as a polar point, and a knot at each written point of a course. Dragging one writes the moved
// literal back into the source text (the source is the only document). This file is pure: it finds the handles from the checked scene and its text, makes the moved text, and draws the glyphs as overlay segments.
import type { Interval } from './form/ast.ts';
import type { Span } from './form/diagnostics.ts';
import { type Form, type Forms, printPolar } from './form/index.ts';
import { COMPASS, lex } from './form/lex.ts';

/** a handle: the part whose `where` it moves, where it stands (language metres: x east, y north), and the literal's span in the source */
export type Handle = {
  path: string;
  kind: 'move' | 'knot';
  x: number;
  y: number;
  span: Pick<Span, 'start' | 'end'>;
  elevation: Interval | null | undefined; // undefined: no third part is written, and none is printed
};

const RAD = Math.PI / 180;

/** the handle of one part, or the reason it has none (shown by the inspector) */
function handleOf(F: Forms, f: Form, path: string, source: string, kind: Handle['kind']): Handle | string {
  if (!F.describe(f).inputs.some((i) => i.name === 'where')) return 'it has no position of its own (no where)';
  const w = F.written(f, 'where');
  if ('none' in w) return `its position is not written as a place here: ${w.none}`;
  if (w.inherited) return 'its position is written in the form it inherits from, so moving it would move every heir';
  if (w.literal !== 'polar') return `its position is written as a ${w.literal}, not a place`;
  const lit = lex(source.slice(w.span.start, w.span.end))[0];
  if (lit?.k !== 'polar')
    throw new Error(`handles: the text at ${path}.where (${w.span.start}..${w.span.end}) is not a polar literal`);
  const { bearing: b, distance: d } = lit;
  if (!b || !d || b.lo !== b.hi || d.lo !== d.hi)
    return 'its position is a range (a region or a line), not a single place';
  return {
    path,
    kind,
    x: d.lo * Math.sin(b.lo * RAD),
    y: d.lo * Math.cos(b.lo * RAD),
    span: { start: w.span.start, end: w.span.end },
    elevation: lit.elevation,
  };
}

/** the handles of a selection: a move handle on the part itself when its position is a written point, else a knot on every part beneath it that has one (whatever its kind); `none` says why there is no handle at all */
export function handlesOf(F: Forms, source: string, path: string): { handles: Handle[]; none?: string } {
  const f = F.find(path);
  if (!f) return { handles: [], none: `${path} is not in the scene` };
  const own = handleOf(F, f, path, source, 'move');
  if (typeof own !== 'string') return { handles: [own] };
  const knots: Handle[] = [];
  F.walk((g, p) => {
    if (!p.startsWith(`${path}.`)) return;
    const h = handleOf(F, g, p, source, 'knot');
    if (typeof h !== 'string') knots.push(h);
  });
  return knots.length ? { handles: knots } : { handles: [], none: own };
}

/** the text of the literal moved by (east, north) metres: planar, so the elevation is kept as written; the bearing is spelled to eight places of a compass step, the distance to the millimetre */
export function moved(h: Handle, east: number, north: number): string {
  const x = h.x + east;
  const y = h.y + north;
  const dist = Math.round(Math.hypot(x, y) * 1000) / 1000;
  const deg = (((Math.atan2(x, y) / RAD) % 360) + 360) % 360;
  const steps = Math.round((deg / 22.5) * 1e8) / 1e8;
  const whole = Math.floor(steps);
  const digits = (steps - whole).toFixed(8).slice(2).replace(/0+$/, '');
  const word = `${COMPASS[whole % 16]}${digits ? `.${digits}` : ''}`;
  const b = lex(`@${word}/1m`)[0];
  if (b?.k !== 'polar' || !b.bearing)
    throw new Error(`handles: could not spell the bearing ${deg}° (${word}) as a compass word`);
  return printPolar({ bearing: b.bearing, distance: { lo: dist, hi: dist }, elevation: h.elevation });
}

/** a handle's size in metres at a distance: 16 pixels at the reference view (`pxRad` radians a pixel) */
const sizeAt = (dist: number, pxRad: number) => Math.max(0.05, 16 * pxRad * dist);
/** where a handle's glyph is centred, in Terrain's world: above the ground at (x, z) by its size, so its stem shows */
export const centreOf = (x: number, ground: number, z: number, pxRad: number): [number, number, number] => [
  x,
  ground + 0.05 + Math.max(1.5, 0.03 * Math.hypot(x, z)) + sizeAt(Math.hypot(x, z), pxRad) * 1.4, // above the pin's post, clear of the grass
  z,
];

/** a handle's glyph as overlay segments (12 floats each) centred at `c`, facing the eye (which is at the origin): a move handle a diamond with a cross, a knot a ring; both on a stem to the ground */
export function glyph(kind: Handle['kind'], c: [number, number, number], ground: number, pxRad: number): number[] {
  const dist = Math.hypot(c[0], c[2]);
  const s = sizeAt(dist, pxRad);
  const tx = dist > 0 ? -c[2] / dist : 1; // across the line of sight, level
  const tz = dist > 0 ? c[0] / dist : 0;
  const P = (a: number, b: number): [number, number, number] => [c[0] + tx * a, c[1] + b, c[2] + tz * a];
  const out: number[] = [];
  const seg = (a: [number, number, number], b: [number, number, number]) =>
    out.push(
      ...a,
      0,
      ...b,
      Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / (8 * pxRad * Math.max(1, dist)), // the dots' phase: 8 pixels a dot, where the glyph is hidden
      1,
      0,
      0,
      0,
    );
  seg([c[0], ground, c[2]], P(0, -s)); // the stem
  if (kind === 'move') {
    const q = [P(s, 0), P(0, s), P(-s, 0), P(0, -s)];
    for (let i = 0; i < 4; i++) seg(q[i] as [number, number, number], q[(i + 1) % 4] as [number, number, number]);
    seg(P(-0.55 * s, 0), P(0.55 * s, 0));
    seg(P(0, -0.55 * s), P(0, 0.55 * s));
  } else {
    const n = 14;
    const r = 0.5 * s;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const b = ((i + 1) / n) * 2 * Math.PI;
      seg(P(r * Math.cos(a), r * Math.sin(a)), P(r * Math.cos(b), r * Math.sin(b)));
    }
  }
  return out;
}
