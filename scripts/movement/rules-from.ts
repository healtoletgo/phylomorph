// Rules made of what was seen: the middle of how people go, for everybody and for the people of each source, and how one move
// differs from another (learn.ts sees the moves and tries the rules).
import { GROUPS, type Part, type Rules, STRAYS, type Way } from './route.ts';
import { HARMONICS, harmonicsIn } from './variation.ts';

/** the times through a move at which it is looked at */
export const LOOKS = 21;
/** What one move of a person's showed. */
export interface Seen {
  person: string;
  source: string;
  seconds: number;
  far: number;
  /** how far each part was on its way at each look; none: it hardly moved */
  order: Partial<Record<Part, number[]>>;
  /** each foot that stepped: when it left and came down, how high its toes went and how far */
  steps: { when: [number, number]; high: number; far: number }[];
  /** how far each part went, degrees or metres, and how far to the side of that by each harmonic, as one deviation of a draw */
  aside: { part: Part; gone: number; each: number[] }[];
  feet: string;
}
export const share = (list: readonly number[], at: number): number => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(at * sorted.length))] ?? NaN;
};
export const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

/** the fewest people who say how their art goes, and not only how they do */
const ART = 6;
/** learn the rules from what was seen: every person counts the same, however much of them there is */
export function rulesFrom(seen: readonly Seen[]): Rules {
  const all = wayFrom(seen);
  // (a source of fewer people than this says how those few go, and not its art)
  const people = new Map<string, Set<string>>();
  for (const { source, person } of seen) people.set(source, (people.get(source) ?? new Set()).add(person));
  const sources = [...people].filter(([, who]) => who.size >= ART).map(([source]) => source);
  return {
    format: 'rules 2',
    ...all,
    sources: Object.fromEntries(
      sources.sort().map((source) => [
        source,
        wayFrom(
          seen.filter((move) => move.source === source),
          all,
        ),
      ]),
    ),
  };
}
/** the fewest moves that say when a part goes, or a foot */
const FEW = 12;
/** What they teach together. Where too few of them show a thing it is as with everybody (`usual`). */
function wayFrom(list: readonly Seen[], usual?: Way): Way {
  const counts = new Map<string, number>();
  for (const { person } of list) counts.set(person, (counts.get(person) ?? 0) + 1);
  // (every source counts the same, and in it every person: no art outweighs another by how many people it had recorded. One of too
  // few people to be an art counts for as many as it has: one person's way of walking is no match for twelve people's)
  const crowd = new Map<string, Set<string>>();
  for (const { source, person } of list) crowd.set(source, (crowd.get(source) ?? new Set()).add(person));
  const weigh = ({ person, source }: Seen): number =>
    1 / (counts.get(person) as number) / Math.max(ART, (crowd.get(source) as Set<string>).size);
  /** the value that so much of the weight is below */
  const middle = (values: readonly (readonly [value: number, weight: number])[], below = 0.5): number => {
    const sorted = [...values].sort((a, b) => a[0] - b[0]);
    let left = sorted.reduce((sum, [, w]) => sum + w, 0) * below;
    for (const [value, w] of sorted) {
      left -= w;
      if (left <= 0) return value;
    }
    throw new Error('Nothing was seen that a rule could be learned from.');
  };
  // time: how it grows with the way, each person beside themself only, as people and arts differ in how fast they go
  const own = new Map<string, { x: number; y: number }>();
  for (const move of list) {
    const sum = own.get(move.person) ?? { x: 0, y: 0 };
    const part = 1 / (counts.get(move.person) as number);
    sum.x += Math.log(move.far / 30) * part;
    sum.y += Math.log(move.seconds) * part;
    own.set(move.person, sum);
  }
  let [sxx, sxy] = [0, 0];
  for (const move of list) {
    const { x, y } = own.get(move.person) as { x: number; y: number };
    const [dx, dy] = [Math.log(move.far / 30) - x, Math.log(move.seconds) - y];
    [sxx, sxy] = [sxx + weigh(move) * dx * dx, sxy + weigh(move) * dx * dy];
  }
  // (one art's moves are too much of a length to say)
  const grows = usual?.time.grows ?? sxy / sxx;
  const one = middle(list.map((move) => [move.seconds / (move.far / 30) ** grows, weigh(move)] as const));
  const paced = (move: Seen): number => move.seconds / (move.far / 30) ** grows;
  const orderIn = (feet: 'still' | 'going') =>
    Object.fromEntries(
      GROUPS.map((part) => {
        const those = list.filter((move) => (move.feet === 'stay+stay') === (feet === 'still') && move.order[part]);
        // (too few to say: then by all of them)
        const having = those.length < FEW ? list.filter((move) => move.order[part]) : those;
        if (having.length < FEW && usual) return [part, usual.order[feet][part]];
        if (having.length < FEW)
          throw new Error(`Only ${having.length} moves show when the ${part} goes. Read more takes.`);
        const curve = Array.from({ length: LOOKS }, (_, i) =>
          middle(having.map((move) => [(move.order[part] as number[])[i] as number, weigh(move)] as const)),
        );
        // (each number leans on those beside it: a middle of few people is rough, and no body moves so)
        for (let pass = 0; pass < 3; pass++)
          curve.splice(
            0,
            LOOKS,
            ...curve.map((x, k) =>
              k && k < LOOKS - 1 ? ((curve[k - 1] as number) + 2 * x + (curve[k + 1] as number)) / 4 : x,
            ),
          );
        const [low, high] = [curve[0] as number, curve.at(-1) as number];
        let most = 0;
        // (a middle of many can step back a little where they differ; no part does)
        return [part, curve.map((x) => (most = Math.max(most, Math.round(((x - low) / (high - low)) * 1e3) / 1e3)))];
      }),
    ) as Record<Part, number[]>;
  const order: Way['order'] = { still: orderIn('still'), going: orderIn('going') };
  const fine = (x: number): number => Math.round(x * 1e3) / 1e3;
  const lone = list.filter((move) => move.steps.length === 1);
  const both = list.filter((move) => move.steps.length === 2);
  const when = (name: 'only' | 'first' | 'second', of: (move: Seen) => Seen['steps'][number]): [number, number] => {
    const moves = name === 'only' ? lone : both;
    if (moves.length < FEW && usual) return usual.step[name];
    return [0, 1].map((k) => fine(middle(moves.map((move) => [of(move).when[k] as number, weigh(move)] as const)))) as [
      number,
      number,
    ];
  };
  const sorted = (move: Seen) => [...move.steps].sort((a, b) => a.when[0] + a.when[1] - b.when[0] - b.when[1]);
  const all = list.flatMap((move) => move.steps.map((step) => [step, weigh(move)] as const));
  return {
    time: { one: fine(one), grows: fine(grows) },
    order,
    step: {
      only: when('only', (move) => move.steps[0] as Seen['steps'][number]),
      first: when('first', (move) => sorted(move)[0] as Seen['steps'][number]),
      second: when('second', (move) => sorted(move)[1] as Seen['steps'][number]),
      high:
        all.length < FEW && usual
          ? usual.step.high
          : ([
              fine(middle(all.map(([step, w]) => [step.high / step.far, w] as const))),
              ...[0.15, 0.85].map((at) =>
                fine(
                  share(
                    all.map(([step]) => step.high),
                    at,
                  ),
                ),
              ),
            ] as [number, number, number]),
    },
    variation: variationFrom(list, order, paced, weigh, middle, usual?.variation),
  };
}
type Middle = (values: readonly (readonly [value: number, weight: number])[], below?: number) => number;
/** the middle size of what is drawn, in deviations */
const USUAL = 0.6745;
/** the first harmonics, which are a person's: a recording's trembling is among the finer ones */
const STEADY = 4;
/** how much the logarithm of a size over so many harmonics differs by the draw alone (half the root of trigamma of 4) */
const DRAW = 0.266;
/** and how one move differs from another */
function variationFrom(
  list: readonly Seen[],
  order: Way['order'],
  paced: (move: Seen) => number,
  weigh: (move: Seen) => number,
  middle: Middle,
  usual?: Way['variation'],
): Way['variation'] {
  const fine = (x: number): number => Math.round(x * 1e4) / 1e4;
  // time: each person beside their own middle, those with moves enough to have one
  const own = new Map<string, Seen[]>();
  for (const move of list) own.set(move.person, [...(own.get(move.person) ?? []), move]);
  const time = [...own.values()]
    .filter((moves) => moves.length >= 8)
    .flatMap((moves) => {
      const theirs = share(moves.map(paced), 0.5);
      return moves.map((move) => [Math.abs(Math.log(paced(move) / theirs)) / USUAL, weigh(move)] as const);
    });
  // timing: how far each part is ahead of where it usually is by then
  const timed = list.map((move) => {
    const curves = order[move.feet === 'stay+stay' ? 'still' : 'going'];
    return Object.fromEntries(
      Object.entries(move.order).map(([part, way]) => [
        part,
        harmonicsIn(way.map((x, i) => x - (curves[part as Part][i] as number))),
      ]),
    ) as Partial<Record<Part, number[]>>;
  });
  const timing = Object.fromEntries(
    GROUPS.map((part) => {
      const sizes = timed.flatMap((by, i) =>
        by[part] ? [[Math.abs(by[part][0] as number) / USUAL, weigh(list[i] as Seen)] as const] : [],
      );
      return [part, sizes.length < FEW && usual ? usual.timing[part] : middle(sizes)];
    }),
  ) as Record<Part, number>;
  // (so much of it is in every part alike: the middle product of two parts of one move, each beside its own size)
  let [both, whole] = [0, 0];
  timed.forEach((by, i) => {
    const sizes = Object.entries(by).map(([part, a]) =>
      Math.max(-2.5, Math.min(2.5, (a[0] as number) / timing[part as Part])),
    );
    const w = weigh(list[i] as Seen);
    sizes.forEach((a, k) => {
      for (const b of sizes.slice(k + 1)) [both, whole] = [both + w * a * b, whole + (w * (a * a + b * b)) / 2];
    });
  });
  // to the side: a line through the middles of the shorter half of the ways and of the longer
  const aside: Way['variation']['aside'] = {};
  for (const part of new Set(['place' as Part, ...STRAYS.map(([name]) => name)])) {
    const all = list.flatMap((move) =>
      move.aside
        .filter((one) => one.part === part)
        .map(({ gone, each }) => ({ gone, first: each[0] as number, w: weigh(move) })),
    );
    if (all.length < FEW && usual?.aside[part]) {
      aside[part] = usual.aside[part];
      continue;
    }
    const half = middle(all.map(({ gone, w }) => [gone, w] as const));
    const [near, far] = [all.filter(({ gone }) => gone <= half), all.filter(({ gone }) => gone > half)].map((some) => [
      middle(some.map(({ gone, w }) => [gone, w] as const)),
      middle(some.map(({ first, w }) => [first, w] as const)),
    ]) as [[number, number], [number, number]];
    const slope = Math.max(0, (far[1] - near[1]) / (far[0] - near[0]));
    aside[part] = { least: fine(Math.max(0, near[1] - slope * near[0])), slope: fine(slope) };
  }
  const [timedBy, asideBy] = [
    timed.flatMap((by, i) =>
      Object.entries(by).map(([part, each]) => {
        const move = list[i] as Seen;
        return { move, part, each, size: timing[part as Part], w: weigh(move) };
      }),
    ),
    list.flatMap((move) =>
      move.aside.flatMap(({ part, gone, each }) => {
        const { least, slope } = aside[part] as { least: number; slope: number };
        const size = least + slope * gone;
        return size > 0 ? [{ move, part, each, size, w: weigh(move) }] : [];
      }),
    ),
  ];
  const harmonics = { timing: ratios(timedBy), aside: ratios(asideBy) };
  // How uneven it is: the size of each joint's stray, over the first harmonics, beside what is usual, as a logarithm. Some of that
  // is only the draw, and is taken off; what is left is of the move, where its joints agree, and else of the joint.
  const sized = new Map<Seen, number[]>();
  for (const { move, each, size } of asideBy) {
    const much = mean(each.slice(0, STEADY).map((x, k) => (x / size / (harmonics.aside[k] as number)) ** 2));
    if (much > 0) sized.set(move, [...(sized.get(move) ?? []), Math.log(much) / 2]);
  }
  const flat = [...sized].flatMap(([move, each]) => each.map((x) => [x, weigh(move)] as const));
  const centre = middle(flat);
  const total = middle(flat.map(([x, w]) => [Math.abs(x - centre) / USUAL, w] as const));
  let [agree, of] = [0, 0];
  for (const [move, each] of sized) {
    const off = each.map((x) => Math.max(-2.5 * total, Math.min(2.5 * total, x - centre)));
    off.forEach((x, k) => {
      for (const y of off.slice(k + 1)) [agree, of] = [agree + weigh(move) * x * y, of + weigh(move)];
    });
  }
  const same = Math.max(0, agree / of);
  const spread = { move: fine(Math.sqrt(same)), part: fine(Math.sqrt(Math.max(0, total ** 2 - DRAW ** 2 - same))) };
  function ratios(some: typeof timedBy): number[] {
    const all = Array.from({ length: HARMONICS }, (_, k) =>
      middle(some.map(({ each, size, w }) => [Math.abs(each[k] as number) / size, w] as const)),
    );
    return all.map((x) => fine(x / (all[0] as number)));
  }
  return {
    time: fine(middle(time)),
    spread,
    timing: Object.fromEntries(GROUPS.map((part) => [part, fine(timing[part])])) as Record<Part, number>,
    shared: fine(Math.max(0, both / whole)),
    aside,
    harmonics,
  };
}
