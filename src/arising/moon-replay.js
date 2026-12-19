import { createScene } from './forms.js';
import { addMoon, pack } from './studio.js';

function check(value, message) {
  if (!value) throw new Error(message);
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export async function replay(sky, renderer) {
  const size = 257,
    rounds = 100;
  const scene = createScene();
  const apply = (...ops) => scene.apply({ base: scene.current.revision, ops });
  const set = (key, value) => apply({ set: key, value });
  function frame(e = -6) {
    sky.records(new Float32Array(pack(scene)));
    return sky.observe(size, size, 0, 10, e);
  }
  const target = await renderer.offscreen(sky.code(), frame());
  const points = [];
  for (let y = 35; y < 115; y++) for (let x = 82; x < 176; x++) points.push([x, y]);
  let maxError = 0,
    checked = 0;
  async function sample(values) {
    const gpu = await target.compare(values, size, size, points);
    for (const [index, [x, y]] of points.entries()) {
      const cpu = sky.pixel(x, y);
      for (let c = 0; c < 3; c++) maxError = Math.max(maxError, Math.abs(cpu[c] - gpu[index][c]));
      checked++;
    }
    return gpu.flat();
  }
  const draw = () => {
    const u = frame();
    target.draw(u, size, size);
    return u;
  };
  function reject(patch) {
    const before = scene.current;
    try {
      scene.apply(patch);
    } catch (error) {
      check(error.pointer && scene.current === before, 'Rollback failed');
      return;
    }
    throw new Error('Invalid edit accepted');
  }
  try {
    draw();
    const initial = { ...target.stats };
    for (let i = 0; i < rounds; i++) {
      const base = scene.current.revision;
      apply(...addMoon(scene.current.parts, 0));
      draw();
      const item = scene.current.parts[1].inputs;
      const submits = target.stats.submissions;
      const calls = sky.stats()[4];
      const d = sky.bearing(item.bearing.deg, item.elevation.deg);
      check(
        Math.abs(Math.hypot(...d) - 1) < 1e-5 && submits === target.stats.submissions && sky.stats()[4] === calls,
        'Direction forced image work',
      );
      set('moon-b.bearing', { deg: 7 });
      draw();
      set('moon-b.tint', [0.55, 0.8, 1]);
      draw();
      set('moon-b.light', { ref: 'moon-a.light' });
      const linked = draw();
      reject({ base, ops: [{ remove: 'moon-b' }] });
      const before = i === 0 ? await sample(linked) : null;
      apply({ remove: 'moon-b' });
      draw();
      scene.undo();
      const restored = draw();
      check(scene.current.parts[1].id === 'moon-b' && same(linked, restored), 'Undo changed bindings');
      if (before) check(same(before, await sample(restored)), 'Undo changed pixels');
      apply({ remove: 'moon-b' });
      draw();
      await target.idle();
    }
    for (let i = 1; i < 8; i++) {
      apply(...addMoon(scene.current.parts, 0));
      draw();
    }
    const full = frame();
    reject({ base: scene.current.revision, ops: [{ add: 'ninth', form: 'Moon' }] });
    reject({ base: scene.current.revision, ops: [{ remove: 'moon-a' }] });
    reject({
      base: scene.current.revision,
      ops: [
        { set: 'moon-a.light', value: { ref: 'moon-b.light' } },
        { set: 'moon-b.light', value: { ref: 'moon-a.light' } },
      ],
    });
    set('moon-b.label', 'Winter');
    check(same(full, frame()), 'Rename changed optics');
    await sample(full);
    const pipelines = target.stats.pipelineBuilds - initial.pipelineBuilds;
    check(maxError <= 2 && pipelines === 0, `GPU mismatch ${maxError}, pipeline builds ${pipelines}`);
    return {
      rounds,
      pipelines,
      checked,
      maxError,
      submissions: target.stats.submissions,
      adapter: target.stats.adapter,
    };
  } finally {
    target.destroy();
    sky.free();
  }
}
