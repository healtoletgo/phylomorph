// The kernel evaluator (round 2 of meta/design/landfall-next.md). Three forms:
// lambda, application, and an OBJECT with a late-bound
// `self` that can be extended and can drop a field. Everything else is a field of an object:
//   input  a settable field (a default, or required)     output  a field that cannot be set
//   part   a field holding any value (an object, usually) let     a field that is local:
//   only the object's own expressions see it
//   omit   drops an inherited field                       name = value  (an override) sets an inherited input
// A record `{ a = 1 }` is an object whose fields are inputs; `object` is the empty object; `base { ... }` is extend.
// Late binding: a member's expression is evaluated with `self` = the object it was asked of,
// not the layer that wrote it, so an
// extension that changes `peak` changes every member that reads `peak`. Names resolve innermost first:
// a lambda's parameters, then the
// members of `self`, then the document's lets and the natives.
// A field is a value of the kind `Field` (a DAG node of ../field.ts);
// the natives build them, `+` of two fields and `sum` add them.
// Anything else in a field position (a number, text, an object, a product of fields)
// is a `not-lowerable` error at its span; the
// evaluation is lazy, so `check` forces every member and that is the checker.

import { BEDS_MOST, TUFTS } from '../arising/beds.ts';
import { BARK_PICTURES, type Kin, type Plant, plantOf, type Said, SHOOT_PICTURES } from '../arising/plant-shapes.ts';
import { STIRS_MOST } from '../arising/stirs-most.ts';
// biome-ignore lint/suspicious/noTsIgnore: an error to one tsconfig and none to the other
// @ts-ignore (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { AIR, VALUES } from '../arising/values.js';
import type { WhitewaterStroke } from '../arising/whitewater.ts';
import type { Body, Decl, Dim, Expr, TypeRef } from './ast.ts';
import {
  along,
  colour,
  colourOf,
  colourSum,
  endsOf,
  lightOf,
  matterSum,
  partOf,
  possible,
  settled,
  shown,
  smoothly,
} from './colour.ts';
import { DiagError, diag, fail, formatDiagnostic, nearest, type Span } from './diagnostics.ts';
import {
  add,
  blur,
  boxOf,
  calc,
  cone,
  curve,
  cyrb53,
  discOf,
  distanceOf,
  evalField,
  FieldError,
  flat,
  gullies,
  high,
  inlandOf,
  low,
  type Node,
  noise,
  peak,
  pin,
  ridge,
  round,
  sector,
  shoreOf,
  smoothstepOf,
  trenchOf,
  withinOf,
} from './field.ts';
import { formChance } from './hash.ts';
import {
  afresh,
  askedOnChip,
  both,
  chipProgramOf,
  codeOf,
  compared,
  counted,
  doing,
  type Either,
  type Many,
  not,
  notOnChip,
  notSettled,
  onChip,
  partsOf,
  placed,
  programOf,
  spend,
  through,
  WORK,
  worked,
  writing,
} from './later.ts';
import { lay, MOST_CELLS } from './lay.ts';
import { parse } from './parse.ts';
import { leavesOn, posesIn, roundOf, wornBy } from './rounds.ts';
import { scatterCones } from './scatter.ts';

// ---- values ----
export type Value =
  | Num
  | Str
  | Bool
  | List
  | Fn
  | Native
  | Obj
  | Field
  | Place
  | Range
  | Colors
  | Course
  | Matter
  | Color
  | Many
  | Either
  | Fill;
/** the time that is left, which a silence can take; or as many times as fit in it */
interface Fill {
  t: 'fill';
}
export interface Num {
  t: 'num';
  v: number;
  dim: Dim;
  /** not known yet (later.ts): its name in the program being written, and which loop it is in */
  code?: string;
  deep?: number;
}
export interface Str {
  t: 'str';
  v: string;
}
export interface Bool {
  t: 'bool';
  v: boolean;
  /** not known yet: how the program asks it, and which loop that is in */
  code?: string;
  deep?: number;
  /** whether that is the graphics chip's program */
  on?: boolean;
}
export interface List {
  t: 'list';
  /** how many, and each by its number, of a list that `each` made in a program (later.ts) */
  counted?: Many;
  items: Value[];
}
export interface Fn {
  t: 'fn';
  params: string[];
  body: Expr;
  env: Env;
}
export interface Native {
  t: 'native';
  name: string;
  call(args: Value[], argSpans: Span[], at: Span): Value;
}
/**
 * A place on the ground plane: x east and z south, in metres; a place with no height stands on the ground (or the sea).
 */
export interface Place {
  t: 'place';
  x: number;
  z: number;
  h?: number | undefined;
  /** its numbers, where some aren't known yet */
  of?: [Num, Num, Num | undefined];
}
/** a..b: the ends of a span, one unit kind; a distribution takes one later */
export interface Range {
  t: 'range';
  lo: number;
  hi: number;
  dim: Dim;
}
/** a..b between two colours: a plant, or a rock, is somewhere between them, mixed in linear light */
export interface Colors {
  t: 'colors';
  ends: [Color, Color];
}
/** display-encoded sRGB */
export type Rgb = [number, number, number];
/**
 * An ordered curve through places, with values at its knots (a width, a depth, a level:
 * any length a knot's form writes beside its `where`). The sea is on its left, the land
 * on its right. A value is written at every knot or at none.
 */
export interface Course {
  t: 'course';
  knots: [number, number][];
  closed: boolean;
  values: Record<string, number[]>;
}
/**
 * What a thing is made of: one fixed shape on every form. The sea uses all three (its colour,
 * how much the surface breaks up its reflection, how
 * much of its body shows the bed); the sky's colour tints the air and its other two are unused;
 * the land's shading reads its colour by its layers.
 * A layer lays another matter over this one where the ground is steeper than `at` (radians)
 * or higher than `at` (metres above the sea).
 * Its colour and what it lets by are each between two colours, often the same. A plant or a rock is somewhere between
 * them; the rest take only one (`plainIn`).
 */
export interface Matter {
  t: 'matter';
  color: [Color, Color];
  roughness: number;
  transmission: [Color, Color];
  /** the light it gives off, over what the eye has set itself to: 1 is the screen's white */
  glow: [Color, Color];
  layers: Layer<Matter>[];
}
interface Layer<M> {
  by: 'slope' | 'height';
  at: number;
  softness: number;
  matter: M;
}
/** a matter as what draws it has it: one colour of the screen's, and a share of the light */
export interface PlainMatter {
  color: Rgb;
  roughness: number;
  transmission: number;
  layers: Layer<PlainMatter>[];
}
/** two colours in linear light */
export type Ends = [Rgb, Rgb];
export interface Color {
  t: 'color';
  /** its red, green and blue in linear light (colour.ts): one that was worked out may be under 0 or over 1 */
  of: Num[];
}
export interface Field {
  t: 'field';
  node: Node;
  /** a Length (metres) or a Number (a share): what the field's values are */
  dim: 'length' | 'none';
}
export interface Member {
  kind: 'input' | 'output' | 'part' | 'let';
  type?: TypeRef | undefined; // input and output
  expr?: Expr | undefined; // an input with no expr is required
  span: Span;
  env: Env; // where the expression was written
}
/** One layer of an object: what a block wrote; `null` is an omit. An object is a layer on a base object. */
export interface Obj {
  t: 'obj';
  base: Obj | null;
  members: Map<string, Member | null>;
  cache: Map<string, Value>; // evaluated members, per receiving object
  busy: Set<string>;
}
/** A scope frame: parameters or lets (vars), or an object's members (self). */
export interface Env {
  vars?: Map<string, Value>;
  self?: Obj;
  /** which layer of `self` what is read is written in: itself, or what it is made from */
  layer?: Obj;
  /** the member of it that is being worked out */
  of?: string;
  /** whether its vars are what a function was given */
  called?: true;
  parent: Env | null;
}

const num = (v: number, dim: Dim = 'none'): Num => ({ t: 'num', v, dim });
const DIMS: Record<Dim, string> = {
  length: 'a length',
  angle: 'an angle',
  speed: 'a speed',
  time: 'a time',
  none: 'a plain number',
};
/** (what is refused for it may do when each is written out: later.ts, through) */
function unknownYet(what: string): string {
  notSettled();
  return what;
}
const ROUND = 'Put the if, or the each, round the whole strand or shoot.';
const isOpen = (v: Value): boolean => v.t === 'many' || v.t === 'either';
const describe = (v: Value): string =>
  v.t === 'num'
    ? DIMS[v.dim]
    : v.t === 'obj'
      ? 'an object'
      : v.t === 'fn' || v.t === 'native'
        ? 'a function'
        : v.t === 'field'
          ? 'a field'
          : v.t === 'place'
            ? 'a place'
            : v.t === 'range'
              ? 'a range'
              : v.t === 'colors'
                ? 'a range of colors'
                : v.t === 'course'
                  ? 'a course'
                  : v.t === 'matter'
                    ? 'a matter'
                    : v.t === 'color'
                      ? 'a color'
                      : v.t === 'str'
                        ? 'text'
                        : v.t === 'bool'
                          ? 'a yes/no'
                          : v.t === 'fill'
                            ? 'fill, the time that is left'
                            : v.t === 'many'
                              ? unknownYet('a list counted only as each one is made')
                              : v.t === 'either'
                                ? unknownYet('an if settled only as each one is made')
                                : 'a list';

// ---- objects ----
const newObj = (base: Obj | null): Obj => ({ t: 'obj', base, members: new Map(), cache: new Map(), busy: new Set() });
/** The layer of `o` that a name means a member of: the nearest that wrote it; an omit ends the search. */
function layerOf(o: Obj, name: string): Obj | null {
  for (let l: Obj | null = o; l; l = l.base) {
    const m = l.members.get(name);
    if (m !== undefined) return m && l;
  }
  return null;
}
export const lookup = (o: Obj, name: string): Member | null => layerOf(o, name)?.members.get(name) ?? null;
/** whether `under` is one of those that `o` is made from */
const isUnder = (o: Obj, under: Obj): boolean => {
  for (let l = o.base; l; l = l.base) if (l === under) return true;
  return false;
};
export function memberNames(o: Obj): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let l: Obj | null = o; l; l = l.base)
    for (const n of l.members.keys())
      if (!seen.has(n)) {
        seen.add(n);
        if (lookup(o, n)) out.push(n);
      }
  return out;
}

// ---- types: a declared type is checked where a value arrives ----
const KINDS: Record<string, (v: Value) => boolean> = {
  Number: (v) => v.t === 'num' && v.dim === 'none',
  Length: (v) => v.t === 'num' && v.dim === 'length',
  Angle: (v) => v.t === 'num' && v.dim === 'angle',
  Speed: (v) => v.t === 'num' && v.dim === 'speed',
  Time: (v) => v.t === 'num' && v.dim === 'time',
  Duration: (v) => v.t === 'fill' || ((v.t === 'num' || v.t === 'range') && v.dim === 'time'),
  Repeat: (v) => v.t === 'fill' || (v.t === 'num' && v.dim === 'none'),
  Text: (v) => v.t === 'str',
  Bool: (v) => v.t === 'bool',
  Field: (v) => v.t === 'field' || (v.t === 'num' && v.dim === 'none'),
  List: (v) => v.t === 'list' || v.t === 'many' || v.t === 'either',
  Place: (v) => v.t === 'place',
  Range: (v) => v.t === 'range',
  Course: (v) => v.t === 'course',
  Matter: (v) => v.t === 'matter',
  Color: (v) => v.t === 'color',
  Colors: (v) => v.t === 'colors',
  Form: (v) => v.t === 'obj',
  Forms: (v) => v.t === 'obj' || (v.t === 'list' && v.items.every((one) => one.t === 'obj')), // one, or a list of them
};
/** how to write one, where its name does not say */
const WRITTEN: Record<string, string> = {
  Length: 'a number with a unit, like 5000m',
  Forms: 'a form, or a list of nothing but forms,',
  Duration: 'a time, like 30s or 10min, two to be drawn between, like 2min..5min, or fill for the time that is left,',
  Repeat: 'a whole number, forever, or fill for as many times as fit,',
};
function checkType(t: TypeRef, v: Value, at: Span): void {
  // (a matter that is of a spot may be a function of it)
  if (t.name === 'Matter' && t.arg?.name === 'Spot' && v.t === 'fn') return;
  const ok = KINDS[t.name];
  if (!ok)
    fail('unknown-type', t.span, `"${t.name}" is not a type.`, `The types are ${Object.keys(KINDS).join(', ')}.`);
  if (!ok(v)) {
    if (t.name === 'Field') notLowerable(v, at);
    fail(
      'type-mismatch',
      at,
      `Expected ${t.name}, found ${describe(v)}.`,
      isOpen(v) ? ROUND : `Write ${WRITTEN[t.name] ?? `a ${t.name}`} here.`,
    );
  }
}
function notLowerable(v: Value, at: Span): never {
  fail(
    'not-lowerable',
    at,
    `${describe(v)} cannot stand where a field is wanted: the GPU computes only fields (noise, cone, flat, blur, ` +
      'shore) and their sums.',
    'Build the value from the field natives (noise, cone, flat, blur, shore, ...) and + or sum([...]).',
  );
}
const asField = (v: Value, at: Span): Node => (v.t === 'field' ? v.node : notLowerable(v, at));

// ---- evaluation ----
let nativesByName: Map<string, Value> | undefined;
const natives = (): Map<string, Value> => (nativesByName ??= new Map(NATIVES));
/** every name that can be used here */
function namesIn(env: Env | null): string[] {
  const known: string[] = [];
  for (let e = env; e; e = e.parent) {
    if (e.self) known.push(...memberNames(e.self));
    if (e.vars) known.push(...e.vars.keys());
  }
  return known;
}
const NOWHERE: Span = { start: 0, end: 0, line: 1, col: 1 };
/** What a call means by a name, when the nearest thing of that name can't be called: a strand has a `matter`, and there
 * `matter { ... }` still makes one. */
function callable(env: Env | null, name: string): Value | undefined {
  const built = natives().get(name);
  if (built?.t !== 'native') return undefined;
  const other = (v: Value | undefined): boolean => v !== built && (v?.t === 'fn' || v?.t === 'native');
  for (let e = env; e; e = e.parent) {
    if (other(e.vars?.get(name))) return undefined;
    const m = e.self && lookup(e.self, name);
    // (an input with a type is a value: the function of its name is still to be had)
    if (e.self && m?.expr && !m.type && !e.self.busy.has(name) && other(read(e.self, name, NOWHERE))) return undefined;
  }
  return built;
}
function resolve(env: Env | null, name: string, at: Span): Value {
  let loop: Obj | undefined;
  // (a let is its form's own: whoever makes something from the form can use it, but no name of theirs gives way to it)
  let inherited: Obj | undefined;
  /** the member of this name that this is written straight in the definition of: in the body of another form there,
   * or in a function, the name means the finished thing (river { touched = attending { on = [river] } }) */
  let own: Env | undefined;
  let [called, inside] = [false, false];
  for (let e = env; e; e = e.parent) {
    called ||= e.called === true;
    const v = e.vars?.get(name);
    if (v && !(inherited && natives().get(name) === v)) return v;
    if (e.self) {
      const wrote = layerOf(e.self, name);
      const m = wrote?.members.get(name);
      // a name inside its own definition means the one outside (part ground = ground { ... }); with none outside, the
      // one it replaces (contents = [contents, ...]); with neither, it is a loop
      if (m && !called && e.of === name && (own || !inside)) own ??= e;
      else if (m && e.self.busy.has(name)) loop ??= e.self;
      else if (m && wrote && m.kind === 'let' && e.layer && isUnder(e.layer, wrote)) inherited ??= e.self;
      else if (m) return read(e.self, name, at);
      inside = true;
    }
  }
  if (own) return replacedOf(own, name, at);
  if (inherited ?? loop) return read((inherited ?? loop) as Obj, name, at);
  const guess = nearest(name, namesIn(env));
  return fail(
    'unknown-name',
    at,
    `"${name}" is not defined here.`,
    guess ? `Did you mean "${guess}"?` : 'Define it with let, input or part.',
  );
}

/** What a member that is being defined replaces: the same member of what the form is made from, for the form
 * as it is now. */
function replacedOf({ self, layer }: Env, name: string, at: Span): Value {
  const o = self as Obj;
  const from = layer?.base ? layerOf(layer.base, name) : null;
  const m = from?.members.get(name);
  if (!from || !m) return read(o, name, at); // (nothing: it is a loop, and that says so)
  note(m);
  let deep = 0;
  for (let l = from.base; l; l = l.base) deep++;
  const key = `${name} of layer ${deep}`;
  const had = cacheOf(o).get(key);
  if (had) return had;
  if (!m.expr) return unbound(name, m.span);
  asking.now.push(m);
  try {
    let v = evalExpr(m.expr, { self: o, layer: from, of: name, parent: m.env });
    if (m.type) v = settled(v);
    if (m.type) checkType(m.type, v, m.expr.span);
    cacheOf(o).set(key, v);
    return v;
  } finally {
    asking.now.pop();
  }
}
const unbound = (name: string, at: Span): never =>
  fail(
    'unbound-input',
    at,
    `The input "${name}" has no value.`,
    `Give it a default, or write ${name} = value where the form is used.`,
  );

/** What was read of a scene, so that what nobody reads can be told (straysIn): the members that something outside the
 * language asked for, and which others each one's value was worked out from. */
interface Asked {
  used: Set<Member>;
  from: Map<Member, Set<Member>>;
  /** the members being worked out now, the innermost last */
  now: Member[];
  /** the checker reads everything there is, which uses nothing */
  checking: boolean;
}
const nobody = (): Asked => ({ used: new Set(), from: new Map(), now: [], checking: false });
let asking = nobody();
const askedOf = new WeakMap<Obj, Asked>();
function note(m: Member): void {
  const by = asking.now.at(-1);
  if (by) {
    const had = asking.from.get(by);
    if (had) had.add(m);
    else asking.from.set(by, new Set([m]));
  } else if (!asking.checking) asking.used.add(m);
}
/** what is worked out for a spot (lookOf), apart from the rest: a plant's height is another number there */
let apart: Map<Obj, Map<string, Value>> | undefined;
function cacheOf(o: Obj): Map<string, Value> {
  if (!apart) return o.cache;
  const cache = apart.get(o) ?? new Map<string, Value>();
  apart.set(o, cache);
  return cache;
}
/** The value of a member of `o`, evaluated once per receiving object (late-bound self). */
export function read(o: Obj, name: string, at: Span): Value {
  const m = lookup(o, name);
  if (m) note(m);
  const hit = cacheOf(o).get(name);
  if (hit) return hit;
  if (!m)
    return fail(
      'no-member',
      at,
      `This form has no member "${name}".`,
      `Its members are ${memberNames(o).join(', ') || '(none)'}.`,
    );
  if (o.busy.has(name)) return fail('cycle', m.span, `"${name}" depends on itself.`, 'Break the loop.');
  if (m.expr === undefined) return unbound(name, at);
  o.busy.add(name);
  asking.now.push(m);
  try {
    let v = evalExpr(m.expr, { self: o, layer: layerOf(o, name) ?? o, of: name, parent: m.env });
    if (m.type) v = settled(v);
    if (m.type) checkType(m.type, v, m.expr.span);
    cacheOf(o).set(name, v);
    return v;
  } finally {
    asking.now.pop();
    o.busy.delete(name);
  }
}

const sameDim = (a: Num, b: Num): boolean => a.dim === b.dim;
const stepped = (op: 'add' | 'sub', a: ReturnType<typeof partsOf>, b: ReturnType<typeof partsOf>): Place =>
  placed(
    worked(op, 'length', a[0], b[0]),
    worked(op, 'length', a[1], b[1]),
    a[2] || b[2] ? worked(op, 'length', a[2] ?? num(0, 'length'), b[2] ?? num(0, 'length')) : undefined,
  );
function arith(op: string, left: Value, right: Value, span: Span): Value {
  const [l, r] = [settled(left), settled(right)];
  if (l.t === 'field' && r.t === 'field' && op === '+' && l.dim === 'length' && r.dim === 'length')
    return { t: 'field', dim: 'length', node: add(l.node, r.node) };
  if (l.t === 'field' || r.t === 'field') {
    if (op !== '+' && op !== '-' && op !== '*')
      fail(
        'not-lowerable',
        span,
        `"${op}" of ${describe(l)} and ${describe(r)} is not a field operation.`,
        'Fields take + - and *.',
      );
    // a plain number or a length lifts to the flat field of its value
    const lift = (v: Value, other: Value): Field => {
      if (v.t === 'field') return v;
      if (v.t === 'num' && (v.dim === 'none' || v.dim === 'length')) return { t: 'field', dim: v.dim, node: flat(v.v) };
      return fail(
        'type-mismatch',
        span,
        `"${op}" needs a field and a number, found ${describe(v)} beside ${describe(other)}.`,
        'Write a plain number or a length.',
      );
    };
    const [a, b] = [lift(l, r), lift(r, l)];
    if (op === '*' && a.dim !== 'none' && b.dim !== 'none')
      fail(
        'dimension-mismatch',
        span,
        `Cannot multiply ${describe(l)} by ${describe(r)}.`,
        'One side of a product must be a plain number.',
      );
    if (op !== '*' && a.dim !== b.dim)
      fail(
        'dimension-mismatch',
        span,
        `Cannot ${op === '+' ? 'add' : 'subtract'} ${describe(l)} and ${describe(r)}.`,
        'Give both sides the same unit.',
      );
    return { t: 'field', dim: op === '*' && a.dim === 'none' ? b.dim : a.dim, node: calc(op, a.node, b.node) };
  }
  if (l.t === 'bool' && r.t === 'bool' && op === '&&')
    return (l.code ?? r.code) ? both(l, r) : { t: 'bool', v: l.v && r.v };
  // a step so many times over
  for (const [step, times] of [
    [l, r],
    [r, l],
  ])
    if (op === '*' && step?.t === 'place' && times?.t === 'num' && times.dim === 'none') {
      const [x, z, h] = partsOf(step).map((n) => n && worked('mul', 'length', n, times));
      return placed(x as Num, z as Num, h);
    }
  // places add as steps do: so far east, south and up
  if (l.t === 'place' && r.t === 'place' && (op === '+' || op === '-'))
    return stepped(op === '+' ? 'add' : 'sub', partsOf(l), partsOf(r));
  const tint = colourSum(op, l, r) ?? ofLight(span, () => matterSum(op, l, r), MIXED);
  if (tint) return tint;
  if (l.t !== 'num' || r.t !== 'num')
    return fail(
      'type-mismatch',
      span,
      `"${op}" needs two numbers, found ${describe(l)} and ${describe(r)}.`,
      'Use numbers here.',
    );
  const same = sameDim(l, r);
  switch (op) {
    case '+':
    case '-':
      if (!same)
        fail(
          'dimension-mismatch',
          span,
          `Cannot ${op === '+' ? 'add' : 'subtract'} ${describe(l)} and ${describe(r)}.`,
          'Give both sides the same unit.',
        );
      return worked(op === '+' ? 'add' : 'sub', l.dim, l, r);
    case '*':
      if (l.dim !== 'none' && r.dim !== 'none')
        fail(
          'dimension-mismatch',
          span,
          `Cannot multiply ${describe(l)} by ${describe(r)}.`,
          'One side of a product must be a plain number.',
        );
      return worked('mul', l.dim === 'none' ? r.dim : l.dim, l, r);
    case '/':
      if (r.dim !== 'none' && !same)
        fail(
          'dimension-mismatch',
          span,
          `Cannot divide ${describe(l)} by ${describe(r)}.`,
          'Divide by a plain number or by the same unit.',
        );
      return worked('div', same ? 'none' : l.dim, l, r);
    default: {
      if (!same)
        fail(
          'dimension-mismatch',
          span,
          `Cannot compare ${describe(l)} with ${describe(r)}.`,
          'Give both sides the same unit.',
        );
      if (l.code ?? r.code) return compared(op, l, r);
      const v = op === '<' ? l.v < r.v : op === '<=' ? l.v <= r.v : op === '>' ? l.v > r.v : l.v >= r.v;
      return { t: 'bool', v };
    }
  }
}

/** how many calls may be inside each other: a function that never stops calling itself is told so */
const DEEPEST = 200;
/** and in a plant's program, where each is many times the work */
const DEEPEST_WRITTEN = 60;
let deep = 0;
function applied(f: Fn, args: Value[], at: Span): Value {
  if (args.length !== f.params.length)
    fail(
      'bad-call',
      at,
      `This function takes ${f.params.length} argument${f.params.length === 1 ? '' : 's'}, got ${args.length}.`,
      `Write ${f.params.join(', ')}.`,
    );
  const deepest = writing() ? DEEPEST_WRITTEN : DEEPEST;
  if (deep >= deepest) {
    notSettled(); // (it may have an end by which one of a list it is, once that is known)
    fail('cycle', at, `Functions call each other more than ${deepest} deep here.`, 'Give it an end, with if.');
  }
  deep++;
  try {
    spend(1);
    const vars = new Map(f.params.map((p, i) => [p, args[i] as Value]));
    return evalExpr(f.body, { vars, called: true, parent: f.env });
  } catch (e) {
    if (e instanceof FieldError) fail('bad-call', at, `${e.message}.`, 'Check what this function is given.');
    throw e;
  } finally {
    deep--;
  }
}
const MIXED = 'Mix two matters of one roughness, with nothing lying on them.';
const NOISE_EG = 'Write noiseAt(spot.where, 20cm, spot.formChance).';
/** what is made of colours that a thing must be able to have */
function ofLight<T>(span: Span, make: () => T, help = 'Give it another share of the light.'): T {
  try {
    return make();
  } catch (err) {
    if (err instanceof FieldError) return fail('bad-call', span, `${err.message}.`, help);
    throw err;
  }
}
const MATTER_EG = 'matter { color = color(0.5, 0.05, 90°, 1); roughness = 0.8; transmission = 0; glow = 0 }';
const NO_LIGHT = colourOf([0, 0, 0]);
/** what a matter is where it doesn't say: it has no colour until it is given one */
const NO_MATTER: Matter = {
  ...{ t: 'matter', roughness: 0.8, layers: [] },
  color: [colour([]), colour([])],
  transmission: [NO_LIGHT, NO_LIGHT],
  glow: [NO_LIGHT, NO_LIGHT],
};
/** Refuses a glow that takes light away, or has no end. */
function lightGiven(glow: readonly Color[], at: Span): void {
  if (glow.some(({ of }) => of.some((n) => n.code === undefined && !(n.v >= 0 && n.v < 1e4))))
    fail(
      'type-mismatch',
      at,
      'A glow is light given off: 0 or more, and 1 is white.',
      'Write glow = 0.4 * color(...).',
    );
}
/** whether a matter gives off any light, as far as is known */
const glows = (m: Matter): boolean => m.glow.some(({ of }) => of.some((n) => n.code !== undefined || n.v !== 0));
/** A matter with some of its parts written anew: `basalt { roughness = 0.4 }`. */
function matterWith(m: Matter, body: Body, env: Env, at: Span): Matter {
  if (m.layers.length)
    fail('type-mismatch', at, 'This is several matters, one on another.', 'Change one of them, before it is laid.');
  // (its parts as a form's inputs, so that a wrong name is told as a form's is)
  const had = newObj(null);
  for (const name of ['color', 'roughness', 'transmission', 'glow']) {
    had.members.set(name, { kind: 'input', span: at, env });
  }
  const made = extend(had, body, env);
  const part = (name: string): { v: Value; span: Span } => {
    const wrote = made.members.get(name);
    return wrote
      ? { v: settled(read(made, name, wrote.span)), span: wrote.span }
      : { v: partOf(m, name) as Value, span: at };
  };
  const ends = (name: 'color' | 'transmission' | 'glow'): [Color, Color] => {
    const { v, span } = part(name);
    const its = endsOf(v);
    if (its) return its;
    const what = {
      color: 'a color, or one..another',
      transmission: 'a share of the light, 0 to 1, or a color',
      glow: 'a color, or a number for white light',
    }[name];
    return fail(
      'type-mismatch',
      span,
      `The ${name} of a matter is ${what}, found ${describe(v)}.`,
      `Write ${MATTER_EG}.`,
    );
  };
  const color = ends('color');
  if (color[0].of.length === 0) fail('unbound-input', at, 'This matter has no color.', `Write ${MATTER_EG}.`);
  const transmission = ends('transmission');
  if (transmission.some(({ of }) => of.some((n) => n.code === undefined && !(n.v >= 0 && n.v <= 1))))
    fail(
      'type-mismatch',
      part('transmission').span,
      'A transmission is a share of the light, from 0 to 1.',
      'Write a number from 0 to 1.',
    );
  const glow = ends('glow');
  lightGiven(glow, part('glow').span);
  const { v: roughness, span } = part('roughness');
  if (roughness.t !== 'num' || roughness.dim !== 'none')
    return fail(
      'type-mismatch',
      span,
      `Its roughness is a number, found ${describe(roughness)}.`,
      `Write ${MATTER_EG}.`,
    );
  return ofLight(part('color').span, () => ({
    ...{ t: 'matter', roughness: nn(roughness), layers: [] },
    ...{ color: [possible(color[0]), possible(color[1])], transmission, glow },
  }));
}
/** what a matter says of itself, by name */
function partIn(m: Matter, name: string, span: Span): Value {
  const part = partOf(m, name);
  const help = 'Write its color, roughness, transmission or glow.';
  if (!part) return fail('no-member', span, `A matter has no "${name}".`, help);
  if (!m.layers.length) return part;
  return fail('no-member', span, 'This is several matters, one on another.', 'Ask one of them for its parts.');
}
/** What a place says of itself, as measured: its bearing (0° to under 360°), distance and height. */
function placePart(p: Place, name: string, span: Span): Value {
  const [x, z, h] = partsOf(p);
  if (name === 'height') {
    if (h) return h;
    return fail('no-member', span, 'This place has no height: it is on the ground.', 'Give it one, as in @N/10m/2m.');
  }
  if (name === 'distance') {
    const square = (n: Num): Num => worked('mul', 'none', n, n);
    return worked('power', 'length', worked('add', 'none', square(x), square(z)), num(0.5));
  }
  if (name !== 'bearing')
    return fail('no-member', span, `A place has no "${name}".`, 'Write its bearing, distance or height.');
  if (isOpen(x) || isOpen(z))
    return fail(
      'not-yet',
      span,
      'The bearing of a place that is worked out as it is drawn is not known.',
      'Keep the bearing it was made from.',
    );
  if (x.v === 0 && z.v === 0)
    return fail('no-member', span, 'A place at no distance has no bearing.', 'Ask for its distance first.');
  return num(((Math.atan2(x.v, -z.v) * 180) / Math.PI + 360) % 360, 'angle');
}

function evalExpr(e: Expr, env: Env): Value {
  switch (e.k) {
    case 'num':
      return num(e.v, e.dim);
    case 'str':
      return { t: 'str', v: e.v };
    case 'bool':
      return { t: 'bool', v: e.v };
    case 'name':
      return resolve(env, e.name, e.span);
    case 'self': {
      for (let f: Env | null = env; f; f = f.parent) if (f.self) return f.self;
      return fail('no-self', e.span, '"self" is written where there is no form.', 'Use self inside a form body.');
    }
    case 'member': {
      const o = evalExpr(e.obj, env);
      if (o.t === 'matter') return partIn(o, e.name, e.span);
      if (o.t === 'place') return placePart(o, e.name, e.span);
      const have = 'Only forms, matters and places have members.';
      if (o.t !== 'obj') return fail('no-member', e.span, `${describe(o)} has no members.`, have);
      const m = lookup(o, e.name);
      if (m?.kind === 'let')
        return fail(
          'no-member',
          e.span,
          `"${e.name}" is a let: it is local to its form.`,
          'Make it an output or a part to read it from outside.',
        );
      return read(o, e.name, e.span);
    }
    case 'call': {
      const f = (e.fn.k === 'name' && callable(env, e.fn.name)) || evalExpr(e.fn, env);
      const args = e.args.map((a) => evalExpr(a, env));
      if (f.t === 'native') {
        try {
          return f.call(
            args.map(settled),
            e.args.map((a) => a.span),
            e.span,
          );
        } catch (err) {
          if (err instanceof FieldError) fail('bad-call', e.span, err.message, `Check the arguments of ${f.name}.`);
          throw err;
        }
      }
      if (f.t === 'fn') return applied(f, args, e.span);
      return fail('bad-call', e.span, `${describe(f)} cannot be called.`, 'Call a function.');
    }
    case 'if': {
      const test = evalExpr(e.test, env);
      if (test.t !== 'bool')
        return fail('type-mismatch', e.test.span, `Expected a yes/no, found ${describe(test)}.`, 'Write a < b.');
      if (test.code) return { t: 'either', test, yes: () => evalExpr(e.yes, env), no: () => evalExpr(e.no, env) };
      return evalExpr(test.v ? e.yes : e.no, env);
    }
    case 'index': {
      const l = evalExpr(e.obj, env);
      const i = settled(evalExpr(e.index, env));
      if (l.t !== 'list') return fail('bad-index', e.span, `${describe(l)} cannot be indexed.`, 'Index a list.');
      if (i.t !== 'num' || !Number.isInteger(i.v) || i.v < 0 || i.v >= l.items.length)
        return fail(
          'bad-index',
          e.index.span,
          `The index must be a whole number from 0 to ${l.items.length - 1}.`,
          'Use an index inside the list.',
        );
      return l.items[i.v] as Value;
    }
    case 'unary': {
      const a = settled(evalExpr(e.arg, env));
      if (a.t === 'field') return notLowerable(a, e.span);
      if (e.op === '-' && a.t === 'num') return worked('neg', a.dim, a);
      if (e.op === '!' && a.t === 'bool') return a.code ? not(a) : { t: 'bool', v: !a.v };
      return fail(
        'type-mismatch',
        e.span,
        `"${e.op}" cannot apply to ${describe(a)}.`,
        'Use a number (or a yes/no for !).',
      );
    }
    case 'binary':
      return arith(e.op, evalExpr(e.l, env), evalExpr(e.r, env), e.span);
    case 'lambda':
      return { t: 'fn', params: e.params, body: e.body, env };
    case 'list':
      return { t: 'list', items: e.items.map((i) => evalExpr(i, env)) };
    case 'record': {
      const o = newObj(null);
      for (const f of e.fields) {
        if (o.members.has(f.name))
          fail('duplicate-name', f.span, `"${f.name}" is written twice in this record.`, 'Write each field once.');
        o.members.set(f.name, { kind: 'input', expr: f.value, span: f.span, env });
      }
      return o;
    }
    case 'derive': {
      // (`matter` is what makes one, wherever it is written: a form that has a matter of its own calls it that too)
      const makes = e.base.k === 'name' && e.base.name === 'matter' && callable(env, 'matter') !== undefined;
      const base = makes ? NO_MATTER : evalExpr(e.base, env);
      if (base.t === 'matter') return matterWith(base, e.body, env, e.span);
      if (base.t !== 'obj')
        return fail(
          'not-a-form',
          e.base.span,
          `A body can follow a form, not ${describe(base)}.`,
          'Write a form before the "{".',
        );
      return extend(base, e.body, env);
    }
    case 'polar': {
      const one = (iv: { lo: number; hi: number } | null | undefined, what: string): number | undefined => {
        if (iv === null)
          fail(
            'not-a-place',
            e.span,
            `A place has one ${what}, this has "*".`,
            `Write one ${what} (a region takes a distribution later).`,
          );
        if (iv && iv.lo !== iv.hi)
          fail('not-a-place', e.span, `A place has one ${what}, this spans ${iv.lo}..${iv.hi}.`, `Write one ${what}.`);
        return iv?.lo;
      };
      const bearing = one(e.bearing, 'bearing');
      const distance = one(e.distance, 'distance');
      if (bearing === undefined || distance === undefined)
        return fail(
          'not-a-place',
          e.span,
          'A place needs a bearing and a distance.',
          'Write @bearing/distance or @bearing/distance/height.',
        );
      const b = (bearing * Math.PI) / 180;
      const h = one(e.elevation, 'height');
      return { t: 'place', x: distance * Math.sin(b), z: -distance * Math.cos(b), h };
    }
    case 'range': {
      const lo = evalExpr(e.lo, env);
      const hi = evalExpr(e.hi, env);
      if (lo.t === 'color' && hi.t === 'color')
        return ofLight(e.span, () => ({ t: 'colors', ends: [possible(lo), possible(hi)] }));
      if (lo.t !== 'num' || hi.t !== 'num')
        return fail(
          'type-mismatch',
          e.span,
          `A range runs between two numbers or two colors, found ${describe(lo)} and ${describe(hi)}.`,
          'Write 1m..5m, or one color(...)..another.',
        );
      if (lo.dim !== hi.dim)
        return fail(
          'dimension-mismatch',
          e.span,
          `The ends of a range need one unit, found ${DIMS[lo.dim]} and ${DIMS[hi.dim]}.`,
          'Give both ends the same unit.',
        );
      if (lo.v > hi.v)
        return fail(
          'bad-range',
          e.span,
          `The range ends before it begins (${lo.v}..${hi.v}).`,
          'Write the smaller end first.',
        );
      return { t: 'range', lo: lo.v, hi: hi.v, dim: lo.dim };
    }
  }
}

/** A new layer on `base`: what the body declares, with `omit` and overrides checked against what `base` has. */
function extend(base: Obj, body: Body, env: Env): Obj {
  const o = newObj(base);
  const written = new Set<string>();
  for (const d of body.decls) {
    if (written.has(d.name))
      fail('duplicate-name', d.span, `"${d.name}" is declared twice in this body.`, 'Declare each name once.');
    written.add(d.name);
    declare(o, base, d, env);
  }
  return o;
}
function declare(o: Obj, base: Obj, d: Decl, env: Env): void {
  const known = (): string[] => memberNames(base);
  switch (d.k) {
    case 'input':
      o.members.set(d.name, { kind: 'input', type: d.type, expr: d.default, span: d.span, env });
      return;
    case 'output':
      o.members.set(d.name, { kind: 'output', type: d.type, expr: d.expr, span: d.span, env });
      return;
    case 'part':
    case 'let':
      o.members.set(d.name, { kind: d.k, expr: d.expr, span: d.span, env });
      return;
    case 'omit':
      if (!lookup(base, d.name)) {
        const g = nearest(d.name, known());
        fail(
          'omit-unknown',
          d.span,
          `"${d.name}" is not a member of the form, so there is nothing to omit.`,
          g ? `Did you mean "${g}"?` : 'Omit a member the form has.',
        );
      }
      o.members.set(d.name, null);
      return;
    case 'override': {
      const m = lookup(base, d.name);
      if (!m) {
        const g = nearest(d.name, known());
        fail(
          'unknown-input',
          d.span,
          `The form has no input "${d.name}".`,
          g
            ? `Did you mean "${g}"?`
            : known().some((n) => !bare.members.has(n))
              ? isGrass(base) && ['where', 'flowers'].includes(d.name)
                ? GRASS_IS_A_TUFT
                : `Its inputs are ${known().join(', ')}.`
              : 'It has no inputs: write its name alone, with no { }.',
        );
      }
      if (m.kind !== 'input')
        fail(
          'output-override',
          d.span,
          `"${d.name}" is ` +
            `${m.kind === 'output' ? 'an output, which is read-only' : `a ${m.kind}, which is not settable`}.`,
          'Set an input.',
        );
      o.members.set(d.name, { kind: 'input', type: m.type, expr: d.expr, span: d.span, env });
      return;
    }
  }
}

// ---- the natives: Field-building functions, positional, each argument checked for its dimension ----
type Sig = Dim[];
function native(name: string, sig: Sig, build: (a: number[]) => Node): Native {
  return {
    t: 'native',
    name,
    call(args, spans, at) {
      if (args.length !== sig.length)
        fail(
          'bad-call',
          at,
          `${name} takes ${sig.length} arguments, got ${args.length}.`,
          `Write ${name}(${sig.length} values).`,
        );
      const vs = args.map((a, i) => {
        const want = sig[i] as Dim;
        if (a.t !== 'num')
          return fail(
            'type-mismatch',
            spans[i] as Span,
            `Argument ${i + 1} of ${name} must be a number, found ${describe(a)}.`,
            'Write a number.',
          );
        if (a.dim !== want)
          return fail(
            'dimension-mismatch',
            spans[i] as Span,
            `Argument ${i + 1} of ${name} must be ${DIMS[want]}, found ${DIMS[a.dim]}.`,
            want === 'length' ? 'Write a length, like 5000m.' : 'Write a plain number.',
          );
        return a.v;
      });
      return { t: 'field', dim: 'length', node: build(vs) };
    },
  };
}
const sum: Native = {
  t: 'native',
  name: 'sum',
  call(args, spans, at) {
    const l = args[0];
    if (args.length !== 1 || l?.t !== 'list')
      return fail('bad-call', at, 'sum takes one list of fields.', 'Write sum([a, b, ...]).');
    if (l.items.length === 0) return fail('bad-call', at, 'sum of an empty list.', 'Give sum at least one field.');
    return { t: 'field', dim: 'length', node: add(...l.items.map((v) => asField(v, spans[0] as Span))) };
  },
};
// ---- the natives of the rest: each argument is checked for its kind, with the span of what was written ----
type Want =
  | 'length'
  | 'none'
  | 'angle'
  | 'bool'
  | 'field'
  | 'place'
  | 'course'
  | 'list'
  | 'obj'
  | 'range'
  | 'matter'
  | 'color'
  | 'colors'
  | 'share or colors';
const WANTED: Partial<Record<Want, string>> = {
  length: 'a length',
  none: 'a plain number',
  angle: 'an angle',
  colors: 'a color or a range of colors',
  'share or colors': 'a plain number, a color or a range of either',
};
function checkArgs(name: string, a: Value[], spans: Span[], at: Span, ws: Want[], optional = 0): Value[] {
  if (a.length > ws.length || a.length < ws.length - optional)
    fail(
      'bad-call',
      at,
      `${name} takes ${ws.length - optional === ws.length ? ws.length : `${ws.length - optional} to ${ws.length}`} ` +
        `arguments, got ${a.length}.`,
      `Check the arguments of ${name}.`,
    );
  a.forEach((v, i) => {
    const w = ws[i] as Want;
    const ok =
      w === 'length' || w === 'none' || w === 'angle'
        ? v.t === 'num' && v.dim === w
        : w === 'field'
          ? v.t === 'field' && v.dim === 'length'
          : w === 'bool'
            ? v.t === 'bool'
            : w === 'range'
              ? v.t === 'range'
              : w === 'place'
                ? v.t === 'place'
                : w === 'course'
                  ? v.t === 'course'
                  : w === 'matter'
                    ? v.t === 'matter'
                    : w === 'color' || w === 'colors'
                      ? v.t === 'color' || (v.t === 'colors' && w === 'colors')
                      : w === 'share or colors'
                        ? v.t === 'color' ||
                          v.t === 'colors' ||
                          ((v.t === 'num' || v.t === 'range') && v.dim === 'none')
                        : w === 'list'
                          ? v.t === 'list'
                          : v.t === 'obj';
    if (!ok) {
      if (w === 'field' && v.t !== 'field') notLowerable(v, spans[i] as Span);
      if (w === 'field')
        fail(
          'dimension-mismatch',
          spans[i] as Span,
          `Argument ${i + 1} of ${name} must be a field of lengths, found ${describe(v)}.`,
          'Give a field of lengths here.',
        );
      fail(
        'type-mismatch',
        spans[i] as Span,
        `Argument ${i + 1} of ${name} must be ${WANTED[w] ?? `a ${w}`}, found ${describe(v)}.`,
        w === 'length' ? 'Write a length, like 40m.' : `Write ${WANTED[w] ?? `a ${w}`}.`,
      );
    }
  });
  return a;
}
const nn = (v: Value | undefined): number => (v as Num).v;
const fn = (
  name: string,
  ws: Want[],
  optional: number,
  call: (a: Value[], spans: Span[], at: Span) => Value,
): [string, Value] => [
  name,
  { t: 'native', name, call: (a, spans, at) => call(checkArgs(name, a, spans, at, ws, optional), spans, at) },
];
/** `object`, which every form is made from. It says one thing: what a touch of it
 * does, any leaf, or a plant that opens */
const bare: Obj = newObj(null);
const builtIn: Span = { start: 0, end: 0, line: 1, col: 1 };
bare.members.set('touched', { kind: 'input', span: builtIn, env: { vars: new Map(), parent: null } });
export const objParts = (o: Obj): string[] => {
  const layers: Obj[] = [];
  for (let l: Obj | null = o; l; l = l.base) layers.unshift(l);
  const seen: string[] = [];
  for (const l of layers) for (const n of l.members.keys()) if (!seen.includes(n)) seen.push(n);
  return seen.filter((n) => lookup(o, n)?.kind === 'part');
};
const layered = (a: Value[], by: 'slope' | 'height', at: number): Matter => {
  const under = a[0] as Matter;
  return { ...under, layers: [...under.layers, { by, at, softness: nn(a[3]), matter: a[1] as Matter }] };
};
/** display-encoded sRGB of an OKLCH colour */
function oklch(l: number, c: number, h: number): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
  const enc = (x: number) => Math.min(1, Math.max(0, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  return [enc(lin[0] as number), enc(lin[1] as number), enc(lin[2] as number)];
}

/** the summits of a list of forms: the places they state with a height (a form whose `where` has none is no summit) */
function summitsOf(list: List, span: Span): Place[] {
  const out: Place[] = [];
  for (const it of list.items) {
    if (it.t !== 'obj') continue;
    const w = lookup(it, 'where') ? read(it, 'where', span) : undefined;
    if (w?.t === 'place' && w.h !== undefined) out.push(w);
  }
  return out;
}
/** Terrain's angle of a bearing: 0 along +x (east), toward +z (south) */
const terrainAngle = (bearing: number): number => (((bearing + 270) % 360) + 360) % 360;
/** the centripetal Catmull-Rom curve through places (Terrain's path.glsl), as a polyline */
function splineThrough(pts: readonly (readonly [number, number])[], pieces = 12): [number, number][] {
  const at = (i: number): [number, number] => pts[i] as [number, number];
  const out: [number, number][] = [at(0)];
  const mix = (a: [number, number], b: [number, number], t: number): [number, number] => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
  ];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p1 = at(i);
    const p2 = at(i + 1);
    const p0: [number, number] = i > 0 ? at(i - 1) : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
    const p3: [number, number] = i + 2 < pts.length ? at(i + 2) : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t1 = Math.sqrt(Math.max(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 1e-3));
    const t2 = t1 + Math.sqrt(Math.max(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 1e-3));
    const t3 = t2 + Math.sqrt(Math.max(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 1e-3));
    for (let j = 1; j <= pieces; j++) {
      const t = t1 + (t2 - t1) * (j / pieces);
      const a1 = mix(p0, p1, t / t1);
      const a2 = mix(p1, p2, (t - t1) / (t2 - t1));
      const a3 = mix(p2, p3, (t - t2) / (t3 - t2));
      out.push(mix(mix(a1, a2, t / t2), mix(a2, a3, (t - t1) / (t3 - t1)), (t - t1) / (t2 - t1)));
    }
  }
  return out;
}
const rangeOf = (v: Value | undefined): [number, number] => [(v as Range).lo, (v as Range).hi];
/** the highest, or the lowest, of a list: of fields wherever you stand, or of numbers of one unit */
function extreme(name: 'high' | 'low', of: typeof high, l: List, at: Span): Value {
  const [first] = l.items;
  if (!first) return fail('bad-call', at, `${name} of an empty list.`, `Give ${name} at least one value.`);
  if (l.items.some((v) => v.t === 'field'))
    return { t: 'field', dim: 'length', node: of(...l.items.map((v) => asField(v, at))) };
  for (const v of l.items)
    if (v.t !== 'num' || v.dim !== (first as Num).dim)
      fail('type-mismatch', at, `${name} found ${describe(first)} beside ${describe(v)}.`, 'Use one unit, or fields.');
  return worked(name, (first as Num).dim, ...(l.items as Num[]));
}
const NATIVES: [string, Value][] = [
  ['fill', { t: 'fill' }],
  [
    'noise',
    native('noise', ['length', 'length', 'none', 'none'], ([scale, amp, octaves, seed]) =>
      noise({ scale: scale as number, amp: amp as number, octaves: octaves as number, seed: seed as number }),
    ),
  ],
  [
    'cone',
    native('cone', ['length', 'length', 'length', 'length'], ([x, z, height, radius]) =>
      cone({ x: x as number, z: z as number, height: height as number, radius: radius as number }),
    ),
  ],
  ['flat', native('flat', ['length'], ([h]) => flat(h as number))],
  ['sum', sum],
  // the height above `level` of the tallest summit in a list of forms
  fn('tallest', ['list', 'length'], 0, (a, spans) => ({
    t: 'num',
    v: Math.max(...summitsOf(a[0] as List, spans[0] as Span).map((p) => (p.h as number) - nn(a[1])), 0),
    dim: 'length',
  })),
  fn('high', ['list'], 0, (a, spans) => extreme('high', high, a[0] as List, spans[0] as Span)),
  // where all of some fields hold: the lowest of them
  fn('low', ['list'], 0, (a, spans) => extreme('low', low, a[0] as List, spans[0] as Span)),
  fn('curve', ['field', 'none', 'none', 'length'], 0, (a) => ({
    t: 'field',
    dim: 'length',
    node: curve((a[0] as Field).node, { power: nn(a[1]), contrast: nn(a[2]), height: nn(a[3]) }),
  })),
  // a field times a compass sector: bearings in degrees clockwise from north, the ring near..far, rising over `edge`
  fn('sector', ['field', 'angle', 'angle', 'length', 'length', 'length'], 0, (a) => ({
    t: 'field',
    dim: 'length',
    node: sector((a[0] as Field).node, { from: nn(a[1]), to: nn(a[2]), near: nn(a[3]), far: nn(a[4]), edge: nn(a[5]) }),
  })),
  // the masses of a range: Terrain's scatter of cones over the sector,
  // standing where the summits do (their distances widened by reachIn and
  // reachOut), of a height that is a share of the tallest summit above `level`
  fn(
    'scatter',
    [
      'list',
      'length',
      'angle',
      'angle',
      'length',
      'length',
      'length',
      'none',
      'none',
      'range',
      'range',
      'length',
      'length',
    ],
    0,
    (a, spans) => {
      const [summits, level, from, to, near, far, spacing, evenness, number, radius, share, reachIn, reachOut] = [
        summitsOf(a[0] as List, spans[0] as Span),
        nn(a[1]),
        nn(a[2]),
        nn(a[3]),
        nn(a[4]),
        nn(a[5]),
        nn(a[6]),
        nn(a[7]),
        nn(a[8]),
        rangeOf(a[9]),
        rangeOf(a[10]),
        nn(a[11]),
        nn(a[12]),
      ] as [
        Place[],
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        [number, number],
        [number, number],
        number,
        number,
      ];
      const tallest = Math.max(...summits.map((p) => (p.h as number) - level), 0);
      if (tallest <= 0)
        fail(
          'bad-call',
          spans[0] as Span,
          'The range has no summit above the sea, so its masses have no height.',
          'Give the range a part with a place whose height is above the sea.',
        );
      const dist = summits.map((p) => Math.hypot(p.x, p.z));
      const cones = scatterCones({
        near: Math.max(near, Math.min(...dist, far) - reachIn),
        far: Math.min(far, Math.max(...dist, 0) + reachOut),
        from: terrainAngle(from),
        to: terrainAngle(to),
        spacing,
        evenness,
        number,
        radius,
        height: [share[0] * tallest, share[1] * tallest],
      });
      if (cones.length === 0)
        fail(
          'bad-call',
          spans[0] as Span,
          'The range lays no masses between its summits.',
          'Widen its sector or its distances.',
        );
      // the masses are heights above the sea (Terrain's), the highest of flat land at the sea and every cone
      return { t: 'field', dim: 'length', node: high(flat(0), peak(cones)) };
    },
  ),
  // the crest from the summits (east to west by Terrain's angle) to the saddle, at the lowest summit's height
  fn('crest', ['list', 'place', 'length', 'none', 'length'], 0, (a, spans) => {
    const saddle = a[1] as Place;
    const summits = summitsOf(a[0] as List, spans[0] as Span).filter((p) => !(p.x === saddle.x && p.z === saddle.z));
    if (summits.length === 0)
      fail(
        'bad-call',
        spans[0] as Span,
        'The ridge has no summits to join to the saddle.',
        'Give the range parts with a height.',
      );
    const bearing = (p: Place) => ((Math.atan2(p.x, -p.z) * 180) / Math.PI + 360) % 360;
    const order = [...summits].sort((p, q) => terrainAngle(bearing(q)) - terrainAngle(bearing(p)));
    const level = nn(a[4]);
    const knots = splineThrough([...order, saddle].map((p) => [p.x, p.z] as const));
    const base = ridge({
      radius: nn(a[2]),
      falloff: nn(a[3]),
      height: Math.min(...summits.map((p) => (p.h as number) - level)),
      knots,
    });
    return { t: 'field', dim: 'length', node: base };
  }),
  fn('blur', ['field', 'length'], 0, (a) => ({
    t: 'field',
    dim: 'length',
    node: blur((a[0] as Field).node, nn(a[1])),
  })),
  // a course: its places, each a place or a form that writes its `where` and, beside it,
  // the lengths the course carries at that knot
  fn('course', ['list', 'bool'], 1, (a, spans) => {
    const l = a[0] as List;
    const names: string[][] = [];
    const lengths: Record<string, number>[] = [];
    const knots = l.items.map((v, i): [number, number] => {
      if (v.t === 'place') {
        names.push([]);
        lengths.push({});
        return [v.x, v.z];
      }
      const where = v.t === 'obj' && lookup(v, 'where') ? read(v, 'where', spans[0] as Span) : undefined;
      if (v.t !== 'obj' || where?.t !== 'place')
        return fail(
          'type-mismatch',
          spans[0] as Span,
          `Item ${i + 1} of a course must be a place or a form with a place in its "where", found ${describe(v)}.`,
          'Write places like @N/100m.',
        );
      const own: Record<string, number> = {};
      for (const n of memberNames(v)) {
        if (n === 'where' || bare.members.has(n)) continue;
        const m = read(v, n, spans[0] as Span);
        if (m.t === 'num' && m.dim === 'length') own[n] = m.v;
      }
      names.push(Object.keys(own).sort());
      lengths.push(own);
      return [where.x, where.z];
    });
    if (knots.length < 2)
      fail(
        'bad-call',
        spans[0] as Span,
        `A course needs at least two places, got ${knots.length}.`,
        'Write two or more places.',
      );
    const first = names[0] as string[];
    names.forEach((n, i) => {
      if (n.join() !== first.join())
        fail(
          'bad-call',
          spans[0] as Span,
          `Item ${i + 1} of the course writes ${n.join(', ') || 'no values'}, but item 1 writes ` +
            `${first.join(', ') || 'none'}.`,
          'Write the same values at every place of a course.',
        );
    });
    const values: Record<string, number[]> = {};
    for (const n of first) values[n] = lengths.map((o) => o[n] as number);
    return { t: 'course', knots, closed: a[1] ? (a[1] as Bool).v : false, values };
  }),
  fn('shore', ['field', 'course', 'length', 'length', 'none', 'length', 'length'], 0, (a) => {
    const c = a[1] as Course;
    return {
      t: 'field',
      dim: 'length',
      node: shoreOf((a[0] as Field).node, {
        knots: c.knots,
        closed: c.closed,
        level: nn(a[2]),
        bank: nn(a[3]),
        beach: nn(a[4]),
        lip: nn(a[5]),
        depth: nn(a[6]),
      }),
    };
  }),
  fn('inland', ['course', 'length'], 0, (a) => {
    const c = a[0] as Course;
    return { t: 'field', dim: 'length', node: inlandOf({ knots: c.knots, closed: c.closed }, nn(a[1])) };
  }),
  // `reach` less the distance from a place, or from a course's nearer edge (a line, where no place writes a width)
  fn('distance', ['place'], 0, (a) => ({
    t: 'field',
    dim: 'length',
    node: distanceOf((a[0] as Place).x, (a[0] as Place).z),
  })),
  fn('disc', ['place', 'length'], 0, (a, spans) => {
    const [c, r] = [a[0] as Place, nn(a[1])];
    if (!(r > 0))
      fail('bad-call', spans[1] as Span, `disc needs a radius over 0, got ${r} m.`, 'Write a length, like 5m.');
    return { t: 'field', dim: 'none', node: discOf(c.x, c.z, r) };
  }),
  [
    'smoothstep',
    {
      t: 'native',
      name: 'smoothstep',
      call: (a, spans, at) => {
        const f = a[2];
        if (a.length !== 3 || (f?.t !== 'field' && f?.t !== 'num'))
          return fail(
            'bad-call',
            at,
            'smoothstep takes lo, hi, and a field or a number.',
            'Write smoothstep(0m, 50cm, field).',
          );
        for (const k of [0, 1] as const) {
          const v = a[k] as Value;
          if (v.t !== 'num' || v.dim !== f.dim)
            fail(
              'dimension-mismatch',
              spans[k] as Span,
              `Argument ${k + 1} of smoothstep must be ${DIMS[f.dim]} like its third, found ${describe(v)}.`,
              'Give all three the same unit.',
            );
        }
        const ends = a.slice(0, 2) as [Num, Num];
        if (f.t === 'num' && ends.some((n) => n.code !== undefined)) return smoothly(...ends, f);
        const [lo, hi] = [nn(a[0]), nn(a[1])];
        if (!(hi > lo))
          fail(
            'bad-call',
            spans[1] as Span,
            `smoothstep needs hi over lo, got ${lo} and ${hi}.`,
            'Write the low end first.',
          );
        if (f.t === 'num') return smoothly(...ends, f);
        return { t: 'field', dim: 'none', node: smoothstepOf(lo, hi, f.node) };
      },
    },
  ],
  [
    'within',
    {
      t: 'native',
      name: 'within',
      call: (a, spans, at) => {
        const of = a[0]?.t === 'place' ? 'place' : 'course';
        checkArgs('within', a, spans, at, [of, 'length']);
        const [c, reach] = [a[0] as Place | Course, nn(a[1])];
        if (!(reach > 0))
          fail(
            'bad-call',
            spans[1] as Span,
            `within needs a reach over 0, got ${reach} m.`,
            'Write a length, like 4m.',
          );
        return {
          t: 'field',
          dim: 'length',
          node: c.t === 'place' ? withinOf([[c.x, c.z]], reach) : withinOf(c.knots, reach, c.values['width'], c.closed),
        };
      },
    },
  ],
  fn('gullies', ['field', 'length', 'none', 'none', 'length', 'none', 'none', 'angle', 'none'], 0, (a) => ({
    t: 'field',
    dim: 'length',
    node: gullies((a[0] as Field).node, {
      scale: nn(a[1]),
      octaves: nn(a[2]),
      gain: nn(a[3]),
      depth: nn(a[4]),
      sharpness: nn(a[5]),
      branching: nn(a[6]),
      slope: nn(a[7]),
      seed: nn(a[8]),
    }),
  })),
  fn('round', ['field', 'length'], 0, (a) => ({
    t: 'field',
    dim: 'length',
    node: round((a[0] as Field).node, nn(a[1])),
  })),
  [
    'matter',
    {
      t: 'native',
      name: 'matter',
      call: (_a, _spans, at) =>
        fail('bad-call', at, 'A matter is written with its parts by name.', `Write ${MATTER_EG}.`),
    },
  ],
  [
    'along',
    {
      t: 'native',
      name: 'along',
      call: (a, spans, at) => {
        const [range, share] = a;
        if (a.length !== 2 || !range || share?.t !== 'num' || share.dim !== 'none')
          return fail('bad-call', at, 'along takes a range and a share.', 'Write along(1m..3m, 0.5).');
        if (!['range', 'colors', 'num', 'color'].includes(range.t)) {
          const found = `along goes along a range of numbers or of colors, found ${describe(range)}.`;
          return fail('type-mismatch', spans[0] as Span, found, 'Write 1m..3m, or one color(...)..another.');
        }
        return along(range, share);
      },
    },
  ],
  // `under` with `over` laid on it where the ground is steeper than the angle, or higher above the sea than the length,
  // over the softness (a share of it)
  fn('steeper', ['matter', 'matter', 'angle', 'none'], 0, (a) => layered(a, 'slope', (nn(a[2]) * Math.PI) / 180)),
  fn('higher', ['matter', 'matter', 'length', 'none'], 0, (a) => layered(a, 'height', nn(a[2]))),
  fn('color', ['none', 'none', 'angle', 'none'], 0, (a) => colourOf(oklch(nn(a[0]), nn(a[1]), nn(a[2])))),
  fn('parts', ['obj'], 0, (a, spans) => {
    const o = a[0] as Obj;
    return { t: 'list', items: objParts(o).map((n) => read(o, n, spans[0] as Span)) };
  }),
  // hold the ground to the height each listed form's `where` states (a place with no height stands on the ground:
  // nothing to hold)
  fn('pinned', ['field', 'list'], 0, (a, spans) => {
    const pins: { x: number; z: number; height: number; radius: number }[] = [];
    // a form with no place of its own (a range) is followed to its parts
    const visit = (it: Value): void => {
      if (it.t !== 'obj') return;
      const w = lookup(it, 'where') ? read(it, 'where', spans[1] as Span) : undefined;
      if (w?.t !== 'place') {
        for (const n of objParts(it)) visit(read(it, n, spans[1] as Span));
        return;
      }
      if (w.h === undefined) return;
      const r = lookup(it, 'radius') ? read(it, 'radius', spans[1] as Span) : undefined;
      if (r?.t !== 'num' || r.dim !== 'length')
        fail(
          'no-member',
          spans[1] as Span,
          'A form that states a height in its place holds the ground by a radius, and this has none.',
          'Give it a radius: a length.',
        );
      pins.push({ x: w.x, z: w.z, height: w.h, radius: r.v });
    };
    for (const it of (a[1] as List).items) visit(it);
    return { t: 'field', dim: 'length', node: pin((a[0] as Field).node, pins) };
  }),
  // cut the bed of each listed form's `course` into the ground: its width, depth and valleyWidth at each place,
  // and its level (written at every place, or none: the ground's running minimum down it)
  fn('trenched', ['field', 'list'], 0, (a, spans) => {
    let node = (a[0] as Field).node;
    for (const it of (a[1] as List).items) {
      const c = it.t === 'obj' && lookup(it, 'course') ? read(it, 'course', spans[1] as Span) : undefined;
      if (it.t !== 'obj' || c?.t !== 'course')
        fail(
          'type-mismatch',
          spans[1] as Span,
          `A river to cut must be a form with a course, found ${describe(it)}.`,
          'List forms like river { course = ... }.',
        );
      const course = c as Course;
      // a place's own value, else the river's declared input of that name (its default in the prelude)
      const v = (name: string, i: number): number => {
        const own = course.values[name]?.[i];
        if (own !== undefined) return own;
        const d = lookup(it, name) ? read(it, name, spans[1] as Span) : undefined;
        if (d?.t !== 'num' || d.dim !== 'length')
          fail(
            'no-member',
            spans[1] as Span,
            `A river's ${name} is written at each place of its course or once on the river, and this has neither.`,
            `Write ${name} = ... in each place, or on the river.`,
          );
        return d.v;
      };
      const level = course.values['level'] as number[] | undefined;
      const reaches = course.knots.map(([x, z], i) => ({
        x,
        z,
        width: v('width', i),
        depth: v('depth', i),
        valleyWidth: v('valleyWidth', i),
        level: level?.[i],
      }));
      try {
        node = trenchOf(node, reaches);
      } catch (e) {
        if (e instanceof FieldError) fail('bad-call', spans[1] as Span, e.message, "Check the river's course.");
        throw e;
      }
    }
    return { t: 'field', dim: 'length', node };
  }),
  // so many things, each made from its number: 0, 1, 2 ...
  [
    'each',
    {
      t: 'native',
      name: 'each',
      call([n, make], _spans, at) {
        if (n?.t !== 'num' || n.dim !== 'none' || make?.t !== 'fn')
          return fail('bad-call', at, 'each takes a number and a function.', 'Write each(3, (i) => ...).');
        if (n.code) return { t: 'many', count: n, make: (i) => applied(make, [i], at) };
        const { v } = worked('count', 'none', n);
        const things = (): Value[] => Array.from({ length: v }, (_, i) => applied(make, [num(i)], at));
        return writing() ? counted(n, (i) => applied(make, [i], at), things) : { t: 'list', items: things() };
      },
    },
  ],
  // a number from 0 to 1, always the same for the same numbers: a thing's own, then which part and which of its draws
  [
    'random',
    {
      t: 'native',
      name: 'random',
      call(args, _spans, at) {
        const [own, ...rest] = args.map((v) =>
          v.t === 'num' && v.dim === 'none' && (v.code !== undefined || Number.isInteger(v.v))
            ? v
            : fail(
                'bad-call',
                at,
                `random takes whole numbers, found ${v.t === 'num' ? v.v : describe(v)}.`,
                'Write random(number, 1).',
              ),
        );
        if (!own || !rest[0])
          return fail('bad-call', at, 'random takes two numbers or more.', 'Write random(number, 1).');
        return worked(
          'share',
          'none',
          rest.reduce((h, n) => worked('mix', 'none', h, n), own),
        );
      },
    },
  ],
  // a smooth, uneven number, 0 to 1, at a place on a form: hills about so far apart, others for each seed
  [
    'noiseAt',
    {
      t: 'native',
      name: 'noiseAt',
      call(args, _spans, at) {
        const [where, size, seed] = args;
        if (args.length !== 3 || where?.t !== 'place' || size?.t !== 'num' || size.dim !== 'length')
          return fail('bad-call', at, 'noiseAt takes a place, a length and a seed.', NOISE_EG);
        if (seed?.t !== 'num' || seed.dim !== 'none') return fail('bad-call', at, 'Its seed is a number.', NOISE_EG);
        if (size.code === undefined && !(size.v > 0)) return fail('bad-call', at, 'Its length is over 0.', NOISE_EG);
        const [x, z, h] = partsOf(where).map((n) => worked('div', 'none', n ?? num(0, 'length'), size)) as [
          Num,
          Num,
          Num,
        ];
        return worked('noise', 'none', x, h, z, seed);
      },
    },
  ],
  fn('count', ['list'], 0, ([a]) => num((a as List).items.length)),
  fn('whole', ['none'], 0, ([a]) => worked('whole', 'none', a as Num)),
  fn('power', ['none', 'none'], 0, ([a, b]) => worked('power', 'none', a as Num, b as Num)),
  fn('cos', ['angle'], 0, ([a]) => worked('cos', 'none', a as Num)),
  // a place worked out: @bearing/distance/height, from numbers
  fn('place', ['angle', 'length', 'length'], 1, ([b, d, h]) => {
    const [bearing, away] = [b as Num, d as Num];
    const z = worked('mul', 'length', away, worked('cos', 'none', bearing));
    return placed(worked('mul', 'length', away, worked('sin', 'none', bearing)), worked('neg', 'length', z), h as Num);
  }),
  ['object', bare],
];

/** A member's value; an input nobody gave, missed by a default the form came with, is the mistake of who wrote it. */
function readWritten(o: Obj, n: string, at: Span): Value {
  try {
    return read(o, n, at);
  } catch (e) {
    if (e instanceof DiagError && e.diag.code === 'unbound-input' && !o.members.has(n))
      return fail('unbound-input', at, e.diag.message, e.diag.help);
    throw e;
  }
}
// ---- the document ----
export interface Overrides {
  [name: string]: { v: number; dim: Dim };
}
/**
 * Force every member that has a value: the checker. Required inputs nobody set are skipped (a prototype
 * leaves them to its users); parts and the forms in lists are followed.
 */
export function check(o: Obj, at: Span, seen = new Set<Obj>()): void {
  if (seen.has(o)) return;
  seen.add(o);
  for (const n of memberNames(o)) {
    const m = lookup(o, n) as Member;
    if (m.expr === undefined) continue;
    // (what a touch does is of the thing it is written on: one it changes would have it again, and so for ever)
    if (n === 'touched' && !o.members.has(n)) continue;
    // (a plant's, its trunk's width and the lets it is made with are read with its numbers left open: madeOf)
    if ((n === 'contents' || n === 'trunkWidth' || m.kind === 'let') && kindOf(o) === 'plant') continue;
    // (one that opens at a touch needs no height, which its usual width is made from; one that stands is asked for it)
    if (n === 'width' && kindOf(o) === 'plant' && !lookup(o, 'height')?.expr) continue;
    const v = readWritten(o, n, at);
    if (v.t === 'obj') check(v, m.span, seen);
    else if (v.t === 'list') for (const it of v.items) if (it.t === 'obj') check(it, m.span, seen);
  }
}

/** the outermost scope of each document read, which its own lets are in: what is written under it is the scene's */
const documents = new WeakSet<Env>();
/** what the library calls each of its forms */
const libraryNames = new WeakMap<Obj, string>();
/** the forms that are nothing themselves and only hold their parts (worldOf walks through them) */
const holders = new WeakSet<Obj>();
/** something the scene says that nothing reads: its path, and where it is written */
export interface Stray {
  path: string;
  span: Span;
  part: boolean;
}
/** a matter the scene gives a form of the library: what this is made from, nearest first; and its usual matter */
export interface Dressed {
  path: string;
  span: Span;
  madeFrom: string[];
  name: string;
  matter: Matter;
  usual: Matter;
}
/**
 * What a scene says that nothing read, and the matters it gives. Asked once its world has been read and used: what is
 * asked of the world later (a getter of World or Stand) counts only from then on. Of what holds others, its own inputs
 * count too, whoever wrote them: a second ground is a holder with a level nobody asks for.
 */
export function straysIn(scene: Obj): { unread: Stray[]; matters: Dressed[] } {
  const its = askedOf.get(scene);
  if (!its) throw new Error('straysIn: the scene must come from evaluate.');
  const reached = new Set<Member>();
  const next = [...its.used];
  for (let m = next.pop(); m; m = next.pop()) {
    if (reached.has(m)) continue;
    reached.add(m);
    next.push(...(its.from.get(m) ?? []));
  }
  const written = ({ env }: Member): boolean => {
    for (let e: Env | null = env; e; e = e.parent) if (documents.has(e)) return true;
    return false;
  };
  const [unread, matters]: [Stray[], Dressed[]] = [[], []];
  // (what is written once may be in many places, as a sky is in each leaf that changes it: it is told once)
  const told = new Set<Member>();
  const stray = (m: Member, path: string): void => {
    if (!told.has(m)) unread.push({ path, span: m.span, part: m.kind === 'part' });
    told.add(m);
  };
  const seen = new Set<Obj>();
  const walk = (o: Obj, path: string): void => {
    if (seen.has(o)) return;
    seen.add(o);
    for (const n of memberNames(o)) {
      const m = lookup(o, n) as Member;
      if (!m.expr || m.kind === 'let' || m.kind === 'output') continue;
      if (!reached.has(m)) {
        if (written(m) || (holders.has(o) && m.kind === 'input')) stray(m, `${path}${n}`);
        continue;
      }
      const v = o.cache.get(n);
      const inside = v?.t === 'obj' && m.kind === 'part' && o !== scene && !holders.has(o) ? memberNames(v) : [];
      const said = inside
        .map((it) => lookup(v as Obj, it) as Member)
        .filter((it) => it.expr && it.kind !== 'let' && written(it));
      // (a part of something that holds none, none of whose values anyone asks for, is not there at all)
      if (said.length > 0 && !said.some((it) => reached.has(it))) stray(m, `${path}${n}`);
      else if (v?.t === 'obj') walk(v, `${path}${n}.`);
      else if (v?.t === 'list') {
        for (const [i, it] of v.items.entries()) if (it.t === 'obj') walk(it, `${path}${n}[${i}].`);
      } else if (v?.t === 'matter' && written(m) && !told.has(m)) {
        told.add(m);
        const names: string[] = [];
        let usual: Value | undefined;
        for (let l: Obj | null = o; l; l = l.base) {
          const name = libraryNames.get(l);
          if (name === undefined) continue;
          names.push(name);
          if (!usual && lookup(l, n)?.expr) usual = read(l, n, m.span);
        }
        if (usual?.t === 'matter')
          matters.push({ path: `${path}${n}`, span: m.span, madeFrom: names, name: n, matter: v, usual });
      }
    }
  };
  walk(scene, '');
  return { unread, matters };
}

/** where each evaluated scene was written, so the world's mistakes are shown there and not at line 1 */
const sceneSpans = new WeakMap<Obj, Span>();
/** the prelude's own list of scores, for each evaluated scene */
const preludeScores = new WeakMap<Obj, Value>();

/** each library that was read, by its text: it reads the same however many scenes stand on it */
const libraries = new Map<string, Env>();
/** The natives and the prelude's forms, which a scene can use. */
function libraryOf(prelude: string | undefined): Env {
  const had = libraries.get(prelude ?? '');
  if (had) return had;
  const env: Env = { vars: new Map(NATIVES), parent: null };
  if (prelude !== undefined) {
    // (a fault in it is the prelude's, not the scene's)
    let pre: ReturnType<typeof parse>;
    try {
      pre = parse(prelude);
      for (const l of pre.lets) {
        const v = evalExpr(l.expr, env);
        env.vars?.set(l.name, v);
        const kind = THINGS.find((k) => k === l.name);
        if (kind && v.t === 'obj') thingForms.set(v, kind);
        if (l.name === 'flower' && v.t === 'obj') flowerForms.add(v);
        if (l.name === 'grass' && v.t === 'obj') grassForms.add(v);
        if (v.t === 'obj') library.add(v);
        if (v.t === 'obj' && !libraryNames.has(v)) libraryNames.set(v, l.name);
        const piece = PIECES.find((k) => k === l.name);
        if (piece && v.t === 'obj') pieceForms.set(v, piece);
        const leaf = LEAVES.find((k) => k === l.name);
        if (leaf && v.t === 'obj') leafForms.set(v, leaf);
        const named = NAMES.find((k) => k === l.name);
        if (named && v.t === 'obj') namedForms.set(v, named);
      }
    } catch (e) {
      if (e instanceof DiagError) throw new Error(`prelude.form ${formatDiagnostic(e.diag)}`, { cause: e });
      throw e;
    }
  }
  libraries.set(prelude ?? '', env);
  return env;
}

/** Evaluate a document to its scene object; the document's lets are visible to every expression. */
export function evaluate(src: string, overrides: Overrides = {}, prelude?: string): Obj {
  afresh();
  asking = nobody();
  const doc = parse(src);
  const parent = libraryOf(prelude);
  const env: Env = { vars: new Map(), parent };
  documents.add(env);
  const scores = parent.vars?.get('scores');
  for (const l of doc.lets) env.vars?.set(l.name, evalExpr(l.expr, env));
  if (!doc.scene) fail('no-scene', doc.span, 'The document has no final expression.', 'End it with the form to show.');
  let scene = evalExpr(doc.scene, env);
  if (scene.t !== 'obj')
    return fail(
      'not-a-form',
      doc.scene.span,
      `The scene must be a form, found ${describe(scene)}.`,
      'End the document with a form.',
    );
  const names = Object.keys(overrides);
  if (names.length) {
    const decls: Decl[] = names.map((name) => {
      const x = overrides[name] as { v: number; dim: Dim };
      return {
        k: 'override',
        name,
        expr: { k: 'num', v: x.v, dim: x.dim, span: doc.scene?.span as Span },
        span: doc.scene?.span as Span,
      };
    });
    scene = extend(scene, { decls, span: doc.scene.span }, env);
  }
  asking.checking = true;
  check(scene, doc.scene.span);
  asking.checking = false;
  askedOf.set(scene, asking);
  sceneSpans.set(scene, doc.scene.span);
  if (scores) preludeScores.set(scene, scores);
  return scene;
}

/** What the page draws, read from a world: its ground's height and matter, its ocean, its sky. */
export interface World {
  height: Node;
  matter: PlainMatter; // the ground's
  soil: PlainMatter; // where no grass stands
  /** the color that the soil goes to in patches: its own, where it has one color */
  soilTo: Rgb;
  pebbles: PlainMatter; // the small stones on it
  sea: number;
  ocean: PlainMatter; // the sea's: colour, roughness, transmission
  air: PlainMatter; // the sky's: its colour tints the air
  horizon: [number, number, number];
  zenith: [number, number, number];
  river?: PlainMatter | undefined; // the water of the ground's first river
  /** the parts the page does not draw yet (rocks, grass, woodland: round 5), by path, to be said once */
  notDrawn: string[];
  views: { name: string; pan: number; tilt: number; fov: number }[];
  /** what can be begun from the page's own menu: the prelude's scores, in any world, and this one's own */
  scores: { anywhere: Leaf[]; here: Leaf[] };
  /** what is being played as the scene opens */
  playing: Leaf[];
  /** the rocks the scene writes: where each stands, how high and wide, its one number, what it is made of */
  rocks: {
    radii?: number[];
    x: number;
    z: number;
    height: number;
    width: number;
    number: number;
    matter: PlainMatter;
    /** what paints it, as lines of a program for the graphics chip (lookOf) */
    program: string;
    form?: string;
  }[];
  /** the words that stand in it */
  words: Standing[];
  whitewater: WhitewaterStroke[];
  /** the places where what lies there is moved */
  stirs: Stir[];
  /** the forms that say what a touch does: what each does, and where it is. What is drawn of one, or of a part
   * of one, names it by its path (`form`) */
  forms: { path: string; touched: Leaf; regions: Region[] }[];
  /** the people the scene writes */
  people: Person[];
  /** how high the Eye stands over the ground, metres, and how far north (degrees) the world lies */
  eyeHeight: number;
  latitude: number;
  /** the air, and when the scene opens: nothing for a scene that writes none */
  weather?: Weather | undefined;
  opening?: { date: string; hour: number } | undefined;
  growth: { grown: number };
  /** how many moons the night has */
  moons: number;
  /** the plants the scene writes one by one */
  plants: Grown[];
  /** the populations of plants, by path: each stands where the ground lets it (scene.ts plantTrees) */
  populations: { name: string; plants: Grown[] }[];
  /**
   * the grass the scene writes (the first stand): a blade's height and a tuft's width are ranges drawn by the blade's
   * own number; it stands where `where` is positive
   */
  meadow?: Stand | undefined;
  /** the populations of flowers */
  beds: Bed[];
  /** every grass stand the scene writes, in the scene's order (`meadow` is the first) */
  /** the flowers that grow over all of the meadow */
  wild: Drifts | undefined;
}
/** the clouds as shares (0 to 1), the wind in metres a second and the bearing it comes from, how much it gusts
 * (a share), and how far one sees, metres */
export interface Weather {
  cumulus: number;
  windSpeed: number;
  windFrom: number;
  windGust: number;
  visibility: number;
  aurora: number;
  mist: number;
}
/** another person: where they are and the bearing they face in the first of their poses, the poses they go through and
 * how long they hold each (s), and their age in years */
/** a matter and what paints it, as lines of a program for the graphics chip (lookOf) */
type Painting = PlainMatter & { program: string };
export interface Person {
  form?: string;
  x: number;
  z: number;
  facing: number;
  /** the pose they open in, and those that scores give them, in turn from it (rounds.ts) */
  pose: string;
  round: string[];
  age: number;
  /** their own, 0 to 1, by their number */
  chance: number;
  skin: Painting;
  clothes: Painting;
}
/** other values for some of what the world has (values.js), in the page's own words and units */
export type Change = Record<string, unknown> & { poses?: Record<number, string> };
/** a leaf is what it gives when pressed: other values, what it begins by its form's own name, or more leaves */
export type Leaf = { name: string } & Given;
/** a part of a score: a leaf that need not have a name */
export type Part = { name?: string } & Exclude<Given, { plant: Opening }>;
type Given =
  /** `duration`: how long it is, in seconds, in the score it is a part of */
  | { change: Change; duration?: number }
  | { becoming: { from: Thing; to: Thing; duration?: number } }
  | { words: { text: string; duration: number } }
  | { breath: { inhale: number; exhale: number } }
  | { bell: { pitch: number } }
  | { footprints: { interval: number } }
  | { passing: { rate: number } }
  | { silence: { duration: Length } }
  | { score: Played }
  | { heart: { interval: number; variability: number; coherence: number } }
  | { attention: { on: Attended } }
  /** (laid by the breaths beside it: arising/circled.js) */
  | { circle: Record<string, never> }
  | { plant: Opening };
/** seconds; two that it is drawn between, anew each round; or the time that is left */
type Length = number | [number, number] | 'fill';
/** what a score plays; `duration`: all its rounds together */
interface Played {
  contents: Part[];
  repeat: number | 'fill';
  duration?: Exclude<Length, 'fill'>;
  together?: true;
}
/** A plant that opens at a touch, as its form says it: laid out as the Eye has it from the south, so that a place is to
 * the Eye's right, up and toward the Eye, metres from its foot. `long`: the longest way along its strands. */
export interface Opening {
  /** each: its places with its width there, and how far along the plant it starts */
  strands: { line: [number, number, number, number][]; from: number }[];
  shoots: Shoot[];
  long: number;
}
/** a broad leaf: where it is, the way it goes (of length 1), how far along the plant, and what a touch of it does */
export interface Shoot {
  at: Way;
  way: Way;
  length: number;
  along: number;
  text?: string;
  touched?: Leaf;
}
type Way = [number, number, number];
/** a kind of flower of the meadow: how many petals, how wide one is for its length, how far they stand up (degrees),
 * the flower's width (m), its middle's share of that; its petals and its middle, each somewhere between two colours */
export interface Flower {
  petalCount: number;
  petalWidth: number;
  cup: number;
  width: number;
  middleWidth: number;
  petals: { color: Ends; transmission: number };
  middle: { color: Ends; transmission: number };
}
/** a population of flowers or of a grass in the meadow: one flower, or one tuft, to each `spacing` squared where
 * `where` is over 0, thinning within `edge` metres of where it ends; `scale` is of the flower's width, and nothing to a
 * grass. `from`: what `where` is measured from, metres */
export interface Bed {
  name: string;
  flower?: Flower;
  /** its blades' height, and their colour as it is shown */
  grass?: { height: [number, number]; color: Rgb; transmission: number };
  where: Node;
  from: { x: number; z: number };
  spacing: number;
  edge: number;
  scale: [number, number];
}
/** The meadow: the first grass written. `where` is a share (0..1) of the ground; `damping` and `lean` are shares
 * painted over it, none reading time. */
export interface Stand {
  path: string;
  height: [number, number];
  number: number;
  matter: PlainMatter;
  where: Node;
  /** the field it was written with, over 0 where the meadow is */
  over: Node;
  damping: Node;
  lean: Node;
}
/** kinds of flower that grow mingled over the meadow, in drifts; no kinds: none do */
export interface Drifts {
  flowers: Flower[];
  spacing: number;
  scale: [number, number];
}
/**
 * One number per thing (decided: round 6 item 32): a written `number` is used;
 * an omitted one is a hash of the part's path. TODO(Shawn): the rule is not decided (a sub-stream of the parent's
 * number by the path is the proposal); this is today's, the path's hash alone.
 */
const numberOf = (o: Obj, path: string, at: Span): number => {
  const v = given(o, 'number', at);
  if (v) {
    // (the seed is 32 bits on the graphics card: any other number would be drawn as one it isn't)
    if (v.t === 'num' && v.dim === 'none' && Number.isInteger(v.v) && Math.abs(v.v) < 2 ** 31) return v.v;
    const what = v.t === 'num' && v.dim === 'none' ? `${v.v}` : describe(v);
    const whole = 'a whole number under 2147483648, as it is a random seed';
    fail(
      'type-mismatch',
      lookup(o, 'number')?.span ?? at,
      `The number of "${path}" must be ${whole}, and it is ${what}.`,
      'Write number = 7, or leave it out.',
    );
  }
  return Number.parseInt(cyrb53(path).slice(-7), 16) % 1_000_003;
};
const worldValue = <K extends Value['t']>(o: Obj, name: string, t: K, at: Span): Extract<Value, { t: K }> => {
  const v = read(o, name, at);
  return v.t === t
    ? (v as Extract<Value, { t: K }>)
    : fail('type-mismatch', at, `"${name}" must be ${t}, found ${describe(v)}.`, `Check ${name}.`);
};
const whitewaterOf = (v: Obj, at: Span): WhitewaterStroke | undefined => {
  if (!(lookup(v, 'from') && lookup(v, 'to') && lookup(v, 'width') && lookup(v, 'bend') && lookup(v, 'cover')))
    return undefined;
  const from = worldValue(v, 'from', 'place', at);
  const to = worldValue(v, 'to', 'place', at);
  const width = worldValue(v, 'width', 'num', at).v;
  const bend = worldValue(v, 'bend', 'num', at).v;
  const cover = worldValue(v, 'cover', 'num', at).v;
  if (width <= 0 || cover < 0 || cover > 1 || (from.x === to.x && from.z === to.z))
    fail(
      'type-mismatch',
      at,
      'A whitewater stroke needs a positive width, different endpoints and cover from 0 to 1.',
      'Set from, to, width and cover on the whitewater stroke.',
    );
  return { from: [from.x, from.z], to: [to.x, to.z], width, bend, cover };
};
type Rock = World['rocks'][number];
type Spot = { x: number; z: number };
/** a thing's mistake: shown at the member that made it where the thing wrote one, else where the thing is written */
const wrongIn =
  (v: Obj, kind: string, path: string, at: Span) =>
  (n: string, what: string, write: string): never =>
    fail('type-mismatch', v.members.get(n)?.span ?? at, `The ${kind} "${path}" needs ${what}.`, `Write ${write}.`);
/** what a form gives for a member; nothing where an input is declared and nobody gave it a value */
const given = (v: Obj, n: string, at: Span): Value | undefined => (lookup(v, n)?.expr ? read(v, n, at) : undefined);
/** the prelude's forms that stand somewhere, by the form itself: whatever is made from one is that thing */
const THINGS = ['rock', 'person', 'plant', 'stir'] as const;
const thingForms = new WeakMap<Obj, (typeof THINGS)[number]>();
const PIECES = ['strand', 'shoot'] as const;
/** what a plant is drawn as: the prelude's forms, by the form itself */
const pieceForms = new WeakMap<Obj, (typeof PIECES)[number]>();
/** the prelude's forms a leaf may be, by the form itself, beside what gives other values (values.js) */
const LEAVES = [
  'becoming',
  'footprints',
  'bell',
  'attention',
  'passing',
  'heart',
  'breath',
  'silence',
  'score',
] as const;
/** what can become something else beside the people: the prelude's forms, by the form itself */
const NAMED = {
  ...{ sun: 'placed', moon: 'placed', stars: 'placed', flowers: 'placed' },
  // (nowhere until a becoming lays them)
  ...{ circle: 'laid', words: 'laid' },
} as const;
type Named = keyof typeof NAMED;
type Placed = { [N in Named]: (typeof NAMED)[N] extends 'placed' ? N : never }[Named];
const NAMES = Object.keys(NAMED) as Named[];
const isPlaced = (one: Named): one is Placed => NAMED[one] === 'placed';
const namedForms = new WeakMap<Obj, Named>();
/** every form of the prelude's */
const library = new WeakSet<Obj>();
/** one of them, words by what they say, or a person by their number among the world's people */
export type Thing = Exclude<Named, 'words'> | { words: string } | { person: number } | { shown: Region[] };
/**
 * A round piece of the world, metres east and south: what a form takes up there. `on` says what of it is the form's:
 * the water of a stream, the sea, the land itself, or what rises from the land to so many metres.
 */
export interface Region {
  x: number;
  z: number;
  r: number;
  on: 'water' | 'sea' | 'land' | number;
}
/**
 * Where a form is, read from what it says of itself and not from what kind it is: water from its course or its level,
 * what stands from its place and height, the ground from its place and radius, and an object from its parts. Nothing,
 * when it says no place. (its path, for what is many: each stands where its own seed puts it)
 */
function regionsOf(v: Obj, at: Span, o: Stood = LOOSE): Region[] {
  return regionsIn(v, at, o.path).map((one) => (one.r < 1e6 ? { ...one, x: one.x + o.x, z: one.z + o.z } : one));
}
// A radius at each height. Join 128 equal intervals by straight lines. The page revolves
// these samples, and the same widest ring bounds the form when it becomes another.
function profileOf(v: Obj, at: Span) {
  if (kindOf(v) || !lookup(v, 'radius') || !lookup(v, 'height') || !lookup(v, 'where')) return;
  if (objParts(v).length)
    return fail(
      'type-mismatch',
      at,
      'A form with a radius and a height is a round thing itself, so it cannot carry parts.',
      'Write its radius and height in a part of their own, beside the others.',
    );
  const h = given(v, 'height', at);
  const radius = given(v, 'radius', at);
  const span = lookup(v, 'radius')?.span ?? at;
  if (h?.t !== 'num' || h.dim !== 'length' || !Number.isFinite(h.v) || h.v <= 0)
    return fail('type-mismatch', at, 'A round form needs a positive height.', 'Write height = 1m.');
  if (!radius || (radius.t === 'fn' && radius.params.length !== 1))
    return fail('type-mismatch', span, 'Give a radius or a function of one height.', 'Write radius = (y) => 2cm.');
  const radii = Array.from({ length: 129 }, (_, i) => {
    const y = (h.v * i) / 128;
    const r =
      radius.t === 'fn'
        ? evalExpr(radius.body, {
            vars: new Map<string, Value>([[radius.params[0] as string, { t: 'num', dim: 'length', v: y }]]),
            parent: radius.env,
          })
        : radius;
    if (r.t !== 'num' || r.dim !== 'length' || !Number.isFinite(r.v) || r.v < 0)
      return fail(
        'type-mismatch',
        span,
        `At a height of ${Number(y.toPrecision(3))} m the radius must be a length of 0 or more, and it is ${
          r.t === 'num' && r.dim === 'length' ? `${Number(r.v.toPrecision(3))} m` : describe(r)
        }.`,
        'Write a formula that stays at 0 or over, as radius = (y) => 2cm.',
      );
    return r.v;
  });
  const width = 2 * Math.max(...radii);
  if (!width) return fail('type-mismatch', span, 'Every radius is zero.', 'Give the form some width, as radius = 2cm.');
  return { height: h.v, width, radii };
}

/** the ground a field is over 0 on, in rounds; none, where it ends nowhere */
function patchOf(where: Node): Region[] {
  const box = boxOf(where);
  if (!box) return [];
  const [x0, z0, x1, z1] = box;
  const step = Math.max(x1 - x0, z1 - z0) / 12;
  if (!(step > 0)) return [];
  const places = Array.from({ length: 144 }, (_, i) => [
    x0 + ((i % 12) + 0.5) * step,
    z0 + (Math.floor(i / 12) + 0.5) * step,
  ]);
  return (places as [number, number][])
    .filter((place) => evalField(where, place) > 0)
    .map(([x, z]) => ({ x, z, r: 0.75 * step, on: 'land' }));
}
function regionsIn(v: Obj, at: Span, path: string): Region[] {
  const has = (n: string): Value | undefined => (lookup(v, n)?.expr ? read(v, n, at) : undefined);
  const metres = (n: string): number | undefined => {
    const x = has(n);
    return x?.t === 'num' && x.dim === 'length' ? x.v : undefined;
  };
  const course = has('course');
  if (course?.t === 'course' && lookup(v, 'depth')) {
    const own = course.values as Record<string, number[] | undefined>;
    const wide = own['width'] ?? course.knots.map(() => metres('width') ?? 6);
    return course.knots.slice(1).flatMap(([x1, z1], i) => {
      const [x0, z0] = course.knots[i] as [number, number];
      const [w0, w1] = [wide[i] as number, wide[i + 1] as number];
      const many = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / Math.max(w0, w1));
      return Array.from({ length: many }, (_, k): Region => {
        const t = (k + 0.5) / many;
        // (wide enough for the bends between two places it is written at)
        return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, r: 1.2 * (w0 + (w1 - w0) * t), on: 'water' };
      });
    });
  }
  // (hills have a level they rise from, which is no sea's, and are where their own pins are)
  if (lookup(v, 'relief'))
    return objParts(v).flatMap((n) => {
      const one = read(v, n, at);
      return one.t === 'obj' ? regionsOf(one, at, { ...EYE, path: `${path}.${n}` }) : [];
    });
  if (lookup(v, 'level') && !lookup(v, 'where') && !lookup(v, 'shoreline')) return [{ x: 0, z: 0, r: 1e6, on: 'sea' }];
  if (lookup(v, 'of')) {
    const of = given(v, 'of', at);
    if (of?.t === 'list' || (of?.t === 'obj' && (isFlower(of) || isGrass(of))))
      return patchOf(spreadOf(v, at, wrongIn(v, 'population', path, at)).where);
    const { plants, rocks } = membersOf(v, path, at);
    return [...plants, ...rocks].map(standing);
  }
  // (a height at every place is the land's own)
  if (has('height')?.t === 'field') return [{ x: 0, z: 0, r: 1e6, on: 'land' }];
  const where = has('where');
  const carries = carriesFrom(v, at);
  if (where?.t === 'place' && !carries) {
    const profile = profileOf(v, at);
    if (profile) return [standing({ x: where.x, z: where.z, ...profile })];
    const height = metres('height');
    const radius = metres('radius');
    if (height === undefined) return radius === undefined ? [] : [{ x: where.x, z: where.z, r: radius, on: 'land' }];
    return [standing({ x: where.x, z: where.z, height, width: metres('width') ?? height })];
  }
  return objParts(v).flatMap((n) => {
    const one = read(v, n, at);
    return one.t === 'obj' ? regionsOf(one, at, { ...(carries ?? EYE), path: `${path}.${n}` }) : [];
  });
}
/** where the Eye stands, which places are measured from unless something carries them */
const EYE: Spot = { x: 0, z: 0 };
/** an object with a place and parts carries them: their places are measured from its own. Its place, or nothing */
function carriesFrom(v: Obj, at: Span): Spot | undefined {
  if (kindOf(v) || lookup(v, 'of') || objParts(v).length === 0 || !lookup(v, 'where')?.expr) return undefined;
  const w = read(v, 'where', at);
  return w.t === 'place' && w.h === undefined ? { x: w.x, z: w.z } : undefined;
}
const standing = (one: { x: number; z: number; height: number; width?: number }): Region => ({
  ...{ x: one.x, z: one.z, r: (one.width ?? one.height) / 2, on: one.height },
});
/** what attention may rest on: a form with a place, or the middle of a view the world lists */
export type Attended =
  | Placed
  | { person: number }
  | { shown: Region[] }
  | { view: { pan: number; tilt: number; fov: number } };
const whose = new WeakMap<object, Obj>();
/** of every form that stands in the world, what carries it: the place its own is measured from. One written once with
 * let and put in two objects has two */
const carriedAt = new WeakMap<Obj, Stood[]>();
/** where a form's place is measured from, and its path */
type Stood = Spot & { path: string };
/** a form that is written in a leaf, and is no part of the world */
const LOOSE: Stood = { ...EYE, path: 'where it is' };
/** every form that is a part of this one, or of its parts: its path, and what its place is measured from */
function placedIn(o: Obj, at: Span, path = '', from: Spot = EYE): { path: string; v: Obj; from: Spot; span: Span }[] {
  return objParts(o).flatMap((n) => {
    const v = read(o, n, at);
    if (v.t !== 'obj') return [];
    carriedAt.set(v, [...(carriedAt.get(v) ?? []), { ...from, path: `${path}${n}` }]);
    const own = carriesFrom(v, at);
    const inside = own ? { x: from.x + own.x, z: from.z + own.z } : from;
    const span = lookup(o, n)?.span ?? at;
    return [{ path: `${path}${n}`, v, from, span }, ...placedIn(v, at, `${path}${n}.`, inside)];
  });
}
/** Those that say what a touch does. One with no place is left out, and drawn.ts tells of it. */
function formsOf(scene: Obj, at: Span): World['forms'] {
  const all = placedIn(scene, at);
  // (a person is where they are now, and has no regions, nor has a group of them)
  const alive = all.filter(({ v }) => kindOf(v) === 'person').map(({ path }) => `${path}.`);
  return all
    .filter(({ v }) => lookup(v, 'touched')?.expr)
    .flatMap(({ path, v, from, span }) => {
      const regions = regionsOf(v, at, { ...from, path });
      if (!regions.length && !alive.some((one) => one.startsWith(`${path}.`))) return [];
      return [{ path, touched: touchedIn(v, path, span), regions }];
    });
}
function takesPart(v: Obj): Named | { person: number } | undefined {
  for (let l: Obj | null = v; l; l = l.base) {
    const named = namedForms.get(l);
    if (named) return named;
  }
  if (kindOf(v) !== 'person') return undefined;
  const thing = { person: -1 }; // (numbered by `listed`, when the world's people are known)
  whose.set(thing, v);
  return thing;
}
/** the prelude's `flower`, in each world read */
const flowerForms = new WeakSet<Obj>();
const isFlower = (v: Obj): boolean => flowerForms.has(v) || (v.base !== null && isFlower(v.base));
const grassForms = new WeakSet<Obj>();
const isGrass = (v: Obj): boolean => grassForms.has(v) || (v.base !== null && isGrass(v.base));
/** (told to whoever writes it as it was until 2026-12-26: a whole meadow, with its flowers) */
const GRASS_IS_A_TUFT =
  'A grass is one tuft. Write part meadow = population { of = grass; where = inland(coast.course, 2m); edge = 50cm; ' +
  'spacing = 7cm } and part wildflowers = population { of = [poppy, cornflower]; drifts = true; ' +
  'where = meadow.where; spacing = 9cm }.';
/** whether the scene itself writes a member of a form, and not the prelude */
const wrote = (v: Obj, n: string): boolean =>
  !library.has(v) && (Boolean(v.members.get(n)?.expr) || (v.base !== null && wrote(v.base, n)));
const leafForms = new WeakMap<Obj, (typeof LEAVES)[number]>();
const kindOf = (v: Obj): (typeof THINGS)[number] | undefined => {
  for (let l: Obj | null = v; l; l = l.base) {
    const kind = thingForms.get(l);
    if (kind) return kind;
  }
  return undefined;
};
const GLOWS_ON = 'Write no glow in it. A rock, a plant, skin and clothes can glow.';
/** A matter as what draws it has it. Between two colours it is `share` of the way, 0 to 1; with none it must be one. */
function plainIn(m: Matter, what: string, at: Span, share?: number): PlainMatter {
  if (glows(m))
    fail('not-yet', at, `Nothing draws the glow of ${what.charAt(0).toLowerCase() + what.slice(1)} yet.`, GLOWS_ON);
  const [least, ...others] = lightOf(m.transmission).flat();
  const color = partOf(m, 'color') as Color | Colors;
  if (others.some((x) => x !== least) || (color.t === 'colors' && share === undefined))
    fail(
      'type-mismatch',
      at,
      `${what} takes ${share === undefined ? 'one color and ' : ''}a plain transmission.`,
      'Write a plain number for it, such as 0' +
        (share === undefined
          ? ': let mine = matter { color = color(0.5, 0.05, 90°, 1) } above the world, and mine here. ' +
            'Ranges are for plants and rocks.'
          : '.'),
    );
  return {
    ...{ color: shown(along(color, num(share ?? 0)) as Color), roughness: m.roughness, transmission: least as number },
    layers: m.layers.map((l) => ({ ...l, matter: plainIn(l.matter, what, at, share) })),
  };
}
/** the colour a form gives, as the screen has it */
const colourIn = (o: Obj, n: string, at: Span): Rgb =>
  ofLight(lookup(o, n)?.span ?? at, () => shown(worldValue(o, n, 'color', at)));
/** the matter a form gives for a member that takes one colour and a plain transmission */
const matterIn = (o: Obj, n: string, what: string, at: Span, share?: number): PlainMatter =>
  plainIn(worldValue(o, n, 'matter', at), what, o.members.get(n)?.span ?? at, share);
/** one that nothing lies on besides, and nothing shines through */
function bareIn(o: Obj, n: string, what: string, at: Span, share?: number): PlainMatter {
  if (!lookup(o, n))
    fail(
      'unbound-input',
      at,
      `${what} is not said.`,
      `Write input ${n}: Matter = plain in it, or make it from ground.`,
    );
  const m = matterIn(o, n, what, at, share);
  if (m.layers.length || m.transmission !== 0)
    fail(
      'type-mismatch',
      o.members.get(n)?.span ?? at,
      `${what} takes one matter that lets no light by.`,
      `Write ${n} = mine, with let mine = matter { color = color(0.54, 0.04, 80°, 1) } above the world.`,
    );
  return m;
}
/** What a solid form is of, by its member `name`: of a range of colours it has the one at its `chance`, and a
 * function of the spot is a program, tried at these heights. `usual`: what it is of when the form doesn't say. */
function solidIn(
  on: Painted,
  v: Obj,
  name: string,
  at: Span,
  { closed, heights, usual }: { closed: string[]; heights: number[]; usual: () => Matter },
): (chance?: number) => { matter: PlainMatter; program: string } {
  const m = given(v, name, at);
  if (m?.t !== 'fn' && !(m?.t === 'matter' && glows(m))) {
    const its = m?.t === 'matter' ? m : usual();
    const { called } = PAINTED[on];
    const what = called.charAt(0).toUpperCase() + called.slice(1);
    return (chance) => ({ matter: plainIn(its, what, v.members.get(name)?.span ?? at, chance), program: PLAIN });
  }
  const { program, tries, roughness } = lookOf(on, name, v, v, closed, at);
  for (const height of heights) tries(height);
  // (its program has every colour it is of: this one is read by nothing, and would show)
  const matter: PlainMatter = { color: [1, 0, 1], roughness, transmission: 0, layers: [] };
  return () => ({ matter, program });
}
/** these rocks of one form, and what each is of */
function rocksOf<T extends Pick<Rock, 'number' | 'height'>>(v: Obj, all: readonly T[], at: Span, usual: () => Matter) {
  const tall = all.map((one) => one.height);
  const heights = [Math.min(...tall), Math.max(...tall)];
  const its = solidIn('rock', v, 'matter', at, { closed: ['where', 'width', 'number'], heights, usual });
  return all.map((one) => ({ ...one, ...its(formChance(one.number)) }));
}
/** a colour and the light it lets by, each between two, in linear light */
interface Ended {
  color: Ends;
  transmission: Ends;
}
/** One matter of a plant's: how it looks, as lines of a program for the graphics chip (lookOf), and the colours the
 * program reads: what it is of, and what the plant's foliage turns to. */
export interface PlantMatter {
  program: string;
  paints: [Ended, Ended];
}
/** What a plant looks like, and all else that those written alike share: its foliage, what that turns to in
 * autumn, if it does, and the share of it that falls; what its pieces are of, by their numbers, its foliage first. */
export interface Look extends Kin {
  foliage: Ended;
  autumn?: Ended;
  leafFall: number;
  matters: PlantMatter[];
}
/** The program of every plain matter: it is of its own colours, each plant somewhere between their ends. */
const PLAIN =
  'return Painted(mix(foliage.from_, foliage.to, spot.formChance), ' +
  'mix(foliage.letsFrom, foliage.letsTo, spot.formChance), vec3f(0.0));';
const endedOf = (m: Matter): Ended => ({ color: lightOf(m.color), transmission: lightOf(m.transmission) });
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** with more, each has patches finer than a far pixel (crates/arising/src/meadow.rs, MOST) */
const FLOWERS_MOST = 12;
/** The kinds a population in drifts is of. Nothing draws a smaller patch yet, so they grow where the meadow does. */
function driftsOf(v: Obj, list: Value[], meadow: Stand | undefined, path: string, at: Span): Drifts {
  const wrong = wrongIn(v, 'population', path, at);
  const eg = 'of = [poppy, cornflower]';
  if (list.length === 0 || list.length > FLOWERS_MOST)
    return wrong('of', `one to ${FLOWERS_MOST} kinds of flower in its list`, eg);
  const drifts = given(v, 'drifts', at);
  if (drifts?.t !== 'bool' || !drifts.v)
    return wrong('drifts', 'a list to grow in drifts, for nothing scatters one evenly yet', 'drifts = true');
  const flowers = list.map((one, i) =>
    one.t === 'obj' && isFlower(one)
      ? flowerOf(one, `${path}.of[${i}]`, v.members.get('of')?.span ?? at)
      : wrong('of', `each in its list made from flower, not ${describe(one)}`, eg),
  );
  if (!meadow)
    return wrong('where', 'a meadow to grow in, written before it', 'part meadow = population { of = grass; ... }');
  if (wrote(v, 'edge')) wrong('edge', 'no edge of its own: it ends as the meadow does', 'it without its edge');
  const { where, spacing, scale } = spreadOf(v, at, wrong);
  if (!alike(where, meadow.over))
    wrong(
      'where',
      'to grow where the meadow does, for nothing draws drifts over less yet',
      `where = ${meadow.path}.where`,
    );
  tuftsFor(spacing, 'one flower to a tuft of the grass', wrong);
  return { flowers, spacing, scale };
}
function flowerOf(v: Obj, path: string, own: Span): Flower {
  const wrong = wrongIn(v, 'flower', path, own);
  const share = (n: string, range: readonly [number, number], eg: string): number =>
    between(v, n, range, 'none', own, wrong, `${n} = ${eg}`);
  const matter = (n: string): Flower['petals'] => {
    const m = given(v, n, own);
    const eg = `${n} = mine, with let mine = matter { color = color(0.63, 0.2, 35°, 1) } above the world`;
    if (m?.t !== 'matter' || m.layers.length) return wrong(n, `${n} made of one matter`, eg);
    if (glows(m)) return wrong(n, `no glow in its ${n}, which nothing draws yet`, `${n} without its glow`);
    const { color, transmission } = endedOf(m);
    if (new Set(transmission.flat()).size > 1) return wrong(n, `${n} with a plain transmission`, eg);
    return { color, transmission: transmission[0][0] };
  };
  const petalCount = share('petalCount', [1, 10], '5');
  if (!Number.isInteger(petalCount)) return wrong('petalCount', 'a whole number of petals', 'petalCount = 5');
  return {
    petalCount,
    petalWidth: share('petalWidth', [0.01, 4], '0.85'),
    cup: between(v, 'cup', [0, 90], 'angle', own, wrong, 'cup = 20°'),
    width: between(v, 'width', [0.001, 1], 'length', own, wrong, 'width = 6cm'),
    middleWidth: share('middleWidth', [0, 1], '0.2'),
    petals: matter('petals'),
    middle: matter('middle'),
  };
}
/** what a stand of grass is: its blades' matter, one with nothing on it */
function bladesOf(v: Obj, path: string, at: Span): PlainMatter {
  const m = matterIn(v, 'matter', 'Grass', at);
  return m.layers.length
    ? wrongIn(
        v,
        'grass',
        path,
        lookup(v, 'matter')?.span ?? at,
      )(
        'matter',
        'one matter for its blades, with nothing lying on it',
        'matter = mine, with let mine = matter { color = color(0.47, 0.09, 125°, 1) } above the world',
      )
    : m;
}
/** the tallest a sown grass may be, metres */
const GRASS_HIGHEST = 2;
function rangeIn(v: Obj, n: string, at: Span): [number, number] {
  const r = read(v, n, at);
  return r.t === 'range'
    ? [r.lo, r.hi]
    : fail('type-mismatch', at, `"${n}" must be a range, found ${describe(r)}.`, `Write ${n} = 10cm..36cm.`);
}
/** The meadow, from the population that says it: `of`, one tuft of it. */
function meadowOf(v: Obj, of: Obj, path: string, at: Span): Stand {
  const wrong = wrongIn(v, 'population', path, at);
  const { where, spacing, edge } = spreadOf(v, at, wrong);
  if (Math.abs(spacing - 0.07) > 1e-6)
    wrong('spacing', 'the meadow to have every tuft, 7 cm apart, for nothing draws it thinner yet', 'spacing = 7cm');
  if (!(edge > 0)) wrong('edge', 'an edge over 0 m for the meadow', 'edge = 50cm');
  // a share: a field of plain numbers, or a plain number (every place)
  const share = (n: string): Node => {
    const sp = lookup(of, n)?.span ?? at;
    const r = read(of, n, sp);
    if (r.t === 'num' && r.dim === 'none') return flat(r.v);
    if (r.t === 'field' && r.dim === 'none') return r.node;
    return fail(
      'dimension-mismatch',
      sp,
      `${path}.of.${n} must be a share (a plain number or a field of plain numbers), found ${describe(r)}.`,
      'Write a number from 0 to 1, or a field of them.',
    );
  };
  return {
    path,
    number: numberOf(v, path, at),
    ...tuftOf(v, of, path, at),
    where: smoothstepOf(0, edge, where),
    over: where,
    // (read when asked for: not every page draws these, and what nobody asks for is told, straysIn)
    get damping() {
      return share('damping');
    },
    get lean() {
      return share('lean');
    },
  };
}
/** a plant the scene writes, and what it looks like */
export type Grown = Plant & { look: Look; form?: string };
/**
 * A form that stands somewhere, a rock or a plant, by the form it is made from: anything it lacks is a mistake.
 * Nothing, for a form made from neither.
 * `spot`: where it stands, when a population says so; `at`: where its part is written.
 */
function thingOf(
  v: Obj,
  path: string,
  at: Span,
  spot?: Spot,
  from: Spot = EYE,
):
  | { plant: Grown; trunkWidth: TrunkWidth; tries: Tries }
  | { rock: Omit<Rock, 'matter' | 'program'> }
  | { person: Person }
  | { stir: Stir }
  | undefined {
  const kind = kindOf(v);
  if (!kind) return undefined;
  const wrong = wrongIn(v, kind, path, at);
  const stands = (): Spot => {
    if (spot) return spot;
    const w = given(v, 'where', at);
    if (w?.t !== 'place' || w.h !== undefined)
      return wrong('where', 'a place on the ground, with no height of its own', 'where = @N/10m');
    return { x: from.x + w.x, z: from.z + w.z };
  };
  const metres = (n: string, write: string): number => {
    const x = given(v, n, at);
    return x?.t === 'num' && x.dim === 'length' && x.v > 0 ? x.v : wrong(n, `a ${n} in metres, over 0`, write);
  };
  const { x, z } = stands();
  if (kind === 'person') return { person: personOf(v, path, x, z, at, wrong) };
  if (kind === 'stir') return { stir: stirOf(v, x, z, at, wrong) };
  const number = numberOf(v, path, at);
  const height = metres('height', 'height = 1m');
  if (kind === 'rock') return { rock: { x, z, height, width: metres('width', 'width = 1m'), number } };
  const crownBase = given(v, 'crownBase', at);
  if (crownBase?.t !== 'num' || crownBase.dim !== 'length' || !(crownBase.v >= 0))
    return wrong('crownBase', 'a crownBase in metres, 0 or more', 'crownBase = 1m');
  if (crownBase.v >= height)
    wrong(
      'crownBase',
      `its crown to begin below its top: crownBase is ${crownBase.v} m, and height ${height} m`,
      `crownBase = ${Number((height / 4).toPrecision(2))}m`,
    );
  const { look, given: own, trunkWidth, tries, leaves } = madeOf(v, at, wrong);
  const one = {
    kind,
    x,
    z,
    height,
    width: metres('width', 'width = 1m'),
    crownBase: crownBase.v,
    number,
    look,
    given: own,
    ...(leaves.length > 0 && { leaves }),
  };
  const plant = { ...one, trunkWidth: trunkWidth(one) };
  tried(plant, at);
  tries(plant.height);
  return { plant, trunkWidth, tries };
}
/** the plants drawn once already, by their programs and what these were run with: so many are remembered */
const drawnOnce = new Map<string, Set<string>>();
const REMEMBERED = 2000;
let remembered = 0;
/** Draws a plant once, as it is read: what can't be drawn is told where it is written, and not when it is seen. */
function tried(plant: Grown, at: Span): void {
  const { look, x, z, height, width, crownBase, number, given: its } = plant;
  const had = drawnOnce.get(look.program) ?? new Set();
  const one = JSON.stringify([look.given, its, x, z, height, width, crownBase, number]);
  if (had.has(one)) return;
  try {
    plantOf({ ...plant, foot: [x, -1.7, z], slope: [0, 0] });
  } catch (e) {
    if (e instanceof FieldError)
      fail(
        'bad-call',
        at,
        `${e.message}.`,
        'Look at the places, widths, lengths and counts its strands and shoots are given.',
      );
    throw e;
  }
  if (++remembered > REMEMBERED) {
    drawnOnce.clear();
    remembered = 0;
  }
  drawnOnce.set(look.program, had.add(one));
}
/** how wide a plant's trunk is, by its own number and lengths */
type TrunkWidth = (one: Omit<Grown, 'trunkWidth'>) => number;
/** what each plant has of its own, beside what its form adds */
const OWN = ['height', 'width', 'crownBase', 'trunkWidth'];
function matterOf(o: Obj, n: string, from: Span): Ended {
  const m = read(o, n, from);
  return m.t === 'matter' && !m.layers.length
    ? endedOf(m)
    : fail(
        'type-mismatch',
        lookup(o, n)?.span ?? from,
        `The ${n} is ${describe(m)}, and must be one matter.`,
        isOpen(m) ? ROUND : 'Use matter { ... }.',
      );
}
const BROAD = 'broad leaf';
const SHOOTS = [...SHOOT_PICTURES, BROAD];
/** Writes a plant's pieces in its program: what draws one on a limb, a number of it, and the matters they are of. */
function piecesFrom<L>(
  from: Span,
  foliage: PlantMatter,
  matterFor: (on: 'shoot' | 'strand', o: Obj) => PlantMatter,
  /** what a broad leaf says and does: no numbers, so the program has only its number among its plant's */
  leafFor: (o: Obj) => L,
): {
  leaves: L[];
  draw: (one: Value, limb: string) => void;
  number: (o: Obj, n: string, dim: Dim) => string;
  matters: PlantMatter[];
  kept: () => () => void;
} {
  const matters = [foliage];
  const leaves: L[] = [];
  const kept = (): (() => void) => {
    const [many, said] = [matters.length, leaves.length];
    return () => {
      matters.length = many;
      leaves.length = said;
    };
  };
  /** which of the plant's matters a piece is of */
  const matter = (on: 'shoot' | 'strand', o: Obj): number => {
    const its = matterFor(on, o);
    const known = matters.findIndex((one) => alike(one, its));
    return known >= 0 ? known : matters.push(its) - 1;
  };
  const picture = (o: Obj, known: readonly string[]): number => {
    const x = lookup(o, 'picture')?.expr ? read(o, 'picture', from) : undefined;
    const which = x?.t === 'str' ? known.indexOf(x.v) : -1;
    if (x && which < 0)
      fail(
        'type-mismatch',
        lookup(o, 'picture')?.span ?? from,
        `There is no picture ${x.t === 'str' ? `"${x.v}"` : `by ${describe(x)}`} here.`,
        isOpen(x) ? ROUND : `Write one of ${known.map((one) => `"${one}"`).join(', ')}.`,
      );
    return which;
  };
  const number = (o: Obj, n: string, dim: Dim): string => {
    const x = settled(read(o, n, from));
    if (x.t !== 'num' || x.dim !== dim)
      return fail(
        'type-mismatch',
        lookup(o, n)?.span ?? from,
        `Expected ${DIMS[dim]}, found ${describe(x)}.`,
        'Give one.',
      );
    return codeOf(x);
  };
  /** east, up and south of its foot */
  const place = (o: Obj, n: string): string => {
    const p = settled(read(o, n, from));
    if (p.t !== 'place')
      return fail(
        'type-mismatch',
        lookup(o, n)?.span ?? from,
        `Expected a place, found ${describe(p)}.`,
        'Use place().',
      );
    const [x, z, h] = partsOf(p);
    return `[${[x, h ?? num(0), z].map(codeOf).join()}]`;
  };
  let limbs = 0;
  const draw = (one: Value, limb: string): undefined => {
    let piece: (typeof PIECES)[number] | undefined;
    for (let l = one.t === 'obj' ? one : null; l && !piece; l = l.base) piece = pieceForms.get(l);
    if (one.t !== 'obj' || !piece)
      return fail(
        'type-mismatch',
        from,
        `A plant is made of strands and shoots, not ${describe(one)}.`,
        'Write strand {...}.',
      );
    if (piece === 'shoot' && picture(one, SHOOTS) === SHOOT_PICTURES.length) {
      const its = [
        place(one, 'where'),
        place(one, 'toward'),
        number(one, 'length', 'length'),
        limb,
        leaves.push(leafFor(one)) - 1,
      ];
      doing(`pen.leaf(${its.join()});`);
      return;
    }
    for (const n of ['text', 'touched'])
      if (lookup(one, n)?.expr)
        fail(
          'not-yet',
          lookup(one, n)?.span ?? from,
          `Nothing draws the ${n} of a ${piece} yet, unless it is a "broad leaf".`,
          'Write it on a shoot { picture = "broad leaf" }.',
        );
    if (piece === 'shoot') {
      const which = picture(one, SHOOT_PICTURES);
      const how = [number(one, 'starts', 'length'), matter('shoot', one), which, place(one, 'outward')].join();
      doing(
        `pen.shoot(${place(one, 'where')},${place(one, 'toward')},${number(one, 'length', 'length')},${limb},${how});`,
      );
      return;
    }
    const line = read(one, 'through', from);
    if (line.t === 'many' || line.t === 'either')
      fail('type-mismatch', from, `A strand's places can't be ${describe(line)}.`, 'Count them by a plain number.');
    if (line.t !== 'list' || line.items.length < 2)
      return fail(
        'type-mismatch',
        from,
        'A strand runs through two places or more.',
        'through = [{ where; width }, ...]',
      );
    const knots = flatly(line).map((k) =>
      k.t === 'obj'
        ? `[${place(k, 'where')},${number(k, 'width', 'length')}]`
        : fail('type-mismatch', from, `A strand runs through { where; width }, not ${describe(k)}.`, 'Give both.'),
    );
    const spreads = read(one, 'spreads', from);
    if (spreads.t === 'bool' && spreads.code) notSettled();
    if (spreads.t !== 'bool' || spreads.code)
      return fail(
        'type-mismatch',
        from,
        'Whether a strand spreads is true or false, from the start.',
        'spreads = true',
      );
    if (spreads.v && (one.members.has('starts') || one.members.has('pace')))
      fail(
        'type-mismatch',
        from,
        'A strand that spreads is there from the start.',
        'Write no starts and no pace in it.',
      );
    const inside = read(one, 'contents', from);
    const holds = inside.t !== 'list' || inside.items.length > 0;
    const held = holds ? `limb${limbs++}` : limb;
    const how = [number(one, 'starts', 'length'), number(one, 'pace', 'none'), matter('strand', one)];
    how.push(`${picture(one, BARK_PICTURES)}`, `{holds:${holds},spreads:${spreads.v}}`);
    doing(`${holds ? `const ${held}=` : ''}pen.strand([${knots.join()}],${limb},${how.join()});`);
    through(inside, (x) => draw(x, held), kept);
  };
  return { draw, number, matters, leaves, kept };
}
/** a form's programs, the matters its pieces are of, and the members they were written from */
interface Written {
  program: string;
  /** what tries each of its matters, by its program */
  tries: Map<string, Tries>;
  trunk: (one: Record<string, number>, w: typeof WORK) => number;
  matters: PlantMatter[];
  /** what its broad leaves say and do, by the numbers the program has them by */
  leaves: Said[];
}
/** what one plant's programs may read beside its open numbers: another that has the same can share them */
interface Read {
  same: string;
  members: Map<string, Member | null>;
}
const programsOf = new WeakMap<Member, (Read & { of: Written })[]>();
/** how many of one form's are kept: the latest */
const PROGRAMS = 8;
/** A form's programs, written once for all plants that say the same in all but their own numbers, which are open. */
function writtenOnce(
  v: Obj,
  open: Record<string, Dim>,
  foliage: PlantMatter,
  write: (reads: Set<string>) => Written,
): Written {
  const contents = lookup(v, 'contents') as Member;
  const names = memberNames(v)
    .filter((n) => !(n in open))
    .sort();
  const same = JSON.stringify([open, names, foliage]);
  const had = programsOf.get(contents) ?? [];
  const shared = had.find(
    (kin) => kin.same === same && [...kin.members].every(([n, member]) => lookup(v, n) === member),
  );
  if (shared) return shared.of;
  const reads = new Set<string>();
  const of = write(reads);
  // (each stands in its own place, and is touched in its own way: that matters only if a program reads it)
  const mine = names.filter((n) => reads.has(n) || (n !== 'where' && n !== 'touched'));
  const one = { same, members: new Map(mine.map((n) => [n, lookup(v, n)])), of };
  programsOf.set(contents, [one, ...had].slice(0, PROGRAMS));
  return of;
}
/** what a spot says on what is solid */
const SOLID = { where: 'place', height: 'length', upward: 'none', formChance: 'none', finest: 'length' } as const;
/** What a function of the spot can paint: what each is called and is part of, what a spot says there and its unit, the
 * one roughness it is drawn with (a rock, with its own), and how high it may stand in heights of its form: a rock's
 * rough top stands over the rock's own, as it is cut from a ball of 1.3 (rocks.js). */
const PAINTED = {
  shoot: {
    ...{ called: 'a shoot', of: 'plant', roughness: 0.8, past: 1 },
    spot: { height: 'length', upward: 'none', chance: 'none', formChance: 'none', turns: 'bool', falls: 'bool' },
  },
  strand: {
    ...{ called: 'a strand', of: 'plant', roughness: 0.9, past: 1 },
    spot: { ...SOLID, around: 'angle', width: 'length' },
  },
  rock: {
    ...{ called: 'a rock', of: 'rock', roughness: null, past: 1.4 },
    spot: SOLID,
  },
  skin: {
    ...{ called: "a person's skin", of: 'person', roughness: 0.6, past: 1 },
    spot: SOLID,
  },
  clothes: {
    ...{ called: "a person's clothes", of: 'person', roughness: 0.9, past: 1 },
    spot: SOLID,
  },
} as const satisfies Record<
  string,
  { called: string; of: string; roughness: number | null; past: number; spot: Record<string, Dim | 'bool' | 'place'> }
>;
type Painted = keyof typeof PAINTED;
type Tries = (height: number) => void;
/** what a spot is tried with, where that isn't 0 to 1 */
const FROM: Record<string, (level: number, height: number) => number> = {
  'spot.place.x': (x, height) => height * (x - 0.5),
  'spot.place.y': (x, height) => height * x,
  'spot.place.z': (x, height) => height * (x - 0.5),
  'spot.height': (x, height) => height * x,
  'spot.upward': (x) => 2 * x - 1,
  'spot.around': (x) => 360 * x - 180,
  'spot.width': (x) => 0.002 + x,
  'spot.finest': (x) => 1e-4 + 0.2 * x,
};
/** what is solid: no light goes through it */
function solidOf(on: Painted, lets: readonly Color[], at: Span): void {
  if (lets.some((end) => end.of.some((n) => n.code !== undefined || n.v !== 0)))
    fail('type-mismatch', at, `No light goes through ${PAINTED[on].called} yet.`, 'Write no transmission in it, or 0.');
}
/** the one matter that a form is of, as what draws it can */
function bareOf(on: Painted, name: string, made: Value, at: Span): Matter {
  const rough = PAINTED[on].roughness ?? 0.6;
  const eg =
    PAINTED[on].of !== 'plant'
      ? `${name} = (spot) => matter { color = spot.upward * color(0.6, 0.05, 80°, 1); roughness = ${rough} }`
      : 'matter = (spot) => matter { color = along(foliage.color, spot.formChance) }';
  if (made.t !== 'matter')
    return fail('type-mismatch', at, `This gives ${describe(made)}, and must give one matter.`, eg);
  if (made.layers.length)
    return fail('not-yet', at, `Nothing draws a matter with others lying on it on ${PAINTED[on].called} yet.`, eg);
  const drawn = PAINTED[on].roughness;
  if (drawn !== null && made.roughness !== drawn)
    return fail('not-yet', at, `Nothing draws the roughness of ${PAINTED[on].called} yet.`, `Write ${drawn} for it.`);
  return made;
}
/** whether all of a matter is known before anything is drawn */
const isPlain = (m: Value): m is Matter =>
  m.t === 'matter' &&
  !glows(m) &&
  [m.color, m.transmission].every((range) => range.every((end) => end.of.every((n) => n.code === undefined)));
/** how many spots a look is tried at, to find what makes no sense before it is on the graphics chip, which can't say */
const TRIED = 64;
/**
 * How what is `on` a form looks, from the `name` of `o`, itself or its plant `one`: lines of a program
 * for the graphics chip, which give its colour and the light it lets by. Its plant's height, foliage and autumn
 * have names there (plant-looks.ts), so plants that say the same share them. `closed`: what else is each plant's
 * own, not to be read there yet. And what tries it for a plant so high, in metres.
 */
function lookOf(
  on: Painted,
  name: string,
  o: Obj,
  one: Obj,
  closed: string[],
  from: Span,
): { program: string; tries: Tries; roughness: number } {
  let roughness = 0;
  const kind = PAINTED[on];
  const at = lookup(o, name)?.span ?? from;
  type Give = (name: string, dim: Dim) => Num;
  const seen = (its: Record<string, Value>, give: Give, yes: (name: string) => Bool): (Value | undefined)[] => {
    const before = apart;
    apart = new Map();
    try {
      const holding = (members: Record<string, Value>): Obj => {
        const made = newObj(null);
        for (const n of Object.keys(members)) made.members.set(n, { kind: 'input', span: at, env: { parent: null } });
        apart?.set(made, new Map(Object.entries(members)));
        return made;
      };
      apart.set(one, new Map(Object.entries(its)));
      const shares = (of: string, all: string[]) => Object.fromEntries(all.map((n) => [n, give(`${of}.${n}`, 'none')]));
      const away = (k: string): Num => give(`spot.place.${k}`, 'length');
      const says = Object.entries<Dim | 'bool' | 'place'>(kind.spot).map(([n, dim]): [string, Value] => {
        if (dim === 'place') return [n, placed(away('x'), away('z'), away('y'))];
        return [n, dim === 'bool' ? yes(`spot.${n}`) : give(`spot.${n}`, dim)];
      });
      const spot = holding({
        ...Object.fromEntries(says),
        breath: give('breathNow()', 'none'),
        night: give('nightNow()', 'none'),
        season: holding(shares('season', ['young', 'turned', 'snow'])),
      });
      const v = read(o, name, at);
      const made = v.t === 'fn' ? settled(applied(v, [spot], at)) : v;
      const m = bareOf(on, name, made, at);
      ofLight(at, () => [...m.color, ...m.transmission].forEach(possible)); // (a sum of matters may be none)
      lightGiven(m.glow, at);
      const parts = ['color', 'transmission', 'glow'].map((part) => partOf(m, part) as Color | Colors);
      if (on !== 'shoot') solidOf(on, m.transmission, at);
      roughness = m.roughness;
      return parts.map((part) => along(part as Value, give('spot.formChance', 'none')));
    } finally {
      apart = before;
    }
  };
  const lightIn = (of: string): Color => colour(['x', 'y', 'z'].map((k) => onChip(`${of}.${k}`, 'none')));
  // (their colours are in the table of looks, and a glow, which few have, is written in the program)
  const said = (n: string): Value | undefined => (lookup(one, n)?.expr ? read(one, n, at) : undefined);
  const paint = (n: 'foliage' | 'autumn', own: Value | undefined): Matter => ({
    ...{ t: 'matter', roughness: kind.roughness ?? 0, layers: [] },
    glow: own?.t === 'matter' ? own.glow : [NO_LIGHT, NO_LIGHT],
    color: [lightIn(`${n}.from_`), lightIn(`${n}.to`)],
    transmission: [lightIn(`${n}.letsFrom`), lightIn(`${n}.letsTo`)],
  });
  const vec = (v: Value | undefined): string => `vec3f(${(v as Color).of.map(codeOf).join(', ')})`;
  const dyed = kind.of === 'plant' ? [said('foliage'), said('autumn')] : [];
  const program = chipProgramOf(() => {
    const own = Object.fromEntries(closed.map((n) => [n, notOnChip(`its ${kind.of}'s ${n}`)]));
    const dress = { foliage: paint('foliage', dyed[0]), autumn: paint('autumn', dyed[1]) };
    const tall = kind.of !== 'person' && { height: onChip('height', 'length') };
    const its = { ...own, ...tall, ...(kind.of === 'plant' && dress) };
    return `return Painted(${seen(its, onChip, askedOnChip).map(vec).join(', ')});`;
  });
  /** the heights that made sense */
  const tall = new Set<number>();
  const tryAt = (height: number, i: number): void => {
    // (each of a spot's numbers is drawn by itself, at its ends and between)
    let k = 0;
    const level = (): number => Math.round(4 * WORK.share(WORK.mix(i, k++))) / 4;
    const top = kind.past * height;
    const known: Give = (n, dim) => num(FROM[n] ? FROM[n](level(), top) : level(), dim);
    seen({ height: num(height, 'length') }, known, () => ({ t: 'bool', v: level() > 0.5 }));
  };
  return {
    program,
    roughness,
    tries(height) {
      if (tall.has(height)) return;
      for (let i = 0; i < TRIED; i++) tryAt(height, i);
      tall.add(height);
    },
  };
}
/**
 * A plant's `contents` as a program (later.ts) that draws it with a pen, once for all that are written alike: its look,
 * which they share, its own lengths, which this one runs it with, and what tells how wide its trunk is.
 */
function madeOf(
  v: Obj,
  at: Span,
  wrong: ReturnType<typeof wrongIn>,
): { look: Look; given: Record<string, number>; trunkWidth: TrunkWidth; tries: Tries; leaves: Said[] } {
  const list = lookup(v, 'contents');
  if (!list?.expr)
    return wrong('contents', 'contents: the strands and shoots it is made of', 'contents = [strand {...}]');
  if (given(v, 'finest', at))
    wrong('finest', 'no finest written: it is given one, by how far off it stands', 'no finest in it');
  if (lookup(v, 'slope'))
    wrong('slope', 'no slope of its own: it is given one, how steep the ground is where it stands', 'another name');
  const from = list.span;
  const text = (n: string): string => {
    const x = given(v, n, at);
    return x?.t === 'str' ? x.v : wrong(n, `"${n}" to be text`, `${n} = "Reed"`);
  };
  const share = (n: string): number => between(v, n, [0, 1], 'none', at, wrong, `${n} = 1`);
  const water = given(v, 'aboveWater', at);
  if (water?.t !== 'range' || water.dim !== 'length')
    return wrong('aboveWater', 'a range of heights over the water', 'aboveWater = 0.1m..100m');
  // (in one order, whichever each plant writes them in: what says the same is the same)
  const own = memberNames(v)
    .sort()
    .flatMap((n): [string, Num][] => {
      if (n === 'number' || n === 'contents' || n === 'trunkWidth' || n === 'matter') return [];
      const x = lookup(v, n)?.kind === 'input' ? given(v, n, at) : undefined;
      if (x?.t === 'num' && !Number.isFinite(x.v))
        return wrong(n, `"${n}" to be a number, and it is ${x.v}`, `${n} = 1`);
      return x?.t === 'num' ? [[n, x]] : [];
    });
  const foliage = matterOf(v, 'foliage', from);
  const turned = matterOf(v, 'autumn', from);
  const plainOf = (its: Ended): PlantMatter => ({ program: PLAIN, paints: [its, turned] });
  /** the plant its program is being written for, and how its shoots look, once one of them asks */
  let planted = v;
  let mine: PlantMatter | undefined;
  const closed = ['where', 'number', 'trunkWidth', 'finest', 'slope', ...own.map(([n]) => n)];
  const looks = new Map<string, Tries>();
  const matterOn = (on: 'shoot' | 'strand', o: Obj): PlantMatter => {
    const says = Boolean(lookup(o, 'matter')?.expr);
    // (a strand that doesn't say is of its plant's foliage, and a shoot of its plant's own matter)
    if (!says && on === 'strand') {
      const its = read(v, 'foliage', from);
      if (its.t === 'matter') solidOf(on, its.transmission, from);
      if (its.t !== 'matter' || !glows(its)) return plainOf(foliage);
      const { program, tries } = lookOf(on, 'foliage', planted, planted, closed, from);
      looks.set(program, tries);
      return { program, paints: [foliage, turned] };
    }
    if (!says && mine) return mine;
    const its = says ? o : planted;
    const at_ = lookup(its, 'matter')?.span ?? from;
    const m = read(its, 'matter', from);
    let made: PlantMatter;
    if (isPlain(m)) {
      if (on === 'strand') solidOf(on, m.transmission, at_);
      made = plainOf(endedOf(bareOf(on, 'matter', m, at_)));
    } else {
      const { program, tries } = lookOf(on, 'matter', its, planted, closed, from);
      looks.set(program, tries);
      made = { program, paints: [foliage, turned] };
    }
    if (!says) mine = made;
    return made;
  };
  const { draw, number, matters, leaves, kept } = piecesFrom(from, plainOf(foliage), matterOn, (o): Said => {
    undrawn(o, 'shoot', 'that is a "broad leaf"', from);
    const { text: words, its } = leafSaid(o, wrong, from);
    if (its && leafOf(its) === 'plant')
      fail(
        'not-yet',
        lookup(o, 'touched')?.span ?? from,
        'Nothing can grow from a leaf of a plant that stands in the scene yet.',
        'Let its touch do something else, or write touched on the plant itself.',
      );
    const name = text('name');
    return {
      ...(words !== undefined && { text: words }),
      ...(its && { touched: touchedLeaf(its, words, wrong, name, from) }),
    };
  });
  /** a program of the form with its numbers left open */
  const written = (left: Record<string, Dim>, reads: Set<string>, write: (one: Obj) => void): string =>
    programOf(left, (known) => {
      const one = newObj(v);
      planted = one;
      const give = (n: string, x: Value): void => {
        one.members.set(n, { kind: 'input', span: from, env: { parent: null } });
        one.cache.set(n, x);
      };
      for (const [n, x] of Object.entries(known)) give(n, x);
      const { climbEast, climbSouth } = known;
      if (climbEast && climbSouth)
        give('slope', {
          t: 'native',
          name: 'slope',
          call(args, spans, called) {
            const [bearing] = checkArgs('slope', args, spans, called, ['angle']) as [Num];
            const south = worked('mul', 'none', climbSouth, worked('cos', 'none', bearing));
            return worked('sub', 'none', worked('mul', 'none', climbEast, worked('sin', 'none', bearing)), south);
          },
        });
      write(one);
      for (const n of one.cache.keys()) if (!(n in known) && n !== 'slope') reads.add(n);
    });
  const open: Record<string, Dim> = { number: 'none', ...Object.fromEntries(own.map(([n, x]) => [n, x.dim])) };
  const numbers = (lengths: boolean): Record<string, number> =>
    Object.fromEntries(
      own.filter(([n, x]) => !OWN.includes(n) && (x.dim === 'length') === lengths).map(([n, x]) => [n, x.v]),
    );
  try {
    const every = { ...open, trunkWidth: 'length', finest: 'length', climbEast: 'none', climbSouth: 'none' } as const;
    const {
      trunk,
      program,
      tries,
      leaves: worn,
      ...rest
    } = writtenOnce(v, open, plainOf(foliage), (reads) => {
      const wide = written(open, reads, (one) => doing(`return ${number(one, 'trunkWidth', 'length')};`));
      return {
        trunk: new Function('one', 'w', wide) as Written['trunk'],
        program: written(every, reads, (one) => {
          through(read(one, 'contents', from), (x) => draw(x, '-1'), kept);
        }),
        matters,
        leaves,
        tries: looks,
      };
    });
    const trunkWidth: TrunkWidth = ({ look: kin, given: its, height, width, crownBase, number: random }) => {
      const x = trunk({ ...kin.given, ...its, height, width, crownBase, number: random }, WORK);
      return x >= 0 && x < Infinity
        ? x
        : wrong('trunkWidth', `a trunkWidth of 0 or more, and it is ${x}`, 'trunkWidth = 20cm');
    };
    const look: Look = {
      ...{ name: text('name'), aboveWater: [water.lo, water.hi], crownTaper: share('crownTaper') },
      ...{ needleLitter: share('needleLitter'), leafFall: share('leafFall'), program, given: numbers(false) },
      // (its autumn is its own foliage: it does not turn)
      ...{ foliage, ...(!alike(turned, foliage) && { autumn: turned }), ...rest },
    };
    const all: Tries = (height) => {
      for (const one of tries.values()) one(height);
    };
    return { look, given: numbers(true), trunkWidth, tries: all, leaves: worn };
  } catch (e) {
    if (e instanceof FieldError) return fail('bad-call', from, `${e.message}.`, 'Work it out from what is known.');
    throw e;
  }
}
/** a number a form gives that must lie between two others, in the unit it is written in */
const between = (
  v: Obj,
  n: string,
  [lo, hi]: readonly [number, number],
  dim: 'none' | 'angle' | 'speed' | 'length' | 'time',
  at: Span,
  wrong: (n: string, what: string, write: string) => never,
  write: string,
): number => {
  const x = given(v, n, at);
  return x?.t === 'num' && x.dim === dim && x.v >= lo && x.v <= hi
    ? x.v
    : wrong(
        n,
        `${n} from ${lo} to ${hi}${{ none: '', angle: '°', speed: ' m/s', length: ' m', time: ' s' }[dim]}`,
        write,
      );
};
/** the ages, in years, the body has a shape for (docs/phylomorph/body.bin) */
const AGES = [1, 90] as const;
/** metres: no body of those ages stands higher, at rest */
const TALLEST = 2.2;
/** A painted place where things move (stirs.wgsl): metres east and south, m/s, degrees. */
export interface Stir {
  x: number;
  z: number;
  radius: number;
  turnSpeed: number;
  spreadSpeed: number;
  waveHeight: number;
  waveLength: number;
  waveSpeed: number;
  facing: number;
  rings: boolean;
  turbulence: number;
  damping: number;
}
function stirOf(v: Obj, x: number, z: number, at: Span, wrong: ReturnType<typeof wrongIn>): Stir {
  const speed = (n: string): number => between(v, n, [-60, 60], 'speed', at, wrong, `${n} = 2m/s`);
  const share = (n: string): number => between(v, n, [0, 1], 'none', at, wrong, `${n} = 0.5`);
  const rings = given(v, 'rings', at);
  if (rings?.t !== 'bool') return wrong('rings', 'rings to be true or false', 'rings = true');
  const one = {
    ...{ x, z, radius: between(v, 'radius', [0.1, 10000], 'length', at, wrong, 'radius = 4m') },
    ...{ turnSpeed: speed('turnSpeed'), spreadSpeed: speed('spreadSpeed') },
    waveHeight: between(v, 'waveHeight', [0, 100], 'length', at, wrong, 'waveHeight = 30cm'),
    waveLength: between(v, 'waveLength', [0.05, 1000], 'length', at, wrong, 'waveLength = 2m'),
    ...{ waveSpeed: speed('waveSpeed'), facing: between(v, 'facing', [-360, 360], 'angle', at, wrong, 'facing = 90°') },
    ...{ rings: rings.v, turbulence: share('turbulence'), damping: share('damping') },
  };
  // (what would be said, and nothing would happen)
  const { waveHeight, waveSpeed, turbulence, turnSpeed, spreadSpeed, damping } = one;
  if (!waveHeight && (waveSpeed || turbulence || one.rings))
    wrong('waveHeight', 'a waveHeight, for what it says of its waves to show', 'waveHeight = 30cm');
  if (!waveHeight && !turnSpeed && !spreadSpeed && !damping)
    wrong('waveHeight', 'something to do: a waveHeight, a turnSpeed, a spreadSpeed or a damping', 'waveHeight = 30cm');
  return one;
}
function addStir(all: Stir[], one: Stir, path: string, at: Span): void {
  if (all.length === STIRS_MOST)
    fail(
      'type-mismatch',
      at,
      `"${path}" is one stir too many: a scene can have ${STIRS_MOST}.`,
      'Take one out, or make one of them wider in place of two.',
    );
  all.push(one);
}
function personOf(v: Obj, path: string, x: number, z: number, at: Span, wrong: ReturnType<typeof wrongIn>): Person {
  const pose = valueIn(v, 'pose', at, wrong) as string;
  const chance = formChance(numberOf(v, path, at));
  const matter = (n: 'skin' | 'clothes'): Painting => {
    const its = solidIn(n, v, n, at, {
      closed: ['where', 'facing', 'pose', 'age', 'height', 'number'],
      heights: [TALLEST],
      usual: () => wrong(n, `${n} made of a matter`, `${n} = matter { color = color(0.6, 0.05, 60°, 1) }`),
    })(chance);
    return { ...its.matter, program: its.program };
  };
  return {
    ...{ x, z, pose, round: [pose] },
    facing: between(v, 'facing', [-360, 360], 'angle', at, wrong, 'facing = 90°'),
    age: between(v, 'age', AGES, 'none', at, wrong, 'age = 30'),
    ...{ chance, skin: matter('skin'), clothes: matter('clothes') },
  };
}
/** Where a population's members are follows from these numbers alone, and is most of the work of reading a scene. One
 * read again with a line more has the same populations, so the latest are kept. */
const laidBefore = new Map<string, ReturnType<typeof lay>>();
const LAID = 64;
function laidOnce(asked: Parameters<typeof lay>[0]): ReturnType<typeof lay> {
  const key = JSON.stringify(asked, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v));
  const laid = laidBefore.get(key) ?? lay(asked);
  laidBefore.delete(key);
  laidBefore.set(key, laid);
  if (laidBefore.size > LAID) laidBefore.delete(laidBefore.keys().next().value as string);
  return laid;
}
/** where a population stands, and how thick */
function spreadOf(
  v: Obj,
  at: Span,
  wrong: ReturnType<typeof wrongIn>,
): Pick<Bed, 'where' | 'spacing' | 'edge' | 'scale'> {
  const where = given(v, 'where', at);
  if (where?.t !== 'field') return wrong('where', 'a field to stand in', 'where = within(@N/100m, 30m)');
  const gap = given(v, 'spacing', at);
  if (gap?.t !== 'num' || gap.dim !== 'length' || !(gap.v > 0))
    return wrong('spacing', 'a spacing in metres, over 0', 'spacing = 10m');
  const edge = given(v, 'edge', at); // (0: it ends at once)
  if (edge?.t !== 'num' || edge.dim !== 'length' || edge.v < 0)
    return wrong('edge', 'an edge in metres, 0 or more', 'edge = 10m');
  const scale = given(v, 'scale', at);
  if (scale?.t !== 'range' || scale.dim !== 'none' || !(scale.lo > 0))
    return wrong('scale', 'a range of plain numbers over 0 to scale by', 'scale = 0.7..1.3');
  return { where: where.node, spacing: gap.v, edge: edge.v, scale: [scale.lo, scale.hi] };
}
/** what one tuft of a grass is, the meadow's or one sown in it */
function tuftOf(v: Obj, of: Obj, name: string, at: Span): Pick<Stand, 'height' | 'matter'> {
  const wrong = wrongIn(of, 'grass', `${name}.of`, at);
  if (wrote(v, 'scale'))
    wrongIn(
      v,
      'population',
      name,
      at,
    )('scale', 'no scale: a grass has its range of heights', 'height = 60cm..100cm in the grass');
  for (const n of ['number', 'touched'])
    if (wrote(of, n)) wrong(n, `no ${n} of its own: the population has it`, `${n} on the population itself`);
  const height = rangeIn(of, 'height', at);
  if (!(height[0] > 0) || height[1] > GRASS_HIGHEST)
    wrong('height', `a height over 0 and up to ${GRASS_HIGHEST} m`, 'height = 60cm..100cm');
  return { height, matter: bladesOf(of, `${name}.of`, at) };
}
/** one stands at a tuft of the grass, so they are no closer than those are */
function tuftsFor(spacing: number, one: string, wrong: ReturnType<typeof wrongIn>): void {
  if (1 / (spacing ** 2 * TUFTS) > 1) wrong('spacing', `a spacing of 7 cm or more: ${one}`, 'spacing = 20cm');
}
/** a grass sown in the meadow: a tuft of it takes the place of one of the meadow's */
function sownGrass(v: Obj, of: Obj, name: string, at: Span): NonNullable<Bed['grass']> {
  const { height, matter } = tuftOf(v, of, name, at);
  return { height, color: matter.color, transmission: matter.transmission };
}
/** Adds a population of flowers or of a grass; false: it is of something else. They stand by the tufts of the grass
 * (meadow.wgsl), so nothing is laid here. */
function addBed(all: Bed[], v: Obj, name: string, at: Span, from: Bed['from']): boolean {
  const of = given(v, 'of', at);
  if (of?.t !== 'obj' || !(isFlower(of) || isGrass(of))) return false;
  if (wrote(v, 'drifts'))
    wrongIn(v, 'population', name, at)('drifts', 'a list of kinds to grow in drifts', 'of = [poppy, cornflower]');
  const [sort, one] = isGrass(of)
    ? ['grass', 'one tuft in the place of each']
    : ['flowers', 'one flower to a tuft of the grass'];
  const wrong = wrongIn(v, 'population', name, at);
  const spread = spreadOf(v, at, wrong);
  if (!boxOf(spread.where))
    wrong(
      'where',
      isGrass(of)
        ? 'a field that ends somewhere: the first grass written is the meadow, and this one is sown in it'
        : 'a field that ends somewhere',
      'where = within(@N/100m, 30m), or a sum with one in it',
    );
  tuftsFor(spread.spacing, one, wrong);
  const same = all.filter((bed) => Boolean(bed.grass) === isGrass(of));
  if (same.length === BEDS_MOST)
    fail(
      'type-mismatch',
      at,
      `"${name}" is one population of ${sort} too many: a scene can have ${BEDS_MOST}.`,
      `Take one out, or write one of them wider: ${same.map((bed) => bed.name).join(', ')}.`,
    );
  const kind = isGrass(of) ? { grass: sownGrass(v, of, name, at) } : { flower: flowerOf(of, `${name}.of`, at) };
  all.push({ name, ...kind, from: { x: from.x, z: from.z }, ...spread });
  return true;
}
/** all that grows by the thousand: the meadow, the flowers over all of it, and what is sown in it */
interface Green {
  meadow?: Stand;
  wild?: Drifts;
  beds: Bed[];
}
/** Adds a population of grass or of flowers; false: it is of something else. `alone` refuses one that is carried. */
function growsIn(
  green: Green,
  v: Obj,
  path: string,
  at: Span,
  from: Bed['from'],
  alone: (what: string) => void,
): boolean {
  const of = given(v, 'of', at);
  if (of?.t === 'list') {
    alone('a population in drifts');
    if (green.wild)
      fail('type-mismatch', at, `"${path}" is a second population in drifts.`, 'Write all their kinds in one list.');
    green.wild = driftsOf(v, of.items, green.meadow, path, at);
    return true;
  }
  if (green.meadow || of?.t !== 'obj' || !isGrass(of)) return addBed(green.beds, v, path, at, from);
  alone('the meadow');
  green.meadow = meadowOf(v, of, path, at);
  return true;
}
/** A population writes what it is many `of`. Its members: the thing again, each at its spot and scale. */
function membersOf(
  v: Obj,
  path: string,
  at: Span,
): { plants: Grown[]; rocks: Omit<Rock, 'matter' | 'program'>[]; of: Obj } {
  const wrong = wrongIn(v, 'population', path, at);
  const of = given(v, 'of', at);
  const written = 'something that stands in a place: a rock, a tree, a flower or another plant';
  if (of?.t !== 'obj') return wrong('of', written, 'of = rock { height = 40cm; width = 70cm }');
  if (lookup(of, 'of')) return wrong('of', written, 'of = rock { height = 40cm; width = 70cm }');
  for (const n of ['where', 'number'])
    if (lookup(of, n)?.expr)
      wrong('of', `to give each its own ${n}, so what it is of may not write one`, `no ${n} in it`);
  if (given(of, 'touched', at))
    wrong('of', 'nothing touched in it: the population answers for them all', 'touched on the population itself');
  const thing = thingOf(of, `${path}.of`, v.members.get('of')?.span ?? at, { x: 0, z: 0 });
  if (thing && ('person' in thing || 'stir' in thing))
    return wrong(
      'of',
      `${written}; a person or a stir is written on its own`,
      'part someone = person { ... } for each',
    );
  if (!thing) return wrong('of', written, 'of = rock { height = 40cm; width = 70cm }');
  const { spacing, ...rest } = spreadOf(v, at, wrong);
  const laid = laidOnce({ ...rest, spacing, number: numberOf(v, path, at) });
  if (laid === 'boundless')
    return wrong('where', 'a field that ends somewhere', 'where = within(@N/100m, 30m), or a sum with one in it');
  if (laid === 'too many')
    return wrong('spacing', `fewer than ${MOST_CELLS} places to look in`, 'a wider spacing, or a smaller where');
  if (laid.length === 0) return wrong('where', 'room for one at least', 'a wider where, or a smaller spacing');
  if ('rock' in thing) {
    const grown = ({ x, z, number, scale: by }: (typeof laid)[number]) => ({
      ...{ ...thing.rock, x, z, number, height: thing.rock.height * by, width: thing.rock.width * by },
    });
    return { of, plants: [], rocks: laid.map(grown) };
  }
  const { plant, trunkWidth, tries } = thing;
  if (plant.leaves)
    wrong(
      'of',
      'no "broad leaf" in it: one plant has them, not many yet',
      'a part of its own for the plant that has them',
    );
  const plants = laid.map(({ x, z, number, scale: by }) => {
    const [height, width, crownBase] = [plant.height * by, plant.width * by, plant.crownBase * by];
    const its = Object.fromEntries(Object.entries(plant.given).map(([n, length]) => [n, length * by]));
    const one = { ...plant, x, z, number, height, width, crownBase, given: its };
    return { ...one, trunkWidth: trunkWidth(one) };
  });
  // (the smallest and the largest are drawn once, as one that is written is)
  const bySize = plants.toSorted((a, b) => a.height - b.height);
  for (const one of new Set([bySize[0], bySize.at(-1)]))
    if (one) {
      tried(one, at);
      tries(one.height);
    }
  return { of, rocks: [], plants };
}
const dayOf = (v: Obj, at: Span, wrong: ReturnType<typeof wrongIn>): string => {
  const date = given(v, 'date', at);
  const day = date?.t === 'str' && /^\d{4}-\d{2}-\d{2}$/.test(date.v) ? Date.parse(date.v) : Number.NaN;
  if (date?.t !== 'str' || !Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date.v)
    return wrong('date', 'a day of the calendar', 'date = "2026-06-21"');
  return date.v;
};
/** a whole number, `least` or more */
function wholeOf(v: Obj, n: string, least: number, at: Span, wrong: ReturnType<typeof wrongIn>): number {
  const x = given(v, n, at);
  if (x?.t !== 'num' || x.dim !== 'none' || !Number.isInteger(x.v) || x.v < least)
    return wrong(n, `"${n}" to be a whole number, ${least} or more`, `${n} = ${Math.max(2, least)}`);
  return x.v;
}
function secondsOf(v: Obj, n: string, at: Span, wrong: ReturnType<typeof wrongIn>): number {
  const x = given(v, n, at);
  return x?.t === 'num' && x.dim === 'time' && x.v > 0 ? x.v : wrong(n, `"${n}" to be a time over 0 s`, `${n} = 4s`);
}
/** a time, two between which it is drawn, or what is left of one */
function durationOf(v: Obj, n: string, at: Span, wrong: ReturnType<typeof wrongIn>): Length {
  const x = given(v, n, at);
  if (x?.t === 'fill') return 'fill';
  if (x?.t === 'range' && x.dim === 'time' && x.lo > 0 && Number.isFinite(x.hi)) return [x.lo, x.hi];
  if (x?.t === 'num' && x.dim === 'time' && x.v > 0 && Number.isFinite(x.v)) return x.v;
  return wrong(n, `"${n}" to be a time over 0 s, or fill for the time that is left`, `${n} = 30s`);
}
/** What a form gives for one of the world's values. (A pose's name is the body's own: arising-people.ts, which
 * has it, refuses one it does not know.) */
function valueIn(v: Obj, n: string, at: Span, wrong: ReturnType<typeof wrongIn>): string | number | string[] {
  const { is, many, from = 0, to = 0, eg } = VALUES[n] as (typeof VALUES)[string];
  if (is === 'day') return dayOf(v, at, wrong);
  if (is === 'whole') return wholeOf(v, n, 0, at, wrong);
  const x = given(v, n, at);
  if (is === 'pose') return x?.t === 'str' ? x.v : wrong(n, 'the name of a pose', eg);
  if (is === 'none' || is === 'angle' || is === 'speed' || is === 'length')
    return between(v, n, [from, to], is, at, wrong, eg);
  const known = is.map((one: string) => `"${one}"`).join(', ');
  const all = many && x?.t === 'list' ? x.items : x ? [x] : [];
  const words = all.map((one) => (one.t === 'str' ? one.v : ''));
  if (many !== (x?.t === 'list' || undefined) || !words.every((one: string) => is.includes(one)))
    return wrong(n, many ? `a list, of any of ${known}` : `"${n}" to be one of ${known}`, eg);
  return many ? words : (words[0] as string);
}
const numbersOf = <N extends string>(v: Obj, names: readonly N[], at: Span, wrong: ReturnType<typeof wrongIn>) =>
  Object.fromEntries(names.map((n) => [n, valueIn(v, n, at, wrong)])) as Record<N, number>;
const viewOf = (v: Obj, at: Span, wrong: ReturnType<typeof wrongIn>) =>
  numbersOf(v, ['pan', 'tilt', 'fov'] as const, at, wrong);
/** All the values a form gives the world, in the page's words and units: whichever form it is. */
function changeOf(v: Obj, at: Span, wrong: ReturnType<typeof wrongIn>): Change {
  const has = Object.keys(VALUES).filter((n) => lookup(v, n));
  const gives = has.filter((n) => lookup(v, n)?.expr);
  const eg = VALUES[has[0] as string]?.eg as string;
  if (!gives.length) wrong(has[0] as string, `one of its values: ${has.join(', ')}`, eg);
  const change = Object.fromEntries(
    gives.map((n) => {
      const { as = n, per } = VALUES[n] as (typeof VALUES)[string];
      const x = valueIn(v, n, at, wrong);
      // (whose pose it is, `listed` says)
      return [as, n === 'pose' ? { [-1]: x } : per ? (x as number) / per : x];
    }),
  );
  whose.set(change, v);
  return change;
}
/** what happens when a thing is touched, if it says: a leaf, by its own name or the thing's */
function touchedIn(v: Obj, path: string, at: Span): Leaf {
  const it = read(v, 'touched', at);
  const wrong = (written: string): never => wrongIn(v, 'thing', path, at)('touched', written, 'touched = bell {}');
  const leaf = leafOf(it);
  if (it.t !== 'obj' || !leaf) return wrong(`touched to be a plant that opens, such as a menu, or one of ${MAY}`);
  const name = nameOf(it, at) ?? path;
  return { name, ...givenBy(it, leaf, name, `${path}: ${name}`, at) };
}
/** how far along a line of places the nearest place on it is, and how long it is */
function alongLine(line: readonly (readonly number[])[], at: readonly number[]): { along: number; long: number } {
  let [close, long, least] = [0, 0, Number.POSITIVE_INFINITY];
  for (const [i, to] of line.entries()) {
    const from = line[i - 1];
    if (!from) continue;
    const step = [0, 1, 2].map((k) => (to[k] as number) - (from[k] as number));
    const size = Math.hypot(...step);
    const on = step.reduce((all, x, k) => all + x * ((at[k] as number) - (from[k] as number)), 0) / (size * size || 1);
    const share = Math.min(1, Math.max(0, on));
    const off = Math.hypot(...step.map((x, k) => (from[k] as number) + share * x - (at[k] as number)));
    if (off < least) [close, least] = [long + share * size, off];
    long += size;
  }
  return { along: close, long };
}
/** what a piece of a plant that opens may not say yet, for nothing draws it; and what the whole plant may not */
const UNDRAWN = {
  strand: ['picture', 'matter', 'starts', 'pace', 'spreads'],
  shoot: ['matter', 'outward', 'starts'],
  plant: ['foliage', 'autumn', 'matter', 'facing'],
} as const;
const OPENS = 'that opens at a touch';
/** Refuses what a form says that the library's own doesn't, and that isn't drawn. `which`: of which of its kind. */
function undrawn(o: Obj, part: keyof typeof UNDRAWN, which: string, at: Span): void {
  let usual = o;
  while (usual.base && !pieceForms.has(usual) && !thingForms.has(usual)) usual = usual.base;
  for (const n of UNDRAWN[part])
    if (lookup(o, n) !== lookup(usual, n))
      fail('not-yet', lookup(o, n)?.span ?? at, `Nothing draws the ${n} of a ${part} ${which} yet.`, `Take ${n} out.`);
}
/** what a broad leaf says, and what a touch of it is to do, once it is known to be a leaf */
function leafSaid(o: Obj, wrong: ReturnType<typeof wrongIn>, at: Span) {
  const its = lookup(o, 'touched')?.expr ? read(o, 'touched', at) : undefined;
  if (its && !leafOf(its)) notALeaf(wrong);
  return { text: textOf(o, its, wrong, at), its };
}
/** what lays such a plant out, as its program calls it: its strands, each on another or on none (-1), and its leaves */
interface OpeningPen {
  strand: (knots: [Way, number][], on: number) => number;
  leaf: (where: Way, toward: Way, length: number, on: number, said: number) => void;
}
/** A plant that opens at a touch (meta/design/menu-is-a-plant.md). `toward`: the way it sets out. */
function openingOf(v: Obj, path: string, at: Span, toward: Place): Opening {
  const wrong = wrongIn(v, 'plant', path, at);
  if (lookup(v, 'where')?.expr) return wrong('where', 'no where: it grows where it is touched', 'no where in it');
  const one = newObj(v);
  const give = (n: string, x: Value): void => {
    one.members.set(n, { kind: 'input', span: at, env: { parent: null } });
    one.cache.set(n, x);
  };
  give('number', num(numberOf(v, path, at)));
  give('finest', num(0.001, 'length'));
  give('facing', num(180, 'angle'));
  give('slope', { t: 'native', name: 'slope', call: () => num(0) });
  if (!wrote(v, 'toward')) give('toward', toward);
  const spanOf = (o: Obj, n: string): Span => lookup(o, n)?.span ?? at;
  const foliage = matterOf(v, 'foliage', at);
  const { draw, leaves, kept } = piecesFrom(
    at,
    { program: PLAIN, paints: [foliage, foliage] },
    (on, o) => {
      if (on === 'shoot')
        fail(
          'not-yet',
          spanOf(o, 'picture'),
          `A plant that opens at a touch is drawn with strands and "${BROAD}" shoots only, and "${path}" has another.`,
          `Write picture = "${BROAD}", or let a touch open a menu.`,
        );
      undrawn(o, 'strand', OPENS, at);
      return { program: PLAIN, paints: [foliage, foliage] };
    },
    (o) => {
      undrawn(o, 'shoot', OPENS, at);
      return leafSaid(o, wrong, at);
    },
  );
  const program = programOf({}, () => through(read(one, 'contents', at), (x) => draw(x, '-1'), kept));
  const opening: Opening = { strands: [], shoots: [], long: 0 };
  const sized = (what: string, x: number): number =>
    x > 0 && x < 100
      ? x
      : fail('type-mismatch', at, `${what} of "${path}" must be over 0 and under 100 m, not ${x} m.`, 'Write 50cm.');
  const run = new Function('one', 'w', 'pen', program) as (one: object, w: typeof WORK, pen: OpeningPen) => void;
  run({}, WORK, {
    strand(knots, on) {
      const line = knots.map(([where, width]): [...Way, number] => [...where, sized('The width of a strand', width)]);
      const under = opening.strands[on];
      const foot = line[0] as [...Way, number];
      const from = under ? under.from + alongLine(under.line, foot).along : 0;
      opening.long = Math.max(opening.long, from + alongLine(line, foot).long);
      return opening.strands.push({ line, from }) - 1;
    },
    leaf(where, goes, length, on, k) {
      const strand = opening.strands[on];
      if (!strand) return fail('not-yet', at, 'A broad leaf grows on a strand.', "Write it in a strand's contents.");
      const far = Math.hypot(...goes);
      if (!far) return fail('type-mismatch', at, 'The toward of a leaf goes nowhere.', 'toward = place(90°, 1m, 40cm)');
      const { text, its } = leaves[k] as (typeof leaves)[number];
      const way = { t: 'place', x: goes[0], z: goes[2], h: goes[1] } as const;
      opening.shoots.push({
        ...{ at: where, way: goes.map((x) => x / far) as Way, length: sized('The length of a leaf', length) },
        ...{ along: strand.from + alongLine(strand.line, where).along, ...(text !== undefined && { text }) },
        ...(its && { touched: touchedLeaf(its, text, wrong, path, at, way) }),
      });
    },
  });
  if (!opening.shoots.some(({ touched }) => touched))
    return wrong(
      'contents',
      'one leaf or more that does something when touched',
      'touched = bell { name = "The bell" }',
    );
  undrawn(v, 'plant', OPENS, at);
  // (what the scene wrote in it was read here, in a copy: straysIn looks for it in the form)
  for (const n of v.members.keys()) {
    const x = one.cache.get(n);
    if (x && n !== 'contents') v.cache.set(n, x);
  }
  return opening;
}
/** what is written on a leaf: the one mistake told apart is a leaf of a menu that has no name to write */
function textOf(piece: Obj, its: Value | undefined, wrong: ReturnType<typeof wrongIn>, at: Span): string | undefined {
  if (!lookup(piece, 'text')?.expr) {
    if (its)
      return wrong('contents', 'a text on each leaf that has touched, for whoever cannot see it', 'text = "The bell"');
    return undefined;
  }
  try {
    const text = read(piece, 'text', at);
    if (text.t === 'str' && text.v.trim()) return text.v;
  } catch (e) {
    const nameless = its?.t === 'obj' && leafOf(its) && !nameOf(its, at);
    if (!(e instanceof DiagError && e.diag.code === 'unbound-input' && nameless)) throw e;
    return wrong(
      'leaves',
      `a name for each leaf (a ${leafOf(its)} has none)`,
      'leaves = [view { name = "North"; pan = 0° }]',
    );
  }
  return wrong('contents', 'a text that says something on each leaf', 'text = "The bell"');
}
const notALeaf = (wrong: ReturnType<typeof wrongIn>): never =>
  wrong(
    'leaves',
    `each leaf to be a plant that opens, such as a menu, or one of ${MAY}`,
    'leaves = [bell { name = "The bell" }]',
  );
/** what a touch of a leaf of a plant does */
function touchedLeaf(
  its: Value,
  text: string | undefined,
  wrong: ReturnType<typeof wrongIn>,
  path: string,
  at: Span,
  toward?: Place,
): Leaf {
  const leaf = leafOf(its);
  if (its.t !== 'obj' || !leaf) return notALeaf(wrong);
  const name = nameOf(its, at) ?? text ?? path;
  return { name, ...givenBy(its, leaf, name, `${path}: ${name}`, at, toward) };
}
/** which of the prelude's leaves a value is made from */
function leafForm(item: Value): (typeof LEAVES)[number] | undefined {
  for (let l: Obj | null = item.t === 'obj' ? item : null; l; l = l.base) {
    const leaf = leafForms.get(l);
    if (leaf) return leaf;
  }
  return undefined;
}
/** what a leaf is: one of those, or whatever gives the world other values */
const leafOf = (item: Value): (typeof LEAVES)[number] | 'change' | 'plant' | undefined =>
  leafForm(item) ??
  (item.t === 'obj' && kindOf(item) === 'plant' ? 'plant' : undefined) ??
  (item.t === 'obj' && Object.keys(VALUES).some((n) => lookup(item, n)) ? 'change' : undefined);
/** what may be written where a leaf is asked for */
const MAY = `${LEAVES.join(', ')}, or what gives another value to one of ${Object.keys(VALUES).join(', ')}`;
/** the scores a list gives, each with a name to be picked by */
function scoresIn(list: Value | undefined, owner: string, at: Span): Leaf[] {
  const eg = 'Write scores = [breathing { name = "Ten breaths" }].';
  const wrong = (written: string): never => fail('type-mismatch', at, `The scores of ${owner} need ${written}.`, eg);
  if (list === undefined) return [];
  if (list.t !== 'list') return wrong(`a list, not ${describe(list)}`);
  return list.items.map((item) =>
    leafOf(item) === 'plant' ? wrong('no plant, which cannot be played') : namedLeaf(item, wrong, 'scores', at),
  );
}
/** What a scene opens with being played (meta/design/opening-score.md). */
function playingIn(scene: Obj): Leaf[] {
  const own = lookup(scene, 'playing');
  if (!own) return [];
  const eg = 'Write playing = [breathing { name = "Three breaths"; count = 3 }].';
  const wrong = (written: string): never =>
    fail('type-mismatch', own.span, `What the world opens with (playing) needs ${written}.`, eg);
  return worldValue(scene, 'playing', 'list', own.span).items.map((item) => {
    const leaf = leafOf(item);
    if (leaf === 'change' || leaf === 'plant')
      wrong(`what goes on for a time, and a ${leaf} does not; a score can hold one, unless it is a plant`);
    return namedLeaf(item, wrong, 'playing', own.span);
  });
}
function nameOf(item: Obj, at: Span): string | undefined {
  const said = lookup(item, 'name')?.expr ? given(item, 'name', at) : undefined;
  return said?.t === 'str' && said.v.trim() ? said.v : undefined;
}
/** a leaf a person picks, so it has a name */
function namedLeaf(item: Value, wrong: (written: string) => never, path: string, at: Span): Leaf {
  const leaf = leafOf(item);
  if (item.t !== 'obj' || !leaf) return wrong(`each leaf to be one of ${LEAVES.join(', ')}`);
  const name = nameOf(item, at) ?? wrong(`a name for each leaf (a ${leaf} has none)`);
  return { name, ...givenBy(item, leaf, name, `${path}: ${name}`, at) };
}
/** what is in a list, and in the lists in it: `[contents, bell {}]` is all there was, and a bell */
const flatly = (l: List): Value[] => l.items.flatMap((item) => (item.t === 'list' ? flatly(item) : [item]));
/** what a score plays, in order */
function scoreOf(v: Obj, path: string, at: Span, wrong: ReturnType<typeof wrongIn>): Played {
  const eg = 'contents = [bell {}, silence { duration = 30s }]';
  const [list, repeat] = [given(v, 'contents', at), given(v, 'repeat', at)];
  for (const n of memberNames(v)) {
    const own = n !== 'contents' && lookup(v, n)?.kind === 'input' ? given(v, n, at) : undefined;
    if (own?.t === 'list' && !own.items.length) return wrong(n, `one form or more in "${n}"`, `${n} = [river]`);
  }
  const items = list?.t === 'list' ? flatly(list) : [];
  if (!items.length) return wrong('contents', 'one leaf or more', eg);
  const contents = items.map((item, i): Part => {
    if (item.t === 'obj' && takesPart(item) === 'words') return captionOf(item, `${path}: part ${i + 1}`, at);
    if (item.t === 'obj' && takesPart(item) === 'circle') return { circle: {} };
    const leaf = leafOf(item);
    if (item.t !== 'obj' || !leaf || leaf === 'plant') {
      return wrong(
        'contents',
        `each part to be one of words, circle, ${MAY}${leaf === 'plant' ? ', and no plant that opens' : ''}`,
        eg,
      );
    }
    const name = nameOf(item, at);
    const part = givenBy(item, leaf, name ?? `part ${i + 1}`, `${path}: ${name ?? `part ${i + 1}`}`, at) as Part;
    return { ...(name && { name }), ...part };
  });
  const long = given(v, 'duration', at) && durationOf(v, 'duration', at, wrong);
  const together = given(v, 'together', at);
  if (together?.t !== 'bool') return wrong('together', '"together" to be true or false', 'together = true');
  if (together.v) apartIn(contents, (what) => wrong('contents', what, 'the two one after the other'));
  return {
    contents,
    repeat: repeat?.t === 'fill' ? 'fill' : wholeOf(v, 'repeat', 1, at, wrong),
    // (one that fills takes what its place gives it, as one that says nothing does)
    ...(long !== undefined && long !== 'fill' && { duration: long }),
    ...(together.v && { together: true as const }),
  };
}
/** the values a part of a score gives, its own parts' too */
const gives = (part: Part): string[] =>
  'change' in part
    ? Object.keys(part.change).filter((n) => n !== 'poses')
    : 'score' in part
      ? part.score.contents.flatMap(gives)
      : 'attention' in part
        ? ['attention']
        : [];
/** Parts played at once give different values, or one would undo another. */
function apartIn(parts: readonly Part[], wrong: (what: string) => never): void {
  const seen = new Set<string>();
  for (const part of parts) {
    const own = new Set(gives(part));
    for (const n of own) if (seen.has(n)) wrong(`parts that give different values at once: two of them give "${n}"`);
    for (const n of own) seen.add(n);
  }
}
/** words as a part of a score: a caption, over the picture for so long */
function captionOf(v: Obj, path: string, at: Span): Part {
  const wrong = wrongIn(v, 'caption', path, at);
  const eg = 'words { text = "Look closer."; duration = 4s }';
  for (let l: Obj | null = v; l && !namedForms.has(l); l = l.base)
    for (const more of ['where', 'height', 'matter'])
      if (l.members.has(more)) return wrong(more, `no ${more}: words in a score are over the picture`, eg);
  const text = given(v, 'text', at);
  if (text?.t !== 'str' || !text.v.trim()) return wrong('text', 'words that say something', eg);
  return { words: { text: text.v, duration: secondsOf(v, 'duration', at, wrong) } };
}
/** a thing by the places it is at, to the centimetre: they are written out for the page */
function shownBy(one: Obj, all: Region[]): { shown: Region[] } {
  const cm = (metres: number): number => Math.round(metres * 100) / 100 + 0; // (never -0)
  const regions = all.map(({ x, z, r, on }) => ({
    ...{ x: cm(x), z: cm(z), r: cm(r), on: typeof on === 'number' ? cm(on) : on },
  }));
  const its = { shown: regions };
  whose.set(its, one);
  return its;
}
/** what a form says that can tell its place */
const PLACED = 'a course and a depth, a level, a place with a height or a radius, or parts that have them';
/** a form of the scene by where it is, in every place it was put; nothing, when it says none */
function shownAt(one: Obj, at: Span): { shown: Region[] } | undefined {
  const all = (carriedAt.get(one) ?? [LOOSE]).flatMap((o) => regionsOf(one, at, o));
  return all.length > 0 ? shownBy(one, all) : undefined;
}
/** where standing words are: as wide as so many letters may be */
const wordsRegion = ({ text, x, z, height }: Standing): Region => {
  const letters = Math.max(...text.split('\n').map((line) => line.length));
  return { x, z, r: 0.4 * height * letters + 0.3, on: height };
};
/** the numbers of what goes on for a time: how many, how long, or from one number to another */
const SETTINGS = {
  bell: { pitch: [0.25, 4, 'none', '1.5'] },
  breath: { inhale: 'time', exhale: 'time' },
  silence: { duration: 'duration' },
  footprints: { interval: 'time' },
  passing: { rate: 'rate' },
  heart: {
    interval: [0.5, 1.5, 'time', '1s'],
    variability: [0, 0.1, 'time', '0.06s'],
    coherence: [0, 1, 'none', '0.9'],
  },
} as const;
function settingsOf(v: Obj, leaf: keyof typeof SETTINGS, at: Span, wrong: ReturnType<typeof wrongIn>) {
  const each = Object.entries<string | readonly [number, number, 'time' | 'none', string]>(SETTINGS[leaf]);
  const all = each.map(([n, is]) => {
    if (is === 'whole') return [n, wholeOf(v, n, 1, at, wrong)];
    if (is === 'time') return [n, secondsOf(v, n, at, wrong)];
    if (is === 'duration') return [n, durationOf(v, n, at, wrong)];
    if (typeof is !== 'string') return [n, between(v, n, [is[0], is[1]], is[2], at, wrong, `${n} = ${is[3]}`)];
    const x = given(v, n, at);
    if (x?.t === 'num' && x.dim === 'none' && Number.isFinite(x.v) && x.v !== 0) return [n, x.v];
    return wrong(n, `"${n}" to be a number that is not 0: seconds of the day for each second`, `${n} = 1000`);
  });
  return Object.fromEntries(all);
}
/** what attention rests on */
function attendedOf(v: Obj, at: Span, wrong: ReturnType<typeof wrongIn>): Attended {
  const of = `a form it can tell the place of (by ${PLACED}), ${NAMES.filter(isPlaced).join(', ')} or a view`;
  const no = (): never => wrong('on', `one form to rest on: ${of}`, 'on = river');
  const one = given(v, 'on', at);
  if (one?.t !== 'obj') return no();
  const taken = takesPart(one);
  if (taken === 'words' && lookup(one, 'where')?.expr) {
    const stands = standingWords(one, 'on', at, carriedAt.get(one)?.[0] ?? EYE);
    return stands ? shownBy(one, [wordsRegion(stands)]) : no();
  }
  if (taken) return typeof taken === 'object' || isPlaced(taken) ? taken : no();
  if (lookup(one, 'pan')) return { view: viewOf(one, at, wrong) };
  return shownAt(one, at) ?? no();
}
/** what a leaf gives, by its form */
function givenBy(
  item: Obj,
  leaf: (typeof LEAVES)[number] | 'change' | 'plant',
  name: string,
  path: string,
  at: Span,
  /** the way a plant that opens sets out: up from the ground, and from a leaf the way that went */
  toward: Place = { t: 'place', x: 0, z: 0, h: 1 },
): Given {
  const own = wrongIn(item, leaf, path, at);
  const travels = leaf === 'change' || leaf === 'becoming';
  const duration = travels && lookup(item, 'duration')?.expr ? secondsOf(item, 'duration', at, own) : undefined;
  const lasts = duration === undefined ? {} : { duration };
  if (leaf === 'change') return { change: changeOf(item, at, own), ...lasts };
  if (leaf === 'plant') return { plant: openingOf(item, path, at, toward) };
  if (leaf === 'score') return { score: scoreOf(item, path, at, own) };
  if (leaf === 'attention') return { attention: { on: attendedOf(item, at, own) } };
  if (leaf === 'becoming') {
    const thing = (n: 'from' | 'to'): Thing => {
      const one = given(item, n, at);
      const taken = one?.t === 'obj' ? takesPart(one) : undefined;
      if (one?.t === 'obj' && taken === 'words') {
        const eg = `${n} = words { text = "Just this" }`;
        if (lookup(one, 'where')?.expr) {
          const stands = standingWords(one, n, at, carriedAt.get(one)?.[0] ?? EYE);
          if (n === 'to' || !stands)
            return own(n, 'words without a where: nothing can become those that stand in the scene yet', eg);
          return shownBy(one, [wordsRegion(stands)]);
        }
        // (what the prelude gives them for standing is no mistake of the writer's)
        for (let l: Obj | null = one; l && !namedForms.has(l); l = l.base)
          for (const more of ['height', 'matter'])
            if (l.members.has(more))
              return own(n, `words with a text alone: those hung before you have no ${more}`, eg);
        const text = given(one, 'text', at);
        if (text?.t === 'str' && text.v.trim()) return { words: text.v };
        return own(n, 'words that say something', `${n} = words { text = "Just this" }`);
      }
      if (taken) return taken as Thing;
      const stood = one?.t === 'obj' ? shownAt(one, at) : undefined;
      if (stood) return stood;
      return own(n, `something it can tell the place of (by ${PLACED}), or ${NAMES.join(', ')}`, `${n} = flowers`);
    };
    const [from, to] = [thing('from'), thing('to')];
    const who = (one: Thing) => (typeof one !== 'object' ? one : 'words' in one ? one.words : whose.get(one));
    const same = typeof from === typeof to && who(from) === who(to);
    if (same) fail('type-mismatch', at, `The leaf "${name}" would become what it is.`, 'Write another thing for to.');
    return { becoming: { from, to, ...lasts } };
  }
  return { [leaf]: settingsOf(item, leaf, at, own) } as Given;
}
/** a view a leaf goes to is one the page lists too, so nothing is reached by a leaf alone; `same`: what else agrees */
function inViews(
  { pan, tilt, fov }: { [N in 'pan' | 'tilt' | 'fov']?: number | undefined },
  name: string,
  same: (v: World['views'][number]) => boolean,
  views: World['views'],
  at: Span,
): void {
  if (!views.some((v) => same(v) && v.pan === pan && v.tilt === tilt && v.fov === fov))
    fail(
      'type-mismatch',
      at,
      `The leaf "${name}" has a view the world does not list.`,
      'Write it once with let, and put it in views too.',
    );
}
/**
 * What a leaf names is there: its views are listed (`null`: it may look anywhere), its people stand in the world, its
 * sky is the world's.
 */
function listed(
  leaves: readonly Part[] | readonly Leaf[],
  views: World['views'] | null,
  people: readonly Obj[],
  sky: Obj,
  at: Span,
): void {
  for (const leaf of leaves) {
    const name = leaf.name ?? 'a part of a score';
    const nowhere = (what: string, write: string): never => {
      const problem = `The leaf "${name}" names a ${what} that stands nowhere in the world.`;
      return fail('type-mismatch', at, problem, `Write ${write}.`);
    };
    if ('plant' in leaf) listed(leavesOn(leaf.plant), views, people, sky, at);
    if ('score' in leaf) listed(leaf.score.contents, views, people, sky, at);
    if ('change' in leaf) {
      changed(leaf.change, name, people, sky, at);
      const { pan, tilt, fov } = leaf.change as Parameters<typeof inViews>[0];
      if (views && [pan, tilt, fov].some((x) => x !== undefined))
        inViews({ pan, tilt, fov }, name, (v) => !leaf.name || v.name === leaf.name, views, at);
    }
    const things = 'becoming' in leaf ? Object.values(leaf.becoming) : 'attention' in leaf ? [leaf.attention.on] : [];
    for (const thing of things) {
      if (typeof thing !== 'object' || 'words' in thing) continue;
      if ('shown' in thing) {
        if (!carriedAt.has(whose.get(thing) as Obj)) nowhere('form', 'the name of a part, such as river');
        continue;
      }
      if ('view' in thing) {
        if (views) inViews(thing.view, name, () => true, views, at);
        continue;
      }
      const form = whose.get(thing);
      thing.person = form ? people.indexOf(form) : -1;
      if (thing.person < 0) nowhere('person', 'the name of a part that is a person, such as someone');
    }
  }
}
/** the thing something is written from that stands in the world: the nearest */
function standsAs(v: Obj, things: readonly Obj[]): Obj | undefined {
  for (let l: Obj | null = v; l; l = l.base) if (things.includes(l)) return l;
  return undefined;
}
/** Says whose the pose of a change is, who stands there; and nothing in it is but a value that can change. */
function changed(change: Change, name: string, people: readonly Obj[], sky: Obj, at: Span): void {
  const v = whose.get(change) as Obj;
  const one = change.poses && standsAs(v, people);
  const eg = 'Write a part that is a person, and their pose: someone { pose = "tree" }.';
  if (change.poses && !one) fail('type-mismatch', at, 'The one given a pose stands nowhere in the world.', eg);
  if (v === one) fail('type-mismatch', at, 'This is a person as they are, which changes nothing.', eg);
  // (what is so at once has no length of its own)
  const travels = ['pan', 'tilt', 'fov', 'hour', 'grown', ...AIR].some((n) => n in change);
  if (lookup(v, 'duration')?.expr && !travels) {
    const no = `The leaf "${name}" has a duration, but what it gives is so at once.`;
    fail('type-mismatch', lookup(v, 'duration')?.span ?? at, no, 'Write silence { duration = 2s } after it.');
  }
  for (let l: Obj | null = v; l && l !== one && l !== sky && l !== bare && !library.has(l); l = l.base)
    for (const [n, member] of l.members)
      if (n !== 'name' && n !== 'duration' && !VALUES[n])
        fail(
          'not-yet',
          member?.span ?? at,
          `The leaf "${name}" gives another ${n}, which can't be changed as yet.`,
          `Take ${n} out. What can be is ${Object.keys(VALUES).join(', ')}.`,
        );
  if (one) change.poses = { [people.indexOf(one)]: change.poses?.[-1] as string };
}
/** A pose that the moves of a person don't come to: they are solved when the scene is built, for one round. */
const noWay =
  (at: Span) =>
  (pose: string, has: readonly string[]): never =>
    fail(
      'not-yet',
      at,
      `Nothing brings them to the pose "${pose}" yet. Their poses are ${[...new Set(has)].join(', ')}.`,
      'Write one of those, or put it in the longest of the scores that give them poses.',
    );
/** what a leaf's names are checked against, of each world read */
const stood = new WeakMap<Obj, { people: readonly Obj[]; rounds: readonly (readonly string[])[]; sky: Obj }>();
/** A thing a line adds to its scene: the name of the form it is made from, the text and the height it has (null: words
 * that leave their height to the library), and whether it says where. */
export interface Addition {
  adds: string;
  text: string | null;
  height: number | null;
  placed: boolean;
}
/** the name of what an expression is made from */
function madeFrom(made: Expr): string | undefined {
  let base = made;
  while (base.k === 'derive') base = base.base;
  return base.k === 'name' || base.k === 'member' ? base.name : undefined;
}
/** What a line adds, if it makes a thing that stands somewhere. */
function additionOf(v: Obj, made: Expr, at: Span): Addition | undefined {
  if (made.k !== 'derive' || leafForm(v) || !lookup(v, 'where')) return undefined;
  const adds = madeFrom(made) ?? 'thing';
  const [text, height] = [
    takesPart(v) === 'words' ? given(v, 'text', at) : undefined,
    lookup(v, 'height') && given(v, 'height', at),
  ];
  const metres = height && height.t === 'num' && height.dim === 'length' ? height.v : 1;
  return {
    ...{ adds, text: text?.t === 'str' ? text.v : null, placed: lookup(v, 'where')?.expr !== undefined },
    height: takesPart(v) === 'words' && !saysHeight(v) ? null : metres,
  };
}
/** whether words say how high they are, and don't leave it to the library */
function saysHeight(v: Obj): boolean {
  for (let l: Obj | null = v; l && !namedForms.has(l); l = l.base) if (l.members.get('height')?.expr) return true;
  return false;
}
/** Whether a name means something in a scene already: its own, one written above it, or the library's. */
export function isNamed(scene: Obj, name: string): boolean {
  if (lookup(scene, name)) return true;
  for (let e: Env | null = lookup(scene, 'weather')?.env ?? null; e; e = e.parent)
    if (e.vars?.has(name) || (e.self && lookup(e.self, name))) return true;
  return false;
}
/**
 * What a line says, in a world that has been read (worldOf), with its weather as it is `now`, in the page's units: a
 * leaf, or a thing it adds to the scene. A name in the line means what it means in that world, so `river` is its river
 * and `weather` its weather now, and what a line leaves out of a weather stays so. A leaf with no name goes by its
 * form's.
 */
export function readLine(scene: Obj, now: Weather, line: string): Leaf | Addition {
  afresh();
  const { lets, scene: said, span } = parse(line);
  const eg = 'Write a leaf, such as weather { mist = 0.6 } or moment { hour = 21 }.';
  if (lets[0]) fail('not-yet', lets[0].span, 'A line said to a scene is one expression, with no let.', eg);
  if (!said) return fail('no-scene', span, 'The line says nothing.', eg);
  const world = stood.get(scene);
  if (!world) throw new Error('readLine: the world must be read by worldOf first.');
  const part = lookup(scene, 'weather');
  const authored = part ? read(scene, 'weather', part.span) : undefined;
  if (!part || authored?.t !== 'obj') return fail('no-member', said.span, 'This scene has no weather to change.', eg);
  const weather = newObj(authored);
  for (const [name, v] of Object.entries(now)) {
    const { is, per = 1 } = VALUES[name] as (typeof VALUES)[string];
    const expr: Expr = { k: 'num', v: v * per, dim: is as Dim, span: part.span };
    weather.members.set(name, { ...(lookup(authored, name) as Member), expr });
  }
  // (in the world itself, for its parts are told by being the same; only while the line is read is its weather now's)
  scene.cache.set('weather', weather);
  try {
    const v = evalExpr(said, { self: scene, parent: part.env });
    const changes = v.t === 'obj' && standsAs(v, world.people);
    const adds = v.t === 'obj' && !changes && additionOf(v, said, said.span);
    if (adds) return adds;
    const leaf = leafOf(v);
    if (v.t !== 'obj' || !leaf || leaf === 'plant') {
      return fail(
        'type-mismatch',
        said.span,
        `What is said to a scene is a thing that stands in it, or one of ${MAY}; this is ${describe(v)}.`,
        eg,
      );
    }
    const name = nameOf(v, said.span) ?? madeFrom(said) ?? leaf;
    const one = { name, ...givenBy(v, leaf, name, 'line', said.span) };
    // (the views on a plant's leaves are the page's too; a line may look anywhere)
    listed([one], null, world.people, world.sky, said.span);
    for (const [i, its] of world.rounds.entries())
      for (const { pose } of posesIn(one, i)) if (!its.includes(pose)) noWay(said.span)(pose, its);
    return one;
  } finally {
    scene.cache.set('weather', authored);
  }
}
/** a world's own weather, which is no part of a score and has no length */
function always(v: Obj): Obj {
  const own = lookup(v, 'duration');
  if (own?.expr) fail('type-mismatch', own.span, "The world's own weather has no duration.", 'Take duration out.');
  return v;
}
/** the world's own numbers beside its parts: the Eye's height and latitude, its weather and when it opens */
function standsIn(scene: Obj, part: (o: Obj, name: string) => Obj, at: Span) {
  const own = wrongIn(scene, 'world', 'world', at);
  const says = (name: string) => wrongIn(part(scene, name), name, name, at);
  return {
    eyeHeight: between(scene, 'eyeHeight', [0.1, 1000], 'length', at, own, 'eyeHeight = 1.7m'),
    latitude: between(scene, 'latitude', [-90, 90], 'angle', at, own, 'latitude = 45°'),
    weather: !lookup(scene, 'weather')
      ? undefined
      : numbersOf<keyof Weather>(always(part(scene, 'weather')), AIR, at, says('weather')),
    // (a world that says no growth is full grown)
    growth: lookup(scene, 'growth') ? numbersOf(part(scene, 'growth'), ['grown'], at, says('growth')) : { grown: 1 },
    moons: numbersOf(part(scene, 'sky'), ['moons'], at, says('sky')).moons,
    opening: !lookup(scene, 'opening')
      ? undefined
      : {
          ...numbersOf(part(scene, 'opening'), ['hour'], at, says('opening')),
          date: dayOf(part(scene, 'opening'), at, says('opening')),
        },
  };
}
function placedProfile(v: Obj, path: string, own: Span, from: Spot): Rock | undefined {
  const profile = profileOf(v, own);
  if (profile) {
    const where = given(v, 'where', own);
    if (where?.t !== 'place' || where.h !== undefined)
      fail('type-mismatch', own, `Give ${path} a place on the ground.`, 'Write where = @N/10m.');
    const number = numberOf(v, `${path}`, own);
    const one = { ...profile, x: from.x + where.x, z: from.z + where.z, number };
    return rocksOf(v, [one], own, () => worldValue(v, 'matter', 'matter', own))[0];
  }

  return undefined;
}
/** words that stand in the world: where, how high, and what they are made of */
export interface Standing {
  form?: string;
  text: string;
  x: number;
  z: number;
  height: number;
  matter: PlainMatter;
}
function standingWords(v: Obj, path: string, own: Span, from: Spot): Standing | undefined {
  if (takesPart(v) !== 'words') return undefined;
  const eg = `part ${path.split('.').at(-1)} = words { text = "Just this"; where = @N/10m }`;
  const wrong = (n: string, needs: string): never =>
    fail(
      'type-mismatch',
      lookup(v, n)?.expr ? (lookup(v, n)?.span ?? own) : own,
      `The ${n} of "${path}" must be ${needs}.`,
      `Write ${eg}.`,
    );
  const [text, where, tall] = [given(v, 'text', own), given(v, 'where', own), given(v, 'height', own)];
  if (text?.t !== 'str' || !text.v.trim()) return wrong('text', 'words that say something');
  if (tall?.t !== 'num' || tall.dim !== 'length' || !(tall.v > 0)) return wrong('height', 'a length over 0');
  if (where?.t !== 'place' || where.h !== undefined) return wrong('where', 'a place on the ground, for them to stand');
  const [x, z] = [from.x + where.x, from.z + where.z];
  // (they turn to the Eye, which no way does from where it is)
  if (Math.hypot(x, z) < 0.5) return wrong('where', 'half a metre or more away from you');
  return {
    text: text.v,
    x,
    z,
    height: tall.v,
    matter: bareIn(v, 'matter', `The matter of "${path}"`, own),
  };
}
/** the views a world lists, each a name and where one looks */
function viewsIn(scene: Obj, at: Span): World['views'] {
  const vat = lookup(scene, 'views')?.span ?? at; // a view's mistake is shown at the views list
  const viewList = lookup(scene, 'views') ? worldValue(scene, 'views', 'list', at).items : [];
  return viewList.map((v) => {
    if (v.t !== 'obj')
      return fail(
        'type-mismatch',
        vat,
        `A view must be a form, found ${describe(v)}.`,
        'Write view { name = "...", pan = ..., tilt = ..., fov = ... }.',
      );
    const g = (n: string): number => {
      const x = lookup(v, n) ? read(v, n, vat) : undefined;
      return x?.t === 'num'
        ? x.v
        : fail(
            'unbound-input',
            vat,
            `A view has no number "${n}"${x ? `, found ${describe(x)}` : ''}.`,
            `Write ${n} = ... in the view.`,
          );
    };
    const nm = lookup(v, 'name') ? read(v, 'name', vat) : undefined;
    if (nm?.t !== 'str') fail('unbound-input', vat, 'A view has no name.', 'Write name = "..." in the view.');
    return { name: nm.v, pan: g('pan'), tilt: g('tilt'), fov: g('fov') };
  });
}
/** the views, the scores and what plays from the start. Every leaf in them, and in what answers a touch, is checked;
 * the people are given the round of poses that they are put through */
function leavesOf(scene: Obj, touches: Leaf[], people: Person[], peopleForms: Obj[], sky: Obj, at: Span) {
  const views = viewsIn(scene, at);
  const own = lookup(scene, 'scores');
  const scores = {
    anywhere: scoresIn(preludeScores.get(scene), 'the prelude', at),
    here: scoresIn(own ? read(scene, 'scores', at) : undefined, 'the world', own?.span ?? at),
  };
  const playing = playingIn(scene);
  for (const leaves of [scores.anywhere, scores.here, playing, touches]) listed(leaves, views, peopleForms, sky, at);
  const begun = [...scores.here, ...playing, ...touches];
  for (const [i, one] of people.entries()) one.round = roundOf(begun, i, one.pose, noWay(at));
  return { views, scores, playing };
}
/** the form that answers a touch of what is drawn at a path: itself, or the nearest that it is a part of */
function answering(forms: World['forms'], path: string): { form?: string } {
  for (let own = path; own; own = own.slice(0, Math.max(0, own.lastIndexOf('.'))))
    if (forms.some((one) => one.path === own)) return { form: own };
  return {};
}
/** Refuses a flower or a grass that is no population of them. */
function notAlone(v: Obj, path: string, at: Span): void {
  const flower = isFlower(v);
  if (!flower && !isGrass(v)) return;
  const [is, where] = flower
    ? ['a flower, which grows in grass and not by itself', 'within(@N/20m, 5m); spacing = 30cm']
    : ['one tuft of grass, which does not grow by itself', 'within(@N/20m, 5m); spacing = 7cm'];
  fail(
    'type-mismatch',
    at,
    `"${path}" is ${is}.`,
    `Write a population of it, as part ${path.split('.').at(-1)} = ` +
      `population { of = ${flower ? 'poppy' : 'grass'}; where = ${where} }.`,
  );
}
/** Refuses a sown grass that lets another share of the light through than the meadow it is in. */
function inMeadow({ beds, meadow }: Green, at: Span): void {
  for (const { name, grass } of beds) {
    if (!grass || !meadow) continue; // (the first grass is the meadow, so one that is sown has one)
    if (grass.transmission !== meadow.matter.transmission)
      fail(
        'type-mismatch',
        at,
        `"${name}" lets another share of the light through than the meadow, and nothing draws that yet.`,
        `Write transmission = ${meadow.matter.transmission} in its matter.`,
      );
  }
}
export function worldOf(scene: Obj, sceneSpan?: Span): World {
  afresh();
  asking = askedOf.get(scene) ?? asking;
  const at: Span = sceneSpan ?? sceneSpans.get(scene) ?? { start: 0, end: 0, line: 1, col: 1 };
  const part = (o: Obj, name: string): Obj => {
    const v = read(o, name, at);
    return v.t === 'obj'
      ? v
      : fail('type-mismatch', at, `"${name}" must be a form, found ${describe(v)}.`, `Write part ${name} = ... .`);
  };
  const get = <K extends Value['t']>(o: Obj, name: string, t: K) => worldValue(o, name, t, at);
  const ground = part(scene, 'ground');
  const ocean = part(scene, 'ocean');
  const sky = part(scene, 'sky');
  // the forms nothing here draws yet: the scene's parts and the ground's,
  // but the ones the world reads (and a pin or a range, which the ground reads as its parts)
  const read1 = new Set(['coast', 'ground', 'ocean', 'sky', 'river', 'weather', 'opening', 'growth']);
  const notDrawn: string[] = [];
  const rocks: World['rocks'] = [];
  const words: Standing[] = [];
  const whitewater: World['whitewater'] = [];
  const stirs: Stir[] = [];
  const people: Person[] = [];
  const peopleForms: Obj[] = [];
  const forms = formsOf(scene, at);
  const plants: Grown[] = [];
  const populations: World['populations'] = [];
  const green: Green = { beds: [] };
  const plain = (o: Obj, what: string): PlainMatter => matterIn(o, 'matter', what, at);
  const groundMatter = (): Matter => get(ground, 'matter', 'matter');
  const unread = (o: Obj, path: string, from = EYE): void => {
    for (const n of objParts(o)) {
      const v = read(o, n, at);
      if (path === '' && read1.has(n)) continue;
      if (v.t !== 'obj') {
        notDrawn.push(`${path}${n}`);
        continue;
      }
      const alone = (what: string): void => {
        if (from !== EYE)
          fail(
            'type-mismatch',
            lookup(o, n)?.span ?? at,
            `"${path}${n}" is ${what}, which an object with a place can't carry yet.`,
            'Write it as a part of the world, with its own place.',
          );
      };
      if (lookup(v, 'relief')) {
        alone('a range of hills');
        continue;
      }
      const stroke = whitewaterOf(v, at);
      if (stroke !== undefined) {
        alone('white water');
        whitewater.push(stroke);
        continue;
      }
      const own = lookup(o, n)?.span ?? at;
      notAlone(v, `${path}${n}`, own);
      if (lookup(v, 'of')) {
        if (growsIn(green, v, `${path}${n}`, own, from, alone)) continue;
        const laid = membersOf(v, `${path}${n}`, own);
        const its = answering(forms, `${path}${n}`);
        const moved = <T extends Spot>(one: T): T => ({ ...one, ...its, x: one.x + from.x, z: one.z + from.z });
        const many = { ...laid, plants: laid.plants.map(moved), rocks: laid.rocks.map(moved) };
        if (many.rocks.length) rocks.push(...rocksOf(many.of, many.rocks, own, groundMatter));
        // (one that laid no rocks is told of as one whose plants have nowhere to stand is)
        if (!many.rocks.length) populations.push({ name: `${path}${n}`, plants: many.plants });
        continue;
      }
      const touch = answering(forms, `${path}${n}`);
      const said = standingWords(v, `${path}${n}`, own, from);
      if (said) {
        words.push({ ...said, ...touch });
        continue;
      }
      const profile = placedProfile(v, `${path}${n}`, own, from);
      if (profile) {
        rocks.push({ ...profile, ...touch });
        continue;
      }
      const thing = thingOf(v, `${path}${n}`, own, undefined, from);
      if (thing) {
        if ('plant' in thing) plants.push({ ...thing.plant, ...touch });
        else if ('person' in thing) {
          people.push({ ...thing.person, ...touch });
          peopleForms.push(v);
        } else if ('stir' in thing) addStir(stirs, thing.stir, `${path}${n}`, own);
        else rocks.push(...rocksOf(v, [{ ...thing.rock, ...touch }], own, groundMatter));
        continue;
      }
      const carries = carriesFrom(v, at);
      if (carries) {
        holders.add(v);
        unread(v, `${path}${n}.`, { x: from.x + carries.x, z: from.z + carries.z });
        continue;
      }
      const where = lookup(v, 'where') ? read(v, 'where', at) : undefined;
      if (where && objParts(v).length > 0)
        fail(
          'type-mismatch',
          own,
          `"${path}${n}" has parts to carry, and its where is not a place on the ground.`,
          'Write a place with no height, as where = @N/10m.',
        );
      if (where?.t === 'place' && where.h !== undefined) alone('a pin of the ground');
      // (a pin: the ground holds to its own)
      if (where?.t === 'place' && where.h !== undefined && path.startsWith('ground.')) continue;
      if (where?.t === 'place') notDrawn.push(`${path}${n}`);
      else if (objParts(v).length === 0) notDrawn.push(`${path}${n}`);
      else {
        holders.add(v);
        unread(v, `${path}${n}.`, from);
      }
    }
  };
  unread(scene, '');
  unread(ground, 'ground.');
  const rivers = lookup(ground, 'rivers') ? get(ground, 'rivers', 'list').items : [];
  const first = rivers[0];
  const { views, scores, playing } = leavesOf(
    scene,
    [...forms.map((one) => one.touched), ...wornBy(plants)],
    people,
    peopleForms,
    sky,
    at,
  );
  stood.set(scene, { people: peopleForms, rounds: people.map((one) => one.round), sky });
  inMeadow(green, at);
  return {
    river: first?.t === 'obj' && lookup(first, 'matter') ? plain(first, 'A river') : undefined,
    notDrawn,
    rocks,
    whitewater,
    stirs,
    forms,
    people,
    words,
    ...standsIn(scene, part, at),
    plants,
    populations,
    beds: green.beds,
    meadow: green.meadow,
    wild: green.wild,
    views,
    scores,
    playing,
    height: get(ground, 'height', 'field').node,
    matter: plain(ground, 'The ground'),
    soil: bareIn(ground, 'soil', "The ground's soil", at, 0),
    soilTo: bareIn(ground, 'soil', "The ground's soil", at, 1).color,
    pebbles: bareIn(ground, 'pebbles', "The ground's pebbles", at),
    sea: get(ocean, 'level', 'num').v,
    ocean: plain(ocean, 'The sea'),
    get air() {
      return plain(sky, 'The air');
    },
    get horizon() {
      return colourIn(sky, 'horizon', at);
    },
    get zenith() {
      return colourIn(sky, 'zenith', at);
    },
  };
}

/** The world's ground: the scene's output `height`, a field. */
export function groundOf(scene: Obj): Node {
  const at: Span = { start: 0, end: 0, line: 1, col: 1 };
  if (!lookup(scene, 'height'))
    return fail('no-member', at, 'The scene has no output "height".', 'Write output height: Field = ... in the scene.');
  return asField(read(scene, 'height', at), at);
}
export { DiagError, diag };
