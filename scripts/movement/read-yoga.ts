// Open Yoga Poses on our body: they are made on the same rig, each bone's turn given in the world (its docs/pose-format.md).
import fs from 'node:fs';
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import { less, plus, type Q, qmul, turnTo, undo, unit, type V } from '../../src/arising/turns.ts';
import { restsAt } from './contacts.ts';
import { onWhat } from './index-poses.ts';
import { kept } from './kept.ts';
import type { Entry } from './library.ts';
import { YOGA_NAMES } from './names.ts';
import { type Points, pointsOf, type Side } from './points.ts';
import { limbsOf, reach, standing } from './reach.ts';
import { moved } from './route.ts';
import { facing } from './shape.ts';
import { YOGA_PAGE } from './sources.ts';
import { told } from './told.ts';

interface Drawn {
  format: string;
  rig: string;
  bones: Partial<Record<string, [w: number, x: number, y: number, z: number]>>;
  /** which way each bone points at rest on the body it was made on */
  restAxes?: Record<string, V>;
  root: { head: V };
}
interface Listed {
  id: string;
  name: string;
  sanskrit?: string;
  category: string;
}
/** those made on a chair or against a wall, which the body has not */
const LEANS = /^(chair-|legs-up-wall)/;
/** no hips are this high over the floor that sit on it, metres */
const SITS = 0.35;
/** the bones that point at the next joint in both rigs; the others end at different places in each, and say nothing */
const POINTS = /^(upperleg|lowerleg|foot|toe|upperarm|lowerarm|wrist|finger|metacarpal)/;
/** theirs is z up and faces -y: ours is y up and faces +z */
const ours = ([x, y, z]: V): V => [x, z, -y];

/** one pose of theirs on our body, facing +z, resting on the floor */
export function drawnOn(body: Body, name: string, drawn: Drawn): Pose {
  if (drawn.format !== 'yoga-pose/1' || drawn.rig !== 'makehuman-default')
    throw new Error(
      `The yoga pose "${name}" is ${drawn.format} on ${drawn.rig}: this reads yoga-pose/1 on makehuman-default.`,
    );
  const { bones, parents } = body.h;
  const at = (list: Float32Array, i: number): V => [list[3 * i], list[3 * i + 1], list[3 * i + 2]] as V;
  const whole: Q[] = [];
  const q = new Float32Array(4 * bones.length);
  bones.forEach((bone, i) => {
    const parent = parents[i] as number;
    const above: Q = parent < 0 ? [0, 0, 0, 1] : (whole[parent] as Q);
    const given = drawn.bones[bone];
    let turn = above;
    if (given) {
      const [w, x, y, z] = given;
      turn = [x, z, -y, w];
      // (where their body's bone points another way at rest than ours, the turn starts from theirs)
      const axis = POINTS.test(bone) ? drawn.restAxes?.[bone] : undefined;
      if (axis) turn = qmul(turn, turnTo(unit(less(at(body.tail, i), at(body.rest, i))), unit(ours(axis))));
    }
    whole.push(turn);
    q.set(qmul(undo(above), turn), 4 * i);
  });
  let pose: Pose = { p: [0, drawn.root.head[2], 0], q };
  pose = moved(body, pose, -facing(body, fk(body, pose)), [0, 0, 0], [0, 0, 0]);
  return { p: [0, pose.p[1] + restsAt(body, pose), 0], q: pose.q };
}
/** words that keep their capital inside a name */
const KEEPS_CAPITAL = /^([IV]+|Bharadvaja|Gheranda|Marichi|Kali|Arani)\b/;
/** A pose's name as the library writes them: in sentence case, without the word "pose", as everything in it is one. */
function named(id: string, name: string): string {
  const own = YOGA_NAMES[id];
  if (own) return own;
  const words = name
    .replace(/ Pose\b/, '')
    .replace(/(Marichi|Child)['’]s/, '$1')
    .replace(/ legged/i, '-legged')
    .split(' ');
  return words
    .map((word, i) => {
      if (KEEPS_CAPITAL.test(word)) return word;
      return i ? word.toLowerCase() : `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`;
    })
    .join(' ');
}
/** what else a pose of theirs is called: the name it has there, and the Sanskrit one */
function alsoCalled(id: string, name: string, sanskrit?: string): string[] {
  if (sanskrit?.includes('://')) {
    process.stderr.write(`index: the yoga pose "${id}" has ${sanskrit} for a Sanskrit name, which is left out\n`);
    return [name];
  }
  return sanskrit ? [name, sanskrit] : [name];
}
/** Poses of theirs with an arm that goes through a leg, by their ids: where its wrist is instead, in metres from the hips. One that is held
 * `asOther` is bent and turned as the other arm is, mirrored (Shawn, 31 December). */
const PUT_RIGHT: Record<string, { side: Side; wrist: V; asOther?: true }[]> = {
  boat: [{ side: 'L', wrist: [0.28, 0.42, 0.14], asOther: true }],
  // (the hands were inside the thighs that they rest on)
  'breath-kapalabhati': [
    { side: 'L', wrist: [0.12, 0.215, 0.34] },
    { side: 'R', wrist: [-0.2, 0.215, 0.33] },
  ],
};
const ARM = /^(clavicle|shoulder|upperarm|lowerarm|wrist|finger|metacarpal)/;
function armsPutRight(body: Body, id: string, pose: Pose): void {
  const limbs = limbsOf(body, standing(body).wp);
  const mirrored = ([x, y, z, w]: Q): Q => [x, -y, -z, w];
  for (const { side, wrist, asOther } of PUT_RIGHT[id] ?? []) {
    const across = side === 'L' ? 'R' : 'L';
    if (asOther)
      body.h.bones.forEach((bone, i) => {
        if (!ARM.test(bone) || !bone.endsWith(`.${side}`)) return;
        const other = body.h.bones.indexOf(`${bone.slice(0, -1)}${across}`);
        if (other < 0)
          throw new Error(`The body has no other side of "${bone}", by which the yoga pose "${id}" is put right.`);
        pose.q.set(mirrored(pose.q.slice(4 * other, 4 * other + 4) as unknown as Q), 4 * i);
      });
    const turn = asOther ? mirrored(fk(body, pose).wq[limbs.hand[across].end] as Q) : null;
    reach(body, pose, limbs.hand[side], plus(pose.p, wrist), turn);
  }
}
/** every pose of theirs that needs nothing but a floor */
export function yogaEntries(body: Body): Entry[] {
  const list = JSON.parse(fs.readFileSync(kept('yoga', 'catalog.json'), 'utf8')) as Listed[];
  return list
    .filter(({ id }) => !LEANS.test(id))
    .flatMap(({ id, name, sanskrit, category }) => {
      const pose = drawnOn(body, id, JSON.parse(fs.readFileSync(kept('yoga', `${id}.json`), 'utf8')) as Drawn);
      armsPutRight(body, id, pose);
      // (one that sits higher than a floor lets it sits on a chair)
      if (id.startsWith('seated-') && pose.p[1] > SITS) return [];
      const turns: Entry['turns'] = {};
      body.h.bones.forEach((bone, i) => {
        const turn = [...pose.q.subarray(4 * i, 4 * i + 4)].map((x) => Math.round(x * 1e4)) as Entry['turns'][string];
        if (turn[0] || turn[1] || turn[2]) turns[bone] = turn;
      });
      const points = pointsOf(body, fk(body, pose)) as Required<Points>;
      const on = onWhat(points, false);
      return {
        ...{
          name: named(id, name),
          synonyms: alsoCalled(id, name, sanskrit).filter((one) => one.toLowerCase() !== named(id, name).toLowerCase()),
          description: told(points, on),
        },
        ...{ on, people: 0, holds: 0, long: 0 },
        seen: ['yoga', category],
        sources: ['yoga'],
        page: `${YOGA_PAGE}/${id}.json`,
        root: pose.p.map((x) => Math.round(x * 1e4) / 1e4) as Entry['root'],
        turns,
      };
    });
}
