// Whether a way jumps, as it is shown: what each rule puts right by itself may throw a limb across, or the whole body up, within a few
// frames. Nothing else that is held against a way sees it, as they look at it 20 times a second (troubles.ts).
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import { less, long, type V } from '../../src/arising/turns.ts';
import { SIDES } from './points.ts';

/** a way is looked at so many times a second, as it is shown */
const FRAMES = 60;
/** the hips of somebody who goes from pose to pose are no faster than this, metres a second */
const HIPS = 2.5;

/** the most that a way jumps, metres a second: how much faster a joint is in one frame than in those beside it, or the hips than hips go */
export function jumping(body: Body): (at: (seconds: number) => Pose, seconds: number) => number {
  const bone = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which a jump is seen by.`);
    return i;
  };
  const root = bone('root');
  const joints = [
    root,
    bone('head'),
    ...SIDES.flatMap((side) => ['lowerarm01', 'wrist', 'lowerleg01', 'foot'].map((name) => bone(`${name}.${side}`))),
  ];
  return (at, seconds) => {
    const count = Math.ceil(seconds * FRAMES);
    const seen = Array.from({ length: count + 1 }, (_, i) => fk(body, at(Math.min(seconds, i / FRAMES))).wp);
    return joints.reduce((most, joint) => {
      const fast = seen
        .slice(1)
        .map((wp, i) => FRAMES * long(less(wp[joint] as V, (seen[i] as readonly V[])[joint] as V)));
      return fast.reduce((worst, one, i) => {
        const beside = Math.max(fast[i - 1] ?? Infinity, fast[i + 1] ?? Infinity);
        return Math.max(worst, one - beside, joint === root ? one - HIPS : 0);
      }, most);
    }, 0);
  };
}
