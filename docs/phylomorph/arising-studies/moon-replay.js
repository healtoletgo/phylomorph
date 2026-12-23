import { createScene } from './forms.js?v=1fdb0990';
import { distribution } from './replay.js?v=1fdb0990';
import { addMoon, pack } from './studio.js?v=1fdb0990';

function check(value, message) {
  if (!value) throw new Error(message);
}
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

async function measure(sky, target, scene, { width, height }) {
  const count = scene.current.parts.length;
  const inputs = new Float32Array(pack(scene));
  // Identical camera and sun path for every count. Move the first moon when present.
  function draw(i) {
    if (count) {
      inputs[0] = -6 + Math.sin(i * 0.12) * 4;
      sky.setMoons(inputs);
    }
    const values = sky.observe(
      new Float64Array([width, height, Math.sin(i * 0.05) * 6, 10, -6 + Math.sin(i * 0.1) * 8]),
    );
    check(target.draw(values, width, height), 'Missed timing frame');
  }
  for (let i = -8; i < 0; i++) draw(i);
  await target.idle();
  const n = 96;
  if (target.timestamp) target.startTiming(n);
  const startStats = { ...target.stats },
    before = sky.stats();
  const wall = [],
    host = [];
  for (let i = 0; i < n; i++) {
    const start = performance.now();
    draw(i);
    host.push(performance.now() - start);
    if (!target.timestamp || i % 8 === 7) await target.idle();
    if (!target.timestamp) wall.push(performance.now() - start);
  }
  const delta = (key) => target.stats[key] - startStats[key];
  const after = sky.stats();
  const counters = {
    submissions: delta('submissions'),
    uploadedBytes: delta('uploadedBytes'),
    readbacks: delta('readbacks'),
    liveGrowth: delta('liveAllocations'),
    frameEvaluations: after[2] - before[2],
    scalarCalls: after[4] - before[4],
  };
  const drawTimes = target.timestamp ? await target.finishTiming() : wall;
  return { count, draw: distribution(drawTimes), host: distribution(host), ...counters };
}

export async function replay(sky, renderer, canvas) {
  const size = 257,
    rounds = 100;
  const scene = createScene();
  const apply = (...ops) => scene.apply({ base: scene.current.revision, ops });
  const set = (key, value) => apply({ set: key, value });
  function frame(e = -6) {
    sky.setMoons(new Float32Array(pack(scene)));
    return sky.observe(new Float64Array([size, size, 0, 10, e]));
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
      if (!error.pointer) throw error;
      check(scene.current === before, 'Rollback failed');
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
    const measurements = [];
    for (let count = 8; count >= 0; count--) {
      if (count < 8) apply({ remove: scene.current.parts.at(-1).id });
      await sample(frame());
      if ([0, 1, 2, 4, 8].includes(count)) measurements.push(await measure(sky, target, scene, canvas));
    }
    scene.reset();
    apply(...addMoon(scene.current.parts, 0));
    set('moon-b.bearing', { deg: -4 });
    set('moon-b.elevation', { deg: 22 });
    frame();
    await sample(sky.observe(new Float64Array([size, size, 3, 11, 9])));
    const pipelines = target.stats.pipelineBuilds - initial.pipelineBuilds;
    check(maxError <= 2 && pipelines === 0, `GPU mismatch ${maxError}, pipeline builds ${pipelines}`);
    return {
      resolution: [canvas.width, canvas.height],
      method: target.timestamp ? 'GPU pass' : 'Queue wall time',
      measurements,
      totals: { ...target.stats },
      rounds,
      pipelines,
      checked,
      maxError,
      submissions: target.stats.submissions,
      adapter: target.stats.adapter,
    };
  } finally {
    target.destroy();
  }
}
