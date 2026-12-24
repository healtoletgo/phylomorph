// What bears a person in each pose (meta/design/grounded.md). A pose says which parts of the body are on the ground, or
// that it hovers and how high; a pose that says neither cannot be made.

export const LIMB_NAMES = ['foot.L', 'foot.R', 'hand.L', 'hand.R'] as const;
/** the words for what is on the ground: a limb's end (`sole`, `ball`, `instep`, `palm`) or a `knee`, with its side, and
 * the trunk's `seat` and `hips` */
export type Bearer = `${'sole' | 'ball' | 'instep' | 'palm' | 'knee'}.${'L' | 'R'}` | 'seat' | 'hips';
/** hands that lie on a knee, each with the knee it lies on: they go where that knee goes */
export type Hand = 'hand.L' | 'hand.R';
export type Rests = Partial<Record<Hand, 'knee.L' | 'knee.R'>>;
export type Stance = { bears: readonly Bearer[]; rests?: Rests } | { hovers: number };

const both = (word: 'sole' | 'ball' | 'instep' | 'palm' | 'knee'): Bearer[] => [`${word}.L`, `${word}.R`];
const feet = both('sole');
export const STANCES: Readonly<Record<string, Stance>> = {
  standing: { bears: feet },
  reach: { bears: feet },
  fold: { bears: [...feet, ...both('palm')] },
  plank: { bears: [...both('ball'), ...both('palm')] },
  cobra: { bears: [...both('instep'), ...both('palm'), 'hips'] },
  dog: { bears: [...both('ball'), ...both('palm')] },
  tree: { bears: ['sole.L'] },
  warrior: { bears: feet },
  triangle: { bears: feet },
  lotus: { bears: ['seat', ...both('knee')], rests: { 'hand.L': 'knee.L', 'hand.R': 'knee.R' } },
};

export function stanceOf(pose: string): Stance {
  const found = STANCES[pose];
  const write = 'Write { bears: [one part or more] } or { hovers: metres, 0 or more } in bearing.ts.';
  if (!found) throw new Error(`The pose "${pose}" does not say what bears it. ${write}`);
  if ('hovers' in found) {
    if (!(Number.isFinite(found.hovers) && found.hovers >= 0))
      throw new Error(`The pose "${pose}" hovers ${found.hovers} m, which is no height. ${write}`);
  } else if (!found.bears.length) throw new Error(`Nothing bears the pose "${pose}", and it does not hover. ${write}`);
  return found;
}
/** what bears a limb's end or the trunk in a stance: its word, or null */
export function bearerOf(stance: Stance, part: string): Bearer | null {
  if ('hovers' in stance) return null;
  const [kind, side] = part.split('.');
  const words = kind === 'foot' ? ['sole', 'ball', 'instep'] : kind === 'hand' ? ['palm'] : [kind];
  return stance.bears.find((word) => words.some((one) => word === (side ? `${one}.${side}` : one))) ?? null;
}
