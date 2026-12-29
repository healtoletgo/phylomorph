// What a person would say of a pose at a glance, told from where its points are: how the body is held up, where the arms are, and how
// the back goes.
import { cross, dot, less, long, plus, times, unit, type V } from '../../src/arising/turns.ts';
import type { Points } from './points.ts';

/** how a body is held up, from upright to upside down: the order in which the list has them */
export const POSITIONS = [
  ...(['Standing', 'Wide stance', 'On one leg', 'Squatting', 'Kneeling', 'Sitting', 'Lying'] as const),
  ...(['On all fours', 'Balanced on the hands', 'Upside down'] as const),
] as const;
export type Position = (typeof POSITIONS)[number];
export interface Traits {
  position: Position;
  arms: string[];
  back: string[];
}
/** heights over the floor, metres: hips of one that sits or lies, and of one that squats or kneels; a hand, a knee and
 * a toe that bear */
const [SITS, SQUATS, HAND, KNEE, TOE] = [0.3, 0.62, 0.2, 0.14, 0.07];
/** ankles further apart than this, metres, are a wide stance; and hands this far from the feet are walked out from them */
const [WIDE, OUT] = [0.37, 0.55];
/** degrees from which a back is bent, to a side, or twisted: less is how people just stand */
const [BENT, ASIDE, TWISTS] = [32, 18, 28];
/** as near as this, metres, a hand is at the face or on the hip, and two are together */
const [AT, MEET] = [0.24, 0.16];
const degrees = (x: number): number => (x * 180) / Math.PI;
const half = (a: V, b: V): V => times(plus(a, b), 0.5);
const level = (a: V, b: V): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
type Pair = [left: V, right: V];
const pairs = (points: Required<Points>) => {
  const both = (name: 'hip' | 'shoulder' | 'knee' | 'ankle' | 'toe' | 'wrist' | 'elbow'): Pair => [
    points[`${name}.L`],
    points[`${name}.R`],
  ];
  const [hips, shoulders] = [both('hip'), both('shoulder')];
  const trunk = unit(less(half(...shoulders), half(...hips)));
  const across = less(...shoulders);
  // (the body's own axes: its left, up along its trunk, and ahead)
  const left = unit(less(across, times(trunk, dot(across, trunk))));
  return {
    ...{ hips, shoulders, trunk, left, ahead: cross(left, trunk), head: points.head },
    ...{ knees: both('knee'), ankles: both('ankle'), toes: both('toe'), wrists: both('wrist'), elbows: both('elbow') },
  };
};
type Seen = ReturnType<typeof pairs>;

/** how far the trunk goes back past the line of the thighs, degrees; less than nothing if it is folded towards them */
function archOf({ hips, knees, trunk, left }: Pick<Seen, 'hips' | 'knees' | 'trunk' | 'left'>): number {
  const thigh = unit(less(half(...hips), half(...knees)));
  return degrees(Math.atan2(-dot(cross(thigh, trunk), left), dot(thigh, trunk)));
}
function positionOf(
  { hips, shoulders, trunk, left, ahead, knees, ankles, toes, wrists, elbows }: Seen,
  on: string,
): Position {
  const [hip, chest] = [half(...hips), half(...shoulders)];
  const hands = [...wrists, ...elbows].filter((at) => at[1] < HAND);
  const stands = toes.some((at) => at[1] < TOE);
  // (on its shoulders, its head or its hands, with the legs over it or let down behind)
  if (hip[1] > 0.35 && (chest[1] < 0.2 || (chest[1] < hip[1] - 0.2 && !stands))) return 'Upside down';
  const kneels = knees.some((at) => at[1] < KNEE);
  if (hands.length && !stands && !kneels && hip[1] > 0.2 && trunk[1] < 0.9 && ahead[1] < 0.5)
    return 'Balanced on the hands';
  const folded = -archOf({ hips, knees, trunk, left });
  if (hip[1] < SITS) {
    const front = cross(unit([left[0], 0, left[2]]), [0, 1, 0]);
    const heels = knees.every((knee, i) => knee[1] < KNEE && dot(less(ankles[i as 0 | 1], knee), front) < -0.2);
    const soles = knees.every(
      (knee, i) => toes[i as 0 | 1][1] < TOE && knee[1] > hip[1] && level(ankles[i as 0 | 1], hip) < 0.4,
    );
    if (folded > 60 && heels) return 'Kneeling';
    if (soles && hip[1] > 0.14 && trunk[1] > 0.4) return 'Squatting';
    return folded > 25 && ahead[1] < 0.6 ? 'Sitting' : 'Lying';
  }
  const walked = hands.some((at) => ankles.every((foot) => level(at, foot) > OUT));
  if (trunk[1] < 0.6 && hands.length && (walked || knees.every((at) => at[1] < KNEE))) return 'On all fours';
  if (ahead[1] > 0.6 && hip[1] < SQUATS) return 'Lying';
  if (kneels) return 'Kneeling';
  if (hip[1] < SQUATS) return folded > 40 ? 'Squatting' : 'Wide stance';
  const lifted = Math.abs(ankles[0][1] - ankles[1][1]) > 0.06;
  if (lifted && !(on.includes('foot.L') && on.includes('foot.R'))) return 'On one leg';
  return level(...ankles) > WIDE ? 'Wide stance' : 'Standing';
}
/** each arm by itself, so that a pose can have several */
function armsOf({ hips, shoulders, trunk, left, ahead, head, wrists, elbows }: Seen): string[] {
  const armOf = (i: 0 | 1): string => {
    const [wrist, shoulder, elbow] = [wrists[i], shoulders[i], elbows[i]];
    const outward = i ? -1 : 1;
    const reach = times(less(wrist, shoulder), 1 / (long(less(shoulder, elbow)) + long(less(elbow, wrist))));
    const [out, up, forward] = [dot(reach, left) * outward, dot(reach, trunk), dot(reach, ahead)];
    if (wrist[1] < 0.15) return 'Hands on the floor';
    if (long(less(wrist, head)) < AT) return 'Hands at the face';
    if (up > 0.45) return 'Arms raised';
    if (long(less(wrist, hips[i])) < AT && dot(less(elbow, shoulder), left) * outward > 0.1) return 'Hands on hips';
    if (forward < -0.25) return 'Arms behind';
    if (up < -0.8) return 'Arms down';
    if (out > 0.6) return 'Arms out';
    return forward > 0.55 ? 'Arms forward' : 'Hands in front';
  };
  return [...new Set([...(long(less(...wrists)) < MEET ? ['Hands together'] : []), armOf(0), armOf(1)])];
}
function backOf({ hips, trunk, left, knees }: Seen, position: Position): string[] {
  const back: string[] = [];
  // (one that lies or is upside down is not bent by how it is to the floor)
  const upright = !['Lying', 'Upside down', 'Balanced on the hands', 'On all fours'].includes(position);
  const flat = unit([left[0], 0, left[2]]);
  const forward = degrees(Math.atan2(dot(trunk, cross(flat, [0, 1, 0])), trunk[1]));
  const aside = degrees(Math.asin(Math.min(1, Math.abs(dot(trunk, flat)))));
  const arched = archOf({ hips, knees, trunk, left });
  if (upright && forward > BENT) back.push('Bent forward');
  if ((upright && forward < -ASIDE) || (arched > BENT && arched < 170)) back.push('Bent back');
  if (upright && aside > ASIDE) back.push('Bent sideways');
  const waist = less(...hips);
  const turned = unit(less(waist, times(trunk, dot(waist, trunk))));
  if (degrees(Math.acos(Math.max(-1, Math.min(1, dot(turned, left))))) > TWISTS) back.push('Twisted');
  return back.length ? back : ['Straight'];
}
/** @param on what is down (index-poses.ts) */
export function traitsOf(points: Required<Points>, on: string): Traits {
  const seen = pairs(points);
  const position = positionOf(seen, on);
  return { position, arms: armsOf(seen), back: backOf(seen, position) };
}
