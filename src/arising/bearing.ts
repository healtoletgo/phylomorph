// What bears a person in each pose (meta/design/grounded.md). A pose says which parts of the body are on the ground, or
// that it hovers and how high; a pose that says neither cannot be made.

export const LIMB_NAMES = ['foot.L', 'foot.R', 'hand.L', 'hand.R'] as const;
/** the words for what is on the ground: a limb's end (`sole`, `ball`, `instep`, `palm`) or a `knee`, with its side, and
 * the trunk's `seat` and `hips` */
export type Word = `${'sole' | 'ball' | 'instep' | 'palm' | 'knee'}.${'L' | 'R'}` | 'seat' | 'hips';
export type Stance = { bears: readonly Word[] } | { hovers: number };

const both = (word: 'sole' | 'ball' | 'instep' | 'palm' | 'knee'): Word[] => [`${word}.L`, `${word}.R`];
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
  lotus: { bears: ['seat', ...both('knee')] },
};

export function stanceOf(pose: string): Stance {
  const found = STANCES[pose];
  if (!found)
    throw new Error(
      `The pose "${pose}" does not say what bears it. Write { bears: [...] } or { hovers: metres } in bearing.ts.`,
    );
  return found;
}
/** what bears a limb's end or the trunk in a stance: its word, or null */
export function bearerOf(stance: Stance, part: string): Word | null {
  if ('hovers' in stance) return null;
  const [kind, side] = part.split('.');
  const words = kind === 'foot' ? ['sole', 'ball', 'instep'] : kind === 'hand' ? ['palm'] : [kind];
  return stance.bears.find((word) => words.some((one) => word === (side ? `${one}.${side}` : one))) ?? null;
}
