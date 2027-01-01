// The filter of the poses and of the takes: what each is of, told from what its recording says of itself and from what is down.
import { type Body, fk } from '../../../src/arising/body.ts';
import { type Entry, poseOf } from '../library.ts';
import { IN_BETWEEN, PLACED } from '../names.ts';
import { type Points, pointsOf } from '../points.ts';
import { type Traits, traitsOf } from '../traits.ts';
import type { Listed } from './list.ts';
import { element, say } from './messages.ts';

/** what people are doing, by the words their recordings use; the first that fits */
const ACTIVITIES: readonly [practice: string, words: RegExp][] = [
  ['Tai chi', /tai chi/i],
  ['Kung fu', /wushu|kung fu/i],
  [
    'Karate',
    /karate|dachi|tsuki|heian|heiansyodan|empi|bassai|gedanbarai|mawashigeri|oiduki|syutouuke|yokogeri|^front kick$/i,
  ],
  ['Yoga', /yoga|sun salutation|headstand/i],
  ['Dance', /dance/i],
  ['Boxing and kicks', /box|punch|kick|blocks/i],
  ['Talking', /\btalks\b/i],
  ['Signing', /sign language/i],
  [
    'Everyday and exercise',
    /walk|run|jog|jump|hop|stretch|squat|lunge|cartwheel|flip|spin|reach|balance|figure ?8|motorcycle|sit|stand|carry|lift|push|pull|climb|turn|step|exercise|burpee|idle/i,
  ],
];
const BY_SOURCE: Record<string, string> = {
  ...{ umons: 'Tai chi', kyokushin: 'Karate', stances: 'Karate', yoga: 'Yoga' },
};
const activityOf = (source: string, says: string): string =>
  BY_SOURCE[source] ?? ACTIVITIES.find(([, words]) => words.test(says))?.[0] ?? 'Not said';

/** what recordings call an acted feeling, and what it is called here */
const FEELINGS: readonly [feeling: string, words: RegExp][] = [
  ['Happy', /happy|happiness|elated/i],
  ['Sad', /\bsad/i],
  ['Angry', /angry|anger/i],
  ['Afraid', /fear/i],
  ['Disgusted', /disgust/i],
  ['Surprised', /surprise/i],
  ['Contemptuous', /contempt/i],
  ['Neutral', /acted: neutral/i],
];
const feelingsOf = (says: readonly string[]): string[] =>
  FEELINGS.filter(([, words]) => says.some((one) => words.test(one))).map(([feeling]) => feeling);

type Groups<T> = Record<string, (one: T) => readonly string[]>;
const ofPoses = (body: Body): Groups<Entry> => {
  const known = new Map<Entry, Traits>();
  const placed = new Map(Object.entries(PLACED).flatMap(([position, names]) => names.map((name) => [name, position])));
  const traits = (pose: Entry): Traits => {
    const had = known.get(pose);
    if (had) return had;
    const is = traitsOf(pointsOf(body, fk(body, poseOf(body, pose))) as Required<Points>, pose.on);
    known.set(pose, is);
    return is;
  };
  return {
    Position: (pose) => [placed.get(pose.name) ?? traits(pose).position],
    'Arms and hands': (pose) => traits(pose).arms,
    Back: (pose) => traits(pose).back,
    Activity: (pose) => [
      ...new Set(pose.sources.flatMap((source) => pose.seen.map((says) => activityOf(source, says)))),
    ],
    Feeling: (pose) => feelingsOf(pose.seen),
  };
};
const OF_TAKES: Groups<Listed> = {
  Activity: (take) => [activityOf(take.source, `${take.says || take.name}`)],
  Feeling: (take) => feelingsOf([take.says]),
  Source: (take) => [take.source],
};

/** What is picked of each group: anything of a group's picked, and of every group that has any.
 * @param rowOf what stands for one in the list, the same for all that share a row there */
function filterOf<T>(
  all: () => readonly T[],
  groups: Groups<T>,
  changed: () => void,
  rowOf: (one: T) => unknown,
  /** what is left out until its button is pressed, and the button's word */
  rest?: { says: string; is: (one: T) => boolean },
) {
  let withRest = false;
  const leftOut = (one: T): boolean => !withRest && !!rest?.is(one);
  const picked = new Map(Object.keys(groups).map((group) => [group, new Set<string>()]));
  const known = new Map<T, Record<string, readonly string[]>>();
  const of = (one: T): Record<string, readonly string[]> => {
    let is = known.get(one);
    if (!is) {
      is = Object.fromEntries(Object.entries(groups).map(([group, told]) => [group, told(one)]));
      known.set(one, is);
    }
    return is;
  };
  const passes = (one: T, but = ''): boolean =>
    [...picked].every(([group, some]) => group === but || !some.size || of(one)[group]?.some((what) => some.has(what)));
  const clear = (): void => {
    for (const some of picked.values()) some.clear();
    withRest = false;
    changed();
  };
  function restButton(): HTMLElement[] {
    if (!rest) return [];
    const rows = new Set(all().filter(rest.is).map(rowOf));
    if (!rows.size) return [];
    const button = Object.assign(document.createElement('button'), {
      ...{ type: 'button', textContent: `${rest.says} ${rows.size}` },
    });
    button.setAttribute('aria-pressed', String(withRest));
    button.onclick = () => {
      withRest = !withRest;
      changed();
    };
    const set = document.createElement('fieldset');
    set.append(Object.assign(document.createElement('legend'), { textContent: 'Also show' }), button);
    return [set];
  }
  return {
    passes: (one: T) => passes(one),
    leftOut,
    /** all that it is, in words, to be searched */
    saysOf: (one: T): string => Object.values(of(one)).flat().join(' '),
    /** what it is of a group, the first if it is several */
    isOf: (one: T, group: string): string => of(one)[group]?.[0] ?? 'Not said',
    count: () => [...picked.values()].reduce((sum, some) => sum + some.size, withRest ? 1 : 0),
    /** the buttons, each with how many it would show beside what the other groups let through */
    show(box: HTMLElement): void {
      const parts = Object.keys(groups).map((group) => {
        const rows = new Map<string, Set<unknown>>();
        for (const one of all())
          for (const what of of(one)[group] ?? []) {
            const some = rows.get(what) ?? new Set();
            if (passes(one, group) && !leftOut(one)) some.add(rowOf(one));
            rows.set(what, some);
          }
        const counts = [...rows].map(([what, { size }]) => [what, size] as const);
        const set = document.createElement('fieldset');
        set.append(Object.assign(document.createElement('legend'), { textContent: group }));
        const some = picked.get(group) as Set<string>;
        for (const [what, count] of counts.sort((a, b) => b[1] - a[1])) {
          const button = Object.assign(document.createElement('button'), {
            type: 'button',
            textContent: `${what} ${count}`,
          });
          button.setAttribute('aria-pressed', String(some.has(what)));
          button.onclick = () => {
            if (!some.delete(what)) some.add(what);
            changed();
          };
          set.append(button);
        }
        return set;
      });
      const cleared = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Clear' });
      cleared.onclick = clear;
      cleared.disabled = !withRest && [...picked.values()].every((some) => !some.size);
      box.replaceChildren(...restButton(), ...parts, cleared);
    },
  };
}
/** say which names in PLACED and IN_BETWEEN no pose has, as those poses are then not where somebody meant them */
function checkPlaced(poses: readonly Entry[]): void {
  const names = new Set(poses.map((pose) => pose.name));
  const none = [...Object.values(PLACED).flat(), ...IN_BETWEEN].filter((name) => !names.has(name));
  if (none.length) say(`names.ts places or leaves out poses that the library has not: ${none.join(', ')}.`);
}
export function filtering(
  body: Body,
  poses: () => readonly Entry[],
  takes: () => readonly Listed[],
  changed: () => void,
  variantsOf: (pose: Entry) => readonly Entry[],
  /** whether none is left out, as all were picked */
  isWhole: () => boolean,
) {
  checkPlaced(poses());
  const [button, box] = [element('filter'), element('filters')];
  button.onclick = () => {
    box.hidden = !box.hidden;
    button.setAttribute('aria-expanded', String(!box.hidden));
  };
  const filters = {
    poses: filterOf(poses, ofPoses(body), changed, variantsOf, {
      says: 'In-between poses',
      is: ({ name, variantOf }) => !isWhole() && IN_BETWEEN.has(variantOf?.pose ?? name),
    }),
    takes: filterOf(takes, OF_TAKES, changed, (take) => take),
  };
  return {
    poses: filters.poses,
    takes: filters.takes,
    show(kind: keyof typeof filters): void {
      filters[kind].show(box);
      const on = filters[kind].count();
      element('filtered').textContent = on ? ` ${on}` : '';
      button.setAttribute('aria-label', on ? `Filter, ${on} on` : 'Filter');
    },
  };
}
