// Numbers that aren't known yet. The evaluator can read a form with some of its numbers left open, a plant's height
// or its random seed: whatever depends on them is written down as a line of a program instead of worked out, and the
// rest is worked out once, then and there. So a form is read once, and its program runs for ten thousand plants.
//
// A line goes in the innermost loop that what it uses is in: nothing is worked out in a loop that it doesn't change in.
// So it may be worked out where an `if` would have kept it from being. A sum never fails there: one that makes no sense
// is not a number (NaN), and is refused where it is used, by a test, a count or the pen. (A test that is used under two
// ifs is worked out before both, and so is refused though the outer one would have kept it from being asked.)

import type { Dim } from './ast.ts';
import { DiagError } from './diagnostics.ts';
import type { Bool, List, Num, Place, Value } from './eval.ts';
import { FieldError } from './field.ts';
import { hash3, noiseAt, STREAM } from './hash.ts';

/** each sum as a program has it: so nothing is called for one, in the middle of ten thousand plants */
export const SUMS = {
  add: (a: string, b: string) => `${a} + ${b}`,
  sub: (a: string, b: string) => `${a} - ${b}`,
  mul: (a: string, b: string) => `${a} * ${b}`,
  div: (a: string, b: string) => `${a} / ${b}`,
  neg: (a: string) => `-${a}`,
  high: (...a: string[]) => `Math.max(${a.join()})`,
  low: (...a: string[]) => `Math.min(${a.join()})`,
  whole: (a: string) => `Math.round(${a})`,
  sin: (a: string) => `Math.sin((${a} * Math.PI) / 180)`,
  cos: (a: string) => `Math.cos((${a} * Math.PI) / 180)`,
  power: (a: string, b: string) => `${a} ** ${b}`,
  pick: (test: string, a: string, b: string) => `${test} ? ${a} : ${b}`,
};
type Sum = keyof typeof SUMS;
const nested = (of: string, a: string[]): string => a.reduce((x, y) => `${of}(${x}, ${y})`);
/** the same as the graphics chip has them, where they differ (a tie rounds up in both) */
const ON_CHIP: Partial<Record<Sum, (...a: string[]) => string>> = {
  high: (...a) => nested('max', a),
  low: (...a) => nested('min', a),
  whole: (a) => `floor(${a} + 0.5)`,
  sin: (a) => `sin(radians(${a}))`,
  cos: (a) => `cos(radians(${a}))`,
  power: (a, b) => `pow(${a}, ${b})`,
  pick: (test, a, b) => `select(${b}, ${a}, ${test})`,
};
/** whether the program being written is for the graphics chip */
let chip = false;
/** The same ones, for numbers that are known. (Worked out here and not by a program of its own, so that a scene with no
 * plants can be read on a website that lets no text be run as a program. tests/later-sums.test.ts holds the two tables
 * to each other.) */
export const KNOWN: Record<Sum, (...a: number[]) => number> = {
  add: (a, b) => (a as number) + (b as number),
  sub: (a, b) => (a as number) - (b as number),
  mul: (a, b) => (a as number) * (b as number),
  div: (a, b) => (a as number) / (b as number),
  neg: (a) => -(a as number),
  high: (...a) => Math.max(...a),
  low: (...a) => Math.min(...a),
  whole: (a) => Math.round(a as number),
  sin: (a) => Math.sin(((a as number) * Math.PI) / 180),
  cos: (a) => Math.cos(((a as number) * Math.PI) / 180),
  power: (a, b) => (a as number) ** (b as number),
  pick: (test, a, b) => (test ? a : b) as number,
};
/** what a program calls: "w" in it */
export const WORK = {
  mix: (a: number, b: number) =>
    Number.isInteger(a) && Number.isInteger(b) ? hash3(a | 0, STREAM.TREE_SHAPE, b) : Number.NaN,
  noise: noiseAt,
  share: (a: number) => (Number.isNaN(a) ? a : (a >>> 0) / 4294967296),
  sure: (a: number) => {
    if (Number.isNaN(a))
      throw new FieldError('A test compares something that is not a number, as a root of less than 0');
    return a;
  },
  count: (a: number) => {
    if (!Number.isInteger(a) || a < 0 || a > MOST) throw new FieldError(`each counts 0 to ${MOST}, whole, not ${a}`);
    spend(a);
    return a;
  },
};
/** how much one form, or one plant, may ask for in all: calls, and things counted */
const ALL = 200000;
let spent = 0;
export function afresh(): void {
  spent = 0;
}
export function spend(n: number): void {
  spent += n;
  if (spent > ALL) throw new FieldError(`This makes more than ${ALL} things, or calls: make fewer, or give it an end`);
}
/** how many loops and choices may be inside each other */
const NESTED = 60;
/** the most things one list may count */
const MOST = 10000;

/** the program being written: its loops, the outermost first, each the lines so far */
interface Block {
  head: string;
  lines: (Line | Block)[];
  made: Map<string, string>;
}
/** `name`: what it works out, if it is that and no more; `uses`: the names in it */
interface Line {
  name?: string;
  code: string;
  uses: string[];
}
let loops: Block[] = [];
const block = (head = ''): Block => ({ head, lines: [], made: new Map() });
const namesIn = (code: string): string[] => code.match(/\bv\d+\b/g) ?? [];
/** A block as the program has it, without what nothing uses; what only an `if` in it uses is worked out in there. */
function textOf({ head, lines }: Block): string {
  /** by each name, which lines use it, and whether one of them is a block's own head */
  const users = new Map<string, Set<Line | Block>>();
  const use = (used: Iterable<string>, by: Line | Block): void => {
    for (const n of used) users.set(n, (users.get(n) ?? new Set()).add(by));
  };
  const all = (one: Line | Block): string[] =>
    'uses' in one ? one.uses : [...namesIn(one.head), ...one.lines.flatMap(all)];
  const kept: (Line | Block)[] = [];
  for (const one of lines.toReversed()) {
    if ('uses' in one && one.name) {
      const by = users.get(one.name);
      if (!by) continue;
      const [only] = by;
      if (
        by.size === 1 &&
        only &&
        'head' in only &&
        only.head.startsWith('if') &&
        !namesIn(only.head).includes(one.name)
      ) {
        only.lines.unshift(one);
        use(one.uses, only);
        continue;
      }
    }
    use(all(one), one);
    kept.push(one);
  }
  kept.reverse();
  const plain = kept.filter((one) => 'uses' in one);
  const text = (chip && plain.length === kept.length ? gathered(plain) : kept).map((one) =>
    'uses' in one ? one.code : textOf(one),
  );
  return head ? `${head}{${text.join('\n')}}` : text.join('\n');
}
/** how many noises that can be known at the same time are worked out in one loop, and not each written out */
const TOGETHER = 4;
/** What the graphics chip is to work out, in an order by which noises can share a loop: its compiler writes each call
 * out in full, and a rock's bands of light ask for 24. First comes what needs no noise, then all the noises that need
 * only that, then what needs those, and so on. */
function gathered(lines: readonly Line[]): Line[] {
  /** how many noises deep each name is */
  const deep = new Map<string, number>();
  const rounds: { plain: Line[]; noises: { name: string; of: string }[] }[] = [];
  for (const one of lines) {
    const at = Math.max(0, ...one.uses.map((name) => deep.get(name) ?? 0));
    rounds[at] ??= { plain: [], noises: [] };
    const of = one.name && one.code.match(/=spotNoise\((.*)\);$/)?.[1];
    if (one.name && of) rounds[at].noises.push({ name: one.name, of });
    else rounds[at].plain.push(one);
    if (one.name) deep.set(one.name, of ? at + 1 : at);
  }
  const told = (code: string): Line => ({ code, uses: [] });
  return rounds.flatMap(({ plain, noises }, round) => {
    const many = noises.length;
    if (many < TOGETHER) return [...plain, ...noises.map(({ name, of }) => told(`let ${name}=spotNoise(${of});`))];
    return [
      ...plain,
      told(`var at${round}=array<vec4f,${many}>(${noises.map(({ of }) => `vec4f(${of})`).join()});`),
      told(`var noise${round}: array<f32,${many}>;`),
      told(`for(var i=0;i<${many};i++){let p=at${round}[i];noise${round}[i]=spotNoise(p.x,p.y,p.z,p.w);}`),
      ...noises.map(({ name }, i) => told(`let ${name}=noise${round}[${i}];`)),
    ];
  });
}
let names = 0;

/** whether what was asked for since a loop was begun is known only as each one is made */
let unsettled = false;
/** Says so, wherever something is refused for that. */
export const notSettled = (): void => {
  unsettled = true;
};
const OPEN = 'This number is known only as each one is made, and what it is given to needs it now';
/** a number not known yet: how the program has it, and which loop that is in (a class: there are a great many) */
class Unknown implements Num {
  readonly t = 'num';
  readonly dim: Dim;
  readonly code: string;
  readonly deep: number;
  readonly on = chip;
  constructor(code: string, dim: Dim, deep: number) {
    this.code = code;
    this.dim = dim;
    this.deep = deep;
  }
  get v(): number {
    notSettled();
    throw new FieldError(OPEN);
  }
}
const unknown = (code: string, dim: Dim, deep: number): Num => new Unknown(code, dim, deep);
/** the code of what isn't known yet: only the program it was made for has it */
const codeIn = ({ code = '', on }: { code?: string; on?: boolean }): string => {
  if (on === chip) return code;
  notSettled();
  throw new FieldError('This is known only as each one is made, and is asked for on the graphics chip');
};
/** the largest number the graphics chip has */
const CHIP_MOST = 3.4e38;
export const codeOf = (n: Num): string => {
  if (n.code !== undefined) return codeIn(n);
  if (chip && !(Math.abs(n.v) < CHIP_MOST))
    throw new FieldError(`This is worked out on the graphics chip, and can't be ${n.v}`);
  const said = chip && Number.isInteger(n.v) && Math.abs(n.v) < 1e15 ? n.v.toFixed(1) : `${n.v}`;
  return n.v < 0 ? `(${said})` : said;
};

/** a line of the program, in one of its loops; one that is there already does for both */
const line = (code: string, deep: number): string => {
  const { lines, made } = loops[deep] as Block;
  const had = made.get(code);
  if (had) return had;
  const name = `v${names++}`;
  lines.push({ name, code: `${chip ? 'let' : 'const'} ${name}=${code};`, uses: namesIn(code) });
  made.set(code, name);
  return name;
};
/** One sum: worked out if all it uses is known, else written down. */
export function worked(op: Sum | 'mix' | 'share' | 'count' | 'noise', dim: Dim, ...of: Num[]): Num {
  if (of.every((n) => n.code === undefined)) {
    const sum = op in WORK ? (WORK[op as 'mix'] as (...a: number[]) => number) : KNOWN[op as Sum];
    const v = sum(...of.map((n) => n.v));
    if (Number.isNaN(v)) throw new FieldError(`${op} of ${of.map((n) => n.v).join(' and ')} is not a number`);
    return { t: 'num', v, dim };
  }
  // (none of something is none, and none more is the same: so what lets no light by still says so when it is mixed)
  const none = of.findIndex((n) => n.code === undefined && n.v === 0);
  if (chip && of.length === 2 && none >= 0) {
    const other = of[1 - none] as Num;
    if (op === 'mul') return { t: 'num', v: 0, dim };
    if (op === 'add' || (op === 'sub' && none === 1)) return other;
  }
  const deep = Math.max(...of.map((n) => n.deep ?? 0));
  if (chip && op in WORK && op !== 'noise')
    throw new FieldError('This is worked out on the graphics chip, where nothing is drawn by random or counted yet');
  const code =
    op in WORK
      ? `${chip ? 'spotNoise' : `w.${op}`}(${of.map(codeOf).join()})`
      : ((chip && ON_CHIP[op as Sum]) || (SUMS[op as Sum] as (...a: string[]) => string))(...of.map(codeOf));
  return unknown(line(code, deep), dim, deep);
}
/** A yes or no that isn't known yet. It is worked out where it is asked, and so only if it is. */
const open = (code: string, ...of: { deep?: number }[]): Bool => ({
  t: 'bool',
  code: `(${code})`,
  on: chip,
  deep: Math.max(...of.map((one) => one.deep ?? 0)),
  get v(): boolean {
    notSettled();
    throw new FieldError(OPEN);
  },
});
export const compared = (op: string, a: Num, b: Num): Bool =>
  open(chip ? `${codeOf(a)}${op}${codeOf(b)}` : `w.sure(${codeOf(a)})${op}w.sure(${codeOf(b)})`, a, b);
const testOf = (a: Bool): string => (a.code === undefined ? `${a.v}` : codeIn(a));
export const both = (a: Bool, b: Bool): Bool => open(`${testOf(a)}&&${testOf(b)}`, a, b);
export const not = (a: Bool): Bool => open(`!${testOf(a)}`, a);
/** One of two numbers, by a test that isn't known yet. */
export const picked = (test: Bool, a: Num, b: Num): Num =>
  worked('pick', a.dim, unknown(testOf(test), 'none', test.deep ?? 0), a, b);

/** A place from numbers: its own, if all are known. */
export function placed(x: Num, z: Num, h: Num | undefined): Place {
  if ([x, z, h].every((n) => n?.code === undefined)) return { t: 'place', x: x.v, z: z.v, h: h?.v };
  const refuse = (): number => {
    notSettled();
    throw new FieldError(OPEN);
  };
  return Object.defineProperties({ t: 'place', of: [x, z, h] } as unknown as Place, {
    x: { get: refuse },
    z: { get: refuse },
    h: { get: refuse },
  });
}
export const metres = (v: number): Num => ({ t: 'num', v, dim: 'length' });
export const partsOf = (p: Place): [Num, Num, Num | undefined] =>
  p.of ?? [metres(p.x), metres(p.z), p.h === undefined ? undefined : metres(p.h)];

/** what `each` gives for a number not known: the list is made in a loop, where it is drawn */
export type Many = { t: 'many'; count: Num; make: (i: Num) => Value };
/** whether a program is being written */
export const writing = (): boolean => loops.length > 0;
/** So many things, a number that is known: what draws them does it in a loop, and what needs each has the list. */
export function counted(count: Num, make: (i: Num) => Value, items: () => Value[]): List {
  const list = { t: 'list' as const, counted: { t: 'many' as const, count, make } };
  let had: Value[] | undefined;
  return Object.defineProperty(list as unknown as List, 'items', { get: () => (had ??= items()) });
}
/** what `if` gives where the test isn't known */
export type Either = { t: 'either'; test: Bool; yes: () => Value; no: () => Value };

const inside = (head: string, write: (deep: number) => void): void => {
  if (loops.length > NESTED)
    throw new FieldError(
      `Lists and ifs are more than ${NESTED} deep: a function must end by numbers known from the start`,
    );
  const deep = loops.push(block(head)) - 1;
  try {
    write(deep);
    loops[deep - 1]?.lines.push(loops[deep] as Block);
  } finally {
    loops.length = deep;
  }
};
/** Writes what is done for each thing in a list, however it is counted. `kept` gives a way to undo what `one` notes
 * from then on, for a loop that could not be written. */
export function through(v: Value, one: (v: Value) => void, kept: () => () => void): void {
  if (v.t === 'list' && v.counted) {
    // (a loop is the shorter way to write it: what needs to know which it is at has each written out instead, and that
    // says what is wrong, if anything is)
    const [back, before] = [kept(), unsettled];
    unsettled = false;
    try {
      through(v.counted, one, kept);
      return;
    } catch (e) {
      // (any other mistake would only be made again)
      if (!unsettled || !(e instanceof FieldError || e instanceof DiagError)) throw e;
      back();
    } finally {
      unsettled ||= before;
    }
    for (const item of v.items) through(item, one, kept);
  } else if (v.t === 'list') for (const item of v.items) through(item, one, kept);
  else if (v.t === 'many') {
    const i = `v${names++}`;
    const { make, count } = v;
    const head = `for(let ${i}=0,n=w.count(${codeOf(count)});${i}<n;${i}++)`;
    inside(head, (deep) => through(make(unknown(i, 'none', deep)), one, kept));
  } else if (v.t === 'either') {
    inside(`if(${testOf(v.test)})`, () => through(v.yes(), one, kept));
    inside(`if(!${testOf(v.test)})`, () => through(v.no(), one, kept));
  } else one(v);
}
/** Does something in the program, in order. */
export const doing = (code: string): void =>
  void (loops[loops.length - 1] as Block).lines.push({ code, uses: namesIn(code) });

/** The program that `write` writes, a function's body: its open numbers are `one.name`, its sums `w`, its pen `pen`. */
export function programOf(given: Record<string, Dim>, write: (numbers: Record<string, Num>) => void): string {
  if (loops.length > 0) throw new Error('A program is being written inside another.');
  loops = [block()];
  names = 0;
  afresh();
  try {
    write(Object.fromEntries(Object.entries(given).map(([n, dim]) => [n, unknown(line(`one.${n}`, 0), dim, 0)])));
    return textOf(loops[0] as Block);
  } finally {
    loops = [];
  }
}

/** What the graphics chip has by name while it works something out: a number, or a yes or no. */
export const onChip = (code: string, dim: Dim): Num => unknown(code, dim, 0);
/** What it hasn't: it is told of by name, wherever it is used. */
export const notOnChip = (what: string): Num => {
  const refuse = (): never => {
    throw new FieldError(`This can't read ${what} yet`);
  };
  return Object.defineProperties({ t: 'num' } as Num, {
    dim: { get: refuse },
    code: { get: refuse },
    v: { get: refuse },
  });
};
export const askedOnChip = (code: string): Bool => open(code);
/** The program that `write` writes for the graphics chip: lines of WGSL, and then what `write` gives back. */
export function chipProgramOf(write: () => string): string {
  // (it may be asked for in the middle of another)
  const outer = [loops, names, spent] as const;
  loops = [];
  chip = true;
  try {
    return programOf({}, () => doing(write()));
  } finally {
    chip = false;
    [loops, names, spent] = outer;
  }
}
