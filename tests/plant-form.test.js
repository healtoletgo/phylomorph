import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { plantOf } from '../src/arising/plant-shapes.ts';
import { evaluate, worldOf } from '../src/language/eval.ts';

const file = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const [estuary, prelude] = [file('arising/bellstone-estuary.form'), file('language/prelude.form')];
const REEDS = 'of = reed { height = 1.9m; width = 1m }';
const plants = (of) => {
  assert.ok(estuary.includes(REEDS));
  return worldOf(evaluate(estuary.replace(REEDS, `of = ${of}`), {}, prelude))
    .populations.flatMap((one) => one.plants)
    .filter((one) => one.look.name === 'Plant' || one.look.name === 'Reed');
};
const stand = (one) => plantOf({ ...one, foot: [3, -1, -20], slope: [0, 0] }).pieces;

test('a reed is drawn by its form, the same each time, and each by its own number', () => {
  const [one, other] = plants('reed { height = 1.9m; width = 1m }');
  assert.equal(one.look.program, other.look.program);
  assert.deepEqual(stand(one), stand(one));
  assert.notDeepEqual(stand(one)[0].at, stand(other)[0].at);
  assert.ok(stand(one).every((piece) => piece.at.every(Number.isFinite) && piece.w0 >= 0));
});

test('a plant nobody prepared is drawn, and its own lengths are scaled with it', () => {
  const [one] = plants(`plant { height = 2m; width = 1m; input knot: Length = 50cm; contents = each(height / knot,
    (i) => strand { through = [{ where = place(0°, 0m, knot * i); width = 2cm },
      { where = place(90° * i, 20cm, knot * i); width = 1cm }] }) }`);
  assert.equal(new Set(stand(one).map((piece) => piece.at[1].toFixed(4))).size > 3, true);
  assert.ok(Math.abs(one.height / one.given.knot - 4) < 1e-9);
});

test('a plant that can’t be drawn is refused, with what to write', () => {
  const contents = (said) => () => plants(`plant { height = 1m; contents = [${said}] }`);
  assert.throws(contents('[bell {}]'), /made of strands and shoots/);
  assert.throws(contents('[strand { through = [] }]'), /two places or more/);
  assert.throws(contents('each([1, 2][whole(height / 1m)], (i) => strand {})'), /known only as each one is made/);
  assert.throws(contents('each(20000, (i) => strand {})'), /each counts 0 to 10000/);
  assert.throws(() => plants('plant { height = 1m }'), /contents/);
  assert.throws(() => plants('plant { height = 1m; let f = (i) => f(i + 1); contents = f(0) }'), /deep/);
});

const LINE = '{ through = [{ where = place(0°, 0m, 0m); width = 1cm }, { where = place(0°, 0m, 1m); width = W }] }';
const strand = (width) => `strand ${LINE.replace('W', width)}`;
/** one plant 2 m high, its pieces' places and widths: drawn with its numbers open, or with `height` written in as 2m */
const drawn = (contents, fixed) => {
  const said = fixed ? contents.replaceAll('height', '2m').replaceAll('number', '7') : contents;
  const [one] = plants(`plant { height = 2m; contents = [${said}] }`);
  const as = { ...one, height: 2, width: 1, number: 7 };
  return stand(as).map(({ at, way, w0, w1 }) => [at, way, w0, w1]);
};

test('a number left open comes to what it would if it were known', () => {
  for (const contents of [
    `each(3, (i) => if number * 0 + i < 1 then [] else ${strand('1cm * power(number * 0 + i - 1, 0.5)')})`,
    `if height > 5m then each(whole((height - 5m) / 1m), (i) => ${strand('1cm')}) else ${strand('2cm')}`,
    `[${strand('if height > 1m then 1cm else 2cm')}, ${strand('if height < 1m then 1cm else 2cm')}]`,
    `each(whole(height / 50cm), (i) => if !(i < 1) && i < 3 then ${strand('1cm * i')} else [])`,
    `each(2, (i) => each(whole(height / 1m), (k) => ${strand('1cm * random(number, i, k)')}))`,
    `if height < 1m then [] else if height <= 2m then ${strand('low([height / 100, 1cm])')} else ${strand('3cm')}`,
  ])
    assert.deepEqual(drawn(contents, false), drawn(contents, true), contents);
});

test('a plant that makes no sense, or has no end, is refused by name', () => {
  const refused = (contents, why) => assert.throws(() => drawn(contents, false), why, contents);
  refused(`[${strand('1cm * (height / 0m)')}]`, /“Plant”.*width.* is Infinity/);
  refused(`[${strand('0cm - height')}]`, /“Plant”.*width.* is -2/);
  refused(`[${strand('1cm * power(0 - height / 1m, 0.5)')}]`, /“Plant”.*NaN/);
  refused(`[${strand('1cm * random(number, 0.5)')}]`, /random takes whole numbers, found 0.5/);
  const endless = (f) => () => plants(`plant { height = 2m; let f = ${f}; contents = f(28) }`);
  assert.throws(endless('(k) => if k < 1 then [] else [f(k - 1), f(k - 1)]'), /more than 200000/);
  assert.throws(endless('(k) => if k < height / 1m then [] else [f(k + 1)]'), /deep/);
  assert.throws(() => plants('plant { height = 2m; finest = 50cm; contents = [] }'), /no finest written/);
  assert.throws(() => plants('plant { height = 2m; input k: Number = 1 / 0; contents = [] }'), /k.*Infinity/);
  refused('each(10000, (i) => each(10000, (k) => []))', /more than 200000 things/);
  refused('each(whole(5000 * height / 1m), (i) => each(whole(5000 * height / 1m), (k) => []))', /more than 200000/);
});

test('a kind of tree nobody prepared is made from a tree, and a name of the scene stands before one of the tree’s own', () => {
  const said = (more) => worldOf(evaluate(estuary.replace(/\}\s*$/, `${more} }`), {}, prelude)).plants.at(-1);
  const palm = `tree { height = tall; where = @N/12m; name = "Palm"
    let crown = (i) => each(9, (k) => shoot { where = trunk(i, tall); toward = place(40° * k, 1m, 0.2m); length = 2m }) }`;
  const one = said(`let tall = 7m\n part palm = ${palm}`);
  assert.deepEqual([one.look.name, one.height], ['Palm', 7]);
  const leaves = stand(one).filter((piece) => piece.picture >= 0);
  assert.equal(leaves.length, 9);
  assert.throws(() => said('part odd = pine { where = @N/12m; stems = 1.5 }'), /“Pine”.*whole, not 1.5/);
});

const own = (more, lets = '') =>
  worldOf(evaluate(estuary.replace(/\}\s*$/, `${more}\n}`).replace(/^let /m, `${lets}\nlet `), {}, prelude)).plants;
const shown = (one) => [one.look.program, one.look.matters, one.look.foliage];
const upright = (more) =>
  `strand { through = [{ where = place(0°, 0m, 0m); width = 1cm }, { where = place(0°, 0m, 1m); width = 1cm }]; ${more} }`;
test('plants share a program only when all they say is the same', () => {
  const colours =
    'let mA = matter { color = color(0.5, 0.1, 20°, 1); roughness = 0.9 }\nlet mB = matter { color = color(0.6, 0.1, 90°, 1); roughness = 0.9 }';
  const kin = `${colours}\nlet kin = plant { height = 1m; input warm: Bool = true; foliage = if warm then mA else mB; contents = [${upright('matter = mA')}] }`;
  const [first, second] = ['where = @N/9m', 'where = @N/12m; warm = false'].map((said) => `part odd = kin { ${said} }`);
  const alone = own(second, kin).at(-1);
  own(first, kin);
  assert.deepEqual(shown(own(second, kin).at(-1)), shown(alone));
  assert.deepEqual(shown(own(`${first}\n${second.replace('odd', 'even')}`, kin).at(-1)), shown(alone));
  const basic = `let size = 1cm
    let basic = plant { height = 1m; let size = 5cm; contents = [${upright('').replace('width = 1cm', 'width = size')}] }
    let mine = basic { let c = (i) => ${upright('').replace('width = 1cm', 'width = size')}; contents = [c(0)] }`;
  const [plain, wide] = own(
    'part odd = mine { where = @N/9m }\npart even = mine { where = @N/9m; let size = 9cm }',
    basic,
  ).slice(-2);
  assert.deepEqual([stand(plain)[0].w0, stand(wide)[0].w0], [0.005, 0.045]);
});
test('a mistake deep in lists is told at once, and a loop that can’t be written leaves nothing behind', () => {
  const nested = Array.from({ length: 24 }).reduce((inner) => `each(1, (i) => ${inner})`, 'nothing_here');
  const began = performance.now();
  assert.throws(() => drawn(nested, false), /nothing_here/);
  assert.ok(performance.now() - began < 1500);
  const one = own(`part odd = plant { where = @N/9m; height = 1m
    let m = (h) => matter { color = color(0.5, 0.1, h, 1); roughness = 0.9 }
    contents = each(2, (i) => strand { through = [{ where = place(0°, 0m, 0m); width = 1cm }, { where = place(0°, 0m, 1m); width = 1cm }]
      matter = if i > 5 then m(10°) else if i < 1 then m(50°) else m(90°) }) }`).at(-1);
  assert.equal(one.look.matters.length, 3);
});
test('a plant’s own slope is refused, and matter { } makes one inside a strand', () => {
  assert.throws(() => plants('plant { height = 1m; let slope = 20°; contents = [] }'), /no slope of its own/);
  const [one] = plants(
    `plant { height = 1m; contents = [${upright('contents = [shoot { where = place(0°, 0m, 1m); toward = place(0°, 0m, 1m); length = 1cm; matter = matter { color = color(0.5, 0.1, 20°, 1); transmission = 0.1 } }]')}] }`,
  );
  assert.equal(one.look.matters.length, 2);
});
