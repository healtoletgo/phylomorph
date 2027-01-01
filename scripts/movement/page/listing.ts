// The list at the left: the poses or the takes, as far as the search and the filter let them through.
import type { Body } from '../../../src/arising/body.ts';
import type { Entry } from '../library.ts';
import { filtering } from './filter.ts';
import { type Listed, pickRandom, showList, showPoses } from './list.ts';
import { element } from './messages.ts';

/** @param takes those there are, or null while they are on their way
 * @param here the pose or the take that the body is in, if it is in any */
export function listing(
  body: Body,
  /** those there are to pick from, and whether they are a pack's, which has no variants */
  { poses, pack }: { poses: () => readonly Entry[]; pack: () => string | null },
  allVariantsOf: (pose: Entry) => readonly Entry[],
  takes: () => readonly Listed[] | null,
  here: () => { pose: Entry | null; take: Listed | null },
  go: (pose: Entry) => void,
  play: (take: Listed) => void,
) {
  const variantsOf = (pose: Entry): readonly Entry[] => (pack() ? [pose] : allVariantsOf(pose));
  const [list, search, count] = [element('list'), element<HTMLInputElement>('search'), element('count')];
  let kind: 'poses' | 'takes' = 'poses';
  const show = (): void => {
    filters.show(kind);
    const now = here();
    count.textContent =
      kind === 'poses'
        ? showPoses(list, poses(), variantsOf, search.value, filters.poses, now.pose, go)
        : showList(list, takes(), search.value, filters.takes.passes, now.take, play);
  };
  const filters = filtering(body, poses, () => takes() ?? [], show, variantsOf);
  search.oninput = show;
  element('random').onclick = () => pickRandom(list);
  return {
    show,
    /** scroll to the one that the body is in, if the list has it */
    reveal: (): void => list.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' }),
    of(one: typeof kind): void {
      kind = one;
      show();
    },
  };
}
