// A pack is gone by its links alone, so each link has to have its way, and each pose to lead to every other.
import assert from 'node:assert/strict';
import test from 'node:test';
import { over } from '../scripts/movement/floor.ts';
import { jumping } from '../scripts/movement/jumps.ts';
import { poseOf, traveller } from '../scripts/movement/library.ts';
import { everyPose, wholeLinks, wholePacks, wholeRules } from '../scripts/movement/library-files.ts';
import { bodyDrawn, packsAlone } from '../scripts/movement/opening.ts';
import { checkedPack, packing, shapedPack } from '../scripts/movement/packs.ts';
import { further, keeping } from '../scripts/movement/page/keeping.ts';
import { body } from '../scripts/movement/rig.ts';
import { stoodFrom, stoodOf } from '../scripts/movement/stood.ts';
import { readBody } from '../src/arising/body.ts';

const entries = everyPose();
// (worked out once for all the tests, as that takes the longest)
const all = stoodOf(body, entries);
const packs = wholePacks();
const core = packs.find(({ name }) => name === 'Core');
const at = (name) => entries.findIndex((entry) => entry.name === name);

test('every two poses of a pack are joined, by moves that were made for them', () => {
  for (const one of packs) {
    const pack = packing(one, entries);
    for (const from of pack.poses)
      for (const to of pack.poses) {
        if (from === to) continue;
        const { by, each } = pack.choose(from, to);
        assert.ok(by.length <= 8, `${entries[from].name} → ${entries[to].name} goes by ${by.length} moves`);
        assert.ok(each.length === by.length && each.every((way) => 'model' in way));
      }
    for (const { from, to } of one.links) assert.equal(pack.choose(at(from), at(to)).by.length, 1, `${from} → ${to}`);
  }
});
test('a pack that requires another has its poses and links, and begins where it does', () => {
  const seated = packs.find(({ name }) => name === 'Seated stretches');
  assert.deepEqual(seated.requires, ['Core']);
  assert.deepEqual(seated.poses.slice(0, core.poses.length), core.poses);
  for (const link of core.links) assert.ok(seated.links.includes(link));
});
test('a pack is refused that does not hold together, and why is said', () => {
  const pack = (name, poses, links, requires) => ({
    format: 'pack 1',
    name,
    poses,
    links,
    ...(requires && { requires }),
  });
  const check =
    (one, ...others) =>
    () =>
      checkedPack(one, entries, 'try.json', [one, ...others]);
  const both = (a, b) => [
    [a, b],
    [b, a],
  ];
  const low = pack('Low', ['Table', 'Child'], both('Table', 'Child'));
  const from = (requires, ...links) => pack('Try', ['Staff'], links, requires);
  assert.doesNotThrow(check(from(['Low'], ...both('Staff', 'Table')), low));
  assert.throws(check(pack('Try', ['Table', 'Child'], [['Table', 'Child']])), /no links lead from Child to Table/);
  assert.throws(check(pack('Try', ['Table', 'Chidl'], [['Table', 'Chidl']])), /no pose "Chidl"/);
  assert.throws(check(pack('Try', ['Table', 'Staff'], both('Table', 'Staff')), low), /in the pack Low already/);
  assert.throws(check(from(undefined, ...both('Staff', 'Table')), low), /nor of a pack that it requires/);
  assert.throws(check(from(['Lwo'], ...both('Staff', 'Table')), low), /requires "Lwo"/);
  assert.throws(check(from(['Low'], ...both('Staff', 'Table'), ['Table', 'Child']), low), /none of its own poses/);
  const high = pack('High', ['Plank'], both('Plank', 'Table'), ['Low']);
  assert.throws(check(from(['Low', 'High'], ...both('Staff', 'Table')), low, high), /requires High, and none/);
  assert.throws(check(from(['High'], ...both('Staff', 'Table')), low, high), /nor of a pack that it requires/);
  const round = pack('Low', ['Table'], both('Table', 'Staff'), ['Try']);
  assert.throws(check(from(['Low'], ...both('Staff', 'Table')), round), /require one another: Try → Low → Try/);
});
test('a file that has not the shape of a pack is refused, with what is wrong in it', () => {
  const good = { format: 'pack 1', name: 'Try', poses: ['Table', 'Staff'], links: [['Table', 'Staff']] };
  assert.equal(shapedPack(good, 'try.json'), good);
  const refused = (change, why) => assert.throws(() => shapedPack({ ...good, ...change }, 'try.json'), why);
  refused({ name: undefined }, /try\.json: its name/);
  refused({ requires: 'Core' }, /"requires" is "Core"/);
  refused({ poses: undefined }, /"poses"/);
  refused({ links: [['Table']] }, /"links"/);
  assert.throws(() => shapedPack(null, 'try.json'), /its format/);
});
test('sent elsewhere midway, the body goes on from where it is, and comes to the new pose', () => {
  const travel = traveller(body, wholeRules(), entries, wholeLinks(), all);
  const pack = keeping([core], entries, travel);
  assert.equal(pack.pick('Core', at('Warrior II')), at('Standing at ease'));
  const placed = (name) => ({ entry: at(name), mirrored: false });
  const begun = { at: placed('Standing at ease'), before: null, start: null, trip: null };
  const stood = poseOf(body, entries[begun.at.entry]);
  const first = pack.go(at('Staff'), begun, stood);
  first.trip.gone = 0.9;
  const was = first.trip.to.at(0.9);
  const turned = pack.go(at('Table'), first, was);
  const now = further(turned.trip, 0);
  const off = Math.hypot(...now.p.map((x, i) => x - was.p[i]));
  assert.ok(off < 0.08, `its hips jump ${(100 * off).toFixed(0)} cm`);
  const [end, asked] = [turned.trip.to.at(turned.trip.to.seconds), poseOf(body, entries[at('Table')])];
  // (every bone as in the pose, but for the root, which faces as the body came)
  const root = body.h.parents.indexOf(-1);
  const near = (i) => Math.abs([0, 1, 2, 3].reduce((sum, k) => sum + end.q[4 * i + k] * asked.q[4 * i + k], 0));
  const far = body.h.bones.filter((_, i) => i !== root && near(i) < 0.99);
  assert.deepEqual(far, []);
});
test('what is picked on the way begins where that way ends, and what was picked and not begun gives place', () => {
  globalThis.document = { getElementById: () => ({ checked: false }) };
  try {
    const travel = traveller(body, wholeRules(), entries, wholeLinks(), all);
    const pack = keeping([core], entries, travel);
    pack.pick('Core', at('Standing at ease'));
    const stood = poseOf(body, entries[at('Standing at ease')]);
    const begun = { at: { entry: at('Standing at ease'), mirrored: false }, before: null, start: null, trip: null };
    const ends = ({ before, at: to }) => [entries[before.entry].name, entries[to.entry].name];
    // (never set off at all, as with the ways side by side, which once asked for a way from a pose to itself)
    const first = pack.go(at('Forward fold'), begun, stood);
    const back = pack.go(at('Standing at ease'), first, stood);
    assert.deepEqual(ends(back), ['Forward fold', 'Standing at ease']);
    let now = further(first.trip, 0.5);
    const next = pack.go(at('Plank'), first, now);
    assert.deepEqual(ends(next), ['Forward fold', 'Plank']);
    for (let n = 0, was = now; n < 900 && next.trip.gone < next.trip.to.seconds; n++, was = now) {
      now = further(next.trip, 1 / 60);
      const off = Math.hypot(...now.p.map((x, i) => x - was.p[i]));
      assert.ok(off < 0.08, `its hips jump ${(100 * off).toFixed(0)} cm`);
    }
    assert.ok(!next.trip.lead && next.trip.gone === next.trip.to.seconds);
    const again = pack.go(at('Forward fold'), pack.go(at('Plank'), first, now), now);
    assert.deepEqual(ends(again), ['Standing at ease', 'Forward fold']);
  } finally {
    delete globalThis.document;
  }
});
test('the list has every pose of a pack, one that is a variant or in between too, and marks the one that the body is in', async () => {
  const { listing } = await import('../scripts/movement/page/listing.ts');
  const { variantsIn } = await import('../scripts/movement/variants.ts');
  const made = () => {
    const attributes = new Map();
    const one = { children: [], value: '', hidden: false, style: {} };
    one.setAttribute = (name, value) => attributes.set(name, value);
    one.getAttribute = (name) => attributes.get(name) ?? null;
    one.append = (...more) => one.children.push(...more);
    one.replaceChildren = (...more) => {
      one.children = more;
    };
    return one;
  };
  const elements = new Map();
  const before = globalThis.document;
  globalThis.document = {
    createElement: made,
    getElementById: (id) => elements.get(id) ?? elements.set(id, made()).get(id),
  };
  try {
    const keptTo = new Set();
    const some = core.poses.map((name) => entries[at(name)]);
    const shown = () =>
      elements
        .get('list')
        .children.flatMap(({ children }) => children.filter((one) => one.getAttribute('aria-current')));
    const list = listing(
      body,
      { poses: () => (keptTo.size ? some : entries), pack: () => [...keptTo][0] ?? null },
      variantsIn(entries),
      () => [],
      () => ({ pose: entries[at('Plank')], take: null }),
      () => {},
      () => {},
    );
    keptTo.add('Core');
    list.show();
    assert.deepEqual(
      shown()
        .map((one) => one.textContent)
        .sort(),
      [...core.poses].sort(),
    );
    const current = shown().filter((one) => one.getAttribute('aria-current') === 'true');
    assert.deepEqual(
      current.map((one) => one.textContent),
      ['Plank'],
    );
    keptTo.clear();
    list.show();
    assert.ok(shown().length > 200 && !shown().some((one) => one.textContent === 'Plank'));
  } finally {
    globalThis.document = before;
  }
});
test('a pack opened by itself goes just as it does in the whole library', () => {
  const { told, stood: own } = packsAlone(body).find(({ name }) => name === 'Core');
  const alone = traveller(body, told.rules, told.poses, told.links, stoodFrom(body, told.poses, own.buffer));
  const whole = traveller(body, wholeRules(), entries, { ...wholeLinks(), went: entries.map(() => []) }, all);
  const [from, to] = ['Arms overhead, leaning back', 'Staff'];
  const wayIn = (travel, poses) => {
    const place = (name) => poses.findIndex((entry) => entry.name === name);
    return travel.by(poseOf(body, entries[at(from)]), packing(core, poses).choose(place(from), place(to)));
  };
  const [one, other] = [wayIn(alone, told.poses), wayIn(whole, entries)];
  assert.ok(one.by.length > 1 && one.seconds === other.seconds);
  assert.deepEqual(one.by, other.by);
  for (const share of [0, 0.3, 0.6, 1]) assert.deepEqual(one.at(share * one.seconds), other.at(share * one.seconds));
});
test('the body that the page draws is the body, without what the page has no use for', () => {
  const file = new URL('../scripts/phylomorph-body/body.bin', import.meta.url).pathname;
  const light = bodyDrawn(file);
  const drawn = readBody(light.buffer.slice(light.byteOffset, light.byteOffset + light.length));
  assert.ok(light.length < 1.5e6, `${light.length} bytes`);
  for (const part of ['skin', 'clothes', 'triangles', 'clothTriangles', 'rest', 'tail', 'still', 'fits'])
    assert.deepEqual(drawn[part], body[part], part);
  assert.deepEqual(drawn.h.bones, body.h.bones);
});
test('who goes from pose to pose rests on the floor all the way, and a hand alone holds nobody up', () => {
  const { by } = traveller(body, wholeRules(), entries, wholeLinks());
  // (the hips of the first were half a metre up with the knees and feet 6 cm in the air; an arm of the second changed sides in one frame)
  for (const [pack, from, to, most] of [
    ['Core', 'Table', 'Staff', 2],
    ['Warriors and triangles', 'Wide-legged forward bend V', 'Wide-legged forward bend I', 2],
  ]) {
    const way = by(
      poseOf(body, entries[at(from)]),
      packing(
        packs.find(({ name }) => name === pack),
        entries,
      ).choose(at(from), at(to)),
    );
    for (let i = 0; i <= 30; i++) {
      const { rest, under } = over(body, way.at((way.seconds * i) / 30));
      assert.ok(rest < 0.02, `${from} → ${to}: ${(100 * rest).toFixed(1)} cm over the floor`);
      // (the flesh one sits on gives, and that is not counted)
      assert.ok(under < 0.01, `${from} → ${to}: ${(100 * under).toFixed(1)} cm under the floor`);
    }
    const jump = jumping(body)(way.at, way.seconds);
    assert.ok(jump < most, `${from} → ${to} jumps ${jump.toFixed(1)} m/s`);
  }
});
