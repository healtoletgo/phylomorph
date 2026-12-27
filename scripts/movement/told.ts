// A pose told in plain words, from where its points are: what it stands on, how the trunk is, and where each hand is.
import { less, long, type V } from '../../src/arising/turns.ts';
import { middle, type Points, SIDES, type Side } from './points.ts';

const SAYS: Record<Side, string> = { L: 'left', R: 'right' };
const angle = (a: V, b: V, c: V): number => {
  const [p, q] = [less(a, b), less(c, b)];
  const near = (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (long(p) * long(q) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, near))) * 180) / Math.PI;
};
/** @param points a whole body's, facing +z, with the floor at 0
 * @param on what is down (index-poses.ts) */
export function told(points: Required<Points>, on: string): string {
  const [hips, chest] = [middle(points, 'hip'), middle(points, 'shoulder')] as [V, V];
  const leg = long(less(points['hip.L'], points['knee.L'])) + long(less(points['knee.L'], points['ankle.L']));
  const trunk = less(chest, hips);
  const tilt = (Math.acos(trunk[1] / long(trunk)) * 180) / Math.PI;
  const feet = SIDES.filter((side) => on.includes(`foot.${side}`));
  const bends = SIDES.map(
    (side) => 180 - angle(points[`hip.${side}`], points[`knee.${side}`], points[`ankle.${side}`]),
  );
  const knees = SIDES.filter((side) => points[`knee.${side}`][1] < 0.14 * leg);
  const apart = less(points['ankle.L'], points['ankle.R']);
  const out: string[] = [];
  if (tilt > 115) out.push('upside down');
  else if (hips[1] < 0.3 * leg) out.push(tilt > 55 ? 'lying' : knees.length ? 'kneeling low' : 'sitting');
  else if (on.includes('hand.') && feet.length) out.push('on hands and feet');
  else if (knees.length) out.push(knees.length === 2 ? 'kneeling' : `on the ${SAYS[knees[0] as Side]} knee`);
  else if (feet.length === 1) {
    const free = feet[0] === 'L' ? 'R' : 'L';
    const high = points[`knee.${free}`][1] > hips[1] - 0.12 * leg;
    out.push(`on the ${SAYS[feet[0] as Side]} leg${high ? ', other knee high' : ''}`);
  } else if (!feet.length) out.push('feet off the floor');
  else if (Math.min(...bends) > 75) out.push('squatting');
  else if (Math.hypot(apart[0], apart[2]) < 0.45 * leg)
    out.push(Math.min(...bends) > 30 ? 'standing, knees bent' : 'standing');
  else if (Math.abs(apart[2]) > Math.abs(apart[0])) {
    const front = apart[2] > 0 ? 'L' : 'R';
    out.push(`${SAYS[front]} foot ahead${Math.max(...bends) > 40 ? ', knee bent' : ''}`);
  } else out.push(Math.min(...bends) > 30 ? 'wide stance, knees bent' : 'wide stance');
  if (tilt > 30 && tilt <= 115 && !out[0]?.startsWith('lying')) {
    const side = Math.abs(trunk[0]) > Math.abs(trunk[2]);
    out.push(side ? `leaning ${trunk[0] > 0 ? 'left' : 'right'}` : trunk[2] > 0 ? 'bent forward' : 'bent back');
  }
  if (on.includes('hands together')) out.push('hands together');
  const hands = SIDES.map((side) => {
    const reach = less(points[`wrist.${side}`], points[`shoulder.${side}`]);
    const arm =
      long(less(points[`shoulder.${side}`], points[`elbow.${side}`])) +
      long(less(points[`elbow.${side}`], points[`wrist.${side}`]));
    const [x, y, z] = [((side === 'L' ? 1 : -1) * reach[0]) / arm, reach[1] / arm, reach[2] / arm];
    if (y > 0.5) return 'up';
    if (y < -0.8) return 'down';
    if (long([x, y, z]) < 0.6) return 'close';
    if (z > 0.55) return 'ahead';
    if (x > 0.55) return 'out';
    if (z < -0.4) return 'behind';
    return 'low';
  });
  if (hands[0] === hands[1]) out.push(`both hands ${hands[0]}`);
  else out.push(`left hand ${hands[0]}, right hand ${hands[1]}`);
  return out.join(', ');
}
