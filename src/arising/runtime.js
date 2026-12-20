import { DaySky, Sky } from './arising.js';
import { body } from './clock.js';
import { createDraw } from './draw.js';
import { focal, lenses } from './lens.js';

// Every renderer owns its compiled plan, observation bindings and probes.
// The viewer owns scheduling, input, and the editable scene.
export async function compile(scene, canvas, fail) {
  const { terrain, direct, view } = scene;
  if (terrain === 'v8') {
    const study = await import('./mountains.js');
    const runtime = await study.createMountains(canvas, fail, {
      inverse: scene.visibility === 'inverse',
      direct,
      view,
    });
    return { ...runtime, study };
  }
  if (terrain === 'coast') {
    const { createCoast } = await import('./coast.js');
    return createCoast(canvas, fail, !direct, null, view);
  }
  const orbit = scene.sky === 'orbit';
  const model = orbit ? DaySky.eye(scene.second, direct, scene.daylight) : Sky.eye();
  function observe(v, w, h) {
    const camera = [w, h, v.yaw, v.pitch, focal(v, w, h), v.fov ? lenses.indexOf(v.lens) : 0];
    if (!orbit) return model.observe_eye(new Float32Array([...camera, ...body(v, 0)]));
    return model.observe_eye(
      new Float64Array([
        ...camera,
        Date.parse(v.date) / 86400000,
        v.hour,
        v.latitude,
        v.brightness,
        23,
        ...(v.sun ?? []),
      ]),
    );
  }
  let uniforms = observe(view, 1, 1);
  let spec = null;
  if (orbit && !direct && !scene.daylight) {
    const [width, height] = DaySky.resolution();
    spec = { source: DaySky.field(), width, height, seed: 23 };
  }
  const target = await createDraw(canvas, model.code(), uniforms, fail, spec);
  const compareProbe = (points) => target.compare(uniforms, canvas.width, canvas.height, points);
  return {
    opening: view,
    target,
    model,
    stats: target.stats,
    idle: target.idle,
    draw(v) {
      uniforms = observe(v, canvas.width, canvas.height);
      return target.draw(uniforms);
    },
    probe: (x, y) => ({ owner: 'Sky · CPU', rgb: model.pixel(x, y) }),
    api: {
      compareProbe,
      sample: (d) => model.sample(new Float32Array(d)),
      ...(orbit && { ambient: () => model.ambient(), body: (i) => model.body(i) }),
    },
    diagnostics: () => ({
      stats: [...model.stats()],
      ...(orbit ? { astronomy: [...model.astronomy()] } : { plan: model.dump(), sun: [...model.sun()] }),
    }),
  };
}
