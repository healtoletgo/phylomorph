// What a plant looks like is said in the scene: ranges of colours, a leaf's light, the kinds of tree, and their mistakes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DiagError } from '../src/landfall/form/diagnostics.ts';
import { world } from '../src/landfall/world.ts';

const file = (p: string) => readFileSync(new URL(`../src/landfall/${p}`, import.meta.url), 'utf8');
const [scene, prelude] = [file('scenes/bellstone-estuary.form'), file('prelude.form')];
/** the scene with more in its world, and more above it */
const built = (more = '', above = '') => world(`${above}\n${scene.replace(/\}\s*$/, () => `${more}\n}\n`)}`, prelude);
const diagOf = (...asked: Parameters<typeof built>): DiagError['diag'] => {
  try {
    built(...asked);
  } catch (e) {
    // (world.ts says which file it is in, and keeps what was said)
    const said = e instanceof Error && !(e instanceof DiagError) ? e.cause : e;
    if (said instanceof DiagError) return said.diag;
    throw e;
  }
  assert.fail('expected a diagnostic');
};
const near = (a: number[], b: number[]) =>
  a.forEach((x, i) => {
    assert.ok(Math.abs(x - (b[i] as number)) < 0.002, `${a} is not ${b}`);
  });

test('a red maple is a broadleaf with an autumn of its own', () => {
  const w = built(
    'part maple = redMaple { where = @171°/40m }',
    `let redMaple = broadleaf {
      height = 11m; width = 9m; crownBase = 2.6m
      autumn = matter(color(0.50, 0.17, 27°, 1)..color(0.58, 0.18, 38°, 1), 0.8, 0.1) }`,
  );
  const maple = w.plants.at(-1);
  assert.ok(maple?.look.name === 'Tree' && maple.look.leafFall === 1);
  const other = w.plants.find((p) => p.look.name === 'Tree');
  assert.deepEqual(maple.look.foliage, other?.look.foliage);
  assert.notDeepEqual(maple.look.autumn, other?.look.autumn);
  assert.deepEqual(maple.look.autumn?.transmission, [
    [0.1, 0.1, 0.1],
    [0.1, 0.1, 0.1],
  ]);
});

test('the colours are those the drawing had, in linear light', () => {
  const w = built();
  const birch = w.plants.find((p) => p.look.name === 'Paper birch');
  near(birch?.look.foliage.color[0] ?? [], [0.058, 0.128, 0.028]);
  near(birch?.look.foliage.transmission[1] ?? [], [0.15, 0.24, 0.02]);
  near(birch?.look.autumn?.color[1] ?? [], [0.6, 0.42, 0.028]);
  const pine = w.plants.find((p) => p.look.name === 'Pine');
  assert.equal(pine?.look.autumn, undefined, 'an evergreen does not turn');
  assert.equal(pine?.look.leafFall, 0);
});

const ranged = 'let ranged = matter(color(0.3, 0, 0°, 1)..color(0.8, 0, 0°, 1), 0.6, 0)';

test('a rock is somewhere in a range of colours, by its number', () => {
  const rock = (n: number) => `part rock${n} = rock { where = @N/${n}m; height = 1m; width = 1m; matter = ranged }`;
  const w = built(`${rock(411)}\n${rock(412)}`, ranged);
  const [a, b] = w.rocks.filter((r) => [-411, -412].includes(Math.round(r.z))).map((r) => r.matter.color[0]);
  assert.ok(a !== undefined && b !== undefined && a !== b);
  for (const x of [a, b]) assert.ok(x > 0.15 && x < 0.8, `${x}`);
});

test('a mistake in a look is refused, with what to write', () => {
  const tree = (of: string, more: string) =>
    `part odd = ${of} { where = @N/40m; height = 9m; width = 5m; crownBase = 1m; ${more} }`;
  const wrong = [
    [tree('pine', 'trunkWidth = 0m - 1m'), /trunkWidth of 0 or more/, /trunkWidth = /],
    [tree('pine', 'barkPicture = "oak bark"'), /no picture "oak bark"/, /"pine bark"/],
    [tree('paperBirch', 'leafFall = 1.4'), /leafFall from 0 to 1/, /leafFall = 1/],
    ['part odd = pin { where = 1m..color(0.5, 0, 0°, 1) }', /two numbers or two colors/, /color/],
    ['part odd = person { where = @N/9m; clothes = ranged }', /clothes takes one color/, /matter\(/],
    ['part odd = grass { matter = ranged }', /Grass takes one color/, /matter\(/],
    [tree('pine', 'bark = glowing'), /strand lets no light by/, /last part is 0/],
    ['part odd = rock { where = @N/9m; height = 1m; width = 1m; matter = glowing }', /plain transmission/, /number/],
    ['part odd = object { input c: Range = ranged2 }', /Range/, /Range/],
  ] as const;
  const above = `${ranged}
    let glowing = matter(color(0.5, 0, 0°, 1), 0.6, color(0.5, 0.1, 120°, 1))
    let ranged2 = color(0.3, 0, 0°, 1)..color(0.8, 0, 0°, 1)`;
  for (const [more, said, help] of wrong) {
    const d = diagOf(more, above);
    assert.match(d.message, said, more);
    assert.match(d.help, help, more);
  }
  // (the world has a matter of its own, and matter() can be called in it all the same)
  const w = built(
    'let mine = matter(color(1, 0, 0°, 1), 0, 0)\npart odd = rock { where = @N/9m; height = 1m; width = 1m; matter = mine }',
  );
  assert.ok(w.rocks.some((r) => r.matter.color.every((c) => Math.abs(c - 1) < 1e-3)));
});

test('a transmission is a share, and what lies on a rock has a colour of its own too', () => {
  for (const t of ['7', '-1..0.5'])
    assert.match(
      diagOf('', `let odd = matter(color(0.5, 0, 0°, 1), 0, ${t})\nlet other = odd`).message,
      /from 0 to 1/,
      t,
    );
  const w = built(
    'part odd = rock { where = @N/411m; height = 1m; width = 1m; matter = mossy }',
    `${ranged}\nlet mossy = steeper(matter(color(0.4, 0, 0°, 1), 0.8, 0), ranged, 30°, 0.2)`,
  );
  const rock = w.rocks.find((r) => Math.round(r.z) === -411);
  assert.ok(rock?.matter.layers[0] && !rock.matter.layers[0].matter.ends);
});

test('the ground says its soil and its pebbles', () => {
  const w = built();
  near(
    w.soil.color.map((x) => x ** 2.2),
    [0.2, 0.15, 0.085],
  );
  near(
    w.pebbles.color.map((x) => x ** 2.2),
    [0.23, 0.205, 0.155],
  );
  const of = (soil: string) => () => world(scene.replace('= ground {', `= ground { soil = ${soil};`), prelude);
  assert.match(scene, /= ground \{/);
  assert.match(diagOf('part odd = grass { matter = ranged }', ranged).help, /let mine = .* above the world/);
  for (const soil of ['grassMatter', 'streamMatter']) assert.throws(of(soil), /takes one matter that lets no light by/);
});

test('the meadow says its flowers, and a mistake in one is refused', () => {
  const flowers = (more: string, above = '') =>
    world(`${above}\n${scene.replace('part meadow = grass {', (was) => `${was} ${more}`)}`, prelude).meadow?.flowers;
  const w = built();
  assert.equal(w.meadow?.flowers.length, 5);
  near(w.meadow?.flowers[0]?.petals.color[0] ?? [], [0.8, 0.075, 0.02]);
  assert.deepEqual(flowers('flowers = []'), []);
  const [blue] =
    flowers(
      'flowers = [flax]',
      'let flax = cornflower { petalCount = 5; petals = matter(color(0.4, 0.1, 270°, 1)..color(0.6, 0.1, 270°, 1), 0.8, 0.5) }',
    ) ?? [];
  assert.ok(blue && blue.petalCount === 5 && blue.petals.transmission === 0.5);
  assert.notDeepEqual(blue.petals.color[0], blue.petals.color[1]);
  const said = (more: string) => {
    try {
      flowers(more);
    } catch (e) {
      const d = e instanceof DiagError ? e : (e as Error).cause;
      if (d instanceof DiagError) return `${d.diag.message} ${d.diag.help}`;
      throw e;
    }
    return assert.fail(more);
  };
  for (const [more, wrong] of [
    ['flowers = [pine]', /made from flower, .* flowers = \[/],
    ['flowers = 3', /Expected List.* Write a List/],
    ['flowers = [poppy { petalCount = 11 }]', /petalCount from 1 to 10.* petalCount = 5/],
    ['flowers = [poppy { petalCount = 4.5 }]', /a whole number of petals/],
    ['flowers = [poppy { cup = 0.5 }]', /Expected Angle/],
    ['flowers = [poppy { cup = 100° }]', /cup from 0 to 90°.* cup = 20°/],
    ['flowers = [poppy { petals = needleMatter }]', /petals with a plain transmission.* let mine = .* above the world/],
    ['matter = steeper(grassMatter, rockMatter, 30°, 0.2)', /one matter for its blades.* above the world/],
    ['flowers = [flower { petalCount = 5 }]', /petalWidth from/],
  ] as const)
    assert.match(said(more), wrong, more);
  assert.match(diagOf('part lone = poppy { cup = 3° }').message, /grows in grass/);
});
