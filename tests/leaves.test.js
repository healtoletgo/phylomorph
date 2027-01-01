import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { lengthOf } from '../src/arising/lengths.js';
import { isOf, nearIn } from '../src/arising/regions.js';
import { clockOf } from '../src/arising/score.js';
import { evaluate, worldOf } from '../src/language/eval.ts';

// What a leaf of a menu may say, and that what it may not is refused by name (meta/design/brought-forward.md).
const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const prelude = read('language/prelude.form');
/** what a touch of a form of the world does */
const touchOf = (world, path) => world.forms.find((one) => one.path === path).touched;
/** what the leaves of the plant a touch opens do */
const onIt = (touched) => touched.plant.shoots.map((one) => one.touched);
/** a small world one of whose stones has this leaf */
const withLeaf = (leaf, how = '', more = '') =>
  worldOf(
    evaluate(
      `let plain = matter { color = color(0.5, 0.05, 100°, 1); roughness = 0.9 }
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
        part opener = rock { where = @N/6m; height = 15cm; width = 40cm; touched = menu { leaves = [${leaf}] } }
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
    'look { name = "A"; style = "realistic" }',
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
  refused('attending { name = "A"; on = [] }', /one form or more in "on"/);
  for (const on of ['circle', 'growth { name = "g"; grown = 1 }'])
    refused(`attending { name = "A"; on = [${on}] }`, /one form to rest on/);
  refused('attending { name = "A"; on = ["sun"] }', /Expected Form/);
  refused('attending { name = "A"; on = [person { where = @N/4m }] }', /stands nowhere/);
  refused('attending { name = "A"; on = [view { name = "X"; pan = 3°; tilt = 0°; fov = 20° }] }', /does not list/);
});
test('words say something, and a becoming changes something', () => {
  refused('becoming { name = "A"; from = sun; to = words { text = " " } }', /words that say something/);
  refused('becoming { name = "A"; from = words { text = "a" }; to = words { text = "a" } }', /become what it is/);
  refused('becoming { name = "A"; from = someone; to = someone }', /become what it is/);
  refused('attending { name = "A"; on = [words { text = "a" }] }', /one form to rest on/);
  refused('bell { name = "A"; count = 3 }', /no input "count"/);
});
test('anything with a place can become another thing', () => {
  const rocks = `part pair = object {
    part a = rock { where = @N/12m; height = 1m; width = 2m }
    part b = rock { where = @E/20m; height = 2m; width = 3m } }`;
  const world = withLeaf('becoming { name = "A"; from = pair; to = ocean }', '', rocks);
  assert.deepEqual(onIt(touchOf(world, 'opener'))[0].becoming, {
    from: {
      shown: [
        { x: 0, z: -12, r: 1, on: 1 },
        { x: 20, z: 0, r: 1.5, on: 2 },
      ],
    },
    to: { shown: [{ x: 0, z: 0, r: 1e6, on: 'sea' }] },
  });
  refused('becoming { name = "A"; from = ocean; to = ocean }', /become what it is/);
  refused('becoming { name = "A"; from = sky; to = ocean }', /something it can tell the place of/);
  refused('becoming { name = "A"; from = ocean { level = 4m }; to = flowers }', /stands nowhere in the world/);
  const hills = 'part hills = object { input level: Length = 0m; output relief: Field = flat(3m) }';
  assert.throws(
    () => withLeaf('becoming { name = "A"; from = hills; to = flowers }', '', hills),
    /can tell the place of/,
    'hills are not the sea',
  );
});
test('an object with a place carries its parts', () => {
  const forms = `let cairn = object {
    input where: Place
    part low = rock { where = @N/0m; height = 1m; width = 2m }
    part side = rock { where = @E/2m; height = 1m; width = 1m } }`;
  const two = `${forms}
    part here = cairn { where = @N/10m }
    part both = object { input where: Place = @E/100m
      part there = cairn { where = @S/20m } }`;
  const world = withLeaf('becoming { name = "A"; from = both; to = here }', '', two);
  const { rocks } = world;
  const places = (all) => all.map(({ x, z }) => [x, z].map((n) => Math.round(n * 100) / 100 + 0));
  const [here, there] = [
    [
      [0, -10],
      [2, -10],
    ],
    [
      [100, 20],
      [102, 20],
    ],
  ];
  // (the stone that opens is a rock as well)
  const carried = (all) => all.filter(({ form }) => form !== 'opener');
  assert.deepEqual(places(carried(rocks)), [...here, ...there]);
  assert.equal(new Set(rocks.map((one) => one.number)).size, 5, 'each rock has a seed of its own');
  const { from, to } = onIt(touchOf(world, 'opener'))[0].becoming;
  assert.deepEqual([places(to.shown), places(from.shown)], [here, there]);
  // a group inside goes along, and a carried part named on its own is where it stands
  const nested = `part far = object { input where: Place = @N/100m
    part group = object { part a = rock { where = @E/2m; height = 1m; width = 2m } } }`;
  const deep = withLeaf('becoming { name = "A"; from = far.group.a; to = far.group }', '', nested);
  const { from: a, to: group } = onIt(touchOf(deep, 'opener'))[0].becoming;
  for (const all of [carried(deep.rocks), a.shown, group.shown]) assert.deepEqual(places(all), [[2, -100]]);
  const wrongly = (part, says) => assert.throws(() => withLeaf('bell { name = "B" }', '', part), says);
  const pin = 'object { input where: Place = @N/3m/2m }';
  wrongly(`part a = object { input where: Place = @N/9m; part pin = ${pin} }`, /can't carry yet/);
  wrongly(`part a = object { input where: Place = @N/9m/2m; part b = ${pin} }`, /not a place on the ground/);
});
test('words with a where stand in the scene', () => {
  const said = (part) => withLeaf('bell { name = "B" }', '', `part one = ${part}`);
  const [one] = said('words { text = "just\\n\\"this\\""; where = @N/10m; height = 2m }').words;
  assert.deepEqual([one.text, one.x, Math.round(one.z), one.height], ['just\n"this"', 0, -10, 2]);
  const carried = said('object { input where: Place = @E/5m; part a = words { text = "a"; where = @E/1m } }').words;
  assert.deepEqual([carried.length, Math.round(carried[0].x)], [1, 6]);
  const wrongly = (part, says) => assert.throws(() => said(part), says);
  wrongly('words { text = "a" }', /where of "one" must be a place on the ground/);
  wrongly('words { text = " "; where = @N/10m }', /words that say something/);
  wrongly('words { text = "a"; where = @N/10m; height = 0m }', /a length over 0/);
  wrongly('words { text = "a\\t"; where = @N/10m }', /A string has no/);
  const stands = 'part one = words { text = "a"; where = @N/10m }';
  assert.throws(() => withLeaf('becoming { name = "A"; from = sun; to = one }', '', stands), /words without a where/);
  const hung = 'becoming { name = "A"; from = sun; to = words { text = "a"; height = 3m } }';
  assert.throws(() => withLeaf(hung), /have no height/);
  wrongly('words { text = "a"; where = @N/0m }', /half a metre or more away/);
  wrongly('words { text = "a"; where = @N/9m; matter = grassMatter }', /matter of "one"/);
});
test('a form gives its shape as a radius at each height', () => {
  const round = (radius, more = 'height = 1m') =>
    `part one = object { input where: Place = @N/10m; let ${more}; let radius = ${radius}; let matter = plain }`;
  const drawn = (part) => withLeaf('bell { name = "B" }', '', part).rocks.filter(({ x, z }) => x === 0 && z === -10);
  const rocks = drawn(round('(y) => 20cm * (1 - y / height)'));
  assert.equal(rocks.length, 1);
  assert.deepEqual([rocks[0].height, rocks[0].width, rocks[0].radii.length], [1, 0.4, 129]);
  assert.deepEqual([rocks[0].radii[64], rocks[0].radii[128]], [0.1, 0]);
  assert.equal(drawn(round('30cm'))[0].width, 0.6, 'a pillar');
  const wrongly = (part, says) => assert.throws(() => withLeaf('bell { name = "B" }', '', part), says);
  wrongly(round('(y) => 10cm - y'), /At a height of 0\.1\d* m the radius must be a length of 0 or more, and it is -/);
  wrongly(round('(y) => 3'), /must be a length/);
  wrongly(round('0cm'), /Every radius is zero/);
  wrongly(round('20cm', 'height = 0m'), /positive height/);
  const extra = 'height = 1m; part two = rock { where = @N/1m; height = 1m; width = 1m }';
  wrongly(round('20cm', extra), /cannot carry parts/);
});
test('a point one sees is told from what is beside it', () => {
  const some = Array.from({ length: 300 }, (_, i) => ({
    x: (i * 37) % 211,
    z: -((i * 53) % 197),
    r: 1 + (i % 23),
    on: 3,
  }));
  const all = [...some, { x: 0, z: 0, r: 1e6, on: /** @type {const} */ ('sea') }];
  const near = nearIn(all);
  for (let i = 0; i < 400; i++) {
    const [x, z] = [((i * 29) % 260) - 20, 20 - ((i * 31) % 240)];
    const plain = all.filter((one) => (x - one.x) ** 2 + (z - one.z) ** 2 < one.r ** 2);
    assert.deepEqual(new Set(near(x, z)), new Set(plain), `at ${x}, ${z}`);
  }
  const at = (on, up, ground, level) => isOf({ x: 0, z: 0, r: 1, on }, up, ground, level, 0, 0.2);
  assert.deepEqual([at(3, 2, 0, 0), at(3, 0, 0, 0), at(3, 4, 0, 0)], [true, false, false]);
  assert.deepEqual([at('water', 5, 4, 5), at('sea', 5, 4, 5), at('sea', 0, -2, 0)], [true, false, true]);
  assert.deepEqual([at('land', 1, 1, 0), at('land', 2, 1, 0)], [true, false]);
});
test('a view leaf is one of the views, by its name too', () => {
  refused('north { name = "Another" }', /does not list/);
});
test('a sky, a look and a walking say what they need', () => {
  refused('sky { name = "A"; moons = 1.5 }', /"moons" to be a whole number/);
  refused('sky { name = "A"; zenith = color(0.5, 0.1, 20°, 1) }', /gives another zenith/);
  refused('look { name = "A"; style = "cubist" }', /"painted"/);
  refused('walking { name = "A"; interval = 0s }', /"interval" to be a time over 0/);
  refused('passing { name = "A"; rate = 0 }', /"rate" to be a number that is not 0/);
  refused('heart { name = "A"; interval = 0.45s }', /interval from 0.5 to 1.5 s/);
  refused('heart { name = "A"; coherence = 2 }', /coherence from 0 to 1/);
});
test('any form that gives one of the world’s values changes it, whoever wrote the form', () => {
  const [leaf] = onIt(
    touchOf(
      withLeaf('object { input name: Text = "Dusk"; input hour: Number = 19; input mist: Number = 0.5 }'),
      'opener',
    ),
  );
  assert.deepEqual(leaf, { name: 'Dusk', change: { hour: 19, mist: 0.5 } });
  refused('object { input name: Text = "Dusk"; input hour: Number = 25 }', /hour from 0 to 24/);
  refused(
    'object { input name: Text = "Dusk"; input hour: Number = 19; input rain: Number = 1 }',
    /gives another rain/,
  );
  refused('moment { name = "A" }', /one of its values: date, hour/);
});
test('a score plays leaves, over and over, and never a menu', () => {
  refused('score { name = "A"; contents = [] }', /one leaf or more/);
  refused('score { contents = [bell {}] }', /a name for each leaf/);
  refused('score { name = "A"; contents = [bell {}]; repeat = 0 }', /"repeat" to be a whole number/);
  refused(
    'score { name = "A"; contents = [menu { name = "B"; leaves = [bell { name = "C" }] }] }',
    /and no plant that opens/,
  );
  refused('score { name = "A"; contents = [silence {}] }', /duration/);
  refused('score { name = "A"; contents = [view { pan = 3°; tilt = 0°; fov = 20° }] }', /does not list/);
  const [leaf] = onIt(
    touchOf(withLeaf('score { name = "A"; repeat = forever; contents = [north, bell {}] }'), 'opener'),
  );
  assert.deepEqual(leaf, {
    name: 'A',
    score: {
      contents: [{ name: 'North', change: { pan: 0, tilt: 0, fov: 40 } }, { bell: { pitch: 1 } }],
      repeat: 'fill',
    },
  });
});
test("the prelude's scores can be begun in any world", () => {
  const { scores } = withLeaf('north');
  assert.ok(scores.anywhere.some((leaf) => 'score' in leaf && leaf.score.repeat === 'fill'));
  assert.deepEqual(scores.here, []);
});

test('a scene says what is being played as it opens', () => {
  assert.deepEqual(withLeaf('north').playing, []);
  const how = (list) => withLeaf('north', '', `playing = ${list}`).playing;
  assert.equal(how('[breathing { name = "Three"; count = 3 }]')[0].score.contents[2].silence.duration, 30);
  assert.throws(() => how('[north]'), /goes on for a time, and a change does not/);
  assert.throws(() => how('[bell {}]'), /a name for each leaf/);
  assert.throws(() => how('bell { name = "One" }'), /Expected List/);
});

test('a score gives a person their poses, and no line another than those', () => {
  const world = (playing, how = 'pose = "lotus"') => withLeaf('north', how, `playing = [${playing}]`);
  const yoga = (...poses) =>
    `score { name = "Yoga"; repeat = forever; contents = [${poses.map((one) => `someone { pose = "${one}" }, silence { duration = 9s }`)}] }`;
  assert.deepEqual(world('', '').people[0].round, ['standing']);
  assert.deepEqual(world(yoga('dog', 'fold', 'lotus', 'lotus')).people[0].round, ['lotus', 'dog', 'fold']);
  assert.deepEqual(world(yoga('dog', 'fold')).people[0].round, ['lotus', 'dog', 'fold']);
  assert.deepEqual(world(yoga('dog')).playing[0].score.contents[0], { change: { poses: { 0: 'dog' } } });
  assert.throws(() => world(`${yoga('dog', 'fold')}, ${yoga('tree')}`), /Their poses are lotus, dog, fold/);
  assert.throws(() => world('score { name = "A"; contents = [someone { age = 3 }] }'), /gives another age/);
  assert.throws(() => world('score { name = "A"; contents = [someone] }'), /changes nothing/);
  assert.throws(() => world('score { name = "A"; contents = [person { pose = "dog" }] }'), /stands nowhere/);
  assert.throws(() => world('score { name = "A"; contents = [someone { pose = 3 }] }'), /Expected Text/);
});

test('a tree whose crown begins above its top is refused, with what to write', () => {
  const birch = (base) => `part b = paperBirch { where = @N/30m; height = 30m; width = 9m; crownBase = ${base} }`;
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
test('whatever stands may answer a touch, with one leaf', () => {
  const rock = (touched) => `part b = rock { where = @N/9m; height = 1m; width = 1m; touched = ${touched} }`;
  const one = withLeaf('bell { name = "A" }', '', rock('bell {}'));
  assert.equal(one.rocks.filter(({ form }) => form === 'b').length, 1);
  assert.deepEqual(touchOf(one, 'b'), { name: 'b', bell: { pitch: 1 } });
  const world = withLeaf('bell { name = "A" }', 'touched = menu { leaves = [north] }');
  assert.deepEqual(onIt(touchOf(world, 'someone')), [{ name: 'North', change: { pan: 0, tilt: 0, fov: 40 } }]);
  const no = (more, says) =>
    assert.throws(
      () => withLeaf('bell { name = "A" }', '', more),
      (error) => says.test(String(error.diag?.message ?? error.message)),
      more,
    );
  // (one whose touch changes themselves)
  assert.deepEqual(touchOf(withLeaf('bell { name = "A" }', 'touched = someone { pose = "tree" }'), 'someone'), {
    name: 'someone',
    change: { poses: { 0: 'tree' } },
  });
  no(rock('ocean'), /needs touched to be a plant that opens, such as a menu, or one of/);
  no(rock('menu { leaves = [] }'), /one leaf or more/);
  no(rock('menu { leaves = [bell {}] }'), /a name for each leaf/);
  no(
    'part some = population { of = rock { height = 1m; width = 1m; touched = bell {} }; where = within(@N/20m, 5m); spacing = 2m }',
    /nothing touched in it/,
  );
  no(
    'part s = rock { where = @N/9m; height = 15cm; width = 40cm; touched = menu { leaves = [weather { name = "A"; mist = 3 }] } }',
    /mist from 0 to 1/,
  );
});

test('a circle is laid by the breaths beside it, for as long as its score lasts', () => {
  const told = (more, contents) => {
    const its = `score { name = "A"; ${more}; contents = [${contents}] }`;
    const clock = clockOf(withLeaf('north', '', `scores = [${its}]`).scores.here[0], lengthOf);
    return [...clock.between(0, 1e4)].flatMap(({ leaf }) => (leaf.circle ? [leaf.circle] : []));
  };
  const fill = 'silence { duration = fill }';
  const each = { inhale: 4, exhale: 6, from: 0 };
  assert.deepEqual(told('duration = 10min', `breath {}, circle, ${fill}`), [{ count: 60, ...each }]);
  assert.deepEqual(told('duration = 95s', `breath {}, circle, ${fill}`), [{ count: 9, ...each }]);
  assert.deepEqual(told('duration = 60s', `breath {}, silence { duration = 13s }, circle, ${fill}`), [
    { count: 4, ...each, from: 7 },
  ]);
  assert.throws(() => told('duration = 60s', `circle, ${fill}`), /laid by breaths, and none are led/);
  assert.throws(() => told('duration = 9s', `breath {}, circle, ${fill}`), /under one of 10 s/);
  // a breathing is those three, and nothing the evaluator knows by name
  assert.deepEqual(told('repeat = 2', 'breathing { count = 3; inhale = 5s }'), [
    { count: 3, inhale: 5, exhale: 6, from: 0 },
    { count: 3, inhale: 5, exhale: 6, from: 0 },
  ]);
});

test('a score made from another can keep its parts and add to them', () => {
  const sit = 'score { name = "Sit"; duration = 5min; contents = [bell {}, silence { duration = fill }, bell {}] }';
  const partsOf = (list) => {
    const [first] = withLeaf('north', '', `let sit = ${sit}; scores = [sit { contents = ${list} }]`).scores.here;
    assert.equal(first.score.duration, 300);
    return first.score.contents.map((part) => Object.keys(part)[0]).join(' ');
  };
  assert.equal(partsOf('[contents, bell {}]'), 'bell silence bell bell');
  assert.equal(partsOf('[silence { duration = 5s }, contents]'), 'silence bell silence bell');
  assert.equal(partsOf('[contents, [heart {}, [bell {}]]]'), 'bell silence bell heart bell');
  assert.throws(() => partsOf('[[]]'), /one leaf or more/);
});

test('attention rests on one form until the next, for as long as the score says', () => {
  const [one] = withLeaf('north', '', 'scores = [attending { name = "A"; on = [someone, north]; breaths = 2 }]').scores
    .here;
  const clock = clockOf(one, lengthOf);
  assert.equal(clock.length, 40);
  const [first, second] = [...clock.between(0, 100)].filter(({ leaf }) => 'attention' in leaf);
  assert.deepEqual([first.began, second.began, clock.next(first)?.began, clock.next(second)], [0, 20, 20, null]);
  // over a repeat, the next is the next round's
  const round = { score: { contents: one.score.contents, repeat: 'fill' } };
  assert.equal(clockOf(round, lengthOf).next({ ...second })?.began, 40);
  refused(
    'score { name = "A"; together = true; contents = [attention { on = sun }, attention { on = moon }] }',
    /two of them give "attention"/,
  );
});

test('a walking is footprints, for as long as so many take', () => {
  const [one] = withLeaf('north', '', 'scores = [walking { name = "A"; count = 5; interval = 2s }]').scores.here;
  const clock = clockOf(one, lengthOf);
  assert.equal(clock.length, 10);
  const [first] = [...clock.between(0, 100)];
  assert.deepEqual([first.leaf, first.ends], [{ footprints: { interval: 2 } }, 10]);
  refused('footprints { name = "A"; interval = 0s }', /interval/);
});
