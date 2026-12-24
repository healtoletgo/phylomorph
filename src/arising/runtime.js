// @ts-check
import { DaySky } from './arising.js';
import { sunAngles } from './clock.js';
import { createDraw } from './draw.js';
import { focal, lenses } from './lens.js';
import { unitDirection, validate } from './validation.js';

// Every renderer owns its compiled plan, observation bindings and probes.
// The viewer owns scheduling, input, and the editable scene.
export async function compile(scene, canvas, fail) {
  const { terrain, view, wind } = scene;
  if (terrain === 'estuary') {
    const study = await import('./mountains.js');
    const still = () =>
      /** @type {HTMLInputElement|null} */ (document.getElementById('still'))?.checked === true ||
      matchMedia('(prefers-reduced-motion: reduce)').matches;
    const runtime = await study.createMountains(canvas, fail, { view, wind, still });
    return { ...runtime, study, still };
  }
  validate(view);
  if (terrain === 'coast') {
    const { createCoast } = await import('./coast.js');
    return createCoast(canvas, fail, view);
  }
  const model = new DaySky(scene.second, scene.daylight);
  function observe(v, w, h) {
    /** @type {[number,number,number,number,number,number]} */
    const camera = [w, h, v.yaw, v.pitch, focal(v, w, h), v.fov ? lenses.indexOf(v.lens) : 0];
    const sun = sunAngles(v);
    /** @type {[...typeof camera,days:number,hour:number,latitude:number,brightness:number,seed:number,...typeof sun]} */
    const args = [...camera, Date.parse(v.date) / 86400000, v.hour, v.latitude, v.brightness, 23, ...sun];
    return model.observe(new Float64Array(args));
  }
  let uniforms = observe(view, 1, 1);
  /** @type {import('./draw.js').DrawSpec|null} */
  let spec = null;
  if (!scene.daylight) {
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
      ambient: () => model.ambient(),
      body: (i) => model.body(i),
    },
    diagnostics: () => ({ stats: [...model.stats()], astronomy: [...model.astronomy()] }),
  };
}
