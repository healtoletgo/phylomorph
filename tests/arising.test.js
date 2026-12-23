import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScene, DISC_CAPACITY } from '../src/arising/forms.js';

const add = (id = 'moon-b', inputs = {}) => ({ add: id, form: 'Moon', inputs });
const set = (target, value) => ({ set: target, value });
const light = (ref) => ({ ref });
const apply = (scene, ...ops) => scene.apply({ base: scene.current.revision, ops });

function reject(scene, ops, pointer, message, base = scene.current.revision) {
  const { current, canUndo } = scene;
  const resolved = scene.resolve();
  assert.throws(
    () => scene.apply({ base, ops }),
    (error) => {
      assert.equal(error.pointer, pointer);
      assert.match(error.message, message);
      return true;
    },
  );
  assert.equal(scene.current, current);
  assert.equal(scene.canUndo, canUndo);
  assert.equal(scene.resolve(), resolved);
}

test('replays add, move, recolour, link, delete and undo 100 times', () => {
  const scene = createScene();
  const initial = scene.current.parts;
  const originalResolve = scene.resolve();
  for (let iteration = 0; iteration < 100; iteration++) {
    const base = scene.current.revision;
    apply(
      scene,
      add('moon-b', {
        bearing: { deg: 14 },
        elevation: { deg: 9 },
        radius: { deg: 1.4 },
        light: light('sun.direction'),
      }),
      set('moon-b.tint', [0.58, 0.76, 1]),
    );
    reject(scene, [{ remove: 'moon-a' }], '/base', /Revision conflict/, base);
    apply(scene, set('moon-b.bearing', { deg: 24 }));
    apply(scene, set('moon-b.tint', [0.67, 0.84, 1]));
    const linked = apply(scene, set('moon-b.light', light('moon-a.light')));
    assert.deepEqual(scene.resolve()[1].inputs.light, light('sun.direction'));
    apply(scene, { remove: 'moon-b' });
    assert.equal(scene.current.parts.length, 1);
    const deletion = scene.current.revision;
    assert.equal(scene.undo().parts, linked.parts);
    assert.equal(scene.current.revision, deletion + 1);
    while (scene.canUndo) scene.undo();
    assert.equal(scene.current.parts, initial);
    assert.equal(scene.resolve(), originalResolve);
  }
});

test('checks final references and accepts matching deletions or rewiring', () => {
  const scene = createScene();
  apply(scene, add('moon-b', { light: light('moon-c.light') }), add('moon-c', { light: light('moon-a.direction') }));
  assert.deepEqual(
    scene.resolve().map(({ inputs }) => inputs.light.ref),
    ['sun.direction', 'moon-a.direction', 'moon-a.direction'],
  );
  reject(scene, [{ remove: 'moon-a' }], '/ops/0/remove', /Missing light source moon-a/);
  reject(scene, [set('moon-c.light', light('moon-b.light'))], '/ops/0/value/ref', /moon-b → moon-c → moon-b/);
  reject(scene, [set('moon-a.light', light('self.light'))], '/ops/0/value/ref', /moon-a → moon-a/);
  apply(scene, { remove: 'moon-a' }, set('moon-c.light', light('self.direction')));
  assert.deepEqual(
    scene.resolve().map(({ inputs }) => inputs.light.ref),
    ['moon-c.direction', 'moon-c.direction'],
  );
  apply(scene, { remove: 'moon-c' }, { remove: 'moon-b' });
  assert.deepEqual(scene.resolve(), []);
});

test('capacity is based on final order, with diagnostics for bad operations and values', () => {
  const scene = createScene();
  for (let i = 1; i < DISC_CAPACITY; i++) {
    apply(scene, add(`moon-${i}`));
    assert.equal(scene.current.parts.length, i + 1);
  }
  reject(scene, [add('moon-extra')], '/ops/0/add', /Capacity is 8 moons/);
  apply(scene, add('moon-extra'), { remove: 'moon-1' });
  assert.deepEqual(
    scene.resolve().map((part) => part.id),
    ['moon-a', 'moon-2', 'moon-3', 'moon-4', 'moon-5', 'moon-6', 'moon-7', 'moon-extra'],
  );
  reject(scene, [{ add: 'moon-a', remove: 'moon-2' }], '/ops/0', /one add/);
  reject(scene, [{ add: 'moon-x', form: 'Planet' }], '/ops/0/form', /library form Moon/);
  reject(scene, [add('moon-2')], '/ops/0/add', /already exists/);
  reject(scene, [add('sun')], '/ops/0/add', /part ID/);
  reject(scene, [set('moon-a.radius', { rad: 1 })], '/ops/0/value/rad', /Unexpected field rad/);
  reject(scene, [set('moon-a.tint', [0, Infinity, 0])], '/ops/0/value/1', /finite/);
  reject(scene, [set('moon-a.bearing', { deg: NaN })], '/ops/0/value/deg', /finite/);
  reject(scene, [set('moon-a.light', light('absent.direction'))], '/ops/0/value/ref', /Missing light source absent/);
  reject(scene, [set('moon-a.light', light('moon-2.tint'))], '/ops/0/value/ref', /direction or light/);
  apply(scene, set('moon-a.radius', { rad: 1 }), set('moon-a.radius', { deg: 2 }));
  assert.deepEqual(scene.current.parts[0].inputs.radius, { deg: 2 });
});

test('snapshots are immutable, input stamps survive labels, and drag undo is grouped', () => {
  const scene = createScene();
  const initial = scene.current;
  const tint = [0.2, 0.3, 0.4];
  apply(scene, set('moon-a.tint', tint));
  tint.fill(0);
  const tinted = scene.current.parts[0];
  assert.deepEqual(tinted.inputs.tint, [0.2, 0.3, 0.4]);
  for (const frozen of [scene.current, scene.current.parts, tinted, tinted.inputs, tinted.inputs.tint, tinted.stamps]) {
    assert.ok(Object.isFrozen(frozen));
  }
  assert.equal(tinted.stamps.bearing, initial.parts[0].stamps.bearing);
  assert.notEqual(tinted.stamps.tint, initial.parts[0].stamps.tint);
  const renamed = apply(scene, set('moon-a.label', 'Evening Moon'));
  assert.equal(renamed.parts[0].id, 'moon-a');
  assert.deepEqual(renamed.parts[0].stamps, tinted.stamps);
  const drag = Symbol('drag');
  scene.apply({ base: renamed.revision, ops: [set('moon-a.bearing', { deg: 14 })] }, drag);
  reject(scene, [set('moon-a.bearing', { deg: Infinity })], '/ops/0/value/deg', /finite/);
  scene.apply({ base: scene.current.revision, ops: [set('moon-a.bearing', { deg: 20 })] }, drag);
  assert.equal(scene.undo().parts, renamed.parts);
  assert.equal(scene.undo().parts[0], tinted);
  const reset = scene.reset();
  assert.equal(reset.parts, initial.parts);
  assert.equal(scene.canUndo, false);
  reject(scene, [], '/base', /Revision conflict/, initial.revision);
});

test('mutual direction references do not form a light dependency cycle', () => {
  const scene = createScene();
  apply(scene, set('moon-a.light', light('moon-b.direction')), add('moon-b', { light: light('moon-a.direction') }));
  assert.deepEqual(
    scene.resolve().map((p) => p.inputs.light.ref),
    ['moon-b.direction', 'moon-a.direction'],
  );
  apply(scene, set('moon-a.light', light('self.direction')));
  assert.equal(scene.resolve()[0].inputs.light.ref, 'moon-a.direction');
});

test('the same message again counts instead of adding a row', async () => {
  const { message, messages } = await import('../src/arising/messages.js');
  message('probe');
  message('probe');
  assert.deepEqual(
    messages.filter((m) => m.key === 'probe').map((m) => m.label),
    ['probe ×2'],
  );
});
