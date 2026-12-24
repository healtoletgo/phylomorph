// What is within a person, for the leaf that shows it (src/arising/within.js): the Human Form's skeleton, its fourteen
// meridians and its seven major chakras (docs/human-form: CC BY-SA 4.0, credited in About), at rest, each place with
// the joints that carry it, so that they move as the person does (src/arising/bodies.js). The page asks for
// within.bin when it is first shown.
import { readFileSync } from 'node:fs';
import { type Body, type BoneFile, type Bones, loadBones } from '../src/phylomorph/body.ts';
import { facings } from './arising-people.ts';

/** bytes a corner of a bone (its place, its facing, its joint), and numbers a length of a line (two ends with how far
 * along the line each is, which colour it has, how long the whole line is, and each end's four joints
 * and their shares) */
export const BONE = 20;
export const LENGTH = 14;

export interface Within {
  /** runs of within.bin: corners, indices (each counted from the start of its own kind), lengths of line */
  corners: [number, number];
  indices: [number, number];
  lines: [number, number];
  chakras: { colour: number; petals: number; at: number[]; joints: number[]; shares: number[] }[];
}
type Corner = { tri: number; b: number[] };
type Address = string | Corner;
type Place = Address | { between: [Address, Address]; t: number };
/** a place of the body at rest, and how much of it each joint carries */
interface Spot {
  at: number[];
  by: Map<number, number>;
}
/** so much of each of some places */
function mixed(parts: readonly (readonly [Spot, number])[]): Spot {
  const by = new Map<number, number>();
  for (const [spot, share] of parts) for (const [joint, w] of spot.by) by.set(joint, (by.get(joint) ?? 0) + w * share);
  return {
    at: [0, 1, 2].map((k) => parts.reduce((sum, [spot, share]) => sum + share * (spot.at[k] as number), 0)),
    by,
  };
}
/** the four joints that carry the most of a place, and their shares of 255 */
function carried({ by }: Spot): { joints: number[]; shares: number[] } {
  const four = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const all = four.reduce((sum, [, w]) => sum + w, 0);
  const at = (i: number) => four[i] ?? [0, 0];
  return {
    joints: [0, 1, 2, 3].map((i) => at(i)[0]),
    shares: [0, 1, 2, 3].map((i) => Math.round((255 * at(i)[1]) / all)),
  };
}

const read = (name: string) => JSON.parse(readFileSync(`docs/human-form/${name}.json`, 'utf8'));
/** the chakras' colours, as within.js draws them */
const COLOURS = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
/** the five elements' colours, by which the tradition sorts the meridians; the two of the middle line have none */
const ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'];

export async function within(bodies: readonly Body[]): Promise<{ runs: Within[]; bin: Uint8Array }> {
  const file: BoneFile = read('bones');
  const { meridians } = read('acupoints') as {
    meridians: {
      name: string;
      element: string | null;
      points: { code: string; at: Record<string, Corner> }[];
      paths: { at: Corner[] }[];
    }[];
  };
  const { chakras } = read('chakras') as {
    chakras: { name: string; group: string; colour: string; petals: number; at: { M?: Place } }[];
  };
  const points = new Map(meridians.flatMap((m) => m.points.map((p) => [p.code, p.at] as const)));
  const parts: { corners: ArrayBuffer[]; indices: Uint16Array[]; lines: Uint8Array[] } = {
    ...{ corners: [], indices: [], lines: [] },
  };
  const counts = { corners: 0, indices: 0, lines: 0 };
  const runs: Within[] = [];
  for (const from of bodies) {
    const bones: Bones = await loadBones(from, file);
    const facing = facings(bones.pos, bones.tri);
    const many = bones.pos.length / 3;
    const data = new DataView(new ArrayBuffer(many * BONE));
    for (let v = 0; v < many; v++) {
      for (let k = 0; k < 3; k++) {
        data.setFloat32(v * BONE + 4 * k, bones.pos[3 * v + k] as number, true);
        data.setInt8(v * BONE + 12 + k, Math.round(127 * (facing[3 * v + k] as number)));
      }
      data.setUint32(v * BONE + 16, bones.skinI[4 * v] as number, true);
    }
    const { skin } = from;
    const corner = (v: number): Spot => ({
      at: [0, 1, 2].map((k) => skin.pos[3 * v + k] as number),
      by: new Map([0, 1, 2, 3].map((k) => [skin.skinI[4 * v + k] as number, (skin.skinW[4 * v + k] as number) / 255])),
    });
    const spot = ({ tri, b }: Corner): Spot =>
      mixed(b.map((w, c) => [corner(from.triangles[3 * tri + c] as number), w] as const));
    const place = (one: Place): Spot => {
      if (typeof one === 'string') {
        const code: string = one;
        const middle = points.get(code)?.['M'];
        if (!middle) throw new Error(`chakras.json: no point ${code} on the body's middle line in acupoints.json.`);
        return spot(middle);
      }
      if ('tri' in one) return spot(one);
      const [a, b] = one.between.map(place) as [Spot, Spot];
      return mixed([
        [a, 1 - one.t],
        [b, one.t],
      ]);
    };
    const lengths = meridians.flatMap(({ name, element, paths }) =>
      paths.flatMap((path) => {
        const line = path.at.map(spot);
        const along = [0];
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1]?.at, line[i]?.at] as [number[], number[]];
          along.push((along[i - 1] as number) + Math.hypot(...a.map((x, k) => x - (b[k] as number))));
        }
        // (the two of the middle line have no element)
        const colour = element === null ? -1 : ELEMENTS.indexOf(element);
        if (element !== null && colour < 0)
          throw new Error(
            `acupoints.json: the ${name} meridian's element is ${element}. Use one of ${ELEMENTS.join(', ')}.`,
          );
        const words = line.map((one) => {
          const { joints, shares } = carried(one);
          return new Float32Array(Uint8Array.from([...joints, ...shares]).buffer);
        });
        return line
          .slice(1)
          .map((b, i) =>
            Float32Array.from([
              ...[...(line[i] as Spot).at, along[i] as number, ...b.at, along[i + 1] as number],
              ...[colour, along.at(-1) as number, 0, 0, 0, 0],
            ]),
          )
          .map((one, i) => {
            // (as bytes: some are no number, and would not be kept as one)
            const bytes = new Uint8Array(one.buffer);
            bytes.set(new Uint8Array((words[i] as Float32Array).buffer), 40);
            bytes.set(new Uint8Array((words[i + 1] as Float32Array).buffer), 48);
            return bytes;
          });
      }),
    );
    runs.push({
      corners: [counts.corners, many],
      indices: [counts.indices, bones.tri.length],
      lines: [counts.lines, lengths.length],
      chakras: chakras
        .filter(({ group }) => group === 'major')
        .map(({ name, colour, petals, at: { M } }) => {
          if (!M) throw new Error(`chakras.json: ${name} has no place on the middle line.`);
          if (!COLOURS.includes(colour))
            throw new Error(`chakras.json: ${name} is ${colour}. Use one of ${COLOURS.join(', ')}.`);
          const on = place(M);
          return {
            colour: COLOURS.indexOf(colour),
            petals,
            at: on.at.map((x) => Math.round(1e4 * x) / 1e4),
            ...carried(on),
          };
        }),
    });
    counts.corners += many;
    counts.indices += bones.tri.length;
    counts.lines += lengths.length;
    parts.corners.push(data.buffer);
    parts.indices.push(bones.tri);
    parts.lines.push(...lengths);
  }
  if (runs.some((one) => one.chakras.length !== 7))
    throw new Error('chakras.json: within.js draws seven major chakras, and the file has another number of them.');
  // (the triangles are padded to a whole number of fours)
  const pad = counts.indices % 2 ? [new Uint16Array(1)] : [];
  const pieces = [...parts.corners.map((one) => new Uint8Array(one)), ...parts.lines, ...parts.indices, ...pad];
  const bin = new Uint8Array(pieces.reduce((sum, one) => sum + one.byteLength, 0));
  let to = 0;
  for (const one of pieces) {
    bin.set(new Uint8Array(one.buffer, one.byteOffset, one.byteLength), to);
    to += one.byteLength;
  }
  return { runs, bin };
}
