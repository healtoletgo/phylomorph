// What is within a person, for the leaf that shows it (src/arising/within.js): the Human Form's skeleton, its fourteen
// meridians and its seven major chakras (docs/human-form: CC BY-SA 4.0, credited in About), posed as the person is, in
// metres from their own place on the ground (east, up, north). The page asks for within.bin when it is first shown.
import { readFileSync } from 'node:fs';
import { type Body, type BoneFile, type Bones, fk, loadBones, poseOf, skinned } from '../src/phylomorph/body.ts';
import { facings, type Person, turned } from './arising-people.ts';

/** bytes a corner of a bone (its place, then its facing), and numbers a length of a line (two ends with how far
 * along the line each is, which colour it has, and how long the whole line is) */
export const BONE = 16;
export const LENGTH = 10;

/** a person as they were laid out: their body at their age, their skin's places, and what was taken from every place to
 * stand them on the ground */
export interface Stood {
  person: Person;
  from: Body;
  skin: Float32Array;
  ends: number[];
}
export interface Within {
  /** runs of within.bin: corners, indices (each counted from the start of its own kind), lengths of line */
  corners: [number, number];
  indices: [number, number];
  lines: [number, number];
  chakras: { colour: number; petals: number; at: number[] }[];
}
type Corner = { tri: number; b: number[] };
type Address = string | Corner;
type Place = Address | { between: [Address, Address]; t: number };

const read = (name: string) => JSON.parse(readFileSync(`docs/human-form/${name}.json`, 'utf8'));
/** the chakras' colours, as within.js draws them */
const COLOURS = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
/** the five elements' colours, by which the tradition sorts the meridians; the two of the middle line have none */
const ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'];

export async function within(stood: readonly Stood[]): Promise<{ runs: Within[]; bin: Uint8Array }> {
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
  const parts: { corners: ArrayBuffer[]; indices: Uint16Array[]; lines: Float32Array[] } = {
    ...{ corners: [], indices: [], lines: [] },
  };
  const counts = { corners: 0, indices: 0, lines: 0 };
  const runs: Within[] = [];
  for (const { person, from, skin, ends } of stood) {
    const bones: Bones = await loadBones(from, file);
    const pose = fk(from, poseOf(from, { kind: 'pose', key: person.pose }, 0));
    const at = turned(skinned(bones, pose, new Float32Array(bones.pos.length)), person.facing);
    for (let i = 0; i < at.length; i++) at[i] = (at[i] as number) - (ends[i % 3] as number);
    const facing = facings(at, bones.tri);
    const data = new DataView(new ArrayBuffer((at.length / 3) * BONE));
    for (let v = 0; v < at.length / 3; v++)
      for (let k = 0; k < 3; k++) {
        data.setFloat32(v * BONE + 4 * k, at[3 * v + k] as number, true);
        data.setInt8(v * BONE + 12 + k, Math.round(127 * (facing[3 * v + k] as number)));
      }

    const spot = ({ tri, b }: Corner): number[] =>
      [0, 1, 2].map((k) =>
        b.reduce((sum, w, c) => sum + w * (skin[3 * (from.triangles[3 * tri + c] as number) + k] as number), 0),
      );
    const place = (one: Place): number[] => {
      if (typeof one === 'string') {
        const code: string = one;
        const middle = points.get(code)?.['M'];
        if (!middle) throw new Error(`chakras.json: no point ${code} on the body's middle line in acupoints.json.`);
        return spot(middle);
      }
      if ('tri' in one) return spot(one);
      const [a, b] = one.between.map(place) as [number[], number[]];
      return a.map((x, k) => x + ((b[k] as number) - x) * one.t);
    };
    const lengths = meridians.flatMap(({ name, element, paths }) =>
      paths.flatMap((path) => {
        const line = path.at.map(spot);
        const along = [0];
        for (let i = 1; i < line.length; i++) {
          const [a, b] = [line[i - 1], line[i]] as [number[], number[]];
          along.push((along[i - 1] as number) + Math.hypot(...a.map((x, k) => x - (b[k] as number))));
        }
        // (the two of the middle line have no element)
        const colour = element === null ? -1 : ELEMENTS.indexOf(element);
        if (element !== null && colour < 0)
          throw new Error(
            `acupoints.json: the ${name} meridian's element is ${element}. Use one of ${ELEMENTS.join(', ')}.`,
          );
        return line
          .slice(1)
          .flatMap((b, i) => [
            ...[...(line[i] as number[]), along[i] as number, ...b, along[i + 1] as number],
            ...[colour, along.at(-1) as number],
          ]);
      }),
    );
    runs.push({
      corners: [counts.corners, at.length / 3],
      indices: [counts.indices, bones.tri.length],
      lines: [counts.lines, lengths.length / LENGTH],
      chakras: chakras
        .filter(({ group }) => group === 'major')
        .map(({ name, colour, petals, at: { M } }) => {
          if (!M) throw new Error(`chakras.json: ${name} has no place on the middle line.`);
          if (!COLOURS.includes(colour))
            throw new Error(`chakras.json: ${name} is ${colour}. Use one of ${COLOURS.join(', ')}.`);
          return { colour: COLOURS.indexOf(colour), petals, at: place(M).map((x) => Math.round(1e4 * x) / 1e4) };
        }),
    });
    counts.corners += at.length / 3;
    counts.indices += bones.tri.length;
    counts.lines += lengths.length / LENGTH;
    parts.corners.push(data.buffer);
    parts.indices.push(bones.tri);
    parts.lines.push(Float32Array.from(lengths));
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
