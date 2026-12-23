// @ts-check
import { DaySky, Sky } from './arising.js?v=1fdb0990';
import { body, sunAngles } from './clock.js?v=1fdb0990';
import { createDraw } from './draw.js?v=1fdb0990';
import { focal, lenses } from './lens.js?v=1fdb0990';
import { unitDirection, validate } from './validation.js?v=1fdb0990';

// Every renderer owns its compiled plan, observation bindings and probes.
// The viewer owns scheduling, input, and the editable scene.
export async function compile(scene, canvas, fail) {
  const { terrain, direct, view, wind } = scene;
  if (terrain === 'v8') {
    const study = await import('./mountains.js?v=1fdb0990');
    const runtime = await study.createMountains(canvas, fail, {
      inverse: scene.visibility === 'inverse',
      direct,
      view,
      wind,
    });
    return { ...runtime, study };
  }
  validate(view);
  if (terrain === 'coast') {
    const { createCoast } = await import('./coast.js?v=1fdb0990');
    return createCoast(canvas, fail, !direct, null, view);
  }
  const orbit = scene.sky === 'orbit';
  const model = orbit ? DaySky.eye(scene.second, direct, scene.daylight) : Sky.eye();
  function observe(v, w, h) {
    /** @type {[number,number,number,number,number,number]} */
    const camera = [w, h, v.yaw, v.pitch, focal(v, w, h), v.fov ? lenses.indexOf(v.lens) : 0];
    if (model instanceof Sky) return model.observe(new Float64Array([...camera, ...body(v, 0)]));
    const sun = sunAngles(v);
    /** @type {[...typeof camera,days:number,hour:number,latitude:number,brightness:number,seed:number,...typeof sun]} */
    const args = [...camera, Date.parse(v.date) / 86400000, v.hour, v.latitude, v.brightness, 23, ...sun];
    return model.observe(new Float64Array(args));
  }
  let uniforms = observe(view, 1, 1);
  /** @type {import('./draw.js?v=1fdb0990').DrawSpec|null} */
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
      sample: (d) => model.sample(unitDirection(d)),
      ...(model instanceof DaySky && { ambient: () => model.ambient(), body: (i) => model.body(i) }),
    },
    diagnostics: () => ({
      stats: [...model.stats()],
      ...(model instanceof DaySky
        ? { astronomy: [...model.astronomy()] }
        : { plan: model.dump(), sun: [...model.sun()] }),
    }),
  };
}
