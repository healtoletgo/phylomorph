// The populations of flowers and of grass on the ground's map: how whole each is at every point of the terrain's grid, the flowers'
// four and then the grasses'. The scene's own are
// worked out when it is compiled (ground-cover.ts), and again with those a line adds, by a worker (flower-beds.ts).
import type { Bed } from '../language/eval.ts';
import { evalField, type Node, standsWhere } from '../language/field.ts';
import { BEDS_MOST, shareOf, TUFTS } from './beds.ts';
import { Mistake } from './mistake.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { columns, du, r0, rings } from './radial.js';

export interface Sown {
  beds: (Pick<Bed, 'name' | 'where' | 'from' | 'spacing' | 'edge'> & { grass?: unknown })[];
  heights: Float32Array;
  /** ground-cover.ts's: four shares a point, the grass first and the rushes third */
  map: Uint8Array;
  /** where the ground is steeper it is rock, radians */
  rockAt: number;
}
/** Where each population grows. One that shows none, or more than there are tufts for, is a mistake: a flower stands by a tuft and
 * a grass takes its place, so each sort has all the tufts to itself. */
export function bedsMap({ beds, heights, map, rockAt }: Sown): Uint8Array<ArrayBuffer> {
  const wide = rings + 1;
  const out = new Uint8Array(beds.length ? 2 * wide * columns * BEDS_MOST : 0);
  if (!beds.length) return out;
  const fields = beds.map((one) => standsWhere(one.where));
  const shares = beds.map(shareOf);
  /** where each is kept at the first point: after the others of its sort, the grasses past all the flowers */
  const slots = beds.map((one, k) => {
    const before = beds.slice(0, k).filter((other) => Boolean(other.grass) === Boolean(one.grass)).length;
    return one.grass ? wide * columns * BEDS_MOST + before : before;
  });
  const grown = beds.map(() => 0);
  const height = (i: number, j: number): number => heights[i * columns + ((j + columns) % columns)] as number;
  for (let i = 0; i < wide; i++) {
    const r = r0 * Math.expm1(i * du);
    const step = (r + r0) * du;
    for (let j = 0; j < columns; j++) {
      const [x, z] = [r * Math.cos(j * du), r * Math.sin(j * du)];
      const at = (j * wide + i) * BEDS_MOST;
      const all: [number, number] = [0, 0];
      for (const [k, { from, edge, grass: ofGrass }] of beds.entries()) {
        const inside = evalField(fields[k] as Node, [x - from.x, z - from.z]);
        const whole = inside > 0 ? Math.min(1, edge > 0 ? inside / edge : 1) : 0;
        if (whole === 0) continue;
        out[at + (slots[k] as number)] = Math.round(255 * whole);
        all[ofGrass ? 1 : 0] += whole * (shares[k] as number);
        // (as the page has it: none on rock, nor a flower among the rushes)
        const out_ = (height(Math.min(i + 1, rings), j) - height(Math.max(i - 1, 0), j)) / (2 * step);
        const round = (height(i, j + 1) - height(i, j - 1)) / Math.max(2 * r * du, 1e-6);
        if (i === 0 || Math.atan(Math.hypot(out_, round)) > rockAt || (map[at + 2] as number) > 12) continue;
        const grass = (map[at] as number) / 255;
        grown[k] = (grown[k] as number) + whole * (shares[k] as number) * grass * TUFTS * r * du * step;
      }
      for (const [sort, asked] of all.entries()) {
        if (asked <= 1.001) continue;
        const here = beds.filter(
          (one, k) => Boolean(one.grass) === (sort === 1) && (out[at + (slots[k] as number)] as number) > 0,
        );
        const names = here.map((one) => one.name).join(' and ');
        const [east, bearing] = [Math.hypot(x, z), ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360];
        throw new Mistake(
          `${names} ask for ${(asked * TUFTS).toFixed(0)} ${sort ? 'tufts' : 'flowers'} a square metre at ` +
            `@${bearing.toFixed(0)}°/${east.toFixed(0)}m, and the grass has ${TUFTS} tufts there. ` +
            'Move one, make its where narrower, or give them a wider spacing.',
        );
      }
    }
  }
  for (const [k, { name }] of beds.entries())
    if ((grown[k] as number) < 1)
      throw new Mistake(
        `${name}: none of it would grow. Its where meets no grass (or is narrower than the ground's map can hold), ` +
          'or its spacing is too wide for its size. Move it onto the meadow, widen its where, or write a smaller spacing.',
      );
  return out;
}
