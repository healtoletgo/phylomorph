import { Coast } from './arising.js';
import { createDraw } from './draw.js';

export const opening = Object.freeze({ yaw: 0, pitch: 4, fov: 38, hour: 19.18, ridge: 1, haze: 1, tint: 1 });

function observe(model, w, h, v) {
  return model.observe(new Float64Array([w, h, v.yaw, v.pitch, v.fov, v.hour, v.ridge, v.haze, v.tint]));
}

export async function createCoast(canvas, fail, retained, parent = null) {
  const model = new Coast(retained);
  const values = observe(model, 1, 1, opening);
  const spec = retained ? { depth: model.depthCode(), values: model.depth() } : null;
  const target = parent
    ? await parent.offscreen(model.code(), values, spec)
    : await createDraw(canvas, model.code(), values, fail, spec);
  function prepare(v, w, h) {
    const frame = observe(model, w, h, v);
    if (retained) target.setDepth(model.depth());
    return frame;
  }
  return {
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
