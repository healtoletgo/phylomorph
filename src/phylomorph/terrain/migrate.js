// migrate.js: reads a config written in the earlier units and returns it in the current ones (version 6: the time in the camera; version 5: a fixed build radius, every height in metres). The earliest language measured lengths in land widths
// or in world units, angles in radians, placed cones by x and z, and limited a scatter by `area`; version 2 measured every length in L (the land's radius) and
// `size` and `height` in thousands of metres; now every length is in metres, every angle in degrees, and placing is by distance and angle. Each config is converted
// at its own size and height, with one note. Version 3 to 4 is one step (toV4): the land is no longer rescaled, so each height is multiplied by the relief the old land drew (0.18 x height). Pure: the page's config reader and the tool that re-saves the templates both use it.
(() => {
  const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const OLD = {
    // the earlier defaults of every value that changes unit, so an omitted value keeps its old meaning
    noise: { scale: 0.4 },
    cells: { scale: 0.3 },
    gullies: { scale: 0.15 },
    cone: { radius: 0.45 },
    blur: { radius: 0.03 },
    sharpen: { radius: 0.02 },
    round: { radius: 0.01 },
    detail: { cutoff: 0.05 },
    regions: { cell: 0.4 },
    warp: { strength: 1 },
    scatter: { spacing: 0.22 },
  };
  function migrateUnits(cfg, N) {
    const size = typeof cfg.size === 'number' ? cfg.size : 3,
      Lw = size / 2,
      p5 = (x) => +x.toPrecision(5);
    const each = (v, f) =>
      Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? p5(f(x)) : x)) : typeof v === 'number' ? p5(f(v)) : v;
    const conv = (st, o, key, f) => {
      const v = st[key] ?? OLD[st.op]?.[key];
      if (v !== undefined) o[key] = each(v, f);
    };
    const mid = (v) => (Array.isArray(v) ? (v[0] + v[1]) / 2 : typeof v === 'number' ? v : 0);
    const land = (list) => (Array.isArray(list) ? list.map(step) : list);
    function step(st) {
      if (!isObj(st)) return st;
      const o = { ...st };
      if (st.with !== undefined) o.with = land(st.with);
      if (st.lands !== undefined) o.lands = Array.isArray(st.lands) ? st.lands.map(land) : st.lands;
      switch (st.op) {
        case 'noise':
        case 'cells':
          conv(st, o, 'scale', (v) => v / Lw);
          break;
        case 'gullies':
          conv(st, o, 'scale', (v) => v * 2);
          if ('angle' in st) {
            o.slope = st.angle;
            delete o.angle;
          }
          break;
        case 'thermal':
          if ('angle' in st) {
            o.slope = st.angle;
            delete o.angle;
          }
          break;
        case 'cone': {
          const x = mid(st.x) * 2,
            z = mid(st.z) * 2;
          delete o.x;
          delete o.z;
          o.distance = p5(Math.hypot(x, z));
          o.angle = p5(((Math.atan2(z, x) * 180) / Math.PI + 360) % 360);
          conv(st, o, 'radius', (v) => v * 2);
          break;
        }
        case 'blur':
        case 'sharpen':
          conv(st, o, 'radius', (v) => v / Lw);
          break;
        case 'round':
          conv(st, o, 'radius', (v) => v * 2);
          break;
        case 'detail':
          conv(st, o, 'cutoff', (v) => v / Lw);
          break;
        case 'regions':
          conv(st, o, 'cell', (v) => v * size * 2);
          break;
        case 'warp':
          conv(st, o, 'strength', (v) => v * 0.08);
          break;
        case 'island-mask':
          return {
            op: 'multiply',
            strength: 1,
            with: [{ op: 'island', radius: st.radius ?? 0.9, falloff: st.falloff ?? 0.5 }],
            ...(st.off ? { off: true } : {}),
          };
        case 'scatter': {
          conv(st, o, 'spacing', (v) => v / Lw);
          const area = typeof st.area === 'number' ? st.area : 0.8,
            kid = Array.isArray(o.with) && isObj(o.with[0]) ? { ...o.with[0] } : null;
          delete o.area;
          if (kid && (kid.op === 'cone' || kid.op === 'island')) {
            kid.distance = [0, area];
            kid.angle = [0, 360];
            o.with = [kid, ...o.with.slice(1)];
          } else if (area < 1) N.push('scatter: its area has no place on this land, so it is dropped');
          break;
        }
      }
      return o;
    }
    const out = { ...cfg, land: land(cfg.land), version: 2 };
    if (isObj(cfg.camera)) {
      const c = { ...cfg.camera },
        deg = (v) => p5((v * 180) / Math.PI);
      if (typeof c.yaw === 'number') c.yaw = deg(c.yaw);
      if (typeof c.pitch === 'number') c.pitch = deg(c.pitch);
      if (typeof c.distance === 'number') c.distance = p5(c.distance / Lw);
      out.camera = c;
    }
    return out;
  }
  const V2 = {
    // the version 2 defaults of every length (in L) and depth (0..1 of the relief), so an omitted value keeps its meaning
    noise: { scale: 0.27 },
    cells: { scale: 0.2 },
    gullies: { scale: 0.3, depth: 0.05 },
    cone: { distance: 0, radius: 0.9 },
    island: { distance: 0, radius: 0.8 },
    blur: { radius: 0.02 },
    sharpen: { radius: 0.013 },
    round: { radius: 0.02 },
    detail: { cutoff: 0.033 },
    regions: { cell: 0.8 },
    warp: { strength: 0.08 },
    scatter: { spacing: 0.15 },
    carve: { depth: 0.3 },
  };
  const LEN3 = {
    noise: ['scale'],
    cells: ['scale'],
    gullies: ['scale'],
    cone: ['distance', 'radius'],
    island: ['distance', 'radius'],
    blur: ['radius'],
    sharpen: ['radius'],
    round: ['radius'],
    detail: ['cutoff'],
    regions: ['cell'],
    warp: ['strength'],
    scatter: ['spacing'],
  };
  function toV3(given) {
    const cfg = given.version === undefined ? migrateUnits(given, []) : given;
    const size = (typeof cfg.size === 'number' ? cfg.size : 3) * 1000,
      height = (typeof cfg.height === 'number' ? cfg.height : 1) * 1000,
      Lm = size / 2,
      p4 = (x) => +x.toPrecision(4);
    const each = (v, f) =>
      Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? p4(f(x)) : x)) : typeof v === 'number' ? p4(f(v)) : v;
    const land = (list, kid) => (Array.isArray(list) ? list.map((x, i) => step(x, kid && i === 0)) : list);
    function step(st, kid) {
      if (!isObj(st)) return st;
      const o = { ...st };
      if (st.with !== undefined) o.with = land(st.with, st.op === 'scatter');
      if (st.lands !== undefined) o.lands = Array.isArray(st.lands) ? st.lands.map(land) : st.lands;
      for (const key of LEN3[st.op] ?? []) {
        const v = st[key] ?? (kid && key === 'distance' ? undefined : V2[st.op]?.[key]);
        if (v !== undefined) o[key] = each(v, (x) => x * Lm);
      }
      for (const key of st.op === 'gullies' || st.op === 'carve' ? ['depth'] : []) {
        const v = st[key] ?? V2[st.op][key];
        o[key] = each(v, (x) => x * 0.18 * height);
      }
      return o;
    }
    const out = { ...cfg, land: land(cfg.land), version: 3, size, height };
    if (isObj(cfg.camera) && typeof cfg.camera.distance === 'number')
      out.camera = { ...cfg.camera, distance: p4(cfg.camera.distance * Lm) };
    return out;
  }
  // version 3 -> 4. The old land was rescaled to 0..1 and drawn 0.18 x height tall (U); heights are now metres, so each is multiplied by U. A noise gives its amplitude as
  // height (a land of 0..1 spans about 2.4 x the amplitude), and a land that multiplies or masks another counts the other as a factor, so its sources get height 1.
  function toV4(cfg) {
    const H = typeof cfg.height === 'number' ? cfg.height : 2200,
      U = 0.18 * H,
      p4 = (x) => +x.toPrecision(4);
    const hv = (v, k) => (Array.isArray(v) ? v.map((x) => p4(x * k)) : typeof v === 'number' ? p4(v * k) : v);
    const land = (list, ctx) => (Array.isArray(list) ? list.map((st) => step(st, ctx)) : list);
    function step(st, ctx) {
      if (!isObj(st)) return st;
      const o = { ...st };
      if (st.with !== undefined) o.with = land(st.with, st.op === 'multiply' || st.op === 'mask' ? 'factor' : 'metres');
      if (st.lands !== undefined) o.lands = Array.isArray(st.lands) ? st.lands.map((l) => land(l, 'metres')) : st.lands;
      switch (st.op) {
        case 'noise':
          o.height = ctx === 'factor' ? 1 : p4(0.4 * U);
          break;
        case 'cells':
          o.height = ctx === 'factor' ? 1 : p4(U);
          break;
        case 'island':
          o.height = ctx === 'factor' ? 1 : p4(U);
          break;
        case 'cone':
          o.height = hv(st.height ?? 1, U);
          break;
        case 'flat':
          o.level = hv(st.level ?? 0, U);
          break;
        case 'curve':
          o.height = p4(U);
          break;
        case 'terraces':
          o.height = p4(U / (st.steps ?? 6));
          delete o.steps;
          break;
        case 'replace':
          o.threshold =
            (st.by ?? 'slope') === 'height' ? p4((st.threshold ?? 0.45) * U) : p4((st.threshold ?? 0.45) * 60);
          break;
        case 'carve':
          o.depth = p4((st.depth ?? 0.3 * 0.18 * 2200) / U);
          break;
      }
      return o;
    }
    const first = Array.isArray(cfg.land) && isObj(cfg.land[0]) ? cfg.land[0].op : '',
      sea = typeof cfg.sea === 'number' ? cfg.sea : 0.3;
    const out = {
      ...cfg,
      version: 4,
      land: land(cfg.land, 'metres'),
      sea: p4(first === 'noise' ? (sea - 0.5) * U : sea * U),
    }; // a noise runs about 0 +- amplitude, the others from 0
    delete out.height;
    if (isObj(cfg.camera)) {
      const c = cfg.camera;
      out.camera =
        c.mode === 'orbit'
          ? { mode: 'orbit', yaw: c.yaw, pitch: c.pitch, ...(c.distance !== undefined ? { range: c.distance } : {}) }
          : { mode: 'walk', distance: 0, angle: 0, yaw: c.yaw, pitch: c.pitch };
      for (const k of Object.keys(out.camera)) if (out.camera[k] === undefined) delete out.camera[k];
    }
    return out;
  }
  // version 4 -> 5. The land is built to a fixed radius (300 km), so `size` goes; `replace` takes a slope (degrees) and a height (m) as two values (90 degrees and 8000 m
  // are "never") instead of one threshold whose unit depended on `by`.
  function toV5(cfg) {
    const land = (list) => (Array.isArray(list) ? list.map(step) : list);
    function step(st) {
      if (!isObj(st)) return st;
      const o = { ...st };
      if (st.with !== undefined) o.with = land(st.with);
      if (st.lands !== undefined) o.lands = Array.isArray(st.lands) ? st.lands.map(land) : st.lands;
      if (st.op === 'replace') {
        const by = st.by ?? 'slope',
          thr = st.threshold ?? (by === 'slope' ? 27 : 8000);
        delete o.by;
        delete o.threshold;
        if (by === 'slope') {
          o.slope = thr;
          o.height = 8000;
        } else {
          o.slope = 90;
          o.height = thr;
        }
      }
      return o;
    }
    const out = { ...cfg, version: 5, land: land(cfg.land) };
    delete out.size;
    return out;
  }
  // version 5 -> 6. The time of day is part of the camera (when you look), no longer of the sky (the weather): sky.time moves to camera.time.
  function toV6(cfg) {
    const out = { ...cfg, version: 6 };
    const sky = isObj(cfg.sky) ? { ...cfg.sky } : cfg.sky;
    if (isObj(sky) && 'time' in sky) {
      out.camera = { ...(isObj(cfg.camera) ? cfg.camera : { mode: 'walk' }), time: sky.time };
      delete sky.time;
      out.sky = sky;
    }
    return out;
  }
  function migrateConfig(cfg, N) {
    if (!isObj(cfg)) return cfg;
    const v = cfg.version;
    const out = toV6(v === 5 ? cfg : toV5(v === 4 ? cfg : toV4(v === 3 ? cfg : toV3(cfg))));
    N.push(
      "this config was in an earlier version; converted to version 6 (every height in metres, sea a level in metres, a walk camera placed by distance and angle, the orbit camera's distance now range, no size: the land is built to a fixed radius, replace takes a slope and a height, the time of day in the camera)",
    );
    return out;
  }
  if (typeof window !== 'undefined') {
    window.migrateConfig = migrateConfig;
  } else module.exports = { migrateConfig };
})();
