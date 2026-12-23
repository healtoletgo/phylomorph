// @ts-check
import { Coast } from './arising.js';
import { sunAngles } from './clock.js';
import { createDraw } from './draw.js';
import { focal, lenses } from './lens.js';

/** @param {Coast} model */
function observe(model, w, h, v) {
  const sun = sunAngles(v);
  /** @type {[width:number,height:number,yaw:number,pitch:number,focal:number,hour:number,ridge:number,haze:number,
   * tint:number,lens:number,days:number,latitude:number,...typeof sun]} */
  const values = [
    w,
    h,
    v.yaw,
    v.pitch,
    focal(v, w, h),
    v.hour,
    v.ridge,
    v.haze,
    v.tint,
    v.fov ? lenses.indexOf(v.lens) : 0,
    Date.parse(v.date) / 86400000,
    v.latitude,
    ...sun,
  ];
  return model.observe(new Float64Array(values));
}

export async function createCoast(canvas, fail, view) {
  const model = new Coast();
  const values = observe(model, 1, 1, view);
  const spec = { hits: model.hitsCode(), values: model.hits() };
  const target = await createDraw(canvas, model.code(), values, fail, spec);
  function prepare(v, w, h) {
    const frame = observe(model, w, h, v);
    target.setHits(model.hits());
    return frame;
  }
  return {
    opening: view,
    target,
    model,
    prepare,
    stats: target.stats,
    idle: target.idle,
    draw(v, w = canvas.width, h = canvas.height) {
      return target.draw(prepare(v, w, h), w, h);
    },
    probe(x, y) {
      const [d, transmission, ...rgb] = model.probe(x, y);
      return { owner: d < 0 ? 'Land' : d > 0 ? 'Sea' : 'Sky', distance: Math.abs(d), transmission, rgb };
    },
    destroy() {
      target.destroy();
      model.free();
    },
  };
}
