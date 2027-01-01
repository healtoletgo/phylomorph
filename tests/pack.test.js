// A pack is gone by its links alone, so each link has to have its way, and each pose to lead to every other.
import assert from 'node:assert/strict';
import test from 'node:test';
import { poseOf, traveller } from '../scripts/movement/library.ts';
import { everyPose, wholeLinks, wholePacks, wholeRules } from '../scripts/movement/library-files.ts';
import { checkedPack, packing } from '../scripts/movement/packs.ts';
import { keeping } from '../scripts/movement/page/keeping.ts';
import { body } from '../scripts/movement/rig.ts';

const entries = everyPose();
const [core] = wholePacks();
const at = (name) => entries.findIndex((entry) => entry.name === name);

test('every two poses of a pack are joined, by moves that were made for them', () => {
  const pack = packing(core, entries);
  for (const from of pack.poses)
    for (const to of pack.poses) {
      if (from === to) continue;
      const { by, each } = pack.choose(from, to);
      assert.ok(by.length <= 5, `${entries[from].name} → ${entries[to].name} goes by ${by.length} moves`);
      assert.ok(each.length === by.length && each.every((way) => 'model' in way));
    }
  for (const { from, to } of core.links) assert.equal(pack.choose(at(from), at(to)).by.length, 1, `${from} → ${to}`);
});
test('a pack with a pose that nothing leads out of, or that the library has not, is refused', () => {
  const pack = (poses, links) => ({ format: 'pack 1', name: 'Try', poses, links });
  const check = (one) => () => checkedPack(one, entries, 'try.json');
  assert.throws(check(pack(['Table', 'Child'], [['Table', 'Child']])), /no links lead from Child to Table/);
  assert.throws(check(pack(['Table', 'Chidl'], [['Table', 'Chidl']])), /no pose "Chidl"/);
});
test('sent elsewhere midway, the body goes on from where it is, and comes to the new pose', () => {
  const travel = traveller(body, wholeRules(), entries, wholeLinks());
  const pack = keeping([core], entries, travel);
  assert.equal(pack.pick('Core', at('Warrior II')), at('Standing at ease'));
  const placed = (name) => ({ entry: at(name), mirrored: false });
  const begun = { at: placed('Standing at ease'), before: null, start: null, trip: null };
  const stood = poseOf(body, entries[begun.at.entry]);
  const first = pack.go(at('Staff'), begun, stood);
  first.trip.gone = 0.9;
  const was = first.trip.to.at(0.9);
  const turned = pack.go(at('Table'), first, was);
  const now = turned.trip.to.at(turned.trip.gone);
  const off = Math.hypot(...now.p.map((x, i) => x - was.p[i]));
  assert.ok(off < 0.08, `its hips jump ${(100 * off).toFixed(0)} cm`);
  const [end, asked] = [turned.trip.to.at(turned.trip.to.seconds), poseOf(body, entries[at('Table')])];
  // (every bone as in the pose, but for the root, which faces as the body came)
  const root = body.h.parents.indexOf(-1);
  const near = (i) => Math.abs([0, 1, 2, 3].reduce((sum, k) => sum + end.q[4 * i + k] * asked.q[4 * i + k], 0));
  const far = body.h.bones.filter((_, i) => i !== root && near(i) < 0.99);
  assert.deepEqual(far, []);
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
