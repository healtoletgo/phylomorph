// What a plant looks like is said in the scene: ranges of colours, a leaf's light, the kinds of tree, and their mistakes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DiagError } from '../src/language/diagnostics.ts';
import { world } from '../src/language/read.ts';

const file = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const [scene, prelude] = [file('arising/bellstone-estuary.form'), file('language/prelude.form')];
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
      autumn = matter { color = color(0.50, 0.17, 27°, 1)..color(0.58, 0.18, 38°, 1); transmission = 0.1 } }`,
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

const ranged = 'let ranged = matter { color = color(0.3, 0, 0°, 1)..color(0.8, 0, 0°, 1); roughness = 0.6 }';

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
    [
      'part odd = population { of = grass { matter = ranged }; where = within(@N/9m, 3m); spacing = 9cm }',
      /Grass takes one color/,
      /matter \{/,
    ],
    [tree('pine', 'bark = glowing'), /No light goes through a strand/, /no transmission/],
    ['part odd = rock { where = @N/9m; height = 1m; width = 1m; matter = glowing }', /plain transmission/, /number/],
    ['part odd = object { input c: Range = ranged2 }', /Range/, /Range/],
  ] as const;
  const above = `${ranged}
    let glowing = matter { color = color(0.5, 0, 0°, 1); roughness = 0.6; transmission = color(0.5, 0.1, 120°, 1) }
    let ranged2 = color(0.3, 0, 0°, 1)..color(0.8, 0, 0°, 1)`;
  for (const [more, said, help] of wrong) {
    const d = diagOf(more, above);
    assert.match(d.message, said, more);
    assert.match(d.help, help, more);
  }
  // (the world has a matter of its own, and matter { } makes one in it all the same)
  const w = built(
    'let mine = matter { color = color(1, 0, 0°, 1); roughness = 0 }\npart odd = rock { where = @N/9m; height = 1m; width = 1m; matter = mine }',
  );
  assert.ok(w.rocks.some((r) => r.matter.color.every((c) => Math.abs(c - 1) < 1e-3)));
});

test('a matter is written with its parts by name, and one part can be changed', () => {
  const stone = (matter: string) => `part odd = rock { where = @N/411m; height = 1m; width = 1m; matter = ${matter} }`;
  const made = (matter: string) =>
    built(stone(matter), 'let slate = matter { color = color(0.4, 0, 0°, 1); roughness = 0.7 }').rocks.find(
      (r) => Math.round(r.z) === -411,
    )?.matter;
  assert.equal(made('slate { color = color(0.6, 0, 0°, 1) }')?.roughness, 0.7);
  assert.deepEqual(made('slate { roughness = 0.2 }')?.color, made('slate')?.color);
  for (const [matter, said] of [
    ['matter(color(0.4, 0, 0°, 1), 0.7, 0)', /parts by name.*matter \{ color = /],
    ['matter { roughness = 0.7 }', /no color/],
    ['slate { rough = 0.7 }', /no input "rough".*roughness/],
    ['slate { roughness = 20cm }', /roughness is a number/],
  ] as const) {
    const { message, help } = diagOf(stone(matter), 'let slate = matter { color = color(0.4, 0, 0°, 1) }');
    assert.match(`${message} ${help}`, said, matter);
  }
});

test('a rock and a plant can glow, and what cannot yet says so', () => {
  const lit = 'let lit = matter { color = color(0.4, 0, 0°, 1); roughness = 0.7; glow = 0.5 }';
  const rock = (matter: string) => `part odd = rock { where = @N/411m; height = 1m; width = 1m; matter = ${matter} }`;
  const program = (matter: string) => built(rock(matter), lit).rocks.find((r) => Math.round(r.z) === -411)?.program;
  assert.match(program('lit') ?? '', /vec3f\(0\.5, 0\.5, 0\.5\)\);$/);
  assert.match(program('(spot) => lit { glow = spot.breath * color(0.8, 0.1, 80°, 1) }') ?? '', /breathNow\(\)/);
  for (const [more, said] of [
    [rock('lit { glow = -1 }'), /0 or more/],
    ['part odd = words { where = @N/9m; text = "hi"; height = 1m; matter = lit }', /glow of .* yet/],
    ['part odd = population { of = grass { matter = lit }; where = within(@N/9m, 3m); spacing = 9cm }', /glow of/],
    ['part odd = population { of = poppy { petals = lit }; where = within(@N/9m, 3m); spacing = 9cm }', /no glow/],
  ] as const)
    assert.match(diagOf(more, lit).message, said, more);
});

test('a transmission is a share, and what lies on a rock has a colour of its own too', () => {
  for (const t of ['7', '-1..0.5'])
    assert.match(
      diagOf(
        '',
        `let odd = matter { color = color(0.5, 0, 0°, 1); roughness = 0; transmission = ${t} }\nlet other = odd`,
      ).message,
      /from 0 to 1/,
      t,
    );
  const w = built(
    'part odd = rock { where = @N/411m; height = 1m; width = 1m; matter = mossy }',
    `${ranged}\nlet mossy = steeper(matter { color = color(0.4, 0, 0°, 1) }, ranged, 30°, 0.2)`,
  );
  const rock = w.rocks.find((r) => Math.round(r.z) === -411);
  assert.ok(rock?.matter.layers[0]?.matter.color.length === 3);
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
  near(
    w.soilTo.map((x) => x ** 2.2),
    [0.125, 0.13, 0.05],
  );
  const of = (soil: string) => () => world(scene.replace('= ground {', `= ground { soil = ${soil};`), prelude);
  assert.match(scene, /= ground \{/);
  assert.match(
    diagOf('part odd = population { of = grass { matter = ranged }; where = within(@N/9m, 3m); spacing = 9cm }', ranged)
      .help,
    /let mine = .* above the world/,
  );
  const one = of('soilMatter')();
  assert.deepEqual(one.soilTo, one.soil.color);
  for (const soil of ['grassMatter', 'streamMatter']) assert.throws(of(soil), /takes one matter that lets no light by/);
});

test('the wild flowers are a population in drifts, and a mistake in one is refused', () => {
  const WILD = /of = \[poppy, buttercup.*\]; drifts = true/;
  assert.match(scene, WILD);
  const flowers = (more: string, above = '') =>
    world(`${above}\n${scene.replace(WILD, () => more)}`, prelude).wild?.flowers;
  const w = built();
  assert.equal(w.wild?.flowers.length, 5);
  near(w.wild?.flowers[0]?.petals.color[0] ?? [], [0.8, 0.075, 0.02]);
  assert.equal(world(scene.replace(/part wildflowers = population \{[^}]*\}/, ''), prelude).wild, undefined);
  const [blue] =
    flowers(
      'of = [flax]; drifts = true',
      'let flax = cornflower { petalCount = 5; petals = matter { color = color(0.4, 0.1, 270°, 1)..color(0.6, 0.1, 270°, 1); transmission = 0.5 } }',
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
    ['of = [pine]; drifts = true', /made from flower, .* of = \[/],
    ['of = [poppy]', /drifts = true/],
    ['of = []; drifts = true', /one to 12 kinds/],
    ['of = poppy; drifts = true', /a list of kinds/],
    ['of = [poppy]; drifts = true; edge = 1m', /no edge of its own/],
    ['of = [poppy { petalCount = 11 }]; drifts = true', /petalCount from 1 to 10.* petalCount = 5/],
    ['of = [poppy { petalCount = 4.5 }]; drifts = true', /a whole number of petals/],
    ['of = [poppy { cup = 0.5 }]; drifts = true', /Expected Angle/],
    ['of = [poppy { cup = 100° }]; drifts = true', /cup from 0 to 90°.* cup = 20°/],
    [
      'of = [poppy { petals = needleMatter }]; drifts = true',
      /petals with a plain transmission.* let mine = .* above the world/,
    ],
    ['of = [flower { petalCount = 5 }]; drifts = true', /petalWidth from/],
  ] as const)
    assert.match(said(more), wrong, more);
  assert.match(diagOf('part lone = poppy { cup = 3° }').message, /grows in grass/);
  assert.match(diagOf('part lone = grass').message, /one tuft of grass/);
  const meadow = (from: string, to: string) => () =>
    world(
      scene.replace(from, () => to),
      prelude,
    );
  const [thin, old] = ['edge = 50cm; spacing = 9cm', 'part meadow = grass { where = 1 }\n  part other = population {'];
  assert.throws(meadow('edge = 50cm; spacing = 7cm', thin), /every tuft/);
  assert.throws(meadow('part meadow = population {', old), /no input "where"/);
});
