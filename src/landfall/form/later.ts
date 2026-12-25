// Numbers that aren't known yet. The evaluator can read a form with some of its numbers left open, a plant's height
// or its random seed: whatever depends on them is written down as a line of a program instead of worked out, and the
// rest is worked out once, then and there. So a form is read once, and its program runs for ten thousand plants.
//
// A line goes in the innermost loop that what it uses is in: nothing is worked out in a loop that it doesn't change in.
// So it may be worked out where an `if` would have kept it from being, and never fails there: what makes no sense is
// not a number (NaN), and is refused where it is used, by a test, a count or the pen.

import { FieldError } from '../field.ts';
import { hash3, STREAM } from '../hash.ts';
import type { Dim } from './ast.ts';
import type { Bool, Num, Place, Value } from './eval.ts';

/** what a program is made of: the same functions work out a number that is known */
export const WORK = {
  add: (a: number, b: number) => a + b,
  sub: (a: number, b: number) => a - b,
  mul: (a: number, b: number) => a * b,
  div: (a: number, b: number) => a / b,
  neg: (a: number) => -a,
  high: (...a: number[]) => Math.max(...a),
  low: (...a: number[]) => Math.min(...a),
  whole: (a: number) => Math.round(a),
  sin: (a: number) => Math.sin((a * Math.PI) / 180),
  cos: (a: number) => Math.cos((a * Math.PI) / 180),
  sqrt: (a: number) => Math.sqrt(a),
  mix: (a: number, b: number) =>
    Number.isInteger(a) && Number.isInteger(b) ? hash3(a | 0, STREAM.TREE_SHAPE, b) : Number.NaN,
  share: (a: number) => (Number.isNaN(a) ? a : (a >>> 0) / 4294967296),
  pick: (test: number, a: number, b: number) => (test ? a : b),
  sure: (a: number) => {
    if (Number.isNaN(a)) throw new FieldError('A test compares something that is not a number, as sqrt of less than 0');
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
let loops: string[][] = [];
let names = 0;

const OPEN = 'This number is known only as each one is made, and what it is given to needs it now';
const unknown = (code: string, dim: Dim, deep: number): Num => ({
  t: 'num',
  dim,
  code,
  deep,
  get v(): number {
    throw new FieldError(OPEN);
  },
});
export const codeOf = (n: Num): string => n.code ?? (n.v < 0 ? `(${n.v})` : `${n.v}`);

const line = (code: string, deep: number): string => {
  const name = `v${names++}`;
  (loops[deep] as string[]).push(`const ${name}=${code};`);
  return name;
};
/** One sum: worked out if all it uses is known, else written down. */
export function worked(op: keyof typeof WORK, dim: Dim, ...of: Num[]): Num {
  if (of.every((n) => n.code === undefined)) {
    const v = (WORK[op] as (...a: number[]) => number)(...of.map((n) => n.v));
    if (Number.isNaN(v)) throw new FieldError(`${op} of ${of.map((n) => n.v).join(' and ')} is not a number`);
    return { t: 'num', v, dim };
  }
  const deep = Math.max(...of.map((n) => n.deep ?? 0));
  return unknown(line(`w.${op}(${of.map(codeOf).join()})`, deep), dim, deep);
}
/** A yes or no that isn't known yet. It is worked out where it is asked, and so only if it is. */
const open = (code: string, ...of: { deep?: number }[]): Bool => ({
  t: 'bool',
  code: `(${code})`,
  deep: Math.max(...of.map((one) => one.deep ?? 0)),
  get v(): boolean {
    throw new FieldError(OPEN);
  },
});
export const compared = (op: string, a: Num, b: Num): Bool =>
  open(`w.sure(${codeOf(a)})${op}w.sure(${codeOf(b)})`, a, b);
const testOf = (a: Bool): string => a.code ?? `${a.v}`;
export const both = (a: Bool, b: Bool): Bool => open(`${testOf(a)}&&${testOf(b)}`, a, b);
export const not = (a: Bool): Bool => open(`!${testOf(a)}`, a);
/** One of two numbers, or of two places, by a test that isn't known yet; anything else stays a choice (Either). */
export function settled(v: Value): Value {
  if (v.t !== 'either') return v;
  const { code = '', deep = 0 } = v.test;
  const pick = (a: Num, b: Num): Num => worked('pick', a.dim, unknown(code, 'none', deep), a, b);
  const yes = settled(v.yes());
  if (yes.t !== 'num' && yes.t !== 'place') return v;
  const no = settled(v.no());
  if (yes.t === 'num' && no.t === 'num' && yes.dim === no.dim) return pick(yes, no);
  if (yes.t !== 'place' || no.t !== 'place') return v;
  const [p, q] = [partsOf(yes), partsOf(no)];
  return placed(pick(p[0], q[0]), pick(p[1], q[1]), pick(p[2] ?? metres(0), q[2] ?? metres(0)));
}

/** A place from numbers: its own, if all are known. */
export function placed(x: Num, z: Num, h: Num | undefined): Place {
  if ([x, z, h].every((n) => n?.code === undefined)) return { t: 'place', x: x.v, z: z.v, h: h?.v };
  const refuse = (): number => {
    throw new FieldError(OPEN);
  };
  return Object.defineProperties({ t: 'place', of: [x, z, h] } as unknown as Place, {
    x: { get: refuse },
    z: { get: refuse },
    h: { get: refuse },
  });
}
const metres = (v: number): Num => ({ t: 'num', v, dim: 'length' });
export const partsOf = (p: Place): [Num, Num, Num | undefined] =>
  p.of ?? [metres(p.x), metres(p.z), p.h === undefined ? undefined : metres(p.h)];

/** what `each` gives for a number not known: the list is made in a loop, where it is drawn */
export type Many = { t: 'many'; count: Num; make: (i: Num) => Value };
/** what `if` gives where the test isn't known */
export type Either = { t: 'either'; test: Bool; yes: () => Value; no: () => Value };

const inside = (head: string, write: (deep: number) => void): void => {
  if (loops.length > NESTED)
    throw new FieldError(
      `Lists and ifs are more than ${NESTED} deep: a function must end by numbers known from the start`,
    );
  loops.push([]);
  write(loops.length - 1);
  const lines = loops.pop() as string[];
  loops[loops.length - 1]?.push(`${head}{${lines.join('\n')}}`);
};
/** Writes what is done for each thing in a list, however it is counted. */
export function through(v: Value, one: (v: Value) => void): void {
  if (v.t === 'list') for (const item of v.items) through(item, one);
  else if (v.t === 'many') {
    const i = `v${names++}`;
    const { make, count } = v;
    const head = `for(let ${i}=0,n=w.count(${codeOf(count)});${i}<n;${i}++)`;
    inside(head, (deep) => through(make(unknown(i, 'none', deep)), one));
  } else if (v.t === 'either') {
    inside(`if(${testOf(v.test)})`, () => through(v.yes(), one));
    inside(`if(!${testOf(v.test)})`, () => through(v.no(), one));
  } else one(v);
}
/** Does something in the program, in order. */
export const doing = (code: string): void => void (loops[loops.length - 1] as string[]).push(code);

/** The program that `write` writes, a function's body: its open numbers are `one.name`, its sums `w`, its pen `pen`. */
export function programOf(given: Record<string, Dim>, write: (numbers: Record<string, Num>) => void): string {
  if (loops.length > 0) throw new Error('A program is being written inside another.');
  loops = [[]];
  names = 0;
  afresh();
  try {
    write(Object.fromEntries(Object.entries(given).map(([n, dim]) => [n, unknown(line(`one.${n}`, 0), dim, 0)])));
    return (loops[0] as string[]).join('\n');
  } finally {
    loops = [];
  }
}
