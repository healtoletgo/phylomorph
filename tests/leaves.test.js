import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { evaluate, worldOf } from '../src/landfall/form/eval.ts';

// What a leaf of the seed may say, and that what it may not is refused by name (meta/design/brought-forward.md).
const read = (name) => readFileSync(new URL(`../src/landfall/${name}`, import.meta.url), 'utf8');
const prelude = read('prelude.form');
/** a small world whose seed has this leaf */
const withLeaf = (leaf, how = '', more = '') =>
  worldOf(
    evaluate(
      `let plain = matter(color(0.5, 0.05, 100°, 1), 0.9, 0)
      let north = view { name = "North"; pan = 0°; tilt = 0°; fov = 40° }
      world {
        seaLevel = 0m
        groundAtEye = 1m
        views = [north]
        part ground = object {
          output height: Field = flat(1m)
          input matter: Matter = plain; input soil: Matter = plain; input pebbles: Matter = plain }
        part sky = sky
        part ocean = ocean { level = 0m }
        part someone = person { where = @N/15m; ${how} }
        part opener = seed { where = @N/6m; leaves = [${leaf}] }
        ${more}
      }`,
      {},
      prelude,
    ),
  );
const refused = (leaf, says) =>
  assert.throws(
    () => withLeaf(leaf),
    (error) => says.test(String(error.diag?.message ?? error.message)),
    leaf,
  );

test('leaves that say what they may', () => {
  for (const leaf of [
    'attending { name = "A"; on = [someone, someone, north] }',
    'sky { name = "A"; moons = 40 }',
    'sky { name = "A"; moons = 0 }',
    'look { name = "A"; style = "none" }',
    'walking { name = "A"; count = 1 }',
    'passing { name = "A" }',
    'heart { name = "A" }',
    'heart { name = "A"; variability = 0s; coherence = 0 }',
    'passing { name = "A"; rate = -0.5 }',
    'bell { name = "A" }',
    'silence { name = "A"; duration = 1s }',
    'score { name = "A"; contents = [north, bell {}, silence { duration = 3s }, score { contents = [breathing {}]; repeat = 2 }] }',
    'score { name = "A"; repeat = forever; contents = [bell { name = "B" }, silence { duration = 3s }] }',
    'becoming { name = "A"; from = words { text = "this" }; to = words { text = "that" } }',
    'becoming { name = "A"; from = someone; to = words { text = "no\\none" } }',
  ])
    withLeaf(leaf);
});
test('an attending takes only what has a place', () => {
  for (const on of ['', 'circle', '"sun"', 'growth { name = "g"; grown = 1 }'])
    refused(`attending { name = "A"; on = [${on}] }`, /a list of one thing or more/);
  refused('attending { name = "A"; on = [sun]; breaths = 0.5 }', /"breaths" to be a whole number/);
  refused('attending { name = "A"; on = [person { where = @N/4m }] }', /stands nowhere/);
  refused('attending { name = "A"; on = [view { name = "X"; pan = 3°; tilt = 0°; fov = 20° }] }', /does not list/);
});
test('words say something, and a becoming changes something', () => {
  refused('becoming { name = "A"; from = sun; to = words { text = " " } }', /words that say something/);
  refused('becoming { name = "A"; from = words { text = "a" }; to = words { text = "a" } }', /become what it is/);
  refused('becoming { name = "A"; from = someone; to = someone }', /become what it is/);
  refused('attending { name = "A"; on = [words { text = "a" }] }', /a list of one thing or more/);
  refused('bell { name = "A"; count = 3 }', /no input "count"/);
});
test('a view leaf is one of the views, by its name too', () => {
  refused('north { name = "Another" }', /does not list/);
});
test('a sky, a look and a walking say what they need', () => {
  refused('sky { name = "A"; moons = 1.5 }', /"moons" to be a whole number/);
  refused('sky { name = "A"; zenith = color(0.5, 0.1, 20°, 1) }', /zenith of its own/);
  refused('look { name = "A"; style = "cubist" }', /"ink"/);
  refused('walking { name = "A"; interval = 0s }', /"interval" to be a time over 0/);
  refused('passing { name = "A"; rate = 0 }', /"rate" to be a number that is not 0/);
  refused('heart { name = "A"; interval = 0.45s }', /"interval" to be a time from 0.5 to 1.5 s/);
  refused('heart { name = "A"; coherence = 2 }', /"coherence" to be a number from 0 to 1/);
});
test('a score plays leaves, over and over, and never a menu', () => {
  refused('score { name = "A"; contents = [] }', /one leaf or more/);
  refused('score { contents = [bell {}] }', /a name for each leaf/);
  refused('score { name = "A"; contents = [bell {}]; repeat = 0 }', /"repeat" to be a whole number/);
  refused(
    'score { name = "A"; contents = [shoot { name = "B"; leaves = [bell { name = "C" }] }] }',
    /a shoot is a menu/,
  );
  refused('score { name = "A"; contents = [silence {}] }', /duration/);
  refused('score { name = "A"; contents = [view { pan = 3°; tilt = 0°; fov = 20° }] }', /does not list/);
  const [leaf] = withLeaf('score { name = "A"; repeat = forever; contents = [north, bell {}] }').seeds[0].leaves;
  assert.deepEqual(leaf, {
    name: 'A',
    score: {
      contents: [{ name: 'North', view: { pan: 0, tilt: 0, fov: 40 } }, { bell: {} }],
      repeat: 'forever',
    },
  });
});
test("the prelude's scores can be begun in any world", () => {
  const { scores } = withLeaf('north');
  assert.ok(scores.anywhere.some((leaf) => 'score' in leaf && leaf.score.repeat === 'forever'));
  assert.deepEqual(scores.here, []);
});

test('a person goes through a list of poses, and holds each', () => {
  const how = (words) => withLeaf('north', words).people[0];
  assert.deepEqual([how('').poses, how('').hold], [['standing'], 10]);
  assert.deepEqual(how('poses = ["lotus", "lotus", "dog"]; hold = 4s').poses, ['lotus', 'lotus', 'dog']);
  assert.throws(() => how('poses = []'), /one pose or more/);
  assert.throws(() => how('poses = [3]'), /names of poses/);
  assert.throws(() => how('hold = 0s'), /over 0 s/);
  assert.throws(() => how('pose = "lotus"'), /no input "pose"/);
});

test('a tree whose crown begins above its top is refused, with what to write', () => {
  const birch = (base) => `part b = paperBirch { where = @N/30m; height = 30m; crownWidth = 9m; crownBase = ${base} }`;
  assert.throws(
    () => withLeaf('north', '', birch('40m')),
    (error) => /crownBase is 40 m, and height 30 m/.test(error.diag?.message) && /7\.5m/.test(error.diag.help),
  );
  assert.equal(withLeaf('north', '', birch('7m')).notDrawn.length, 0);
});
test('a form with no inputs says to write its name alone', () => {
  assert.throws(
    () => withLeaf('north', '', 'part s = sun { matter = plain }'),
    (error) => /its name alone, with no \{ \}/.test(error.diag?.help),
  );
});
