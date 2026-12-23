// @ts-check
import { Coast } from './arising.js?v=1fdb0990';
import { sunAngles } from './clock.js?v=1fdb0990';
import { createDraw } from './draw.js?v=1fdb0990';
import { focal, lenses } from './lens.js?v=1fdb0990';

export const opening = Object.freeze({ yaw: 0, pitch: 4, fov: 38, hour: 19.18, ridge: 1, haze: 1, tint: 1 });

/** @param {Coast} model */
function observe(model, w, h, v) {
  /** @type {[width:number,height:number,yaw:number,pitch:number,field:number,hour:number,
   * ridge:number,haze:number,tint:number]} */
  const base = [w, h, v.yaw, v.pitch, v.lens ? focal(v, w, h) : v.fov, v.hour, v.ridge, v.haze, v.tint];
  if (!v.lens) return model.observe(new Float64Array(base));
  const sun = sunAngles(v);
  /** @type {[lens:number,days:number,latitude:number,...typeof sun]} */
  const settings = [v.fov ? lenses.indexOf(v.lens) : 0, Date.parse(v.date) / 86400000, v.latitude, ...sun];
  return model.observe(new Float64Array([...base, ...settings]));
}

/** @param {Awaited<ReturnType<typeof createDraw>>|null} parent
 * @param {typeof opening | {lens:string}} view */
export async function createCoast(canvas, fail, retained, parent = null, view = opening) {
  const model = 'lens' in view ? Coast.eye(retained) : new Coast(retained);
  const values = observe(model, 1, 1, view);
  const spec = retained ? { hits: model.hitsCode(), values: model.hits() } : null;
  const target = parent
    ? await parent.offscreen(model.code(), values, spec)
    : await createDraw(canvas, model.code(), values, fail, spec);
  function prepare(v, w, h) {
    const frame = observe(model, w, h, v);
    if (retained) target.setHits(model.hits());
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
