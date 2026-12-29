// The filter of the poses and of the takes: what each is of, told from what its recording says of itself and from what is down.
import { type Body, fk } from '../../../src/arising/body.ts';
import { type Entry, poseOf } from '../library.ts';
import { pointsOf } from '../points.ts';
import type { Listed } from './list.ts';
import { element } from './messages.ts';

/** what people practise, by the words their recordings use; the first that fits */
const PRACTICES: readonly [practice: string, words: RegExp][] = [
  ['Tai chi', /tai chi/i],
  ['Kung fu', /wushu|kung fu/i],
  [
    'Karate',
    /karate|dachi|tsuki|heian|heiansyodan|empi|bassai|gedanbarai|mawashigeri|oiduki|syutouuke|yokogeri|^front kick$/i,
  ],
  ['Yoga', /yoga|sun salutation|headstand/i],
  ['Dance', /dance/i],
  ['Boxing and kicks', /box|punch|kick|blocks/i],
  ['Acted feelings', /\bacted\b/i],
  ['Talking', /\btalks\b/i],
  ['Signing', /sign language/i],
  [
    'Exercise and everyday',
    /walk|run|jog|jump|hop|stretch|squat|lunge|cartwheel|flip|spin|reach|balance|figure ?8|motorcycle|sit|stand|carry|lift|push|pull|climb|turn|step|exercise|burpee|idle/i,
  ],
];
const BY_SOURCE: Record<string, string> = {
  ...{ umons: 'Tai chi', kyokushin: 'Karate', stances: 'Karate', yoga: 'Yoga' },
};
const practiceOf = (source: string, says: string): string =>
  BY_SOURCE[source] ?? PRACTICES.find(([, words]) => words.test(says))?.[0] ?? 'Not said';

/** hips nearer the floor than these, metres: the body sits or lies, or it squats or kneels */
const [SITS, SQUATS] = [0.3, 0.62];
/** feet further apart than this, metres, are a wide stance */
const WIDE = 0.37;
function positionOf(body: Body, pose: Entry): string {
  const { on } = pose;
  const high = pose.root[1];
  if (high < SITS) return 'Sitting or lying';
  if (on.includes('hand.') || (!on.includes('foot.') && high > SQUATS)) return 'On the hands or head';
  if (high < SQUATS) return 'Squatting or kneeling';
  if (!(on.includes('foot.L') && on.includes('foot.R'))) return 'On one leg';
  const points = pointsOf(body, fk(body, poseOf(body, pose)));
  const [left, right] = [points['ankle.L'], points['ankle.R']];
  return left && right && Math.hypot(left[0] - right[0], left[2] - right[2]) > WIDE ? 'Wide stance' : 'Standing';
}

type Groups<T> = Record<string, (one: T) => readonly string[]>;
const ofPoses = (body: Body): Groups<Entry> => ({
  Practice: (pose) => [...new Set(pose.sources.flatMap((source) => pose.seen.map((says) => practiceOf(source, says))))],
  Position: (pose) => [positionOf(body, pose)],
});
const OF_TAKES: Groups<Listed> = {
  Practice: (take) => [practiceOf(take.source, `${take.says || take.name}`)],
  Source: (take) => [take.source],
};

/** What is picked of each group: anything of a group's picked, and of every group that has any.
 * @param rowOf what stands for one in the list, the same for all that share a row there */
function filterOf<T>(all: () => readonly T[], groups: Groups<T>, changed: () => void, rowOf: (one: T) => unknown) {
  const picked = new Map(Object.keys(groups).map((group) => [group, new Set<string>()]));
  const known = new Map<T, Record<string, readonly string[]>>();
  const of = (one: T): Record<string, readonly string[]> => {
    let is = known.get(one);
    if (!is) {
      is = Object.fromEntries(Object.entries(groups).map(([group, say]) => [group, say(one)]));
      known.set(one, is);
    }
    return is;
  };
  const passes = (one: T, but = ''): boolean =>
    [...picked].every(([group, some]) => group === but || !some.size || of(one)[group]?.some((what) => some.has(what)));
  const clear = (): void => {
    for (const some of picked.values()) some.clear();
    changed();
  };
  return {
    passes: (one: T) => passes(one),
    /** what it is of a group, the first if it is several */
    isOf: (one: T, group: string): string => of(one)[group]?.[0] ?? 'Not said',
    count: () => [...picked.values()].reduce((sum, some) => sum + some.size, 0),
    /** the buttons, each with how many it would show beside what the other groups let through */
    show(box: HTMLElement): void {
      const parts = Object.keys(groups).map((group) => {
        const rows = new Map<string, Set<unknown>>();
        for (const one of all())
          for (const what of of(one)[group] ?? []) {
            const some = rows.get(what) ?? new Set();
            if (passes(one, group)) some.add(rowOf(one));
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
      cleared.disabled = [...picked.values()].every((some) => !some.size);
      box.replaceChildren(...parts, cleared);
    },
  };
}
export function filtering(
  body: Body,
  poses: () => readonly Entry[],
  takes: () => readonly Listed[],
  changed: () => void,
  variantsOf: (pose: Entry) => readonly Entry[],
) {
  const [button, box] = [element('filter'), element('filters')];
  button.onclick = () => {
    box.hidden = !box.hidden;
    button.setAttribute('aria-expanded', String(!box.hidden));
  };
  const filters = {
    poses: filterOf(poses, ofPoses(body), changed, variantsOf),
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
