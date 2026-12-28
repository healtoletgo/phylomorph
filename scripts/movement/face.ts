// What a face does, on our body: how far each of ARKit's blendshapes is done, made turns of the face's bones (library/blendshapes.json,
// which face-units.ts makes).
import type { Body, Pose } from '../../src/arising/body.ts';
import { type Q, qmul, slerp } from '../../src/arising/turns.ts';

const BOTH = (names: string): string[] => names.split(' ').flatMap((name) => [`${name}Left`, `${name}Right`]);
/** ARKit's names, which MediaPipe's face model gives too; left and right are the person's own */
export const BLENDSHAPES: readonly string[] = [
  ...BOTH('browDown browOuterUp cheekSquint eyeBlink eyeLookDown eyeLookIn eyeLookOut eyeLookUp eyeSquint eyeWide'),
  ...BOTH('mouthDimple mouthFrown mouthLowerDown mouthPress mouthSmile mouthStretch mouthUpperUp noseSneer'),
  ...['browInnerUp', 'cheekPuff', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight', 'mouthClose', 'mouthFunnel'],
  ...[
    'mouthLeft',
    'mouthPucker',
    'mouthRight',
    'mouthRollLower',
    'mouthRollUpper',
    'mouthShrugLower',
    'mouthShrugUpper',
  ],
];
export interface Blendshapes {
  source: string;
  licence: string;
  /** for each blendshape, how each bone it moves is turned when it is fully done */
  turns: Record<string, Record<string, Q>>;
}
/** how far each blendshape is done, 0 to 1; one that is not there is not done */
export type Face = Record<string, number>;

const NONE: Q = [0, 0, 0, 1];
export function facer(body: Body, { turns }: Blendshapes) {
  const does = Object.entries(turns).map(([name, bones]) => ({
    name,
    bones: Object.entries(bones).map(([bone, turn]): [number, Q] => {
      const i = body.h.bones.indexOf(bone);
      if (i < 0) throw new Error(`The body has no bone "${bone}", which the blendshape "${name}" turns.`);
      return [i, turn];
    }),
  }));
  const all = new Set(does.flatMap(({ bones }) => bones.map(([i]) => i)));
  /** the pose with this face; the pose given is not changed */
  return function faced(pose: Pose, face: Face): Pose {
    const q = pose.q.slice();
    for (const i of all) q.set(NONE, 4 * i);
    for (const { name, bones } of does) {
      const share = face[name] ?? 0;
      if (share > 0.005)
        for (const [i, turn] of bones)
          q.set(qmul([...q.subarray(4 * i, 4 * i + 4)] as unknown as Q, slerp(NONE, turn, share)), 4 * i);
    }
    return { p: pose.p, q };
  };
}
