// Make library/blendshapes.json from MakeHuman's face pose units, which are turns of the bones that our body has:
//   node scripts/movement/movement.ts fetch webcam && node scripts/movement/face-units.ts
import fs from 'node:fs';
import { type Q, qmul, slerp, undo } from '../../src/arising/turns.ts';
import { placed, readBvh } from './bvh.ts';
import { BLENDSHAPES, type Blendshapes } from './face.ts';
import { kept } from './kept.ts';
import { body } from './rig.ts';

/** each blendshape as pose units, and how much of each. (Of `mouthPress` they have nothing.) */
const MADE: Record<string, Record<string, number>> = {
  browInnerUp: { LeftInnerBrowUp: 1, RightInnerBrowUp: 1 },
  cheekPuff: { CheeksPump: 1 },
  jawForward: { ChinForward: 1 },
  jawLeft: { ChinLeft: 1 },
  jawOpen: { JawDrop: 1 },
  mouthClose: { lowerLipUp: 1 },
  mouthFunnel: { UpperLipForward: 0.5, lowerLipForward: 0.5 },
  mouthLeft: { MouthMoveLeft: 1 },
  mouthPucker: { LipsKiss: 1 },
  mouthRollLower: { lowerLipBackward: 0.7 },
  mouthRollUpper: { UpperLipBackward: 0.7 },
  mouthShrugLower: { lowerLipUp: 0.7 },
  mouthShrugUpper: { UpperLipUp: 0.5 },
};
// (one side's only: the other is its mirror, as MakeHuman's own two sides are not quite)
Object.assign(MADE, {
  browDownLeft: { LeftBrowDown: 1 },
  browOuterUpLeft: { LeftOuterBrowUp: 1 },
  cheekSquintLeft: { LeftCheekUp: 1 },
  eyeBlinkLeft: { LeftUpperLidClosed: 1 },
  eyeLookDownLeft: { LeftEyeDown: 1 },
  eyeLookUpLeft: { LeftEyeUp: 1 },
  eyeLookInLeft: { LeftEyeturnRight: 1 },
  eyeLookOutLeft: { LeftEyeturnLeft: 1 },
  eyeSquintLeft: { LeftLowerLidUp: 1 },
  eyeWideLeft: { LeftUpperLidOpen: 1 },
  mouthDimpleLeft: { MouthLeftPullSide: 0.5 },
  mouthFrownLeft: { MouthLeftPullDown: 1 },
  mouthLowerDownLeft: { lowerLipDown: 0.5 },
  mouthPressLeft: {},
  mouthSmileLeft: { MouthLeftPullUp: 1 },
  mouthStretchLeft: { MouthLeftPullSide: 1 },
  mouthUpperUpLeft: { UpperLipUp: 0.5 },
  noseSneerLeft: { NoseWrinkler: 0.5 },
});

const said = JSON.parse(fs.readFileSync(kept('webcam', 'face-poseunits.json'), 'utf8')) as { framemapping: string[] };
const bvh = readBvh(fs.readFileSync(kept('webcam', 'face-poseunits.bvh'), 'utf8'), 'face-poseunits.bvh');
const NONE: Q = [0, 0, 0, 1];
/** Each of our bones as a pose unit turns it. The file has some that our body has not: what those turn, the next one of ours does. */
function unitOf(name: string): Map<string, Q> {
  const row = bvh.rows[said.framemapping.findIndex((one) => one.trim() === name)];
  if (!row) throw new Error(`MakeHuman has no pose unit "${name}".`);
  const { q } = placed(bvh, row);
  const at = (bone: number): Q => q[bvh.joints.findIndex((joint) => joint.name === body.h.bones[bone])] ?? NONE;
  const out = new Map<string, Q>();
  body.h.bones.forEach((bone, i) => {
    const parent = body.h.parents[i] as number;
    const turn = qmul(undo(parent < 0 ? NONE : at(parent)), at(i));
    if (Math.abs(turn[3]) < 0.99999) out.set(bone, turn);
  });
  return out;
}
/** a turn, and the bone it is of, on the other side */
const mirrored = ([bone, [x, y, z, w]]: [string, Q]): [string, Q] => [
  bone.replace(/\.([LR])$/, (_, side: string) => (side === 'L' ? '.R' : '.L')),
  [x, -y, -z, w],
];
const turns: Blendshapes['turns'] = {};
for (const name of BLENDSHAPES) {
  const units = MADE[name.replace(/Right$/, 'Left')];
  if (!units) throw new Error(`Nothing says how the blendshape "${name}" is made.`);
  const all = new Map<string, Q>();
  for (const [one, share] of Object.entries(units))
    for (const [bone, turn] of unitOf(one)) all.set(bone, qmul(all.get(bone) ?? NONE, slerp(NONE, turn, share)));
  if (all.size)
    turns[name] = Object.fromEntries(
      (name.endsWith('Right') ? [...all].map(mirrored) : [...all]).map(([bone, turn]) => [
        bone,
        turn.map((x) => Math.round(x * 1e4) / 1e4) as Q,
      ]),
    );
}
const made: Blendshapes = {
  source: 'MakeHuman, face pose units: Data Collection AB, Joel Palmius, Jonas Hauquier',
  licence: 'CC0',
  turns,
};
fs.writeFileSync(new URL('library/blendshapes.json', import.meta.url), `${JSON.stringify(made)}\n`);
process.stdout.write(`library/blendshapes.json: ${Object.keys(turns).length} blendshapes\n`);
