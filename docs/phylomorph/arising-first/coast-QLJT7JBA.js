import {
  Coast,
  createDraw,
  sunAngles
} from "./chunk-FDUFX2RY.js";
import {
  focal,
  lenses
} from "./chunk-76DNJUL3.js";
import "./chunk-775O4PGK.js";

// src/arising/coast.js
function observe(model, w, h, v) {
  const sun = sunAngles(v);
  const values = [
    w,
    h,
    v.pan,
    v.tilt,
    focal(v, w, h),
    v.hour,
    v.ridge,
    v.haze,
    v.tint,
    v.fov ? lenses.indexOf(v.lens) : 0,
    Date.parse(v.date) / 864e5,
    v.latitude,
    ...sun
  ];
  return model.observe(new Float64Array(values));
}
async function createCoast(canvas, fail, view) {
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
      return { owner: d < 0 ? "Land" : d > 0 ? "Sea" : "Sky", distance: Math.abs(d), transmission, rgb };
    },
    destroy() {
      target.destroy();
      model.free();
    }
  };
}
export {
  createCoast
};
