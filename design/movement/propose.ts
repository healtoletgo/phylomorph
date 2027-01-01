// Checks that the proposed packs (packs.ts) hold together, counts what they would take, and draws each pose as a small figure: node design/movement/propose.ts writes packs-graph.json, which the page at /poses/ shows.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type Entry, poseOf } from '../../scripts/movement/library.ts';
import { everyPack, everyPose, wholePacks } from '../../scripts/movement/library-files.ts';
import { IN_BETWEEN } from '../../scripts/movement/names.ts';
import { pointsOf } from '../../scripts/movement/points.ts';
import { body } from '../../scripts/movement/rig.ts';
import { fk } from '../../src/arising/body.ts';
import type { V } from '../../src/arising/turns.ts';
import { PROPOSED, type Proposed } from './packs.ts';

/** no pose is further than so many moves from Core */
const DEEPEST = 3;
/** what Kimodo takes to make one move, three seeds of it, seconds */
const MAKES = 12;

export interface Graph {
  /** the name, its figure as lines of x and y in hundredths of its square, and its head as a circle */
  poses: { name: string; figure: number[][]; head: [number, number, number] }[];
  packs: {
    name: string;
    says: string;
    requires: string[];
    /** by place among the poses */
    poses: number[];
    joins: number[];
    /** both ways each, but for Core's own that go one way; `extra` is one beside the tree */
    links: { from: number; to: number; oneWay?: true; extra?: true }[];
    /** the most moves from Core to one of its poses */
    deep: number;
    kilobytes: number;
    minutes: number;
  }[];
  /** moves from one pose to another, over all pairs */
  moves: { usual: number; most: number };
}

const entries = everyPose();
const core = everyPack().find(({ name }) => name === 'Core');
if (!core) throw new Error('There is no pack Core for the others to hang from.');
const placeOf = new Map(entries.map((entry, i) => [entry.name, i]));
/** the poses of a pack, and those that it hangs from */
const posesOf = ({ tree }: Proposed): string[] => tree.flatMap(([, to]) => to);
const joinsOf = (one: Proposed): string[] => [
  ...new Set([...one.tree.map(([from]) => from), ...one.more.flat()].filter((name) => !posesOf(one).includes(name))),
];
const named = [...core.poses, ...PROPOSED.flatMap(posesOf)];
const problems = [
  ...named.filter((name) => !placeOf.has(name)).map((name) => `the library has no pose "${name}"`),
  ...named.filter((name, i) => named.indexOf(name) !== i).map((name) => `"${name}" is placed twice`),
  ...entries
    .filter((one) => !one.variantOf && !IN_BETWEEN.has(one.name) && !named.includes(one.name))
    .map(({ name }) => `"${name}" is in no pack`),
  ...PROPOSED.flatMap((one) => {
    const reached = [...core.poses, ...PROPOSED.filter(({ name }) => one.requires.includes(name)).flatMap(posesOf)];
    return joinsOf(one)
      .filter((pose) => !reached.includes(pose))
      .map((pose) => `${one.name} hangs from "${pose}", which it does not require`);
  }),
];
if (problems.length) throw new Error(`The proposed packs do not hold together:\n${problems.join('\n')}`);

const entryOf = (name: string): Entry => entries[placeOf.get(name) as number] as Entry;
const at = (name: string): number => named.indexOf(name);

const LIMBS = [
  ['ankle.R', 'knee.R', 'hip.R'],
  ['ankle.L', 'knee.L', 'hip.L'],
  ['wrist.R', 'elbow.R', 'shoulder.R'],
  ['wrist.L', 'elbow.L', 'shoulder.L'],
  ['ankle.R', 'toe.R'],
  ['ankle.L', 'toe.L'],
  ['shoulder.L', 'shoulder.R', 'hip.R', 'hip.L', 'shoulder.L'],
] as const;
/** a figure fills so much of its square of a hundred, and is no larger than so many to a metre */
const [FILLS, LARGEST] = [78, 72];
/** a pose as seen from its front and side, a little from above */
function drawn(name: string): Graph['poses'][number] {
  const sk = fk(body, poseOf(body, entryOf(name)));
  const points = pointsOf(body, sk) as Record<string, V>;
  const [yaw, pitch] = [0.75, 0.2];
  const flat = (p: V): [number, number] => [
    Math.cos(yaw) * p[0] - Math.sin(yaw) * p[2],
    -(Math.cos(pitch) * p[1] - Math.sin(pitch) * (Math.sin(yaw) * p[0] + Math.cos(yaw) * p[2])),
  ];
  const lines = LIMBS.map((limb) => limb.map((joint) => flat(points[joint] as V)));
  const [neck, top] = [flat(points['neck'] as V), flat(points['head'] as V)];
  const head: [number, number] = [neck[0] + 1.25 * (top[0] - neck[0]), neck[1] + 1.25 * (top[1] - neck[1])];
  const all = [...lines.flat(), [head[0], head[1] - 0.1], [head[0], head[1] + 0.1]] as [number, number][];
  const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(LARGEST, FILLS / Math.max(x1 - x0, y1 - y0));
  const put = ([x, y]: [number, number]): [number, number] => [
    Math.round(50 + (x - (x0 + x1) / 2) * scale),
    Math.round(50 + (y - (y0 + y1) / 2) * scale),
  ];
  return {
    name,
    figure: lines.map((line) => line.flatMap(put)),
    head: [...put(head), Math.round(0.11 * scale)],
  };
}

// (what a pose and a move take to send is as in Core, with Kimodo's moves alone)
const own = wholePacks().find(({ name }) => name === 'Core') ?? { links: [] };
const zipped = (one: unknown): number => gzipSync(JSON.stringify(one)).length / 1000;
const perMove = zipped(own.links.map((link) => link.ways.filter((way) => 'model' in way))) / own.links.length;
const perPose =
  zipped(core.poses.map((name) => ({ name, root: entryOf(name).root, turns: entryOf(name).turns }))) /
  core.poses.length;

type Link = Graph['packs'][number]['links'][number];
const coreGoes = new Set(core.links.map(([a, b]) => `${at(a)},${at(b)}`));
const coreLinks = core.links
  .map(([a, b]): Link => ({ from: at(a), to: at(b) }))
  .filter(({ from, to }) => from < to || !coreGoes.has(`${to},${from}`))
  .map((link): Link => (coreGoes.has(`${link.to},${link.from}`) ? link : { ...link, oneWay: true }));
const near = named.map((): Set<number> => new Set());
const join = ({ from, to, oneWay }: Link): void => {
  near[from]?.add(to);
  if (!oneWay) near[to]?.add(from);
};
coreLinks.forEach(join);
const packed = PROPOSED.map((one) => ({
  one: { ...one, poses: posesOf(one), joins: joinsOf(one) },
  out: [
    ...one.tree.flatMap(([from, some]) => some.map((to): Link => ({ from: at(from), to: at(to) }))),
    ...one.more.map(([from, to]): Link => ({ from: at(from), to: at(to), extra: true })),
  ],
}));
for (const { out } of packed) out.forEach(join);
const movesFrom = (starts: readonly number[]): number[] => {
  const far = named.map(() => Infinity);
  let now = [...starts];
  for (const start of starts) far[start] = 0;
  for (let n = 1; now.length; n++) {
    const next = now.flatMap((a) => [...(near[a] as Set<number>)]).filter((b) => far[b] === Infinity);
    for (const b of next) far[b] = n;
    now = [...new Set(next)];
  }
  return far;
};
const fromCore = movesFrom(core.poses.map(at));
const lost = named.filter((_, i) => (fromCore[i] as number) > DEEPEST);
if (lost.length) throw new Error(`These are more than ${DEEPEST} moves from Core: ${lost.join(', ')}.`);
const between = named.flatMap((_, a) => movesFrom([a]).filter((_far, b) => b !== a));
const packOf = (
  one: { name: string; says: string; requires?: readonly string[]; poses: readonly string[]; joins: readonly string[] },
  out: Link[],
  sent: number,
  toMake: number,
): Graph['packs'][number] => ({
  ...{ name: one.name, says: one.says, requires: [...(one.requires ?? [])] },
  ...{ poses: one.poses.map(at), joins: one.joins.map(at) },
  links: out,
  deep: Math.max(...one.poses.map((name) => fromCore[at(name)] as number)),
  kilobytes: Math.round(perPose * one.poses.length + perMove * sent),
  minutes: Math.round((toMake * MAKES) / 60),
});
const graph: Graph = {
  poses: named.map(drawn),
  packs: [
    packOf(
      { ...core, says: 'The poses that all the others are got to by.', joins: [] },
      coreLinks,
      core.links.length,
      0,
    ),
    ...packed.map(({ one, out }) => packOf(one, out, 2 * out.length, 2 * out.length)),
  ],
  moves: {
    usual: Math.round((between.reduce((sum, far) => sum + far, 0) / between.length) * 10) / 10,
    most: between.reduce((most, far) => Math.max(most, far), 0),
  },
};
fs.writeFileSync(new URL('packs-graph.json', import.meta.url), `${JSON.stringify(graph)}\n`);
const [all, ways] = [
  graph.packs.length,
  graph.packs.slice(1).reduce((sum, { links: some }) => sum + 2 * some.length, 0),
];
process.stdout.write(
  `${all} packs, ${named.length} poses, ${ways} moves to make beside Core's ${core.links.length}; ${graph.moves.usual} moves between two poses, ${graph.moves.most} at most\n`,
);
