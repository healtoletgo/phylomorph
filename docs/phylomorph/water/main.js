"use strict";
(() => {
  var __toBinary = Uint8Array.fromBase64 || /* @__PURE__ */ (() => {
    var table = new Uint8Array(128);
    for (var i = 0; i < 64; i++) table[i < 26 ? i + 65 : i < 52 ? i + 71 : i < 62 ? i - 4 : i * 4 - 205] = i;
    return (base64) => {
      var n = base64.length, bytes = new Uint8Array((n - (base64[n - 1] == "=") - (base64[n - 2] == "=")) * 3 / 4 | 0);
      for (var i2 = 0, j = 0; i2 < n; ) {
        var c0 = table[base64.charCodeAt(i2++)], c1 = table[base64.charCodeAt(i2++)];
        var c2 = table[base64.charCodeAt(i2++)], c3 = table[base64.charCodeAt(i2++)];
        bytes[j++] = c0 << 2 | c1 >> 4;
        bytes[j++] = c1 << 4 | c2 >> 2;
        bytes[j++] = c2 << 6 | c3;
      }
      return bytes;
    };
  })();

  // src/phylomorph/terrain/language.ts
  var isBed = (c) => c.width !== void 0 || c.depth !== void 0 || c.slope !== void 0 || c.flow !== void 0;
  var UNIFORM_VECTORS = 200;
  var MAX_COURSES = Math.floor((UNIFORM_VECTORS - 16) / 28);
  var isCourses = (x) => Array.isArray(x) && x.length > 0 && x.every((c) => Array.isArray(c?.points));
  var mixesCourses = (x) => Array.isArray(x) && !isCourses(x) && x.some((c) => Array.isArray(c?.points));
  var num = (n, label, def, min, max, step, polar) => ({ kind: "num", n, label, def, min, max, step, ...polar ? { polar } : {} });
  var metres = (n, label, def, min, max, step, polar) => ({ ...num(n, label, def, min, max, step, polar), length: true });
  var points = (n, label, min, max, def) => ({
    kind: "points",
    n,
    label,
    count: [min, max],
    def
  });
  var choice = (n, label, def, options) => ({ kind: "choice", n, label, def, options });
  var OPS = {
    // ---- sources ----
    noise: {
      group: "source",
      name: "noise",
      seeded: true,
      by: "ours",
      link: "",
      help: "Height noise, in metres: height is the amplitude of the first octave. Value or gradient lattice; roughness is each octave's height; ridge sharpens crests; damping calms steep slopes (Elevated); warp bends the domain; peaks put the detail on the high ground.",
      params: [
        choice("type", "type", "gradient", ["value", "gradient"]),
        metres("scale", "scale (feature size, m)", 202.5, 15, 7500, 5),
        num("octaves", "octaves", 5, 1, 10, 1),
        num("gain", "roughness", 0.5, 0.05, 0.9, 0.01),
        num("ridge", "ridge", 0, 0, 1, 0.01),
        num("damping", "slope damping", 0, 0, 4, 0.1),
        num("warp", "warp", 0, 0, 1, 0.01),
        num("peaks", "peaks", 0, 0, 1, 0.01),
        num("height", "height (m)", 250, 1, 4e3, 1)
      ]
    },
    cone: {
      group: "source",
      name: "cone",
      by: "ours",
      link: "",
      help: "One cone of land, put by its distance from the middle and its angle; the radius is in metres.",
      params: [
        metres("distance", "distance (from the middle, m)", 0, 0, 2500, 10, "ring"),
        num("angle", "angle (degrees, 0 along +x, toward +z)", 0, 0, 360, 1, "sector"),
        metres("radius", "radius (m)", 675, 0.3, 5e3, 0.1),
        num("height", "height (m)", 400, 1, 6e3, 1)
      ]
    },
    flat: {
      group: "source",
      name: "flat",
      by: "ours",
      link: "",
      help: "A plain level land: a start for scatter. A slope tilts it, rising toward angle: a beach, a ramp.",
      params: [
        num("level", "level (m)", 0, -4e3, 8e3, 1),
        num("slope", "slope (degrees)", 0, 0, 60, 0.5),
        num("angle", "angle (degrees, 0 along +x, toward +z; the way it rises)", 0, 0, 360, 1, "sector")
      ]
    },
    island: {
      group: "source",
      name: "island",
      by: "ours",
      link: "",
      help: "A round plateau that falls to nothing toward its edge; put by distance and angle like a cone. Multiply a land by an island of height 1 to let it fall into the sea.",
      params: [
        metres("distance", "distance (from the middle, m)", 0, 0, 2500, 10, "ring"),
        num("angle", "angle (degrees, 0 along +x, toward +z)", 0, 0, 360, 1, "sector"),
        metres("radius", "radius (m)", 600, 0.3, 5e3, 0.1),
        num("falloff", "falloff", 0.5, 0.05, 1, 0.01),
        num("height", "height (m)", 1, 0.01, 6e3, 0.01)
      ]
    },
    path: {
      group: "source",
      name: "path",
      seeded: true,
      by: "ours, after Catmull and Rom",
      link: "",
      help: "A smooth curve through the places you give (2 to 8, each by distance and angle like a cone), height (m) along it and falling to 0 at radius (m) from it, the fall taking falloff of the radius (as an island's): a river's course, or the pass it runs through. Between the places it wanders sideways by amplitude (m), in bends scale (m) long, and not at all at a place: the places pin the course. Carve it to cut a valley. Given a land (with), between the places it follows that land's low ground, round its hills, not over them (the cheapest way over a coarse height grid of it, then smoothed, at most 64 points); it wanders only where the ground stays low.",
      params: [
        points("points", "points (2 to 8)", 2, 8, [
          { distance: 0, angle: 0 },
          { distance: 500, angle: 0 }
        ]),
        metres("radius", "radius (m)", 100, 0.3, 5e3, 0.1),
        metres("scale", "scale (length of a bend, m)", 600, 10, 5e3, 10),
        metres("amplitude", "amplitude (sideways wander, m)", 0, 0, 1e3, 5),
        num("height", "height (m)", 1, 0.01, 6e3, 0.01),
        num("falloff", "falloff", 1, 0.05, 1, 0.01),
        metres("fillet", "fillet (round the joins of courses, m)", 0, 0, 50, 0.5)
      ]
    },
    sea: {
      group: "source",
      name: "sea",
      by: "ours",
      link: "",
      help: "A sea: the water beyond a coast, a smooth curve through the places you give (2 to 8, each by distance and angle like a cone) whose two ends are on the world's edge. The sea lies to the RIGHT of the coast's direction. From the coast the land falls at the beach slope (degrees) down to the sea's depth (m below the land there) and is level after that. The sea's level is the land's `sea`. Its tide and its swell are carried for the water lab (nothing in Terrain's picture moves): the tide rises and falls by its range (m) in its period (s); the swell comes in across the sea's stretch of the world's edge, its height (m), period (s) and the direction it travels (degrees).",
      params: [
        points("points", "coast (2 to 8 places, the sea to the right)", 2, 8, [
          { distance: 40, angle: 90 },
          { distance: 40, angle: 270 }
        ]),
        metres("depth", "depth (m)", 3, 0.1, 500, 0.1),
        num("slope", "beach slope (degrees)", 10, 1, 60, 1),
        metres("tideRange", "tide range (m)", 0, 0, 20, 0.05),
        num("tidePeriod", "tide period (s)", 30, 2, 3600, 1),
        metres("swellHeight", "swell height (m)", 0, 0, 10, 0.05),
        num("swellPeriod", "swell period (s)", 6, 1, 30, 0.5),
        num("swellDirection", "swell direction (degrees)", 0, -180, 180, 1)
      ]
    },
    cells: {
      group: "source",
      name: "cells",
      seeded: true,
      by: "ours, after Worley and Quilez",
      link: "https://iquilezles.org/articles/smoothvoronoi/",
      help: "Cellular land (Worley). Basins ringed by ridges; sharp ridgelines between cells; flat-topped mesas with soft cliffs; or blocks, each cell a flat face with its own height and tilt and a crack between (weathered granite). Octaves add finer cells, each smaller by half and gain as high.",
      params: [
        choice("mode", "mode", "F2-F1", ["F1", "F2-F1", "smooth", "peak", "blocks"]),
        metres("scale", "cell size (m)", 150, 0.1, 6250, 0.05),
        num("jitter", "irregularity", 1, 0, 1, 0.01),
        num("sharpness", "sharpness", 0.5, 0, 1, 0.01),
        num("branching", "branching", 0.5, 0, 1, 0.01),
        num("height", "height (m)", 200, 0.01, 4e3, 0.01),
        num("octaves", "octaves", 1, 1, 8, 1),
        num("gain", "roughness", 0.5, 0.05, 0.9, 0.01)
      ]
    },
    // ---- filters ----
    gullies: {
      group: "filter",
      name: "gullies",
      seeded: true,
      by: "ours",
      link: "",
      help: "Gullies cut down the slopes: slope-aligned stripes, finer octaves following the coarser (branching), only on faces steeper than slope.",
      params: [
        metres("scale", "scale (widest gullies, m)", 225, 30, 2500, 5),
        num("octaves", "octaves", 4, 1, 8, 1),
        num("gain", "roughness", 0.5, 0.2, 0.8, 0.01),
        num("depth", "depth (m)", 20, 0, 200, 1),
        num("slope", "slope (degrees)", 0, 0, 60, 1),
        num("sharpness", "sharpness", 0.5, 0, 1, 0.01),
        num("branching", "branching", 0.5, 0, 1, 0.01)
      ]
    },
    curve: {
      group: "filter",
      name: "curve",
      by: "ours",
      link: "",
      help: "Bend the heights: power lifts or sinks the middle, contrast stretches around it. Both work on heights as a fraction of height (m), the height that stays where it is.",
      params: [
        num("power", "power", 1, 0.3, 3, 0.05),
        num("contrast", "contrast", 1, 0, 2.5, 0.05),
        num("height", "height (m)", 400, 1, 4e3, 1)
      ]
    },
    terraces: {
      group: "filter",
      name: "terraces",
      by: "ours",
      link: "",
      help: "Cut the land into level steps, each height (m) tall; softness rounds the risers.",
      params: [num("height", "step height (m)", 60, 1, 1e3, 1), num("softness", "softness", 0.3, 0, 1, 0.01)]
    },
    blur: {
      group: "filter",
      name: "blur",
      by: "ours",
      link: "",
      help: "Smooth the land; radius is in metres.",
      params: [metres("radius", "radius (m)", 15, 1, 1e3, 1)]
    },
    sharpen: {
      group: "filter",
      name: "sharpen",
      by: "ours",
      link: "",
      help: "Unsharp mask: add back what a blur of this radius takes away.",
      params: [metres("radius", "radius (m)", 9.75, 1, 1e3, 1), num("amount", "amount", 1, 0, 4, 0.05)]
    },
    round: {
      group: "filter",
      name: "round",
      by: "ours (morphological opening)",
      link: "",
      help: "Round over peaks and crests narrower than a rolling ball; everything else stays exactly as it is.",
      params: [metres("radius", "radius (m)", 15, 0.3, 250, 0.1), num("amount", "amount", 1, 0, 1, 0.01)]
    },
    // ---- merges ----
    blend: {
      group: "merge",
      name: "blend",
      by: "ours",
      link: "",
      help: "Mix the two lands by weight.",
      params: [num("weight", "weight", 0.5, 0, 1, 0.01)]
    },
    detail: {
      group: "merge",
      name: "detail",
      by: "ours",
      link: "",
      help: "Keep this land's big shapes, add the fine detail of the other land.",
      params: [metres("cutoff", "cutoff (size, m)", 24.75, 2.5, 1e3, 5), num("strength", "strength", 1, 0, 3, 0.05)]
    },
    regions: {
      group: "merge",
      name: "regions",
      seeded: true,
      by: "ours",
      link: "",
      help: "Use one land in some areas and the other elsewhere, with a soft border.",
      params: [
        metres("cell", "region size (m)", 600, 50, 12500, 50),
        num("balance", "balance", 0.5, 0, 1, 0.01),
        num("softness", "edge softness", 0.05, 5e-3, 0.3, 5e-3)
      ]
    },
    union: {
      group: "merge",
      name: "union",
      multi: true,
      by: "ours",
      link: "",
      help: "Join this land with several others: the highest wins (max), the lowest wins (min), or add or average them. Softness rounds the seam of max and min.",
      params: [
        choice("how", "how", "max", ["max", "min", "sum", "mean"]),
        num("softness", "softness", 0.1, 0, 0.5, 0.01)
      ]
    },
    scatter: {
      group: "merge",
      name: "scatter",
      seeded: true,
      by: "ours",
      link: "",
      help: "Place copies of the other land, spread out by spacing (in m) inside the other land's own distance and angle ranges (the whole land if it has none; the same places at any size, a bigger land only adds more); a range of spacing gives each centre its own. Evenness 0 is plain random and gappy, 1 fills as evenly as spacing allows. Any other value of the other land may be a range, so each copy differs.",
      params: [
        metres("spacing", "spacing (m)", 112.5, 10, 7500, 5),
        num("evenness", "evenness", 0.6, 0, 1, 0.01),
        choice("how", "how", "max", ["max", "sum"]),
        num("softness", "softness", 0.02, 0, 0.2, 5e-3)
      ]
    },
    multiply: {
      group: "merge",
      name: "multiply",
      by: "ours",
      link: "",
      help: "Scale this land by the other, which counts as a plain factor (as a share of its own declared height (the height its first step gives: a plain factor 0..1, an island of height 1 is a mask): the other's low places pull it down.",
      params: [num("strength", "strength", 1, 0, 1, 0.01)]
    },
    mask: {
      group: "merge",
      name: "mask",
      by: "ours",
      link: "",
      help: "The other land, as a plain factor (1 m of height is 1), (a share of its own declared height) decides where this land's relief shows; elsewhere it is smoothed flat.",
      params: [num("strength", "strength", 1, 0, 1, 0.01)]
    },
    carve: {
      group: "merge",
      name: "carve",
      by: "ours, after G\xE9nevaux et al.",
      link: "",
      help: "Cut the other land's shape down into this one (canyons, riverbeds); it only ever lowers the ground. Depth is the share of the other land's height cut away (1 cuts all of it).",
      params: [num("depth", "depth (share of the other land)", 0.3, 0, 1, 0.01)]
    },
    replace: {
      group: "merge",
      name: "replace",
      by: "ours",
      link: "",
      help: "Use the other land where this land is steeper than slope (degrees), or higher than height (metres), with a soft edge (how mix), or add the other land there (how sum). 90 degrees and 8000 m turn a test off.",
      params: [
        { ...num("slope", "slope (degrees)", 27, 0, 90, 1), off: 90 },
        { ...num("height", "height (m)", 8e3, -4e3, 8e3, 1), off: 8e3 },
        num("softness", "softness", 0.2, 0.01, 1, 0.01),
        choice("how", "how", "mix", ["mix", "sum"])
      ]
    },
    warp: {
      group: "merge",
      name: "warp",
      by: "ours",
      link: "",
      help: "The other land's slopes bend this land's ground, like a flow; strength is the shift in metres for a slope of 1.",
      params: [metres("strength", "strength (m)", 60, 0, 750, 5)]
    }
  };
  var MATERIALS = ["soil", "rock", "snow", "grass"];
  var isMaterial = (x) => MATERIALS.includes(x);
  var opOf = (op) => OPS[op];
  var isRange = (x) => Array.isArray(x) && x.length === 2;
  var stepParams = (st) => opOf(st.op)?.params ?? [];
  var valueAt = (st, name) => Reflect.get(st, name);
  function valueIn(st, q) {
    return valueAt(st, q.n);
  }
  var setValue = (st, q, v) => {
    Reflect.set(st, q.n, v);
  };

  // src/phylomorph/terrain/migrate.ts
  var isObj = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
  var numOf = (x) => typeof x === "number" ? x : void 0;
  var defined = (o) => {
    const out = {};
    for (const [k, v] of Object.entries(o)) if (v !== void 0) out[k] = v;
    return out;
  };
  var opWord = (st) => typeof st["op"] === "string" ? st["op"] : "";
  var lengthsOf = (op) => (opOf(op)?.params ?? []).flatMap((q) => q.kind === "num" && q.length ? [q.n] : []);
  function walkLand(list2, ctx, inside, f) {
    if (!Array.isArray(list2)) return list2;
    return list2.map((st, i) => {
      if (!isObj(st)) return st;
      const o = { ...st };
      const w = st["with"];
      const ls = st["lands"];
      if (w !== void 0) o["with"] = walkLand(w, inside.with(st, ctx), inside, f) ?? null;
      if (ls !== void 0)
        o["lands"] = Array.isArray(ls) ? ls.map((l, j) => walkLand(l, inside.lands(st, ctx, j), inside, f) ?? null) : ls;
      return f(st, o, ctx, i);
    });
  }
  var same = { with: () => void 0, lands: () => void 0 };
  var OLD = {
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
    scatter: { spacing: 0.22 }
  };
  var each = (v, f, round2) => Array.isArray(v) ? v.map((x) => typeof x === "number" ? round2(f(x)) : x) : typeof v === "number" ? round2(f(v)) : v;
  function migrateUnits(cfg, N2) {
    const size = numOf(cfg["size"]) ?? 3;
    const Lw = size / 2;
    const p5 = (x) => +x.toPrecision(5);
    const conv = (st, o, key, f) => {
      const v = st[key] ?? OLD[opWord(st)]?.[key];
      if (v !== void 0) o[key] = each(v, f, p5) ?? null;
    };
    const mid = (v) => Array.isArray(v) ? (numOf(v[0]) ?? 0) / 2 + (numOf(v[1]) ?? 0) / 2 : numOf(v) ?? 0;
    const step = (st, o) => {
      switch (opWord(st)) {
        case "noise":
        case "cells":
          conv(st, o, "scale", (v) => v / Lw);
          break;
        case "gullies":
          conv(st, o, "scale", (v) => v * 2);
          if ("angle" in st) {
            o["slope"] = st["angle"] ?? null;
            delete o["angle"];
          }
          break;
        case "thermal":
          if ("angle" in st) {
            o["slope"] = st["angle"] ?? null;
            delete o["angle"];
          }
          break;
        case "cone": {
          const x = mid(st["x"]) * 2;
          const z = mid(st["z"]) * 2;
          delete o["x"];
          delete o["z"];
          o["distance"] = p5(Math.hypot(x, z));
          o["angle"] = p5((Math.atan2(z, x) * 180 / Math.PI + 360) % 360);
          conv(st, o, "radius", (v) => v * 2);
          break;
        }
        case "blur":
        case "sharpen":
          conv(st, o, "radius", (v) => v / Lw);
          break;
        case "round":
          conv(st, o, "radius", (v) => v * 2);
          break;
        case "detail":
          conv(st, o, "cutoff", (v) => v / Lw);
          break;
        case "regions":
          conv(st, o, "cell", (v) => v * size * 2);
          break;
        case "warp":
          conv(st, o, "strength", (v) => v * 0.08);
          break;
        case "island-mask":
          return {
            op: "multiply",
            strength: 1,
            with: [{ op: "island", radius: st["radius"] ?? 0.9, falloff: st["falloff"] ?? 0.5 }],
            ...st["off"] ? { off: true } : {}
          };
        case "scatter": {
          conv(st, o, "spacing", (v) => v / Lw);
          const area = numOf(st["area"]) ?? 0.8;
          const kids = Array.isArray(o["with"]) ? o["with"] : [];
          const first = kids[0];
          const kid = isObj(first) ? { ...first } : null;
          delete o["area"];
          if (kid && (kid["op"] === "cone" || kid["op"] === "island")) {
            kid["distance"] = [0, area];
            kid["angle"] = [0, 360];
            o["with"] = [kid, ...kids.slice(1)];
          } else if (area < 1) N2.push("scatter: its area has no place on this land, so it is dropped");
          break;
        }
      }
      return o;
    };
    const out = { ...cfg, version: 2 };
    const land = walkLand(cfg["land"], void 0, same, step);
    if (land !== void 0) out["land"] = land;
    const cam = cfg["camera"];
    if (isObj(cam)) {
      const c = { ...cam };
      const deg2 = (v) => p5(v * 180 / Math.PI);
      const yaw = numOf(c["yaw"]);
      const pitch = numOf(c["pitch"]);
      const distance = numOf(c["distance"]);
      if (yaw !== void 0) c["yaw"] = deg2(yaw);
      if (pitch !== void 0) c["pitch"] = deg2(pitch);
      if (distance !== void 0) c["distance"] = p5(distance / Lw);
      out["camera"] = c;
    }
    return out;
  }
  var V2 = {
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
    carve: { depth: 0.3 }
  };
  function toV3(given, N2) {
    const cfg = given["version"] === void 0 ? migrateUnits(given, N2) : given;
    const size = (numOf(cfg["size"]) ?? 3) * 1e3;
    const height = (numOf(cfg["height"]) ?? 1) * 1e3;
    const Lm = size / 2;
    const p4 = (x) => +x.toPrecision(4);
    const inside = { with: (st) => st["op"] === "scatter", lands: (_st, _ctx, j) => j > 0 };
    const step = (st, o, kid, i) => {
      const op = opWord(st);
      for (const key of lengthsOf(op)) {
        const v = st[key] ?? (kid && i === 0 && key === "distance" ? void 0 : V2[op]?.[key]);
        if (v !== void 0) o[key] = each(v, (x) => x * Lm, p4) ?? null;
      }
      if (op === "gullies" || op === "carve") {
        const v = st["depth"] ?? V2[op]?.["depth"];
        o["depth"] = each(v, (x) => x * 0.18 * height, p4) ?? null;
      }
      return o;
    };
    const out = { ...cfg, version: 3, size, height };
    const land = walkLand(cfg["land"], false, inside, step);
    if (land !== void 0) out["land"] = land;
    const cam = cfg["camera"];
    const distance = isObj(cam) ? numOf(cam["distance"]) : void 0;
    if (isObj(cam) && distance !== void 0) out["camera"] = { ...cam, distance: p4(distance * Lm) };
    return out;
  }
  function toV4(cfg) {
    const H = numOf(cfg["height"]) ?? 2200;
    const U = 0.18 * H;
    const p4 = (x) => +x.toPrecision(4);
    const hv = (v, k) => each(v, (x) => x * k, p4);
    const inside = {
      with: (st) => st["op"] === "multiply" || st["op"] === "mask" ? "factor" : "metres",
      lands: () => "metres"
    };
    const step = (st, o, ctx) => {
      switch (opWord(st)) {
        case "noise":
          o["height"] = ctx === "factor" ? 1 : p4(0.4 * U);
          break;
        case "cells":
        case "island":
          o["height"] = ctx === "factor" ? 1 : p4(U);
          break;
        case "cone":
          o["height"] = hv(st["height"] ?? 1, U) ?? null;
          break;
        case "flat":
          o["level"] = hv(st["level"] ?? 0, U) ?? null;
          break;
        case "curve":
          o["height"] = p4(U);
          break;
        case "terraces":
          o["height"] = p4(U / (numOf(st["steps"]) ?? 6));
          delete o["steps"];
          break;
        case "replace": {
          const threshold = numOf(st["threshold"]) ?? 0.45;
          o["threshold"] = (st["by"] ?? "slope") === "height" ? p4(threshold * U) : p4(threshold * 60);
          break;
        }
        case "carve":
          o["depth"] = p4((numOf(st["depth"]) ?? 0.3 * 0.18 * 2200) / U);
          break;
      }
      return o;
    };
    const list2 = cfg["land"];
    const first = Array.isArray(list2) && isObj(list2[0]) ? list2[0]["op"] : "";
    const sea = numOf(cfg["sea"]) ?? 0.3;
    const out = {
      ...cfg,
      version: 4,
      sea: p4(first === "noise" ? (sea - 0.5) * U : sea * U)
      // a noise runs about 0 +- amplitude, the others from 0
    };
    const land = walkLand(list2, "metres", inside, step);
    if (land !== void 0) out["land"] = land;
    delete out["height"];
    const c = cfg["camera"];
    if (isObj(c)) {
      out["camera"] = defined(
        c["mode"] === "orbit" ? { mode: "orbit", yaw: c["yaw"], pitch: c["pitch"], range: c["distance"] } : { mode: "walk", distance: 0, angle: 0, yaw: c["yaw"], pitch: c["pitch"] }
      );
    }
    return out;
  }
  function toV5(cfg) {
    const step = (st, o) => {
      if (st["op"] === "replace") {
        const by = st["by"] ?? "slope";
        const thr = st["threshold"] ?? (by === "slope" ? 27 : 8e3);
        delete o["by"];
        delete o["threshold"];
        if (by === "slope") {
          o["slope"] = thr;
          o["height"] = 8e3;
        } else {
          o["slope"] = 90;
          o["height"] = thr;
        }
      }
      return o;
    };
    const out = { ...cfg, version: 5 };
    const land = walkLand(cfg["land"], void 0, same, step);
    if (land !== void 0) out["land"] = land;
    delete out["size"];
    return out;
  }
  function toV6(cfg) {
    const out = { ...cfg, version: 6 };
    const sky = isObj(cfg["sky"]) ? { ...cfg["sky"] } : cfg["sky"];
    if (isObj(sky) && "time" in sky) {
      out["camera"] = { ...isObj(cfg["camera"]) ? cfg["camera"] : { mode: "walk" }, time: sky["time"] ?? null };
      delete sky["time"];
      out["sky"] = sky;
    }
    return out;
  }
  function toVersion6(cfg, notes2) {
    const v = cfg["version"];
    const out = toV6(v === 5 ? cfg : toV5(v === 4 ? cfg : toV4(v === 3 ? cfg : toV3(cfg, notes2))));
    notes2.push(
      "this config was in an earlier version; converted to version 6 (every height in metres, sea a level in metres, a walk camera placed by distance and angle, the orbit camera's distance now range, no size: the land is built to a fixed radius, replace takes a slope and a height, the time of day in the camera)"
    );
    return out;
  }
  function toV7(cfg, notes2) {
    const cam = cfg["camera"];
    if (!isObj(cam) || cam["journey"] === void 0) return { ...cfg, version: 7 };
    if (typeof cam["journey"] !== "number" || cam["journey"] !== 0)
      notes2.push(
        `the journey (${JSON.stringify(cam["journey"])}) was a distance before version 7 and means nothing now: back home (0)`
      );
    return { ...cfg, version: 7, camera: { ...cam, journey: 0 } };
  }
  function toV8(cfg, notes2) {
    const merge = (_st, o) => {
      const lands = o["lands"];
      if (lands !== void 0) {
        o["with"] = lands;
        delete o["lands"];
      } else if (Array.isArray(o["with"])) o["with"] = [o["with"]];
      return o;
    };
    const out = { ...cfg, version: 8 };
    const land = walkLand(cfg["land"], void 0, same, merge);
    if (land !== void 0) out["land"] = land;
    delete out["camera"];
    const cam = cfg["camera"];
    if (cam === void 0) return out;
    if (!isObj(cam)) {
      notes2.push("the config has a camera that is not an object, so it is left out");
      return out;
    }
    if (cam["place"] !== void 0) out["place"] = cam["place"];
    else if (cam["distance"] !== void 0 || cam["angle"] !== void 0)
      out["place"] = { distance: cam["distance"] ?? 0, angle: cam["angle"] ?? 0 };
    const view = defined({ yaw: cam["yaw"], pitch: cam["pitch"], zoom: cam["fov"] });
    if (Object.keys(view).length) out["view"] = view;
    const when2 = defined({ date: cam["date"], time: cam["time"], lat: cam["lat"] });
    if (Object.keys(when2).length) out["when"] = when2;
    if (cam["journey"] !== void 0) out["journey"] = cam["journey"];
    return out;
  }
  var OLD_CROSS_SECTION = 155;
  function toV9(cfg, notes2) {
    const out = { ...cfg, version: 9 };
    const cur = cfg["current"];
    delete out["current"];
    if (cur === void 0) return out;
    if (typeof cur !== "number" || !(cur >= 0)) {
      notes2.push(`the current (${JSON.stringify(cur)}) is not a speed from 0, so it is left out`);
      return out;
    }
    const speed = cur;
    const flow = Math.round(speed * OLD_CROSS_SECTION);
    out["flow"] = flow;
    const hasRiver = JSON.stringify(cfg["land"] ?? null).includes('"path"');
    notes2.push(
      `the current of ${speed.toString()} m/s is now a flow of ${flow.toString()} m3/s (${OLD_CROSS_SECTION} m2, the Meadow channel's cross-section at the sea)${hasRiver ? "" : "; this land has no river (a path) to run it in"}`
    );
    return out;
  }
  function number(o, key, where, notes2) {
    const v = o[key];
    if (v === void 0) return void 0;
    if (typeof v === "number") return v;
    notes2.push(`${where}${key} is not a number, so it is left out`);
    return void 0;
  }
  function place(v, notes2) {
    if (v === void 0) return void 0;
    if (typeof v === "string") return v;
    if (isObj(v) && typeof v["distance"] === "number" && typeof v["angle"] === "number")
      return { distance: v["distance"], angle: v["angle"] };
    notes2.push("place is neither a place nor a distance and an angle, so it is left out");
    return void 0;
  }
  function migrateConfig(cfg, notes2) {
    if (!isObj(cfg)) {
      notes2.push("the config is not an object, so the page starts from the default");
      return {};
    }
    let c = cfg;
    const v = cfg["version"];
    if (v === void 0 || typeof v === "number" && v < 6) c = toVersion6(c, notes2);
    const now = typeof c["version"] === "number" ? c["version"] : 7;
    if (now < 7) c = toV7(c, notes2);
    if (now < 8) c = toV8(c, notes2);
    if (now < 9) c = toV9(c, notes2);
    const out = {};
    const flow = number(c, "flow", "", notes2);
    if (flow !== void 0) out.flow = flow;
    const surge = number(c, "surge", "", notes2);
    if (surge !== void 0) out.surge = surge;
    const version = number(c, "version", "", notes2);
    if (version !== void 0) out.version = version;
    const sea = number(c, "sea", "", notes2);
    if (sea !== void 0) out.sea = sea;
    if (c["land"] !== void 0) out.land = c["land"];
    if (c["seed"] !== void 0) out.seed = c["seed"];
    if (c["sky"] !== void 0) out.sky = c["sky"];
    if (c["journey"] !== void 0) out.journey = c["journey"];
    if (c["water"] !== void 0) out.water = c["water"];
    if (c["mirror"] !== void 0) out.mirror = c["mirror"];
    if (c["swell"] !== void 0) out.swell = c["swell"];
    if (c["inflow"] !== void 0) out.inflow = c["inflow"];
    if (c["outflow"] !== void 0) out.outflow = c["outflow"];
    if (c["orbit"] !== void 0) out.orbit = c["orbit"];
    const at2 = place(c["place"], notes2);
    if (at2 !== void 0) out.place = at2;
    const view = c["view"];
    if (view !== void 0) {
      if (!isObj(view)) notes2.push("the config has a view that is not an object, so it is left out");
      else {
        const o = {};
        for (const k of ["yaw", "pitch"]) {
          const n = number(view, k, "view.", notes2);
          if (n !== void 0) o[k] = n;
        }
        const z = view["zoom"];
        if (z === "life")
          o.zoom = "life";
        else if (typeof z === "number") o.zoom = z;
        else if (z !== void 0)
          notes2.push(`view.zoom is ${JSON.stringify(z)}, not a number or "life", so the default zoom is used`);
        out.view = o;
      }
    }
    const when2 = c["when"];
    if (when2 !== void 0) {
      if (!isObj(when2)) notes2.push("the config has a when that is not an object, so it is left out");
      else {
        const o = {};
        const time = number(when2, "time", "when.", notes2);
        if (time !== void 0) o.time = time;
        for (const k of ["lat", "date"]) if (when2[k] !== void 0) o[k] = when2[k];
        out.when = o;
      }
    }
    return out;
  }

  // src/phylomorph/terrain/math.ts
  var TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  var rngOf = (seed) => {
    let a = seed * 2654435761 + 12345 >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };
  var wrapBy = (d, period) => ((d + period / 2) % period + period) % period - period / 2;
  var wrapDeg = (d) => wrapBy(d, 360);
  var easeOutCubic = (k) => 1 - (1 - k) ** 3;
  var easeInOut = (t) => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  var stamp = (ms) => {
    const d = new Date(ms);
    const h = d.getHours();
    return `${d.toLocaleString("en-US", { month: "short" })} ${d.getDate()} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
  };

  // src/phylomorph/terrain/sky/celestial.ts
  var PERSEUS = [48 * Math.PI / 180, 58 * Math.PI / 180];
  var GEMINI = [112 * Math.PI / 180, 33 * Math.PI / 180];
  var CORE_FALLOFF = 900;
  var CORE_GAIN = 2.2;
  var DEFAULT_SUN_DISC = 2 * Math.sqrt(Math.log(CORE_GAIN) / CORE_FALLOFF) * 180 / Math.PI;

  // src/phylomorph/terrain/sky/clouds.ts
  var CLOUD_GENERA = {
    cirrus: { label: "Cirrus", alias: "Mare's tail", abbr: "Ci", level: "high", form: "filament", opacity: 0.15 },
    cirrostratus: { label: "Cirrostratus", alias: "Veil cloud", abbr: "Cs", level: "high", form: "stratiform", opacity: 0.45 },
    cirrocumulus: { label: "Cirrocumulus", alias: "Mackerel sky", abbr: "Cc", level: "high", form: "granular", opacity: 0.25 },
    altostratus: { label: "Altostratus", alias: "Grey veil", abbr: "As", level: "mid", form: "stratiform", opacity: 0.9 },
    altocumulus: { label: "Altocumulus", alias: "Sheep cloud", abbr: "Ac", level: "mid", form: "granular", opacity: 0.45 },
    nimbostratus: { label: "Nimbostratus", alias: "Rain cloud", abbr: "Ns", level: "mid", form: "stratiform", opacity: 1 },
    stratus: { label: "Stratus", alias: "Fog cloud", abbr: "St", level: "low", form: "stratiform", opacity: 0.95 },
    stratocumulus: { label: "Stratocumulus", alias: "Roll cloud", abbr: "Sc", level: "low", form: "granular", opacity: 0.75 },
    cumulus: { label: "Cumulus", alias: "Cotton cloud", abbr: "Cu", level: "low", form: "convective", opacity: 0.4 },
    cumulonimbus: { label: "Cumulonimbus", alias: "Thunderhead", abbr: "Cb", level: "low", form: "convective", opacity: 0.28 }
  };
  var CLOUD_GENERA_IDS = Object.keys(CLOUD_GENERA);

  // src/phylomorph/terrain/sky/weather.ts
  var WEATHER_PRESETS = {
    clear: { label: "Clear", cloudCover: 0, windSpeed: 2, visibility: 45 },
    fair: { label: "Fair", cloudCover: 0.22, windSpeed: 3, visibility: 35 },
    summer: { label: "Summer sky", cloudCover: 0.38, windSpeed: 3, visibility: 25, convection: 0.7 },
    dappled: { label: "Dappled", clouds: { altocumulus: 1, altostratus: 0.2 }, features: { lenticular: 0.8 }, windSpeed: 4, visibility: 25 },
    overcast: { label: "Overcast", cloudCover: 0.82, windSpeed: 5, visibility: 15 },
    fog: { label: "Fog", cloudCover: 0.75, windSpeed: 1, visibility: 0.6 },
    rain: { label: "Rain", cloudCover: 0.95, windSpeed: 7, visibility: 8, precipitation: 8, thunder: 0.08 },
    thunderstorm: { label: "Thunderstorm", cloudCover: 0.97, windSpeed: 12, visibility: 5, precipitation: 25, thunder: 1, convection: 0.5 },
    snow: { label: "Snow", cloudCover: 0.9, windSpeed: 3, visibility: 4, precipitation: 3, precipitationType: "snow" },
    typhoon: { label: "Typhoon", cloudCover: 1, windSpeed: 30, visibility: 6, precipitation: 40, thunder: 0.5 }
  };

  // src/phylomorph/terrain/sky/ephemeris.ts
  var RAD = Math.PI / 180;
  var DAY_MS = 864e5;
  var J1970 = 2440588;
  var J2000 = 2451545;
  var OBLIQUITY = 23.4397 * RAD;
  function daysSinceJ2000(date) {
    return date.getTime() / DAY_MS - 0.5 + J1970 - J2000;
  }
  function deltaT(date) {
    const y = Math.min(Math.max(date.getUTCFullYear(), 1950), 2050);
    return y < 2e3 ? 29 + (y - 1950) * 0.68 : 64 + (y - 2e3) * 0.2;
  }
  function centuriesTT(date) {
    return (daysSinceJ2000(date) + deltaT(date) / 86400) / 36525;
  }
  var norm360 = (x) => (x % 360 + 360) % 360;
  var LR_TERMS = [
    [0, 0, 1, 0, 6288774, -20905355],
    [2, 0, -1, 0, 1274027, -3699111],
    [2, 0, 0, 0, 658314, -2955968],
    [0, 0, 2, 0, 213618, -569925],
    [0, 1, 0, 0, -185116, 48888],
    [0, 0, 0, 2, -114332, -3149],
    [2, 0, -2, 0, 58793, 246158],
    [2, -1, -1, 0, 57066, -152138],
    [2, 0, 1, 0, 53322, -170733],
    [2, -1, 0, 0, 45758, -204586],
    [0, 1, -1, 0, -40923, -129620],
    [1, 0, 0, 0, -34720, 108743],
    [0, 1, 1, 0, -30383, 104755],
    [2, 0, 0, -2, 15327, 10321],
    [0, 0, 1, 2, -12528, 0],
    [0, 0, 1, -2, 10980, 79661],
    [4, 0, -1, 0, 10675, -34782],
    [0, 0, 3, 0, 10034, -23210],
    [4, 0, -2, 0, 8548, -21636],
    [2, 1, -1, 0, -7888, 24208],
    [2, 1, 0, 0, -6766, 30824],
    [1, 0, -1, 0, -5163, -8379],
    [1, 1, 0, 0, 4987, -16675],
    [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445],
    [4, 0, 0, 0, 3861, -11650],
    [2, 0, -3, 0, 3665, 14403],
    [0, 1, -2, 0, -2689, -7003],
    [2, 0, -1, 2, -2602, 0],
    [2, -1, -2, 0, 2390, 10056],
    [1, 0, 1, 0, -2348, 6322],
    [2, -2, 0, 0, 2236, -9884],
    [0, 1, 2, 0, -2120, 5751],
    [0, 2, 0, 0, -2069, 0],
    [2, -2, -1, 0, 2048, -4950],
    [2, 0, 1, -2, -1773, 4130],
    [2, 0, 0, 2, -1595, 0],
    [4, -1, -1, 0, 1215, -3958],
    [0, 0, 2, 2, -1110, 0],
    [3, 0, -1, 0, -892, 3258],
    [2, 1, 1, 0, -810, 2616],
    [4, -1, -2, 0, 759, -1897],
    [0, 2, -1, 0, -713, -2117],
    [2, 2, -1, 0, -700, 2354],
    [2, 1, -2, 0, 691, 0],
    [2, -1, 0, -2, 596, 0],
    [4, 0, 1, 0, 549, -1423],
    [0, 0, 4, 0, 537, -1117],
    [4, -1, 0, 0, 520, -1571],
    [1, 0, -2, 0, -487, -1739],
    [2, 0, -1, -2, 0, 8752]
  ];
  var B_TERMS = [
    [0, 0, 0, 1, 5128122],
    [0, 0, 1, 1, 280602],
    [0, 0, 1, -1, 277693],
    [2, 0, 0, -1, 173237],
    [2, 0, -1, 1, 55413],
    [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573],
    [0, 0, 2, 1, 17198],
    [2, 0, 1, -1, 9266],
    [0, 0, 2, -1, 8822],
    [2, -1, 0, -1, 8216],
    [2, 0, -2, -1, 4324],
    [2, 0, 1, 1, 4200],
    [2, 1, 0, -1, -3359],
    [2, -1, -1, 1, 2463],
    [2, -1, 0, 1, 2211],
    [2, -1, -1, -1, 2065],
    [0, 1, -1, -1, -1870],
    [4, 0, -1, -1, 1828],
    [0, 1, 0, 1, -1794],
    [0, 0, 0, 3, -1749],
    [0, 1, -1, 1, -1565],
    [1, 0, 0, 1, -1491],
    [0, 1, 1, 1, -1475],
    [0, 1, 1, -1, -1410],
    [0, 1, 0, -1, -1344],
    [1, 0, 0, -1, -1335],
    [0, 0, 3, 1, 1107],
    [4, 0, 0, -1, 1021],
    [4, 0, -1, 1, 833]
  ];
  function lunarEcliptic(date) {
    const T = centuriesTT(date);
    const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    const Lp = RAD * norm360(218.3164477 + 481267.88123421 * T - 15786e-7 * T2 + T3 / 538841 - T4 / 65194e3);
    const D = RAD * norm360(297.8501921 + 445267.1114034 * T - 18819e-7 * T2 + T3 / 545868 - T4 / 113065e3);
    const M = RAD * norm360(357.5291092 + 35999.0502909 * T - 1536e-7 * T2 + T3 / 2449e4);
    const Mp = RAD * norm360(134.9633964 + 477198.8675055 * T + 87414e-7 * T2 + T3 / 69699 - T4 / 14712e3);
    const F = RAD * norm360(93.272095 + 483202.0175233 * T - 36539e-7 * T2 - T3 / 3526e3 + T4 / 86331e4);
    const A1 = RAD * norm360(119.75 + 131.849 * T);
    const A2 = RAD * norm360(53.09 + 479264.29 * T);
    const A3 = RAD * norm360(313.45 + 481266.484 * T);
    const E = 1 - 2516e-6 * T - 74e-7 * T2;
    const eFactor = (m) => m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
    let sl = 0, sr = 0, sb = 0;
    for (const [d, m, mp, f2, l, r] of LR_TERMS) {
      const arg = d * D + m * M + mp * Mp + f2 * F;
      const e = eFactor(m);
      sl += l * e * Math.sin(arg);
      sr += r * e * Math.cos(arg);
    }
    for (const [d, m, mp, f2, b] of B_TERMS) {
      sb += b * eFactor(m) * Math.sin(d * D + m * M + mp * Mp + f2 * F);
    }
    sl += 3958 * Math.sin(A1) + 1962 * Math.sin(Lp - F) + 318 * Math.sin(A2);
    sb += -2235 * Math.sin(Lp) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F) + 127 * Math.sin(Lp - Mp) - 115 * Math.sin(Lp + Mp);
    return {
      longitude: RAD * norm360(Lp / RAD + sl / 1e6),
      latitude: RAD * (sb / 1e6),
      distance: 385000.56 + sr / 1e3
    };
  }
  function solarEcliptic(date) {
    const T = centuriesTT(date);
    const L0 = 280.46646 + 36000.76983 * T + 3032e-7 * T * T;
    const M = RAD * norm360(357.52911 + 35999.05029 * T - 1537e-7 * T * T);
    const C2 = (1.914602 - 4817e-6 * T - 14e-6 * T * T) * Math.sin(M) + (0.019993 - 101e-6 * T) * Math.sin(2 * M) + 289e-6 * Math.sin(3 * M);
    const e = 0.016708634 - 42037e-9 * T;
    const R = 1.000001018 * (1 - e * e) / (1 + e * Math.cos(M + RAD * C2));
    return { longitude: RAD * norm360(L0 + C2 - 5691611e-9 / R), distance: R };
  }
  function obliquityOfDate(date) {
    return RAD * (23.4392911 - 0.0130042 * centuriesTT(date));
  }
  function lunarEclipse(date) {
    const moon = lunarEcliptic(date);
    const sun = solarEcliptic(date);
    const cosSigma = Math.cos(moon.latitude) * Math.cos(moon.longitude - sun.longitude - Math.PI);
    const sigma = Math.acos(Math.min(Math.max(cosSigma, -1), 1)) / RAD;
    const parallax = Math.asin(6378.14 / moon.distance) / RAD;
    const sunRadius = 0.266563 / sun.distance;
    const sunParallax = 244e-5 / sun.distance;
    const moonRadius = 0.272481 * parallax;
    const umbraR = 1.02 * (0.99834 * parallax - sunRadius + sunParallax);
    const penumbraR = 1.02 * (0.99834 * parallax + sunRadius + sunParallax);
    return {
      umbra: discCovered(moonRadius, umbraR, sigma),
      penumbra: discCovered(moonRadius, penumbraR, sigma),
      magnitude: (umbraR + moonRadius - sigma) / (2 * moonRadius)
    };
  }
  function discCovered(r, R, d) {
    if (d >= r + R) return 0;
    if (d <= R - r) return 1;
    if (d <= r - R) return R * R / (r * r);
    const acos = (x) => Math.acos(Math.min(Math.max(x, -1), 1));
    const a = acos((d * d + r * r - R * R) / (2 * d * r));
    const b = acos((d * d + R * R - r * r) / (2 * d * R));
    const lens = r * r * a + R * R * b - 0.5 * Math.sqrt(Math.max((-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R), 0));
    return Math.min(Math.max(lens / (Math.PI * r * r), 0), 1);
  }

  // src/phylomorph/terrain/when.ts
  var RAD2 = Math.PI / 180;
  var DAY = 864e5;
  var DEFAULT_DATE = "2026-03-21";
  function dayNumber(iso) {
    const m = /^([+-]?\d{4,6})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    const d = /* @__PURE__ */ new Date(0);
    d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const n = d.getTime() / DAY;
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  function isoOf(day) {
    const d = new Date(Math.round(day) * DAY);
    const y = d.getUTCFullYear();
    const yy = y >= 0 && y <= 9999 ? String(y).padStart(4, "0") : `${y < 0 ? "-" : "+"}${String(Math.abs(y)).padStart(6, "0")}`;
    return `${yy}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  }
  var sane = (date, lat) => ({
    date: typeof date === "string" && dayNumber(date) !== null ? date : DEFAULT_DATE,
    lat: Math.min(90, Math.max(-90, Number.isFinite(Number(lat)) ? Number(lat) : 40))
  });
  function horizonRows(lst, lat) {
    const c = Math.cos(lst);
    const s = Math.sin(lst);
    const cp = Math.cos(lat);
    const sp = Math.sin(lat);
    return [-s, c, 0, cp * c, cp * s, sp, -sp * c, -sp * s, cp];
  }
  function precession(t) {
    const AS = RAD2 / 3600;
    const zeta = (2306.2181 * t + 0.30188 * t * t + 0.017998 * t ** 3) * AS;
    const z = (2306.2181 * t + 1.09468 * t * t + 0.018203 * t ** 3) * AS;
    const th = (2004.3109 * t - 0.42665 * t * t - 0.041833 * t ** 3) * AS;
    const [cz, sz, cZ, sZ, ct, st] = [
      Math.cos(zeta),
      Math.sin(zeta),
      Math.cos(z),
      Math.sin(z),
      Math.cos(th),
      Math.sin(th)
    ];
    return [
      cz * ct * cZ - sz * sZ,
      -sz * ct * cZ - cz * sZ,
      -st * cZ,
      cz * ct * sZ + sz * cZ,
      -sz * ct * sZ + cz * cZ,
      -st * sZ,
      cz * st,
      -sz * st,
      ct
    ];
  }
  var mul = (a, b) => [0, 1, 2].flatMap(
    (i) => [0, 1, 2].map(
      (j) => (a[3 * i] ?? 0) * (b[j] ?? 0) + (a[3 * i + 1] ?? 0) * (b[3 + j] ?? 0) + (a[3 * i + 2] ?? 0) * (b[6 + j] ?? 0)
    )
  );
  var MOON_RADIUS_KM = 1737.4;
  function heaven(date, hours, lat) {
    const day = dayNumber(date) ?? dayNumber(DEFAULT_DATE);
    const when2 = new Date((day + hours / 24) * DAY);
    const d = day + hours / 24 - 10957.5;
    const T = d / 36525;
    const lst = (280.46061837 + 360.98564736629 * d + 387933e-9 * T * T) * RAD2;
    const H = horizonRows(lst, lat * RAD2);
    const eps = obliquityOfDate(when2);
    const place4 = (ra, dec) => {
      const v = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
      const row2 = (i) => (H[3 * i] ?? 0) * (v[0] ?? 0) + (H[3 * i + 1] ?? 0) * (v[1] ?? 0) + (H[3 * i + 2] ?? 0) * (v[2] ?? 0);
      return {
        elevation: Math.asin(Math.min(1, Math.max(-1, row2(1)))),
        bearing: (Math.atan2(row2(0), row2(2)) / RAD2 + 360) % 360,
        v: [row2(0), row2(1), row2(2)]
      };
    };
    const sl = solarEcliptic(when2).longitude;
    const sun = place4(Math.atan2(Math.cos(eps) * Math.sin(sl), Math.cos(sl)), Math.asin(Math.sin(eps) * Math.sin(sl)));
    const { longitude: ml, latitude: mb, distance: md } = lunarEcliptic(when2);
    const moon = place4(
      Math.atan2(Math.sin(ml) * Math.cos(eps) - Math.tan(mb) * Math.sin(eps), Math.cos(ml)),
      Math.asin(Math.sin(mb) * Math.cos(eps) + Math.cos(mb) * Math.sin(eps) * Math.sin(ml))
    );
    const pole = place4(-Math.PI / 2, Math.PI / 2 - eps).v;
    const cosE = sun.v[0] * moon.v[0] + sun.v[1] * moon.v[1] + sun.v[2] * moon.v[2];
    return {
      sun,
      moon: {
        elevation: moon.elevation,
        bearing: moon.bearing,
        phase: (1 - cosE) / 2,
        age: ((ml - sl) / (2 * Math.PI) % 1 + 1) % 1,
        // 0 new, 0.25 first quarter, 0.5 full
        eclipse: lunarEclipse(when2).umbra,
        radius: Math.asin(MOON_RADIUS_KM / md),
        pole
      },
      stars: mul(H, precession(T))
    };
  }

  // src/phylomorph/terrain/skystate.ts
  var INFINITY = "infinity";
  function extinctionOf(v) {
    if (v === void 0 || v === INFINITY) return 0;
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return 3.912 / (v * 1e3);
    throw new Error(`the visibility (${JSON.stringify(v)}) is not a number of km above 0 or the word ${INFINITY}`);
  }
  var WEATHER_PRESETS2 = {
    ...WEATHER_PRESETS,
    clear: { ...WEATHER_PRESETS.clear, visibility: INFINITY }
  };

  // src/phylomorph/terrain/config.ts
  var DEFAULT_VISIBILITY = 16;
  function toConfig(raw) {
    const notes2 = [];
    const c = migrateConfig(raw, notes2);
    if (!Array.isArray(c.land)) notes2.push("the config has no land (a list of steps), so the land is flat");
    const land = Array.isArray(c.land) ? c.land : [];
    if (c.sky !== void 0 && (c.sky === null || typeof c.sky !== "object" || Array.isArray(c.sky)))
      notes2.push(`the sky (${JSON.stringify(c.sky)}) is not an object of weather and celestial: the sky is the default`);
    let sky = c.sky !== null && typeof c.sky === "object" && !Array.isArray(c.sky) ? c.sky : void 0;
    if (sky?.magnification !== void 0) {
      const m = sky.magnification;
      const own = m !== null && typeof m === "object" && !Array.isArray(m) ? m : {};
      if (own !== m)
        notes2.push(
          `the sky's magnification (${JSON.stringify(m)}) is not an object of sun and moon: both are the default`
        );
      const kept = {};
      for (const k of ["sun", "moon"]) {
        const v2 = own[k];
        if (v2 === void 0) continue;
        if (typeof v2 === "number" && Number.isFinite(v2) && v2 >= 1) kept[k] = v2;
        else notes2.push(`the sky's ${k} magnification (${JSON.stringify(v2)}) is not a number from 1: the default`);
      }
      sky = { ...sky, magnification: kept };
    }
    const weather = sky?.weather;
    if (weather !== null && typeof weather === "object" && !Array.isArray(weather) && "visibility" in weather) {
      const v2 = weather["visibility"];
      try {
        extinctionOf(v2);
      } catch (e) {
        notes2.push(`${e.message}: the weather sees forever`);
        const rest = { ...weather };
        delete rest["visibility"];
        sky = { ...sky, weather: rest };
      }
    }
    const journey = Number(c.journey);
    if (c.journey !== void 0 && !Number.isFinite(journey))
      notes2.push(`the journey (${JSON.stringify(c.journey)}) is not a number: back home (0)`);
    const flow = Number(c.flow ?? 0);
    if (c.flow !== void 0 && !(Number.isFinite(flow) && flow >= 0))
      notes2.push(`the flow (${JSON.stringify(c.flow)}) is not a number of m3/s from 0: no flow (0)`);
    const surge = Number(c.surge ?? 0);
    if (c.surge !== void 0 && !(Number.isFinite(surge) && surge >= 0 && surge <= 1))
      notes2.push(`the surge (${JSON.stringify(c.surge)}) is not a number from 0 to 1: no surge (0)`);
    const visibility = Number(c.visibility ?? DEFAULT_VISIBILITY);
    const visible = Number.isFinite(visibility) && visibility >= 0.2 && visibility <= 30;
    if (c.visibility !== void 0 && !visible)
      notes2.push(
        `the water's visibility (${JSON.stringify(c.visibility)}) is not a number of metres from 0.2 to 30: used ${DEFAULT_VISIBILITY}`
      );
    const seed = Math.max(0, Math.floor(Number(c.seed ?? 0)) || 0);
    if (c.seed !== void 0 && seed !== c.seed)
      notes2.push(`the seed (${JSON.stringify(c.seed)}) is not a whole number from 0: used ${seed}`);
    const w = c.when ?? {};
    const where = sane(w.date, w.lat);
    if (w.date !== void 0 && where.date !== w.date)
      notes2.push(`the date (${JSON.stringify(w.date)}) is not a date (YYYY-MM-DD): used ${where.date}`);
    if (w.lat !== void 0 && where.lat !== Number(w.lat))
      notes2.push(`the latitude (${JSON.stringify(w.lat)}) is not a number from -90 to 90: used ${where.lat}`);
    const v = c.view ?? {};
    return {
      config: {
        land,
        sea: c.sea ?? 0,
        flow: Number.isFinite(flow) && flow >= 0 ? flow : 0,
        surge: Number.isFinite(surge) && surge >= 0 && surge <= 1 ? surge : 0,
        visibility: visible ? visibility : DEFAULT_VISIBILITY,
        place: c.place ?? { distance: 0, angle: 0 },
        sky,
        time: w.time ?? 17.5,
        // the first terrain page's default time of day
        seed,
        ...where,
        journey: Number.isFinite(journey) ? (journey % 360 + 360) % 360 : 0,
        ...c.water === void 0 ? {} : { water: c.water },
        ...c.mirror === void 0 ? {} : { mirror: c.mirror },
        ...c.swell === void 0 ? {} : { swell: c.swell },
        ...c.inflow === void 0 ? {} : { inflow: c.inflow },
        ...c.outflow === void 0 ? {} : { outflow: c.outflow },
        ...c.orbit === void 0 ? {} : { orbit: c.orbit }
      },
      view: { yaw: v.yaw ?? 0, pitch: v.pitch ?? 0, ...v.zoom === void 0 ? {} : { zoom: v.zoom } },
      notes: notes2
    };
  }

  // src/phylomorph/terrain/address.ts
  function readAddress(hash, fallback2) {
    const early = [];
    const m = /^#c=(.*)$/.exec(hash);
    let c = null;
    if (m?.[1]) {
      try {
        c = JSON.parse(decodeURIComponent(m[1]));
      } catch (e) {
        early.push(`the address's config could not be read, so the page starts from the default: ${e}`);
      }
    }
    if (c && (c["base"] || c["steps"])) {
      early.push(
        "the address holds a config in the earlier language, which this page cannot read: it starts from the default"
      );
      c = null;
    }
    const r = toConfig(c ?? fallback2);
    return { ...r, notes: [...early, ...r.notes] };
  }

  // src/phylomorph/terrain/ui.ts
  var clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  function el(tag, cls = "", text = "") {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  var COPY_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
  var DONE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function copyButton(cls = "ico") {
    const b = el("button", cls);
    b.type = "button";
    b.setAttribute("aria-label", "copy report");
    b.title = "Copy report";
    b.innerHTML = COPY_ICON;
    return b;
  }
  function sized(cv) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return null;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const c = cv.getContext("2d");
    if (!c) return null;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  function clock(h) {
    const m = Math.round((h % 24 + 24) % 24 * 60) % 1440;
    const hr = Math.floor(m / 60) % 12 || 12;
    return `${hr}${m % 60 ? `:${String(m % 60).padStart(2, "0")}` : ""} ${m < 720 ? "am" : "pm"}`;
  }
  function clockWords(h) {
    const m = Math.round((h % 24 + 24) % 24 * 60) % 1440;
    return m === 0 ? "midnight" : m === 720 ? "noon" : clock(h);
  }
  function row(label, ...ctl) {
    const r = el("div", "row");
    if (label) r.append(el("span", "lab", label));
    const c = el("div", "ctl");
    c.append(...ctl);
    r.append(c);
    if (!label) r.classList.add("bare");
    return r;
  }
  function chip(text, run) {
    const b = el("button", "btn chip", text);
    b.type = "button";
    b.onclick = run;
    return b;
  }
  var lit = (b, on) => {
    b.classList.toggle("on", on);
  };
  function slider(o) {
    const to = o.to ?? ((p) => p);
    const from = o.from ?? ((v) => v);
    const ins = (Array.isArray(o.value) ? o.value : [o.value]).map(() => {
      const i = el("input");
      i.type = "range";
      i.min = String(o.min);
      i.max = String(o.max);
      i.step = String(o.step);
      i.setAttribute("aria-label", o.label);
      return i;
    });
    const paint = () => {
      for (const i of ins) i.style.setProperty("--p", `${(Number(i.value) - o.min) / (o.max - o.min) * 100}%`);
    };
    const write = (v) => {
      [v].flat().forEach((x, n) => {
        const i = ins[n];
        if (i) i.value = String(from(x));
      });
      paint();
    };
    for (const i of ins)
      i.oninput = () => {
        paint();
        o.input(ins.map((j) => to(Number(j.value))));
      };
    write(o.value);
    return { inputs: ins, write };
  }
  var GOLD = "#f2c46d";
  function needle(c, w, h) {
    const x = w / 2;
    c.save();
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.shadowColor = "rgba(0,0,0,.45)";
    c.shadowBlur = 2;
    c.fillStyle = GOLD;
    c.fillRect(x - 1, 0, 2, h);
    c.beginPath();
    c.moveTo(x - 5, 0);
    c.lineTo(x + 5, 0);
    c.lineTo(x, 7);
    c.fill();
    c.restore();
  }

  // src/phylomorph/terrain/instrument.ts
  function sliderCanvas(label, min, max, id = "") {
    const cv = el("canvas");
    if (id) cv.id = id;
    cv.tabIndex = 0;
    cv.setAttribute("role", "slider");
    cv.setAttribute("aria-label", label);
    cv.setAttribute("aria-valuemin", String(min));
    cv.setAttribute("aria-valuemax", String(max));
    return cv;
  }
  var dragSpeed = (prev, dx, perUnit, dt) => 0.7 * prev + 0.3 * (-dx / perUnit / Math.max(1, dt));
  function glide(speed, tau, min, step, maxDt = Number.POSITIVE_INFINITY) {
    let id = 0;
    let t = performance.now();
    let v = speed;
    const go = (now) => {
      const dt = Math.min(maxDt, now - t);
      t = now;
      step(v * dt);
      v *= Math.exp(-dt / tau);
      if (Math.abs(v) > min) id = requestAnimationFrame(go);
    };
    id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
  }
  function tween(ms, ease, step) {
    const t0 = performance.now();
    let id = 0;
    const go = (now) => {
      const k = clamp((now - t0) / ms, 0, 1);
      step(ease(k));
      if (k < 1) id = requestAnimationFrame(go);
    };
    id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
  }
  var wheelBy = (e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  var onWheel = (cv, run) => cv.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      run(e);
    },
    { passive: false }
  );
  var onKeys = (cv, run) => cv.addEventListener("keydown", (e) => {
    if (!run(e)) return;
    e.preventDefault();
    e.stopPropagation();
  });
  function repainted(cv, key, paint) {
    let last = "";
    const update = (force = false) => {
      const k = `${cv.clientWidth}x${cv.clientHeight}@${window.devicePixelRatio}|${key()}`;
      if (!force && k === last) return;
      last = k;
      paint();
    };
    new ResizeObserver(() => update(true)).observe(cv);
    return () => update();
  }

  // src/phylomorph/terrain/log.ts
  var KEY = "terrain-log";
  var MAX = 100;
  var BYTES = 65536;
  var log = [];
  var previous = [];
  try {
    previous = JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch (e) {
    const now = Date.now();
    log.push({ t: now, last: now, n: 1, lv: "note", msg: `the last session's messages could not be read: ${e}` });
  }
  var problems = [];
  var listeners = [];
  var onProblem = (f) => {
    listeners.push(f);
  };
  function record(lv, text, stack) {
    const count = lv === "err";
    const msg = text.slice(0, 300);
    const now = Date.now();
    const same3 = log.find((e) => e.lv === lv && e.msg === msg);
    if (same3) {
      if (!count) return false;
      same3.n++;
      same3.last = now;
      log.splice(log.indexOf(same3), 1);
      log.push(same3);
    } else log.push({ t: now, last: now, n: 1, lv, msg, ...stack ? { stack: stack.slice(0, 1500) } : {} });
    let bytes = JSON.stringify(log).length;
    while (log.length > MAX || bytes > BYTES) {
      const i = Math.max(
        0,
        log.findIndex((e) => e.lv === "note")
      );
      bytes -= JSON.stringify(log[i]).length;
      log.splice(i, 1);
    }
    save();
    for (const f of listeners) f();
    return !same3;
  }
  var unsaved = false;
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(log));
    } catch (e) {
      if (unsaved) return;
      unsaved = true;
      const now = Date.now();
      log.push({
        t: now,
        last: now,
        n: 1,
        lv: "note",
        msg: `messages cannot be kept on this device past a reload: ${e}`
      });
    }
  }
  save();
  function recordError(text, stack) {
    if (!problems.includes(text)) problems.push(text);
    return record("err", text, stack);
  }
  var note = (text) => {
    record("note", text);
  };
  var span = (e) => {
    const a = stamp(e.t);
    if (e.n < 2) return a;
    const b = stamp(e.last);
    const [am, ad] = a.split(" ");
    const [bm, bd, bt] = b.split(" ");
    return am === bm && ad === bd ? `${a}\u2013${bt}` : `${a} \u2013 ${b}`;
  };
  var line = (e) => `${span(e)} ${e.lv === "err" ? "error" : "note"}: ${e.msg}${e.n > 1 ? ` \xD7${e.n}` : ""}${e.stack ? `
${e.stack}` : ""}`;

  // src/phylomorph/terrain/notice.ts
  var WARN = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';
  var HINT_MS = 8e3;
  var toast = null;
  var list = null;
  var lines = [];
  var latest = 0;
  var timer = 0;
  var waiting = [];
  var copier = null;
  function onCopy(f) {
    copier = f;
  }
  function buttons(into, line2, items) {
    into.replaceChildren();
    for (const [word, run] of items) {
      const b = el("button", "btn", word);
      b.type = "button";
      b.onclick = () => {
        run();
        if (line2.variant === "question") withdraw(line2);
      };
      into.append(b);
    }
  }
  function close() {
    clearTimeout(timer);
    for (const l of lines) l.gone = true;
    lines = [];
    toast?.remove();
    toast = null;
    list = null;
  }
  function schedule() {
    clearTimeout(timer);
    if (!lines.length) {
      close();
      return;
    }
    if (lines.some((l) => l.ms === 0)) return;
    const end = latest + Math.max(...lines.map((l) => l.ms));
    timer = window.setTimeout(close, Math.max(0, end - Date.now()));
  }
  function build(stack) {
    toast = el("div", "toast glass");
    const head = el("div", "toasthead");
    const copy = copyButton("ico");
    copy.onclick = () => {
      const words = lines.map((l) => `${l.variant}: ${l.text}${l.n > 1 ? ` (+${l.n - 1})` : ""}`).join("\n");
      if (copier) void copier(copy, words);
      else {
        const report = `${words}

address: ${location.href}
browser: ${navigator.userAgent}
when: ${(/* @__PURE__ */ new Date()).toISOString()}`;
        navigator.clipboard.writeText(report).then(
          () => {
            copy.innerHTML = DONE_ICON;
            window.setTimeout(() => copy.innerHTML = COPY_ICON, 1500);
          },
          (e) => recordError(
            `the notice could not be copied (no settings sheet yet, and the clipboard refused): ${String(e)}`
          )
        );
      }
    };
    const x = el("button", "ico", "\xD7");
    x.type = "button";
    x.setAttribute("aria-label", "dismiss");
    x.onclick = close;
    head.append(copy, x);
    list = el("div", "lines");
    toast.append(head, list);
    stack.append(toast);
  }
  function notice(variant, text, o = {}) {
    if (variant === "error") recordError(text, o.stack);
    else note(text);
    const same3 = lines.find((l) => l.variant === variant && l.text === text);
    const ms = variant === "error" ? 0 : o.ms ?? (variant === "hint" ? HINT_MS : 0);
    const line2 = same3 ?? { variant, text, ms, n: 1, gone: false };
    if (typeof document === "undefined") return line2;
    if (!document.body) {
      if (!waiting.length) addEventListener("DOMContentLoaded", flush, { once: true });
      waiting.push([line2, o]);
      return line2;
    }
    show(line2, o);
    return line2;
  }
  var flush = () => {
    const w = waiting;
    waiting = [];
    for (const [l, o] of w) if (!l.gone) show(l, o);
  };
  function show(line2, o) {
    let stack = document.getElementById("notices");
    if (!stack) {
      stack = el("div");
      stack.id = "notices";
      document.body.append(stack);
    }
    if (!toast || !list) build(stack);
    if (!list) return;
    latest = Date.now();
    const items = o.buttons ?? [];
    if (lines.includes(line2)) {
      line2.n++;
      if (line2.more) {
        line2.more.textContent = `+${line2.n - 1}`;
        line2.more.title = `${line2.n - 1} more: see Messages`;
      }
      if (line2.row) buttons(line2.row, line2, items);
      schedule();
      return;
    }
    const box = el("div", line2.variant === "error" ? "notice error" : `notice ${line2.variant}`);
    box.setAttribute("role", line2.variant === "error" ? "alert" : "status");
    const more2 = el("span", "more");
    const row2 = el("span", "row");
    buttons(row2, line2, items);
    if (line2.variant === "error") {
      const icon = el("span", "warn");
      icon.innerHTML = WARN;
      box.append(icon);
    }
    box.append(el("span", "tx", line2.text), more2, row2);
    line2.box = box;
    line2.more = more2;
    line2.row = row2;
    list.prepend(box);
    lines.unshift(line2);
    list.scrollTop = 0;
    schedule();
  }
  function withdraw(h) {
    const line2 = h;
    if (line2.gone || !lines.includes(line2)) return;
    line2.gone = true;
    line2.box?.remove();
    lines = lines.filter((l) => l !== line2);
    schedule();
  }

  // src/phylomorph/terrain/problems.ts
  function problem(text, stack) {
    notice("error", text, { stack, buttons: [] });
  }
  function fatal(text) {
    notice("error", text, { buttons: [["Reload", () => location.reload()]] });
  }
  function complete(gl, name) {
    const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (s !== gl.FRAMEBUFFER_COMPLETE) problem(`framebuffer ${name} incomplete (0x${s.toString(16)})`);
  }
  function install() {
    addEventListener(
      "error",
      (e) => problem(
        `${e.message.replace(/^Uncaught (Error: )?/, "")} (${(e.filename ?? "").split("/").pop()}:${e.lineno})`,
        e.error instanceof Error ? e.error.stack : void 0
      )
    );
    addEventListener(
      "unhandledrejection",
      (e) => problem(
        e.reason instanceof Error ? e.reason.message : String(e.reason),
        e.reason instanceof Error ? e.reason.stack : void 0
      )
    );
    let inConsole = false;
    for (const k of ["error", "warn"]) {
      const was = console[k].bind(console);
      console[k] = (...a) => {
        was(...a);
        if (inConsole) return;
        inConsole = true;
        try {
          const text = a.map((x) => x instanceof Error ? x.message : String(x)).join(" ");
          if (k === "error") problem(`console: ${text}`, a.find((x) => x instanceof Error)?.stack);
          else note(`console warning: ${text}`);
        } finally {
          inConsole = false;
        }
      };
    }
    addEventListener(
      "error",
      (e) => {
        const t = e.target;
        if (t instanceof Element)
          problem(`could not load <${t.localName}> ${t.getAttribute("src") ?? t.getAttribute("href") ?? ""}`);
      },
      true
    );
    try {
      new PerformanceObserver((list2) => {
        for (const e of list2.getEntries())
          if (e.duration > 100)
            note(`a task blocked the page for over 100 ms (first seen: ${Math.round(e.duration)} ms)`);
      }).observe({ entryTypes: ["longtask"] });
    } catch (e) {
      note(`long tasks cannot be watched in this browser: ${e}`);
    }
  }

  // src/phylomorph/terrain/theme.ts
  var CHOICES = ["system", "light", "dark"];
  var KEY2 = "terrain.theme";
  var query = matchMedia("(prefers-color-scheme: light)");
  var stored = () => {
    try {
      const s = localStorage.getItem(KEY2);
      return CHOICES.find((c) => c === s) ?? "system";
    } catch (e) {
      note(`the saved theme could not be read: ${e}; following the device instead`);
      return "system";
    }
  };
  var choice2 = stored();
  var theme = () => document.documentElement.dataset["theme"] ?? "dark";
  var apply = () => {
    document.documentElement.dataset["theme"] = choice2 === "system" ? query.matches ? "light" : "dark" : choice2;
  };
  apply();
  query.addEventListener("change", apply);
  var choiceOf = () => choice2;
  function setTheme(c) {
    choice2 = c;
    apply();
    try {
      localStorage.setItem(KEY2, c);
    } catch (e) {
      note(`the theme could not be saved, so it lasts only until the page is closed: ${e}`);
    }
  }
  var ink = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // src/phylomorph/terrain/compass.ts
  function createCompass(src) {
    const cv = sliderCanvas("compass: arrows turn, S faces the sun, M the moon", 0, 360, "compass");
    document.body.append(cv);
    let hit = [];
    let stop = () => {
    };
    const draw = () => {
      const s = sized(cv);
      if (!s) return;
      const { c, w } = s;
      const hd = src.yaw();
      const ppd2 = w / 180;
      const fade = (x) => clamp((Math.min(x, w - x) - 14) / 36, 0, 1);
      c.lineCap = "round";
      c.textAlign = "center";
      c.textBaseline = "middle";
      const fg = ink("--fg");
      const band = ink("--band");
      c.strokeStyle = fg;
      c.fillStyle = fg;
      c.lineWidth = 1.4;
      for (let d = Math.floor((hd - 135) / 45) * 45; d <= hd + 135; d += 45) {
        const x = w / 2 + (d - hd) * ppd2;
        const e = fade(x);
        if (e <= 0) continue;
        const n = (d % 360 + 360) % 360;
        const card = n % 90 === 0;
        c.font = card ? "600 13px system-ui, sans-serif" : "11px system-ui, sans-serif";
        c.globalAlpha = e * (card ? 1 : 0.75);
        c.fillText(["N", "NE", "E", "SE", "S", "SW", "W", "NW"][n / 45] ?? "", x, s.h / 2 + 1);
      }
      c.globalAlpha = 1;
      hit = [];
      for (const m of src.marks()) {
        const a = m.elevation >= 0 ? 1 : m.elevation > -18 ? 0.35 : 0;
        if (!a) continue;
        const dx = wrapDeg(m.bearing - hd);
        const x = clamp(w / 2 + dx * ppd2, 18, w - 18);
        const y = s.h / 2 + 1;
        hit.push({ x, b: hd + dx });
        c.globalAlpha = a;
        c.lineWidth = 2.5;
        c.strokeStyle = band;
        c.beginPath();
        if (m.kind === "sun") {
          c.fillStyle = GOLD;
          c.arc(x, y, 5, 0, 7);
          c.stroke();
          c.fill();
        } else {
          const crescent = (grow, fill) => {
            c.beginPath();
            c.fillStyle = fill;
            c.arc(x, y, 5.5 + grow, 0, 7);
            c.arc(x + 2.8, y - 1.6, 4.6 - grow, 0, 7, true);
            c.fill("evenodd");
          };
          crescent(1.3, band);
          crescent(0, ink("--moon"));
        }
        if (Math.abs(dx * ppd2) > w / 2 - 18) {
          c.shadowBlur = 0;
          c.strokeStyle = fg;
          c.lineWidth = 1.6;
          c.beginPath();
          const k = dx > 0 ? 1 : -1;
          c.moveTo(x + k * 11, y - 4);
          c.lineTo(x + k * 15, y);
          c.lineTo(x + k * 11, y + 4);
          c.stroke();
        }
      }
      c.globalAlpha = 1;
      c.shadowBlur = 0;
      needle(c, w, s.h);
    };
    const paint = () => {
      const deg2 = (src.yaw() % 360 + 360) % 360;
      cv.setAttribute("aria-valuenow", String(Math.round(deg2)));
      cv.setAttribute(
        "aria-valuetext",
        `${Math.round(deg2)} degrees, ${["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][Math.round(deg2 / 45) % 8]}`
      );
      draw();
    };
    const update = repainted(
      cv,
      () => `${theme()}|${src.yaw()}|${src.marks().map((m) => `${m.kind},${m.bearing},${m.elevation}`)}`,
      paint
    );
    const faceTo = (deg2) => {
      stop();
      const from = src.yaw();
      const by = wrapDeg(deg2 - from);
      stop = tween(400, easeOutCubic, (k) => src.turn(from + by * k));
    };
    let drag = null;
    const ppd = () => cv.clientWidth / 180;
    cv.addEventListener("pointerdown", (e) => {
      stop();
      cv.setPointerCapture(e.pointerId);
      const now = performance.now();
      drag = { x: e.clientX, yaw: src.yaw(), t: now, moved: false, last: e.clientX, at: now, speed: 0 };
    });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 5) drag.moved = true;
      const now = performance.now();
      drag.speed = dragSpeed(drag.speed, e.clientX - drag.last, ppd(), now - drag.at);
      drag.last = e.clientX;
      drag.at = now;
      if (drag.moved) src.turn(drag.yaw - dx / ppd());
    });
    cv.addEventListener("pointerup", (e) => {
      const d = drag;
      drag = null;
      if (d?.moved) {
        if (performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-3) return;
        stop = glide(d.speed, 320, 2e-3, (by) => src.turn(src.yaw() + by));
        return;
      }
      if (!d || performance.now() - d.t > 400) return;
      const px = e.clientX - cv.getBoundingClientRect().left;
      let best = null;
      for (const m of hit) if (Math.abs(m.x - px) < 24 && (!best || Math.abs(m.x - px) < Math.abs(best.x - px))) best = m;
      if (best) faceTo(best.b);
    });
    cv.addEventListener("pointercancel", () => {
      drag = null;
    });
    onWheel(cv, (e) => src.turn(src.yaw() + wheelBy(e) * 0.1));
    onKeys(cv, (e) => {
      const by = e.shiftKey ? 15 : 3;
      const kind = e.key === "s" ? "sun" : e.key === "m" ? "moon" : "";
      if (e.key === "ArrowLeft") src.turn(src.yaw() - by);
      else if (e.key === "ArrowRight") src.turn(src.yaw() + by);
      else if (kind) {
        const m = src.marks().find((x) => x.kind === kind);
        if (m) faceTo(m.bearing);
      } else return false;
      return true;
    });
    return { update };
  }

  // src/phylomorph/terrain/picker.ts
  var SLIDE = 240;
  var shut = null;
  var openPresets = (p) => show2(p, true);
  function show2(p, instant) {
    shut?.();
    const root = el("div", "glass picker");
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", p.title);
    const head = el("div", "dhead");
    const x = el("button", "ico", "\xD7");
    x.type = "button";
    x.setAttribute("aria-label", "close");
    head.append(el("h2", "", p.title), x);
    const search = el("input", "search");
    search.type = "search";
    search.placeholder = "Search";
    search.setAttribute("aria-label", "search");
    const tabs = el("div", "tabs");
    const list2 = el("div", "plist");
    root.append(head, ...p.search ? [search] : [], tabs, list2);
    const start2 = p.tabs.findIndex(([, items]) => items.some((i) => i.id === p.current));
    let tab = Math.max(0, start2);
    let query2 = "";
    let seen = null;
    let timer2 = 0;
    let asking = null;
    const preview2 = (it) => {
      if (seen?.id === it.id) return;
      seen = it;
      p.preview(it.id);
      for (const b of list2.children) b.classList.toggle("hi", b.dataset["id"] === it.id);
      const prior = asking;
      asking = notice("question", `Previewing ${it.name}`, {
        buttons: [
          ["Keep", () => end(true)],
          ["Cancel", () => end(false)]
        ]
      });
      if (prior) withdraw(prior);
    };
    const end = (keep) => {
      clearTimeout(timer2);
      shut = null;
      root.inert = true;
      root.classList.add("going");
      setTimeout(() => root.remove(), SLIDE);
      removeEventListener("keydown", key, true);
      if (asking) withdraw(asking);
      if (keep && seen) p.keep(seen.id);
      else if (seen) p.restore();
      p.done?.();
    };
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        end(false);
      }
    };
    addEventListener("keydown", key, true);
    shut = () => end(false);
    x.onclick = () => end(false);
    const fill = () => {
      list2.replaceChildren();
      const q = query2.trim().toLowerCase();
      const items = (p.tabs[tab]?.[1] ?? []).filter((i) => !q || `${i.name} ${i.help}`.toLowerCase().includes(q));
      for (const it of items) {
        const b = el("button", "item");
        b.type = "button";
        b.dataset["id"] = it.id;
        if (it.id === p.current) b.classList.add("cur");
        if (it.id === seen?.id) b.classList.add("hi");
        b.append(el("span", "nm", it.name), el("span", "one", it.help));
        b.onclick = () => {
          clearTimeout(timer2);
          if (!instant) return preview2(it);
          if (it.id !== p.current) {
            p.preview(it.id);
            seen = it;
          }
          end(true);
        };
        b.onpointerenter = (e) => {
          if (e.pointerType !== "mouse" || instant) return;
          clearTimeout(timer2);
          timer2 = window.setTimeout(() => preview2(it), 140);
        };
        list2.append(b);
      }
      if (!items.length) list2.append(el("div", "none", "Nothing matches"));
    };
    const drawTabs = () => {
      tabs.replaceChildren();
      p.tabs.forEach(([name], i) => {
        const b = el("button", "btn chip", name);
        b.type = "button";
        b.classList.toggle("on", i === tab);
        b.onclick = () => {
          tab = i;
          drawTabs();
          fill();
        };
        tabs.append(b);
      });
      tabs.hidden = p.tabs.length < 2;
    };
    search.oninput = () => {
      query2 = search.value;
      fill();
    };
    drawTabs();
    fill();
    document.body.append(root);
    if (p.search) search.focus({ preventScroll: true });
    list2.querySelector(".cur")?.scrollIntoView({ block: "nearest" });
  }
  function presetRow(open, label = "Preset") {
    const btn = el("button", "btn name");
    btn.type = "button";
    btn.onclick = open;
    return {
      row: row(label, btn),
      show: (name) => {
        btn.textContent = name;
      }
    };
  }

  // src/phylomorph/terrain/mark.svg
  var mark_default = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-98 33 1217 1217" role="img" aria-label="Phylomorph">\n  <g transform="translate(0 1280) scale(.1 -.1)">\n    <path\n      style="fill: var(--logo-cream, #f5f1e6);"\n      d="M1819 9733 c-21 -25 -15 -258 11 -423 130 -827 413 -1352 947 -1754 302 -227 596 -350 1192 -497 364 -90 494 -129 659 -200 262 -112 491 -289 652 -505 84 -112 105 -127 134 -98 54 53 -97 679 -265 1104 -49 124 -236 491 -310 608 -191 302 -519 622 -850 827 -249 155 -408 224 -894 390 -607 207 -753 272 -1066 476 -141 93 -182 107 -210 72z"\n    />\n    <path\n      style="fill: var(--logo-green, #b6c98e);"\n      d="M9315 12163 c-435 -377 -732 -546 -1535 -876 -188 -77 -551 -256 -636 -314 -40 -26 -92 -73 -116 -103 -36 -46 -61 -64 -143 -105 -94 -47 -104 -55 -157 -127 -39 -51 -95 -107 -169 -167 -70 -57 -132 -118 -166 -163 -31 -40 -101 -120 -157 -178 -100 -103 -113 -123 -156 -240 -12 -35 -39 -76 -74 -113 -56 -60 -104 -142 -126 -212 -7 -22 -32 -80 -55 -130 -24 -49 -50 -125 -59 -167 -9 -44 -33 -112 -56 -157 -91 -182 -189 -642 -234 -1106 -34 -335 -51 -1247 -25 -1338 22 -80 62 -94 148 -51 52 26 53 28 115 158 75 158 137 252 257 391 237 275 477 439 1069 732 634 313 891 476 1235 783 830 741 1216 1760 1215 3213 0 322 -3 340 -55 345 -26 2 -45 -10 -120 -75z"\n    />\n    <path\n      d="M5532 6567 c-84 -47 -128 -391 -81 -645 136 -748 -418 -1439 -1506 -1875 -172 -69 -464 -174 -605 -217 -526 -161 -928 -306 -1185 -429 -825 -394 -1325 -918 -1420 -1489 -81 -489 388 -1046 1062 -1262 425 -136 1016 -157 1529 -54 532 106 873 241 1729 682 572 296 945 401 1381 389 176 -5 226 -9 317 -31 357 -84 468 -298 200 -386 -451 -149 -396 -517 92 -620 653 -138 1386 281 1314 753 -60 392 -700 793 -1454 912 -484 75 -897 60 -1495 -55 -721 -140 -1186 -74 -1435 202 -166 183 -158 450 21 727 80 123 327 366 509 501 271 201 341 254 454 349 478 400 711 719 818 1119 24 87 26 115 27 282 0 215 -11 274 -96 494 -78 202 -91 279 -84 468 6 149 5 159 -14 178 -23 23 -45 25 -78 7z"\n      style="fill: var(--logo-gold, #d9a64a);"\n    />\n  </g>\n</svg>\n';

  // src/phylomorph/terrain/sourcemap.ts
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function decode(json) {
    let src = 0;
    let line2 = 0;
    let srcCol = 0;
    const lines2 = json.mappings.split(";").map((group) => {
      let col = 0;
      const segs = [];
      for (const part of group.split(",")) {
        const v = [];
        let n = 0;
        let shift = 0;
        for (const c of part) {
          const d = B64.indexOf(c);
          n += (d & 31) << shift;
          if (d & 32) shift += 5;
          else {
            v.push(n & 1 ? -(n >> 1) : n >> 1);
            n = 0;
            shift = 0;
          }
        }
        if (v.length < 4) continue;
        col += v[0];
        src += v[1];
        line2 += v[2];
        srcCol += v[3];
        segs.push([col, src, line2, srcCol]);
      }
      return segs;
    });
    return { sources: json.sources, lines: lines2 };
  }
  var loaded = null;
  var load = () => loaded ??= fetch("main.js.map").then((r) => {
    if (!r.ok) throw new Error(`main.js.map: HTTP ${r.status}`);
    return r.json();
  }).then(decode).catch((e) => {
    note(`the report names bundle lines, not source files: the source map could not be read (${e})`);
    return null;
  });
  var FRAME = /[^\s()"]*main\.js(?:\?[^\s:()"]*)?:(\d+)(?::(\d+))?/g;
  async function resolveStacks(text) {
    if (!text.match(FRAME)) return text;
    const map = await load();
    if (!map) return text;
    return text.replace(FRAME, (whole, l, c) => {
      const col = c ? Number(c) - 1 : 0;
      let at2;
      for (const s of map.lines[Number(l) - 1] ?? []) if (s[0] <= col) at2 = s;
      const file = at2 && map.sources[at2[1]];
      return at2 && file ? `${file.replace(/^(\.\.\/)+/, "")}:${at2[2] + 1}:${at2[3] + 1} (${whole})` : whole;
    });
  }

  // src/phylomorph/terrain/word.svg
  var word_default = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="90 71 3183 676" role="img" aria-label="Phylomorph">\n  <defs>\n    <linearGradient id="t2-word-y" gradientUnits="userSpaceOnUse" x1="0" y1="2700" x2="0" y2="1940">\n      <stop offset="0" style="stop-color: var(--logo-cream, #f5f1e6);" />\n      <stop offset="1" style="stop-color: var(--logo-gold, #d9a64a);" />\n    </linearGradient>\n  </defs>\n  <g transform="translate(0 780) scale(.1 -.1)">\n    <path\n      style="fill: var(--logo-cream, #f5f1e6);"\n      d="M13020 6963 c-8 -3 -76 -33 -150 -66 -167 -74 -398 -163 -550 -211 -128 -41 -157 -57 -169 -89 -20 -53 22 -88 128 -107 90 -17 145 -45 186 -93 74 -86 69 11 72 -1482 4 -1529 -2 -1775 -40 -1877 -45 -124 -105 -179 -241 -222 -91 -30 -136 -63 -136 -103 0 -32 40 -70 81 -78 19 -3 316 -5 661 -3 626 3 626 3 652 27 51 48 26 117 -48 140 -17 5 -56 17 -87 26 -99 30 -192 117 -218 206 -29 98 -32 266 -29 2063 2 1829 2 1829 -26 1852 -26 23 -55 29 -86 17z M30310 6953 c-8 -3 -82 -36 -165 -73 -145 -65 -487 -196 -571 -219 -62 -17 -94 -46 -94 -86 0 -44 26 -62 124 -85 128 -29 189 -80 233 -190 17 -42 18 -132 21 -1587 3 -1683 5 -1613 -54 -1744 -37 -81 -93 -130 -186 -160 -118 -37 -158 -97 -102 -150 26 -24 26 -24 614 -24 588 0 588 0 614 24 52 49 21 105 -75 136 -116 38 -170 82 -211 170 -23 50 -23 50 -26 744 -3 777 -6 737 70 883 89 172 271 278 508 294 317 23 540 -152 613 -482 21 -96 22 -116 22 -734 0 -592 -1 -639 -19 -692 -27 -84 -67 -125 -162 -169 -115 -53 -142 -99 -88 -150 26 -24 26 -24 592 -27 525 -2 570 -1 602 15 74 38 60 107 -27 138 -162 59 -223 107 -268 208 -44 101 -46 135 -49 785 -3 652 -6 709 -52 892 -111 442 -494 683 -989 621 -208 -27 -423 -127 -599 -280 -84 -73 -101 -80 -130 -52 -21 22 -21 22 -26 987 -5 966 -5 966 -33 990 -27 23 -55 29 -87 17z M6805 6931 c-153 -69 -354 -146 -559 -216 -258 -87 -286 -103 -272 -159 8 -33 28 -43 127 -62 149 -28 226 -93 255 -214 15 -66 4 -3073 -12 -3166 -17 -102 -42 -161 -90 -214 -46 -51 -75 -67 -188 -99 -68 -20 -94 -32 -109 -53 -28 -37 -15 -76 33 -101 33 -17 74 -18 662 -15 618 3 627 3 655 24 65 48 35 106 -74 140 -122 39 -186 108 -226 245 -20 71 -21 99 -24 663 -4 633 -2 667 49 803 101 271 441 436 751 364 272 -63 386 -191 454 -511 27 -129 28 -1287 0 -1369 -37 -110 -93 -163 -207 -197 -57 -17 -100 -52 -100 -82 0 -25 40 -61 75 -67 17 -3 283 -7 593 -9 503 -3 566 -2 594 13 72 36 57 106 -29 136 -105 38 -173 76 -206 118 -94 116 -96 128 -102 874 -6 797 -16 880 -122 1084 -101 195 -338 379 -549 424 -354 77 -743 -28 -1042 -283 -83 -70 -115 -83 -140 -58 -16 15 -17 99 -22 984 -3 532 -9 975 -14 985 -20 41 -93 49 -161 18z M3355 6680 c-683 -41 -1328 -218 -1820 -501 -169 -97 -467 -336 -501 -401 -17 -32 -13 -58 9 -58 8 0 90 51 183 113 339 227 686 369 1016 417 148 22 188 21 328 -7 191 -38 293 -155 324 -370 12 -81 14 -312 13 -1348 -3 -1335 -3 -1355 -52 -1497 -35 -102 -134 -179 -280 -219 -108 -29 -137 -50 -133 -97 2 -25 11 -41 31 -56 28 -21 37 -21 637 -24 701 -3 837 3 875 38 58 54 17 102 -116 136 -188 49 -285 146 -322 320 -16 80 -14 2939 3 3021 40 191 282 280 612 224 184 -32 304 -75 431 -157 245 -158 377 -341 455 -633 36 -132 37 -141 37 -316 0 -172 -2 -185 -32 -295 -34 -122 -79 -239 -115 -299 -193 -322 -635 -514 -1023 -445 -105 19 -142 10 -159 -37 -23 -67 17 -105 148 -143 129 -38 247 -49 431 -43 280 11 480 58 690 162 352 175 593 431 703 746 135 385 98 722 -115 1043 -262 395 -730 642 -1348 712 -164 18 -697 27 -910 14z M14990 5303 c-363 -34 -565 -117 -829 -338 -237 -199 -357 -399 -443 -740 -75 -298 -35 -622 114 -924 161 -327 494 -587 873 -683 126 -32 136 -33 335 -33 203 1 206 1 343 37 405 107 758 393 933 755 78 161 134 403 134 578 0 365 -160 738 -420 978 -248 229 -462 326 -805 362 -137 14 -163 15 -235 8z m129 -274 c251 -40 472 -274 595 -629 101 -288 111 -772 21 -1045 -95 -290 -237 -437 -477 -495 -146 -35 -288 -18 -428 53 -210 105 -409 451 -482 834 -21 108 -17 535 5 646 91 453 386 698 766 636z M17375 5286 c-22 -8 -96 -41 -165 -74 -69 -33 -213 -96 -320 -141 -222 -94 -237 -102 -246 -136 -10 -41 18 -71 90 -95 86 -28 148 -83 178 -158 23 -57 23 -57 23 -812 0 -679 -2 -762 -17 -829 -32 -134 -79 -189 -210 -242 -87 -36 -108 -53 -108 -89 0 -41 30 -61 107 -71 78 -10 610 -10 884 -1 206 8 229 15 229 73 0 37 -29 62 -101 89 -68 26 -142 86 -169 140 -38 75 -41 139 -38 855 3 690 3 690 26 746 84 209 300 341 557 341 304 0 505 -186 554 -512 15 -95 24 -1005 13 -1203 -9 -159 -11 -171 -41 -232 -37 -75 -73 -104 -167 -135 -94 -32 -123 -77 -80 -127 24 -28 24 -28 293 -36 376 -12 823 -3 861 17 34 17 45 47 31 83 -9 24 -37 39 -143 78 -74 27 -130 88 -157 172 -20 63 -23 95 -29 418 -11 484 -3 1012 16 1090 78 319 521 489 839 322 138 -73 225 -197 269 -387 25 -105 25 -105 28 -750 3 -703 4 -688 -55 -777 -26 -39 -46 -55 -114 -88 -99 -49 -123 -70 -123 -105 0 -72 51 -78 688 -79 450 -1 477 1 501 47 31 57 -4 100 -108 132 -126 40 -198 131 -222 282 -6 39 -9 300 -7 688 3 675 -1 755 -48 918 -58 200 -180 378 -320 468 -128 82 -261 122 -439 130 -329 17 -555 -69 -848 -320 -115 -99 -134 -101 -209 -18 -255 278 -423 353 -757 339 -248 -11 -419 -79 -648 -259 -134 -105 -153 -95 -163 80 -7 131 -15 155 -61 171 -18 6 -32 11 -33 10 -1 0 -19 -6 -41 -13z M22550 5285 c-454 -63 -890 -415 -1044 -843 -75 -210 -90 -291 -90 -507 0 -195 1 -203 32 -320 97 -357 238 -573 501 -769 246 -183 494 -261 826 -261 187 1 311 24 490 94 229 88 495 301 647 516 162 228 263 580 238 829 -49 501 -238 823 -636 1083 -250 163 -601 228 -964 178z m280 -256 c100 -15 236 -86 320 -166 366 -345 473 -1179 217 -1688 -74 -147 -184 -245 -335 -298 -225 -79 -481 -16 -644 161 -212 228 -343 616 -340 1005 4 416 104 701 303 867 134 111 289 150 479 119z M25806 5289 c-130 -26 -278 -119 -423 -266 -152 -153 -182 -138 -183 88 0 140 -19 179 -85 179 -15 0 -122 -42 -238 -94 -117 -52 -276 -120 -355 -152 -78 -31 -154 -68 -167 -82 -49 -49 -22 -90 77 -118 51 -15 73 -28 113 -68 93 -94 89 -52 93 -896 3 -795 2 -823 -49 -928 -36 -74 -89 -119 -181 -152 -99 -36 -134 -79 -104 -125 31 -47 50 -49 655 -41 601 8 611 9 624 57 13 50 -20 77 -143 114 -111 33 -173 96 -212 214 -21 65 -21 76 -20 721 1 724 -3 678 67 825 74 155 225 269 358 269 85 -1 128 -25 217 -124 93 -103 131 -123 221 -118 212 12 353 300 248 506 -41 79 -109 139 -196 172 -67 26 -236 36 -317 19z M27109 5234 c-134 -66 -341 -160 -453 -204 -147 -59 -164 -134 -41 -185 59 -24 122 -90 142 -149 17 -48 18 -139 17 -1486 -1 -1543 1 -1505 -53 -1615 -57 -116 -150 -186 -277 -210 -120 -23 -166 -66 -130 -120 32 -49 28 -49 760 -47 664 0 690 1 715 20 29 21 36 42 27 78 -8 32 -44 49 -142 67 -141 27 -238 96 -287 205 -26 59 -41 413 -34 782 6 329 12 340 159 288 232 -82 451 -94 692 -40 560 127 944 497 1107 1067 34 120 34 120 34 345 0 225 0 225 -38 365 -62 227 -150 389 -302 553 -190 205 -393 310 -660 342 -282 34 -568 -46 -807 -226 -101 -76 -145 -89 -164 -46 -4 9 -10 65 -13 124 -6 94 -9 110 -31 133 -37 39 -72 33 -221 -41z m1051 -354 c246 -86 420 -271 510 -539 47 -139 60 -218 66 -406 8 -203 -4 -312 -47 -450 -148 -473 -495 -688 -900 -556 -150 49 -263 131 -344 253 -66 100 -77 143 -86 343 -11 214 -4 965 9 1016 38 150 205 304 383 354 86 24 324 15 409 -15z"\n    />\n    <path\n      fill="url(#t2-word-y)"\n      d="M9260 5261 c-134 -7 -166 -18 -177 -60 -3 -13 -2 -36 3 -50 9 -26 18 -31 176 -105 55 -26 90 -51 126 -91 66 -72 85 -108 199 -374 53 -124 125 -291 160 -371 107 -240 251 -585 313 -750 32 -85 85 -222 118 -305 106 -268 107 -301 17 -640 -60 -228 -74 -245 -366 -465 -338 -255 -470 -422 -541 -685 -87 -320 76 -642 407 -808 298 -149 676 -152 1145 -11 132 40 288 105 557 230 545 254 875 382 1198 463 537 135 991 176 1538 141 204 -13 227 -11 213 25 -3 9 -20 22 -38 29 -41 17 -260 50 -428 66 -69 7 -159 16 -200 20 -451 52 -1127 -64 -1935 -330 -590 -195 -790 -240 -1060 -240 -240 0 -366 39 -488 150 -87 79 -111 138 -115 280 -7 200 19 273 188 546 320 514 326 526 360 728 18 108 35 148 155 356 173 300 326 592 648 1235 164 329 315 617 340 651 58 79 118 129 214 179 91 48 121 82 107 122 -21 61 -34 63 -509 63 -474 0 -488 -2 -509 -62 -16 -45 12 -72 101 -102 178 -59 229 -170 168 -365 -75 -235 -537 -1205 -587 -1232 -51 -27 -85 15 -162 203 -20 48 -77 176 -127 285 -261 568 -349 795 -349 896 0 109 47 169 160 205 73 24 100 48 100 90 0 37 -17 60 -52 70 -40 13 -889 23 -1068 13z"\n    />\n  </g>\n</svg>\n';

  // src/phylomorph/terrain/shell.ts
  var DETENTS = [0.5, 0.88];
  var when = (iso) => stamp(new Date(iso).getTime());
  var block = (name, ...content) => {
    const s = el("section", "ablock");
    s.append(el("h3", "", name), ...content);
    return s;
  };
  var link = (text, href) => {
    const a = el("a", "alink", text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  };
  var para = (...parts) => {
    const p = el("p", "apara");
    p.append(...parts);
    return p;
  };
  function createShell(o) {
    const { page: page2 } = o;
    const sheet = el("div", "glass");
    sheet.id = "sheet";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "settings");
    const grab = el("div", "grab");
    const copies = [];
    const closes = [];
    const header = (...lead) => {
      const h = el("div", "dhead");
      const copy = copyButton("ico push");
      const close2 = el("button", "ico", "\xD7");
      close2.type = "button";
      close2.setAttribute("aria-label", "close");
      copies.push(copy);
      closes.push(close2);
      h.append(...lead, copy, close2);
      return h;
    };
    const back = el("button", "ico back dot", "\u2039");
    back.type = "button";
    back.setAttribute("aria-label", "back");
    const title = el("h2", "", "");
    const brand = el("a", "brand");
    brand.href = "../index.html";
    brand.setAttribute("aria-label", "Phylomorph home");
    brand.innerHTML = mark_default + word_default;
    const body = el("div", "dbody");
    const topPage = el("div", "page top");
    const detailPage = el("div", "page detail");
    const top = el("div", "pscroll");
    const detail = el("div", "pscroll");
    topPage.append(header(brand), top);
    detailPage.append(header(back, title), detail);
    detailPage.inert = true;
    body.append(topPage, detailPage);
    sheet.append(grab, body);
    let deep = null;
    const drill = (name, content, from) => {
      deep = { name, from };
      detail.replaceChildren(content);
      detail.scrollTop = 0;
      title.textContent = name;
      body.classList.add("deep");
      topPage.inert = true;
      detailPage.inert = false;
      o.onDrill?.(name);
      back.focus({ preventScroll: true });
    };
    const up2 = () => {
      if (!deep) return;
      const from = deep.from;
      deep = null;
      body.classList.remove("deep");
      topPage.inert = false;
      detailPage.inert = true;
      from.focus({ preventScroll: true });
      o.onUp?.();
    };
    back.onclick = up2;
    const more2 = (name, content, r) => {
      const b = el("button", "ico more", "\u203A");
      b.type = "button";
      b.setAttribute("aria-label", `${name} details`);
      b.onclick = () => drill(name, content, b);
      r.querySelector(".ctl")?.append(b);
      return r;
    };
    const refreshers = [];
    const refresher2 = (parts, run) => refreshers.push({ parts, run });
    const refreshAll2 = () => {
      for (const r of refreshers) r.run();
    };
    const pane2 = (name) => {
      const s = el("section", "psec");
      s.setAttribute("aria-label", name);
      return s;
    };
    const presets2 = pane2("Scene, sky and land");
    top.append(presets2);
    let newer = false;
    let seenErrors = 0;
    const copyBtn = el("button", "btn", "Copy report");
    copyBtn.type = "button";
    const button = el("button", "btn glass dot");
    button.id = "sheetbtn";
    button.type = "button";
    button.setAttribute("aria-label", "settings");
    button.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
    function showBadge() {
      const fresh = problems.length > seenErrors;
      for (const d of [button, back]) {
        d.classList.toggle("bad", fresh);
        d.classList.toggle("newer", newer && !fresh);
      }
      button.title = fresh ? "new errors: see Messages" : newer ? "a new version: reload in the sheet" : "settings";
    }
    const phone = matchMedia("(max-width: 699px)");
    let isOpen = false;
    let frac = DETENTS[0] ?? 0.5;
    const px = () => Math.round(innerHeight * frac);
    const MIN_WIDTH = 360;
    const widest = () => Math.max(MIN_WIDTH, Math.round(innerWidth * 0.6));
    let width = MIN_WIDTH;
    try {
      const stored2 = localStorage.getItem(o.widthKey);
      if (stored2 !== null) {
        const n = Number(stored2);
        if (Number.isFinite(n)) width = n;
        else note(`the stored drawer width "${stored2}" is not a number, so the default width is used`);
      }
    } catch (e) {
      note(`the drawer width could not be read from the browser's storage, so the default is used: ${e}`);
    }
    const saveWidth = () => {
      try {
        localStorage.setItem(o.widthKey, String(width));
      } catch (e) {
        note(`the drawer width could not be kept in the browser's storage: ${e}`);
      }
    };
    const apply2 = () => {
      document.body.classList.toggle("sheet-open", isOpen);
      const s = document.documentElement.style;
      const w = clamp(width, MIN_WIDTH, widest());
      s.setProperty("--col", !phone.matches && isOpen ? `${w}px` : "0px");
      sheet.style.width = phone.matches ? "" : `${w}px`;
      s.setProperty("--inset", phone.matches && isOpen ? `${px()}px` : "0px");
      sheet.style.height = phone.matches ? `${px()}px` : "";
    };
    const setWidth = (w, keep = true) => {
      width = clamp(Math.round(w), MIN_WIDTH, widest());
      apply2();
      if (keep) saveWidth();
    };
    const edge = el("div", "edge");
    edge.tabIndex = 0;
    edge.setAttribute("role", "separator");
    edge.setAttribute("aria-orientation", "vertical");
    edge.setAttribute("aria-label", "drawer width");
    edge.title = "drag to widen";
    edge.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      edge.setPointerCapture(e.pointerId);
      edge.classList.add("dragging");
    });
    edge.addEventListener("pointermove", (e) => {
      if (edge.hasPointerCapture(e.pointerId)) setWidth(innerWidth - e.clientX, false);
    });
    const endDrag = (e) => {
      if (!edge.hasPointerCapture(e.pointerId)) return;
      edge.releasePointerCapture(e.pointerId);
      edge.classList.remove("dragging");
      saveWidth();
    };
    edge.addEventListener("pointerup", endDrag);
    edge.addEventListener("pointercancel", endDrag);
    edge.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowLeft" ? 16 : e.key === "ArrowRight" ? -16 : 0;
      if (!d) return;
      e.preventDefault();
      setWidth(width + d);
    });
    sheet.append(edge);
    addEventListener("resize", () => isOpen && apply2());
    window.setSheetWidth = setWidth;
    let checkNewer = async () => {
    };
    const open = () => {
      isOpen = true;
      refreshAll2();
      o.onOpen?.();
      apply2();
      void checkNewer();
      if (deep) {
        body.classList.add("instant");
        up2();
        void body.offsetWidth;
        body.classList.remove("instant");
      }
      closes[0]?.focus({ preventScroll: true });
    };
    const shut2 = () => {
      const inside = sheet.contains(document.activeElement);
      isOpen = false;
      apply2();
      if (inside) button.focus({ preventScroll: true });
    };
    addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !isOpen || e.defaultPrevented) return;
      if (deep) up2();
      else shut2();
    });
    button.onclick = open;
    for (const c of closes) c.onclick = shut2;
    phone.onchange = apply2;
    addEventListener("resize", apply2);
    let g = null;
    grab.addEventListener("pointerdown", (e) => {
      grab.setPointerCapture(e.pointerId);
      g = { y: e.clientY, h: px() };
      sheet.classList.add("drag");
    });
    grab.addEventListener("pointermove", (e) => {
      if (!g) return;
      frac = clamp((g.h - (e.clientY - g.y)) / innerHeight, 0.05, 0.92);
      apply2();
    });
    const release = () => {
      if (!g) return;
      g = null;
      sheet.classList.remove("drag");
      const all = [0, ...DETENTS];
      const near = all.reduce((a, b) => Math.abs(b - frac) < Math.abs(a - frac) ? b : a);
      if (near === 0) {
        frac = DETENTS[0] ?? 0.5;
        shut2();
      } else {
        frac = near;
        apply2();
      }
    };
    grab.addEventListener("pointerup", release);
    grab.addEventListener("pointercancel", release);
    function finish(words) {
      const msgs = pane2("Messages");
      const msgSum = el("span", "built");
      const RECENT = 10 * 6e4;
      const msgEl = (e) => {
        const p = el("div", e.lv === "err" ? "msg bad" : "msg");
        const line2 = el("div", "mh");
        line2.append(el("span", "at", span(e)));
        if (e.n > 1) {
          const n = el("span", "n", e.n > 999 ? "999+" : String(e.n));
          n.title = `said ${e.n} times`;
          line2.append(n);
        }
        p.append(line2, el("div", "mt", e.msg));
        return p;
      };
      const sessionBreak = () => {
        const d = el("div", "msgbreak");
        d.setAttribute("role", "separator");
        d.append(el("span", "", "Previous session"));
        return d;
      };
      const pastOf = (rows2) => {
        const d = el("div", "msgs past");
        d.append(...rows2);
        return d;
      };
      const msgCount = el("span", "count");
      const fillMessages = () => {
        const { log: log2, previous: previous2 } = page2.messages();
        const err = log2.findLast((e) => e.lv === "err");
        const lead = err && Date.now() - err.last < RECENT ? err : log2.at(-1);
        msgSum.textContent = lead ? lead.msg : "None";
        msgSum.classList.toggle("bad", lead?.lv === "err");
        msgCount.textContent = log2.length ? log2.length > 99 ? "99+" : String(log2.length) : "";
        msgCount.classList.toggle(
          "bad",
          log2.some((e) => e.lv === "err")
        );
        const newest = (l) => l.slice().reverse().map(msgEl);
        msgs.replaceChildren(
          ...log2.length ? newest(log2) : [el("p", "msg", "Nothing to say.")],
          ...previous2.length ? [sessionBreak(), pastOf(newest(previous2))] : []
        );
        if (body.classList.contains("deep") && title.textContent === "Messages") seenErrors = problems.length;
        showBadge();
      };
      const msgRow = more2("Messages", msgs, row("Messages", msgSum));
      msgRow.classList.add("msgrow");
      const msgMore = msgRow.querySelector(".ico.more");
      msgMore?.append(msgCount);
      msgMore?.addEventListener("click", () => {
        seenErrors = problems.length;
        fillMessages();
      });
      msgRow.addEventListener("click", (e) => {
        if (!msgMore?.contains(e.target)) msgMore?.click();
      });
      presets2.append(msgRow);
      refresher2(o.messageParts, fillMessages);
      const about = pane2("About");
      top.append(about);
      const reloads = [];
      const makeReload = () => {
        const b = el("button", "ico reload");
        b.type = "button";
        b.setAttribute("aria-label", "reload");
        b.title = "Reload";
        b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.5h-4.5"/></svg>';
        b.onclick = () => location.reload();
        reloads.push(b);
        return b;
      };
      const aboutPage = el("div", "about");
      const aboutBrand = el("a", "aboutbrand");
      aboutBrand.href = "../index.html";
      aboutBrand.setAttribute("aria-label", "Phylomorph home");
      aboutBrand.innerHTML = mark_default + word_default;
      const REPO = "https://github.com/healtoletgo/phylomorph";
      const commit = "34656cfd9c5bea55dec5a806136863ffd7731c71" ? link("34656cfd9c5bea55dec5a806136863ffd7731c71".slice(0, 7), `${REPO}/commit/${"34656cfd9c5bea55dec5a806136863ffd7731c71"}`) : el("span", "built", "unknown");
      const builtLink = () => {
        if (false) return el("span", "built", when(page2.built));
        const a = link(when(page2.built), `${REPO}/commit/${"34656cfd9c5bea55dec5a806136863ffd7731c71"}`);
        a.classList.add("built");
        a.title = `the commit this build is from: ${"34656cfd9c5bea55dec5a806136863ffd7731c71".slice(0, 7)}${false ? ", with edits since" : ""}`;
        a.addEventListener("click", (e) => e.stopPropagation());
        return a;
      };
      const themeButtons = CHOICES.map((c) => [c, chip(c[0]?.toUpperCase() + c.slice(1), () => pick(c))]);
      const pick = (c) => {
        setTheme(c);
        for (const [k, b] of themeButtons) lit(b, k === c);
      };
      for (const [k, b] of themeButtons) lit(b, k === choiceOf());
      const themeKinds = el("div", "kinds");
      themeKinds.append(...themeButtons.map(([, b]) => b));
      const themeRow = row("", themeKinds);
      aboutPage.append(
        aboutBrand,
        block("Phylomorph", ...words.intro),
        block("Theme", themeRow),
        block(
          "Version",
          row("Built", builtLink(), makeReload()),
          row("Commit", commit, ...false ? [el("span", "built", "and edits since")] : [])
        ),
        block("Licence", ...words.licence),
        ...words.debug ? [words.debug] : []
      );
      about.append(more2("About", aboutPage, row("About", builtLink(), makeReload())));
      const report = el("textarea", "report");
      report.readOnly = true;
      report.hidden = true;
      report.setAttribute("aria-label", "report");
      const copyReport = async (copy, head = "") => {
        let text = JSON.stringify(page2.report(), null, 1);
        try {
          text = await resolveStacks(text);
          if (head) text = `notice: ${head}
${text}`;
          await navigator.clipboard.writeText(text);
          const was = copy.innerHTML;
          copy.innerHTML = copy.classList.contains("btn") ? "Copied" : DONE_ICON;
          copy.setAttribute("aria-label", "copied");
          setTimeout(() => {
            copy.innerHTML = was;
            copy.setAttribute("aria-label", "copy report");
          }, 1800);
        } catch (e) {
          note(`the clipboard refused the report, so it is shown to copy by hand: ${e}`);
          report.value = text;
          report.hidden = false;
          report.scrollIntoView({ block: "nearest" });
          report.select();
        }
      };
      for (const c of [...copies, copyBtn]) c.onclick = () => void copyReport(c);
      onCopy(copyReport);
      aboutPage.append(report);
      checkNewer = async () => {
        if (document.hidden) return;
        try {
          const res = await fetch(`built.txt?${Date.now()}`, { cache: "no-store" });
          if (!res.ok) throw new Error(`built.txt: ${res.status}`);
          const t = (await res.text()).trim();
          if (!/^\d{4}-/.test(t)) throw new Error(`built.txt is not a build stamp: ${t.slice(0, 40)}`);
          if (t !== page2.built) newer = true;
        } catch (e) {
          note(`whether a new version is out could not be checked: ${e}`);
        }
        for (const r of reloads) {
          r.classList.toggle("newer", newer);
          r.title = newer ? "New version: reload" : "Reload";
          r.setAttribute("aria-label", newer ? "new version: reload" : "reload");
        }
        showBadge();
      };
      onProblem(fillMessages);
      showBadge();
      document.body.append(sheet, button);
      apply2();
      setInterval(checkNewer, 12e4);
      document.addEventListener("visibilitychange", () => void checkNewer());
      void checkNewer();
    }
    return {
      top,
      presets: presets2,
      pane: pane2,
      more: more2,
      refresher: refresher2,
      refreshAll: refreshAll2,
      drill,
      up: up2,
      shut: shut2,
      open,
      copyBtn,
      finish,
      /** the config or the world changed: the rows read it again */
      refresh(changed2) {
        if (!isOpen) return;
        for (const r of refreshers) if (!r.parts || r.parts.some((p) => changed2.includes(p))) r.run();
      },
      /** the phone sheet at a detent (0 closed, 1 half, 2 full) */
      detent(n) {
        if (n === 0) return shut2();
        frac = DETENTS[n - 1] ?? 0.5;
        open();
      }
    };
  }

  // src/phylomorph/terrain/journey.ts
  var RADIUS = 50;
  var AROUND = 2 * Math.PI * RADIUS;
  var travelled = (deg2) => RADIUS * deg2 * Math.PI / 180;
  var POLE = (() => {
    const ra = 192.85948 * Math.PI / 180;
    const dec = 27.12825 * Math.PI / 180;
    return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
  })();
  var PLANE_TURN = 265 * Math.PI / 180;
  var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  var unit = (a) => {
    const l = Math.hypot(...a);
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  var E1 = unit(cross(POLE, [0, 0, 1]));
  var E2 = cross(POLE, E1);
  var TOWARD = [0, 1, 2].map(
    (i) => E1[i] * Math.cos(PLANE_TURN) + E2[i] * Math.sin(PLANE_TURN)
  );
  var ALONG = cross(POLE, TOWARD);

  // src/phylomorph/terrain/journeystars.ts
  var PASSES = [
    [1.4, "Rigil Kentaurus", 4.1],
    [19.3, "Altair", 3.9],
    [94.46, "Aljanah", 7.4],
    [198.4, "Ruchbah", 4.1],
    [347.74, "Procyon", 3.5],
    [351.36, "Sirius", 3.7]
  ];

  // src/phylomorph/terrain/timestrip.ts
  var CYCLE = ["date", "time", "journey"];
  var JOURNEY_PX_PER_LY = 8;
  var FLICK_MIN = 0.05;
  var BEARING = 120;
  var FASTEST = 1.5;
  var SLOWEST = 3600;
  var YEAR = 365.2425;
  var MIN_PER = 420;
  var SKY = [
    [0, 10, 20, 52],
    [4, 18, 28, 74],
    [5, 46, 44, 110],
    [5.6, 168, 88, 128],
    [6.1, 236, 140, 96],
    [6.8, 242, 190, 136],
    [8, 108, 170, 222],
    [12, 78, 150, 216],
    [16.5, 96, 164, 220],
    [17.6, 238, 168, 104],
    [18.4, 226, 112, 76],
    [19, 164, 74, 120],
    [19.7, 60, 48, 112],
    [20.7, 22, 32, 80],
    [24, 10, 20, 52]
  ];
  var skyAt = (hr) => {
    let i = 1;
    while (i < SKY.length - 1 && (SKY[i]?.[0] ?? 24) < hr) i++;
    const [h0, r0, g0, b0] = SKY[i - 1] ?? [0, 0, 0, 0];
    const [h1, r1, g1, b1] = SKY[i] ?? [24, 0, 0, 0];
    const k = clamp((hr - h0) / (h1 - h0), 0, 1);
    const m = (a, b) => Math.round(a + (b - a) * k);
    return [m(r0, r1), m(g0, g1), m(b0, b1)];
  };
  var css = ([r, g, b]) => `rgb(${r},${g},${b})`;
  var inkOf = ([r, g, b]) => {
    const lin = (byte) => {
      const v = byte / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const l = 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);
    return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? "#000" : "#fff";
  };
  var inkAt = (hr) => inkOf(skyAt((hr % 24 + 24) % 24));
  var WINTER = [24, 36, 84];
  var SUMMER = [96, 148, 206];
  var seasonAt = (day, lat) => {
    const s = Math.sin(2 * Math.PI * (day - 80.5) / YEAR);
    const k = clamp(0.5 + 0.5 * (lat < 0 ? -s : s), 0, 1);
    return [0, 1, 2].map((i) => Math.round((WINTER[i] ?? 0) + ((SUMMER[i] ?? 0) - (WINTER[i] ?? 0)) * k));
  };
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var monthStart = (m) => {
    const d = /* @__PURE__ */ new Date(0);
    d.setUTCFullYear(Math.floor(m / 12), (m % 12 + 12) % 12, 1);
    return Math.round(d.getTime() / 864e5);
  };
  var monthOf = (day) => {
    const d = new Date(day * 864e5);
    return d.getUTCFullYear() * 12 + d.getUTCMonth();
  };
  var yearLabel = (y) => y >= 1950 && y <= 2049 ? `'${String(y % 100).padStart(2, "0")}` : y < 1 ? `${1 - y} BC` : String(y);
  var dateLabel = (day) => {
    const d = new Date(Math.round(day) * 864e5);
    return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} ${yearLabel(d.getUTCFullYear())}`;
  };
  var journeyLabel = (deg2) => `${Math.round(travelled(deg2)) % Math.round(AROUND)} light years along the journey`;
  var JOURNEY_ICON = '<svg viewBox="0 0 24 16" width="24" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 5h8M4 8h7M2 11h8" opacity=".7"/><path d="M18 2.5l1.3 4.2 4.2 1.3-4.2 1.3L18 13.5l-1.3-4.2L12.5 8l4.2-1.3z" fill="currentColor" stroke-width="1"/></svg>';
  var hourLabel = (h) => {
    const k = Math.floor((h % 24 + 24) % 24);
    return `${k % 12 || 12}${k < 12 ? "am" : "pm"}`;
  };
  function createTimeStrip(src) {
    const box = el("div", "glass");
    box.id = "strip";
    const cv = sliderCanvas("time of day", 0, 24);
    const leftBtn = el("button", "modebtn");
    const rightBtn = el("button", "modebtn right");
    leftBtn.type = "button";
    rightBtn.type = "button";
    box.append(cv, leftBtn, rightBtn);
    document.body.append(box);
    let mode = "time";
    let pos = src.day();
    const day = () => Math.round(pos) === src.day() ? pos : src.day();
    const val = () => mode === "time" ? src.time() : mode === "date" ? day() : src.journey();
    const per = () => Math.max(MIN_PER, cv.clientWidth);
    const PX_PER_DEG = JOURNEY_PX_PER_LY * AROUND / 360;
    const pxPer = () => mode === "time" ? per() / 24 : mode === "date" ? per() / YEAR : PX_PER_DEG;
    const other = (m, by) => CYCLE[(CYCLE.indexOf(m) + by + CYCLE.length) % CYCLE.length];
    const left = () => other(mode, -1);
    const right = () => other(mode, 1);
    const edge = (x, w) => {
      const clearL = (leftBtn.offsetWidth || 64) + 8;
      const clearR = (rightBtn.offsetWidth || 64) + 8;
      const room = Math.min(x - clearL + 18, w - clearR - x + 18);
      return clamp((room - 18) / 30, 0, 1);
    };
    const drawTime = (c, w, h) => {
      const PER = per();
      const at2 = src.time() / 24;
      const n = 24;
      for (let x = 0; x < w; x += 2) {
        const hr = ((at2 + (x - w / 2) / PER) * 24 % 24 + 24) % 24;
        c.fillStyle = css(skyAt(hr));
        c.fillRect(x, 0, 2, h);
      }
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "11px system-ui, sans-serif";
      c.lineWidth = 1;
      for (let k = Math.floor((at2 - w / 2 / PER - 1) * n); k <= (at2 + w / 2 / PER + 1) * n; k++) {
        const x = w / 2 + (k / n - at2) * PER;
        if (x < -30 || x > w + 30) continue;
        if ((k % 3 + 3) % 3 !== 0) continue;
        const e = edge(x, w);
        if (e <= 0.03) continue;
        c.fillStyle = inkAt(k);
        c.globalAlpha = e;
        c.fillText(clock(k), x, h / 2 + 1);
      }
    };
    const drawDate = (c, w, h) => {
      const px = pxPer();
      const at2 = day();
      const lat = src.lat();
      for (let x = 0; x < w; x += 2) {
        c.fillStyle = css(seasonAt(at2 + (x + 1 - w / 2) / px, lat));
        c.fillRect(x, 0, 2, h);
      }
      c.textAlign = "center";
      c.textBaseline = "middle";
      const m0 = monthOf(Math.floor(at2 - w / 2 / px)) - 1;
      const m1 = monthOf(Math.ceil(at2 + w / 2 / px)) + 1;
      for (let m = m0; m <= m1; m++) {
        const a = monthStart(m);
        const x0 = w / 2 + (a - at2) * px;
        const x1 = w / 2 + (monthStart(m + 1) - at2) * px;
        c.globalAlpha = 0.28;
        c.fillStyle = "#fff";
        c.fillRect(Math.round(x0), 0, 1, h);
        const x = (x0 + x1) / 2;
        if (x < -30 || x > w + 30) continue;
        const e = edge(x, w);
        if (e <= 0.03) continue;
        const jan = (m % 12 + 12) % 12 === 0;
        c.fillStyle = inkOf(seasonAt(a + 15, lat));
        c.globalAlpha = e;
        c.font = `${jan ? "bold 11px" : "11px"} system-ui, sans-serif`;
        c.fillText(jan ? yearLabel(Math.floor(m / 12)) : MONTHS[(m % 12 + 12) % 12] ?? "", x, h / 2 + 1);
      }
    };
    let homeX = Number.NaN;
    const drawJourney = (c, w, h) => {
      const at2 = src.journey();
      c.fillStyle = "rgb(12,16,38)";
      c.fillRect(0, 0, w, h);
      const x = (deg2) => w / 2 + wrapDeg(deg2 - at2) * PX_PER_DEG;
      const ofLy = (ly) => ly / AROUND * 360;
      const all = Math.floor(AROUND);
      c.fillStyle = "#fff";
      for (let ly = 0; ly < all; ly++) {
        c.globalAlpha = ly % 10 ? 0.18 : 0.4;
        c.fillRect(Math.round(x(ofLy(ly))), h - (ly % 10 ? 3 : 6), 1, ly % 10 ? 3 : 6);
      }
      c.textAlign = "center";
      c.textBaseline = "middle";
      const marks = [];
      c.font = "11px system-ui, sans-serif";
      for (const [deg2, name] of PASSES)
        marks.push({ px: x(deg2), text: name, star: true, half: c.measureText(name).width / 2 + 8 });
      c.font = "10px system-ui, sans-serif";
      for (let ly = 0; ly < all - 5; ly += 10) {
        const text = `${ly} ly`;
        marks.push({ px: x(ofLy(ly)), text, star: false, half: c.measureText(text).width / 2 + 6 });
      }
      homeX = x(0);
      c.save();
      c.globalAlpha = edge(homeX, w);
      c.lineWidth = 2.5;
      c.strokeStyle = "#0e1620";
      c.fillStyle = "#fff";
      c.beginPath();
      const hx = homeX;
      const hy = h / 2;
      c.moveTo(hx, hy - 7);
      c.lineTo(hx + 7, hy - 1);
      c.lineTo(hx + 5, hy - 1);
      c.lineTo(hx + 5, hy + 6);
      c.lineTo(hx - 5, hy + 6);
      c.lineTo(hx - 5, hy - 1);
      c.lineTo(hx - 7, hy - 1);
      c.closePath();
      c.stroke();
      c.fill();
      c.restore();
      marks.push({ px: homeX, text: "", star: true, half: 12 });
      marks.sort((a, b) => a.star === b.star ? Math.abs(a.px - w / 2) - Math.abs(b.px - w / 2) : a.star ? -1 : 1);
      const shown = [];
      for (const m of marks) {
        if (shown.some((o) => Math.abs(o.px - m.px) < o.half + m.half)) continue;
        const e = edge(m.px, w);
        if (e <= 0.03) continue;
        shown.push(m);
        if (!m.text) continue;
        c.globalAlpha = e * (m.star ? 1 : 0.6);
        c.font = m.star ? "11px system-ui, sans-serif" : "10px system-ui, sans-serif";
        c.fillText(m.text, m.px, h / 2);
      }
    };
    const SLIDE2 = 320;
    let slide = null;
    const content = (c, w, h) => {
      (mode === "time" ? drawTime : mode === "date" ? drawDate : drawJourney)(c, w, h);
      c.shadowBlur = 0;
      c.globalAlpha = 1;
    };
    const draw = () => {
      const s = sized(cv);
      if (!s) return;
      const { c, w, h } = s;
      if (slide) {
        const t = Math.min(1, (performance.now() - slide.t0) / SLIDE2);
        const k = easeInOut(t);
        c.save();
        c.translate(slide.dir * w * (k - 1), 0);
        content(c, w, h);
        c.restore();
        c.drawImage(slide.from, slide.dir * w * k, 0, w, h);
        if (t < 1) requestAnimationFrame(draw);
        else slide = null;
      } else content(c, w, h);
      needle(c, w, h);
    };
    const paint = () => {
      box.style.setProperty("--sw", `${box.clientWidth}px`);
      const name = { time: "time of day", date: "date", journey: "journey" };
      const long = (m) => m === "time" ? clockWords(src.time()) : m === "date" ? isoOf(day()) : journeyLabel(src.journey());
      for (const [btn, m] of [
        [leftBtn, left()],
        [rightBtn, right()]
      ]) {
        if (m === "journey") btn.innerHTML = JOURNEY_ICON;
        else btn.textContent = m === "time" ? hourLabel(src.time()) : dateLabel(day());
        btn.title = `${name[m]}: tap to spin it`;
        btn.setAttribute("aria-label", `${name[m]} ${long(m)}: tap to spin it`);
      }
      cv.setAttribute("aria-label", name[mode]);
      cv.title = `${name[mode]}: drag, scroll or use the arrows`;
      if (mode === "time") {
        cv.setAttribute("aria-valuemin", "0");
        cv.setAttribute("aria-valuemax", "24");
        cv.setAttribute("aria-valuenow", src.time().toFixed(2));
        cv.setAttribute("aria-valuetext", clockWords(src.time()));
      } else if (mode === "journey") {
        cv.setAttribute("aria-valuemin", "0");
        cv.setAttribute("aria-valuemax", "360");
        cv.setAttribute("aria-valuenow", src.journey().toFixed(1));
        cv.setAttribute("aria-valuetext", journeyLabel(src.journey()));
      } else {
        cv.removeAttribute("aria-valuemin");
        cv.removeAttribute("aria-valuemax");
        cv.setAttribute("aria-valuenow", String(Math.round(day())));
        cv.setAttribute("aria-valuetext", isoOf(day()));
      }
      draw();
    };
    const update = repainted(
      cv,
      () => `${mode}|${src.time()}|${day()}|${src.lat()}|${src.journey()}|${box.clientWidth}`,
      paint
    );
    const swapTo = (target, dir) => {
      const sz = sized(cv);
      if (sz) {
        content(sz.c, sz.w, sz.h);
        const from = document.createElement("canvas");
        from.width = cv.width;
        from.height = cv.height;
        from.getContext("2d")?.drawImage(cv, 0, 0);
        slide = { from, dir, t0: performance.now() };
      }
      mode = target;
      stopGlide2();
      pos = src.day();
      update();
    };
    leftBtn.onclick = () => swapTo(left(), 1);
    rightBtn.onclick = () => swapTo(right(), -1);
    const move = (v) => {
      if (mode === "time") src.set((v % 24 + 24) % 24);
      else if (mode === "journey") src.setJourney((v % 360 + 360) % 360);
      else {
        pos = v;
        src.setDay(Math.round(v));
      }
    };
    let stopGlide2 = () => {
    };
    let stopDrift = () => {
    };
    const startDrift = (start2) => {
      stopDrift();
      stopDrift = glide(
        start2,
        BEARING * 1e3,
        360 / (SLOWEST * 1e3),
        (by) => src.setJourney(((src.journey() + by) % 360 + 360) % 360),
        100
      );
    };
    onKeys(cv, (e) => {
      const by = mode === "time" ? e.shiftKey ? 1 : 0.25 : mode === "date" ? e.shiftKey ? 365 : 1 : e.shiftKey ? 10 : 1;
      if (mode === "journey" && (e.key === "Home" || e.key === "h")) goHome();
      else if (e.key === "ArrowLeft" || e.key === "ArrowDown") move(val() - by);
      else if (e.key === "ArrowRight" || e.key === "ArrowUp") move(val() + by);
      else return false;
      return true;
    });
    let drag = null;
    cv.addEventListener("pointerdown", (e) => {
      stopGlide2();
      stopDrift();
      cv.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, v: val(), last: e.clientX, at: performance.now(), speed: 0 };
    });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const now = performance.now();
      drag.speed = dragSpeed(drag.speed, e.clientX - drag.last, pxPer(), now - drag.at);
      drag.last = e.clientX;
      drag.at = now;
      move(drag.v - (e.clientX - drag.x) / pxPer());
    });
    const goHome = () => {
      stopDrift();
      const from = src.journey();
      const by = wrapDeg(0 - from);
      const ms = 600 + 8 * Math.abs(by);
      stopDrift = tween(ms, easeInOut, (k) => src.setJourney(((from + by * k) % 360 + 360) % 360));
    };
    cv.addEventListener("pointerup", (e) => {
      const d = drag;
      drag = null;
      if (d && mode === "journey" && Math.abs(e.clientX - d.x) < 6) {
        const px = e.clientX - cv.getBoundingClientRect().left;
        if (Math.abs(px - homeX) < 24) {
          goHome();
          return;
        }
      }
      if (d && mode === "journey") {
        const v = Math.abs(d.speed) * PX_PER_DEG;
        if (performance.now() - d.at > 80 || v < FLICK_MIN) return;
        startDrift(Math.sign(d.speed) * Math.min(Math.abs(d.speed), 360 / (FASTEST * 1e3)));
        return;
      }
      if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < (mode === "time" ? 24e-5 : 1e-3)) return;
      stopGlide2 = glide(
        d.speed * (mode === "time" ? 1 : 8),
        mode === "time" ? 320 : 700,
        mode === "time" ? 5e-5 : 2e-4,
        (by) => move(val() + by)
      );
    });
    cv.addEventListener("pointercancel", () => {
      drag = null;
    });
    onWheel(cv, (e) => {
      const d = wheelBy(e);
      move(val() + (mode === "time" ? d / 60 : mode === "date" ? d / 4 : d / PX_PER_DEG));
    });
    return { update, box };
  }

  // src/phylomorph/terrain/tilt.ts
  var BAR = 12;
  var BAR_WIDE = 18;
  function createTilt(src) {
    const box = el("div");
    box.id = "tilt";
    const cv = sliderCanvas("tilt and zoom: drag the window to tilt, its top or bottom edge to zoom", -90, 90);
    box.append(cv);
    document.body.append(box);
    const end = () => 90 + src.range()[1] / 2;
    const yOf = (deg2, h) => (end() - deg2) / (2 * end()) * h;
    const degOf = (y, h) => end() - y / h * 2 * end();
    let labels = [];
    const DETENT = 6;
    let wide = false;
    const draw = () => {
      const s = sized(cv);
      if (!s) return;
      const { c, w, h } = s;
      c.clearRect(0, 0, w, h);
      const bw = wide ? BAR_WIDE : BAR;
      const sky = skyAt((src.hour() % 24 + 24) % 24);
      const day = (0.2126 * sky[0] + 0.7152 * sky[1] + 0.0722 * sky[2]) / 255;
      const mix2 = (a, b) => Math.round(a + (b - a) * clamp(day * 1.6, 0, 1));
      const hy = yOf(0, h);
      c.fillStyle = `rgb(${sky[0]},${sky[1]},${sky[2]})`;
      c.fillRect(0, 0, bw, hy);
      c.fillStyle = `rgb(${mix2(34, 122)},${mix2(28, 98)},${mix2(24, 74)})`;
      c.fillRect(0, hy, bw, h - hy);
      const p = src.pitch();
      const t = src.fov();
      const y0 = Math.max(0, yOf(p + t / 2, h));
      const y1 = Math.min(h, yOf(p - t / 2, h));
      c.fillStyle = "rgba(0,0,0,.6)";
      c.fillRect(0, 0, bw, y0);
      c.fillRect(0, y1, bw, h - y1);
      c.save();
      c.shadowColor = "rgba(0,0,0,.45)";
      c.shadowBlur = 2;
      c.fillStyle = GOLD;
      if (y0 > 0) c.fillRect(0, y0 - 1, bw, 2);
      if (y1 < h) c.fillRect(0, y1 - 1, bw, 2);
      c.restore();
      labels = [];
      c.font = "600 10px system-ui, sans-serif";
      c.textBaseline = "middle";
      let lastY = -99;
      for (const pt of src.points()) {
        const a = yOf(p + pt.fov / 2, h);
        const b = yOf(p - pt.fov / 2, h);
        c.strokeStyle = "rgba(255,255,255,.9)";
        c.lineWidth = 1;
        c.shadowColor = "rgba(0,0,0,.6)";
        c.shadowBlur = 2;
        for (const y of [a, b]) {
          if (y < 0 || y > h) continue;
          c.beginPath();
          c.moveTo(0, y);
          c.lineTo(bw + 4, y);
          c.stroke();
        }
        const at2 = [a, b].find((y) => y > 8 && y < h - 8 && Math.abs(y - lastY) > 14);
        if (at2 === void 0) continue;
        lastY = at2;
        c.fillStyle = "#fff";
        c.fillText(pt.label, bw + 6, at2);
        labels.push({ fov: pt.fov, x0: 0, x1: cv.clientWidth, y0: at2 - 9, y1: at2 + 9 });
      }
      c.shadowBlur = 0;
    };
    const paint = () => {
      cv.setAttribute("aria-valuenow", String(Math.round(src.pitch())));
      cv.setAttribute("aria-valuetext", `tilt ${Math.round(src.pitch())} degrees, ${Math.round(src.fov())} degrees fov`);
      draw();
    };
    const update = repainted(
      cv,
      () => `${src.pitch()}|${src.fov()}|${src.range()}|${src.hour()}|${src.points().map((p) => p.fov)}`,
      paint
    );
    let drag = null;
    let tap = null;
    cv.addEventListener("pointerdown", (e) => {
      cv.setPointerCapture(e.pointerId);
      const h = cv.clientHeight;
      const y = e.clientY - cv.getBoundingClientRect().top;
      const x = e.clientX - cv.getBoundingClientRect().left;
      const hit = labels.find((l) => x >= l.x0 + BAR && x <= l.x1 && y >= l.y0 && y <= l.y1);
      if (hit) {
        tap = { fov: hit.fov, x: e.clientX, y: e.clientY };
        return;
      }
      const p = src.pitch();
      const t = src.fov();
      const top = p + t / 2;
      const bottom = p - t / 2;
      const y0 = yOf(top, h);
      const y1 = yOf(bottom, h);
      const inside = Math.min(16, (y1 - y0) / 4);
      const FINGER = 44;
      let part = "move";
      if (y < y0 - FINGER || y > y1 + FINGER) src.set(degOf(y, h), t);
      else if (y < y0 + inside) part = "top";
      else if (y > y1 - inside) part = "bottom";
      drag = { part, y, pitch: src.pitch(), top, bottom };
    });
    cv.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const h = cv.clientHeight;
      const y = e.clientY - cv.getBoundingClientRect().top;
      const detent = (t) => {
        const near = src.points().find((p) => Math.abs(t - p.fov) < DETENT / h * 2 * end());
        return near ? near.fov : t;
      };
      const by = (drag.y - y) / h * 2 * end();
      if (drag.part === "move") return src.set(drag.pitch + by, src.fov());
      const [lo, hi] = src.range();
      let top = drag.top;
      let bottom = drag.bottom;
      if (drag.part === "top") {
        top += by;
        top = bottom + detent(top - bottom);
        const t = clamp(top - bottom, lo, hi);
        bottom = top - t;
      } else {
        bottom += by;
        bottom = top - detent(top - bottom);
        const t = clamp(top - bottom, lo, hi);
        top = bottom + t;
      }
      src.set((top + bottom) / 2, top - bottom);
    });
    for (const t of ["pointerup", "pointercancel"])
      cv.addEventListener(t, (e) => {
        if (t === "pointerup" && tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) src.glideTo(tap.fov);
        tap = null;
        drag = null;
      });
    onWheel(cv, (e) => src.set(src.pitch() - e.deltaY * 0.1, src.fov()));
    onKeys(cv, (e) => {
      const k = e.key;
      if (k === "ArrowUp") src.set(src.pitch() + 3, src.fov());
      else if (k === "ArrowDown") src.set(src.pitch() - 3, src.fov());
      else if (k === "+" || k === "=") src.set(src.pitch(), src.fov() / 1.1);
      else if (k === "-") src.set(src.pitch(), src.fov() * 1.1);
      else if (k === "1" || k === "l" || k === "L") {
        const pt = src.points()[k === "1" ? 0 : 1];
        if (!pt) return false;
        src.glideTo(pt.fov);
      } else return false;
      return true;
    });
    cv.addEventListener("pointerenter", (e) => {
      if (e.pointerType !== "mouse") return;
      wide = true;
      draw();
    });
    cv.addEventListener("pointerleave", () => {
      if (drag) return;
      wide = false;
      draw();
    });
    return { update };
  }

  // src/phylomorph/water/basins.ts
  var WANDER_MIN_SCALE = 2.5;
  var STRAIGHT_SCALE = 5e3;
  var wanderOf = (c) => {
    const turns = c.turns ?? 0;
    const strength = c.strength ?? 0;
    if (turns <= 0 && strength <= 0) return { seed: c.seed ?? 0 };
    return { amplitude: strength, scale: turns > 0 ? ARM / turns : STRAIGHT_SCALE, seed: c.seed ?? 0 };
  };
  var SLAB = 26;
  var norm = (x, z) => {
    const l = Math.hypot(x, z);
    return [x / l, z / l];
  };
  var face = (ax, az, bx, bz, side, r = SLAB) => {
    const [dx, dz] = norm(bx - ax, bz - az);
    return { a: [ax, az], b: [bx, bz], n: [-dz * side, dx * side], r };
  };
  var place2 = (x, z) => ({
    distance: Math.round(Math.hypot(x, z) * 1e3) / 1e3,
    angle: Math.round((Math.atan2(z, x) * 180 / Math.PI + 360) % 360 * 1e3) / 1e3
  });
  var at = (distance, angle) => [
    distance * Math.cos(angle * Math.PI / 180),
    distance * Math.sin(angle * Math.PI / 180)
  ];
  var BANK = 1.5;
  var ARM = 40;
  var armTo = (bx, bz) => ({ a: [0, 0], b: [bx, bz], n: [0, 0], r: 0, arm: true });
  var WIDTH = { min: 2, max: 16, default: 6 };
  var CHANNEL_PRESETS = [
    {
      name: "Straight",
      help: "One channel across the world, 6 m wide",
      channels: [
        { angle: 0, width: 6 },
        { angle: 180, width: 6 }
      ]
    },
    {
      name: "Y",
      help: "Three channels meet in the middle",
      channels: [
        { angle: 180, width: 6 },
        { angle: 35, width: 6 },
        { angle: -35, width: 6 }
      ]
    },
    {
      name: "L",
      help: "Two channels meeting at a right angle",
      channels: [
        { angle: 180, width: 6 },
        { angle: 90, width: 6 }
      ]
    },
    {
      name: "Harbour",
      help: "A narrow channel from the west edge to the middle and on, flaring into open sea from 8 m past the middle, cut 6 m deep",
      channels: [
        { angle: 180, width: 4, height: 6 },
        { angle: 0, width: 4, height: 6, flare: 90, flareFrom: 8 }
      ]
    },
    {
      name: "Cross",
      help: "Four channels meet in the middle",
      channels: [0, 90, 180, 270].map((angle) => ({ angle, width: 6 }))
    }
  ];
  var arc = (r, n) => Array.from({ length: n }, (_, i) => {
    const t0 = 2 * Math.PI * i / n;
    const t1 = 2 * Math.PI * (i + 1) / n;
    const m = (t0 + t1) / 2;
    return {
      a: [r * Math.cos(t0), r * Math.sin(t0)],
      b: [r * Math.cos(t1), r * Math.sin(t1)],
      n: [Math.cos(m), Math.sin(m)],
      r: SLAB
    };
  });
  var POOL_R = 3;
  var POOLS = [4.2, -4.2].flatMap(
    (z) => [-7.5, 0, 7.5].map((x) => [x, z])
  );
  var primitives = () => {
    const steps = POOLS.map(
      ([x, z]) => ({
        op: "path",
        points: [place2(x, z), place2(x, z)],
        radius: POOL_R / (1 - WALL.falloff),
        ...WALL,
        height: BANK
      })
    );
    return {
      name: "Primitives",
      help: "Six round pools, 3 m in radius, one primitive in each, in a current (the paper's slide)",
      segments: POOLS.map(([x, z]) => ({ a: [x, z], b: [x, z], n: [0, 0], r: 0 })),
      land: [
        { op: "flat", level: BANK },
        {
          op: "carve",
          depth: 1,
          with: [[{ op: "union", how: "max", softness: 0, with: steps.map((st) => [st]) }]]
        }
      ],
      courses: POOLS.map(([x, z]) => [
        [x - 2.5, z],
        [x + 2.5, z]
      ]),
      sea: 1.3
    };
  };
  var OLD_HARBOUR = [
    face(-30, 5, 2, 5, 1),
    face(2, -5, -30, -5, 1),
    face(-8, -5, -8, 5, -1),
    face(3, 5, 3, 1.6, 1, 1.2),
    face(3, -1.6, 3, -5, 1, 1.2)
  ];
  var BOWL_LIMITS = { radius: { min: 2, max: 20 }, oval: { min: 1, max: 3 }, turn: { min: 0, max: 180 } };
  var BOWL_MIN_LENGTH = 0.02;
  var BASINS = [
    {
      name: "Pool",
      help: "A rectangle, 16 by 12 m, with walls and a bowl of a bed",
      dome: 12,
      segments: [face(-14, 6, 14, 6, 1), face(8, 14, 8, -14, 1), face(14, -6, -14, -6, 1), face(-8, -14, -8, 14, 1)]
    }
  ];
  var SLOPE = { min: 10, max: 90, default: 80 };
  var ROUGH = { max: 0.8, size: { min: 0.2, max: 4, default: 1 } };
  var SOIL_BELOW = 30;
  var materialOf = (slope) => slope < SOIL_BELOW ? "soil" : "rock";
  var WALL = { height: 1.5, falloff: 0.07, material: "rock" };
  var runOf = (slope) => Math.max(1e-3, BANK / Math.tan(Math.min(slope, 90) * Math.PI / 180));
  var slopeOf = (run) => Math.min(SLOPE.max, Math.max(SLOPE.min, Math.round(Math.atan(BANK / Math.max(run, 1e-3)) * 180 / Math.PI)));
  var WARP_PER_M = 0.5;
  var roughStep = (b, seed) => ({
    op: "warp",
    strength: b.roughness * WARP_PER_M,
    with: [[{ op: "noise", type: "gradient", scale: b.size, octaves: 1, height: b.size, seed }]]
  });
  function bankOf(own) {
    const st = own[0];
    const radius = typeof st?.["radius"] === "number" ? st["radius"] : 0;
    const falloff = typeof st?.["falloff"] === "number" ? st["falloff"] : 0;
    const warp = own.find((s) => s.op === "warp");
    const noise = warp?.["with"]?.[0]?.[0];
    return {
      slope: slopeOf(radius * falloff),
      roughness: typeof warp?.["strength"] === "number" ? Math.round(warp["strength"] / WARP_PER_M * 100) / 100 : 0,
      size: typeof noise?.["scale"] === "number" ? noise["scale"] : ROUGH.size.default
    };
  }
  function shapeBank(own, b, half) {
    const st = own[0];
    const run = runOf(b.slope);
    if (half !== void 0) st["radius"] = half + run;
    const radius = st["radius"];
    st["falloff"] = Math.min(0.95, run / radius);
    st["material"] = materialOf(b.slope);
    const i = own.findIndex((s) => s.op === "warp");
    if (b.roughness > 0) {
      const w = roughStep(b, st["seed"] ?? 0);
      if (i < 0) own.push(w);
      else own[i] = w;
    } else if (i >= 0) own.splice(i, 1);
  }
  BASINS.push(
    {
      name: "Bowl",
      help: "A round hole dug in the ground, 14 m across: set its radius, make it oval, turn it",
      segments: [],
      bowl: { radius: 7, oval: 1, turn: 0, slope: SLOPE.default, roughness: 0, size: ROUGH.size.default }
    },
    primitives()
  );
  var OBJECTS = {
    rock: { label: "Rock", help: "Stands out of the water" },
    submerged: { label: "Submerged rock", help: "Its top under the water: waves bend over it" },
    post: { label: "Post", help: "A thin pillar: a wake in a current" },
    breakwater: { label: "Breakwater", help: "A short wall" }
  };
  var OBJECT_PRESETS = Object.keys(OBJECTS);
  function newObject(id, sea, distance, angle) {
    if (id === "breakwater") return pathAt(distance, angle, 5, 0);
    const cone = (radius, height) => ({ op: "cone", distance, angle, radius, height, material: "rock" });
    return id === "rock" ? cone(1.5, 1.5) : id === "post" ? cone(0.25, 1.5) : cone(2.6, Math.max(0.05, sea - 0.08));
  }
  var presetOf = (st, sea) => st.op === "path" ? "breakwater" : st.op === "cone" && typeof st.radius === "number" && st.radius <= 0.8 ? "post" : st.op === "cone" && typeof st.height === "number" && st.height < sea ? "submerged" : "rock";
  function pathAt(distance, angle, length, turn) {
    const a = (turn + 90) * Math.PI / 180;
    const [cx, cz] = at(distance, angle);
    const dx = Math.cos(a) * length / 2;
    const dz = Math.sin(a) * length / 2;
    return {
      op: "path",
      points: [place2(cx - dx, cz - dz), place2(cx + dx, cz + dz)],
      radius: 0.5,
      height: 1.5,
      falloff: 0.1,
      material: "rock"
    };
  }
  function pathShape(st) {
    const pts = st.points ?? [];
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (!first || !last) return { distance: 0, angle: 0, length: 0, turn: 0 };
    const [ax, az] = at(first.distance, first.angle);
    const [bx, bz] = at(last.distance, last.angle);
    const turn = ((Math.atan2(bz - az, bx - ax) * 180 / Math.PI - 90 + 270) % 180 + 180) % 180;
    return { ...place2((ax + bx) / 2, (az + bz) / 2), length: Math.hypot(bx - ax, bz - az), turn: turn - 90 };
  }
  function setPathShape(st, distance, angle, length, turn) {
    st.points = pathAt(distance, angle, length, turn).points;
  }
  function setPathEnds(st, ax, az, bx, bz) {
    st.points = [place2(ax, az), place2(bx, bz)];
  }
  var samePoint = (a, b) => Math.abs(a.distance - b.distance) < 0.01 && Math.abs(a.angle - b.angle) < 0.01;
  var bankPoints = (s) => [
    place2(s.a[0] + s.n[0] * s.r, s.a[1] + s.n[1] * s.r),
    place2(s.b[0] + s.n[0] * s.r, s.b[1] + s.n[1] * s.r)
  ];
  var hasPoints = (st, pts) => {
    const have = st.points;
    return st.op === "path" && !!have && have.length === pts.length && pts.every((p, i) => samePoint(p, have[i]));
  };
  var fallOf = (run, radius, c) => {
    const f = run / radius;
    if (f > 0.95)
      note(
        `channel at ${Math.round(c.angle)} degrees: a slope of ${c.slope ?? SLOPE.default} degrees over a ${c.width} m bed needs falloff ${f.toFixed(2)}; used 0.95 (a steeper bank than asked)`
      );
    return Math.min(0.95, f);
  };
  var courseOf = (c) => {
    const run = runOf(c.slope ?? SLOPE.default);
    const radius = c.width / 2 + run;
    const flared = !!c.flare || !!c.flareFrom;
    return {
      points: bankPoints(armTo(...at(ARM, c.angle))),
      radius,
      falloff: fallOf(run, radius, c),
      height: c.height ?? BANK,
      ...wanderOf(c),
      ...flared ? { flare: c.flare ?? 0, flareFrom: c.flareFrom ?? 0 } : {}
    };
  };
  var channelPath = (channels, fillet) => ({
    op: "path",
    points: channels.map(courseOf),
    fillet,
    material: materialOf(Math.max(SLOPE.min, ...channels.map((c) => c.slope ?? SLOPE.default)))
  });
  function basinLand(b) {
    if (b.land) return structuredClone(b.land);
    if (b.bowl) return bowlLand(b.bowl);
    const banks = b.segments.map((s) => [{ op: "path", points: bankPoints(s), radius: s.r, ...WALL }]);
    if (b.dome)
      banks.push([
        { op: "flat", level: 1 },
        { op: "carve", depth: 1, with: [[{ op: "island", radius: b.dome, falloff: 1, height: 1 }]] }
      ]);
    return [{ op: "flat", level: 0 }, { op: "union", how: "max", softness: 0, with: banks }];
  }
  function channelsLand(channels, fillet = DEFAULT_FILLET) {
    const own = [channelPath(channels, fillet)];
    const first = channels[0];
    if (first?.roughness)
      own.push(
        roughStep({ slope: 0, roughness: first.roughness, size: first.size ?? ROUGH.size.default }, first.seed ?? 0)
      );
    const land = [
      { op: "flat", level: BANK },
      { op: "carve", depth: 1, with: [own] }
    ];
    setKeel(land);
    return land;
  }
  var KEEL = 0.5;
  var DEFAULT_FILLET = 4;
  function setKeel(land) {
    const at1 = land.findIndex((s) => s.op === "carve");
    const main = land[at1]?.with?.[0]?.[0];
    if (!main?.points) return;
    const round2 = main.points.filter((c) => !c.flare && !c.flareFrom);
    if (round2.length > MAX_COURSES)
      note(
        `${round2.length} round beds, at most ${MAX_COURSES} fit: the beds of channels ${round2.slice(MAX_COURSES).map((c) => Math.round(c.points[1]?.angle ?? 0)).join(", ")} degrees are flat`
      );
    const keel = round2.slice(0, MAX_COURSES).map((c) => ({
      points: c.points,
      radius: (c.radius ?? 0) * (1 - (c.falloff ?? 0)),
      falloff: 1,
      height: (c.height ?? BANK) + KEEL,
      amplitude: c.amplitude,
      scale: c.scale,
      seed: c.seed
    }));
    const has = land[at1 + 1]?.op === "carve";
    const step = keel.length ? { op: "carve", depth: 1, with: [[{ op: "path", points: keel }]] } : void 0;
    if (step) land.splice(at1 + 1, has ? 1 : 0, step);
    else if (has) land.splice(at1 + 1, 1);
  }
  var bowlCourse = (b) => {
    const run = runOf(b.slope);
    const radius = b.radius + run;
    const half = Math.max(BOWL_MIN_LENGTH, 2 * b.radius * (b.oval - 1)) / 2;
    const t = b.turn * Math.PI / 180;
    const [dx, dz] = [half * Math.cos(t), half * Math.sin(t)];
    return { points: [place2(-dx, -dz), place2(dx, dz)], radius, falloff: Math.min(0.95, run / radius), height: BANK };
  };
  function bowlLand(b) {
    const own = [{ op: "path", points: [bowlCourse(b)], material: materialOf(b.slope) }];
    if (b.roughness > 0) own.push(roughStep(b, 0));
    const land = [
      { op: "flat", level: BANK },
      { op: "carve", depth: 1, with: [own] }
    ];
    setKeel(land);
    return land;
  }
  function bowlIn(land) {
    const own = carvedLand(land);
    const courses = coursesIn(land);
    const c = courses?.[0];
    if (!own || courses?.length !== 1 || !c || c.points.length !== 2) return void 0;
    const [p, q] = c.points;
    if (p.distance === 0 && q.distance === ARM) return void 0;
    if (typeof c.radius !== "number" || typeof c.falloff !== "number") return void 0;
    const [px, pz] = at(p.distance, p.angle);
    const [qx, qz] = at(q.distance, q.angle);
    const radius = Math.round(c.radius * (1 - c.falloff) * 10) / 10;
    const length = Math.hypot(qx - px, qz - pz);
    const turn = (Math.atan2(qz - pz, qx - px) * 180 / Math.PI % 180 + 180) % 180;
    const { roughness, size } = roughIn(own);
    const bowl = {
      radius,
      oval: Math.round((1 + length / (2 * radius)) * 100) / 100,
      turn: Math.round(turn),
      slope: slopeOf(c.radius * c.falloff),
      roughness,
      size
    };
    return {
      name: "Bowl",
      help: BASINS.find((b) => b.bowl)?.help ?? "",
      bowl,
      segments: [{ a: [px, pz], b: [qx, qz], n: [0, 0], r: 0 }]
    };
  }
  function setBowl(land, b) {
    const { own, st } = courseList(land);
    st.points[0] = bowlCourse(b);
    st.material = materialOf(b.slope);
    setKeel(land);
    setRough(own, b, 0);
  }
  function bowlLine(b, n = 72) {
    const half = Math.max(BOWL_MIN_LENGTH, 2 * b.radius * (b.oval - 1)) / 2;
    const t = b.turn * Math.PI / 180;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const f = -Math.PI / 2 + 2 * Math.PI * i / n;
      const lx = (i <= n / 2 ? half : -half) + b.radius * Math.cos(f);
      const lz = b.radius * Math.sin(f);
      pts.push([lx * Math.cos(t) - lz * Math.sin(t), lx * Math.sin(t) + lz * Math.cos(t)]);
    }
    pts.push(pts[0]);
    return pts;
  }
  function inBowl(b, x, z, margin) {
    const half = Math.max(BOWL_MIN_LENGTH, 2 * b.radius * (b.oval - 1)) / 2;
    const t = b.turn * Math.PI / 180;
    const lx = x * Math.cos(t) + z * Math.sin(t);
    const lz = -x * Math.sin(t) + z * Math.cos(t);
    return Math.hypot(lx - Math.max(-half, Math.min(half, lx)), lz) <= b.radius + margin;
  }
  var ownLands = (st) => Array.isArray(st.with) ? st.with.filter((l) => Array.isArray(l)) : [];
  var allSteps = (land) => land.flatMap((st) => [st, ...ownLands(st).flatMap(allSteps)]);
  var unionOf = (land) => land.find((s) => s.op === "union");
  var withOf = (land) => unionOf(land)?.with ?? [];
  var carvedLand = (land) => {
    const own = allSteps(land).find((s) => s.op === "carve")?.with?.[0];
    return own?.[0]?.op === "path" && isCourses(own[0].points) ? own : void 0;
  };
  var coursesIn = (land) => {
    const own = carvedLand(land);
    return own ? [...own[0].points ?? []] : void 0;
  };
  var channelOf = (c, rough) => {
    const p = c.points;
    if (p.length !== 2 || p[0]?.distance !== 0 || p[1]?.distance !== ARM) return void 0;
    if (typeof c.radius !== "number" || typeof c.falloff !== "number") return void 0;
    const angle = p[1].angle > 180 ? p[1].angle - 360 : p[1].angle;
    const amp = c.amplitude ?? 0;
    const scale = c.scale ?? 0;
    const bends = scale > WANDER_MIN_SCALE;
    return {
      angle,
      width: Math.round(c.radius * (1 - c.falloff) * 2 * 100) / 100,
      turns: bends && scale < STRAIGHT_SCALE ? Math.min(6, Math.max(1, Math.round(ARM / scale))) : 0,
      strength: bends ? amp : 0,
      seed: c.seed ?? 0,
      flare: c.flare ?? 0,
      flareFrom: c.flareFrom ?? 0,
      height: c.height ?? BANK,
      slope: slopeOf(c.radius * c.falloff),
      ...rough
    };
  };
  var roughIn = (own) => {
    const { roughness, size } = bankOf(own);
    return { roughness, size };
  };
  function channelsIn(land) {
    const own = carvedLand(land);
    const courses = coursesIn(land);
    if (!own || !courses?.length) return void 0;
    const cs = courses.map((c) => channelOf(c, roughIn(own)));
    return cs.every((c) => c) ? cs : void 0;
  }
  function filletIn(land) {
    const f = carvedLand(land)?.[0]?.fillet;
    return typeof f === "number" ? f : 0;
  }
  function basinIn(land) {
    const fixed = BASINS.find((b) => b.segments.length > 0 && b.segments.every((_, i) => bankIn(land, b, i)));
    if (fixed) return fixed;
    const bowl = bowlIn(land);
    if (bowl) return bowl;
    const channels = channelsIn(land);
    if (!channels) return void 0;
    return {
      name: "Channels",
      help: "Channels from the middle out to the edge of the world",
      arms: true,
      channels,
      segments: channels.map((c) => armTo(...at(ARM, c.angle)))
    };
  }
  function setRough(own, rough, seed) {
    const i = own.findIndex((s) => s.op === "warp");
    if (rough.roughness > 0) {
      const w = roughStep({ slope: 0, ...rough }, seed);
      if (i < 0) own.push(w);
      else own[i] = w;
    } else if (i >= 0) own.splice(i, 1);
  }
  var courseList = (land) => {
    const own = carvedLand(land);
    if (!own) throw new Error("the land has no channels");
    return { own, st: own[0] };
  };
  var groundOf = (cs) => materialOf(Math.max(SLOPE.min, ...cs.map((c) => slopeOf((c.radius ?? 0) * (c.falloff ?? 0)))));
  function setChannel(land, i, c) {
    const { own, st } = courseList(land);
    if (!st.points[i]) throw new Error(`channel ${i} is not in the land`);
    st.points[i] = courseOf(c);
    st.material = groundOf(st.points);
    setKeel(land);
    setRough(own, { roughness: c.roughness ?? roughIn(own).roughness, size: c.size ?? roughIn(own).size }, c.seed ?? 0);
  }
  function addChannel(land, c) {
    const { st } = courseList(land);
    st.points.push(courseOf(c));
    st.material = groundOf(st.points);
    setKeel(land);
  }
  function removeChannel(land, i) {
    const { st } = courseList(land);
    st.points.splice(i, 1);
    st.material = groundOf(st.points);
    setKeel(land);
  }
  function setFillet(land, m) {
    Object.assign(courseList(land).st, { fillet: m });
  }
  function isOldChannel(land) {
    const old = [face(-30, 4, 30, 4, 1), face(30, -4, -30, -4, 1)];
    return old.every((s) => allSteps(land).some((st) => hasPoints(st, bankPoints(s))));
  }
  function isOldLand(land) {
    const harbour = OLD_HARBOUR.every((s) => allSteps(land).some((st) => hasPoints(st, bankPoints(s))));
    const pool = allSteps(land).some(
      (st) => st.op === "path" && st.points?.[1]?.distance === 0
    );
    const bowl = arc(7, 14).every((s) => allSteps(land).some((st) => hasPoints(st, bankPoints(s))));
    return harbour || pool || bowl || isOldChannel(land);
  }
  var landsIn = (land) => [land, ...allSteps(land).flatMap(ownLands)];
  function bankLandIn(land, b, i) {
    const s = b.segments[i];
    if (!s) return void 0;
    const pts = bankPoints(s);
    return landsIn(land).find((l) => l[0] && hasPoints(l[0], pts));
  }
  var bankIn = (land, b, i) => bankLandIn(land, b, i)?.[0];
  function objectsIn(land, b) {
    const banks = b ? b.segments.map((s) => bankPoints(s)) : [];
    return withOf(land).flatMap(
      (l) => l.length === 1 && (l[0]?.op === "cone" || l[0]?.op === "path") && !banks.some((p) => hasPoints(l[0], p)) ? [l[0]] : []
    );
  }
  function addObject(land, st) {
    const u = unionOf(land);
    if (u) {
      u.with = [...u.with ?? [], [st]];
      return land;
    }
    return [{ op: "union", how: "max", softness: 0, with: [land, [st]] }];
  }
  function removeObject(land, st) {
    const u = unionOf(land);
    if (u) u.with = (u.with ?? []).filter((l) => !(l.length === 1 && l[0] === st));
  }
  function setBank(land, b, i, bank) {
    const own = bankLandIn(land, b, i);
    if (!own) throw new Error(`bank ${i} is not in the land`);
    const st = own[0];
    const half = b.arms ? st["radius"] * (1 - st["falloff"]) : void 0;
    shapeBank(own, { ...bankOf(own), ...bank }, half);
  }
  function nearestSegment(b, x, z) {
    let best = 0;
    let bd = Infinity;
    b.segments.forEach((s, i) => {
      const ex = s.b[0] - s.a[0];
      const ez = s.b[1] - s.a[1];
      const t = Math.max(0, Math.min(1, ((x - s.a[0]) * ex + (z - s.a[1]) * ez) / (ex * ex + ez * ez)));
      const d = Math.hypot(x - (s.a[0] + ex * t), z - (s.a[1] + ez * t));
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }
  var pcg = (x) => {
    let b = Math.imul(x >>> 0, 747796405) + 2891336453 >>> 0;
    b = Math.imul((b >>> (b >>> 28) + 4 ^ b) >>> 0, 277803737) >>> 0 >>> 0;
    return (b >>> 22 ^ b) >>> 0;
  };
  var hashM = (ix, iy) => {
    const a = pcg(iy >>> 0);
    return pcg(ix + a >>> 0) / 4294967296;
  };
  var vnoiseM = (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const m = (a, b, t) => a + (b - a) * t;
    return m(m(hashM(ix, iy), hashM(ix + 1, iy), sx), m(hashM(ix, iy + 1), hashM(ix + 1, iy + 1), sx), sy);
  };
  function channelLine(c, n = 64) {
    const reach = 25 / ARM;
    return Array.from({ length: n + 1 }, (_, i) => channelPoint(c, i / n * reach));
  }
  function channelPoint(c, u) {
    const a = c.angle * Math.PI / 180;
    const w = wanderOf(c);
    const seed = w["seed"];
    const off = "amplitude" in w ? w["amplitude"] * Math.sin(Math.PI * u) * (2 * vnoiseM(u * ARM / w["scale"], seed * 13) - 1) : 0;
    return [u * ARM * Math.cos(a) - off * Math.sin(a), u * ARM * Math.sin(a) + off * Math.cos(a)];
  }
  function halfAt(c, u) {
    const hw = c.width / 2;
    const fl = c.flare ?? 0;
    const past = Math.max(0, u * ARM - (c.flareFrom ?? 0));
    const grown = past <= 0 ? 0 : Math.abs(fl) >= 89.5 ? fl > 0 ? 1e3 : -1e3 : past * Math.tan(fl * Math.PI / 180);
    return fl >= 0 ? Math.min(1e3, hw + grown) : Math.max(Math.min(hw, 0.3), hw + grown);
  }
  var SAMPLES = 400;
  function locateIn(c, x, z) {
    let best = Infinity;
    let k = 0;
    const pts = [];
    for (let i = 0; i <= SAMPLES; i++) pts.push(channelPoint(c, i / SAMPLES));
    pts.forEach((s, si) => {
      const d = Math.hypot(s[0] - x, s[1] - z);
      if (d < best) {
        best = d;
        k = si;
      }
    });
    const a = pts[Math.max(0, k - 1)];
    const b = pts[Math.min(SAMPLES, k + 1)];
    const p = pts[k];
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const across = ((x - p[0]) * -(b[1] - a[1]) + (z - p[1]) * (b[0] - a[0])) / tl;
    return { u: k / SAMPLES, across, dist: best, share: across / halfAt(c, k / SAMPLES) };
  }
  function channelAt(channels, x, z, margin) {
    let best;
    let bd = Infinity;
    channels.forEach((c, j) => {
      const l = locateIn(c, x, z);
      if (l.dist <= halfAt(c, l.u) + margin && l.dist < bd) {
        bd = l.dist;
        best = j;
      }
    });
    return best;
  }
  function followChannel(channels, i, next, fillet, x, z) {
    if (Math.hypot(x, z) <= Math.max(fillet, 0.5)) return void 0;
    const here = channels.map((c) => locateIn(c, x, z));
    let n = -1;
    here.forEach((l, j) => {
      if (n < 0 || l.dist < here[n].dist) n = j;
    });
    const h = here[i];
    const own = channels[i];
    if (n !== i || !h || !own || h.dist > halfAt(own, h.u)) return void 0;
    const e = 1 / SAMPLES;
    const q = channelPoint(next, h.u);
    const s0 = channelPoint(next, Math.max(0, h.u - e));
    const s1 = channelPoint(next, Math.min(1, h.u + e));
    const tl = Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) || 1;
    const off = h.share * halfAt(next, h.u);
    const o0 = channelPoint(own, Math.max(0, h.u - e));
    const o1 = channelPoint(own, Math.min(1, h.u + e));
    const turn = (Math.atan2(s1[1] - s0[1], s1[0] - s0[0]) - Math.atan2(o1[1] - o0[1], o1[0] - o0[0])) * (180 / Math.PI);
    return [q[0] + off * -(s1[1] - s0[1]) / tl, q[1] + off * (s1[0] - s0[0]) / tl, turn];
  }

  // src/phylomorph/terrain/course.ts
  var BED_VERTS = 256;
  var MAX_BEDS = 8;
  var BED_DEFAULTS = { width: 6, depth: 2, slope: 40, amplitude: 0, scale: 30, flow: 0 };
  var SNAP = 0.25;
  var xzOf = (p) => {
    const a = p.angle * Math.PI / 180;
    return [p.distance * Math.cos(a), p.distance * Math.sin(a)];
  };
  var hashM2 = (px, py) => {
    const ux = Math.floor(px) >>> 0;
    const uy = Math.floor(py) >>> 0;
    let a = Math.imul(uy, 747796405) + 2891336453 >>> 0;
    a = Math.imul((a >>> (a >>> 28) + 4 ^ a) >>> 0, 277803737) >>> 0;
    a = (a >>> 22 ^ a) >>> 0;
    const v = ux + a >>> 0;
    let b = Math.imul(v, 747796405) + 2891336453 >>> 0;
    b = Math.imul((b >>> (b >>> 28) + 4 ^ b) >>> 0, 277803737) >>> 0;
    b = (b >>> 22 ^ b) >>> 0;
    return b / 4294967296;
  };
  var mix = (a, b, t) => a + (b - a) * t;
  var vnoise = (px, py) => {
    const ix = Math.floor(px);
    const iy = Math.floor(py);
    let fx = px - ix;
    let fy = py - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return mix(mix(hashM2(ix, iy), hashM2(ix + 1, iy), fx), mix(hashM2(ix, iy + 1), hashM2(ix + 1, iy + 1), fx), fy);
  };
  var mixV = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
  var dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function curveAt(p0, p1, p2, p3, u) {
    const t1 = Math.sqrt(Math.max(dist2(p1, p0), 1e-3));
    const t2 = t1 + Math.sqrt(Math.max(dist2(p2, p1), 1e-3));
    const t3 = t2 + Math.sqrt(Math.max(dist2(p3, p2), 1e-3));
    const t = mix(t1, t2, u);
    const a1 = mixV(p0, p1, t / t1);
    const a2 = mixV(p1, p2, (t - t1) / (t2 - t1));
    const a3 = mixV(p2, p3, (t - t2) / (t3 - t2));
    const b1 = mixV(a1, a2, t / t2);
    const b2 = mixV(a2, a3, (t - t1) / (t3 - t1));
    return mixV(b1, b2, (t - t1) / (t2 - t1));
  }
  function sampleCourse(places, wander, width, depth) {
    const pts = places.slice(0, 8);
    const at2 = (verts) => {
      const cum = [0];
      for (let i = 1; i < verts.length; i++) cum.push(cum[i - 1] + dist2(verts[i - 1], verts[i]));
      const total = cum[cum.length - 1];
      return verts.map((p, i) => {
        const f = total > 0 ? cum[i] / total : 0;
        return { x: p[0], z: p[1], w: mix(width[0], width[1], f), d: mix(depth[0], depth[1], f) };
      });
    };
    if (pts.length < 2) {
      const p = pts[0] ?? [0, 0];
      return { verts: at2([p, p]), length: 0 };
    }
    const n = pts.length;
    let chords = 0;
    for (let i = 1; i < n; i++) chords += dist2(pts[i - 1], pts[i]);
    const pieces = Math.max(2, Math.min(Math.ceil(chords / 0.5 / (n - 1)), Math.floor((BED_VERTS - 1) / (n - 1))));
    const out = [pts[0]];
    let along = 0;
    for (let i = 0; i < n - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p0 = i > 0 ? pts[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
      const p3 = i + 2 < n ? pts[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      const chord = dist2(p2, p1);
      for (let j = 1; j <= pieces; j++) {
        const u = j / pieces;
        const c = curveAt(p0, p1, p2, p3, u);
        const a = curveAt(p0, p1, p2, p3, Math.min(u + 0.02, 1));
        const b = curveAt(p0, p1, p2, p3, Math.max(u - 0.02, 0));
        const tx = a[0] - b[0];
        const tz = a[1] - b[1];
        const nx = -tz + 1e-6;
        const nl = Math.hypot(nx, tx) || 1;
        const s = (along + u * chord) / Math.max(wander.scale, 1);
        const off = wander.amplitude * Math.sin(Math.PI * u) * (2 * vnoise(s, wander.seed * 13) - 1);
        out.push([c[0] + nx / nl * off, c[1] + tx / nl * off]);
      }
      along += chord;
    }
    let length = 0;
    for (let i = 1; i < out.length; i++) length += dist2(out[i - 1], out[i]);
    return { verts: at2(out), length };
  }
  function bedsOf(courses, seedOf = (c) => c.seed ?? 0, say = (what) => {
    throw new Error(what);
  }) {
    const used = courses.slice(0, MAX_BEDS);
    const num2 = (x, dflt, what) => {
      if (x === void 0) return dflt;
      if (typeof x === "number" && Number.isFinite(x)) return x;
      say(`${what} is ${JSON.stringify(x)}, not a number: used ${dflt}`);
      return dflt;
    };
    const ends = (v, dflt, what) => {
      if (v === void 0) return [dflt, dflt];
      if (typeof v === "number") {
        const a = num2(v, dflt, what);
        return [a, a];
      }
      return [num2(v[0], dflt, `${what} first end`), num2(v[1], dflt, `${what} last end`)];
    };
    const places = used.map((c) => c.points.slice(0, 8).map(xzOf));
    const beds = used.map((c, k) => {
      const at2 = `course ${k + 1}`;
      const { verts, length } = sampleCourse(
        places[k],
        {
          amplitude: num2(c.amplitude, BED_DEFAULTS.amplitude, `${at2} amplitude`),
          scale: num2(c.scale, BED_DEFAULTS.scale, `${at2} scale`),
          seed: seedOf(c, k)
        },
        ends(c.width, BED_DEFAULTS.width, `${at2} width`),
        ends(c.depth, BED_DEFAULTS.depth, `${at2} depth`)
      );
      const slopeIn = num2(c.slope, BED_DEFAULTS.slope, `${at2} slope`);
      const slope = Math.min(89, Math.max(3, slopeIn));
      if (slope !== slopeIn) say(`${at2} slope is ${slopeIn} degrees, between 3 and 89: used ${slope}`);
      return {
        verts,
        fall: 1.5 / Math.tan(slope * Math.PI / 180),
        joined: 0,
        flow: Array.isArray(c.flow) ? num2((c.flow[0] + c.flow[1]) / 2, 0, `${at2} flow`) : num2(c.flow, 0, `${at2} flow`),
        length
      };
    });
    const near = (a, b) => dist2(a, b) <= SNAP;
    places.forEach((pa, i) => {
      const tips = pa.length ? [pa[0], pa[pa.length - 1]] : [];
      places.forEach((pb, j) => {
        if (i === j) return;
        if (tips.some((e) => pb.some((q) => near(e, q)))) {
          beds[i].joined |= 1 << j;
          beds[j].joined |= 1 << i;
        }
      });
    });
    return beds;
  }

  // src/phylomorph/terrain/coast.ts
  var SEA_DEFAULTS = {
    depth: 3,
    slope: 10,
    tideRange: 0,
    tidePeriod: 30,
    swellHeight: 0,
    swellPeriod: 6,
    swellDirection: 0
  };
  var COAST_PLACES = [2, 8];
  var RIM_SAMPLES = 128;
  var numberOf = (x, dflt, what, say) => {
    if (x === void 0) return dflt;
    if (typeof x === "number" && Number.isFinite(x)) return x;
    say(`${what} is ${JSON.stringify(x)}, not a number: used ${dflt}`);
    return dflt;
  };
  var throwing = (m) => {
    throw new Error(m);
  };
  function coastOf(sea, say = throwing) {
    if (sea.points.length < COAST_PLACES[0]) return void 0;
    const places = sea.points.slice(0, COAST_PLACES[1]).map(xzOf);
    const { verts } = sampleCourse(places, { amplitude: 0, scale: 30, seed: 0 }, [0, 0], [0, 0]);
    const depth = Math.max(0.05, numberOf(sea.depth, SEA_DEFAULTS.depth, "sea depth", say));
    const slopeIn = numberOf(sea.slope, SEA_DEFAULTS.slope, "sea slope", say);
    const slope = Math.min(60, Math.max(1, slopeIn));
    if (slope !== slopeIn) say(`sea slope is ${slopeIn} degrees, between 1 and 60: used ${slope}`);
    return { verts, depth, tan: Math.tan(slope * Math.PI / 180) };
  }
  var tideAt = (range, period, t) => range > 0 && period > 0 ? 0.5 * range * Math.sin(2 * Math.PI * t / period) : 0;

  // src/phylomorph/terrain/materials.ts
  var materials = {
    soil: { colour: [0.24, 0.11, 0.06], reflection: 0.15, transmission: 0.1, friction: 0.55 },
    // a reddish brown (Shawn, 2026-12-11), about as bright as the grey it replaced
    rock: { colour: [0.15, 0.17, 0.21], reflection: 0.92, transmission: 0, friction: 0.05 },
    // a blue grey (Shawn, 2026-12-11), a little lighter than soil
    snow: { colour: [0.8, 0.82, 0.86], reflection: 0.3, transmission: 0.1, friction: 0.3 },
    grass: { colour: [0.165, 0.166, 0.021], reflection: 0.08, transmission: 0.2, friction: 0.75 }
    // a yellowish green (Shawn, 2026-12-11), lightened toward the reference photo by its mid-meadow mean over ours, about (2.2, 1.75, 1.4): a meadow's green, seen from far; near the eye its blades (grass.ts) stand on it
  };
  var materialColours = () => Float32Array.from(MATERIALS.flatMap((m) => materials[m].colour));
  var materialWater = () => Float32Array.from(
    MATERIALS.flatMap((m) => [materials[m].reflection, materials[m].transmission, materials[m].friction])
  );

  // src/phylomorph/terrain/mirror.ts
  function createMirror(gl, linear = false) {
    let tex = null;
    let fbo = null;
    let depth = null;
    let w = 0;
    let h = 0;
    let ok = true;
    const free = () => {
      if (tex) gl.deleteTexture(tex);
      if (fbo) gl.deleteFramebuffer(fbo);
      if (depth) gl.deleteRenderbuffer(depth);
      tex = fbo = depth = null;
    };
    const size = (nw, nh) => {
      if (tex && nw === w && nh === h) return true;
      free();
      w = nw;
      h = nh;
      tex = gl.createTexture();
      fbo = gl.createFramebuffer();
      depth = gl.createRenderbuffer();
      if (!tex || !fbo || !depth) {
        problem("water mirror: could not make its target (the graphics context may be lost)");
        ok = false;
        free();
        return false;
      }
      const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, levels, linear ? gl.RGBA16F : gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      const s = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (s !== gl.FRAMEBUFFER_COMPLETE) {
        problem(`water mirror: its target cannot be drawn to (framebuffer status 0x${s.toString(16)}, ${w}x${h})`);
        note("water mirror: off, the water reflects the sky alone");
        ok = false;
        free();
        return false;
      }
      return true;
    };
    return {
      /** true when the mirror can be made on this device */
      get ok() {
        return ok;
      },
      get texture() {
        return tex;
      },
      /** the target in bytes (colour with its mips, and depth) */
      bytes: () => tex ? w * h * 4 * (4 / 3) + w * h * 3 : 0,
      /** binds the target for a picture `sw` by `sh` pixels at the knob's share, cleared (colour to nothing, depth) over the rows up to `rows` (0..1 of the height); false: no mirror this frame */
      begin(sw, sh, share, rows2) {
        if (!ok || share <= 0) return false;
        if (!size(Math.max(1, Math.round(sw * share)), Math.max(1, Math.round(sh * share)))) return false;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.viewport(0, 0, w, h);
        gl.colorMask(true, true, true, true);
        gl.depthMask(true);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, 0, w, Math.min(h, Math.ceil(rows2 * h)));
        gl.clearColor(0, 0, 0, 0);
        gl.clearDepth(1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        return true;
      },
      /** the picture is drawn: its mips (the water reads a rough surface's reflection from them) */
      end() {
        gl.disable(gl.SCISSOR_TEST);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
    };
  }

  // src/phylomorph/water/kernel.ts
  var KR = 6;
  var N = 64;
  var SIGMA = 0.6;
  function iwaveKernel() {
    const n = 2 * KR + 1;
    const K = new Float32Array(n * n);
    for (let j = -KR; j <= KR; j++)
      for (let i = -KR; i <= KR; i++) {
        let s = 0;
        for (let a = -N / 2; a < N / 2; a++)
          for (let b = -N / 2; b < N / 2; b++) {
            const kx = 2 * Math.PI * a / N;
            const ky = 2 * Math.PI * b / N;
            const k = Math.hypot(kx, ky);
            s += k * Math.exp(-SIGMA * k * k) * Math.cos(kx * i + ky * j);
          }
        K[(j + KR) * n + (i + KR)] = s / (N * N);
      }
    const mean = K.reduce((a, b) => a + b, 0) / K.length;
    const out = K.map((v) => v - mean);
    const idx = (i, j) => (j + KR) * n + (i + KR);
    const eps = 6e-3;
    out[idx(0, 0)] = out[idx(0, 0)] + 4 * eps;
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ])
      out[idx(i, j)] = out[idx(i, j)] - eps;
    return out;
  }
  var GAUSSIANS = [
    { sigma: 0.818, radius: 9, weight: -0.82036 },
    { sigma: 2.671, radius: 9, weight: 0.81869 }
  ];
  function taps(g) {
    const t = [];
    for (let i = -g.radius; i <= g.radius; i++) t.push(Math.exp(-i * i / (2 * g.sigma * g.sigma)));
    const s = t.reduce((a, b) => a + b, 0);
    return t.map((v) => v / s);
  }

  // src/phylomorph/water/glsl.ts
  var GRID = 512;
  var DOMAIN = 50;
  var GEN_MAX = 16;
  var GEN_COMP = 6;
  var SWELL_COMP = 6;
  var VORTEX_SURFACE = [0.05, 0.9, 0.3];
  var COARSE = 128;
  var SKY_LIB = `
uniform float uTime;
uniform float uWind; // m/s
uniform vec2 uWindDir; // the way the wind blows
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uClouds;
uniform vec3 uLightDir;
uniform vec3 uLightCol;
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x) * 2.0 - 1.0;
}
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 noised(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  float k1 = b - a;
  float k2 = c - a;
  float k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * noised(p).x;
    p = mat2(0.7986, 0.6018, -0.6018, 0.7986) * p * 2.03 + vec2(17.1, 9.2); // turned 37.0 degrees (irrational to the lattice) as well as scaled: no octave lines up with another's cells
    a *= 0.5;
  }
  return s;
}
vec3 sky(vec3 rd) {
  vec3 sd3 = normalize(uSunDir);
  float day = smoothstep(-0.12, 0.2, sd3.z); // 1 in daylight, 0 when the sun is well down
  float h = max(rd.z, 0.0);
  float sdot = max(dot(rd, sd3), 0.0);
  vec3 dayCol = mix(vec3(0.50, 0.70, 0.95), vec3(0.03, 0.17, 0.66), pow(h, 0.4)); // blue from the horizon up: the water mirrors it
  vec3 duskCol = mix(vec3(1.0, 0.55, 0.3), vec3(0.08, 0.1, 0.3), pow(h, 0.4));
  vec3 nightCol = mix(vec3(0.02, 0.03, 0.07), vec3(0.003, 0.006, 0.022), pow(h, 0.4));
  float twi = 1.0 - smoothstep(0.0, 0.35, abs(sd3.z - 0.02)); // warm near the horizon at sunrise and sunset
  vec3 col = mix(nightCol, mix(dayCol, duskCol, twi * 0.8), day);
  col += vec3(1.0, 0.5, 0.2) * pow(sdot, 6.0) * twi * 0.5 * day;
  // stars: points on the dome, only where it is dark
  float dark = 1.0 - smoothstep(-0.2, 0.05, sd3.z);
  vec3 sp = rd * 140.0;
  float st = hash3(floor(sp));
  float sb = smoothstep(0.985, 1.0, st) * (0.4 + 0.6 * hash3(floor(sp) + 7.0));
  vec3 fp = fract(sp) - 0.5;
  col += vec3(0.9, 0.93, 1.0) * sb * (1.0 - smoothstep(0.1, 0.5, length(fp))) * dark * step(0.0, rd.z) * 1.5;
  // painted clouds, lit from the sun by day and dim by night
  // the clouds: small ones with blue between (Shawn: one giant cloud hid the reflections), so the pattern is 2.5x finer than it was; they drift with the wind as a
  // layer 100 m up, one uv unit being 100 / CLOUD_K m there
  const float CLOUD_K = 1.05;
  vec2 uv = rd.xy / (h + 0.28) * CLOUD_K - uWindDir * uWind * uTime * (CLOUD_K / 100.0);
  float c = fbm(uv) * 0.5 + 0.5;
  float cl = smoothstep(0.7 - 0.28 * uClouds, 0.8 - 0.28 * uClouds, c) * step(0.001, uClouds) * smoothstep(0.0, 0.08, rd.z); // the noise's middle is 0.5: the Clouds preset (0.6) paints about a third of the dome, full cover most of it
  float lit = clamp(0.5 + 0.9 * (fbm(uv + sd3.xy * 0.12) - fbm(uv)), 0.0, 1.0);
  vec3 cc = mix(vec3(0.34, 0.40, 0.52), vec3(1.15, 1.08, 1.0), lit) * (0.04 + 0.96 * day);
  col = mix(col, cc, cl * 0.9);
  // the sun
  // its disc is 3x the true sun (0.8 degrees in radius, as Terrain's default: Shawn), a soft-edged disc, with a tight halo (about 2 degrees) and a faint wide glow, so the disc reads as a small sun
  const float SUN_R = 0.8 * 3.14159265 / 180.0;
  float sunDisc = smoothstep(cos(SUN_R * 1.15), cos(SUN_R * 0.85), sdot);
  col += vec3(1.0, 0.92, 0.78) * (sunDisc * 14.0 + pow(sdot, 1500.0) * 1.2 + pow(sdot, 40.0) * 0.25) * (1.0 - cl * 0.8) * smoothstep(-0.05, 0.05, sd3.z);
  // the moon, a disc with a few dim seas, over the dark
  vec3 md = normalize(uMoonDir);
  float mc = dot(rd, md);
  float disc = smoothstep(0.99925, 0.9993, mc);
  vec2 mq = vec2(dot(rd, normalize(cross(md, vec3(0.0, 0.0, 1.0)))), dot(rd, cross(normalize(cross(md, vec3(0.0, 0.0, 1.0))), md))) * 22.0;
  float face = 0.8 - 0.25 * smoothstep(0.1, 0.9, fbm(mq * 4.0 + 3.0) * 0.5 + 0.5);
  col += vec3(0.95, 0.96, 1.0) * disc * face * 1.6 * smoothstep(-0.02, 0.05, md.z) * (1.0 - cl * 0.7);
  col += vec3(0.5, 0.6, 0.9) * pow(max(mc, 0.0), 160.0) * 0.18 * smoothstep(-0.02, 0.05, md.z);
  return col;
}
`;
  var HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265;
const float DOM = ${DOMAIN}.0;
const float WORLD_R = DOM * 0.5; // the world is the disc the simulation covers: land and water both end at its edge
const float GRID = ${GRID}.0; // the bed's texels a side
const int KR = ${KR};
#define SN float(textureSize(uState, 0).x) // the wave field's texels a side (GRID, or 256 for the fast step on a phone)
`;
  var VS_FULL = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  var BIL = `
vec4 bil(sampler2D s, float n, vec2 p) {
  vec2 t = p / DOM * n - 0.5;
  vec2 fl = floor(t);
  ivec2 i = ivec2(fl);
  vec2 f = t - fl;
  int m = int(n) - 1;
  vec4 a = texelFetch(s, clamp(i, 0, m), 0);
  vec4 b = texelFetch(s, clamp(i + ivec2(1, 0), 0, m), 0);
  vec4 c = texelFetch(s, clamp(i + ivec2(0, 1), 0, m), 0);
  vec4 d = texelFetch(s, clamp(i + ivec2(1, 1), 0, m), 0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`;
  var STAMP_PULL = 0.1;
  var CALM_PULL = 0.25;
  var WIND_FORCE = 4e-4;
  var WIND_N = 6;
  var RIVER_ITEM = `
const float STAMP_PULL = ${STAMP_PULL.toFixed(3)};
const float CALM_PULL = ${CALM_PULL.toFixed(3)};
const float WIND_FORCE = ${WIND_FORCE.toExponential(3)};
// k: the first octave's frequency per m. An octave the 12.5 cm mesh cannot show (under 4 cells a wavelength, beyond 2 per m) fades out: it would be needles, not water
float fbm3(vec2 p, float k) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * noised(p).x * (1.0 - smoothstep(1.2, 2.4, k));
    k *= 2.03;
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s * 1.6;
}
// noise carried by the current u: two copies a phase apart, each moved along u only for its own period and faded in and out, so long times do not smear it
// each copy, when it restarts, starts from a fresh patch of noise (an offset from its cycle's number), so the pattern never repeats; with the same patch it looped every T
float carried(vec2 p, vec2 u, float k, float seed, float churn) {
  float T = 3.0 / max(churn, 1e-3); // the cycle: the faster the churn, the sooner each copy gives way to a fresh one
  float c0 = floor(uTime / T);
  float c1 = floor(uTime / T + 0.5);
  float t0 = uTime / T - c0;
  float t1 = uTime / T + 0.5 - c1;
  vec2 o0 = 97.0 * vec2(hash(vec2(c0, seed)), hash(vec2(seed, c0 + 0.5)));
  vec2 o1 = 97.0 * vec2(hash(vec2(c1 + 0.25, seed)), hash(vec2(seed, c1 + 0.75)));
  float w0 = 1.0 - abs(2.0 * t0 - 1.0);
  // variance-preserving blend: a plain mix of two independent copies has less variance mid-fade (the surface would calm and swell every cycle), so it is divided by the weights' root of squares
  float w1 = 1.0 - w0;
  return (w0 * fbm3((p - u * t0 * T) * k + seed + o0, k) + w1 * fbm3((p - u * t1 * T) * k + seed + 31.7 + o1, k)) / sqrt(w0 * w0 + w1 * w1);
}
// one item at p: a = x, y (m), radius (m), how (0 mean, 1 over); b = kind (0 surface, 1 wave, 2 vortex, 3 cascade), then amplitude m, frequency per m, turbulence | height m, downstream x, y | twist, rate, 0;
// c = a surface's stretch (1 round, 4 streaks along the current) and churn (how fast it changes in place: 1 a 3 s cycle, 0 still); n: the item's number, its noise's seed
vec2 riverItemOf(vec4 a, vec4 b, vec2 c, float n, vec2 p) {
  // one velocity for the whole item, the current at its centre (the paper's average velocity u: omega^-1(p, t) = p - t u). The current at each point would turn the
  // noise's axes with the flow, and where the flow spreads (from an inflow, round a bend) the noise fans into radial streaks
  vec2 u = bil(uVel, ${COARSE}.0, a.xy).xy;
  vec2 r = p - a.xy;
  float rr = length(r) / a.z;
  if (rr >= 1.0) return vec2(0.0);
  float al = pow(1.0 - rr * rr, 3.0);
  float f = 0.0;
  bool isVortex = abs(b.x - 2.0) < 0.5;
  if (b.x < 0.5 || isVortex) { // a surface, or a whirlpool's own surface twisted about its centre
    float amp = ${VORTEX_SURFACE[0].toFixed(2)};
    float k = ${VORTEX_SURFACE[1].toFixed(2)};
    float turb = ${VORTEX_SURFACE[2].toFixed(2)};
    vec2 q = p;
    float st = 1.0;
    float churn = 1.0;
    if (b.x < 0.5) {
      amp = b.y;
      k = b.z;
      turb = b.w;
      st = c.x;
      churn = c.y;
    } else {
      float psi = b.y * rr + b.z * uTime;
      float c = cos(psi);
      float sn = sin(psi);
      q = a.xy + vec2(c * r.x + sn * r.y, -sn * r.x + c * r.y);
    }
    // stretched along the current: coordinates along and across it, the along one longer by st
    vec2 dir = length(u) > 0.03 ? normalize(u) : vec2(1.0, 0.0);
    vec2 sq = vec2(dot(q, dir) / st, dot(q, vec2(-dir.y, dir.x)));
    vec2 su = vec2(dot(u, dir) / st, dot(u, vec2(-dir.y, dir.x)));
    float n = carried(sq, su, k, n * 13.7, churn);
    float rd = clamp(1.0 - 1.3 * (sqrt(n * n + 0.02) - 0.14), -1.0, 1.0); // ridged: broad rounded crests where the noise crosses zero (no cusps: those are needles on the mesh)
    f = amp * mix(n * 1.2, rd * 0.7, turb);
  } else {
    float h = b.y;
    float flows = step(0.5, length(b.zw)); // with no current there is no direction to lie across
    float x = dot(r, b.zw);
    if (b.x < 1.5) { // a wave: a hump of height h across the current, steeper on its downstream side
      float wd = x < 0.0 ? 1.3 : 0.9;
      float hump = exp(-x * x / (wd * wd));
      f = flows * h * (hump - 0.3);
    } else { // a cascade: a slope of height h down the current, a plunge pool below it, churn along it
      float w = 0.45 * a.z; // the slope spans a third of the disc
      float down = smoothstep(-w, w, x);
      float pc = (x - w - 0.5) / (0.4 + 0.5 * h);
      float ch = carried(p, u, 1.1, n * 7.3 + 3.0, 1.0);
      f = flows * (h * (0.5 - down) - 0.3 * h * exp(-pc * pc) * down + 0.12 * h * ch * sin(PI * down));
    }
  }
  return al * vec2(f, 1.0);
}
// the river layer eases out to the shore: 0 at the waterline, 1 from a quarter metre of depth
float depthFade(float depth) { return smoothstep(0.02, 0.25, depth); }
`;
  var RIVER = `${RIVER_ITEM}
uniform int uNRi;
uniform vec4 uRiA[32]; // x, y (m), radius (m), how (0 mean, 1 over)
uniform vec2 uRiC[32];
uniform vec4 uRiB[32];
vec2 riverItem(int i, vec2 p) { return riverItemOf(uRiA[i], uRiB[i], uRiC[i], float(i), p); }
// the river layer at p: (height, coverage); it shapes the water through the wave step, it does not colour it (Shawn, 2026-12-12)
vec2 riverFold(vec2 p) {
  vec2 acc = vec2(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= uNRi) break;
    if (abs(uRiB[i].x - 4.0) < 0.5) continue; // a Calm shapes nothing: it damps (calmAt)
    vec2 v = riverItem(i, p);
    if (uRiA[i].w > 0.5) acc = v + (1.0 - v.y) * acc; else acc += v;
  }
  return vec2(acc.x / max(acc.y, 1.0), acc.y);
}
// how calmed the water is at p (0 to 1): the strongest Calm there, its damping weighted by its disc's falloff
float calmAt(vec2 p) {
  float c = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= uNRi) break;
    if (abs(uRiB[i].x - 4.0) > 0.5) continue;
    float rr = length(p - uRiA[i].xy) / uRiA[i].z;
    if (rr < 1.0) c = max(c, pow(1.0 - rr * rr, 3.0) * uRiB[i].y);
  }
  return c;
}
`;
  var BEDF = `
vec4 bedF(ivec2 q) {
  ivec2 r = textureSize(uBed, 0) / textureSize(uState, 0);
  return texelFetch(uBed, q * r + r / 2, 0);
}`;
  var STAMP_READER = `
const float STAMP_PULL = ${STAMP_PULL.toFixed(3)};
const float CALM_PULL = ${CALM_PULL.toFixed(3)};
const float WIND_FORCE = ${WIND_FORCE.toExponential(3)};
float depthFade(float depth) { return smoothstep(0.02, 0.25, depth); }`;
  var GAUSSIANS_R = Math.max(...GAUSSIANS.map((g) => g.radius));
  var stepSource = (fast) => `${HEAD}
${SKY_LIB}
uniform sampler2D uState; // N x N: R the height now, G a step ago (RGBA32F; the fast step's RG32F)
uniform sampler2D uBed; // GRID x GRID: R bed height, GBA coverage of rock, snow, grass
${fast ? `uniform sampler2D uBlur; // N x N RG32F: the horizontal Gaussians (each weighted b)
uniform sampler2D uStamp; // N x N RGBA16F: R the stamps' summed height, A their summed coverage (Over composited), B the strongest Calm
uniform vec2 uTap[${2 * GAUSSIANS_R + 1}]; // the Gaussians' taps by offset
uniform float uBSum;` : "uniform sampler2D uKernel; // (2KR+1)^2 R32F"}
uniform sampler2D uVel; // COARSE x COARSE RGBA32F: the current u (m/s)
uniform float uSea;
uniform float uSeaPrev; // the sea's level a step ago: a texel that was land then and is water now is newly wet
uniform sampler2D uRim; // where the swell may enter: 1 on the stretch of the world's edge in the sea (4 edges: x = 0, x = DOM, y = 0, y = DOM, ${RIM_SAMPLES} samples each)
uniform float uRimOn; // 0: the swell enters wherever the edge faces it
uniform float uDt;
uniform float uGain; // the drawn gain: a stamp's target is divided by it (and by Green's law) so the surface shows the stamp's own height
uniform float uCurrent; // 1 when there is a current
uniform float uK0; // the wavenumber the depth factor is tuned to
uniform float uPump; // how much a current over a slope raises the surface
uniform vec4 uSwell; // the swell's height (m), period (s), and the way it travels (unit x, y)
uniform vec3 uWater[4]; // per material (soil, rock, snow, grass): reflection, transmission, friction
uniform int uNGen;
uniform vec4 uGenA[${GEN_MAX}]; // x, y (m), angle (rad), length (m; 0 a point)
uniform vec4 uGenB[${GEN_MAX}]; // period (s), height (m), pulse (1: a pulse each period, 0: a steady sine), the number of components
uniform vec4 uGenC[${GEN_MAX * GEN_COMP}]; // a source's components (${GEN_COMP} each): period (s), phase (rad), weight
uniform int uSwellN; // the swell's components: uSwellC period (s), the way it travels (unit x, y), phase (rad); each of weight uSwellW
uniform float uSwellW;
uniform vec4 uSwellC[${SWELL_COMP}];
out vec4 o;
${BIL}
${fast ? STAMP_READER : RIVER}
${BEDF}
vec3 water(vec3 cov) { // the materials' terms, weighted by coverage; soil is the rest
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  return soil * uWater[0] + cov.x * uWater[1] + cov.y * uWater[2] + cov.z * uWater[3];
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  float dx = DOM / SN;
  vec4 bed = bedF(ip);
  float d = uSea - bed.x;
  vec4 st = texelFetch(uState, ip, 0);
  bool land = d < 0.01;
  int m = int(SN) - 1;
  if (land) {
    // a land texel gives back the share of the wave its material reflects: the mean of the water about it, times the reflection
    float s = 0.0;
    float n = 0.0;
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        ivec2 q = clamp(ip + ivec2(i, j), 0, m);
        if (uSea - bedF(q).x >= 0.01) {
          s += texelFetch(uState, q, 0).x;
          n += 1.0;
        }
      }
    vec3 w = water(bed.yzw);
    float keep = clamp(w.x, 0.0, 1.0);
    o = vec4(n > 0.0 ? keep * s / n : 0.0, st.x, 0.0, 1.0);
    return;
  }
  vec2 p = (vec2(ip) + 0.5) * dx;
  vec2 u = vec2(0.0);
  float hc = st.x;
  float hp = st.y;
  bool newlyWet = uSeaPrev - bed.x < 0.01; // the tide has just wet this texel: it starts as still water, so nothing of the dry texel's state (a reflection of its neighbours) enters as a spike
  if (newlyWet) {
    hc = 0.0;
    hp = 0.0;
  }
  if (uCurrent > 0.5) u = bil(uVel, ${COARSE}.0, p).xy;
${fast ? `  // the Gaussians' vertical pass over the horizontal one (uBlur), less the sum of their weights times the height: sum_m b_m (h - G_m h)
  float conv = uBSum * st.x;
  for (int j = -${GAUSSIANS_R}; j <= ${GAUSSIANS_R}; j++)
    conv -= dot(uTap[j + ${GAUSSIANS_R}], texelFetch(uBlur, ivec2(ip.x, clamp(ip.y + j, 0, m)), 0).rg);` : `  float conv = 0.0;
  for (int j = -KR; j <= KR; j++)
    for (int i = -KR; i <= KR; i++)
      conv += texelFetch(uKernel, ivec2(i + KR, j + KR), 0).x * texelFetch(uState, clamp(ip + ivec2(i, j), 0, m), 0).x;`}
  float D = tanh(uK0 * max(d, 0.0));
  vec3 w = water(bed.yzw);
  float shallow = smoothstep(0.2, 0.0, d);
  float rim = min(min(p.x, DOM - p.x), min(p.y, DOM - p.y));
  // the swell: where the world's edge faces it (the inward normal of the nearest edge has a positive dot with its travel) the rim relaxes the field toward the
  // incoming plane wave instead of absorbing, so the swell enters and outgoing waves still leave (the relaxation is the sponge, toward the wave); elsewhere the rim absorbs
  float swellIn = 0.0;
  if (uSwell.x > 0.0) {
    vec2 en = p.x <= DOM - p.x ? vec2(1.0, 0.0) : vec2(-1.0, 0.0);
    float ex = min(p.x, DOM - p.x);
    float ey = min(p.y, DOM - p.y);
    if (ey < ex) en = p.y <= DOM - p.y ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
    swellIn = smoothstep(0.0, 0.3, dot(en, uSwell.zw)) * smoothstep(2.5, 0.0, rim);
    if (uRimOn > 0.5) { // only across the sea's stretch of the edge: the rest of the rim, and the rivers' mouths in it, absorb
      float e = en.x > 0.5 ? 0.0 : en.x < -0.5 ? 1.0 : en.y > 0.5 ? 2.0 : 3.0;
      float u = en.x != 0.0 ? p.y : p.x;
      swellIn *= texelFetch(uRim, ivec2(int(e) * ${RIM_SAMPLES} + clamp(int(u / DOM * ${RIM_SAMPLES}.0), 0, ${RIM_SAMPLES - 1}), 0), 0).x;
    }
  }
  float damp = uDt * (0.06 + 7.0 * shallow + 3.0 * w.z * smoothstep(0.4, 0.0, d) + 6.0 * smoothstep(2.5, 0.0, rim) * (1.0 - min(swellIn * 2.0, 1.0))); // a sponge at the field's rim: open water lets the waves leave, not return
  float hn = hc + (1.0 - damp) * (hc - hp) - uDt * uDt * (9.81 / dx) * D * conv;
  if (uCurrent > 0.5 && d > 0.03) {
    vec2 gb = vec2(
      bedF(clamp(ip + ivec2(1, 0), 0, m)).x - bedF(clamp(ip - ivec2(1, 0), 0, m)).x,
      bedF(clamp(ip + ivec2(0, 1), 0, m)).x - bedF(clamp(ip - ivec2(0, 1), 0, m)).x) / (2.0 * dx);
    hn += uDt * uDt * uPump * (-dot(u, gb)); // the current over a rising bed lifts the surface (u . grad bed)
  }
  // the stamps drive the water: the field relaxes toward the river layer's fold where an item stands, so a stamp holds its shape while waves leave it (and
  // Calm, a fold of small amplitude, damps what enters it). The previous height is left alone: the relaxation is a velocity the next step carries away as waves
  ${fast ? "vec4 sm = texelFetch(uStamp, ip, 0);\n  vec2 rf = vec2(sm.r / max(sm.a, 1.0), sm.a);" : "vec2 rf = riverFold(p);"}
  if (rf.y > 0.0) {
    float green = clamp(pow(0.5 / max(d, 0.08), 0.25), 1.0, 2.0);
    hn = mix(hn, rf.x / (uGain * green), min(rf.y, 1.0) * depthFade(d) * STAMP_PULL);
  }
  if (uWind > 0.5) {
    // wind: a surface pressure on every water texel (stamps too), a sum of travelling components. Each runs along uWindDir (within 30 degrees) at the phase speed of its own wavelength
    // (omega^2 = g k tanh(k d)), so it resonates and grows waves of that length (Phillips); the wavelength grows with the wind. Fixed phases and directions, so the sea is short-crested
    float U = uWind;
    float lam0 = clamp(0.5 + (U - 3.0) * (3.5 / 17.0), 0.35, 4.0);
    float wdir = atan(uWindDir.y, uWindDir.x);
    float F = 0.0;
    for (int c = 0; c < ${WIND_N}; c++) {
      float fc = float(c);
      float lam = lam0 * (0.65 + 0.9 * fract(fc * 0.618 + 0.13));
      float k = 2.0 * PI / lam;
      float om = sqrt(9.81 * k * tanh(k * max(d, 0.02)));
      float a = wdir + (fract(fc * 0.381 + 0.37) * 2.0 - 1.0) * 0.5236; // +-30 degrees
      vec2 kd = vec2(cos(a), sin(a));
      float ph = k * dot(p, kd) - om * uTime + fc * 2.4;
      F += cos(ph + 0.8 * sin(0.37 * k * dot(p, vec2(-kd.y, kd.x)) + fc)); // the crest bends across: no ruled lines
    }
    // gusts (cat's paws): a slow patchy strength, carried downwind at about half the wind
    vec2 wd = normalize(uWindDir + vec2(1e-4, 0.0));
    float gust = 0.55 + 0.45 * noised(vec2(dot(p, wd) / 9.0 - 0.5 * U * uTime / 9.0, dot(p, vec2(-wd.y, wd.x)) / 6.0)).x;
    float shoal = smoothstep(0.03, 0.4, d); // no wind forcing on a shoal: depth-limited waves are damped there already
    hn += uDt * uDt * WIND_FORCE * U * U * F * gust * shoal;
  }
  for (int g = 0; g < ${GEN_MAX}; g++) {
    if (g >= uNGen) break;
    vec4 a = uGenA[g];
    vec4 b = uGenB[g];
    vec2 r = p - a.xy;
    vec2 dir = vec2(cos(a.z), sin(a.z));
    float env;
    if (a.w > 0.0) { // a line, along the angle
      float al = dot(r, dir) / (0.5 * a.w);
      float cr = dot(r, vec2(-dir.y, dir.x));
      env = exp(-pow(al, 6.0)) * exp(-cr * cr / (2.0 * 0.15 * 0.15));
    } else {
      env = exp(-dot(r, r) / (2.0 * 0.2 * 0.2));
    }
    float ramp = smoothstep(0.0, 2.0, uTime);
    float wv = 0.0;
    for (int c = 0; c < ${GEN_COMP}; c++) {
      if (c >= int(b.w)) break;
      vec4 cp = uGenC[g * ${GEN_COMP} + c];
      float ph = 2.0 * PI * uTime / cp.x + cp.y;
      wv += cp.z * (b.z > 0.5 ? 2.0 * pow(max(sin(ph), 0.0), 6.0) - 0.4 : sin(ph));
    }
    float v = b.y * ramp * wv;
    hn = mix(hn, v, env);
  }
  if (swellIn > 0.0 && d > 0.05) {
    float tgt = 0.0;
    for (int c = 0; c < ${SWELL_COMP}; c++) {
      if (c >= uSwellN) break;
      vec4 sc = uSwellC[c];
      float om = 2.0 * PI / sc.x;
      float k = om * om / 9.81; // the dispersion relation w^2 = g k tanh(k d) at the local depth, by Newton from the deep-water k
      for (int it = 0; it < 4; it++) {
        float th = tanh(k * d);
        float f = 9.81 * k * th - om * om;
        float df = 9.81 * (th + k * d * (1.0 - th * th));
        k = max(k - f / df, 1e-3);
      }
      tgt += uSwellW * sin(k * dot(p, sc.yz) - om * uTime + sc.w);
    }
    tgt *= uSwell.x * smoothstep(0.0, 2.0, uTime);
    hn = mix(hn, tgt, min(uDt * 12.0 * swellIn, 0.6));
  }
  // a wave breaks where it is higher than the water is deep allows (McCowan: 0.78 of the depth, a little more for the crest above the mean): it is cut to that height
  // and loses most of its speed, as broken water does; without it a linear field fed at a corner (a concave shore, a source) grows without bound
  // Calm: an explicit calming force, applied last so it calms what the stamps, the wind and the wavemakers put in. It drains the step's motion (toward the
  // height now) and lowers the height toward the sea, so a calmed patch goes still and flat and waves entering it die (Shawn: paint calm into agitated water)
  float cm = ${fast ? "sm.b" : "calmAt(p)"};
  if (cm > 0.0) hn = mix(hn, 0.7 * hc, cm * CALM_PULL);
  float hb = 0.78 * max(d, 0.0) + 0.05;
  float prev = st.x;
  if (abs(hn) > hb) {
    hn = clamp(hn, -hb, hb);
    prev = mix(st.x, hn, 0.6);
  }
  if (newlyWet) {
    hn = 0.0;
    prev = 0.0;
  }
  o = vec4(hn, prev, 0.0, 1.0);
}`;
  var FS_STEP = stepSource(false);
  var FS_STEP_FAST = stepSource(true);
  var VS_STAMP = `${HEAD}
uniform vec4 uItemA; // x, y (m), radius (m), how
uniform float uPad; // metres past the disc, so its edge is whole
out vec2 vP;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  vP = uItemA.xy + c * (uItemA.z + uPad);
  gl_Position = vec4(vP / DOM * 2.0 - 1.0, 0.0, 1.0);
}`;
  var FS_STAMP = `${HEAD}
${SKY_LIB}
uniform sampler2D uVel;
uniform vec4 uItemA;
uniform vec4 uItemB;
uniform vec2 uItemC;
uniform float uItemN; // the item's number: its noise's seed
uniform float uCalm; // 1 draws a Calm's strength, 0 an item's height
in vec2 vP;
out vec4 o;
${BIL}
${RIVER_ITEM}
void main() {
  if (uCalm > 0.5) {
    float rr = length(vP - uItemA.xy) / uItemA.z;
    o = vec4(0.0, 0.0, rr < 1.0 ? pow(1.0 - rr * rr, 3.0) * uItemB.y : 0.0, 0.0);
    return;
  }
  vec2 v = riverItemOf(uItemA, uItemB, uItemC, uItemN, vP);
  o = vec4(v.x, 0.0, 0.0, v.y);
}`;
  var FS_BLUR = `${HEAD}
uniform sampler2D uState;
uniform vec2 uTap[${2 * GAUSSIANS_R + 1}];
uniform vec2 uB;
out vec4 o;
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int m = int(SN) - 1;
  vec2 a = vec2(0.0);
  for (int i = -${GAUSSIANS_R}; i <= ${GAUSSIANS_R}; i++)
    a += uTap[i + ${GAUSSIANS_R}] * texelFetch(uState, ivec2(clamp(ip.x + i, 0, m), ip.y), 0).x;
  o = vec4(uB * a, 0.0, 1.0);
}`;
  var FS_ADV = `${HEAD}
uniform sampler2D uState;
uniform sampler2D uBed;
uniform sampler2D uVel;
uniform float uDt;
uniform float uSea;
out vec4 o;
${BIL}
${BEDF}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 st = texelFetch(uState, ip, 0);
  float dx = DOM / SN;
  vec2 p = (vec2(ip) + 0.5) * dx;
  if (uSea - bedF(ip).x < 0.01) {
    o = st;
    return;
  }
  vec2 u = bil(uVel, ${COARSE}.0, p).xy;
  vec4 a = bil(uState, SN, p - u * uDt);
  o = vec4(a.x, a.y, a.z, 1.0);
}`;
  var WORLD = `${SKY_LIB}
${BIL}
uniform sampler2D uBed;
uniform sampler2D uState;
uniform float uSea;
uniform vec3 uColours[4]; // soil, rock, snow, grass
vec4 bedAt(vec2 p) { return bil(uBed, GRID, p); }
// the nearest hit of a ray on the land (the bed's height field, continued past the pool's edge as its edge): t, the coverage there, the normal; -1 for none
float hitBed(vec3 ro, vec3 rd, float tmax, out vec3 cov, out vec3 n) {
  cov = vec3(0.0);
  n = vec3(0.0, 0.0, 1.0);
  float t = 0.0;
  if (ro.z > 1.65) { // above the highest land: start where the ray comes down to it (none, when it climbs)
    if (rd.z >= 0.0) return -1.0;
    t = (ro.z - 1.65) / -rd.z;
  }
  float pt = t;
  for (int i = 0; i < 400; i++) {
    vec3 p = ro + rd * t;
    if (t > tmax || (p.z > 1.65 && rd.z > 0.0)) return -1.0;
    if (p.z < -10.0 && rd.z <= 0.0) return -1.0; // the world is a slab down to 10 m, under its deepest bed (a harbour's bed is at -4.5 m): below it, nothing
    vec2 fromMid = p.xy - DOM * 0.5;
    if (dot(fromMid, fromMid) > WORLD_R * WORLD_R && dot(fromMid, rd.xy) > 0.0) return -1.0; // past the world's edge, going out
    vec4 b = bedAt(p.xy);
    float g = p.z - b.x;
    if (dot(fromMid, fromMid) > WORLD_R * WORLD_R) g = max(g, 0.4); // outside the world there is no land: a ray coming in passes over it
    if (g < 0.0) {
      float lo = pt;
      float hi = t;
      for (int k = 0; k < 6; k++) {
        float mid = 0.5 * (lo + hi);
        vec3 q = ro + rd * mid;
        if (q.z - bedAt(q.xy).x < 0.0) hi = mid; else lo = mid;
      }
      vec3 q = ro + rd * hi;
      vec4 bq = bedAt(q.xy);
      cov = bq.yzw;
      float e = 0.2; // two texels and more: a wall slanting across the grid has a smooth normal, not one that steps with the texels
      n = normalize(vec3(bedAt(q.xy - vec2(e, 0.0)).x - bedAt(q.xy + vec2(e, 0.0)).x, bedAt(q.xy - vec2(0.0, e)).x - bedAt(q.xy + vec2(0.0, e)).x, 2.0 * e));
      return hi;
    }
    pt = t;
    // at most 12 cm near the eye, growing with distance: a post is about half a metre across, and steps of 40 cm leapt over it, hitting it only now and then (a
    // stack of discs); far off a post is a few pixels, and longer steps let the march reach the far land within its count
    t += max(0.035, min(0.5 * g, 0.12 + 0.015 * t));
  }
  return -1.0;
}
uniform float uShadowOn; // 1 when the figure stands and its shadow map is drawn, else 0
uniform mat4 uShadowVP; // world to the light's box (orthographic, looking down -uLightDir) around the figure
uniform highp sampler2DShadow uShadow; // the figure's depth seen from the light
// the figure's shadow, looked up in its shadow map: 3 x 3 taps (each a hardware bilinear compare) about 8 mm apart for a soft edge, a bias that grows with the slope; none on faces turned from the light
float personShadow(vec3 p, vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  float nl = dot(n, normalize(uLightDir));
  if (nl <= 0.0) return 1.0;
  vec3 q = (uShadowVP * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  float slope = min(sqrt(1.0 - nl * nl) / nl, 10.0);
  q.z -= (0.004 + 0.012 * slope) / 120.0; // metres over the 120 m depth of the box
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  float s = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) s += texture(uShadow, vec3(q.xy + vec2(float(i), float(j)) * (3.0 / 1024.0), q.z));
  return s / 9.0;
}
vec3 shadeLand(vec3 p, vec3 cov, vec3 n) {
  // plain matte, no mottling (Shawn, 2026-12-12): rock is grey stone, soil is sand (a beach, the bed), the others as their own colours lightened
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  vec3 alb = soil * vec3(0.52, 0.45, 0.33) + cov.x * vec3(0.36) + cov.y * vec3(0.8) + cov.z * vec3(0.3, 0.34, 0.16);
  float lit = max(dot(n, normalize(uLightDir)), 0.0) * personShadow(p, n);
  vec3 c = alb * (lit * uLightCol + 0.35 * sky(n) + 0.02);
  float wet = 1.0 - smoothstep(0.0, 0.12, p.z - uSea);
  return c * (1.0 - 0.4 * wet);
}
vec3 world(vec3 ro, vec3 rd, float tmax) {
  vec3 cov;
  vec3 n;
  float t = hitBed(ro, rd, tmax, cov, n);
  if (t < 0.0) return sky(rd);
  return shadeLand(ro + rd * t, cov, n);
}
`;
  var FS_SKY = `${HEAD}
uniform vec3 uEye;
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec2 uTan;
uniform vec2 uRes;
out vec4 o;
${WORLD}
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uF + uR * (q.x * uTan.x) + uU * (q.y * uTan.y));
  // a ray that misses the pool's box starts at the box's edge: the field is continued as its edge there
  vec3 c = world(uEye, rd, 120.0);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var TILE_UNIFORM = `uniform vec4 uTile; // the tile's corner (m), its cell (m), its cells a side`;
  var TILE_VERTEX = `
${TILE_UNIFORM}
const float SKIRT = 0.3;
const float SLAB = -10.0;
/** the vertex's place on the plane (xy), its skirt drop (z: 0 or SKIRT), and 1 in w when it is past the world's edge (to be set to the edge, at the slab's foot) */
vec4 tileVertex() {
  int n = int(uTile.w);
  int w = n + 3;
  int j = gl_VertexID / w;
  int i = gl_VertexID - j * w;
  float skirt = (i == 0 || j == 0 || i == w - 1 || j == w - 1) ? SKIRT : 0.0;
  vec2 p = uTile.xy + vec2(clamp(ivec2(i, j) - 1, 0, n)) * uTile.z;
  vec2 m = p - DOM * 0.5;
  float r = length(m);
  if (r > WORLD_R) return vec4(DOM * 0.5 + m / r * WORLD_R, skirt, 1.0);
  return vec4(p, skirt, 0.0);
}
`;
  var WATER_RISE = `
uniform sampler2D uState;
uniform sampler2D uBed;
uniform float uSea;
uniform float uGain;
uniform sampler2D uVel; // the current's grid: RG the current, B the surface's own rise (m): a whirlpool's dip, a boil's dome
float waterRise(vec2 p) {
  float inside = step(0.0, p.x) * step(p.x, DOM) * step(0.0, p.y) * step(p.y, DOM); // the field is only inside the domain; past it the water is level
  float h = bil(uState, SN, p).x * inside;
  float d = max(uSea - bil(uBed, GRID, p).x, 0.08);
  h *= uGain * clamp(pow(0.5 / d, 0.25), 1.0, 2.0); // Green's law: a wave grows as the water shoals
  h += bil(uVel, ${COARSE}.0, p).z * inside;
  float depth = uSea - bil(uBed, GRID, p).x;
  return max(h, -0.8 * max(depth, 0.0)); // the surface never goes below the bed: a whirlpool's dip is at most 80% of the water's depth
}
`;
  var waterVertex = (tiles) => `${HEAD}
uniform mat4 uVP;
${tiles ? "" : "uniform vec4 uMesh; // cell (m), columns, the corner's place (m)"}
out vec3 vP;
${SKY_LIB}
${BIL}
${WATER_RISE}
${tiles ? TILE_VERTEX : ""}
void main() {
${tiles ? "  vec4 tv = tileVertex();\n  vec2 p = tv.xy;\n  float drop = tv.z;" : `  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.y);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = (vec2(float(ix), float(iy)) + corner) * uMesh.x + uMesh.zw;
  float drop = 0.0;`}
  vP = vec3(p, uSea + waterRise(p) - drop);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
  var VS_WATER = waterVertex(false);
  var VS_WATER_TILES = waterVertex(true);
  var waterSource = (mesh) => `${HEAD}
in vec3 vP;
uniform vec3 uEye;
uniform float uGain;
uniform sampler2D uVel;
uniform float uMirror; // 0..1: 0 no reflection, 0.5 water's own (Fresnel), 1 a perfect mirror at every angle
uniform float uVis; // how far one sees into the water, m
uniform vec2 uRes; // the screen's size, pixels
${mesh ? `uniform sampler2D uMirrorTex; // the land and the figure mirrored about the sea, as the camera sees it: premultiplied linear colour, coverage in alpha
uniform mat4 uVP;
uniform float uMirrorOn; // 0 when the eye is under the sea (no mirror to read)` : `uniform sampler2D uFigure; // the figure mirrored about the sea, as the camera sees it: premultiplied linear colour, coverage in alpha (half the screen's size)
uniform vec3 uR; // the camera's right and up, to turn the surface normal into a shift on the screen
uniform vec3 uU;
uniform float uFigureOn;`}
out vec4 o;
${WORLD}
void main() {
  vec3 P = vP;
  vec3 V = P - uEye;
  float dist = length(V);
  vec3 rd = V / dist;
  vec2 pp = P.xy;
  if (length(pp - DOM * 0.5) > WORLD_R) discard; // past the world's edge
  if (uSea - bedAt(pp).x < 0.004) discard; // land
  vec3 cv;
  vec3 nv;
${mesh ? "" : "  if (hitBed(uEye, rd, dist - 0.1, cv, nv) >= 0.0) discard; // the land between the eye and this water hides it"}
  float ins = step(0.0, pp.x) * step(pp.x, DOM) * step(0.0, pp.y) * step(pp.y, DOM);
  float e = 0.06;
  float hx = (bil(uState, SN, pp + vec2(e, 0.0)).x - bil(uState, SN, pp - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (bil(uState, SN, pp + vec2(0.0, e)).x - bil(uState, SN, pp - vec2(0.0, e)).x) / (2.0 * e);
  float sx = (bil(uVel, ${COARSE}.0, pp + vec2(e, 0.0)).z - bil(uVel, ${COARSE}.0, pp - vec2(e, 0.0)).z) / (2.0 * e);
  float sy = (bil(uVel, ${COARSE}.0, pp + vec2(0.0, e)).z - bil(uVel, ${COARSE}.0, pp - vec2(0.0, e)).z) / (2.0 * e);
  vec3 N = normalize(vec3((-hx * uGain * 1.4 - sx) * ins, (-hy * uGain * 1.4 - sy) * ins, 1.0));
  // stones in a current: a disturbed wake behind land the flow passes (land just upstream), in the normal; made by the land and the current, with no item
  vec2 uc = bil(uVel, ${COARSE}.0, pp).xy;
  float sp = length(uc);
  vec2 fd = uc / max(sp, 1e-3);
  float run = smoothstep(0.25, 0.7, sp);
  float lee = 0.0;
  for (int k = 1; k <= 6; k++) lee = max(lee, step(uSea - 0.02, bedAt(pp - fd * 0.3 * float(k)).x) * (1.0 - float(k - 1) / 6.0));
  vec3 wn3 = noised(pp * 3.2 - uc * uTime * 0.6);
  N = normalize(N + vec3(wn3.yz * 0.1 * lee * run, 0.0));
  // a pixel's footprint on the water (m): detail finer than it is filtered out, as a texture's mip levels are. Unfiltered, far or grazing water picked one random
  // ripple per pixel, and neighbours reflected sky and bank by turns: white static (Shawn). The field's own slope (10 cm cells) eases toward flat as the
  // footprint passes a few cells; each wind layer fades as the footprint passes a quarter of its wavelength
  float foot = max(length(dFdx(pp)), length(dFdy(pp)));
  N = normalize(mix(N, vec3(0.0, 0.0, 1.0), 0.85 * smoothstep(0.15, 0.8, foot)));
  // the wind: a micro layer of small ripples, stretched across the wind and carried along it (capillary ripples), stronger as the wind is
  float wk = clamp(uWind / 12.0, 0.0, 1.0);
  vec2 wd = normalize(uWindDir + vec2(1e-4, 0.0));
  vec2 wp = vec2(dot(pp, wd), dot(pp, vec2(-wd.y, wd.x)));
  vec3 w1 = noised(vec2(wp.x * 5.0 - uTime * (0.6 + 0.15 * uWind), wp.y * 12.0));
  vec3 w2 = noised(vec2(wp.x * 11.0 - uTime * (1.1 + 0.3 * uWind), wp.y * 26.0 + 4.0));
  float f1 = 1.0 - smoothstep(0.06, 0.15, foot); // w1: about 0.5 m across the wind
  float f2 = 1.0 - smoothstep(0.03, 0.07, foot); // w2: about 0.24 m
  vec2 wn = (w1.yz * vec2(5.0, 12.0) * 0.35 * f1 + w2.yz * vec2(11.0, 26.0) * 0.15 * f2) * (0.002 + 0.012 * wk) * smoothstep(0.0, 1.0, wk * 6.0);
  N = normalize(N + vec3((wd * wn.x - vec2(-wd.y, wd.x) * wn.y), 0.0));
  float cosi = clamp(dot(-rd, N), 0.001, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 rl = reflect(rd, N);
  rl.z = max(rl.z, 0.02);
  rl = normalize(rl);
${mesh ? `  vec3 refl = sky(rl);
  if (uMirrorOn > 0.5) {
    // the mirror picture is the land seen from the eye's image under the sea; the ray this ripple reflects, mirrored, goes down from P: its point a few metres on is where the picture shows what the ray meets.
    // The level water's own pixel is the screen's (the lean is zero); the lean moves it as the ripple bends the ray. The mip level is the flat water's: the lean's jitter must not blur it
    vec4 q = uVP * vec4(P + vec3(rl.xy, -rl.z) * (3.0 + 0.3 * dist), 1.0);
    vec2 uv0 = gl_FragCoord.xy / uRes;
    vec2 uv = q.w > 0.05 ? q.xy / q.w * 0.5 + 0.5 : uv0;
    vec4 m = textureGrad(uMirrorTex, uv, dFdx(uv0), dFdy(uv0));
    refl = refl * (1.0 - m.a) + m.rgb;
  }` : `  vec3 refl = world(P + N * 0.03, rl, 80.0);
  if (uFigureOn > 0.5) {
    vec3 dn = N - vec3(0.0, 0.0, 1.0); // the ripple's lean breaks the figure up as it does the sky
    vec4 fig = texture(uFigure, gl_FragCoord.xy / uRes + 0.4 * vec2(dot(dn, uR), dot(dn, uU)));
    refl = refl * (1.0 - fig.a) + fig.rgb;
  }`}
  vec3 rf = refract(rd, N, 1.0 / 1.33);
  vec3 cov;
  vec3 nb;
  float t2 = hitBed(P - N * 0.02, rf, 5.0, cov, nb);
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * max(t2, 0.0) * (16.0 / max(uVis, 0.2)));
  vec3 lightC = uLightCol * max(dot(N, normalize(uLightDir)), 0.0) * personShadow(P, N);
  vec3 body = vec3(0.14, 0.28, 0.42) * (1.5 * lightC + 0.22 * sky(N) + 0.03); // the water's own diffuse: light scattered in it, lit by the same normal
  vec3 deep = vec3(0.004, 0.028, 0.034) + body;
  vec3 refr;
  if (t2 < 0.0) {
    refr = deep;
  } else {
    vec3 bedc = shadeLand(P + rf * t2, cov, nb);
    refr = bedc * 1.5 * absorb + deep * (1.0 - absorb) * 1.6;
  }
  float F = clamp(fres * 1.15 + 0.03, 0.0, 1.0);
  float R = uMirror < 0.5 ? F * uMirror * 2.0 : mix(F, 1.0, (uMirror - 0.5) * 2.0);
  vec3 c = mix(refr, refl, R);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var FS_WATER = waterSource(false);
  var FS_WATER_MESH = waterSource(true);
  var VS_PERSON = `${HEAD}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
uniform mat4 uVP;
uniform vec3 uPlace;
uniform float uYaw;
uniform float uMirrorSea; // 0 draws the figure; else the sea level + 1000: it is drawn mirrored about the sea plane, for the water's reflection
out vec3 vP;
out vec3 vN;
out float vZ; // the height the point has before it is mirrored
void main() {
  float c = cos(uYaw);
  float s = sin(uYaw);
  vec3 p = vec3(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c, aPos.z) + uPlace;
  vN = vec3(aNor.x * c - aNor.y * s, aNor.x * s + aNor.y * c, aNor.z);
  vZ = p.z;
  if (uMirrorSea > 0.0) {
    p.z = 2.0 * (uMirrorSea - 1000.0) - p.z;
    vN.z = -vN.z;
  }
  vP = p;
  gl_Position = uVP * vec4(p, 1.0);
}`;
  var personSource = (mesh) => `${HEAD}
in vec3 vP;
in vec3 vN;
in float vZ;
uniform vec3 uEye;
uniform float uMirrorSea;
out vec4 o;
${WORLD}
void main() {
  if (uMirrorSea > 0.0) {
    if (vZ < uMirrorSea - 1000.0) discard; // below the sea there is nothing to reflect
  }${mesh ? "" : ` else {
    vec3 V = vP - uEye;
    float dist = length(V);
    vec3 cv;
    vec3 nv;
    if (hitBed(uEye, V / dist, dist - 0.12, cv, nv) >= 0.0) discard; // the land between the eye and the figure hides it
  }`}
  vec3 n = normalize(vN);
  vec3 alb = pow(vec3(0.0, 146.0, 214.0) / 255.0, vec3(2.2)); // Smurf blue
  float lit = max(dot(n, normalize(uLightDir)), 0.0);
  vec3 c = alb * (lit * uLightCol + 0.35 * sky(n) + 0.02);
  o = uMirrorSea > 0.0 ? vec4(c, 1.0) : vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var FS_PERSON = personSource(false);
  var FS_PERSON_MESH = personSource(true);
  var VS_SHADOW = `${HEAD}
layout(location = 0) in vec3 aPos;
uniform mat4 uVP;
uniform vec3 uPlace;
uniform float uYaw;
void main() {
  float c = cos(uYaw);
  float s = sin(uYaw);
  vec3 p = vec3(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c, aPos.z) + uPlace;
  gl_Position = uVP * vec4(p, 1.0);
}`;
  var FS_SHADOW = `${HEAD}
out vec4 o;
void main() {
  o = vec4(0.0);
}`;
  var VS_LAND = `${HEAD}
uniform mat4 uVP;
uniform sampler2D uBed;
out vec3 vP;
${BIL}
${TILE_VERTEX}
void main() {
  vec4 tv = tileVertex();
  float z = tv.w > 0.5 ? SLAB : bil(uBed, GRID, tv.xy).x - tv.z;
  vP = vec3(tv.xy, z);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
  var FS_LAND = `${HEAD}
in vec3 vP;
uniform float uClipBelow;
uniform float uLinear;
out vec4 o;
${WORLD}
void main() {
  if (vP.z < uClipBelow) discard;
  vec4 b = bedAt(vP.xy);
  float e = 0.2; // two texels and more: a wall slanting across the grid has a smooth normal, not one that steps with the texels
  vec3 n = normalize(vec3(bedAt(vP.xy - vec2(e, 0.0)).x - bedAt(vP.xy + vec2(e, 0.0)).x, bedAt(vP.xy - vec2(0.0, e)).x - bedAt(vP.xy + vec2(0.0, e)).x, 2.0 * e));
  vec3 c = shadeLand(vP, b.yzw, n);
  o = uLinear > 0.5 ? vec4(c, 1.0) : vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var VS_BACK = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}`;
  var FS_BACK = `${HEAD}
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec2 uTan;
uniform vec2 uRes;
out vec4 o;
${SKY_LIB}
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uF + uR * (q.x * uTan.x) + uU * (q.y * uTan.y));
  vec3 c = sky(rd);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var WALL_SEGS = 512;
  var VS_WALL = `${HEAD}
uniform mat4 uVP;
out vec3 vP;
out float vDepth; // m below the surface
${SKY_LIB}
${BIL}
${WATER_RISE}
void main() {
  int seg = gl_VertexID / 2;
  bool top = (gl_VertexID - seg * 2) == 1;
  float a = float(seg) * ${2 * Math.PI / WALL_SEGS};
  vec2 p = DOM * 0.5 + WORLD_R * vec2(cos(a), sin(a));
  float bed = bil(uBed, GRID, p).x;
  float wet = step(0.004, uSea - bed);
  float surface = max(uSea + waterRise(p), bed);
  float z0 = bed - 0.05 * wet;
  float z1 = mix(z0, surface, wet);
  vDepth = surface - (top ? z1 : z0);
  vP = vec3(p, top ? z1 : z0);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
  var FS_WALL = `${HEAD}
in vec3 vP;
in float vDepth;
uniform float uVis;
out vec4 o;
${WORLD}
void main() {
  vec3 N = vec3(normalize(vP.xy - DOM * 0.5), 0.0);
  vec3 lightC = uLightCol * max(dot(N, normalize(uLightDir)), 0.0);
  vec3 body = vec3(0.14, 0.28, 0.42) * (1.5 * lightC + 0.22 * sky(N) + 0.03);
  vec3 deep = vec3(0.004, 0.028, 0.034) + body;
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * vDepth * (16.0 / max(uVis, 0.2)));
  vec3 c = deep * (0.3 + 0.7 * absorb) * 1.6;
  float line = 1.0 - smoothstep(0.0, 0.04, vDepth);
  c = mix(c, 0.5 * sky(vec3(0.0, 0.0, 1.0)) + 0.5 * body * 1.6, 0.6 * line);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

  // src/phylomorph/water/current.ts
  var G = 9.81;
  var SWEEPS = 1800;
  var SETTLED = 1e-4;
  function currentOf(bed, w, warm) {
    const N2 = COARSE;
    const B = GRID / N2;
    if (!Number.isInteger(B))
      throw new Error(`the current's grid (${N2}) does not divide the wave field's (${GRID}): ${B} texels a cell`);
    const h = DOMAIN / N2;
    const out = new Float32Array(N2 * N2 * 4);
    const notes2 = [];
    let solved;
    const middle = DOMAIN / 2;
    let on = false;
    const courses = w.courses.filter((c) => c.length >= 2);
    if (w.ends ? w.ends.length > 0 : w.flow > 0 && courses.length) {
      const depth = new Float32Array(N2 * N2);
      for (let j = 0; j < N2; j++)
        for (let i = 0; i < N2; i++) {
          let sum = 0;
          let landN = 0;
          for (let b = 0; b < B; b++)
            for (let a = 0; a < B; a++) {
              const d = w.sea - bed[((j * B + b) * GRID + (i * B + a)) * 4];
              if (d < 0.01) landN++;
              else sum += d;
            }
          depth[j * N2 + i] = landN > 0.3 * B * B ? 0 : sum / (B * B - landN);
        }
      const S = new Float32Array(N2 * N2);
      let ok = true;
      const ends = w.ends ?? courses.flatMap((c) => [
        { at: c[0], q: w.flow },
        { at: c[c.length - 1], q: -w.flow }
      ]);
      for (const {
        at: [px, pz],
        q,
        within
      } of ends) {
        const x = middle + px;
        const y = middle + pz;
        const wgt = new Float32Array(N2 * N2);
        let tot = 0;
        const rOf = (c) => Math.hypot((c % N2 + 0.5) * h - middle, (Math.floor(c / N2) + 0.5) * h - middle);
        let seed = -1;
        let sd = Infinity;
        for (let c = 0; c < N2 * N2; c++) {
          if (depth[c] <= 0) continue;
          const d = Math.hypot((c % N2 + 0.5) * h - x, (Math.floor(c / N2) + 0.5) * h - y);
          if (d < sd) {
            sd = d;
            seed = c;
          }
        }
        if (seed >= 0 && sd < 3) {
          const inner = Math.min(rOf(seed), middle - 0.5) - 1.5;
          const stack = [seed];
          wgt[seed] = 1;
          while (stack.length) {
            const c = stack.pop();
            tot += h * h;
            const ci = c % N2;
            for (const o of [ci > 0 ? c - 1 : -1, ci < N2 - 1 ? c + 1 : -1, c - N2, c + N2]) {
              if (o < 0 || o >= N2 * N2 || wgt[o] || depth[o] <= 0) continue;
              if (within === void 0 ? rOf(o) < inner : Math.hypot((o % N2 + 0.5) * h - x, (Math.floor(o / N2) + 0.5) * h - y) > within)
                continue;
              wgt[o] = 1;
              stack.push(o);
            }
          }
        }
        if (tot < 1e-6) {
          notes2.push(
            `the flow's course starts or ends at (${px.toFixed(1)}, ${pz.toFixed(1)}) m, which is not in the water, so there is no inflow current`
          );
          ok = false;
          break;
        }
        for (let k = 0; k < N2 * N2; k++) S[k] = S[k] + q * wgt[k] / tot;
      }
      if (ok) {
        const phi = warm && warm.length === N2 * N2 ? Float32Array.from(warm) : new Float32Array(N2 * N2);
        solved = phi;
        const om = 1.9;
        const kf = (a, b) => Math.min(depth[a], depth[b]);
        let sweeps = 0;
        for (let it = 0; it < SWEEPS; it++) {
          sweeps++;
          let change = 0;
          for (let j = 0; j < N2; j++)
            for (let i = 0; i < N2; i++) {
              const c = j * N2 + i;
              if (depth[c] <= 0) continue;
              let kk = 0;
              let acc = 0;
              if (i > 0) {
                const k = kf(c, c - 1);
                kk += k;
                acc += k * phi[c - 1];
              }
              if (i < N2 - 1) {
                const k = kf(c, c + 1);
                kk += k;
                acc += k * phi[c + 1];
              }
              if (j > 0) {
                const k = kf(c, c - N2);
                kk += k;
                acc += k * phi[c - N2];
              }
              if (j < N2 - 1) {
                const k = kf(c, c + N2);
                kk += k;
                acc += k * phi[c + N2];
              }
              if (kk <= 0) continue;
              const g = (acc - S[c] * h * h) / kk;
              const step = om * (g - phi[c]);
              phi[c] = phi[c] + step;
              if (Math.abs(step) > change) change = Math.abs(step);
            }
          if (change < SETTLED) break;
        }
        let peak = 0;
        for (let j = 0; j < N2; j++)
          for (let i = 0; i < N2; i++) {
            const c = j * N2 + i;
            if (depth[c] <= 0) continue;
            const face2 = (o) => kf(c, o) > 0 ? (phi[o] - phi[c]) / h : 0;
            const ux = 0.5 * ((i < N2 - 1 ? face2(c + 1) : 0) - (i > 0 ? face2(c - 1) : 0));
            const uy = 0.5 * ((j < N2 - 1 ? face2(c + N2) : 0) - (j > 0 ? face2(c - N2) : 0));
            out[c * 4] = ux;
            out[c * 4 + 1] = uy;
            peak = Math.max(peak, Math.hypot(ux, uy));
          }
        notes2.push(
          `current: ${w.ends ? ends.reduce((a, e) => a + Math.max(e.q, 0), 0) : w.flow} m3/s, fastest ${peak.toFixed(2)} m/s (${sweeps} sweeps)`
        );
        on = true;
      }
    }
    for (const v of w.vortices) {
      on = true;
      const vx = middle + v.distance * Math.cos(v.angle * Math.PI / 180);
      const vy = middle + v.distance * Math.sin(v.angle * Math.PI / 180);
      const core2 = v.radius * v.radius;
      for (let j = 0; j < N2; j++)
        for (let i = 0; i < N2; i++) {
          const dx = (i + 0.5) * h - vx;
          const dy = (j + 0.5) * h - vy;
          const r2 = dx * dx + dy * dy;
          if (r2 > 100 * core2) continue;
          const k = 1 / (2 * Math.PI * (r2 + core2));
          const c = (j * N2 + i) * 4;
          const ut = v.circulation * k;
          const ur = v.rate * k;
          const ux = -dy * ut + dx * ur;
          const uy = dx * ut + dy * ur;
          out[c] = out[c] + ux;
          out[c + 1] = out[c + 1] + uy;
          const speed2 = (ut * ut + ur * ur) * r2;
          out[c + 2] = out[c + 2] - speed2 / (2 * G) + 0.012 * v.rate * Math.exp(-r2 / (2 * 1.7 * 1.7 * core2));
        }
    }
    return { on, data: out, notes: notes2, ...solved ? { phi: solved } : {} };
  }

  // src/phylomorph/water/ranges.ts
  var COMPONENTS = 6;
  var WANDER = [9, 34];
  var isRanged = (x) => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === "number");
  var boundsOf = (r) => isRanged(r) ? [Math.min(...r), Math.max(...r)] : [r, r];
  var midOf = (r) => {
    const [lo, hi] = boundsOf(r);
    return (lo + hi) / 2;
  };
  function checkedRange(x, what, dflt, say) {
    if (typeof x === "number" && Number.isFinite(x)) return x;
    if (isRanged(x) && x.every(Number.isFinite)) {
      if (x[0] > x[1]) {
        say(`${what} is the range ${x[0]} to ${x[1]}, with its low above its high: used ${x[1]} to ${x[0]}`);
        return [x[1], x[0]];
      }
      return x;
    }
    say(`${what} is ${JSON.stringify(x)}, not a number or a range: used ${dflt}`);
    return dflt;
  }
  function stream(seed, key) {
    let h = 2166136261 ^ Math.imul(seed | 0, 2654435761);
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    let a = h >>> 0;
    return () => {
      a = a + 1831565813 >>> 0;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function componentsOf(r, seed, key, n = COMPONENTS) {
    const [lo, hi] = boundsOf(r);
    if (lo === hi) return [lo];
    const rnd = stream(seed, key);
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order.map((o) => lo + (hi - lo) * (o + rnd()) / n);
  }
  function partsOf(spec, seed, n = COMPONENTS) {
    const of = {};
    const ranged = Object.values(spec).some((r) => {
      const [lo, hi] = boundsOf(r);
      return lo !== hi;
    });
    const k = ranged ? n : 1;
    for (const [key, r] of Object.entries(spec)) {
      const v = componentsOf(r, seed, key, k);
      of[key] = v.length === k ? v : Array.from({ length: k }, () => v[0]);
    }
    const rnd = stream(seed, "phase");
    return {
      n: k,
      phase: Array.from({ length: k }, () => ranged ? rnd() * 2 * Math.PI : 0),
      weight: 1 / Math.sqrt(k),
      of
    };
  }
  var signalOf = (r, seed, key) => {
    const [lo, hi] = boundsOf(r);
    if (lo === hi) return void 0;
    const period = componentsOf(WANDER, seed, `${key}.period`);
    const rnd = stream(seed, `${key}.phase`);
    return { lo, hi, period, phase: period.map(() => rnd() * 2 * Math.PI) };
  };
  function signalAt(s, fallback2, t) {
    if (!s) return fallback2;
    let x = 0;
    for (let i = 0; i < s.period.length; i++)
      x += Math.sin(2 * Math.PI * t / s.period[i] + s.phase[i]);
    return s.lo + (s.hi - s.lo) * (0.5 + 0.5 * Math.tanh(0.8 * x / Math.sqrt(s.period.length / 2)));
  }
  var levelOf = (r, seed, key) => {
    const signal = signalOf(r, seed, key);
    return { value: midOf(r), ...signal ? { signal } : {} };
  };
  var tideLevel = (p, t) => {
    let s = 0;
    for (let i = 0; i < p.range.length; i++) {
      const T = p.period[i];
      s += tideAt(p.range[i], T, t + p.phase[i] * T / (2 * Math.PI));
    }
    return s * p.weight;
  };

  // src/phylomorph/water/features.ts
  var SURFACE_SHAPE = { turbulent: [0.8, 1], ripple: [0.4, 4] };
  var isSurface = (w) => w.kind === "turbulent" || w.kind === "ripple";
  var isCalm = (w) => w.kind === "calm";
  var isDrop = (w) => w.kind === "wave" || w.kind === "cascade";
  var isVortex = (w) => w.kind === "whirlpool" || w.kind === "boil";
  var WATER_PRESETS = {
    point: {
      label: "Point wavemaker",
      help: "A point that sends out rings",
      make: (distance, angle) => ({
        kind: "wavemaker",
        distance,
        angle,
        period: 0.9,
        height: 0.035,
        pulse: false,
        length: 0,
        along: 0
      })
    },
    line: {
      label: "Line wavemaker",
      help: "A line that sends out parallel crests",
      make: (distance, angle) => ({
        kind: "wavemaker",
        distance,
        angle,
        period: 0.9,
        height: 0.035,
        pulse: false,
        length: 8,
        along: 90
      })
    },
    whirlpool: {
      label: "Whirlpool",
      help: "A funnel that swirls the waves",
      make: (distance, angle) => ({
        kind: "whirlpool",
        distance,
        angle,
        circulation: 10,
        rate: 0,
        radius: 1,
        how: "over"
      })
    },
    boil: {
      label: "Boil",
      help: "An upwelling that domes and spreads",
      make: (distance, angle) => ({ kind: "boil", distance, angle, circulation: 0, rate: 6, radius: 1, how: "mean" })
    },
    calm: {
      label: "Calm",
      help: "Calms the water: waves and chop die inside it",
      make: (distance, angle) => ({ kind: "calm", distance, angle, radius: 3, how: "mean", damping: 0.7 })
    },
    turbulent: {
      label: "Turbulent",
      help: "Rough water, ridged",
      make: (distance, angle) => ({
        kind: "turbulent",
        distance,
        angle,
        radius: 3,
        how: "mean",
        amplitude: 0.9,
        frequency: 0.5
      })
    },
    ripple: {
      label: "Ripples",
      help: "Long streaks along the current",
      make: (distance, angle) => ({
        kind: "ripple",
        distance,
        angle,
        radius: 3,
        how: "mean",
        amplitude: 0.12,
        frequency: 0.9
      })
    },
    wave: {
      label: "Wave",
      help: "A standing crest across the current",
      make: (distance, angle) => ({ kind: "wave", distance, angle, radius: 3, how: "mean", height: 0.5, direction: 0 })
    },
    cascade: {
      label: "Cascade",
      help: "A fall in the level, with a plunge pool below",
      make: (distance, angle) => ({ kind: "cascade", distance, angle, radius: 3, how: "mean", height: 0.9 })
    }
  };
  var VORTEX_DISC = 3;
  var RADIUS_MIN = 0.5;
  var RADIUS_MAX = DOMAIN / 2;
  var WATER_PRESET_IDS = Object.keys(WATER_PRESETS);
  var waterPresetOf = (w) => w.kind === "wavemaker" ? w.length ? "line" : "point" : w.kind;
  var SURF = ["kind", "distance", "angle", "radius", "how", "amplitude", "frequency", "churn"];
  var DROP = ["kind", "distance", "angle", "radius", "how", "height"];
  var VORT = ["kind", "distance", "angle", "circulation", "rate", "radius", "how"];
  var KEYS = {
    wavemaker: ["kind", "distance", "angle", "period", "height", "pulse", "length", "along"],
    whirlpool: VORT,
    boil: VORT,
    calm: ["kind", "distance", "angle", "radius", "how", "damping"],
    turbulent: SURF,
    ripple: SURF,
    wave: [...DROP, "direction"],
    cascade: DROP
  };
  var KIND_PRESET = {
    wavemaker: "point",
    whirlpool: "whirlpool",
    boil: "boil",
    calm: "calm",
    turbulent: "turbulent",
    ripple: "ripple",
    wave: "wave",
    cascade: "cascade"
  };
  var throwing2 = (m) => {
    throw new Error(m);
  };
  function generatorsOf(items, say = throwing2) {
    const waves = [];
    const vortices = [];
    const river = [];
    items.forEach((w, i) => {
      const label = `${WATER_PRESETS[waterPresetOf(w)].label} ${i + 1}`;
      const at2 = (k, v, dflt) => checkedRange(v, `${label} ${k}`, dflt, say);
      const b = { label, distance: w.distance, angle: w.angle };
      if (w.kind === "wavemaker") {
        const period = at2("period", w.period, 0.9);
        const height = levelOf(at2("height", w.height, 0.035), i, "height");
        const parts = partsOf({ period }, i);
        waves.push({
          label,
          distance: w.distance,
          angle: w.angle,
          period: midOf(period),
          height: height.value,
          pulse: w.pulse,
          ...w.length ? { length: w.length, along: w.along } : {},
          ...parts.n > 1 ? { parts: { period: parts.of["period"], phase: parts.phase, weight: parts.weight } } : {},
          ...height.signal ? { heightSignal: height.signal } : {}
        });
      } else if (w.kind === "whirlpool" || w.kind === "boil") {
        vortices.push({
          distance: w.distance,
          angle: w.angle,
          circulation: w.circulation,
          rate: w.rate,
          radius: w.radius
        });
        river.push({ ...b, kind: "vortex", radius: w.radius, how: w.how, circulation: w.circulation });
      } else if (w.kind === "calm") {
        river.push({ ...b, kind: "calm", radius: w.radius, how: w.how, damping: w.damping });
      } else if (w.kind === "turbulent" || w.kind === "ripple") {
        const [turbulence, stretch] = SURFACE_SHAPE[w.kind];
        const amplitude = levelOf(at2("amplitude", w.amplitude, 0.5), i, "amplitude");
        const frequency = levelOf(at2("frequency", w.frequency, 0.5), i, "frequency");
        river.push({
          ...b,
          kind: "surface",
          radius: w.radius,
          how: w.how,
          amplitude: amplitude.value,
          frequency: frequency.value,
          turbulence,
          stretch,
          churn: w.churn ?? 1,
          ...amplitude.signal || frequency.signal ? {
            signals: {
              ...amplitude.signal ? { amplitude: amplitude.signal } : {},
              ...frequency.signal ? { frequency: frequency.signal } : {}
            }
          } : {}
        });
      } else if (w.kind === "wave" || w.kind === "cascade") {
        const height = levelOf(at2("height", w.height, 0.5), i, "height");
        river.push({
          ...b,
          kind: "drop",
          radius: w.radius,
          how: w.how,
          height: height.value,
          shape: w.kind,
          direction: w.kind === "wave" ? w.direction ?? 0 : 0,
          ...height.signal ? { signals: { height: height.signal } } : {}
        });
      }
    });
    return { waves, vortices, river };
  }

  // src/phylomorph/terrain/cells.glsl
  var cells_default = "// cells.glsl: our own, from Worley's cellular noise (1996) and Quilez's smooth Voronoi article. One feature point per lattice cell, moved by `jitter`.\n// Uniforms uV (the op's order): mode (0 F1, 1 F2-F1, 2 smooth, 3 peak, 4 blocks), scale (cell size, m; the grid is land-centred), jitter (0 a plain grid .. 1 free), sharpness (0..1), branching (not read), height (m), octaves, gain (each octave's height relative to the one below). uSeed shifts the points.\n// F1 (distance to the nearest point) makes basins ringed by ridges; F2-F1 is 0 on the border between two cells, so its inverse gives sharp ridgelines\n// with a little height per cell; smooth blends each cell's own random height with weights exp(-k d^2), which gives flat plateaus and soft cliffs.\nvec2 chash2(vec2 c, float seed) {\n  uvec2 q = uvec2(ivec2(c) + 4096) * uvec2(1597334677u, 3812015801u) ^ uvec2(uint(seed * 7.0 + 3.0) * 2654435761u, 374761393u);\n  q = (q.x ^ q.y) * uvec2(1103515245u, 134775813u) ^ q.yx;\n  q = (q ^ (q >> 15)) * uvec2(2246822519u, 3266489917u);\n  q ^= q >> 13;\n  return vec2(q) / 4294967296.0;\n}\n// blocks: each cell a flat face with its own height and tilt; sharpness rounds the edge (0 wide and soft, 1 sharp); a crack where F2-F1 is near 0 (granite and gneiss, weathered blocks).\n// One octave, in cell units (p already holds the seed's and the octave's shift); the result is about -1..1 of the height.\nfloat cellsOne(vec2 p, float mode, float jit, float sharp, float fp) {\n  vec2 ip = floor(p), f = p - ip;\n  float f1 = 8.0, f2 = 8.0, hc = 0.0, num = 0.0, den = 0.0;\n  vec2 oc = vec2(0.0), tc = vec2(0.5), oc2 = vec2(0.0), tc2 = vec2(0.5), ot = vec2(0.5);\n  float hc2 = 0.0;\n  float k = mix(6.0, 80.0, sharp);\n  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {\n    vec2 g = vec2(float(i), float(j)), h = chash2(ip + g, uSeed);\n    vec2 o = g + 0.5 + jit * (h - 0.5);\n    float d = length(o - f), cellH = chash2(ip + g + 91.0, uSeed + 3.0).x;\n    if (mode > 3.5) ot = chash2(ip + g + 53.0, uSeed + 7.0);\n    if (d < f1) { f2 = f1; hc2 = hc; oc2 = oc; tc2 = tc; f1 = d; hc = cellH; oc = o; tc = ot; } else if (d < f2) { f2 = d; hc2 = cellH; oc2 = o; tc2 = ot; }\n    float w = exp(-k * d * d);\n    num += w * cellH; den += w;\n  }\n  float r;\n  if (mode < 0.5) r = pow(clamp(f1 / 0.8, 0.0, 1.5), mix(2.2, 0.6, sharp));\n  else if (mode < 1.5) { float w = mix(0.5, 0.06, sharp); r = pow(1.0 - clamp((f2 - f1) / w, 0.0, 1.0), 1.0 + sharp) + 0.3 * hc; }\n  else if (mode < 2.5) r = num / max(den, 1e-6);\n  else if (mode < 3.5) r = max(1.0 - f1 / 0.75, 0.0) * (0.3 + 0.7 * hc); // peak: one cone per cell, a random height each\n  else {\n    // a plane per cell; across a border the two planes meet at their midpoint, over at least two footprints (fp, in cell units), so the step is resolved, not aliased on the sample grid\n    // the edge rounds only in a band near the border (F2-F1 small), the band narrower as sharpness grows; one even groove (0.08 cell wide, 0.12 of the height deep, neither under two footprints) along every border\n    float d = f2 - f1, band = mix(0.35, 0.06, sharp), w = max(band, 2.0 * fp), gw = max(0.08, 2.0 * fp);\n    float p1 = (hc - 0.5) + dot((tc - 0.5) * 0.8, f - oc), p2 = (hc2 - 0.5) + dot((tc2 - 0.5) * 0.8, f - oc2);\n    float round_ = 1.0 - smoothstep(0.0, band, d), groove = 1.0 - smoothstep(0.0, gw, d);\n    r = mix(p2, p1, 0.5 + 0.5 * smoothstep(0.0, w, d)) - 0.1 * round_ * round_ - 0.12 * groove;\n  }\n  return r;\n}\n// The octaves a sample `fine` metres wide shows (an octave whole: at least two footprints across) and one `coarse` metres wide did not; coarse <= 0: every octave the fine one shows.\n// The first octave is the plain land (one octave: what cells always was). Octaves left out for being finer go nowhere yet.\n// Octaves left out are not lost: cellsRelief(fine) is their slope variance (the relief), set in gR.\nfloat cellsRelief(float fine) {\n  float scale = uV[1], gain = uV[7];\n  int oct = int(uV[6]);\n  float v = 0.0, a = uV[5];\n  for (int o = 0; o < 8; o++) {\n    if (o >= oct) break;\n    float size = scale / exp2(float(o));\n    if (resolved(size, fine) < 1.0) { float s = RELIEF_K * a / size; v += s * s; }\n    a *= gain;\n  }\n  return v;\n}\nfloat cellsOctaves(vec2 uv, float fine, float coarse) {\n  float mode = uV[0], scale = uV[1], jit = uV[2], sharp = uV[3], gain = uV[7];\n  int oct = int(uV[6]);\n  float sum = 0.0, amp = 1.0;\n  for (int o = 0; o < 8; o++) {\n    if (o >= oct) break;\n    float size = scale / exp2(float(o));\n    if (resolved(size, fine) < 1.0) break;\n    vec2 sh = vec2(uSeed * 13.7, uSeed * 5.3) + float(o) * vec2(31.7, 17.3);\n    if ((coarse <= 0.0 || resolved(size, coarse) < 1.0) && gMax > 0) {\n      gMax--;\n      sum += amp * cellsOne(uv / size + sh, mode, jit, sharp, fine / size);\n    } else if (mode > 3.5 && coarse > 0.0 && gUp.z > 0.0 && size < 64.0 * coarse && gMax > 0) {\n      // blocks have edges and grooves far finer than the cell, and the level above holds this octave smoothed by its interpolation: add the exact function less that interpolation\n      // (the exact function at the level above's texel centres round the sample, blended by the weights that level is read with), so this level carries the edges it can show\n      gMax--;\n      vec2 t = (uv - gUp.xy) / gUp.z * gUp.w + 0.5 * gUp.w - 0.5, b = floor(t);\n      vec4 wx = crWeights(t.x - b.x), wy = crWeights(t.y - b.y);\n      float interp = 0.0;\n      for (int j = 0; j < 4; j++) for (int k = 0; k < 4; k++) {\n        vec2 c = clamp(b + vec2(float(k - 1), float(j - 1)), 0.0, gUp.w - 1.0);\n        vec2 at = gUp.xy + (c + 0.5 - 0.5 * gUp.w) * (gUp.z / gUp.w);\n        interp += wx[k] * wy[j] * cellsOne(at / size + sh, mode, jit, sharp, fine / size);\n      }\n      sum += amp * (cellsOne(uv / size + sh, mode, jit, sharp, fine / size) - interp);\n    }\n    amp *= gain;\n  }\n  gR = cellsRelief(fine);\n  return sum * uV[5]; // metres: uV[5] is height\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  fragColor = vec4(cellsOctaves((fragCoord / iResolution.xy / uSize - 0.5 + 0.5 * uOff) * 2.0, footprint, 0.0), 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/cone.glsl
  var cone_default = "// cone.glsl: our own. A cone of land: `height` (m) at its centre, falling straight to 0 at `radius`. The centre is `distance` from the middle of the land (0..1, in L, the land's radius) at `angle`\n// (degrees, 0 along +x, increasing toward +z); radius is in L. Uniforms uV: distance, angle, radius, height.\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));\n  fragColor = vec4(max(1.0 - length(p - c) / uV[2], 0.0) * uV[3], 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/flat.glsl
  var flat_default = "// flat.glsl: our own. A plain level land, tilted by `slope` (degrees) to rise toward `angle` (degrees, 0 along +x, increasing toward +z) from the middle. Uniforms uV: level, slope, angle.\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  fragColor = vec4(uV[0] + tan(radians(uV[1])) * dot(p, vec2(cos(radians(uV[2])), sin(radians(uV[2])))), 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/island.glsl
  var island_default = "// island.glsl: our own. A round plateau that falls smoothly to 0 toward its edge. Put like a cone: `distance` (in L) from the middle at `angle` (degrees); radius is where it reaches 0\n// (in L); falloff is how much of that radius the fall takes. Uniforms uV: distance, angle, radius, falloff, height (m).\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));\n  fragColor = vec4(1.0 - smoothstep(uV[2] * (1.0 - uV[3]), uV[2], length(p - c)) * uV[4], 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/noise.glsl
  var noise_default = "// noise.glsl: our own. One parameterised height noise for the page's `noise` op. Uniforms (uV, in the op's order): type (0 value, 1 gradient),\n// scale (size of the first feature, in L: the land's radius), octaves, gain (each octave's height relative to the one below: roughness), ridge (0 rounded .. 1 sharp\n// crests: a blend of the plain noise and 1-|noise|, squared), damping (Elevated's slope damping: an octave is divided by 1 + damping * |slope\n// below|^2), warp (domain warp), peaks (Musgrave's detail on peaks: an octave is weighted by the ridge below it). uSeed shifts the hash.\nuint nhash(int ix, int iy, int seed) {\n  uint h = uint(ix) * 374761393u ^ uint(iy) * 668265263u ^ uint(seed + 1) * 1442695041u;\n  h = (h ^ (h >> 13)) * 1274126177u;\n  return h ^ (h >> 16);\n}\nvec2 ngrad(int cx, int cy, int seed) {\n  float a = float(nhash(cx, cy, seed)) / 4294967296.0 * 6.283185307;\n  return vec2(cos(a), sin(a));\n}\nfloat nval(int cx, int cy, int seed) { return float(nhash(cx, cy, seed)) / 4294967296.0 * 2.0 - 1.0; }\n// (value, d/dx, d/dy) of the noise at p; the value runs about -1..1\nvec3 noiseD(vec2 p, int seed, bool grad) {\n  vec2 ip = floor(p), f = p - ip;\n  int ix = int(ip.x), iy = int(ip.y);\n  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);\n  vec2 d = 30.0 * f * f * (f - 1.0) * (f - 1.0);\n  if (!grad) {\n    float a = nval(ix, iy, seed), b = nval(ix + 1, iy, seed), c = nval(ix, iy + 1, seed), e = nval(ix + 1, iy + 1, seed);\n    float k = a - b - c + e;\n    return vec3(a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * k, d.x * ((b - a) + k * u.y), d.y * ((c - a) + k * u.x));\n  }\n  vec2 ga = ngrad(ix, iy, seed), gb = ngrad(ix + 1, iy, seed), gc = ngrad(ix, iy + 1, seed), gd = ngrad(ix + 1, iy + 1, seed);\n  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));\n  float k = va - vb - vc + vd;\n  const float S = 1.41;\n  return S * vec3(\n    va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,\n    ga.x + u.x * (gb.x - ga.x) + u.y * (gc.x - ga.x) + u.x * u.y * (ga.x - gb.x - gc.x + gd.x) + d.x * (u.y * k + vb - va),\n    ga.y + u.x * (gb.y - ga.y) + u.y * (gc.y - ga.y) + u.x * u.y * (ga.y - gb.y - gc.y + gd.y) + d.y * (u.x * k + vc - va));\n}\nvec2 nrot(vec2 p) { return vec2(2.0 * (0.8 * p.x - 0.6 * p.y), 2.0 * (0.6 * p.x + 0.8 * p.y)); }\n\n// relief: the slope variance of the octaves a sample `fine` metres wide leaves out (those not whole at it), in closed form: octave o is a wave of height amp * gain^o every scale / 2^o metres,\n// so its slope is about RELIEF_K * height / size, and the variances add (the loop stops being noise: a few multiply-adds)\nfloat noiseRelief(float fine) {\n  int oct = int(uV[2]);\n  float v = 0.0, a = uV[8];\n  for (int o = 0; o < 10; o++) {\n    if (o >= oct) break;\n    float size = uV[1] / exp2(float(o));\n    if (resolved(size, fine) < 1.0) { float s = RELIEF_K * a / size; v += s * s; }\n    a *= uV[3];\n  }\n  return v;\n}\n// The octaves of the noise a sample `fine` metres wide shows (whole: at least two footprints across) and a sample `coarse` metres wide did not; coarse <= 0: every octave the fine one shows\n// (that is the land at a level: noiseLand). The octaves below the band are stepped over, and evaluated only where the next octave reads their slope or ridge (damping, peaks).\nfloat noiseOctaves(vec2 uv, float fine, float coarse) {\n  bool grad = uV[0] > 0.5;\n  int oct = int(uV[2]);\n  float scale = uV[1], gain = uV[3], ridge = uV[4], damping = uV[5], warp = uV[6], peaks = uV[7];\n  int sd = int(uSeed) * 10;\n  vec2 p = uv / scale + vec2(uSeed * 17.31, uSeed * 9.17);\n  if (warp > 0.0) p += warp * 1.2 * vec2(noiseD(p * 0.6 + 3.1, 97, true).x, noiseD(p * 0.6 - 5.7, 98, true).x);\n  float sum = 0.0, amp = 1.0, wt = 1.0;\n  vec2 s = vec2(0.0);\n  for (int o = 0; o < 10; o++) {\n    if (o >= oct) break;\n    float size = scale / exp2(float(o));\n    if (resolved(size, fine) < 1.0) break; // an octave not whole at this footprint (finer than two of them) is left out, not aliased\n    bool shown = coarse <= 0.0 || resolved(size, coarse) < 1.0;\n    if (shown) { if (gMax <= 0) shown = false; else gMax--; } // a fragment adds at most gMax octaves\n    if (shown || damping > 0.0 || peaks > 0.0) {\n      vec3 n = noiseD(p, sd + o, grad);\n      s += n.yz;\n      float r = 1.0 - abs(n.x);\n      r *= r;\n      if (shown) sum += mix(n.x, r, ridge) * amp * mix(1.0, wt, peaks) / (1.0 + damping * dot(s, s));\n      wt = clamp(r * 2.0, 0.0, 1.0);\n    }\n    amp *= gain;\n    p = nrot(p);\n  }\n  gR = noiseRelief(fine);\n  return sum;\n}\nfloat noiseLand(vec2 uv) { return noiseOctaves(uv, footprint, 0.0); }\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  fragColor = vec4(noiseLand((fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff) * uV[8], 0.0, 0.0, 1.0); // metres: uV[8] is the first octave's height; // land-centred, in L\n}\n";

  // src/phylomorph/terrain/path.glsl
  var path_default = "// path.glsl: our own. A path of land: `height` (m) along a smooth curve through the placed points, falling (smoothly) to 0 at `radius` (m) from it. The curve is centripetal Catmull-Rom through every point;\n// the fall takes `falloff` of the radius, as an island's (1: all of it; less: a flat top, then the fall). It wanders sideways by `amplitude` (m), in bends `scale` (m) long, weighted to 0 at every\n// point and largest midway between them. Uniforms uV, in params order: the number of points, radius, scale, amplitude, height, falloff; the seed at 10; the points (x, z in m) from 16 on, two each (up to 8: the array is 32 long). A found course (uV[11] = 1) is a polyline of up to 64 points (the array 144 long), straight between them.\nvec2 pathPoint(int i) { return vec2(uV[16 + 2 * i], uV[17 + 2 * i]); }\n// the curve between p1 and p2 at u (0..1), its neighbours p0 and p3 (Barry and Goldman's form of the centripetal spline)\nvec2 pathCurve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float u) {\n  float t1 = sqrt(max(length(p1 - p0), 1e-3)), t2 = t1 + sqrt(max(length(p2 - p1), 1e-3)), t3 = t2 + sqrt(max(length(p3 - p2), 1e-3));\n  float t = mix(t1, t2, u);\n  vec2 a1 = mix(p0, p1, (t - 0.0) / t1), a2 = mix(p1, p2, (t - t1) / (t2 - t1)), a3 = mix(p2, p3, (t - t2) / (t3 - t2));\n  vec2 b1 = mix(a1, a2, (t - 0.0) / t2), b2 = mix(a2, a3, (t - t1) / (t3 - t1));\n  return mix(b1, b2, (t - t1) / (t2 - t1));\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  int n = int(uV[0]);\n  if (uV[11] > 0.5) {\n    // a found course (uV[11] set): the points are its polyline, straight between them\n    float bestL = 1e9;\n    vec2 pv = pathPoint(0);\n    for (int i = 1; i < 64; i++) {\n      if (i >= n) break;\n      vec2 c = pathPoint(i), d = c - pv, q = p - pv;\n      bestL = min(bestL, length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)));\n      pv = c;\n    }\n    fragColor = vec4((1.0 - smoothstep(uV[1] * (1.0 - uV[5]), uV[1], bestL)) * uV[4], 0.0, 0.0, 1.0);\n    return;\n  }\n  float best = 1e9, along = 0.0;\n  vec2 prev = pathPoint(0);\n  for (int i = 0; i < 7; i++) {\n    if (i >= n - 1) break;\n    vec2 p1 = pathPoint(i), p2 = pathPoint(i + 1);\n    vec2 p0 = i > 0 ? pathPoint(i - 1) : 2.0 * p1 - p2, p3 = i + 2 < n ? pathPoint(i + 2) : 2.0 * p2 - p1;\n    float chord = length(p2 - p1);\n    for (int j = 1; j <= PATH_PIECES; j++) {\n      float u = float(j) / float(PATH_PIECES);\n      vec2 c = pathCurve(p0, p1, p2, p3, u), tg = pathCurve(p0, p1, p2, p3, min(u + 0.02, 1.0)) - pathCurve(p0, p1, p2, p3, max(u - 0.02, 0.0));\n      vec2 nrm = normalize(vec2(-tg.y, tg.x) + vec2(1e-6, 0.0));\n      float w = sin(3.14159265 * u), s = (along + u * chord) / max(uV[2], 1.0);\n      c += nrm * uV[3] * w * (2.0 * vnoiseM(vec2(s, uSeed * 13.0)) - 1.0);\n      vec2 d = c - prev, q = p - prev;\n      best = min(best, length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)));\n      prev = c;\n    }\n    along += chord;\n  }\n  fragColor = vec4((1.0 - smoothstep(uV[1] * (1.0 - uV[5]), uV[1], best)) * uV[4], 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/pathbeds.glsl
  var pathbeds_default = "// pathbeds.glsl: our own. A path whose courses carry a width and a depth at each end (course.ts samples each course's curve once into a polyline: BEDS, a texture, one row a course, one texel a vertex: x, z, width, depth).\n// This shader measures the distance to each polyline and applies the profile: inside the bed (negative e) the cut is the depth there, falling to 0 over the bank's fall width. Between JOINED courses only (an end of one at a place of\n// the other), the banks meet in a polynomial smooth minimum whose radius is the narrower of the two half widths there, and their depths and falls blend by the same weight: the rounding comes from the widths.\n// Uniforms uV: the seed at 10, uV[12] = how many courses; course c is a block of 8 from 16 + 8 c: vertices, fall (in depths), joined (a bit mask), flow (m3/s, not read here).\nvoid bedBank(int c, vec2 p, out float e, out float hw, out float dp) {\n  int n = int(uV[16 + 8 * c]);\n  vec4 a = texelFetch(BEDS, ivec2(0, c), 0);\n  e = 1e9; hw = 0.0; dp = 0.0;\n  for (int i = 1; i < BED_VERTS; i++) {\n    if (i >= n) break;\n    vec4 q = texelFetch(BEDS, ivec2(i, c), 0);\n    vec2 d = q.xy - a.xy, r = p - a.xy;\n    float t = clamp(dot(r, d) / max(dot(d, d), 1e-6), 0.0, 1.0);\n    float h = 0.5 * mix(a.z, q.z, t), ed = length(r - d * t) - h;\n    if (ed < e) { e = ed; hw = h; dp = mix(a.w, q.w, t); }\n    a = q;\n  }\n}\nfloat bedCut(float e, float depth, float fall) { return depth * (1.0 - smoothstep(0.0, max(abs(depth) * fall, 1e-3), e)); } // a negative depth is a raised bank (a breakwater)\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  int nc = int(uV[12]);\n  float es[MAX_BEDS], hws[MAX_BEDS], dps[MAX_BEDS], hmax = 0.0, hmin = 0.0;\n  for (int c = 0; c < MAX_BEDS; c++) {\n    if (c >= nc) break;\n    bedBank(c, p, es[c], hws[c], dps[c]);\n    float cc = bedCut(es[c], dps[c], uV[17 + 8 * c]);\n    hmax = max(hmax, cc); hmin = min(hmin, cc);\n  }\n  for (int c = 0; c < MAX_BEDS; c++) {\n    if (c >= nc) break;\n    int mask = int(uV[18 + 8 * c]);\n    for (int j = c + 1; j < MAX_BEDS; j++) {\n      if (j >= nc) break;\n      if (((mask >> j) & 1) == 0) continue;\n      float k = max(min(hws[c], hws[j]), 1e-4);\n      float w = clamp(0.5 + 0.5 * (es[j] - es[c]) / k, 0.0, 1.0);\n      float e = mix(es[j], es[c], w) - k * w * (1.0 - w);\n      float cj = bedCut(e, mix(dps[j], dps[c], w), mix(uV[17 + 8 * j], uV[17 + 8 * c], w));\n      hmax = max(hmax, cj); hmin = min(hmin, cj);\n    }\n  }\n  fragColor = vec4(-(hmax + hmin), 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/pathcourses.glsl
  var pathcourses_default = "// pathcourses.glsl: our own. A path whose `points` are a list of courses (path.glsl draws one course): each course is its own curve (path.glsl's, centripetal Catmull-Rom with its own wander), with its own radius, height, falloff and flare.\n// Uniforms uV, in params order for the first 12 (the seed at 10), uV[12] = the number of courses (up to MAX_COURSES), uV[6] = the fillet (the 7th value, in params order) (m); course c is a block of 28 from 16 + 28 c (see below).\n// the curve between p1 and p2 at u (0..1), its neighbours p0 and p3 (Barry and Goldman's form of the centripetal spline)\nvec2 pathCurve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float u) {\n  float t1 = sqrt(max(length(p1 - p0), 1e-3)), t2 = t1 + sqrt(max(length(p2 - p1), 1e-3)), t3 = t2 + sqrt(max(length(p3 - p2), 1e-3));\n  float t = mix(t1, t2, u);\n  vec2 a1 = mix(p0, p1, (t - 0.0) / t1), a2 = mix(p1, p2, (t - t1) / (t2 - t1)), a3 = mix(p2, p3, (t - t2) / (t3 - t2));\n  vec2 b1 = mix(a1, a2, (t - 0.0) / t2), b2 = mix(a2, a3, (t - t1) / (t3 - t1));\n  return mix(b1, b2, (t - t1) / (t2 - t1));\n}\n// ---- courses: uV[12] = how many (up to MAX_COURSES), uV[6] = the fillet (the 7th value, in params order) (m). Course c is a block of 28 from 16 + 28 c: n, radius, scale, amplitude, height, falloff, seed, flare (radians), flareFrom (m), then its points (x, z) from 12.\n// Each has its own bank distance e (m, negative inside its bed, 0 at the edge of the bed), and path.glsl's profile, smoothstep(R(1-f), R, dist), is smoothstep(0, fall width, e). A single course is exactly path.glsl.\nvec2 coursePoint(int b, int i) { return vec2(uV[b + 12 + 2 * i], uV[b + 13 + 2 * i]); }\nfloat segDist(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)); }\n// the distance (m) from (a, y), a metres along the course and y across it, to the edge of a bed `hw` m half wide that flares from `ff` m by `fl` radians (the edge at that angle to the course; 90 degrees: a half plane past ff;\n// negative: it narrows, to 0.3 m or its own width if less); negative inside. Exact for a straight course, in arc length for a bent one.\nfloat flareEdge(float a, float y, float hw, float ff, float fl) {\n  vec2 cs = vec2(cos(fl), sin(fl));\n  float lo = min(hw, 0.3);\n  vec2 corner = vec2(ff, hw);\n  bool inside;\n  float d = 1e9, dm = 1e9;\n  for (int m = 0; m < 2; m++) {\n    vec2 q = vec2(a, m == 0 ? y : -y);\n    float e = segDist(q, vec2(-1e4, hw), corner);\n    if (fl >= 0.0) e = min(e, segDist(q, corner, corner + cs * 1e4));\n    else {\n      float len = hw > lo ? (hw - lo) / -cs.y : 0.0;\n      vec2 knee = corner + cs * len;\n      e = min(e, min(segDist(q, corner, knee), segDist(q, knee, vec2(1e4, knee.y))));\n    }\n    if (m == 0) d = e; else dm = e;\n  }\n  if (a <= ff) inside = y < hw;\n  else if (fl >= 0.0) inside = (y - hw) * cs.x < (a - ff) * cs.y;\n  else inside = y < max(lo, hw + (a - ff) * cs.y / cs.x);\n  return inside ? -min(d, dm) : d;\n}\n// one course: its bank distance e (m), its bed's half width hw, its fall width and its height\nvoid courseBank(int c, vec2 p, out float e, out float hw, out float fw, out float ht) {\n  int b = 16 + 28 * c, n = int(uV[b]);\n  float R = uV[b + 1], scale = uV[b + 2], amp = uV[b + 3], f = uV[b + 5], seed = uV[b + 6];\n  hw = R * (1.0 - f); fw = R * f; ht = uV[b + 4];\n  float best = 1e9, along = 0.0, sBest = 0.0;\n  vec2 prev = coursePoint(b, 0);\n  for (int i = 0; i < 7; i++) {\n    if (i >= n - 1) break;\n    vec2 p1 = coursePoint(b, i), p2 = coursePoint(b, i + 1);\n    vec2 p0 = i > 0 ? coursePoint(b, i - 1) : 2.0 * p1 - p2, p3 = i + 2 < n ? coursePoint(b, i + 2) : 2.0 * p2 - p1;\n    float chord = length(p2 - p1);\n    for (int j = 1; j <= PATH_PIECES; j++) {\n      float u = float(j) / float(PATH_PIECES);\n      vec2 c1 = pathCurve(p0, p1, p2, p3, u), tg = pathCurve(p0, p1, p2, p3, min(u + 0.02, 1.0)) - pathCurve(p0, p1, p2, p3, max(u - 0.02, 0.0));\n      vec2 nrm = normalize(vec2(-tg.y, tg.x) + vec2(1e-6, 0.0));\n      float w = sin(3.14159265 * u), s = (along + u * chord) / max(scale, 1.0);\n      c1 += nrm * amp * w * (2.0 * vnoiseM(vec2(s, seed * 13.0)) - 1.0);\n      vec2 d = c1 - prev, q = p - prev;\n      float t = clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0);\n      float dist = length(q - d * t);\n      if (dist < best) { best = dist; sBest = along + (u - (1.0 - t) / float(PATH_PIECES)) * chord; }\n      prev = c1;\n    }\n    along += chord;\n  }\n  float fl = uV[b + 7];\n  e = fl == 0.0 ? best - hw : flareEdge(sBest, best, hw, uV[b + 8], fl);\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  int n = int(uV[0]);\n  if (uV[12] > 0.5) {\n    float k = uV[6], emin = 1e9, e2 = 1e9, hmax = 0.0;\n    float es[MAX_COURSES], hws[MAX_COURSES], fws[MAX_COURSES], hts[MAX_COURSES];\n    int nc = int(uV[12]), imin = 0, i2 = 0;\n    for (int c = 0; c < MAX_COURSES; c++) {\n      if (c >= nc) break;\n      courseBank(c, p, es[c], hws[c], fws[c], hts[c]);\n      // path.glsl's profile, in metres from the edge of the bed: full height inside, falling to 0 over the fall width\n      hmax = max(hmax, (1.0 - smoothstep(0.0, fws[c], es[c])) * hts[c]);\n      if (es[c] < emin) { emin = es[c]; imin = c; }\n    }\n    // the fillet: a polynomial smooth minimum of the two nearest banks (sorted, so order-free); where only one is near, its own bank alone. The same mix factor h\n    // blends their bed width, fall width and height, so the profile is applied once. Fillet 0 is the union of the courses: each one's own carve, the highest.\n    for (int c = 0; c < MAX_COURSES; c++) {\n      if (c >= nc) break;\n      if (c != imin && es[c] < e2) { e2 = es[c]; i2 = c; }\n    }\n    if (k <= 1e-4 || nc < 2) { fragColor = vec4(hmax, 0.0, 0.0, 1.0); return; }\n    float h = clamp(0.5 + 0.5 * (e2 - emin) / k, 0.0, 1.0);\n    float e = mix(e2, emin, h) - k * h * (1.0 - h);\n    float fw = mix(fws[i2], fws[imin], h), ht = mix(hts[i2], hts[imin], h);\n    // never less than the union: a course's own carve stays where another's bank is the nearer\n    fragColor = vec4(max(hmax, (1.0 - smoothstep(0.0, fw, e)) * ht), 0.0, 0.0, 1.0);\n    return;\n  }\n}\n";

  // src/phylomorph/terrain/resolved.glsl
  var resolved_default = '// resolved(size, footprint): the share (0 to 1) of a feature of that size, in metres, that a sample that wide shows. Whole while the feature is at least two footprints\n// across (an octave "finer than two texels" is the noise\'s old cut), none once it is no wider than one, and a smooth step between. Its TypeScript twin is `resolved` in math.ts.\nfloat resolved(float size, float footprint) {\n  return 1.0 - smoothstep(0.5, 1.0, footprint / size);\n}\n';

  // src/phylomorph/terrain/route.ts
  var ROUTES = /* @__PURE__ */ new Map();
  var MAX_ROUTE = 64;
  var routeKey = (st) => JSON.stringify([
    st.with,
    st.points,
    st.amplitude,
    st.scale,
    st.seed
  ]);

  // src/phylomorph/terrain/scatter.ts
  var SCATTER_CAP = 2e3;
  var VARIANTS = 8;
  var COPY_W = 2048;
  var pair = (v, dflt) => isRange(v) ? [v[0], v[1]] : typeof v === "number" ? [v, v] : [dflt, dflt];
  function centres(seedIn, spacing, evenness, kid, salt) {
    const seed = seedIn * 1000003 + salt * 7919 + 99;
    const [s0, s1] = pair(spacing, 112.5);
    const cs = Math.max(s0, s1);
    const place4 = (n, whole) => {
      const v = kid && valueAt(kid, n);
      return isRange(v) ? [v[0], v[1]] : typeof v === "number" ? [v, v] : whole;
    };
    const [d0, d1] = place4("distance", [0, 40 * cs]);
    const [a0, a1] = place4("angle", [0, 360]);
    const span2 = a1 >= a0 ? a1 - a0 : a1 + 360 - a0;
    const give = Math.round(5 + 295 * evenness);
    const need = 0.4 + 0.6 * evenness;
    const slack = d1 - d0 < 1e-6 ? cs / 2 : 0;
    const reach = Math.min(40, Math.ceil((d1 + slack) / cs) + 1);
    const cells = [];
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) cells.push([i, j, i * i + j * j]);
    cells.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
    const pts = [];
    const sp = [];
    const vsel = [];
    const grid = /* @__PURE__ */ new Map();
    const gk = (i, j) => i * 65536 + j;
    let capped = false;
    for (const [ci, cj] of cells) {
      if (pts.length >= SCATTER_CAP) {
        capped = true;
        break;
      }
      const rnd = rngOf(seed + ci * 73856093 + cj * 19349663);
      let fails = 0;
      for (let t = 0; t < give * 4 + 10 && fails < give; t++) {
        const x = (ci + rnd()) * cs;
        const z = (cj + rnd()) * cs;
        const w = s0 + rnd() * (s1 - s0);
        const pick = rnd();
        const r = Math.hypot(x, z);
        if (r < d0 - slack || r > d1 + slack) continue;
        if (span2 < 360 && ((Math.atan2(z, x) * 180 / Math.PI - a0) % 360 + 360) % 360 > span2) continue;
        const gi = Math.floor(x / cs);
        const gj = Math.floor(z / cs);
        let ok = true;
        for (let dj = -1; dj <= 1 && ok; dj++)
          for (let di = -1; di <= 1 && ok; di++) {
            const near = grid.get(gk(gi + di, gj + dj));
            if (near)
              for (let k = 0; k < near.length && ok; k++) {
                const i = near[k];
                const p = pts[i];
                const m = need * (w + sp[i]) / 2;
                ok = (x - p[0]) ** 2 + (z - p[1]) ** 2 >= m * m;
              }
          }
        if (ok) {
          const g = gk(gi, gj);
          const list2 = grid.get(g) ?? [];
          grid.set(g, list2);
          list2.push(pts.length);
          pts.push([x, z]);
          sp.push(w);
          vsel.push(pick);
          fails = 0;
        } else fails++;
      }
    }
    return { pts, vsel, capped };
  }
  function bin(n, pts, vsel, reach) {
    let minx = 0;
    let minz = 0;
    let maxx = 0;
    let maxz = 0;
    if (pts.length) {
      minx = Math.min(...pts.map((p) => p[0]));
      maxx = Math.max(...pts.map((p) => p[0]));
      minz = Math.min(...pts.map((p) => p[1]));
      maxz = Math.max(...pts.map((p) => p[1]));
    }
    const B = Math.max(2 * reach, (Math.max(maxx - minx, maxz - minz) + 1) / 256, 1);
    const gx = Math.floor((maxx - minx) / B) + 1;
    const gz = Math.floor((maxz - minz) / B) + 1;
    const order = pts.map((_, i) => i);
    const cellOf = (i) => {
      const p = pts[i];
      return Math.floor((p[1] - minz) / B) * gx + Math.floor((p[0] - minx) / B);
    };
    order.sort((p, q) => cellOf(p) - cellOf(q) || p - q);
    const copies = new Float32Array(COPY_W * 4);
    const bins = new Float32Array(gx * gz * 2);
    order.forEach((i, k) => {
      const p = pts[i];
      copies.set([p[0], p[1], Math.floor(vsel[i] * VARIANTS), i], k * 4);
      const c = cellOf(i);
      if (bins[c * 2 + 1] === 0) bins[c * 2] = k;
      bins[c * 2 + 1] = bins[c * 2 + 1] + 1;
    });
    return { n, copies, bins, gx, gz, geom: [minx, minz, B, reach] };
  }

  // src/phylomorph/terrain/sea.glsl
  var sea_default = "// sea.glsl: our own. A sea bounded by a coast, a smooth curve whose two ends are on the world's edge (course.ts samples it once into a polyline: BEDS, a texture, one row: x, z). The sea lies to the right of the\n// coast's direction. Land side: no change. Sea side: the land is cut by the beach's slope, down to the sea's depth, the floor smoothly level (coast.ts is this, in TypeScript).\n// Uniforms uV: 0 = how many vertices, 1 = the depth (m), 2 = the tangent of the beach slope.\nfloat seaward(vec2 p) {\n  int n = int(uV[0]);\n  if (n < 2) return -1.0;\n  vec2 a = texelFetch(BEDS, ivec2(0, 0), 0).xy;\n  float best = 1e9, side = 1.0;\n  for (int i = 1; i < BED_VERTS; i++) {\n    if (i >= n) break;\n    vec2 q = texelFetch(BEDS, ivec2(i, 0), 0).xy;\n    vec2 d = q - a, r = p - a;\n    float t = clamp(dot(r, d) / max(dot(d, d), 1e-6), 0.0, 1.0);\n    float e = length(r - d * t);\n    if (e < best) { best = e; side = (r.x * d.y - r.y * d.x) > 0.0 ? 1.0 : -1.0; }\n    a = q;\n  }\n  return best * side;\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  float sd = seaward(p);\n  float cut = 0.0;\n  if (sd > 0.0) {\n    float a = sd * uV[2], b = uV[1], k = 0.25 * b;\n    cut = min(a, b) - pow(max(k - abs(a - b), 0.0), 2.0) / (4.0 * k);\n  }\n  fragColor = vec4(-cut, 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/land.ts
  var MAX_COPIES_READ = 4096;
  var MAX_POINTS = 8;
  var MAT_PRELUDE = `vec3 gMat = vec3(0.0); vec2 gMP = vec2(1e30);
`;
  var usesMaterial = (land) => land.some((st) => !st.off && (st.material !== void 0 || (st.with ?? []).some(usesMaterial)));
  var pathPieces = 10;
  var SOURCES = { cells: cells_default, cone: cone_default, flat: flat_default, island: island_default, noise: noise_default, path: path_default, pathbeds: pathbeds_default, pathcourses: pathcourses_default, sea: sea_default };
  var PRELUDE = `${resolved_default}// relief: the slope variance (m/m squared) the octaves a sample leaves out stand for. gRelief gathers it over one place (gXZ, the place being baked: a tap at another place adds none);
// a source sets gR for its own evaluation; gMax is how many octaves of a band a fragment may add (the governor's)
const float RELIEF_K = 1.5;
float gRelief = 0.0, gR = 0.0; vec2 gXZ = vec2(1e30); int gMax = 1000000;
// the level above's grid in a fine level (origin x, z; extent; texels a side), as that level is read (Catmull-Rom, weights crWeights); z 0 where there is none
vec4 gUp = vec4(0.0);
vec4 crWeights(float f) { float f2 = f * f, f3 = f2 * f; return vec4(-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1.0, -1.5 * f3 + 2.0 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2); }
const vec3 iResolution = vec3(1.0); const float uSize = 1.0; const vec2 uOff = vec2(0.0);
float hashM(vec2 p) { uvec2 u = uvec2(ivec2(floor(p)));
  uint a = u.y * 747796405u + 2891336453u; a = ((a >> ((a >> 28u) + 4u)) ^ a) * 277803737u; a = (a >> 22u) ^ a;
  uint v = u.x + a; uint b = v * 747796405u + 2891336453u; b = ((b >> ((b >> 28u) + 4u)) ^ b) * 277803737u; b = (b >> 22u) ^ b; return float(b) / 4294967296.0; }
float vnoiseM(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashM(i), hashM(i + vec2(1, 0)), f.x), mix(hashM(i + vec2(0, 1)), hashM(i + vec2(1, 1)), f.x), f.y); }
float softMax(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float softMin(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 - 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
`;
  var drawIn = (q, a, b, u) => {
    if (q.polar === "ring") return Math.sqrt(a * a + u * (b * b - a * a));
    const v = q.polar === "sector" ? (a + u * (b >= a ? b - a : b + 360 - a)) % 360 : a + u * (b - a);
    return q.step >= 1 && !q.polar ? Math.round(v) : v;
  };
  function drawRanges(st, idx, salt = 0) {
    const ps = stepParams(st).filter((q) => q.kind === "num" && isRange(valueIn(st, q)));
    if (!ps.length) return st;
    ps.sort((p, q) => Number(!!p.polar) - Number(!!q.polar));
    const rnd = rngOf((st.seed ?? 0) * 1000003 + idx * 131 + salt * 7919 + 17);
    const out = { ...st };
    for (const q of ps) {
      const r = valueIn(st, q);
      if (isRange(r)) setValue(out, q, drawIn(q, r[0], r[1], rnd()));
    }
    return out;
  }
  function instance(op, n) {
    const text = SOURCES[op] ?? "";
    let out = text.replaceAll("PATH_PIECES", String(pathPieces)).replaceAll("MAX_COURSES", String(MAX_COURSES)).replaceAll("BED_VERTS", String(BED_VERTS)).replaceAll("MAX_BEDS", String(MAX_BEDS)).replaceAll("BEDS", `bd_${n}`);
    for (const f of definedIn(text)) out = out.replace(new RegExp(`\\b${f}\\b`, "g"), `${f}_${n}`);
    return `#define uV u_${n}
#define uSeed u_${n}[10]
${out}
#undef uV
#undef uSeed
float src_${n}(vec2 xz) { vec4 c = vec4(0.0); gR = 0.0; mainImage_${n}(c, xz * 0.5 + 0.5); if (xz == gXZ) gRelief += gR; return c.x; }
`;
  }
  var GHASH = `vec2 ghash(ivec2 c, int seed, int i) {
  uint h = uint(c.x) * 374761393u ^ uint(c.y) * 668265263u ^ uint(seed + 1) * 1442695041u ^ uint(i + 1) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16;
  uint k = h * 2654435761u; k = (k ^ (k >> 15)) * 2246822519u; k ^= k >> 13;
  return vec2(float(h) / 4294967296.0, float(k) / 4294967296.0); }
`;
  var gullies = (n, u, pre) => `float gu_${n}(vec2 xz) {
  const float U0 = 396.0, R0 = 1500.0;
  float e = 1.5 * footprint;
  vec2 g = vec2(${pre}(xz + vec2(e, 0.0)) - ${pre}(xz - vec2(e, 0.0)), ${pre}(xz + vec2(0.0, e)) - ${pre}(xz - vec2(0.0, e))) / (2.0 * e) * (R0 / U0);
  float h = ${pre}(xz) / U0;
  int oct = int(${u}[1]), seed = int(${u}[10]);
  float gain = ${u}[2], angle = radians(${u}[4]), sharp = ${u}[5], br = ${u}[6];
  float acc = 0.0, a = ${u}[3] / U0, f = 1.0 / ${u}[0];
  vec2 dacc = vec2(0.0);
  float mask = 1.0, prevF = clamp((h - 0.35) / 0.35, -1.0, 1.0), L = 0.7 * max(length(g), 0.5);
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    if (resolved(1.0 / f, footprint) < 1.0) { // this octave and the finer are not whole at this footprint: they are relief (the slope of a wave a metres high every 1/f)
      float va = 0.0;
      for (int j = 0; j < 8; j++) { if (j >= oct - i) break; float sl = RELIEF_K * a * U0 * f * exp2(float(j)) * pow(gain, float(j)); va += sl * sl; }
      if (xz == gXZ) gRelief += va;
      break;
    }
    vec2 G = g + dacc * (1.0 + 2.0 * br);
    float gl = length(g + dacc), sa = atan(gl * U0 / R0);
    float gate = ${u}[4] <= 0.0 ? 1.0 : smoothstep(angle - radians(8.0), angle + radians(8.0), sa);
    if (${u}[4] <= 0.0 && i == 0) gate = smoothstep(0.0, 0.05, gl * U0 / R0);
    mask *= gate;
    float gn = length(G);
    vec2 dir = gn > 1e-6 ? G / gn : vec2(1.0, 0.0), perp = vec2(-dir.y, dir.x);
    vec2 q0 = xz * f; ivec2 b = ivec2(floor(q0));
    float sv = 0.0, sdv = 0.0, sw = 0.0, sc = 0.0, ss = 0.0;
    for (int j = -1; j <= 2; j++) for (int k = -1; k <= 2; k++) {
      ivec2 c = b + ivec2(k, j);
      vec2 d = q0 - (vec2(c) + ghash(c, seed, i));
      float w = max(exp(-2.5 * dot(d, d)) - 0.01, 0.0), x = dot(d, perp), ph = 6.283185307 * x;
      float cs = cos(ph), sn = sin(ph), tr = 1.0 - 4.0 * abs(fract(x + 0.5) - 0.5), dtr = -4.0 * sign(fract(x + 0.5) - 0.5);
      sv += w * mix(cs, tr, sharp); sdv += w * mix(-sn * 6.283185307, dtr, sharp) * f * R0; sw += w; sc += w * cs; ss += w * sn;
    }
    sw = max(sw, 1e-6);
    float nrm = 1.0 / mix(1.0, max(length(vec2(sc, ss)) / sw, 0.3), 0.6);
    float wave = sv / sw * nrm, slope = sdv / sw * nrm;
    float fd = mix(prevF, wave, mix(1.0, mask, sharp)); prevF = fd;
    acc += a * fd;
    dacc += mask * a * slope * perp + br * L * sign(slope) * perp;
    f *= 2.0; a *= gain;
  }
  return (h + acc) * U0;
}
`;
  var blur1 = (name, src, dir, sigma) => `float ${name}(vec2 xz) {
  float s = (${sigma}) / footprint;
  if (s < 0.5) return TH_${src}(xz); // narrower than half a footprint: nothing at this level for it to remove, the identity
  float stride = max(1.0, s / 8.0);
  int n = int(ceil(3.0 * s / stride)); float sum = 0.0, wt = 0.0;
  for (int k = -64; k <= 64; k++) { if (abs(k) > n) continue; float x = float(k) * stride, w = exp(-0.5 * x * x / (s * s)); sum += w * TH_${src}(xz + ${dir} * x * footprint); wt += w; }
  return sum / wt; }
`;
  var ball = (name, src, up2, r) => `float ${name}(vec2 xz) {
  float R = ${r} / footprint;
  if (R < 0.5) return TH_${src}(xz); // narrower than half a footprint: the identity
  R = max(R, 1.0); float stride = max(1.0, floor(R / 12.0 + 0.5)); float best = ${up2 ? "-1e9" : "1e9"};
  for (int j = -12; j <= 12; j++) for (int i = -12; i <= 12; i++) {
    vec2 d = vec2(i, j) * stride; float r2 = dot(d, d); if (r2 > R * R) continue;
    float g = r2 == 0.0 ? 0.0 : (sqrt(R * R - r2) - R) * footprint, h = TH_${src}(xz + d * footprint);
    best = ${up2 ? "max(best, h + g)" : "min(best, h - g)"}; }
  return best; }
`;
  var definedIn = (text) => [...text.matchAll(/^(?:float|vec[234]|mat[234]|uint|int|bool|void)\s+(\w+)\s*\(/gm)].map((m) => m[1]);
  function compile(land, texel = 1e3 / 1024, pieces = 10) {
    pathPieces = pieces;
    const fns = [];
    const uniforms = [];
    const notes2 = [];
    const marks = [];
    let count = 0;
    let reach = 0;
    let ghash = false;
    let salt = 0;
    let raw = false;
    let depth = 0;
    const bandable = /* @__PURE__ */ new Map();
    const tailPieces = [];
    const noises = [];
    const scatters = [];
    const bedTextures = [];
    const note2 = (s) => {
      if (!notes2.includes(s)) notes2.push(s);
    };
    const mat = usesMaterial(land);
    const prelude = mat ? PRELUDE + MAT_PRELUDE : PRELUDE;
    const keep = (code) => mat ? `{ vec3 m0 = gMat; ${code} gMat = m0; }` : code;
    const scales = [];
    const num2 = (x, dflt, what) => {
      const v = isRange(x) ? x[0] / 2 + x[1] / 2 : x;
      if (typeof v === "number" && Number.isFinite(v)) return v;
      if (x !== void 0) note2(`${what} is ${JSON.stringify(x)}, not a number: used ${dflt}`);
      return dflt;
    };
    const uniformsOf = (st, extra = []) => {
      const n = count++;
      const op = opOf(st.op);
      const followed = st.op === "path" && (st.with?.[0]?.length ?? 0) > 0;
      const route = followed ? ROUTES.get(routeKey(st)) : void 0;
      if (followed && !route)
        note2(
          "path: it follows the low ground of a land, but no course was found for it (needs the GPU): drawn as the smooth curve through its places"
        );
      const courses = st.op === "path" ? valueAt(st, "points") : void 0;
      const bedsPath = isCourses(courses) && courses.some(isBed);
      const v = new Array(
        bedsPath ? 16 + 8 * MAX_BEDS : isCourses(courses) ? 16 + 28 * MAX_COURSES : route ? 2 * MAX_ROUTE + 16 : op?.group === "source" && st.op === "path" ? 2 * MAX_POINTS + 16 : 16
      ).fill(0);
      if (st.op === "sea") {
        const pts = valueAt(st, "points");
        const list2 = Array.isArray(pts) ? pts : [];
        if (!Array.isArray(pts)) note2(`sea: coast is ${JSON.stringify(pts)}, not a list of places: the sea is left out`);
        else if (list2.length > COAST_PLACES[1])
          note2(`sea: the coast holds ${list2.length} places, at most ${COAST_PLACES[1]} are used`);
        const coast = coastOf(
          {
            points: list2,
            depth: num2(valueAt(st, "depth"), SEA_DEFAULTS.depth, "sea: depth"),
            slope: num2(valueAt(st, "slope"), SEA_DEFAULTS.slope, "sea: slope")
          },
          note2
        );
        if (!coast && Array.isArray(pts))
          note2(
            `sea: the coast holds ${list2.length} place${list2.length === 1 ? "" : "s"}, at least 2 are needed: the sea is left out`
          );
        const data = new Float32Array(4 * BED_VERTS * MAX_BEDS);
        if (coast) {
          v[0] = coast.verts.length;
          v[1] = coast.depth;
          v[2] = coast.tan;
          coast.verts.forEach((q, i) => {
            data.set([q.x, q.z, 0, 0], 4 * i);
          });
        }
        bedTextures.push({ n, w: BED_VERTS, h: MAX_BEDS, data });
        uniforms.push([`u_${n}`, v]);
        return [`u_${n}`, String(n)];
      }
      if (bedsPath) {
        if (followed) note2("path: beds do not follow the low ground of a land (`with`): drawn as their own curves");
        if (courses.length > MAX_BEDS)
          note2(
            `path: ${courses.length} courses, at most ${MAX_BEDS} beds are joined: only the first ${MAX_BEDS} are used`
          );
        const plain = courses.filter((c) => !isBed(c)).length;
        if (plain > 0)
          note2(
            `path: ${plain} of ${courses.length} courses say no width, depth, slope or flow, while others do: all are read as beds, with the bed's own defaults for what they leave out`
          );
        courses.forEach((c, k) => {
          const ignored = ["radius", "height", "falloff", "flare", "flareFrom"].filter(
            (q) => c[q] !== void 0
          );
          if (ignored.length) note2(`path: course ${k + 1} is a bed: ${ignored.join(", ")} are not read`);
          if (c.points.length > 8)
            note2(`path: course ${k + 1} holds ${c.points.length} places, only the first 8 are used`);
          if (c.points.length < 1) note2(`path: course ${k + 1} holds no place: it is left out`);
        });
        const seedIn = num2(st.seed, 0, `${st.op}: seed`);
        const beds = bedsOf(
          courses.filter((c) => c.points.length >= 1),
          (c) => c.seed === void 0 ? seedIn : num2(c.seed, 0, "path: course seed"),
          note2
        );
        const data = new Float32Array(4 * BED_VERTS * MAX_BEDS);
        beds.forEach((bd, k) => {
          v[16 + 8 * k] = bd.verts.length;
          v[17 + 8 * k] = bd.fall;
          v[18 + 8 * k] = bd.joined;
          v[19 + 8 * k] = bd.flow;
          bd.verts.forEach((q, i) => {
            data.set([q.x, q.z, q.w, q.d], 4 * (k * BED_VERTS + i));
          });
        });
        v[12] = beds.length;
        v[10] = seedIn;
        bedTextures.push({ n, w: BED_VERTS, h: MAX_BEDS, data });
        uniforms.push([`u_${n}`, v]);
        return [`u_${n}`, String(n)];
      }
      if (isCourses(courses)) {
        if (followed) note2("path: courses do not follow the low ground of a land (`with`): drawn as their own curves");
        if (courses.length > MAX_COURSES)
          note2(
            `path: ${courses.length} courses, at most ${MAX_COURSES} are joined: only the first ${MAX_COURSES} are used`
          );
        const own = (k, dflt) => num2(valueAt(st, k), dflt, `path: ${k}`);
        const used = courses.slice(0, MAX_COURSES);
        used.forEach((c, k) => {
          const b = 16 + 28 * k;
          const pts = c.points.slice(0, MAX_POINTS);
          if (c.points.length > MAX_POINTS)
            note2(`path: course ${k + 1} holds ${c.points.length} places, only the first ${MAX_POINTS} are used`);
          if (pts.length < 2)
            note2(
              `path: course ${k + 1} holds ${pts.length} place${pts.length === 1 ? "" : "s"}, at least 2 are needed: it is left out`
            );
          const get = (key, dflt) => num2(c[key] ?? valueAt(st, key), dflt, `path: course ${k + 1} ${key}`);
          v[b] = pts.length < 2 ? 0 : pts.length;
          v[b + 1] = get("radius", 100);
          v[b + 2] = get("scale", 600);
          v[b + 3] = get("amplitude", 0);
          v[b + 4] = get("height", 1);
          v[b + 5] = get("falloff", 1);
          v[b + 6] = c.seed === void 0 ? own("seed", 0) : num2(c.seed, 0, `path: course ${k + 1} seed`);
          const flareIn = num2(c.flare, 0, `path: course ${k + 1} flare`);
          const flare = Math.max(-90, Math.min(90, flareIn));
          if (flare !== flareIn)
            note2(`path: course ${k + 1} flare is ${flareIn} degrees, between -90 and 90: used ${flare}`);
          v[b + 7] = flare * Math.PI / 180;
          v[b + 8] = num2(c.flareFrom, 0, `path: course ${k + 1} flareFrom`);
          pts.forEach((pt, j) => {
            const d = num2(pt?.distance, 0, `path: course ${k + 1} place ${j + 1} distance`);
            const a = num2(pt?.angle, 0, `path: course ${k + 1} place ${j + 1} angle`) * Math.PI / 180;
            v[b + 12 + 2 * j] = d * Math.cos(a);
            v[b + 13 + 2 * j] = d * Math.sin(a);
          });
        });
        v[12] = used.length;
        const filletIn2 = own("fillet", 0);
        v[6] = Math.max(0, filletIn2);
        if (v[6] !== filletIn2) note2(`path: fillet is ${filletIn2} m, not below 0: used 0`);
        if (op?.seeded || st.seed !== void 0) v[10] = num2(st.seed, 0, `${st.op}: seed`);
        uniforms.push([`u_${n}`, v]);
        return [`u_${n}`, String(n)];
      }
      stepParams(st).forEach((q, i) => {
        const x = valueIn(st, q);
        if (q.kind === "points") {
          const given = Array.isArray(x) ? x : [];
          if (!Array.isArray(x)) note2(`${st.op}: ${q.n} is ${JSON.stringify(x)}, not a list of places: used the default`);
          else if (mixesCourses(x))
            note2(
              `${st.op}: ${q.n} mixes courses and places: read as places (the courses have none of their own to give)`
            );
          const list2 = Array.isArray(x) ? given : q.def;
          if (list2.length > q.count[1])
            note2(
              `${st.op}: ${q.n} holds ${list2.length} places, at most ${q.count[1]} are allowed: only the first ${q.count[1]} are used`
            );
          if (list2.length < q.count[0])
            note2(
              `${st.op}: ${q.n} holds ${list2.length} place${list2.length === 1 ? "" : "s"}, at least ${q.count[0]} are needed: used the default`
            );
          const use = (list2.length < q.count[0] ? q.def : list2).slice(0, q.count[1]);
          use.forEach((pt, k) => {
            const d = num2(pt?.distance, 0, `${st.op}: ${q.n} ${k + 1} distance`);
            const a = num2(pt?.angle, 0, `${st.op}: ${q.n} ${k + 1} angle`) * Math.PI / 180;
            v[16 + 2 * k] = d * Math.cos(a);
            v[17 + 2 * k] = d * Math.sin(a);
          });
          v[i] = use.length;
          return;
        }
        if (q.kind === "choice") {
          const at2 = q.options.indexOf(String(x));
          if (x !== void 0 && at2 < 0)
            note2(`${st.op}: ${q.n} is "${String(x)}", not one of ${q.options.join(", ")}: used ${q.options[0]}`);
          v[i] = Math.max(0, at2);
        } else {
          v[i] = num2(x, q.def, `${st.op}: ${q.n}`);
        }
      });
      if (route) {
        route.forEach((pt, k) => {
          v[16 + 2 * k] = pt[0];
          v[17 + 2 * k] = pt[1];
        });
        v[0] = route.length;
        v[11] = 1;
      }
      if (op?.seeded || st.seed !== void 0) v[10] = num2(st.seed, 0, `${st.op}: seed`);
      extra.forEach((e, i) => {
        v[11 + i] = e;
      });
      uniforms.push([`u_${n}`, v]);
      return [`u_${n}`, String(n)];
    };
    const bake = (entry) => marks.push({ entry, nfns: fns.length, nuni: uniforms.length }) - 1;
    const blurred = (src, sigma, metres3) => {
      const k = fns.length;
      fns.push(blur1(`bh_${k}`, src, "vec2(1.0, 0.0)", sigma));
      const id = bake(`bh_${k}`);
      fns.push(blur1(`bv_${k}`, id, "vec2(0.0, 1.0)", sigma));
      reach += 3 * metres3;
      return `bv_${k}`;
    };
    const landFn = (list2) => {
      depth++;
      let body = ["float h = 0.0;", ...mat ? ["if (xz == gMP) gMat = vec3(0.0);"] : []];
      let bandNoise = -1;
      let bandOk = true;
      let tailFrom = list2.length;
      for (let i = list2.length - 1; i >= 0; i--) {
        const x = list2[i];
        if (x.off || !opOf(x.op)) continue;
        if ((x.op === "union" || x.op === "replace") && x.how === "sum") tailFrom = i;
        else break;
      }
      const centred = raw;
      raw = false;
      const close2 = () => {
        const name2 = `f_${fns.length}`;
        fns.push(`float ${name2}(vec2 xz) {
  ${body.join("\n  ")}
  return h;
}
`);
        body = [`float h = ${name2}(xz);`];
        return name2;
      };
      const baked = () => {
        const id = bake(close2());
        body = [`float h = T_${id}(xz);`, ...mat ? [`if (xz == gMP) gMat = TM_${id}(xz);`] : []];
        return id;
      };
      list2.forEach((st0, k) => {
        let st = drawRanges(st0, k, salt);
        if (centred && k === 0 && (st.op === "cone" || st.op === "island")) st = { ...st, distance: 0, angle: 0 };
        const def = opOf(st.op);
        if (!def) {
          note2(`unknown step ${st.op}: passed through`);
          return;
        }
        if (st.off) return;
        const g = def.group;
        const mask = (st.with?.[0] ?? []).length > 0 && (st.with?.[0] ?? []).every((w) => ["cone", "island", "flat"].includes(w.op));
        if (k > 0 && !(st.op === "multiply" && mask)) bandOk = false;
        if (g === "source" && k === 0) {
          const [u, n] = uniformsOf(st);
          const pts = valueAt(st, "points");
          fns.push(
            instance(
              st.op === "path" && isCourses(pts) ? pts.some(isBed) ? "pathbeds" : "pathcourses" : st.op,
              Number(n)
            )
          );
          body.push(`h = src_${n}(xz);`);
          if (st.op === "noise" || st.op === "cells") {
            bandNoise = Number(n);
            const q = uniforms.find(([nm]) => nm === u)?.[1] ?? [];
            const octaves = q[stepParams(st).findIndex((p) => p.n === "octaves")] ?? 1;
            noises.push({
              n: bandNoise,
              op: st.op,
              scale: q[1] ?? 0,
              finest: (q[1] ?? 0) / 2 ** Math.max(0, octaves - 1),
              seed: q[10] ?? 0
            });
          }
        } else if (g === "source") note2(`${st.op} after the first step is not a step: passed through`);
        else if (st.op === "scatter") {
          const [u, n] = uniformsOf(st);
          const kids = st.with?.[0] ?? [];
          const kid = kids[0];
          const kr = kid && valueAt(kid, "radius");
          const rKid = isRange(kr) ? Math.max(...kr) : typeof kr === "number" ? kr : 0;
          const lone = kids.length === 1 && (kid?.op === "cone" || kid?.op === "island") && rKid > 0;
          const own = valueAt(st0, "spacing");
          const spacing = isRange(own) ? own : num2(st.spacing, 112.5, "scatter: spacing");
          const widest = isRange(spacing) ? Math.max(...spacing) : spacing;
          const reachC = lone ? rKid : Math.min(5e3, 4 * widest);
          if (!kids.length || salt !== 0)
            note2("scatter: needs a land to copy, and not inside another scatter: passed through");
          else {
            if (!lone) note2(`scatter: copies of this land reach ${Math.round(reachC)} m`);
            const c = centres(
              num2(st.seed, 0, `${st.op}: seed`),
              spacing,
              num2(st.evenness, 0.6, "scatter: evenness"),
              kid,
              salt
            );
            if (c.capped) note2(`scatter: capped at ${SCATTER_CAP} copies`);
            const bn = bin(Number(n), c.pts, c.vsel, reachC);
            scatters.push(bn);
            let crowd = 0;
            for (let by = 0; by < Math.max(1, bn.gz - 1); by++)
              for (let bx = 0; bx < Math.max(1, bn.gx - 1); bx++) {
                let sum = 0;
                for (let q = 0; q < 4; q++) {
                  const cx = bx + (q & 1);
                  const cy = by + (q >> 1);
                  if (cx < bn.gx && cy < bn.gz) sum += bn.bins[(cy * bn.gx + cx) * 2 + 1];
                }
                crowd = Math.max(crowd, sum);
              }
            if (crowd > MAX_COPIES_READ)
              note2(
                `scatter: up to ${crowd} copies lie within reach of one point; only the first ${MAX_COPIES_READ} are drawn`
              );
            const c0 = count;
            const ub = uniforms.length;
            const m0 = marks.length;
            raw = true;
            salt = 1;
            const wl = landFn(kids);
            const f1 = fns.length;
            const first = uniforms.splice(ub);
            const all = first.map(([, v]) => [...v]);
            for (let v = 1; v < VARIANTS; v++) {
              count = c0;
              raw = true;
              salt = v + 1;
              landFn(kids);
              fns.length = f1;
              uniforms.splice(ub).forEach(([, vals], i) => {
                all[i]?.push(...vals);
              });
            }
            salt = 0;
            if (marks.length !== m0) note2("scatter: a copy that needs a neighbourhood step is not supported");
            const names = first.map(([nm]) => nm);
            names.forEach((nm, i) => {
              uniforms.push([`U_${nm}`, all[i]]);
            });
            fns.push(
              `void setv_${n}(int v) {${names.map((nm) => ` for (int i = 0; i < 16; i++) ${nm}[i] = U_${nm}[v * 16 + i];`).join("")} }
float sc_${n}(float a, vec2 xz) {
  float reach = uSc_${n}.w, B = uSc_${n}.z; ivec2 lo = ivec2(floor((xz - reach - uSc_${n}.xy) / B));
  int s[4], e[4];
  for (int k = 0; k < 4; k++) { ivec2 b = lo + ivec2(k & 1, k >> 1); s[k] = 0; e[k] = 0;
    if (b.x >= 0 && b.y >= 0 && b.x < int(uScG_${n}.x) && b.y < int(uScG_${n}.y)) { vec2 t = texelFetch(scb_${n}, b, 0).xy; s[k] = int(t.x); e[k] = s[k] + int(t.y); } }
  for (int it = 0; it < ${MAX_COPIES_READ}; it++) {
    int best = -1; float bi = 1e9;
    for (int k = 0; k < 4; k++) if (s[k] < e[k]) { float id = texelFetch(sct_${n}, ivec2(s[k], 0), 0).w; if (id < bi) { bi = id; best = k; } }
    if (best < 0) break;
    vec4 c = texelFetch(sct_${n}, ivec2(s[best], 0), 0); s[best]++;
    vec2 d = xz - c.xy; if (dot(d, d) > reach * reach) continue;
    setv_${n}(int(c.z));${mat ? `
    vec3 cur = gMat; vec2 sp = gMP; if (xz == gMP) gMP = d;
    float b = ${wl}(d);
    vec3 cm = gMat; gMP = sp; gMat = cur;
    if (${u}[2] > 0.5) a += b; else if (b > 0.0) { if (xz == gMP) gMat = mix(gMat, cm, 1.0 - clamp(0.5 + 0.5 * (a - b) / max(${u}[3], 1e-4), 0.0, 1.0)); a = softMax(a, b, ${u}[3]); }` : `
    float b = ${wl}(d);
    if (${u}[2] > 0.5) a += b; else if (b > 0.0) a = softMax(a, b, ${u}[3]);`}
  }
  return a; }
`
            );
            body.push(`h = sc_${n}(h, xz);`);
          }
        } else if (st.op === "curve") {
          const [u] = uniformsOf(st);
          body.push(`{ float t = pow(max(h / ${u}[2], 0.0), ${u}[0]); h = (0.5 + (t - 0.5) * ${u}[1]) * ${u}[2]; }`);
        } else if (st.op === "terraces") {
          const [u] = uniformsOf(st);
          body.push(
            `{ float t = h / ${u}[0], w = 0.02 + 0.48 * ${u}[1]; h = (floor(t) + smoothstep(0.5 - w, 0.5 + w, fract(t))) * ${u}[0]; }`
          );
        } else if (st.op === "gullies") {
          const [u, n] = uniformsOf(st);
          const pre = close2();
          if (!ghash) fns.push(GHASH);
          ghash = true;
          fns.push(gullies(Number(n), u, pre));
          body = [`float h = gu_${n}(xz);`];
        } else if (st.op === "blur" || st.op === "sharpen") {
          const [u] = uniformsOf(st);
          const a = baked();
          const m = num2(st.radius, 1, `${st.op}: radius`);
          scales.push({ op: st.op, m });
          const v = blurred(a, `${u}[0]`, m);
          body.push(
            st.op === "blur" ? `h = ${v}(xz); gRelief = 0.0;` : `{ float b = ${v}(xz); h = h + ${u}[1] * (h - b); }`
          );
        } else if (st.op === "round") {
          const [u] = uniformsOf(st);
          const a = baked();
          const rm = num2(st.radius, 1, "round: radius");
          const k2 = fns.length;
          fns.push(ball(`er_${k2}`, a, false, `${u}[0]`));
          const e = bake(`er_${k2}`);
          fns.push(ball(`di_${k2}`, e, true, `${u}[0]`));
          body.push(`h = mix(h, di_${k2}(xz), ${u}[1]);`);
          reach += 2 * rm;
          scales.push({ op: "round", m: rm });
        } else if (st.op === "union") {
          const [u] = uniformsOf(st);
          (st.with ?? []).forEach((other, i) => {
            const f = landFn(other);
            const how = st.how;
            if (depth === 1 && k >= tailFrom && how === "sum") tailPieces.push({ f });
            const chooses = how === "min" || how === "max" || how === void 0;
            if (mat && chooses) {
              const sign = how === "min" ? "-" : "+";
              body.push(
                `{ vec3 m0 = gMat; float ho = ${f}(xz); float s = clamp(0.5 ${sign} 0.5 * (h - ho) / max(${u}[1], 1e-4), 0.0, 1.0); gMat = mix(gMat, m0, s); h = ${how === "min" ? "softMin" : "softMax"}(h, ho, ${u}[1]); }`
              );
            } else
              body.push(
                keep(
                  how === "min" ? `h = softMin(h, ${f}(xz), ${u}[1]);` : how === "sum" ? `h = h + ${f}(xz);` : how === "mean" ? `h = h * ${(i + 1) / (i + 2)} + ${f}(xz) * ${1 / (i + 2)};` : `h = softMax(h, ${f}(xz), ${u}[1]);`
                )
              );
          });
        } else if (["blend", "regions", "multiply", "mask"].includes(st.op)) {
          const w0 = st.with?.[0]?.[0];
          const dh = w0 ? num2(valueAt(drawRanges(w0, 0, salt), "height"), 1, "height") : 1;
          const f = landFn(st.with?.[0] ?? []);
          const [u] = uniformsOf(st, [dh > 0 ? dh : 1]);
          if (st.op === "blend")
            body.push(
              mat ? `{ vec3 m0 = gMat; float ho = ${f}(xz); gMat = mix(m0, gMat, ${u}[0]); h = mix(h, ho, ${u}[0]); }` : `h = mix(h, ${f}(xz), ${u}[0]);`
            );
          else if (st.op === "multiply") body.push(keep(`h = h * mix(1.0, ${f}(xz) / ${u}[11], ${u}[0]);`));
          else if (st.op === "mask") {
            const a = baked();
            const v = blurred(a, "50.0", 50);
            body.push(keep(`{ float s = ${v}(xz); h = s + (h - s) * mix(1.0, ${f}(xz) / ${u}[11], ${u}[0]); }`));
          } else
            body.push(
              `{ vec2 q = xz / ${u}[0] * 3.0 + ${u}[10] * vec2(7.13, 3.71); float n = 0.6 * vnoiseM(q) + 0.3 * vnoiseM(q * 2.1 + 7.0) + 0.1 * vnoiseM(q * 4.3 + 3.0); float t = 0.5 + (0.5 - ${u}[1]) * 0.4;` + (mat ? ` float w = smoothstep(t - ${u}[2], t + ${u}[2], n); vec3 m0 = gMat; float ho = ${f}(xz); gMat = mix(m0, gMat, w); h = mix(h, ho, w); }` : ` h = mix(h, ${f}(xz), smoothstep(t - ${u}[2], t + ${u}[2], n)); }`)
            );
        } else if (st.op === "carve") {
          const f = landFn(st.with?.[0] ?? []);
          const [u] = uniformsOf(st);
          body.push(keep(`h = h - ${u}[0] * max(${f}(xz), 0.0);`));
        } else if (st.op === "warp") {
          const f = landFn(st.with?.[0] ?? []);
          const [u] = uniformsOf(st);
          const preFn = close2();
          body = [
            `float e = footprint; vec2 g = vec2(${f}(xz + vec2(e, 0.0)) - ${f}(xz - vec2(e, 0.0)), ${f}(xz + vec2(0.0, e)) - ${f}(xz - vec2(0.0, e))) / (2.0 * e);`,
            ...mat ? [
              `vec2 sp = xz + ${u}[0] * g, mp = gMP; if (xz == gMP) gMP = sp;`,
              // the land so far is read at the shifted place: its material is there
              `float h = ${preFn}(sp); gMP = mp;`
            ] : [`float h = ${preFn}(xz + ${u}[0] * g);`]
          ];
        } else if (st.op === "detail") {
          const f = landFn(st.with?.[0] ?? []);
          const [u] = uniformsOf(st);
          const a = baked();
          const m = num2(st.cutoff, 1, `${st.op}: cutoff`);
          const va = blurred(a, `${u}[0]`, m);
          const bsrc = bake(f);
          const vb = blurred(bsrc, `${u}[0]`, m);
          body = [
            `float h = ${va}(xz) + (T_${bsrc}(xz) - ${vb}(xz)) * ${u}[1];`,
            ...mat ? [`if (xz == gMP) gMat = TM_${a}(xz);`] : []
            // this land's material
          ];
        } else if (st.op === "replace") {
          const f = landFn(st.with?.[0] ?? []);
          const [u] = uniformsOf(st);
          if (depth === 1 && k >= tailFrom && st.how === "sum") tailPieces.push({ f, test: u });
          const a = baked();
          const v = blurred(a, "2.0", 2);
          body.push(
            `{ float e = footprint; vec2 g = vec2(${v}(xz + vec2(e, 0.0)) - ${v}(xz - vec2(e, 0.0)), ${v}(xz + vec2(0.0, e)) - ${v}(xz - vec2(0.0, e))) / (2.0 * e);`,
            `  float deg = degrees(atan(length(g))), ws = 1.0 + ${u}[2] * 30.0, wh = 1.0 + ${u}[2] * 120.0;`,
            `  float ts = ${u}[0] >= 90.0 ? 0.0 : smoothstep(${u}[0] - ws, ${u}[0] + ws, deg), th = ${u}[1] >= 8000.0 ? 0.0 : smoothstep(${u}[1] - wh, ${u}[1] + wh, ${v}(xz));`,
            st.how === "sum" ? `  float w = max(ts, th); if (w > 0.0) { float r0 = gRelief; gRelief = 0.0; ${mat ? "vec3 m0 = gMat; " : ""}h += w * ${f}(xz); gRelief = r0 + w * gRelief;${mat ? " gMat = mix(m0, gMat, w);" : ""} } }` : `  float w = max(ts, th); float r0 = gRelief; gRelief = 0.0; ${mat ? `vec3 m0 = gMat; float ho = ${f}(xz); gMat = mix(m0, gMat, w); h = mix(h, ho, w);` : `h = mix(h, ${f}(xz), w);`} gRelief = mix(r0, gRelief, w); }`
          );
        }
        if (st.material !== void 0) {
          const word = isMaterial(st.material) ? st.material : "soil";
          if (word !== st.material)
            note2(`${st.op}: material '${String(st.material)}' is not one of ${MATERIALS.join(", ")}: used soil`);
          body.push(
            `if (xz == gMP) gMat = vec3(${word === "rock" ? 1 : 0}.0, ${word === "snow" ? 1 : 0}.0, ${word === "grass" ? 1 : 0}.0);`
          );
        }
      });
      const name = close2();
      if (bandNoise >= 0 && bandOk) bandable.set(name, bandNoise);
      depth--;
      return name;
    };
    const top = landFn(land);
    const last = bake(top);
    const finePass = () => {
      const tail = tailPieces.map((t) => ({ ...t, n: bandable.get(t.f) })).filter((t) => t.n !== void 0);
      const own = new Set(tail.map((t) => t.n));
      const opOfN = (n) => noises.find((y) => y.n === n)?.op;
      const bandOf = (n) => opOfN(n) === "cells" ? `float srcb_${n}(vec2 xz) { return cellsOctaves_${n}(xz, footprint, footprintAbove); }` : `float srcb_${n}(vec2 xz) { return noiseOctaves_${n}(xz, footprint, footprintAbove) * u_${n}[8]; }`;
      const testOf = (u) => `float rw_${u}(vec2 xz) {
  float e = 8.0 * footprintAbove; vec2 g = vec2(prevAt(xz + vec2(e, 0.0)) - prevAt(xz - vec2(e, 0.0)), prevAt(xz + vec2(0.0, e)) - prevAt(xz - vec2(0.0, e))) / (2.0 * e);
  float deg = degrees(atan(length(g))), ws = 1.0 + ${u}[2] * 30.0, wh = 1.0 + ${u}[2] * 120.0;
  float ts = ${u}[0] >= 90.0 ? 0.0 : smoothstep(${u}[0] - ws, ${u}[0] + ws, deg), th = ${u}[1] >= 8000.0 ? 0.0 : smoothstep(${u}[1] - wh, ${u}[1] + wh, prevAt(xz));
  return max(ts, th); }`;
      const tests = [...new Set(tail.map((t) => t.test).filter((x) => x !== void 0))];
      const seeds = [
        ...[...own].map(bandOf),
        // before the pieces that call them
        ...tests.map(testOf),
        ...tail.map((t) => {
          const text = fns.find((x) => new RegExp(`^float ${t.f}\\(`, "m").test(x)) ?? "";
          return text.replace(`float ${t.f}(`, `float ${t.f}_b(`).replace(new RegExp(`\\bsrc_${t.n}\\(`, "g"), `srcb_${t.n}(`);
        })
      ];
      const defs = fns.map(definedIn);
      const chosen = /* @__PURE__ */ new Set();
      const take = (text) => defs.forEach((names, i) => {
        if (!chosen.has(i) && names.some((nm) => new RegExp(`\\b${nm}\\b`).test(text))) {
          chosen.add(i);
          take(fns[i]);
        }
      });
      for (const t of seeds) take(t);
      const dr = (t, w) => `if (xz == gXZ) gRelief += ${w} * (${opOfN(t.n)}Relief_${t.n}(footprint) - ${opOfN(t.n)}Relief_${t.n}(footprintAbove));`;
      const sum = tail.map(
        (t) => t.test ? `{ float w = rw_${t.test}(xz); if (w > 0.0) { h += w * ${t.f}_b(xz); ${dr(t, "w")} } }` : `{ h += ${t.f}_b(xz); ${dr(t, "1.0")} }`
      ).join(" ");
      const code = `${fns.filter((_, i) => chosen.has(i)).join("\n")}
${seeds.join("\n")}
float land(vec2 xz) { float h = 0.0; ${sum} return h; }
`;
      const used = [...new Set([...code.matchAll(/\bu_(\d+)\b/g)].map((x) => x[1]))];
      const decl = used.map((n) => `uniform float u_${n}[${uniforms.find(([nm]) => nm === `u_${n}`)?.[1].length ?? 16}];`).join("\n");
      const m = (v) => Number(v.toPrecision(3));
      for (const t of tail) {
        const x = noises.find((y) => y.n === t.n);
        if (x)
          note2(
            t.test ? `tail: the ${x.op} of seed ${x.seed} (${m(x.scale)} m down to ${m(x.finest)} m) is summed where the land is steep or high: the levels finer than ${m(texel)} m add the octaves the level above could not show (sizes under ${m(2 * texel)} m), where the level above is steep or high` : `tail: the ${x.op} of seed ${x.seed} (${m(x.scale)} m down to ${m(x.finest)} m) is the land's last step summed under a mask: the levels finer than ${m(texel)} m add the octaves the level above could not show (sizes under ${m(2 * texel)} m)`
          );
      }
      for (const x of noises)
        if (!own.has(x.n) && x.finest < 2 * texel)
          note2(
            `the ${x.op} of seed ${x.seed} makes sizes down to ${Number(x.finest.toPrecision(3))} m, but it is not in the land's tail (a sum of ${x.op} under a mask or a test as the last steps): below ${Number((2 * texel).toPrecision(3))} m it is not drawn`
          );
      return {
        glsl: `${prelude}uniform float footprint, footprintAbove;
${tests.length ? "float prevAt(vec2 xz);\n" : ""}${decl}
${code}`,
        names: used.map((n) => `u_${n}`)
      };
    };
    const reachable = (all, entry) => {
      const defs = /* @__PURE__ */ new Map();
      all.forEach((t, k) => {
        for (const d of definedIn(t)) defs.set(d, k);
      });
      const wanted = /* @__PURE__ */ new Set();
      const todo = [defs.get(entry)];
      while (todo.length) {
        const k = todo.pop();
        if (k === void 0 || wanted.has(k)) continue;
        wanted.add(k);
        for (const c of all[k].matchAll(/\b(\w+)\s*\(/g)) {
          const j = defs.get(c[1]);
          if (j !== void 0 && !wanted.has(j)) todo.push(j);
        }
      }
      return all.filter((_, k) => wanted.has(k));
    };
    const passes = marks.map((m, i) => {
      const text = `${prelude}uniform float footprint; uniform vec3 uTF;
${uniforms.slice(0, m.nuni).map(
        ([n, v]) => n.startsWith("U_") ? `uniform float ${n}[128]; float ${n.slice(2)}[16];` : `uniform float ${n}[${v.length}];`
      ).join("\n")}
`;
      const code = `${reachable(fns.slice(0, m.nfns), m.entry).join("\n")}
float land(vec2 xz) { return ${m.entry}(xz); }
`;
      const reads = [...new Set([...code.matchAll(/\bTH?_(\d+)\(/g)].map((x) => Number(x[1])))].filter((x) => x < i);
      const used = scatters.filter((x) => code.includes(`sc_${x.n}(`));
      const bedsUsed = bedTextures.filter((x) => new RegExp(`\\bbd_${x.n}\\b`).test(code));
      const scs = used.map(
        (x) => `uniform sampler2D sct_${x.n}, scb_${x.n}; uniform vec4 uSc_${x.n}; uniform vec2 uScG_${x.n};`
      );
      for (const x of bedsUsed) scs.push(`uniform highp sampler2D bd_${x.n};`);
      const samplers = reads.map(
        (r) => `uniform sampler2D t_${r}; float TH_${r}(vec2 xz) { return texture(t_${r}, (xz - uTF.xy) / uTF.z + 0.5).x; }
float T_${r}(vec2 xz) { vec2 t = texture(t_${r}, (xz - uTF.xy) / uTF.z + 0.5).xy; if (xz == gXZ) gRelief += t.y; return t.x; }${mat ? `
vec3 TM_${r}(vec2 xz) { vec4 t = texture(t_${r}, (xz - uTF.xy) / uTF.z + 0.5); return vec3(t.z, floor(t.w / 4096.0) / 4095.0, mod(t.w, 4096.0) / 4095.0); } // w packs snow and grass, 12 bits each` : ""}`
      );
      return {
        glsl: `${text}${scs.join("\n")}
${samplers.join("\n")}
${code}`,
        reads,
        final: i === last,
        scatters: used.map((x) => x.n),
        ...bedsUsed.length ? { beds: bedsUsed.map((x) => x.n) } : {},
        uniforms: m.nuni
      };
    });
    return { passes, uniforms, notes: notes2, reach, scatters, beds: bedTextures, scales, fine: finePass(), material: mat };
  }

  // src/phylomorph/water/land.ts
  function makeProgram(gl, vs, fs, name) {
    const mk = (type, src, kind) => {
      const s = gl.createShader(type);
      if (!s) throw new Error(`${name}: could not make a ${kind} shader (the graphics context may be lost)`);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(`${name} ${kind} shader did not compile: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram();
    if (!p) throw new Error(`${name}: could not make a program`);
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs, "vertex"));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs, "fragment"));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name} did not link: ${gl.getProgramInfoLog(p)}`);
    return p;
  }
  var FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  function bedBaker(gl, size, extent, report) {
    const texture = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!texture || !fbo) throw new Error("could not make the bed texture");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, size, size, 0, gl.RGBA, gl.FLOAT, null);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE)
      throw new Error(`the ${size} x ${size} bed framebuffer is incomplete (0x${st.toString(16)})`);
    const temps = [];
    const grab = (n) => {
      const t = gl.createTexture();
      const fb = gl.createFramebuffer();
      if (!t || !fb) throw new Error("could not make a temporary texture");
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, n, 0, gl.RGBA, gl.FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      temps.push({ t, fb });
      return { t, fb };
    };
    const vao = gl.createVertexArray();
    function bake(land) {
      const c = compile(land, extent / size, 200);
      for (const n of c.notes) report(`land: ${n}`);
      if (c.scatters.length)
        throw new Error("the water lab does not bake a scatter (a land of copies); use cones and paths");
      const bedTex = /* @__PURE__ */ new Map();
      for (const x of c.beds) {
        const t = gl.createTexture();
        if (!t) throw new Error("could not make a bed texture for a path of river beds");
        gl.getError();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, x.w, x.h, 0, gl.RGBA, gl.FLOAT, x.data);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
          [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        const err = gl.getError();
        if (err !== gl.NO_ERROR)
          throw new Error(`the beds' texture (${x.w} x ${x.h}, RGBA32F) could not be made: WebGL error ${err}`);
        bedTex.set(x.n, t);
      }
      const texel = extent / size;
      const want = Math.ceil(c.reach / texel) + (c.reach > 0 ? 6 : 0);
      const m = Math.min(want, size >> 2);
      if (m < want)
        report(`land: a filter looks ${Math.round(c.reach)} m aside; the lab's margin is ${Math.round(m * texel)} m`);
      const rp = size + 2 * m;
      const extp = texel * rp;
      for (const e of temps.splice(0)) {
        gl.deleteTexture(e.t);
        gl.deleteFramebuffer(e.fb);
      }
      const named = c.material;
      const outs = [];
      gl.bindVertexArray(vao);
      gl.disable(gl.DEPTH_TEST);
      c.passes.forEach((p, i) => {
        const body = `uniform vec2 uOrg; uniform float uExt, uRes; layout(location = 0) out vec4 o;
${p.glsl}
void main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; gXZ = xz; gRelief = 0.0;${named ? " gMP = xz; gMat = vec3(0.0);" : ""} float h = land(xz);${named ? " vec3 m = clamp(gMat, 0.0, 1.0);" : " vec3 m = vec3(0.0);"} ${p.final ? "o = vec4(h, m);" : "o = vec4(h, gRelief, m.x, floor(m.y * 4095.0 + 0.5) * 4096.0 + floor(m.z * 4095.0 + 0.5));"} }`;
        const prog = makeProgram(
          gl,
          FULL,
          `#version 300 es
precision highp float; precision highp int;
${body}`,
          `land pass ${i}`
        );
        gl.useProgram(prog);
        for (const [n, v] of c.uniforms.slice(0, p.uniforms)) gl.uniform1fv(gl.getUniformLocation(prog, n), v);
        const sz = p.final ? size : rp;
        const e = p.final ? null : grab(rp);
        outs[i] = e ? e.t : null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, e ? e.fb : fbo);
        gl.viewport(0, 0, sz, sz);
        p.reads.forEach((rd, unit2) => {
          gl.activeTexture(gl.TEXTURE0 + unit2);
          gl.bindTexture(gl.TEXTURE_2D, outs[rd] ?? null);
          gl.uniform1i(gl.getUniformLocation(prog, `t_${rd}`), unit2);
        });
        (p.beds ?? []).forEach((id, k) => {
          gl.activeTexture(gl.TEXTURE0 + p.reads.length + k);
          gl.bindTexture(gl.TEXTURE_2D, bedTex.get(id));
          gl.uniform1i(gl.getUniformLocation(prog, `bd_${id}`), p.reads.length + k);
        });
        gl.uniform2f(gl.getUniformLocation(prog, "uOrg"), 0, 0);
        gl.uniform1f(gl.getUniformLocation(prog, "uExt"), p.final ? extent : extp);
        gl.uniform1f(gl.getUniformLocation(prog, "uRes"), sz);
        gl.uniform1f(gl.getUniformLocation(prog, "footprint"), texel);
        gl.uniform3f(gl.getUniformLocation(prog, "uTF"), 0, 0, extp);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.deleteProgram(prog);
      });
      gl.activeTexture(gl.TEXTURE0);
      for (const t of bedTex.values()) gl.deleteTexture(t);
      return { texture, size, extent, notes: c.notes };
    }
    return { bake, texture };
  }

  // src/phylomorph/water/person.bin
  var person_default = __toBinary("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ZABlAHcAnQCYAJAAJQAbAGYAXwBgAF8AigCLAHoAcwCVAHoAlQCdAI8AIAAlAF0AVwCRAJwAJwAmAJEAJgAsAJwAHAAnAJQAnACRAJIAVwAwAJsAHACcAJoAnACUAHYAkAAbAHEAdgCeAHUAngAcAJcAIACPABwAmwB1ACAAlwCfAJcAnQB3AJgAoQCgAJ0AlQChAKEAdABwAJEAogCjAKIAkQCSAKYAmgCZAKUAmQCUAKQAlACRAHIAmwCaAKsApQCZAKoAmQCkAG0AcgCoAKkAkgCTAKwAqACnAKIAowCkAKgApwCmAKMAogCSAKsApgClAKoAsQCtALIAswCwAKQAtACxALQAtQCuALUAsgCvALcAuACzALQAtgC1ALYAtwCyALwAvQC4ALoAuwC2ALsAvAC3AL8AwAC9AH8BvwC8AKMAuQC0ALkAowCpALoAqQCTAHIAdQCbAGYAbQCsAKwAqACrAF8AZgCsANoA2QDFANkAsADGAMMArADBAMkAXwDDAMcAwwDCAMkAyADHAMsAxwDCANAAywDNANMAzADQANQA0ADRANgAxQDWAMUAygDXAMoAhACJAIUAygDPAMIAxADNAMwAyQDLAGQAfQB/AIwAfQB+AIsAewB8AGQAfgB9AF8AyQCKAHsAigDJAMkAzAB7ANMA1QCHANYA1wDfANUA0wDSAN0A0gDUANcAiQDcAOQA1QDdAOAAhwDVAOMA3QDeAIcA4ADhAO0A5ADjAN8A3ADqAOYA4ADkAOwA4wDlAOIA6ADpANwA6QDqAHsB3wDvAOAA6wDnAO8A6gDzAPAA5gDtAOgA8gDzAPkA9QDuAPUA7ADuAIAB7wD3APQA6wDmAOsA9ADxAPYA7QDsAPwA+wD9AAAB+gABAQABAQEHAf0A/gAEAQIBAwGNAP4A/wAGAfsA+gAAAfoA+wD8AGUA/ABwAKAAcAD8AJYAoAD9AAgBBAEFAXkAlgAEAQoBDQEOAQ8BCwEQAQwBDQEKARIBDAEVARcBGAEZARwBGgEUARQBHQESARYBGwEaAR0BFgERARkBHwEeARsBIAEeASEBIwEiARIBFQERARQBGwEdAR4BGQEWAR4BFgEbARkBGAEfARMBJgEOARgBKwEtAS0BKwEvASYBLgEvARMBDgERARkBEwEWARMBGAEXAfcA+ADzAPIAMwE0AfEAMQEyATgB+QD3ADEB9ADwADUB8AD2ADgB9wA0ATYB9gD1ADMBMgE0ATkBMQE1ATEBOQE6ATIBOwE0ATwBNQE2AUIBOAE0ATwBOQE1AT8BNgE3ATQBPQE+ATkBPAE6AUMBPAE/AU0BRAFCAUoBQwE/ATkBRgFHAU8BQgE+AUUBPAFDAUkBPwFAAUsBQAFBATwBRQFGAU0BTgFPAVEBSQFLAUwBTQFSAVIBSwFMAUYBRQFHAVcBSQFRAVMBRQFKAVABVQFWAUUBUwFUAVYBTQFIAVcBSgFJAVkBUwFXAVYBWwFcAVwBWAFWAVMBWQFaAV0BVwFRAVsBYQFiAWUBgQFcAVkBXwFgAWQBWQFdAWMBXQFeAWoBZQFiAV8BZgFnAWYBZAFjAWYBXwFkAWEBZwFoAWkBYwFlAWsBZgFpAXEBagFoAWgBbAFtAWYBbgFsAWwBcQFtAWsBbwFwAXABdQFzAXYBawFyAXYBcgFzAXcBbgFrAXUBdAFxAXUBcQFsASkBIwEiARMBDAEYAQ0BDgEqAScBJgETASoBJwF5ASQBMAEnAS0BJAEfASUAHwAdAHYAjwCQAG4AdgBxAGcAbgBxAIwAZwBhAH0AjACLAIIAiACJAOgA4gDhAOgA8QDyAPEAMgEzARIAFQAUAAAABwAGAGEAiwCMAHwAggCDAIgA4QDiAGwBdwF4Ac0AzgDRAN4A1gB7AeUAewHuADcB9QD5AEEBNwF9AUwBQQFEAV4BUQFYAXABaQF+AXUBcAFyAXoBLgEmAS0BMAF5ASgBJgEOAXoBJQEsASYBKwEYASQBJwEZAScBKgEmAdEAzgDYAMQA2gDOAO4AgAH5AH0BfAE4AUQBfQE4AWUBXgGBAXIBfgFqAXUBcgFxAVsBYAFhAUcBVAFVAToBRwFIATsBOgE9AVsBVQFUAVABSAFHATIBOgE7ASgBJQF6ASkBKAENASoBLAEpAXUBeAEsAS8BdgF1AXcBdgEvAS4BLAF4AbAAggHGAL0AhwGGAcAAiAGHAbMAhQGCAbgAhgGFAcYAiQGKAYYAhAGDAc8AigGEAYoBkAGEAYcBjQGMAYgBjgGNAYUBjAGLAYkBjwGKAYkBigGQAYQBkgGRAY8BlAGVAYoBlQGQAZABngGXAZIBlwGYAY4BnAGbAYsBkwGZAYwBmgGTAZQBnQGeAY0BmwGaAZEBmAGWAZcBoAGYAZwBpAGjAZoBogGhAZsBowGiAZ4BrQGmAaMBqgGpAaABpgGlAaQBqwGqAaIBqAGnAZ0BrAGtAaMBqQGiAakBqgGuAagBrgGnAdsBsAGvAasBswGqAbUBvAG3AbABtwG4AQIBjQCAAAcBAgGAAJ8BpQHGAZYBnwHLAdwBtAG/AccBsQG0AZEBlgG+AckBxwHEAc4ByQHEAcUBxAHBAYMBkQG+AcgBxQHAAQYBzgHFAQUByAHMAf4ABgHIAc0B0AHPAQABBwG+AcoBwgHLAcoBywHGAc0BxgHDAQYB/wDCAckBzgHCAccByQHKAbYBtQGtAbQB0QHUAdMB1AHRAdAB2gHZAcMB2AHaAbwB1gG3Ac8B2QHXAa8B1QHYAbgBtwHVAbQB1wHRAa0BtQHbAaYB2wGvAaoBuwG6Aa4BugGyAcQB3AHdAaUBrwHDAbEBxwHNAdUB4wHeAdgB3gHkAdcB3wHSAdoB5AHlAbwB4QHgAdkB5QHfAbcB4gHjAdYB4AHiAeEBvAHmAbwBtQG2AbYBuQHmAbsB6QHoAbMB6gHpAboB6AG5AbkB6wHnAVIC9QH0AVMC8wHyAVEC9AHzAesB9gHxAfYB8gH3AfkB/wH+AQACBAL9AfoBAQL/AfsBAgIBAvwBAwICAgMCCQIIAv8BBwIGAgECCAIHAgkCDQIIAgcCDAILAgcCCAIMAggCEAIPAggCEQIQAgwCDwILAg8CEwISAuABFAIVAuMBFgIXAuIBFQIWAucB8QEUAvEBGQIYAhQCGAIaAhYCGwIcAhUCGgIbAh0CIgIhAhgCIQIeAiICJAIjAiECIwIlAh8CJgInAh4CJQImAiQCKQIoAiMCKAIqAiYCKwIsAiUCKgIrAigCLQIqAikCLwIuAi0CLgIwAjICMQJbAvEB9wEZAv0BBQIkAgUCCgIpAgoCDgIpAjQCOQJJAuQBNQI2At4BFwI1AjYCOgI0AjUCOAI6AkgCSQI3AjwCQAI+AjsCPwJAAj0CRAJBAkACRQJCAj8CQwJFAjkCPgI9Aj4CQgJEAksCSgI0AkgCMwJMAvABUgJRAu4BUwL2AcEAqwDCAO8BUQJTAiACJwI/AhcCHAI4AicCLAJDAq0ArgDEANoAxACuAK4ArwDaAIIBiwGPAYsBkwGUAZMBmQGUAZkBoQGdAaEBpwGsAfgB/gEEAv4BBgIKAgYCCwIOAkICRQJHAi8CVQIuAg4CVAJVAjICRwJDAkcCMgJGAlcCQwIsAgsCEgJUAmsDZgNOAloCVwJYAjECMgJXAmwDawNcAl8CWAIsAisCKgIwAlYCXwIwAhACYAIPAmcCWgJYAhICYQJUAlQCYwJVAmkCWAJWAmYCMAIuAjACZgJlAmsCXAJdAhMCYgJhAm0CYwJUAmwCMQJnAnMCawJqAnECZwJpAnQCbANrAlUCcAJvAjECbAJoAmMCbQJwAngCcgN9AnMDcgOJAn4CcwOLAnQDdgJ/AnQDdQN2AnUDdgN3AnYDdwN5AngDdwODAqIClQKTAo8CnwKeAqgCmgKZAqMClgKYAqYCmAKdAm4DbQOaApACoAKkApQCogKrApgCpgKlApwCqgKfAqECkQKSAqACkAKWAqICrwK1AqYCqwKxAqoCtAKtAq4CoQKeAq8CogKhAp8CrQKsArMCqAKnAqACowKlAqkCbgOoAq0CtwK2Ar0CswKyArgCoAKxAr4CqQKzAq4CuQK6AqACuAK7AqsCtQK8ArQCvwK3ArkCrgKsAq8CugLCAsQCvQK7AsACuAK8AsUCvgK9ArgCwAK7ArcCyALHAskCwALCArkCygLLAsACyQLMAroCywLNAsoCuQLBAskCzgLQAssCzwLRAs4CyQLNAtMCxQLDAsgC1wLWAtgCzgLRAt0C0wLSAs4C2ALbAsoC2QLaAtkCygLHAs8C4gLkAuMCzwLaAtcC4ALfAs8C4wLiAtsC2ALRAucC2QLWAukC3QLcAuYC2wLkAtoC5wLoAuIC4wLkAucC7gLvAuMC8AL1Au4C5wLfAu8C4wLoAuAC6wLsAuMC7wLwAvkC7gLsAvgC7QLmAusC9wL2Au8C/QL8Au0C5gLxAv8C8QL1Au4C+wL6Au0C+AL+AvAC/AIDA+4C+QL7Av0CCwMKAwYD7QL/Ag0D/wIDA/sCCQMIA/gCBgMMA/wCCgMPA/kCBwMJA/cCEAMFAwcD+QL2AgYD+ALtAgsD/QL6AvcCBQMEAxQDBwMEAxcDCwMIAwUDEgMRAwsDFwMWAxgDBgMNAxoDDQMPAwkDFAMVAwYDEwMZAw0DGgMYAxcDHwMgAyADGgMWAxQDHgMfAxoDIAMhAxIDJAMcAx4DFAMRAx0DEwMYAx8DFwMVAy4DKQMoAyADLwMsAzEDNgMyAykDLQMrAwEAAAADAAsACgA1AD8DAgAAAAsAPQM/Az8DCgALAD0DPgMPAAIAPQMOAAwACQANAEMARAAtAD4AQwA/ABQAPgM9AxQAPQMLABUAFgAQAAAAAQAHAFAARAMJADwAFwA1ADQAMgBEAzEACQBEAzUAMQA2AFMADQBRAFMAUAAMAD0AQANAAAUAVQBRAEEAQgA+AEAAQQA9ADIARwA2AEcARQBIADMANAA3AEIDMwBaAEEDQgNaAEUDPAM6A2EDYANqAyoDKAMpA00DVgNXA1YDTQNRA1UDVgNRAyoDVwMoA1sDXANVA1QDWQNdAyYDJwNQA08DUANNA1ADTwNUA2QDRwNGA0wDUgNRAzMDNwNWAzADLAMzA1gDZANiA0cDagNgA2kDagNHA1gDNANjA2kDYwMyA1kDKgM0AykDMgNjA2EDaANVAzMDLAMvA1MDVANPA2cDVQNoA04CZgNvA1IDTANaA2UDMQMwAycDWwNaA2gDagNpA2UDaQM1A1ADJwNeA14DSANQA1QDJQMmA1wDWwMnA2EDXAMlA18DYgNGA3ADRgNgA1UDXANhA3ADXwNGA0oDOAM5AzgDOgM7AzoDOAM5A1YDNwMoA+0C/gIAA/MCAQMCA+YC7QLyAuoC8wL0AtsC5gLpAtUC1ALTAtAC2wLcAswC0ALSArsCzALDAtQCxgLFAsYCvwK+Ar8CtAKpArQCqgKpAqQCsAKyAqcCmQKXAqoCnAKbAngDeQNvAnoDeQOEAnoDewN7AlsCaAJqAkYCWwJdAkICRgJOAkQCQgJOAk4CTQJBAl4CdAJ1AkwDSwM4A0sDTgNIA14DWgM5A0UDSANJA0UDcQNIA3EDSQNIA0kDSANNA0gDSQNPA0oDOQNaA0UDOANLA0UDSANOAzgDRQNIA3ADYAMlA2kDNgM1AxkDIgMjAyQDEgMbAxIDEAMOAwwDGQMbAwADDAMOAxAD9wICA/cC6wL0AuUC6gLrAtUCyALGAsgCvwLGAnwDewOGAmkCZQJ7Al4CdQJ2AmICYAJeAlkCXgJgAlACWQJgAk8CUAIQAlACTwJvA1kCUAJmA14CWQJrA30DfAOKAngCfQOIAm0DbgOpAtMC3QLeAt0C6QLqAukC8gLzAvICAAMBA3wCewJlAnkCegJwAm0CbgJ5AncCeQJuAnYCdwJhAnYCdQJ/An4CfwJ1AnMCaAJ9AngCfQJoAoECiAKWAogCigKYAooChgKdApQCnQKGApUClAKGAocChAKTApECkwKFAoICgwKSAo8CkgKDApwCjwKAAo0CjAKbAowCiwKaAosCiQKZApcCmQKJApAClwKJAoECiQJyA3MCfQJyA34CcwJzA40CfwKMAo4CdAN/Ao4CgAJ1A4ACgwJ3A4IChQJ4A4UChAJ5A3wCbwJ5A4cChgJ7A3ICewJ7A3ECcgJ8A3gCcQJ9AwEAAwCBA4UDiQN+Aw4AEQCBAxYAigMTAI8DkAOOA5EDjQOMA5EDjgONA5IDEwAhAI4DkQOPA44DkAOVA40DjgOUA5YDlAOYA7UDTQBBA4YDmgOFA4YDngOaA50DoAOwA5YDpQOkAy4ALQClA4cDigOLA6MDiwONA6cDqAOsA6YDpwOrA6sDqQOtA6kDqgOuA5sDrQOdA0wGrgOcA4kDsgOEA6kDqANEALIDUgCEA7ADswOxAzoAVAC0A6oDRABJAKIDtAOvA68DsAOgA6oDSQBMADoAoQM5ALIDrwO0AxMAEAAWABAADwAVAJcDmAMvAK4DTAC1A5gDmQMvAKIDoAOhA1QAsgO0A8kDwgPDA8QDwwO4A70DuAO3A88D0APWA9UD1gPcA8MDwgO4A7cDuAPfA8UDxgO6A7kDugPgA9cD2APdA8oDywO/A9ED0gPiA9gD4gPZA9ID0QPTA9ID0wPZA9gD2QMQBL8DwAO7A8ADxwPBA8ADwQO7A7sDvAPhA9MD1APaA7YDtwPfA84DnwB3AM0DzgPKA+sD5QOUAy8AmQPlA+oD6QPrA+UDkwAwAOkD6APmA80D7AOPA8gDzAPsA84DzQPjA5ADjwPsA58AzgPjA3gAeQDtA3cAeADuA+cD7gPLA+4D7QPHA/UD9APpA/QD8wPpA/MD8gPoA/ID6APmA+gD8QPmA/ED8APlA8kD9QPpA/gD9wPoA8QD+QP1A/kD9QP0A+8D8APxA/UD+APzA/AD9gOTAPcD+AP6A/8D/AP9A/4D+gP7A/ED9wP+AwEE/gP7AwIE+wP8AwQE/wMABAMEAgT/AwYEAQQDBL8ABAQFBL4ABgQDBH8BAwQEBPAD8QMBBAYEvgD2A/kDBwT4A7YDCQT5Ax8ECwQMBAkECAQHBA8EDgQJBAsEEAQMBA4EDQQJBAsEFAQQBA8EEQQNBBEEEwQIBBYEFwQTBBIEFgQRBBQEHgQLBBkEGAQWBAsEHAQdBBAEHQTdAxgEGgQWBNkD2gMVBOADuwPSA94D3wPPA7sD4QPTAxIEzwPVA9UDGQQSBBkE1QPbAxAEFQQMBBcEGgQeBCAEFAQLBAoE+gMIBNsD3AMhBCQEHgQaBBsEIwQYBCMEJAQaBB0EJQQiBCEE3AMnBCoEKQQjBCYEKgQbBCkEKwQkBBwEvQQlBNsDIQQnBDMEMgQpBCUENQQwBCwEMwQqBCgEIgQvBDIENAQrBL0EwQQ1BDEELAQmBCYEJwQtBDUEPgQ5BDwEOwQyBC4ELwQ5BC8EMAQ5BMEEPwQ9BDoENgQsBDEELQQ3BDUEPQQ+BDYEPAQzBEEEQwREBEEERARFBEAERwRIBEAESARJBEAESQS8A0QECAEJAUcESwRIBEkE4QO8A0EERQRGBEAEvANCBLwDwQPHA+0DQwRCBHkACAFDBEwETgRQBFAETgRPBFMEVAROBF4EVARWBF4EUwRUBFwEVgRdBF4EWARTBF8EVARTBFsEWARgBFgEYgRgBF0EYgRgBFcEUwROBFgEXgRcBGIEWARdBF0EXwRYBGEEYARbBFoEYQRvBGgEbQRxBFAEUwROBFkEWARbBFUETgRTBFUEWARZBD0EdgQ5BDgEOQR2BDoENwRzBHMEdwQ2BHcEeAQ8BHgEeQQ7BHMEdAR8BH4EgQR4BIQEgAR2BIEEggR5BH0EdgR/BIIEgwR5BIYEhAR6BH4EfAR7BI8EkASEBHsEfASJBJAEkQSEBIwEiwSBBJEEigSABIcEjASFBIsEjQSCBI0EjgSDBH8EgASKBH4EewSIBI8EigSRBJMElASNBJUEmQSMBJIEigSYBI8ElASTBJoEmASPBIcEiQSWBJ8EoASTBJcEmASdBMIEngSaBJsEnwSZBJUElgScBKUEpwSgBJ0EngSkBKcEpASeBKYEpQSfBJsEnASiBKEEpgSbBKEEogSpBKgEqwSlBKwEqgSkBKMEpASqBLMErwSqBK0EsQSrBLEEsgSrBKkEqgSuBLAErQSoBKgEqQSuBK0EtASyBLQEtQSyBLcEtgSzBLgEtwS1BLkEuAStBLAErgS5BLcEugSuBFoEUAROBE8EagRsBGkEWwRVBGwEbgS7BGsEagRnBOMD5AOTAxMAjAOKA74DwgPIA74DuAPCA9ED0APfA9YD1wPdA9wD3QMiBNwDIgQoBC4ELQQnBDcEOAR1BCMAkwMhAIwDEwCSA8oDxQPNA7kD4AO+A9AD0QPXAy0ELgQ3BAoEEwQUBB4EJAQcBCQEKwS9BHkEvgQ/BHkEvwS+BIMEhgS/BI4EjwSGBJMEmgSPBKsEwASnBLIEtATABLwEagRoBG8EcgRxBG8EcgS7BGoETwRQBLwEcARuBLsEcgRpBGgEUARaBGYEYQRbBGwEaARQBL0ENATBBGYEcgRvBL4EegQ/BKAEwgSaBMAErASnBLQEswSsBJ0EnASWBIkEkgSXBHwEfwSKBJwEnQSiBKIEowSpBGsEagRPBGoEawRsBG4EawRnBLcEuwRuBHEEuwS3BLkEcARxBHIEuwRxBHAEuQS6BMAABQTHBAAE/QPDBMMEDATIBAUEAATGBAwEFQTJBNoD1APEBBUE2gPFBIgBxwTLBMYEwwTKBMMEyATMBMcExgTLBMgEyQTNBM0ExQTPBMwEyQTSBMUExATOBM0EzwTUBM8EzgTVBMoE0ATWBMsEygTQBNEE0gTZBNIEzQTZBI4BywTXBNkE1ATbBNAE1gTcBNcE0ATcBJwB1wTdBNUE0wTaBNUE2gTeBNkE2wTfBNsE1QTeBN0E3ATgBNgE2QTkBOIE3QTlBN0E4QTlBOoEBAXnBOUE4ATpBOoE5wTsBOcE5gTtBNQD0wPhA8QE1APxBEsE8QTUA9oE+QT1BNME8gT5BEYERQTzBPYE3QG/AfsEwAHBAcQE8QTyBEoEzAHAAUsE8gTxBEQECQHMAUYE8wTyBPME+QTyBPgE+gT1BPoE/QT0BPMESgT7BPcE+ATzBPYE+gT4BOsE4wTkBOsE4ATjBP0E/AQCBfQE/QQDBfwE6AQABeYE9AQBBe0E5gT+BOgEvwEABeQE3wQEBd8E3gTmBKsB5QTvBPYEwQHdAd4E9QT0BOgE/AT6BP4EAQUFBQEFAwULBQAF1AHTAQMFAgUMBfAE/wQHBQIFAAUGBewE/gQKBf8E7AQJBdIBSwJMAksC0gHfAUoC3wHlATYC5QHkAfUB/AH7AQgFDgUNBfAEDQXrBLMB7wQPBe8E6QTuBOoBDwURBeEB5wHgAbkB7QHrAegB7gHtAewB7wHuAeoB8AHvAfAB6gERBe4EDQUOBfABEQUPBV4FFwUVBVICXgUWBRAFDgUUBRcFFAUYBfQB+wH6AfMB+gH5AfIB+QH4AfIB+AEAAv0B9wHyAfcB/QEdAhkCHQIYAhoFGQUdBR8CGwIaAhsFGgUeBfwBGwUgBR4FHQUjBSEFHAUiBSAFHgUkBQMCIAUJAiQFIwUmBSEFIgUlBQkCJwUpBSkFJgUrBQcFCQUuBQoFBQUwBQkFCgUvBQ4FBwUtBRQFLQUxBS0FLgUzBS8FMAU1BS4FLwU0BRsCHwIgAhwCIAI7AjwCOgI4AjkCNAI6AjYFMQU6BTEFMwU3BTsFOgU8BToFNwU+BTgFOQVABTcFOAU/BT0FPAVBBTwFPgVDBT8FQAVFBT4FPwVEBUIFQQVGBUIFRgVHBUYFQwVJBUsFWgVmBUwFUAVTBRwFNgU7BRwFOwU9BSIFPQVCBSgFQgVIBUwFMwI3Ak4FXQVMBQUFCwVNBTAFTQVPBU0FTgVRBVEFUwVSBVIFOQU1BTgFNAU1BTQFOAU3BTYFMgUxBRwFGAUyBRgFHAUfBVMFUAVUBVIFUwVWBVYFVAVXBVwFPQJBAlUFVgVZBVgFWQVbBVAFNwJcBVQFXAVBAhMFDwXuBBIF7gQQBQ4FCAUHBUwCMwJMBRIFEAUXBRMFEgUXBfABEwVeBQwFTgULBQYFXQVOBTkFUgVVBRoFFgUVBUAFVQVYBfgDCAT6A/wDIAQfBPwDHwT9A8oEzATRBNYE0QTYBNwE2ATjBOsE6QTgBOkE6wTuBNMBTAJdBRsF9QEWBRkFHwUhBR0FIQUlBSMFJQUoBVcFWgVbBSgFSAVgBUsFYgVYBWIFYwVFBSYFKAVfBUoFZQViBXMGZwVNAmMFYQVqBWoFRAVFBUQFagVJBWsFKQUsBXQGdgVnBXIFdAVjBWsFLAVtBWAFRwVvBXQFcAVhBUoFZgVzBXEFbwVHBUkFYQVwBXYFdQVoBSwFKwVsBUoFcgVlBWwFXwV5BXgFeQVfBXcFfAVyBXEFegVvBX4FcwV1BXwFfQV0BX8FfgV2BWAFbwV6BW4FYAV7BXoGlgWUBYkFlwWWBYoFlwWJBXwGgQWCBX0GggWEBX8GjQWOBX8GhAWFBa0FrAWeBbMFsgWkBaAFnwWtBa4FsAWjBbEFtgWoBXYGswWlBZsFogWvBZ8FqAW2BZwFngWsBacFmgWqBZoFnQWpBawFqQWdBasFrgWhBa0FtgXABbEFsAW8BbUFqgW4BbkFtwWpBboFuQWsBaoFqQW3Bb4FvQWyBasFvAWwBbQFvgWzBasFrwW7BboFxQW5BbgFtwXBBcgFxgW9BcMFxwW8BckFyAW+BasFuwXGBbYFvAXHBb8FuAXCBcQFwQW3BboFwAXNBcAFxwXNBcQFzAXBBc8FzgXGBcsFzQXHBdAFzwXIBcIFwQXSBdQF2AXNBdAFzgXPBcQFxQXWBcsFxgXXBcUFzQXYBcoFwgXTBcEFzAXSBdUF0gXMBdQF1wXbBdYF2AXcBdkF3AXYBd4F3QXOBdUF1gXaBdMF0gXhBegF5wXdBdUF2gXlBdkF2wXmBeAF0wXiBeQF4QXSBdoF3AXvBeAF4gXrBe4F7AXlBeIF4QXqBeYF7wXcBfIF6gXhBe4F8wXsBeUF7AXzBeQF5QXyBfwFAAbvBfIF8wX6Be4F7wUABvkF9wXqBesF6gX3BfEF/AXvBQQGAQb3BQMG+AXxBQgGBQb6BfYF9wUBBvoF+wUHBvgFCgb8BQoGDgYABvkF+gUFBvsFAAYOBggGBwYVBhEGGAYKBhgGGgYOBgYGBQYTBgMGCQYXBgcGDgYaBgQGBgYUBhIGDwYBBhYGEwYFBgIGAQYPBhsGEAYdBh8GHAYPBh4GIwYRBiIGIAYTBhAGDwYcBhYGFQYhBiUGIQYaBhQGEwYgBhEGFwYkBhUGGgYhBhIGFAYfBiIGIQYrBigGLAYjBh8GIAYqBh4GJAYoBiUGIwYsBikGJwYcBh0GHAYnBh4DLQMuAy0DHgMcAyQDMQMrAzEDIwMiAywDIgMdAzMGOQY6BiwDHQMhAygGLQY3Bi0GOwY3BjwGOwYtBh8DLgMvAzoGKwYsBjwGLwYnBjgGOQY0BjwGNgY9BjQGPQY2Bn4DgQOAA4cDiwOeA0oGhQN+A4YDhQNKBoADSAZKBlIABQAHAIIDUgCDA0gGEQAQAIADgQMRABAAigNJBoIDfgOJA6gDpQNEAKMDpANLBooDEAATAH8DgwMHAK0DrgNMBrEDiAOFA6MDSwaeA50DsQNNBp4DSwafA5oDnwNNBpsDTQafA7MDrwOyA7MDiQOIA6cDpAOlA0sGpgOfA5wDoQOgA5wDOQChA04GQwZFBikGOAY2BmoGcAZyBjUGYAZcBjUGPwY0BlYGXAZgBl4GWwZaBmQGWwZeBjEGXQZZBlcGVgZaBloGVAZXBm0GawZPBlUGVAZaBmEGaAZrBj4GbwZfBlAGTwZpBnEGbAZQBjkGKQYqBmIGZgZoBmEGUAZsBnEGQQY9BmIGYQY/BjQGPwZsBlAGYQZtBjcGPgZCBj4GMwY6BlwGVgZYBj4GbgZvBl4GXwZvBlsGZAZjBlwGXQZiBlwGYgY1BmIGaAZhBm4GPgY7BjIGZwZjBnAGbwZxBm8GbgZxBm4GPAZABjAGZgZdBmUGMQYyBmUGMAYxBncGaAZmBjAGdwZmBkMGRAZGBkUGRgZEBkcGQwZOBkMGRwZFBjMGPgZCBl8GYAYzBi0GKAYkBgkGCwYXBvgF/QULBgwGDQYZBv4F/wUNBvEF9AX9BeYF5wX0BekF4AXwBeAF6QXeBdsF3QXnBdcFzgXdBd8F3gXQBdEF0AXJBcoFyQW0BbsFvQXGBa8FsgW9BbIFrwWiBbUFtAWmBX8GhQV6BYEGkgWPBYEGhwWGBWYFaAV1BVoFZwVoBVoFTQJnBVUGUwZDBlQGTgZRBlcGTgZRBmcGQwZEBlEGWQZYBk4GUQZSBngGUgZRBlIGWQZWBlIGWAZZBlMGVQZjBlYGVwZRBkMGZwZRBmoGaQYwBkEGQAY8BjkGKgYrBiQGJgYuBi8GLgYmBh0GJgYZBhcGGQYmBgsGDAYZBhsGGQYNBgIGDQb/BfYF/wX1BfAF6wX2BesF8AXgBeAF3wXRBYMGlQWRBXQFfQWGBWkFbQWBBU8CKgVrBU8CDQIqBWQFcwZvA2kFdAZzBnQGaQV/BXcFgwV8BYQGkwWVBYMFjAWTBXUGpgW0BegF6QXwBegF8AX1BfQF9QX+Bf0F/gUMBocFcQVwBXEFhwV6BYUFewV6BYQFeAV7BYIFbAV5BYEFbQVsBYkFfwWABX8FiQV+BYMFdwVzBYwFmwWhBZMFoQWjBZUFowWoBaAFkgWRBZIFoAWeBZ4FkAWPBZwFjQWQBY0FnAWdBZoFiwWOBacFmQWLBacFmAWZBZgFpwWmBZcFpgV1BpcFdQalBZYFpQWkBZsFjAWUBYwFgwV5Bn4FegZ5BpkFmAWKBZkFewZ8BosFfAZ9BosFfQZ+BoQFfwZ+BpAFfwaABocFgQaABpIFgQaCBn0FgwaCBnwFhAaDBgkAAAANABIAFgAVABsAGgAcAB0AGAAZAB0AGQAaAB4AHwASABoAGwAdABoAJwAcABkAJgAaACgAKwAmAF0AMABXACkALgBdAF4AQgNYAAoACQAxAAoAMQA1ADQATwA3ACgAPQA+ACkAPgA/AAsAFwAUAB8AIQAWACMAHwAiACIAJAAjADwAGQAXAFgAQQNNAEMASQBEAEEASABCAEAARwBBAFsATABJAEcASgBFAEUASwBGADIANABKAEMDMwBLAFkATQBMAFwAOQBaAA0ACABRAEUAQwBCAFEACAAFAE8AUABTAFwAVgBVAFUAUgBUAEYAWwBDADsATgBWAE4ANwBPAFUAOgBcAEYAWQBbAFwAWgA4AFEAVgBOAA4AEAARABIAFQAPACoAXQArAEsAXgBZACsAXQAsADsAOAA3AFUAVgBRAHIAbABrAG0AYQBsAGYAYABhAHsAggB8AIEAiACCAGwAYQBrAGAAiwBhAG4AYwBvAGIAjABjAIMAiQCEAHMAaAB0AH0AjgB+AIQAhQCOAH4AfwB9AH4AhQB/AIQAygCFAGgAZABpAGkAagBwAGkAZABqAHgAlgB5AGQAjQBlAH8AhgCAAHcAmAB4AF8AiwBgAHoAnQCXAHYAcwB6AJwAJgCRAF0AkQAsAJIAMACTAJsAnACaAJEAVwCSAJoAlACZAHYAGwCeAHEAngB1AHoAjwB2ABwAngAbAJcAjwB6ACAAnwAkAJcAdwCfAJgAoACWAJ0AoQCYAJUAdAChAKEAcACgAKgAmgCnAKcAmgCmAKYAmQClAJkAlACkAKQAkQCjAHIAmgCoAKsAmQCqAG0AqACsAKgApgCrAKMAkgCpAKoArQCrALIAsACvALEArgCtAKQAsQCqALQArgCxALUArwCuALcAswCyALYAsgC1ALkAtgC0ALwAuAC3ALoAtgC5ALsAtwC2AL8AvQC8AL4AuwC6AH8BvAC7AKMAtACkALkAqQC6ALoAkwC+AKwAqwDBAF8ArADDANkAxgDFAMMAwQDCAMkAwwDIAMUAxgDKAMgAwwDHAMUAygDOAMkAxwDLAMsAwgDNANAAzQDRAMwAywDQAM4AxQDYANMA0ADSAMUA1wDWAMoAiQDXANIA0ADUAIUAzwCGAIwAfgBkAIoAewCLAGQAfwCNAMwAgQB7AIEAzADTANMAhwCBAMoAxgDPANEA2ADUANoAxQDOAMQAwgCtAIcA2wCIAN4A1ADYANUA0gDdAN0A1ADeANcA3ADfANsA4QCIAOQA3QDjAOAA1QDkAOMA3gDlANYA3wB7AYcA4QDbAO0A4wDsAN8A6gDvAOYA5ADtAOIA6QDcAOwA5QDuAHsB7wCAAesA4ADmAOAA5wDhAO8A8wD4APYA7AD1AOgA8wDpAOkA8wDqAIAB9wD5APQA5gDwAOsA8QDnAO8A+AD3APAA7QD2APsA/gD9APsA/wD+APoAAgEBAfoAAwECAfoAZQADAf4ABQEEAQEBAgEHAQMBZQCNAPsAAAH/APoA/ABlAGUAcABqAKAA/AD9AAgBBQEJAXkABAEIAZYA/QAEAQoBDgEMAQ4BDQEMAREBDAESARwBFAESARwBEgERARoBGwEUARwBEQEWAR0BEQESARYBHgEgARUBDAERARYBGgEcASABGwEWARsBFgEdARgBLQEfASYBLwErAQ4BDAERARcBGQEWARMBEQEMARMBFwEWAfcA8wA0AfIANAHzAPQAMQHxADEB8AA1ATUB9gA2ATYB9QA3ATEBOgEyATwBNgE/AUIBNAE+AT8BNwFAATsBPQE0AUABNwFBAUQBOAFCAU0BQgFOATkBRwE6AU4BQgFPAUoBPwFJAU8BPgFIAUUBQwFKAUkBQAFLAUsBQQFMAT0BSAE+ATwBRgE5AU0BTwFIAVEBSwFSAVMBSgFXAVABVgFIAU0BUQFSAVgBTQFWAUUBVAFHAV0BUQFeAVUBWwFWAYEBWAFcAVkBVwFdAVMBWgFUAWMBXgFlAVsBYgFcAWUBXAFiAWQBXQFjAVkBYAFaAV8BWQFkAV8BZwFgAWYBYwFpAWoBYgFoAWEBaAFiAXEBaAFtAWsBaQFvAW8BaQFwAWcBbAFoAW4BZgFrAWYBbAFnAWsBcAFyAXIBcAFzAXYBcwF1AXcBawF2AW4BdwFsAXUBbAF4ARgBDAEOAQ0BKgEoAScBEwEZASoBeQEsASkBJQEoAY8AJQCQABIAFAAYAGcAcQBrAGcAawBhAH0AiwB8AIIAiQCDAIgA3ACJAIgA4gDcAOgA4QDnAPEAMwHyACIAHwAlABgAHgASAHMAdgBuAGIAZwCMAHwAgwB9AOcA8QDoAMQAzgDNANgA1gDeAN4AewHlADcB+QB8ATcBfAF9AUEBfQFEAUwBRAFNAVEBTQFYAWkBZQF+AXABfgFyAXoBJgEoAS0BLwEwASgBDgENAXoBLAEuAXkBJwEwASYBGAEOASQBGQEfASoBDgEmAXsBgAHuACQBLQEwAXwB+QA4AV4BWAGBAX4BZQFqAXIBagFxAVsBVAFaAUcBVQFQAToBSAE9AVoBYAFbAWABZwFhASgBKgEpASwBJQEpAXUBLAF5AS8BdQF5AXcBLwEuATABLwF5AS4BeAF3Ab0AhgG4AMAAhwG9ALMAggGwAIIBiQHGALgAhQGzAMYAigHPAIYAgwGAAM8AhAGGAIcBjAGGAYgBjQGHAYUBiwGCAYIBjwGJAYYBjAGFAZABkgGEAY8BlQGKAYQBkQGDAZABlwGSAZIBmAGRAY4BmwGNAYwBkwGLAZQBngGVAZUBngGQAY0BmgGMAZ4BoAGXAZwBowGbAZMBoQGZAZoBoQGTAZsBogGaAZgBnwGWAZgBpQGfAZ4BpgGgAaABpQGYAaQBqgGjAaIBpwGhAZ0BrQGeAakBrgGiAaIBrgGoAbUBsAHbAa4BsgGnAbUBtwGwAbABuAGvAYAAjQB/AIMBvQGAAAcBgAC9AZ8BxgHLAZYBywG+AdwBvwHdAQABwgH/AMcBtAHcAc4BxAHFAcUBwQHAAYMBvgG9AcgBwAHMAQYBxQHIAQcBvQG+AQUBzAEJAf4AyAEFAQABvgHCAcIBvgHLAcoBxgHNAc0BwwHQAcIBzgEGAckBwgHKAccBygHNAbYBrQGsAbYBrAGnAbQB1AG/AdMB0QHSAdAB2QHPAcMB2gHQAc8B1wGxAa8B2AHDAbgB1QGvAbEB1wG0Aa0B2wGmAaYBrwGlAaoBugGuAbMBuwGqAcQB3QHBAccB3AHEAaUBwwHGAbEBzQHPAdUB3gHYAdgB5AHaAdcB0gHRAdoB5QHZAbwB4AHWAdkB3wHXAbcB4wHVAdYB4gG3AeEB5gHnAbwBtgHmAbsB6AG6AbMB6QG7AboBuQGyAekB7AHoAbkB5wHmAVIC9AFRAlMC8gH2AVEC8wFTAusB8QHnAfYB9wHxAfkB/gH4AfoB/wH5AfsBAQL6AfwBAgL7AQMCCAICAv8BBgL+AQQCBQL9AQECBwL/AQICCAIBAgcCCwIGAgQCCgIFAggCDwIMAg0CEQIIAg8CEgILAg0CEAIRAuABFQLiAeMBFwLeAeIBFgLjAecBFALgAfEBGAIUAhQCGgIVAhYCHAIXAhUCGwIWAh0CIQIYAhgCHgIaAiICIwIhAiECJQIeAh8CJwIgAh4CJgIfAiQCKAIjAiMCKgIlAiYCLAInAiUCKwImAikCLQIoAikCLgItAi0CMAIqAjICWwJGAv0BIgIdAv0BJAIiAgUCKQIkAg4CLwIpAjQCSQJIAjYCNAJKAt4BNQLkARcCOAI1AjUCOgI2AkgCNwIzAjwCPgI5AjsCQAI8AkkCPQI3AkACQgI+Aj8CRQJAAkMCRwJFAjkCPQJJAj4CRAI9AksCNAJIAkgCTAJLAvABUQLvAe0B9gHrAe4B9gHtAe8BUwLuASACPwI7AicCQwI/AqsArQDCAK8A2QDaAK8AsADZAIsBlAGPAZkBnQGUAaEBrAGdAbYBpwGyAbIBuQG2AfgBBAIAAv4BCgIEAgYCDgIKAkICRwJGAg4CVQIvAjICQwJXAlcCLAJYAgsCVAIOAjECVwJaAmsDTgJcAlgCXwJWAl8CLAIrAisCMAJfAmACEwIPAmwDXAJrAmcCWAJpAmACYgITAlUCZAIuAmkCVgJlAjECaAJbAmYCLgJkAjACZQJWAmsCXQJqAhMCYQISAjECWgJnAmECbgJUAm0CVAJuAmwCZwJxAmYCZAJvAnMCagJoAnECaQJyAnQCawJzAlUCbwJkAmMCcAJVAnMDiQKLAn4CiwKMAn8CfgKMAnUDdwJ2AnYDeQJ3AngDgwKCAngDegJ5AqICkwKhAqgCmQKnApUCogKUAqMCmAKlAqYCnQKrAm4DmgKoApACpAKXApQCqwKdApECoQKTApwCnwKPAo8CngKSAqECkgKeAqAClgKjAqICtQKrAqYCsQKlAqoCrQKfAq4CngKsAq8CoQKuAp8CrAKeArMCpwKyAqACpQKxAqkCqAKzAqACsAKkAq8CrgK6Aq0CtgKsAr0CsgK7ArgCsQK8Ar4CswK9AqACuwKwAqsCvAKxArQCtwKtArkCrAK2Aq8CwgK1ArUCwgK8ArkCtgLBAsQCuwLDAsACvALCAsUCvQLEArcCxwK2AskCwgLNAsUCxALDArkCywK6AsACzAK7AroCzQLCAr8CyAK3ArYCxwLBAsoCwQLHAskC0ALMAssC0QLNAs4CzQLRAtMCwwLSAsoCzwLLAsgC1gLHAt0C0gLcAsoC2gLPAs4C2wLQAtUC1wLIAtkCxwLWAs8C5ALRAtUC4ALXAuMC2gLhAtcC3wLWAtsC0QLkAucC1gLfAuMC4QLoAtoC6ALhAtkC5wLaAvEC5AL1AucC7wLoAuMC9QLkAu4C3wLsAuAC7ALfAuYC5ALxAvkC7AL2Av0C7wL6AusC9gLsAu8C/ALwAu0C8QL/Av8C9QIDA+4C+gLvAvACAwP1Av0CCgP8AgYD/wINAw0DAwMPA/sCCAP6AvgCDAP+AvwCDwMDA/kCCQP7AgcD9gIEAwsD+gIIA/cCBAP2AhADEgMFAxQDBAMRAxMDBgMYAxcDCAMVAwUDEQMEAwsDFgMKAxoDDwMWAwkDFQMIAwYDGQMMAwoDFgMPAwcDFAMJAxcDIAMWAx0DGAMhAxQDHwMVAxMDHQMZAxoDIQMYAx4DEQMcAxIDHAMRAygDLwMuAyADLAMhAy0DKQMuAzEDMgMrAykDKwMyAwAAAgADAAsANQAXAD8DAAAJAAoAPwMJAAIAPwM9AwYABwAFAD0DDwAOAAIADgADAA8APgMUAAYADQAAAEMALQA/AEIAQwA+ADwAQAM9ABQAEgAPAEoAQwNLAFAACQAMADwANQBAAzQARANQADUANgBAAzEARAM2ADIANgBEA1MAUQBOAFMADAANAEEAPgA9AEADNgBAADMANwA4ADMAOABaAEEDWgA5AEUDOgM4A2EDagNoAyoDUwNXAyoDKQM0A00DVwNTA1UDUQNSA1sDVQNSAyYDUANUA04DUQNNA1EDTgNLA2QDRgNiA0wDUQNLA1gDYgNfAzMDVgNnA0cDYANGA2kDRwNjA1kDXwNdA1gDYwNHA2kDMgM2A1kDNANYAykDYwM0A0cDZANYAywDNwMzAzMDLwMoA1MDTwNNAzMDZwNlA04CbwNNAlUDZwNWA1IDWgNbA1MDWQNUA1MDKgNZA1kDWANfA2UDMAMzAycDWgNeA2gDaQNnA2cDaQNlA2UDNQMxAyUDVANdA1wDJwMmA1wDJgMlA3ADXQNfAyUDXQNwAzgDOwM5AzoDOQM7AzwDRQM4AzgDOgM8AygDNwMzA1YDKANXAyIDGQMdA/4CDAMAA+0CAAPyAgEDDgMCA/MCAgP0AuYC8gLpAtsC6QLcAt4C5QLVAtUC0wLeAtAC3ALSAswC0gLDAtQCxQLTAsYCvgLFAr8CqQK+ArACuwKyAqQCsgKnAqcClwKkAqoCmwKpAngDbwJ6AnoDhAKHAnoDewJ8AlsCagJdAkYCXQJcAkYCXAJOAk4CQQJEAkwDOANKA0sDSANFA14DOQM4A0gDTwNQA0kDTQNQA0kDUANPA0oDWgNMA00DSANOAzgDSANeA2EDJQNgAzYDMQM1AxkDIwMbAyQDGwMjAxIDDgMbAwwDGwMOAwADDgMBAxADAgMOA/cC9AICA+sC6gL0AuUC6wLgAuAC1QLlAtUCxgLUAnwDhgKKAmkCewJyAl4CdgJiAlACYAIQAk8CEAINAlACbwNmA1kCZgNrA14CawNsA2wDdAJeAmwCcQJ4An0DigKIAngCiAKBAm0DqQKbAt0C5QLeAt0C6gLlAukC8wLqAvICAQPzAnwCZQJmAmYCbwJ8AnoCbwJwAnkCcAJtAncCbgJhAnYCYQJiAn4CdQJ0AnQCcwJ+AngCaAJsAoEClgKQAogCmAKWAooCnQKYApUChgKHAocCkwKVApMChAKFApEChQKCAoICkgKRAo8CgwKAApwCgAKOApwCjgKNAo0CmwKcAowCbQObAowCmgJtA4sCmQKaApACiQKBAoECcgN4AnMCcgNzA44CfwKNAo4CdQN0A4ACdgN1A4ACdwN2A3kCdwN4A4UCeQN4A3wCeQN6A4cCewN6A3ICewN8A3ECfAN9AwEAgQN/A38DBAABAA4AgQMDAIQDUgCCAxMAFgAhAI4DlQOUA40DlAOWA5YDlwMuAJYDmAOXA5QDmQOYA7UDQQOcA60DnAOdA50DsAOxAy4ApQOWA4wDiwOKAyMAJACTAyEAjAOSA5EDkwOPA4wDjQOLA6MDjQOWA6gDqQOsA6cDrAOrA6kDrgOtA0wGnAOtA68DoAOiA4kDhAOCA6kDRACqA6MDlgOkA6YDqwOfA7ADrwOzAzoAtAOiA0wATQC1A5EDjAMhAKsDrQObA5cDLwAuAK4DtQOcA6oDTACuA6IDoQM6AMwDwgPJA8kDwwPEA8QDuAO9A88D1gPVA9UD3APbA8wDyAPCA8oDxgPFA8UDugO+A74DugO5A9ED2APXA8oDvwPGA8YDvwO6A7oDuwPgA9ED4gPYA78DuwO6A9ID2QPiA8sDwAO/A8oD5wPLA8sDxwPAA9MD2gPZA8EDvAO7A+QDjwOTA70DtwO2A7YD3wPeA84D5wPKA84DdwDnA+MDkwMkAC8A5QMwAOsDlAOVA+UDmQOUA+sDlQOQA+YD5QPrA+oD6wOQA+kD5gPrA80DjwPkA8gD7APNA8wDkAPsA58A4wMkAJADzAPqA3gA7QPuA3cA7gPnA+4DxwPLA+UD8APvA+8DkwDlA/MD6APpA/ED5QPmA8kD6QPqA/gD6APyA/cD8QPoA8QD9QPJA/UD8wP0A/ADkwDvA/gD8gPzA/cD+gP+A/8D/QMABPED/gMBBAEE+wMCBAIE/AP/AwQEAAQFBAEEAgQDBAME/wMEBL8ABQTAAL4AAwR/AX8BBAS/AL4AfwG7APADAQQGBAYE9gPwA74AkwD2A8kD6gPMA70D+QPEA/kD+AP1A7YD+QO9AyAECwQfBB8EDAT9AwkEBwT5Aw8ECQS2Aw0ECAQJBA8EDQQOBBEECAQNBBYEEwQRBBkEFgQSBBoEFwQWBB4EHAQLBAsEHQQQBBAE3QPYA9kDFQQQBAgEEwQKBBIEEQQPBLsD0wPRA+AD0gPRA98D0APPA7sD0QPSA7YD3gMPBM8DDwTeAw8EzwMSBBkE2wMbBBwEJQQdBBsEGAQZBCMEGgQYBB0EIgTdAyoEIwQbBCYEGwTbAykEJAQjBNsDJwQmBDMEKQQqBCUEMAQiBCwEKgQmBDIEKwQpBCgELwQuBCIEMAQvBL0ENQQlBCYELQQxBDUEOQQwBDYEMwQsBC4EOQQ4BD8ENAQ7BDsENAQyBMEEPQQ1BDoELAQxBDEENwQ6BDwEMgQzBEIEQwRBBEYERwRABEYESwRHBEMECAFEBEgE4QNJBEQESgRFBEEERgRABEAEQgRBBLwDxwNCBO0DQgTHA3kAQwTtA0wEUARPBFEEUgRNBE4ETARPBFQEVwROBFkEWwRaBF4EVgRcBFYEVARfBFgEXARdBF8EUwRYBGMEZARlBFQEUwRXBFYEXwRdBGAEXQRYBFsEYQRaBFUEUARoBFoEbwRtBG8EcQRtBGgEcQRwBFUEUwRQBFsEWARVBFUEWQRaBD0EOQQ+BDgEdgR1BDcEdARzBHoEPQQ/BHMENgQ6BHcEPAQ2BHoEdgQ9BHgEOwQ8BHUEdgR0BHsEdwRzBHMEfAR7BHQEdgR9BH4EeAR3BIQEdgR6BH4EdwR7BIEEeQR4BHYEgAR/BIUEgQR+BI8EhASGBIwEgQSFBHsEiQSIBJEEgASEBIcEhQR+BIsEggSBBI0EgwSCBH4EiASHBI8EkQSQBJMEjQSLBI4ElASPBJQEjgSNBIgEiQSHBJkEkwSLBJUEjASHBJIEmASXBIcElgSVBJgEigSPBJkEiwSMBJsEmQSVBJgEngSdBJ4EmASaBJUEnASbBJ8EkwSZBJ0EpASjBKcEngTCBJsEogShBKYEnwSbBKUEoASfBKwEpASnBKEEqQSoBKgEpQSmBKgEpgShBKMEqgSpBKsEpwSlBK0EqwSoBLMEqgSsBKoErwSuBKgErgSwBK4ErwSzBK0EsgSxBLIEtQS3BLgEtAStBLgEtQS0BLkErQSwBLcErgSzBGsEZARlBFUEWgROBE8EbARQBGkEVQRoBGwEuwRpBGYEaQRyBG8EYQRmBJMDkQMhAM0D5APjA8UDyAPNA74DyAPFA+ADuAO+A9ED3wPgA9YD3QPcAy4EJwQoBC4EOAQ3BDcEdQR0BH4DggODA7gD4APfA9AD1wPWA9wDKAQnBK4EugS5BBMEFwQUBCQEvQQcBCsENAS9BHkEPwQ7BIMEvwR5BI4EhgSDBKAEmgSTBLIEwASrBLcEtASyBLwEaARwBGoEUARoBLwEbgRnBGgEWgRtBGYEWwRpBGkEaARsBBcEHgQUBAoEFAQgBDQEPwTBBL8EegS+BIYEegS/BKcEwgSgBLQErATABLcEswS0BJ0EowSiBIkElwSWBHwEigSJBH0EfwR8BJ0ElgSXBJIEiQSKBHQEfQR8BGoEvARnBGwEawRuBLcEbgS6BHEEtwS4BLkEcQS4BHAEugRuBP0DDATDBMAAxwSIAQAEwwTGBAUExgTHBAwEyQTIBNoDxATFBBUExQTJBMkExQTNBIgBywSOAcYEygTLBMgEyQTMBMUEzgTPBMwE0gTRBMkEzQTSBM0E1ATZBM8E1QTUBMsE0ATXBNEE2QTYBI4B1wScAc4E0wTVBNQE1QTbBNcE3ATdBJwB3QSkAdkE3wTkBKQB4gSrAdsE3gTfBN0E4AThBNgE5ATjBKQB3QTiBOIE5QSrAeEE4ATlBAQF5gTnBOoE7ATwBOcE7QTsBEgE1APhA0sE1ANIBNoE9QTeBNME+QTaBPYEvwHoBM4E8gTTBPcEwQH2BPsEwQH3BMQE8gTOBEoEwAH7BEQEzAFKBPoE/AT9BEYE8gRLBPgE+QTzBPgE9QT5BPoE9AT1BEoE8wRFBPcE8wT7BPYE+AT3BOsE5ATqBP0EAgUDBfQEAwUBBfAE7AT/BPwEAAUCBeYEAQX+BO0E/gTsBL8B1AEABeQEBAXqBN8E5gQEBasB7wSzAeUE6QTvBN4E9ATmBOgE+gT2BP4EBQUKBQEFCwUFBQAF0wEGBQMFDAULBfAEBwUIBQIFBgUMBewECgUJBf8ECQUHBdIBTALTAUsC3wFKAkoC5QE2AvUB+wH0AQgFDQXwBPAE6wTqBOsEDQXuBLMBDwXqAe8E7gQPBegB7QG5AewB7gHoAekB7wHsAeoB7wHpAe4EDgUQBfABDwUTBV4FFQUWBVICFgX1ARAFFAUXBRcFGAUVBfwB9QEbBfQB+gHzAfMB+QHyAf0B8gEAAvcBHQIZAhoFHQUeBR8CGgIeAh8FHAUhBRsFHgUgBfwBIAUDAh4FIwUkBSAFJAUJAiQFJgUnBSQFJwUJAgkCKQUqBQkCKgUNAicFJgUpBSkFKwUsBQcFLgUtBQoFMAUvBQkFLwUuBQ4FLQUUBRQFMQUyBS0FMwUxBS8FNQU0BS4FNAUzBRsCIAIcAhwCOwI4AjwCOAI7AjkCOgI8AjYFOgU7BTEFNwU6BTsFPAU9BToFPgU8BTgFQAU/BTcFPwU+BT0FQQVCBTwFQwVBBT8FRQVEBT4FRAVDBUEFQwVGBUIFRwVIBUYFSQVHBUsFZgVKBRQFMgUYBUwFUwVRBRwFPQUiBSIFQgUlBSUFQgUoBUwFNwJQBQsFTgVNBQUFTQUwBU4FTAVRBU0FUQVPBVEFUgVPBVIFNQVPBTgFNQU5BTQFNwUzBRwFMgU2BRgFHwUVBVMFVAVWBVIFVgVVBTcCPQJcBVYFVwVZBVUFWQVYBRUFHwUZBVAFXAVUBVQFQQJXBRMF7gQSBUwCTAVdBRMFFwVeBQcECAT4A/ABXgVSAgYFTgUMBTkFVQVABRoFFQUZBTAFTwU1BUAFWAVFBfoDCgT7AyAE+wMKBPsDIAT8A8MEzATKBMoE0QTQBNAE0QTWBNYE2ATcBNwE4wTgBNMBXQUGBRsFFgUaBRkFIQUdBR0FJQUjBSMFKAUmBVcFWwVZBUgFRwVgBSgFYAVfBUsFWAVbBVsFWgVLBWIFRQVYBSYFXwUrBXMGTQJvA2UFYwViBUoFYgVLBXQGZwVzBmoFRQVjBUQFSQVDBWEFSQVqBSoFKQVrBXIFYwVlBSsFXwVsBV8FYAVuBXQFYQVjBXEFRwVJBUkFcAVxBXYFaAVnBSwFbAVtBXgFXwVuBXcFcgVKBX4FdQV2BXwFdAVyBX8FdgV0BmAFegV7BUoFcwV3BW4FewV4BYMFiAV5BnoGlAV5BokFlgV6BnsGigWBBXsGgQV8BnwGggV9Bn0GhAV+Bn8GjgV+Bq0FngWgBZoFqQWqBbMFpAWlBa4FowWhBbEFqAWjBXYGpQV1BpsFrwWrBZ8FtgWtBaMFsAWxBacFqgW1BawFnQWcBasFoQWbBa0FwAW6BbEFvAW2BbUFuAW/BbkFqQWsBboFrAWtBaoFtwW4Bb4FsgWzBasFsAWuBbQFswV2BrgFwQXCBcgFvQW+BcMFvAWrBckFvgW0BbkFxQXEBasFxgXDBbYFxwXABb8FwgXKBcQFtwW5BboFzQXFBc8FxgXIBcsFxwXDBdAFyAXJBcMFxgXLBcIF0gXTBdQFzQXLBcQF1gXVBcsF1wXUBcUF2AXWBdUFzAXEBdQF2wXZBdYF3AXaBdkF2AXUBd4FzgXQBdMF4QXiBeMF3AXZBegF3QXeBdkF5gXjBdUF5QXkBeQF0gXVBdoF7wXtBe4F5QXaBeIF6gXrBdoF7QXuBeYF3AXjBfIF4QXkBfQF5wXoBfEF7wXmBeUF8wXyBe0F7wXuBfIF+gX5Be4FAAb7BfkF6gXyBfoF8wXuBesF9wX2Be4F+wX6BQQG9wX5BfYFAQYCBvoFBwYIBvgF/AXxBQoGAAb8BfkFBQYGBvgFCQYDBvsFDgYHBvkFBgYEBggGFQYWBhEGCgb4BRgGDgYKBgYGEwYUBgMGFwYRBgcGGgYVBgQGFAYSBgIGEAYbBhIGAQYEBhEG+AUDBhYGBQYIBgIGDwYQBh8GDwYSBiIGEwYWBhAGHAYdBhYGIQYiBiMGGAYRBiUGGgYYBhQGIAYfBhEGJAYeBhgGIwYlBiIGKwYqBisGIQYlBh8GKgYpBiUGLAYrBh0GJwYvBikGHAYfBigGIwYeBioGIAYiBh4DLgMfAy0DHAMrAyQDKwMcAyMDMQMkAzEDIgMwAzADIgMsAzkGMwY0BigGNwYsBjwGLQYuBjwGLgYvBh8DLwMgAzoGLAY3BjwGJwY2BjwGPQZBBjQGNgY4Bn8DgQN+A4cDngOGA0oGfgOAA4cDSgZIBkoGhwOGA1IABwCDA0gGEABJBoADEQBIBogDiQOFA6UDLQBEAIoDSAZJBooDhwNIBn8DBwABAH4DgwN/A7EDhQNNBqMDngOLA50DTQabA5oDTQaFA54DnwOaA7MDsgOJA7MDiAOxA6QDpgNLBlIAsgNUAKcDpQOoA6YDpAOnA5sDnwOrA6sDrAOpA5wDoAOdA0EDOQCcA04GRQZHBikGNgYnBmoGcgZpBjgGKQY5BjUGNAYzBlYGYAZfBl8GWgZWBl4GWgZfBjUGMwZgBmQGXgZlBl0GZgZiBjEGWQYyBlgGVgZZBlkGXQZYBm0GTwZQBlUGWgZbBj4GXwZCBjsGPgY3BmEGawZtBlAGaQZyBnEGUAZyBmEGbAY/BnEGPQZsBmIGPwY1BjQGbAY9BmoGXgZwBj4GOgY3BlwGWAZdBm8GcAZeBlsGYwZVBm4GOwY8BjIGYwZkBnAGcQZyBm4GQAZxBlkGZwYyBmcGWQZRBl0GMQYwBmUGMgZkBmoGMAZlBmgGTwZrBncGaQZPBl4GagZlBncGTwZoBlMGRAZDBkMGRgZFBkUGRAZDBl8GMwZCBvgFCwYJBv4FDQYMBvEF/QX4BfUF/wX+BeYF9AXxBeAF3gXfBdsF5wXmBdcF3QXbBcYFzgXXBd8F0AXRBdEFyQXKBcoFtAW/Bb8FtAW1Ba8FvQW7BbIFogWkBbUFpgWnBX8GegWABoEGjwWABoEGhgWCBmYFdQVzBVoFaAVmBVcFTQJaBUECTQJXBWkFgAV/BVUGQwZUBlQGUQZXBmcGRAZjBk4GUQZ4BlIGVgZRBlEGWAZSBlMGYwZEBk4GVAZDBkMGUQZOBncGMAZpBnEGQAZBBjkGKwY6BiQGLgYtBi8GJgYdBh0GGQYbBhcGJgYkBgsGGQYXBhsGDQYCBgIG/wX2BfAF9gX1BeAF0QXTBdMF0QXKBYMGkQWCBnQFhgVwBWkFgQWABW0FaQVrBWQFawVpBU8CawVkBWQFbwNPAmkFcwZkBYQGlQWDBoMFkwWEBnUGtAV2Bt4F6QXoBegF9QX0BfQF/gX9Bf0FDAYLBocFcAWGBYQFewWFBXgFhAV5BYIFeQWEBYEFbAWCBYEFigWABYkFgAWKBX4FiAVzBYMFcwWIBYwFoQWTBZMFowWVBZUFqAWRBZ8FkQWoBaAFkQWfBZIFngWPBZwFkAWeBY0FnQWOBZoFjgWdBacFiwWaBZgFpgWXBZcFpQWWBZYFpAWUBaIFlAWkBZsFlAWiBYwFeQaUBX4FeQaIBYkFegZ+BZgFlwWKBZkFigV7BpkFfAaLBYsFfgaOBY0FfwaQBZAFgAaPBYcFgAZ6BZIFggaRBX0FggaGBXwFgwZ9BYMFhAZ8BRIADwAQAA8ADgARAH4DgAN/AxIAEAATAA8AEQAQAAAAAQACAA==");

  // src/phylomorph/water/tiles.ts
  var TEXELS = 32;
  var TILES = GRID / TEXELS;
  var SIDE = DOMAIN / TILES;
  var LEVELS = [
    { n: 32, to: 5 },
    { n: 16, to: 10 },
    { n: 8, to: 20 },
    { n: 4, to: Number.POSITIVE_INFINITY }
  ];
  var WATER_RISE2 = 1.2;
  var SLAB2 = -10;
  var MID = DOMAIN / 2;
  var WORLD_R = DOMAIN / 2;
  function createTiles(gl) {
    const vaos = LEVELS.map(({ n }) => {
      const w = n + 3;
      const idx = new Uint16Array((w - 1) * (w - 1) * 6);
      let k = 0;
      for (let j = 0; j < w - 1; j++)
        for (let i = 0; i < w - 1; i++) {
          const a = j * w + i;
          idx.set([a, a + 1, a + w, a + w, a + 1, a + w + 1], k);
          k += 6;
        }
      const vao = gl.createVertexArray();
      const buf = gl.createBuffer();
      if (!vao || !buf)
        throw new Error("water tiles: could not make a vertex array or a buffer (the graphics context may be lost)");
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return { vao, count: idx.length, verts: w * w };
    });
    const tiles = [];
    for (let ty = 0; ty < TILES; ty++)
      for (let tx = 0; tx < TILES; tx++) {
        const x0 = tx * SIDE;
        const y0 = ty * SIDE;
        const rim = [0, SIDE].some((dx) => [0, SIDE].some((dy) => Math.hypot(x0 + dx - MID, y0 + dy - MID) > WORLD_R));
        const nx = Math.min(Math.max(MID, x0), x0 + SIDE);
        const ny = Math.min(Math.max(MID, y0), y0 + SIDE);
        if (Math.hypot(nx - MID, ny - MID) > WORLD_R) continue;
        tiles.push({ x0, y0, lo: 0, hi: 0, rim, level: 0 });
      }
    function setBed(data) {
      for (const t of tiles) {
        const i0 = Math.round(t.x0 / DOMAIN * GRID);
        const j0 = Math.round(t.y0 / DOMAIN * GRID);
        let lo = Number.POSITIVE_INFINITY;
        let hi = Number.NEGATIVE_INFINITY;
        for (let j = Math.max(0, j0 - 1); j <= Math.min(GRID - 1, j0 + TEXELS); j++)
          for (let i = Math.max(0, i0 - 1); i <= Math.min(GRID - 1, i0 + TEXELS); i++) {
            const h = data[(j * GRID + i) * 4];
            if (h < lo) lo = h;
            if (h > hi) hi = h;
          }
        t.lo = t.rim ? SLAB2 : lo - 0.4;
        t.hi = hi;
      }
    }
    function levelsFor(eye) {
      for (const t of tiles) {
        const dx = Math.max(t.x0 - eye[0], 0, eye[0] - (t.x0 + SIDE));
        const dy = Math.max(t.y0 - eye[1], 0, eye[1] - (t.y0 + SIDE));
        const dz = Math.max(t.lo - eye[2], 0, eye[2] - t.hi);
        const d = Math.hypot(dx, dy, dz);
        t.level = Math.min(
          LEVELS.findIndex((l) => d < l.to),
          t.rim ? 1 : LEVELS.length
        );
      }
    }
    function outside(t, vp, hi) {
      let mask = 63;
      for (let c = 0; c < 8; c++) {
        const x = t.x0 + (c & 1 ? SIDE : 0);
        const y = t.y0 + (c & 2 ? SIDE : 0);
        const z = c & 4 ? hi : t.lo;
        const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
        const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
        const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
        const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
        let m = 0;
        if (cx > cw) m |= 1;
        if (cx < -cw) m |= 2;
        if (cy > cw) m |= 4;
        if (cy < -cw) m |= 8;
        if (cz > cw) m |= 16;
        if (cz < -cw) m |= 32;
        mask &= m;
        if (!mask) return false;
      }
      return true;
    }
    let drawnVerts = 0;
    let drawnTiles = 0;
    function draw(uTile, vp, water) {
      let verts = 0;
      let count = 0;
      for (const t of tiles) {
        if (water !== null && t.lo >= water + WATER_RISE2) continue;
        if (outside(t, vp, water !== null ? Math.max(t.hi, water + WATER_RISE2) : t.hi)) continue;
        const l = LEVELS[t.level];
        const v = vaos[t.level];
        gl.uniform4f(uTile, t.x0, t.y0, SIDE / l.n, l.n);
        gl.bindVertexArray(v.vao);
        gl.drawElements(gl.TRIANGLES, v.count, gl.UNSIGNED_SHORT, 0);
        verts += v.verts;
        count++;
      }
      drawnVerts = verts;
      drawnTiles = count;
      return verts;
    }
    return {
      setBed,
      levelsFor,
      draw,
      /** the last draw's vertices and tiles (for the cost script) */
      stats: () => ({ verts: drawnVerts, tiles: drawnTiles, of: tiles.length })
    };
  }

  // src/phylomorph/water/engine.ts
  var RIVER_MAX = 32;
  var VORTEX_TWIST = [0.08, 0.03];
  var HOME = { yaw: 0, pitch: 20, dist: 24, target: [DOMAIN / 2, DOMAIN / 2 - 0.5, 0.3] };
  var norm2 = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return v.map((x) => x / l);
  };
  var cross2 = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  var SPEED = 2;
  var DT = 0.03;
  var MIRROR_SHARE = 1;
  var MESH = { cell: 0.125, cols: Math.round(DOMAIN / 0.125) };
  function createEngine(canvas2, opts = {}) {
    const gl = canvas2.getContext("webgl2", { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: false });
    if (!gl) throw new Error("this browser has no WebGL2");
    const GL = gl;
    if (!GL.getExtension("EXT_color_buffer_float"))
      throw new Error("EXT_color_buffer_float is not available: the wave field cannot be rendered in float");
    const glCheck = (what) => {
      const e = GL.getError();
      if (e) problem(`WebGL error ${e} after ${what}`);
    };
    const locs = /* @__PURE__ */ new Map();
    const loc = (p, n) => {
      let m = locs.get(p);
      if (!m) {
        m = /* @__PURE__ */ new Map();
        locs.set(p, m);
      }
      if (!m.has(n)) m.set(n, GL.getUniformLocation(p, n));
      return m.get(n) ?? null;
    };
    const f1 = (p, n, v) => GL.uniform1f(loc(p, n), v);
    const i1 = (p, n, v) => GL.uniform1i(loc(p, n), v);
    const f4 = (p, n, a, b, c, d) => GL.uniform4f(loc(p, n), a, b, c, d);
    const f2 = (p, n, a, b) => GL.uniform2f(loc(p, n), a, b);
    const f3 = (p, n, v) => GL.uniform3f(loc(p, n), v[0], v[1], v[2]);
    const texture = (w, h, internal, format, type, data = null) => {
      const tex = GL.createTexture();
      GL.bindTexture(GL.TEXTURE_2D, tex);
      GL.texImage2D(GL.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
      for (const [k, v] of [
        [GL.TEXTURE_MIN_FILTER, GL.NEAREST],
        [GL.TEXTURE_MAG_FILTER, GL.NEAREST],
        [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
        [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE]
      ])
        GL.texParameteri(GL.TEXTURE_2D, k, v);
      return tex;
    };
    const target = (tex, what) => {
      const fb = GL.createFramebuffer();
      GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
      GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, tex, 0);
      complete(GL, what);
      return fb;
    };
    const build2 = (vs, fs, name) => {
      try {
        return makeProgram(GL, vs, fs, name);
      } catch (e) {
        problem(
          `shader ${name}: ${e instanceof Error ? e.message : String(e)}`,
          e instanceof Error ? e.stack : void 0
        );
        throw e;
      }
    };
    let fast = !!opts.fast;
    let stampInternal = GL.RGBA16F;
    const stampCheck = () => {
      const t = GL.createTexture();
      GL.bindTexture(GL.TEXTURE_2D, t);
      GL.texImage2D(
        GL.TEXTURE_2D,
        0,
        stampInternal,
        4,
        4,
        0,
        GL.RGBA,
        stampInternal === GL.RGBA16F ? GL.HALF_FLOAT : GL.FLOAT,
        null
      );
      const fb = GL.createFramebuffer();
      GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
      GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, t, 0);
      const st = GL.checkFramebufferStatus(GL.FRAMEBUFFER);
      GL.bindFramebuffer(GL.FRAMEBUFFER, null);
      GL.deleteFramebuffer(fb);
      GL.deleteTexture(t);
      return st === GL.FRAMEBUFFER_COMPLETE ? "" : `framebuffer status 0x${st.toString(16)}`;
    };
    if (fast) {
      const why16 = stampCheck();
      if (why16) {
        if (GL.getExtension("EXT_float_blend")) {
          note(
            `the stamps cannot be drawn in RGBA16F here (${why16}); they are drawn in RGBA32F instead (twice the memory)`
          );
          stampInternal = GL.RGBA32F;
        } else {
          note(
            `the fast wave step cannot run here: the stamps cannot be drawn in RGBA16F (${why16}) nor blended in RGBA32F (no EXT_float_blend); the old step runs instead`
          );
          fast = false;
        }
      }
    }
    const SIM = fast ? opts.grid ?? GRID : GRID;
    if (GRID % SIM !== 0) throw new Error(`the wave field (${SIM}) must divide the bed's grid (${GRID})`);
    const pStep = build2(VS_FULL, fast ? FS_STEP_FAST : FS_STEP, "wave step");
    const pBlur = fast ? build2(VS_FULL, FS_BLUR, "wave kernel") : void 0;
    const pStamp = fast ? build2(VS_STAMP, FS_STAMP, "stamps") : void 0;
    const pAdv = build2(VS_FULL, FS_ADV, "current");
    const pSky = build2(VS_FULL, FS_SKY, "world");
    const pWater = build2(VS_WATER, FS_WATER, "water");
    const pPerson = build2(VS_PERSON, FS_PERSON, "person");
    const pShadow = build2(VS_SHADOW, FS_SHADOW, "figure shadow");
    const mesh = !!opts.mesh;
    const pLand = mesh ? build2(VS_LAND, FS_LAND, "land") : void 0;
    const pBack = mesh ? build2(VS_BACK, FS_BACK, "sky") : void 0;
    const pWaterT = mesh ? build2(VS_WATER_TILES, FS_WATER_MESH, "water tiles") : void 0;
    const pWall = mesh ? build2(VS_WALL, FS_WALL, "water wall") : void 0;
    const pPersonT = mesh ? build2(VS_PERSON, FS_PERSON_MESH, "figure") : void 0;
    const tiles = createTiles(GL);
    const mirror = createMirror(GL, true);
    const SHADOW = 1024;
    const shadowTex = GL.createTexture();
    GL.bindTexture(GL.TEXTURE_2D, shadowTex);
    GL.texImage2D(GL.TEXTURE_2D, 0, GL.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, GL.DEPTH_COMPONENT, GL.UNSIGNED_INT, null);
    for (const [k, v] of [
      [GL.TEXTURE_MIN_FILTER, GL.LINEAR],
      [GL.TEXTURE_MAG_FILTER, GL.LINEAR],
      [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
      [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE],
      [GL.TEXTURE_COMPARE_MODE, GL.COMPARE_REF_TO_TEXTURE],
      [GL.TEXTURE_COMPARE_FUNC, GL.LEQUAL]
    ])
      GL.texParameteri(GL.TEXTURE_2D, k, v);
    const shadowFbo = GL.createFramebuffer();
    GL.bindFramebuffer(GL.FRAMEBUFFER, shadowFbo);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.DEPTH_ATTACHMENT, GL.TEXTURE_2D, shadowTex, 0);
    GL.drawBuffers([GL.NONE]);
    GL.readBuffer(GL.NONE);
    complete(GL, "figure shadow map");
    const figTex = GL.createTexture();
    const figDepth = GL.createRenderbuffer();
    const figFbo = GL.createFramebuffer();
    let figW = 0;
    let figH = 0;
    function sizeFigure(w, h) {
      if (w === figW && h === figH) return;
      figW = w;
      figH = h;
      GL.bindTexture(GL.TEXTURE_2D, figTex);
      GL.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA16F, w, h, 0, GL.RGBA, GL.HALF_FLOAT, null);
      for (const [k, v] of [
        [GL.TEXTURE_MIN_FILTER, GL.LINEAR],
        [GL.TEXTURE_MAG_FILTER, GL.LINEAR],
        [GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE],
        [GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE]
      ])
        GL.texParameteri(GL.TEXTURE_2D, k, v);
      GL.bindRenderbuffer(GL.RENDERBUFFER, figDepth);
      GL.renderbufferStorage(GL.RENDERBUFFER, GL.DEPTH_COMPONENT16, w, h);
      GL.bindFramebuffer(GL.FRAMEBUFFER, figFbo);
      GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, figTex, 0);
      GL.framebufferRenderbuffer(GL.FRAMEBUFFER, GL.DEPTH_ATTACHMENT, GL.RENDERBUFFER, figDepth);
      complete(GL, "figure reflection");
      GL.bindFramebuffer(GL.FRAMEBUFFER, null);
    }
    sizeFigure(2, 2);
    const shadowVP = new Float32Array(16);
    let shadowKey = "";
    const vaoMain = GL.createVertexArray();
    GL.bindVertexArray(vaoMain);
    const vaoPerson = GL.createVertexArray();
    const personCount = (() => {
      const bytes = person_default.slice();
      const dv = new DataView(bytes.buffer);
      if (dv.getUint32(0, true) !== 1314083408) throw new Error("person.bin is not a baked figure (no PRSN header)");
      const nv = dv.getUint32(4, true);
      const ni = dv.getUint32(8, true);
      const at2 = 16;
      GL.bindVertexArray(vaoPerson);
      const buf = (kind, data) => {
        GL.bindBuffer(kind, GL.createBuffer());
        GL.bufferData(kind, data, GL.STATIC_DRAW);
      };
      buf(GL.ARRAY_BUFFER, new Float32Array(bytes.buffer, at2, nv * 3));
      GL.enableVertexAttribArray(0);
      GL.vertexAttribPointer(0, 3, GL.FLOAT, false, 0, 0);
      buf(GL.ARRAY_BUFFER, new Float32Array(bytes.buffer, at2 + nv * 12, nv * 3));
      GL.enableVertexAttribArray(1);
      GL.vertexAttribPointer(1, 3, GL.FLOAT, false, 0, 0);
      buf(GL.ELEMENT_ARRAY_BUFFER, new Uint16Array(bytes.buffer, at2 + nv * 24, ni));
      GL.bindVertexArray(vaoMain);
      return ni;
    })();
    let personOn2 = true;
    let personAt = null;
    let personSaid = "";
    function placePerson() {
      const T = DOMAIN / GRID;
      const sea = world.sea;
      const tide = world.tide;
      const tideRise = tide ? tide.parts ? tide.parts.range.reduce((a, r) => a + 0.5 * r, 0) * tide.parts.weight : 0.5 * tide.range : 0;
      const line2 = sea + Math.max(tideRise, 0);
      surfMax = sea;
      runTo = null;
      const b = 200 * Math.PI / 180;
      const tx = DOMAIN / 2 + 12 * Math.sin(b);
      const ty = DOMAIN / 2 + 12 * Math.cos(b);
      let best = Infinity;
      let bi = -1;
      let bj = -1;
      let said2 = "";
      for (let pass = 0; pass < 2 && bi < 0; pass++) {
        const reach = pass === 0 ? 3 : 30;
        for (let j = 10; j < GRID - 10; j++) {
          for (let i = 10; i < GRID - 10; i++) {
            const g = groundAt(i, j) - line2;
            if (g < 0.03 || pass === 0 && g > 0.3) continue;
            const x = (i + 0.5) * T;
            const y = (j + 0.5) * T;
            if (Math.hypot(x - DOMAIN / 2, y - DOMAIN / 2) > DOMAIN / 2 - 1.5) continue;
            const d = Math.hypot(x - tx, y - ty);
            if (d >= best) continue;
            let wet = false;
            for (let k = 0; k < 16 && !wet; k++) {
              const a = k * Math.PI / 8;
              for (let m = 1; m <= 3 && !wet; m++) {
                const r = reach * m / 3;
                const lo = groundAt(i + Math.round(r * Math.cos(a)), j + Math.round(r * Math.sin(a)));
                wet = pass === 0 ? sea - lo > 0.05 : lo < line2;
              }
            }
            if (!wet || !levelCell(i, j)) continue;
            best = d;
            bi = i;
            bj = j;
          }
        }
        if (pass === 1 && bi >= 0)
          said2 = "the figure stands on the first level ground above the highest tide: the land has no beach at the water";
      }
      let onWater = false;
      if (bi < 0) {
        let wd = Infinity;
        for (let j = 10; j < GRID - 10; j++)
          for (let i = 10; i < GRID - 10; i++) {
            const x = (i + 0.5) * T;
            const y = (j + 0.5) * T;
            if (Math.hypot(x - DOMAIN / 2, y - DOMAIN / 2) > DOMAIN / 2 - 1.5 || sea - groundAt(i, j) < 0.3) continue;
            const d = Math.hypot(x - tx, y - ty);
            if (d < wd) {
              wd = d;
              bi = i;
              bj = j;
            }
          }
        if (bi < 0) {
          personAt = null;
          said2 = "the figure has no shore to stand on and no water to stand in, so it is not drawn";
        } else {
          onWater = true;
          personAt = { x: (bi + 0.5) * T, y: (bj + 0.5) * T, z: sea, yaw: 0 };
          said2 = "the figure stands on the water: there is no dry land above the highest tide";
        }
      }
      if (said2 !== personSaid && said2) note(said2);
      personSaid = said2;
      if (bi < 0 || onWater) return;
      personAt = { x: (bi + 0.5) * T, y: (bj + 0.5) * T, z: groundAt(bi, bj), yaw: faceWater(bi, bj) };
    }
    const groundAt = (i, j) => bedData[(Math.min(Math.max(j, 0), GRID - 1) * GRID + Math.min(Math.max(i, 0), GRID - 1)) * 4];
    const levelCell = (i, j) => {
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        if (Math.abs(groundAt(i + Math.round(2 * Math.cos(a)), j + Math.round(2 * Math.sin(a))) - groundAt(i, j)) > 0.1)
          return false;
      }
      return true;
    };
    function faceWater(bi, bj) {
      const sea = world.sea;
      let fx = 0;
      let fy = 1;
      let near = Infinity;
      for (let dj = -40; dj <= 40; dj++)
        for (let di = -40; di <= 40; di++) {
          const i = bi + di;
          const j = bj + dj;
          if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
          const d = Math.hypot(di, dj);
          if (d < near && sea - groundAt(i, j) > 0.05) {
            near = d;
            fx = di;
            fy = dj;
          }
        }
      return Math.atan2(-fx, fy);
    }
    const WATCH = 16;
    const watchBuf = GL.createBuffer();
    let watchSync = null;
    let watchAt = 0;
    let watchOrigin = { i: 0, j: 0 };
    let watchRun = 0;
    const watchData = new Float32Array(WATCH * WATCH * 4);
    let surfMax = 0;
    let runTo = null;
    const RUN = 3;
    function surfaceAt(texel, bedI, bedJ, sea) {
      const d = Math.max(sea - groundAt(bedI, bedJ), 0.08);
      const rise = watchData[texel * 4] * looks.gain * Math.min(Math.max((0.5 / d) ** 0.25, 1), 2);
      return sea + Math.max(rise, -0.8 * Math.max(sea - groundAt(bedI, bedJ), 0));
    }
    function watchFigure() {
      if (!personAt) return;
      const now = performance.now();
      const T = DOMAIN / GRID;
      const sea = levelAt(simT);
      if (watchSync) {
        const r = GL.clientWaitSync(watchSync, 0, 0);
        if (r === GL.WAIT_FAILED) {
          problem("the figure could not read the waves back: clientWaitSync failed");
          GL.deleteSync(watchSync);
          watchSync = null;
        } else if (r !== GL.TIMEOUT_EXPIRED) {
          GL.deleteSync(watchSync);
          watchSync = null;
          GL.bindBuffer(GL.PIXEL_PACK_BUFFER, watchBuf);
          GL.getBufferSubData(GL.PIXEL_PACK_BUFFER, 0, watchData);
          GL.bindBuffer(GL.PIXEL_PACK_BUFFER, null);
          glCheck("reading the waves round the figure");
          let feet = -Infinity;
          let top = -Infinity;
          const fx = personAt.x;
          const fy = personAt.y;
          for (let n = 0; n < WATCH * WATCH; n++) {
            const ti = watchOrigin.i + n % WATCH;
            const tj = watchOrigin.j + Math.floor(n / WATCH);
            const x = (ti + 0.5) / SIM * DOMAIN;
            const y = (tj + 0.5) / SIM * DOMAIN;
            const s = surfaceAt(n, Math.floor(x / T), Math.floor(y / T), sea);
            top = Math.max(top, s);
            if (Math.hypot(x - fx, y - fy) <= 0.3) feet = Math.max(feet, s);
          }
          if (feet > -Infinity) {
            surfMax = Math.max(surfMax, top);
            const bi = Math.floor(fx / T);
            const bj = Math.floor(fy / T);
            const ground = groundAt(bi, bj);
            if (ground < world.sea - 0.3 && !runTo) {
              personAt = { ...personAt, z: feet };
            } else if (!runTo && feet > ground - 0.02) runTo = chooseSpot(bi, bj);
          }
        }
      }
      if (!watchSync && now - watchAt >= 200) {
        watchAt = now;
        const ci = Math.floor(personAt.x / DOMAIN * SIM);
        const cj = Math.floor(personAt.y / DOMAIN * SIM);
        watchOrigin = {
          i: Math.min(Math.max(ci - WATCH / 2, 0), SIM - WATCH),
          j: Math.min(Math.max(cj - WATCH / 2, 0), SIM - WATCH)
        };
        GL.bindFramebuffer(GL.READ_FRAMEBUFFER, stateFbo[cur]);
        GL.bindBuffer(GL.PIXEL_PACK_BUFFER, watchBuf);
        GL.bufferData(GL.PIXEL_PACK_BUFFER, watchData.byteLength, GL.STREAM_READ);
        GL.readPixels(watchOrigin.i, watchOrigin.j, WATCH, WATCH, GL.RGBA, GL.FLOAT, 0);
        GL.bindBuffer(GL.PIXEL_PACK_BUFFER, null);
        GL.bindFramebuffer(GL.READ_FRAMEBUFFER, null);
        glCheck("asking for the waves round the figure");
        watchSync = GL.fenceSync(GL.SYNC_GPU_COMMANDS_COMPLETE, 0);
        GL.flush();
      }
      if (runTo) {
        const dt = Math.min((now - (watchRun || now)) / 1e3, 0.1);
        const dx = runTo.x - personAt.x;
        const dy = runTo.y - personAt.y;
        const dist = Math.hypot(dx, dy);
        const stepLen = RUN * dt;
        if (dist <= stepLen) {
          const bi = Math.floor(runTo.x / T);
          const bj = Math.floor(runTo.y / T);
          personAt = { x: runTo.x, y: runTo.y, z: groundAt(bi, bj), yaw: faceWater(bi, bj) };
          runTo = null;
        } else {
          const nx = personAt.x + dx / dist * stepLen;
          const ny = personAt.y + dy / dist * stepLen;
          personAt = { x: nx, y: ny, z: groundAt(Math.floor(nx / T), Math.floor(ny / T)), yaw: Math.atan2(-dx, dy) };
        }
      }
      watchRun = runTo ? now : 0;
    }
    function chooseSpot(bi, bj) {
      const T = DOMAIN / GRID;
      const R = 120;
      const need = surfMax + 0.3;
      const here = groundAt(bi, bj);
      let best = null;
      let bd = Infinity;
      let hi = null;
      let hg = here;
      for (let j = Math.max(bj - R, 10); j < Math.min(bj + R, GRID - 10); j++)
        for (let i = Math.max(bi - R, 10); i < Math.min(bi + R, GRID - 10); i++) {
          const g = groundAt(i, j);
          if (g <= here) continue;
          const x = (i + 0.5) * T;
          const y = (j + 0.5) * T;
          if (Math.hypot(x - DOMAIN / 2, y - DOMAIN / 2) > DOMAIN / 2 - 1.5 || !levelCell(i, j)) continue;
          const d = Math.hypot(i - bi, j - bj);
          if (g >= need && d < bd) {
            bd = d;
            best = { i, j };
          }
          if (g > hg) {
            hg = g;
            hi = { i, j };
          }
        }
      const c = best ?? hi;
      if (!c) {
        note("the water has reached the figure and there is higher level ground nowhere near: it stays");
        return null;
      }
      if (!best) note("the figure runs to the highest level ground near it: none is 0.3 m above the water");
      return { x: (c.i + 0.5) * T, y: (c.j + 0.5) * T };
    }
    const stateTex = [0, 1].map(
      () => fast ? texture(SIM, SIM, GL.RG32F, GL.RG, GL.FLOAT) : texture(GRID, GRID, GL.RGBA32F, GL.RGBA, GL.FLOAT)
    );
    const stateFbo = stateTex.map((t, i) => target(t, `wave state ${i}`));
    let cur = 0;
    const kernelTex = fast ? void 0 : texture(13, 13, GL.R32F, GL.RED, GL.FLOAT, iwaveKernel());
    const blurTex = fast ? texture(SIM, SIM, GL.RG32F, GL.RG, GL.FLOAT) : void 0;
    const blurFbo = blurTex ? target(blurTex, "wave kernel") : void 0;
    const stampTex = fast ? texture(SIM, SIM, stampInternal, GL.RGBA, stampInternal === GL.RGBA16F ? GL.HALF_FLOAT : GL.FLOAT) : void 0;
    const stampFbo = stampTex ? target(stampTex, "stamps") : void 0;
    const tapR = Math.max(...GAUSSIANS.map((g) => g.radius));
    const tapW = new Float32Array((2 * tapR + 1) * 2);
    {
      const ts = GAUSSIANS.map((g) => taps(g));
      for (let o = -tapR; o <= tapR; o++)
        GAUSSIANS.forEach((g, m) => {
          tapW[(o + tapR) * 2 + m] = Math.abs(o) <= g.radius ? ts[m][o + g.radius] : 0;
        });
    }
    const velTex = texture(COARSE, COARSE, GL.RGBA32F, GL.RGBA, GL.FLOAT, new Float32Array(COARSE * COARSE * 4));
    const rimTex = texture(4 * RIM_SAMPLES, 1, GL.R32F, GL.RED, GL.FLOAT, new Float32Array(4 * RIM_SAMPLES).fill(1));
    const baker = bedBaker(GL, GRID, DOMAIN, (m) => note(m));
    const bedFbo = GL.createFramebuffer();
    GL.bindFramebuffer(GL.FRAMEBUFFER, bedFbo);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, baker.texture, 0);
    const bedData = new Float32Array(GRID * GRID * 4);
    let world = { land: [], sea: 0.5, waves: [], vortices: [], river: [], flow: 0, courses: [] };
    let riverA = new Float32Array(RIVER_MAX * 4);
    let riverB = new Float32Array(RIVER_MAX * 4);
    let riverC = new Float32Array(RIVER_MAX * 2);
    let riverN = 0;
    let curData = new Float32Array(COARSE * COARSE * 4);
    const saidRiver = /* @__PURE__ */ new Set();
    const GENS = "gens:";
    let currentOn = false;
    let simT = 0;
    const levelAt = (t) => world.sea + (world.tide ? world.tide.parts ? tideLevel(world.tide.parts, t) : tideAt(world.tide.range, world.tide.period, t) : 0);
    let bedValid = false;
    let bedVersion = 0;
    const look0 = {
      gain: 3,
      wind: 2,
      windDir: 0,
      mirror: 1,
      swell: { height: 0, period: 8, direction: 0 },
      visibility: 16,
      sunDir: [0.3, 0.3, 0.9],
      moonDir: [0, 1, -0.5],
      clouds: 0,
      lightDir: [0.3, 0.3, 0.9],
      lightCol: [1, 0.97, 0.9]
    };
    let looks = look0;
    const cam = { ...HOME, target: [...HOME.target] };
    function bake(land) {
      try {
        baker.bake(land);
        GL.bindFramebuffer(GL.FRAMEBUFFER, bedFbo);
        GL.readPixels(0, 0, GRID, GRID, GL.RGBA, GL.FLOAT, bedData);
        tiles.setBed(bedData);
        bedValid = true;
        bedVersion++;
        glCheck("baking the land");
        return true;
      } catch (e) {
        problem(
          `the land could not be baked, so the previous one stays: ${e instanceof Error ? e.message : String(e)}`,
          e instanceof Error ? e.stack : void 0
        );
        return false;
      }
    }
    function setCurrent() {
      if (opts.currentWorker) return void solveAway();
      useCurrent(currentOf(bedData, world));
    }
    function useCurrent(c) {
      currentOn = c.on;
      curData = c.data;
      vortexPart = void 0;
      lastGain = 1;
      GL.bindTexture(GL.TEXTURE_2D, velTex);
      GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, COARSE, COARSE, GL.RGBA, GL.FLOAT, c.data);
      for (const m of c.notes) note(m);
    }
    let worker;
    let busy = 0;
    let again = false;
    let jobs = 0;
    let lastPhi;
    function solveAway() {
      if (busy) {
        again = true;
        return;
      }
      if (!worker) {
        worker = new Worker(opts.currentWorker, { type: "module" });
        worker.onerror = (e) => {
          busy = 0;
          problem(`the current's worker failed: ${e.message || "no message"} (${e.filename}:${e.lineno})`);
        };
        worker.onmessageerror = () => {
          busy = 0;
          problem("the current's worker sent a message that could not be read");
        };
        worker.onmessage = (e) => {
          const r = e.data;
          busy = 0;
          if ("error" in r) problem(`the current could not be solved: ${r.error}`, r.stack);
          else {
            if (r.phi) lastPhi = r.phi;
            useCurrent({
              on: r.on,
              data: r.data,
              notes: [...r.notes, `the current was solved in ${r.ms.toFixed(0)} ms, off the page's thread`]
            });
          }
          if (again) {
            again = false;
            solveAway();
          }
        };
      }
      const { vortices, flow, courses, ends, sea } = world;
      busy = ++jobs;
      const job = {
        id: busy,
        bed: bedData.slice(),
        world: { sea, flow, courses, vortices, ...ends ? { ends } : {} },
        ...lastPhi ? { warm: lastPhi } : {}
      };
      worker.postMessage(job);
    }
    function setWorld(w, what) {
      const prior = world;
      const first = !bedValid;
      world = w;
      GL.bindTexture(GL.TEXTURE_2D, rimTex);
      GL.texSubImage2D(
        GL.TEXTURE_2D,
        0,
        0,
        0,
        4 * RIM_SAMPLES,
        1,
        GL.RED,
        GL.FLOAT,
        w.rim ?? new Float32Array(4 * RIM_SAMPLES).fill(1)
      );
      if (what.land || first) {
        if (!bake(w.land)) {
          world = prior;
          return;
        }
      }
      if (what.land || what.current || what.reset || first) setCurrent();
      placePerson();
      packRiver();
      if (what.reset) reset();
    }
    function currentAt(x, y) {
      const i = Math.min(COARSE - 1, Math.max(0, Math.floor(x / DOMAIN * COARSE)));
      const j = Math.min(COARSE - 1, Math.max(0, Math.floor(y / DOMAIN * COARSE)));
      return [curData[(j * COARSE + i) * 4], curData[(j * COARSE + i) * 4 + 1]];
    }
    function packRiver() {
      const cap = fast ? world.river.length : RIVER_MAX;
      if (riverA.length < cap * 4) {
        riverA = new Float32Array(cap * 4);
        riverB = new Float32Array(cap * 4);
        riverC = new Float32Array(cap * 2);
      }
      const items = world.river.slice(0, cap);
      const left = world.river.slice(cap).map((r) => r.label);
      if (left.length) {
        const m = `the river layer holds ${RIVER_MAX} items; these are left out: ${left.join(", ")}`;
        if (!saidRiver.has(m)) {
          saidRiver.add(m);
          note(m);
        }
      }
      riverN = items.length;
      items.forEach((r, i) => {
        const ang = r.angle * Math.PI / 180;
        const x = DOMAIN / 2 + r.distance * Math.cos(ang);
        const y = DOMAIN / 2 + r.distance * Math.sin(ang);
        riverA.set([x, y, r.kind === "vortex" ? VORTEX_DISC * r.radius : r.radius, r.how === "over" ? 1 : 0], i * 4);
        riverC.set(r.kind === "surface" ? [r.stretch, r.churn] : [1, 1], i * 2);
        if (r.kind === "surface") riverB.set([0, r.amplitude, r.frequency, r.turbulence], i * 4);
        else if (r.kind === "calm") riverB.set([4, r.damping, 0, 0], i * 4);
        else if (r.kind === "vortex") {
          riverB.set([2, VORTEX_TWIST[0] * r.circulation, VORTEX_TWIST[1] * r.circulation, 0], i * 4);
        } else {
          let a;
          if (r.shape === "wave")
            a = (r.direction - 90) * Math.PI / 180;
          else {
            const [ux, uy] = currentAt(x, y);
            const flows = Math.hypot(ux, uy) > 0.03;
            a = flows ? Math.atan2(uy, ux) : 0;
            const m = `${r.label} has no current to fall along: set Flow, or add a whirlpool`;
            if (flows) saidRiver.delete(m);
            else if (!saidRiver.has(m)) {
              saidRiver.add(m);
              note(m);
            }
          }
          riverB.set([r.shape === "cascade" ? 3 : 1, r.height, Math.cos(a), Math.sin(a)], i * 4);
        }
      });
    }
    function reset() {
      simT = 0;
      for (const fb of stateFbo) {
        GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
        GL.clearColor(0, 0, 0, 1);
        GL.clear(GL.COLOR_BUFFER_BIT);
      }
    }
    function drawStamps() {
      const sp = pStamp;
      GL.bindFramebuffer(GL.FRAMEBUFFER, stampFbo);
      GL.viewport(0, 0, SIM, SIM);
      GL.colorMask(true, true, true, true);
      GL.clearColor(0, 0, 0, 0);
      GL.clear(GL.COLOR_BUFFER_BIT);
      GL.useProgram(sp);
      GL.activeTexture(GL.TEXTURE0);
      GL.bindTexture(GL.TEXTURE_2D, velTex);
      i1(sp, "uVel", 0);
      f1(sp, "uTime", simT);
      f1(sp, "uPad", DOMAIN / SIM);
      GL.enable(GL.BLEND);
      for (const calm of [true, false]) {
        if (calm) {
          GL.colorMask(false, false, true, false);
          GL.blendEquation(GL.MAX);
        } else {
          GL.colorMask(true, false, false, true);
          GL.blendEquation(GL.FUNC_ADD);
        }
        f1(sp, "uCalm", calm ? 1 : 0);
        for (let i = 0; i < riverN; i++) {
          const b = i * 4;
          if (riverB[b] === 4 !== calm) continue;
          f4(
            sp,
            "uItemA",
            riverA[b],
            riverA[b + 1],
            riverA[b + 2],
            riverA[b + 3]
          );
          f4(
            sp,
            "uItemB",
            riverB[b],
            riverB[b + 1],
            riverB[b + 2],
            riverB[b + 3]
          );
          f2(sp, "uItemC", riverC[i * 2], riverC[i * 2 + 1]);
          f1(sp, "uItemN", i);
          if (!calm) GL.blendFunc(GL.ONE, riverA[b + 3] === 1 ? GL.ONE_MINUS_SRC_ALPHA : GL.ONE);
          GL.drawArrays(GL.TRIANGLE_STRIP, 0, 4);
        }
      }
      GL.disable(GL.BLEND);
      GL.colorMask(true, true, true, true);
    }
    function drawBlur() {
      const bp = pBlur;
      GL.bindFramebuffer(GL.FRAMEBUFFER, blurFbo);
      GL.viewport(0, 0, SIM, SIM);
      GL.useProgram(bp);
      GL.activeTexture(GL.TEXTURE0);
      GL.bindTexture(GL.TEXTURE_2D, stateTex[cur]);
      i1(bp, "uState", 0);
      GL.uniform2fv(loc(bp, "uTap"), tapW);
      f2(bp, "uB", GAUSSIANS[0]?.weight, GAUSSIANS[1]?.weight);
      GL.drawArrays(GL.TRIANGLES, 0, 3);
    }
    function wander() {
      world.river.slice(0, riverN).forEach((r, i) => {
        const g = r.signals;
        if (!g) return;
        if (r.kind === "surface") {
          if (g.amplitude) riverB[i * 4 + 1] = signalAt(g.amplitude, r.amplitude, simT);
          if (g.frequency) riverB[i * 4 + 2] = signalAt(g.frequency, r.frequency, simT);
        } else if (r.kind === "drop" && g.height) riverB[i * 4 + 1] = signalAt(g.height, r.height, simT);
      });
    }
    let lastGain = 1;
    let vortexPart;
    function surge() {
      if (!world.surge || !currentOn) return;
      const g = world.surge(simT);
      if (g === lastGain) return;
      lastGain = g;
      vortexPart ??= currentOf(bedData, {
        sea: world.sea,
        flow: 0,
        courses: [],
        vortices: world.vortices,
        ends: []
      }).data;
      const v = new Float32Array(curData.length);
      for (let i = 0; i < v.length; i += 4) {
        for (let k = 0; k < 2; k++) {
          const own = vortexPart[i + k];
          v[i + k] = own + g * (curData[i + k] - own);
        }
        v[i + 2] = curData[i + 2];
        v[i + 3] = curData[i + 3];
      }
      GL.bindTexture(GL.TEXTURE_2D, velTex);
      GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, COARSE, COARSE, GL.RGBA, GL.FLOAT, v);
    }
    function step() {
      GL.disable(GL.DEPTH_TEST);
      surge();
      if (fast) {
        wander();
        drawStamps();
        drawBlur();
      }
      GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[1 - cur]);
      GL.viewport(0, 0, SIM, SIM);
      GL.useProgram(pStep);
      if (fast) {
        GL.uniform2fv(loc(pStep, "uTap"), tapW);
        f1(
          pStep,
          "uBSum",
          GAUSSIANS.reduce((sum, g) => sum + g.weight, 0)
        );
      }
      const binds = [
        [0, stateTex[cur], "uState"],
        [1, baker.texture, "uBed"],
        fast ? [2, blurTex, "uBlur"] : [2, kernelTex, "uKernel"],
        [3, velTex, "uVel"],
        [4, rimTex, "uRim"],
        ...fast ? [[5, stampTex, "uStamp"]] : []
      ];
      for (const [unit2, tex, name] of binds) {
        GL.activeTexture(GL.TEXTURE0 + unit2);
        GL.bindTexture(GL.TEXTURE_2D, tex);
        i1(pStep, name, unit2);
      }
      f1(pStep, "uRimOn", world.rim ? 1 : 0);
      f1(pStep, "uSea", levelAt(simT));
      f1(pStep, "uSeaPrev", levelAt(simT - DT));
      f1(pStep, "uDt", DT);
      f1(pStep, "uTime", simT);
      f1(pStep, "uCurrent", currentOn ? 1 : 0);
      f1(pStep, "uK0", 6.5);
      f1(pStep, "uPump", 1.5);
      f1(pStep, "uGain", looks.gain);
      f1(pStep, "uWind", looks.wind);
      f2(pStep, "uWindDir", Math.cos(looks.windDir * Math.PI / 180), Math.sin(looks.windDir * Math.PI / 180));
      const sw = looks.swell;
      f4(
        pStep,
        "uSwell",
        signalAt(sw.heightSignal, sw.height, simT),
        sw.period,
        Math.cos(sw.direction * Math.PI / 180),
        Math.sin(sw.direction * Math.PI / 180)
      );
      const sc = new Float32Array(SWELL_COMP * 4);
      const sp = sw.parts ?? { period: [sw.period], direction: [sw.direction], phase: [0], weight: 1 };
      const nsw = Math.min(sp.period.length, SWELL_COMP);
      for (let i = 0; i < nsw; i++) {
        const dr = sp.direction[i] * Math.PI / 180;
        sc.set([sp.period[i], Math.cos(dr), Math.sin(dr), sp.phase[i]], i * 4);
      }
      i1(pStep, "uSwellN", nsw);
      f1(pStep, "uSwellW", sp.weight);
      GL.uniform4fv(loc(pStep, "uSwellC"), sc);
      if (!fast) {
        i1(pStep, "uNRi", riverN);
        GL.uniform4fv(loc(pStep, "uRiA"), riverA);
        GL.uniform4fv(loc(pStep, "uRiB"), riverB);
        GL.uniform2fv(loc(pStep, "uRiC"), riverC);
      }
      GL.uniform3fv(loc(pStep, "uWater"), materialWater());
      const all = world.waves;
      const out = all.slice(GEN_MAX).map((w) => w.label ?? "a wave");
      for (const k of [...saidRiver].filter((s) => s.startsWith(GENS)))
        if (k !== GENS + out.join(", ")) saidRiver.delete(k);
      if (out.length && !saidRiver.has(GENS + out.join(", "))) {
        saidRiver.add(GENS + out.join(", "));
        note(`the wave field has ${GEN_MAX} sources; these waves and drops are left out: ${out.join(", ")}`);
      }
      const ws = all.slice(0, GEN_MAX);
      i1(pStep, "uNGen", ws.length);
      const a = new Float32Array(GEN_MAX * 4);
      const b = new Float32Array(GEN_MAX * 4);
      const cc = new Float32Array(GEN_MAX * GEN_COMP * 4);
      ws.forEach((w, i) => {
        const ang = w.angle * Math.PI / 180;
        a.set(
          [
            DOMAIN / 2 + w.distance * Math.cos(ang),
            DOMAIN / 2 + w.distance * Math.sin(ang),
            (w.along ?? 0) * Math.PI / 180,
            w.length ?? 0
          ],
          i * 4
        );
        const parts = w.parts ?? { period: [w.period], phase: [0], weight: 1 };
        const nc = Math.min(parts.period.length, GEN_COMP);
        b.set([w.period, signalAt(w.heightSignal, w.height, simT), w.pulse ? 1 : 0, nc], i * 4);
        for (let c = 0; c < nc; c++)
          cc.set([parts.period[c], parts.phase[c], parts.weight, 0], (i * GEN_COMP + c) * 4);
      });
      GL.uniform4fv(loc(pStep, "uGenA"), a);
      GL.uniform4fv(loc(pStep, "uGenB"), b);
      GL.uniform4fv(loc(pStep, "uGenC"), cc);
      GL.drawArrays(GL.TRIANGLES, 0, 3);
      if (currentOn) {
        GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[cur]);
        GL.useProgram(pAdv);
        for (const [unit2, tex, name] of [
          [0, stateTex[1 - cur], "uState"],
          [1, baker.texture, "uBed"],
          [2, velTex, "uVel"]
        ]) {
          GL.activeTexture(GL.TEXTURE0 + unit2);
          GL.bindTexture(GL.TEXTURE_2D, tex);
          i1(pAdv, name, unit2);
        }
        f1(pAdv, "uDt", DT);
        f1(pAdv, "uSea", levelAt(simT));
        GL.drawArrays(GL.TRIANGLES, 0, 3);
      } else cur = 1 - cur;
      simT += DT;
    }
    function camera(aspect) {
      const p = cam.pitch * Math.PI / 180;
      const yaw = cam.yaw * Math.PI / 180;
      const F = [Math.sin(yaw) * Math.cos(p), Math.cos(yaw) * Math.cos(p), -Math.sin(p)];
      const R = norm2([Math.cos(yaw), -Math.sin(yaw), 0]);
      const U = cross2(R, F);
      const ty = Math.max(Math.tan(21 * Math.PI / 180), Math.tan(29 * Math.PI / 180) / aspect);
      const tx = ty * aspect;
      const aim = cam.target;
      const eye = [
        aim[0] - F[0] * cam.dist,
        aim[1] - F[1] * cam.dist,
        aim[2] - F[2] * cam.dist
      ];
      const n = 0.1;
      const f = 800;
      const vp = new Float32Array([
        R[0] / tx,
        U[0] / ty,
        0,
        F[0],
        R[1] / tx,
        U[1] / ty,
        0,
        F[1],
        R[2] / tx,
        U[2] / ty,
        0,
        F[2],
        -dot(R, eye) / tx,
        -dot(U, eye) / ty,
        0,
        -dot(F, eye)
      ]);
      const k = (f + n) / (f - n);
      vp[2] = k * F[0];
      vp[6] = k * F[1];
      vp[10] = k * F[2];
      vp[14] = -k * dot(F, eye) - 2 * f * n / (f - n);
      return { vp, eye, F, R, U, tx, ty };
    }
    const dprCap = Math.min(window.devicePixelRatio || 1, 2);
    function drawShadow(L) {
      if (!personOn2 || !personAt || L[2] <= 0.01) return false;
      const key = `${L.join(",")}|${personAt.x},${personAt.y},${personAt.z},${personAt.yaw}`;
      if (key === shadowKey) return true;
      const Ln = norm2(L);
      const up2 = Math.abs(Ln[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1];
      const u = norm2(cross2(Ln, up2));
      const v = cross2(Ln, u);
      const ctr = [personAt.x, personAt.y, personAt.z + 0.9];
      const H = 1.3;
      const R = 60;
      const col = (a, k, scale) => {
        shadowVP[k] = a[0] * scale;
        shadowVP[k + 4] = a[1] * scale;
        shadowVP[k + 8] = a[2] * scale;
        shadowVP[k + 12] = -dot(a, ctr) * scale;
      };
      col(u, 0, 1 / H);
      col(v, 1, 1 / H);
      col(Ln, 2, -1 / R);
      shadowVP[3] = 0;
      shadowVP[7] = 0;
      shadowVP[11] = 0;
      shadowVP[15] = 1;
      GL.bindFramebuffer(GL.FRAMEBUFFER, shadowFbo);
      GL.viewport(0, 0, SHADOW, SHADOW);
      GL.enable(GL.DEPTH_TEST);
      GL.depthFunc(GL.LEQUAL);
      GL.depthMask(true);
      GL.clearDepth(1);
      GL.clear(GL.DEPTH_BUFFER_BIT);
      GL.useProgram(pShadow);
      GL.uniformMatrix4fv(loc(pShadow, "uVP"), false, shadowVP);
      f3(pShadow, "uPlace", [personAt.x, personAt.y, personAt.z]);
      f1(pShadow, "uYaw", personAt.yaw);
      GL.bindVertexArray(vaoPerson);
      GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
      GL.bindVertexArray(vaoMain);
      GL.bindFramebuffer(GL.FRAMEBUFFER, null);
      glCheck("figure shadow");
      shadowKey = key;
      return true;
    }
    const phase = (name) => globalThis.phyWaterPhase?.(name);
    function drawMesh(l, w, h, c, common, figOn) {
      const land = pLand;
      const back = pBack;
      const water = pWaterT;
      const person = pPersonT;
      const sea = levelAt(simT);
      tiles.levelsFor(c.eye);
      const flat = Math.hypot(c.F[0], c.F[1]);
      const rows2 = flat < 1e-6 ? 1 : Math.min(1, Math.max(0, 0.5 + 0.5 * (-c.F[2] / flat / c.ty + 0.04)));
      const vpm = new Float32Array(c.vp);
      for (let r = 0; r < 4; r++) {
        vpm[8 + r] = -c.vp[8 + r];
        vpm[12 + r] = c.vp[12 + r] + 2 * sea * c.vp[8 + r];
      }
      const mirrorOn = c.eye[2] > sea + 0.02 && mirror.begin(w, h, MIRROR_SHARE, rows2);
      phase("mirror");
      if (mirrorOn) {
        GL.enable(GL.DEPTH_TEST);
        GL.depthFunc(GL.LEQUAL);
        GL.depthMask(true);
        GL.useProgram(land);
        common(land);
        GL.uniformMatrix4fv(loc(land, "uVP"), false, vpm);
        f1(land, "uClipBelow", sea);
        f1(land, "uLinear", 1);
        tiles.draw(loc(land, "uTile"), vpm, null);
        if (figOn && personAt) {
          GL.useProgram(person);
          common(person);
          GL.uniformMatrix4fv(loc(person, "uVP"), false, c.vp);
          f3(person, "uEye", c.eye);
          f3(person, "uPlace", [personAt.x, personAt.y, personAt.z]);
          f1(person, "uYaw", personAt.yaw);
          f1(person, "uMirrorSea", sea + 1e3);
          GL.bindVertexArray(vaoPerson);
          GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
        }
        GL.bindVertexArray(vaoMain);
        mirror.end();
        GL.bindFramebuffer(GL.FRAMEBUFFER, null);
        GL.viewport(0, 0, w, h);
      }
      phase("land");
      GL.enable(GL.DEPTH_TEST);
      GL.depthFunc(GL.LEQUAL);
      GL.depthMask(true);
      GL.enable(GL.POLYGON_OFFSET_FILL);
      GL.polygonOffset(1, 1);
      GL.useProgram(land);
      common(land);
      GL.uniformMatrix4fv(loc(land, "uVP"), false, c.vp);
      f1(land, "uClipBelow", -100);
      f1(land, "uLinear", 0);
      tiles.draw(loc(land, "uTile"), c.vp, null);
      GL.disable(GL.POLYGON_OFFSET_FILL);
      GL.bindVertexArray(vaoMain);
      phase("sky");
      GL.useProgram(back);
      common(back);
      f3(back, "uF", c.F);
      f3(back, "uR", c.R);
      f3(back, "uU", c.U);
      f2(back, "uTan", c.tx, c.ty);
      f2(back, "uRes", w, h);
      GL.drawArrays(GL.TRIANGLES, 0, 3);
      phase("water");
      GL.useProgram(water);
      common(water);
      GL.uniformMatrix4fv(loc(water, "uVP"), false, c.vp);
      f3(water, "uEye", c.eye);
      f1(water, "uMirror", l.mirror);
      f1(water, "uMirrorOn", mirrorOn ? 1 : 0);
      f2(water, "uRes", w, h);
      f1(water, "uVis", l.visibility);
      GL.activeTexture(GL.TEXTURE4);
      GL.bindTexture(GL.TEXTURE_2D, mirror.texture ?? figTex);
      i1(water, "uMirrorTex", 4);
      GL.activeTexture(GL.TEXTURE0);
      tiles.draw(loc(water, "uTile"), c.vp, sea);
      GL.bindVertexArray(vaoMain);
      const wall = pWall;
      GL.useProgram(wall);
      common(wall);
      GL.uniformMatrix4fv(loc(wall, "uVP"), false, c.vp);
      f1(wall, "uVis", l.visibility);
      GL.drawArrays(GL.TRIANGLE_STRIP, 0, (WALL_SEGS + 1) * 2);
      phase("figure");
      if (personOn2 && personAt) {
        GL.useProgram(person);
        common(person);
        GL.uniformMatrix4fv(loc(person, "uVP"), false, c.vp);
        f3(person, "uEye", c.eye);
        f3(person, "uPlace", [personAt.x, personAt.y, personAt.z]);
        f1(person, "uYaw", personAt.yaw);
        f1(person, "uMirrorSea", 0);
        GL.bindVertexArray(vaoPerson);
        GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
        GL.bindVertexArray(vaoMain);
      }
      phase("end");
    }
    function draw(l) {
      looks = l;
      watchFigure();
      const w = Math.max(2, Math.round(canvas2.clientWidth * dprCap));
      const h = Math.max(2, Math.round(canvas2.clientHeight * dprCap));
      if (canvas2.width !== w || canvas2.height !== h) {
        canvas2.width = w;
        canvas2.height = h;
      }
      const shadowOn = drawShadow(l.lightDir);
      GL.bindFramebuffer(GL.FRAMEBUFFER, null);
      GL.viewport(0, 0, w, h);
      GL.clearColor(0, 0, 0, 1);
      GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
      const c = camera(w / h);
      const common = (p) => {
        GL.activeTexture(GL.TEXTURE0);
        GL.bindTexture(GL.TEXTURE_2D, stateTex[cur]);
        i1(p, "uState", 0);
        GL.activeTexture(GL.TEXTURE1);
        GL.bindTexture(GL.TEXTURE_2D, baker.texture);
        i1(p, "uBed", 1);
        GL.activeTexture(GL.TEXTURE2);
        GL.bindTexture(GL.TEXTURE_2D, velTex);
        i1(p, "uVel", 2);
        f1(p, "uSea", levelAt(simT));
        f1(p, "uTime", simT);
        GL.uniform3fv(loc(p, "uColours"), materialColours());
        f1(p, "uGain", l.gain);
        f3(p, "uSunDir", l.sunDir);
        f3(p, "uMoonDir", l.moonDir);
        f1(p, "uClouds", l.clouds);
        f1(p, "uWind", l.wind);
        f2(p, "uWindDir", Math.cos(l.windDir * Math.PI / 180), Math.sin(l.windDir * Math.PI / 180));
        f3(p, "uLightDir", l.lightDir);
        f3(p, "uLightCol", l.lightCol);
        f1(p, "uShadowOn", shadowOn ? 1 : 0);
        GL.uniformMatrix4fv(loc(p, "uShadowVP"), false, shadowVP);
        GL.activeTexture(GL.TEXTURE3);
        GL.bindTexture(GL.TEXTURE_2D, shadowTex);
        i1(p, "uShadow", 3);
        GL.activeTexture(GL.TEXTURE0);
      };
      const figOn = personOn2 && personAt !== null;
      if (!mesh && figOn && personAt) {
        sizeFigure(Math.max(2, w >> 1), Math.max(2, h >> 1));
        GL.bindFramebuffer(GL.FRAMEBUFFER, figFbo);
        GL.viewport(0, 0, figW, figH);
        GL.clearColor(0, 0, 0, 0);
        GL.enable(GL.DEPTH_TEST);
        GL.depthFunc(GL.LEQUAL);
        GL.depthMask(true);
        GL.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
        GL.useProgram(pPerson);
        common(pPerson);
        GL.uniformMatrix4fv(loc(pPerson, "uVP"), false, c.vp);
        f3(pPerson, "uEye", c.eye);
        f3(pPerson, "uPlace", [personAt.x, personAt.y, personAt.z]);
        f1(pPerson, "uYaw", personAt.yaw);
        f1(pPerson, "uMirrorSea", world.sea + 1e3);
        GL.bindVertexArray(vaoPerson);
        GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
        GL.bindVertexArray(vaoMain);
        GL.bindFramebuffer(GL.FRAMEBUFFER, null);
        GL.viewport(0, 0, w, h);
        glCheck("figure reflection");
      }
      if (mesh) {
        drawMesh(l, w, h, c, common, figOn);
        glCheck("draw");
        return;
      }
      GL.disable(GL.DEPTH_TEST);
      GL.useProgram(pSky);
      common(pSky);
      f3(pSky, "uEye", c.eye);
      f3(pSky, "uF", c.F);
      f3(pSky, "uR", c.R);
      f3(pSky, "uU", c.U);
      f2(pSky, "uTan", c.tx, c.ty);
      f2(pSky, "uRes", w, h);
      GL.drawArrays(GL.TRIANGLES, 0, 3);
      GL.enable(GL.DEPTH_TEST);
      GL.depthFunc(GL.LEQUAL);
      GL.useProgram(pWater);
      common(pWater);
      GL.uniformMatrix4fv(loc(pWater, "uVP"), false, c.vp);
      f3(pWater, "uEye", c.eye);
      GL.uniform4f(loc(pWater, "uMesh"), MESH.cell, MESH.cols, 0, 0);
      f1(pWater, "uMirror", l.mirror);
      f1(pWater, "uFigureOn", figOn ? 1 : 0);
      f2(pWater, "uRes", w, h);
      f3(pWater, "uR", c.R);
      f3(pWater, "uU", c.U);
      GL.activeTexture(GL.TEXTURE4);
      GL.bindTexture(GL.TEXTURE_2D, figTex);
      i1(pWater, "uFigure", 4);
      GL.activeTexture(GL.TEXTURE0);
      f1(pWater, "uVis", l.visibility);
      GL.drawArrays(GL.TRIANGLES, 0, MESH.cols * MESH.cols * 6);
      if (personOn2 && personAt) {
        GL.useProgram(pPerson);
        common(pPerson);
        GL.uniformMatrix4fv(loc(pPerson, "uVP"), false, c.vp);
        f3(pPerson, "uEye", c.eye);
        f3(pPerson, "uPlace", [personAt.x, personAt.y, personAt.z]);
        f1(pPerson, "uYaw", personAt.yaw);
        f1(pPerson, "uMirrorSea", 0);
        GL.bindVertexArray(vaoPerson);
        GL.drawElements(GL.TRIANGLES, personCount, GL.UNSIGNED_SHORT, 0);
        GL.bindVertexArray(vaoMain);
      }
      glCheck("draw");
    }
    function hit(clientX, clientY) {
      const r = canvas2.getBoundingClientRect();
      const c = camera(r.width / r.height);
      const qx = (clientX - r.left) / r.width * 2 - 1;
      const qy = 1 - (clientY - r.top) / r.height * 2;
      const rd = norm2(
        [0, 1, 2].map((i) => c.F[i] + c.R[i] * qx * c.tx + c.U[i] * qy * c.ty)
      );
      if (rd[2] >= -1e-4) return null;
      const t = (levelAt(simT) - c.eye[2]) / rd[2];
      return [
        c.eye[0] + rd[0] * t - DOMAIN / 2,
        c.eye[1] + rd[1] * t - DOMAIN / 2
      ];
    }
    function screenOf(x, z) {
      const r = canvas2.getBoundingClientRect();
      const c = camera(r.width / r.height);
      const v = [
        x + DOMAIN / 2 - c.eye[0],
        z + DOMAIN / 2 - c.eye[1],
        levelAt(simT) - c.eye[2]
      ];
      const d = dot(c.F, v);
      if (d < 0.05) return null;
      const qx = dot(c.R, v) / d / c.tx;
      const qy = dot(c.U, v) / d / c.ty;
      return [r.left + (qx + 1) / 2 * r.width, r.top + (1 - qy) / 2 * r.height];
    }
    function clockTo(T) {
      reset();
      while (simT < T) step();
      draw(looks);
      GL.finish();
      return simT;
    }
    return {
      cam,
      setWorld,
      reset,
      step: () => {
        for (let i = 0; i < SPEED; i++) step();
      },
      draw,
      /** the scale figure on or off */
      person: (on) => {
        personOn2 = on;
      },
      hit,
      /** the baked bed: heights in R (GRID x GRID texels over DOMAIN m, row j from z = 0), the sea level, and a count that changes when the land is baked again */
      bed: () => ({ data: bedData, grid: GRID, extent: DOMAIN, sea: levelAt(simT), version: bedVersion }),
      screenOf,
      clockTo,
      currentAt,
      time: () => simT,
      /** the last frame's vertices and tiles (the mesh path) */
      meshStats: () => tiles.stats(),
      size: () => [canvas2.width, canvas2.height]
    };
  }

  // src/phylomorph/water/main.ts
  install();
  var fallback = {
    version: 9,
    land: basinLand(BASINS[0]),
    sea: 0.5,
    visibility: DEFAULT_VISIBILITY,
    sky: { weather: { cloudCover: 0, windSpeed: 2, windDirection: 0 } },
    when: { date: "2026-06-21", time: 17, lat: 40 }
  };
  var start = readAddress(location.hash, fallback);
  var config = start.config;
  var lab = { swell: { height: 0, period: 8, direction: 0 }, mirror: 0.5, water: [], inflow: 0, outflow: 1 };
  var notes = [...start.notes];
  var oldSkews = [];
  function readLab(raw) {
    const m = raw.mirror;
    if (m !== void 0) {
      if (typeof m === "number" && Number.isFinite(m)) lab.mirror = clamp(m, 0, 1);
      else notes.push(`the mirror (${JSON.stringify(m)}) is not a number, so it is ${lab.mirror}`);
    }
    const sw = raw.swell;
    if (sw !== void 0) {
      if (typeof sw !== "object" || sw === null || Array.isArray(sw))
        notes.push(`the swell (${JSON.stringify(sw)}) is not {height, period, direction}, so there is no swell`);
      else
        for (const [k, lo, hi] of [
          ["height", 0, 1.5],
          ["period", 2, 12],
          ["direction", -180, 180]
        ]) {
          const v = sw[k];
          if (v === void 0) continue;
          if (typeof v === "number" && Number.isFinite(v)) lab.swell[k] = clamp(v, lo, hi);
          else notes.push(`the swell's ${k} (${JSON.stringify(v)}) is not a number, so it is ${lab.swell[k]}`);
        }
    }
    for (const k of ["inflow", "outflow"]) {
      const v = raw[k];
      if (v === void 0) continue;
      if (typeof v === "number" && Number.isInteger(v) && v >= 0) lab[k] = v;
      else notes.push(`the ${k} channel (${JSON.stringify(v)}) is not a channel number, so it is ${lab[k] + 1}`);
    }
    const water = raw.water;
    if (water !== void 0 && !Array.isArray(water)) notes.push("water is not a list, so there is no water feature");
    else
      water?.forEach((w, i) => {
        let o = w ?? {};
        let kind = o["kind"];
        const old = (to, why, drop = []) => {
          notes.push(`water[${i}] has the old kind ${JSON.stringify(kind)}, which is now ${to} (${why})`);
          o = Object.fromEntries(Object.entries(o).filter(([k]) => !drop.includes(k)));
          kind = to;
        };
        const num2 = (k) => typeof o[k] === "number" ? o[k] : 0;
        if (kind === "wave" && ("period" in o || "pulse" in o || "length" in o))
          old("wavemaker", "a point or a line in the wave field");
        else if (kind === "surface")
          old(num2("turbulence") > 0.5 ? "turbulent" : "calm", "turbulence over 0.5 is turbulent", [
            "turbulence",
            "stretch"
          ]);
        else if (kind === "drop") old(num2("height") > 0.4 ? "cascade" : "wave", "a height over 0.4 m is a cascade");
        else if (kind === "vortex")
          old(num2("rate") > num2("circulation") ? "boil" : "whirlpool", "a rate over the circulation is a boil");
        if (!(kind in KIND_PRESET)) {
          notes.push(
            `water[${i}] has the kind ${JSON.stringify(kind)}, which is not a water kind (${Object.keys(KIND_PRESET).join(", ")}), so it is left out`
          );
          return;
        }
        const kindOf = kind;
        const base = WATER_PRESETS[KIND_PRESET[kindOf]].make(0, 0);
        for (const [k, v] of Object.entries(o)) {
          if (kindOf === "wave" && k === "skew" && typeof v === "number") oldSkews.push({ w: base, skew: v });
          else if (!KEYS[kindOf].includes(k))
            notes.push(`water[${i}] has the property ${k}, which a ${kindOf} does not have, so it is ignored`);
          else if (k === "how") {
            if (v === "mean" || v === "over") base.how = v;
            else
              notes.push(
                `water[${i}].how (${JSON.stringify(v)}) is not mean or over, so it is ${base.how}`
              );
          } else if (k !== "kind") {
            if (typeof v === (k === "pulse" ? "boolean" : "number")) base[k] = v;
            else
              notes.push(`water[${i}].${k} (${JSON.stringify(v)}) is not the right kind of value, so it is the default`);
          }
        }
        lab.water.push(base);
      });
  }
  readLab(config);
  var basinNow = () => basinIn(config.land);
  if (!basinNow() && isOldLand(config.land))
    notes.push(
      "this land is an old basin (the Channel, the Harbour, or channels with a pool in the middle): it still draws, as land, but is not a basin now. Choose a Basin again (Channels has a Harbour and a Straight preset)."
    );
  var flowPair = (n) => {
    const i = lab.inflow < n ? lab.inflow : 0;
    const o = lab.outflow < n && lab.outflow !== i ? lab.outflow : (i + 1) % n;
    return [i, o];
  };
  var courseNow = () => {
    const cs = basinNow()?.channels;
    if (!cs || cs.length < 2) return void 0;
    const [i, o] = flowPair(cs.length);
    return [at(23, cs[i].angle), at(23, cs[o].angle)];
  };
  var coursesNow = () => {
    const own = basinNow()?.courses;
    if (own) return own;
    const c = courseNow();
    return c ? [c] : [];
  };
  var said = /* @__PURE__ */ new Set();
  var saidOnce = (text) => {
    if (said.has(text)) return;
    said.add(text);
    note(text);
  };
  var weatherOf = () => {
    const w = config.sky?.weather;
    if (typeof w === "string") {
      const p = WEATHER_PRESETS2[w];
      if (p) return p;
      saidOnce(
        `the weather ${JSON.stringify(w)} is not a named weather, so it has no wind or cloud: the wind is 2 m/s and the sky clear`
      );
      return {};
    }
    return w && typeof w === "object" ? w : {};
  };
  var windOf = () => {
    const v = weatherOf()["windSpeed"];
    if (typeof v === "number") return v;
    saidOnce("the sky weather has no windSpeed, so the wind is 2 m/s");
    return 2;
  };
  var windDirOf = () => {
    const v = weatherOf()["windDirection"];
    return typeof v === "number" ? v : 0;
  };
  var coverOf = () => {
    const v = weatherOf()["cloudCover"];
    if (typeof v === "number") return v;
    saidOnce("the sky weather has no cloudCover, so the sky is clear (0)");
    return 0;
  };
  var setWeather = (cloudCover, windSpeed, windDirection = windDirOf()) => {
    config = { ...config, sky: { ...config.sky ?? {}, weather: { cloudCover, windSpeed, windDirection } } };
  };
  var round = (x, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
  var canvas = document.getElementById("c");
  var engine;
  try {
    engine = createEngine(canvas);
  } catch (e) {
    fatal(`the water lab cannot start: ${e instanceof Error ? e.message : String(e)}`);
    throw e;
  }
  {
    const v = config["orbit"];
    if (v) Object.assign(engine.cam, v);
  }
  var preview = null;
  var waterNow = () => preview && "w" in preview ? [...lab.water, preview.w] : lab.water;
  var worldNow = () => ({
    land: config.land,
    sea: config.sea,
    ...generatorsOf(waterNow()),
    flow: coursesNow().length ? config.flow : 0,
    courses: coursesNow()
  });
  var shell;
  var writeAddress = () => {
    const c = {
      version: 9,
      land: config.land,
      sea: config.sea,
      ...config.flow ? { flow: config.flow } : {},
      ...config.visibility !== DEFAULT_VISIBILITY ? { visibility: config.visibility } : {},
      sky: config.sky,
      when: { date: config.date, time: round(config.time), lat: round(config.lat, 2) },
      mirror: lab.mirror,
      ...lab.swell.height > 0 ? { swell: lab.swell } : {},
      inflow: lab.inflow,
      outflow: lab.outflow,
      water: lab.water
    };
    history.replaceState(null, "", `#c=${encodeURIComponent(JSON.stringify(c))}`);
  };
  var pending = null;
  function changed(parts, what = {}) {
    pending = { ...pending ?? {}, ...what };
    engine.setWorld(worldNow(), pending);
    pending = null;
    if (oldSkews.length) {
      for (const { w, skew } of oldSkews.splice(0)) {
        const [x, z] = at(w.distance, w.angle);
        w.direction = ((crossingAt(x, z) + skew) % 360 + 360) % 360;
        note(
          `a wave had a skew of ${skew} degrees from the current, which is now its own direction, ${w.direction} degrees`
        );
      }
      engine.setWorld(worldNow(), {});
    }
    writeAddress();
    shell?.refresh(parts);
  }
  var skyKey = "";
  var skyVal = null;
  var dirOf = (elev, bearing) => {
    const b = bearing * Math.PI / 180;
    return [Math.sin(b) * Math.cos(elev), Math.cos(b) * Math.cos(elev), Math.sin(elev)];
  };
  function skyNow() {
    const key = `${config.date}|${config.time}|${config.lat}`;
    if (key === skyKey && skyVal) return skyVal;
    const h = heaven(config.date, config.time, config.lat);
    const sunDir = dirOf(h.sun.elevation, h.sun.bearing);
    const moonDir = dirOf(h.moon.elevation, h.moon.bearing);
    const e = Math.sin(h.sun.elevation);
    const day = clamp((e + 0.05) / 0.3, 0, 1);
    const low = 1 - clamp(e / 0.5, 0, 1);
    const sunCol = [1.5 * day, (1.25 - 0.5 * low) * day, (1 - 0.7 * low) * day];
    const moonK = clamp(Math.sin(h.moon.elevation) * 4, 0, 1) * (0.25 + 0.75 * h.moon.phase) * (1 - day);
    const light = day > 0.01 ? sunDir : moonDir;
    const lc = day > 0.01 ? sunCol : [0.35 * moonK, 0.42 * moonK, 0.6 * moonK];
    skyKey = key;
    skyVal = {
      sunDir,
      moonDir,
      sunUp: h.sun.elevation,
      light: [light[0], light[1], Math.max(light[2], 0.03)],
      lightCol: lc
    };
    return skyVal;
  }
  var lookNow = () => {
    const s = skyNow();
    return {
      gain: 3,
      wind: windOf(),
      windDir: windDirOf(),
      mirror: lab.mirror,
      swell: lab.swell,
      visibility: config.visibility,
      sunDir: s.sunDir,
      moonDir: s.moonDir,
      clouds: Math.min(1, coverOf() * 1.6),
      lightDir: s.light,
      lightCol: s.lightCol
    };
  };
  var page = {
    built: "2026-12-12T17:15:17.000Z",
    messages: () => {
      for (const n of notes.splice(0)) note(n);
      return { log, previous };
    },
    report: () => ({
      built: "2026-12-12T17:15:17.000Z",
      config,
      lab,
      camera: engine.cam,
      messages: log.map(line),
      previous: previous.map(line),
      userAgent: navigator.userAgent,
      window: [innerWidth, innerHeight, devicePixelRatio]
    })
  };
  shell = createShell({
    page,
    widthKey: "terrain.sheetWidth",
    messageParts: ["basin", "water", "objects"],
    onUp: () => select(null)
  });
  var { presets, more, refresher, refreshAll, pane } = shell;
  var undoNotice = (text, was) => notice("question", text, {
    buttons: [
      [
        "Undo",
        () => {
          Object.assign(lab, was.lab);
          config = was.config;
          changed(["basin", "water", "objects", "sky"], { land: true, current: true, reset: true });
          refreshAll();
        }
      ]
    ],
    ms: 9e3
  });
  var snapshotNow = () => structuredClone({ lab, config });
  function sliderRow(into, label, lo, hi, step, get, set, show3, parts) {
    const out = el("output");
    const s = slider({
      label,
      min: lo,
      max: hi,
      step,
      value: 0,
      input: ([v]) => {
        out.textContent = show3(v ?? 0);
        set(v ?? 0);
      }
    });
    const r = row(label, ...s.inputs, out);
    r.classList.add("slide");
    const sync = () => {
      s.write(get());
      out.textContent = show3(get());
    };
    sync();
    if (parts !== void 0) refresher(parts, sync);
    into.append(r);
    return sync;
  }
  var metres2 = (v) => `${v.toFixed(v < 10 ? 1 : 0)} m`;
  var basinPage = pane("Basin");
  function slideOf(b) {
    const kinds = ["calm", "turbulent", "cascade", "wave", "whirlpool", "ripple"];
    lab.water = kinds.map((k, i) => {
      const [x, z] = POOLS[i];
      const it = WATER_PRESETS[k].make(Math.hypot(x, z), Math.atan2(z, x) * 180 / Math.PI);
      if (it.kind === "wave") it.direction = 90;
      return "radius" in it && it.kind !== "whirlpool" ? { ...it, radius: 3 } : it;
    });
    config = {
      ...config,
      sea: b.sea ?? config.sea,
      flow: 3,
      time: 9.5,
      sky: { ...config.sky, weather: { cloudCover: 0, windSpeed: 3, windDirection: 0 } }
    };
    Object.assign(engine.cam, { yaw: 0, pitch: 30, dist: 27, target: [25, 25, 1.3] });
  }
  var basinRow = presetRow(() => {
    const was = snapshotNow();
    openPresets({
      title: "Basin",
      tabs: [
        ["Basins", BASINS.map((b) => ({ id: b.name, name: b.name, help: b.help }))],
        ["Channels", CHANNEL_PRESETS.map((p) => ({ id: p.name, name: p.name, help: p.help }))]
      ],
      current: basinNow()?.name,
      preview: (id) => {
        const b = BASINS.find((x) => x.name === id);
        const p = CHANNEL_PRESETS.find((x) => x.name === id);
        if (!(b || p) || id === basinNow()?.name) return;
        const had = lab.water.length + objectsIn(config.land, basinNow()).length;
        config = {
          ...config,
          land: p ? channelsLand(p.channels, basinNow()?.channels ? filletIn(config.land) : DEFAULT_FILLET) : basinLand(b)
        };
        lab.water = [];
        lab.inflow = 0;
        lab.outflow = 1;
        if (b?.name === "Primitives") slideOf(b);
        changed(["basin", "water", "objects", "sky"], { land: true, current: true, reset: true });
        if (had) undoNotice(`Basin ${id}: what you had added is cleared`, was);
      },
      restore: () => {
      },
      keep: () => {
      },
      done: refreshAll
    });
  }, "Basin");
  var basinMore = more("Basin", basinPage, basinRow.row);
  var basinBtn = basinMore.querySelector(".ico.more");
  presets.append(basinMore);
  refresher(["basin"], () => basinRow.show(basinNow()?.name ?? "Custom land"));
  var FLOW_MAX = 60;
  sliderRow(
    basinPage,
    "Flow",
    0,
    FLOW_MAX,
    0.1,
    () => config.flow,
    (v) => {
      config = { ...config, flow: v };
      changed(["basin"], { current: true });
    },
    (v) => v ? `${v < 10 ? v.toFixed(1) : v.toFixed(0)} m\xB3/s` : "off",
    ["basin"]
  );
  var flowWhy = para("");
  refresher(["basin"], () => {
    const n = basinNow()?.channels?.length ?? 0;
    flowWhy.textContent = n >= 2 ? "Flow runs in at the channel marked In and out at the one marked Out." : n === 1 ? "Flow is off: one channel has no outlet. Add a second channel." : "Flow is off: it needs a Channels basin, with one channel In and another Out.";
  });
  basinPage.append(flowWhy);
  sliderRow(
    basinPage,
    "Fillet (m)",
    0,
    12,
    0.5,
    () => filletIn(config.land),
    (v) => {
      if (!basinNow()?.channels) return;
      setFillet(config.land, v);
      changed(["basin"], { land: true, current: true, reset: true });
    },
    (v) => v ? `${v.toFixed(1)} m` : "sharp",
    ["basin"]
  );
  var roundRow = basinPage.lastElementChild;
  var roughOf = () => basinNow()?.channels?.[0];
  var putRough = (b) => {
    const c = roughOf();
    if (!c) return;
    setChannel(config.land, 0, { ...c, ...b });
    changed(["basin"], { land: true, current: true, reset: true });
  };
  var roughSyncs = [
    sliderRow(
      basinPage,
      "Roughness",
      0,
      ROUGH.max,
      0.05,
      () => roughOf()?.roughness ?? 0,
      (v) => putRough({ roughness: v }),
      metres2,
      ["basin"]
    ),
    sliderRow(
      basinPage,
      "Roughness size",
      ROUGH.size.min,
      ROUGH.size.max,
      0.1,
      () => roughOf()?.size ?? ROUGH.size.default,
      (v) => putRough({ size: v }),
      metres2,
      ["basin"]
    )
  ];
  var roughRows = [...basinPage.children].slice(-2);
  refresher(["basin"], () => {
    for (const r of roughRows) r.hidden = !basinNow()?.channels;
  });
  refresher(["basin"], () => {
    roundRow.hidden = !basinNow()?.channels;
  });
  var bowlBox = el("div");
  var bowlBlock = block("Bowl", bowlBox);
  basinPage.append(bowlBlock);
  var bowlNow = () => basinNow()?.bowl;
  var putBowl = (v) => {
    const b = bowlNow();
    if (!b) return;
    setBowl(config.land, { ...b, ...v });
    changed(["basin"], { land: true, current: true, reset: true });
  };
  var bowlFallback = {
    radius: 7,
    oval: 1,
    turn: 0,
    slope: SLOPE.default,
    roughness: 0,
    size: ROUGH.size.default
  };
  var bowlSyncs = [
    sliderRow(
      bowlBox,
      "Radius",
      BOWL_LIMITS.radius.min,
      BOWL_LIMITS.radius.max,
      0.5,
      () => (bowlNow() ?? bowlFallback).radius,
      (v) => putBowl({ radius: v }),
      metres2,
      null
    ),
    sliderRow(
      bowlBox,
      "Oval",
      BOWL_LIMITS.oval.min,
      BOWL_LIMITS.oval.max,
      0.05,
      () => (bowlNow() ?? bowlFallback).oval,
      (v) => putBowl({ oval: v }),
      (v) => v.toFixed(2),
      null
    ),
    sliderRow(
      bowlBox,
      "Turn",
      BOWL_LIMITS.turn.min,
      BOWL_LIMITS.turn.max,
      1,
      () => (bowlNow() ?? bowlFallback).turn,
      (v) => putBowl({ turn: v }),
      (v) => `${Math.round(v)}\xB0`,
      null
    ),
    ...bankSliders(
      bowlBox,
      () => bowlNow() ?? bowlFallback,
      (v) => putBowl(v)
    )
  ];
  refresher(["basin"], () => {
    bowlBlock.hidden = !bowlNow();
    for (const sync of bowlSyncs) sync();
  });
  bowlBlock.hidden = !bowlNow();
  var channelsBox = el("div");
  var channelsBlock = block("Channels", channelsBox);
  basinPage.append(channelsBlock);
  var channelsKey = "";
  var channelSyncs = [];
  function followers(before, i, next) {
    const junction = filletIn(config.land);
    const go = [];
    const to = (x, z) => followChannel(before, i, next, junction, x, z);
    const spotOf = (p) => {
      const [x, z] = at(p.distance, p.angle);
      const q = to(x, z);
      if (q)
        go.push(() => {
          setSpot2(p, q[0], q[1]);
          const w = p;
          if (w.kind === "wave") w.direction = (Math.round((w.direction ?? 0) + q[2]) % 360 + 360) % 360;
        });
    };
    for (const w of lab.water) spotOf(w);
    for (const o of objectsNow()) {
      if (o.op === "path") {
        const pts = o.points;
        const moved2 = pts.map((p) => to(...at(p.distance, p.angle)));
        if (moved2.some((q) => q))
          go.push(() => {
            const now = pts.map((p) => at(p.distance, p.angle));
            const out = pts.map((_, k) => moved2[k] ?? now[k]);
            setPathEnds(
              o,
              out[0]?.[0] ?? 0,
              out[0]?.[1] ?? 0,
              out[out.length - 1]?.[0] ?? 0,
              out[out.length - 1]?.[1] ?? 0
            );
          });
      } else spotOf(o);
    }
    return go;
  }
  var setSpot2 = (p, x, z) => {
    p.distance = round(Math.hypot(x, z), 3);
    p.angle = round((deg(Math.atan2(z, x)) + 360) % 360, 3);
  };
  function bankSliders(g, now, put, withRough = true) {
    const all = [
      sliderRow(
        g,
        "Slope",
        SLOPE.min,
        SLOPE.max,
        1,
        () => now().slope,
        (v) => put({ slope: v }),
        (v) => `${Math.round(v)}\xB0`,
        null
      ),
      sliderRow(
        g,
        "Roughness",
        0,
        ROUGH.max,
        0.05,
        () => now().roughness,
        (v) => put({ roughness: v }),
        metres2,
        null
      ),
      sliderRow(
        g,
        "Roughness size",
        ROUGH.size.min,
        ROUGH.size.max,
        0.1,
        () => now().size,
        (v) => put({ size: v }),
        metres2,
        null
      )
    ];
    return withRough ? all : all.slice(0, 1);
  }
  var channelsChanged = () => changed(["basin"], { land: true, current: true, reset: true });
  function channelsView() {
    const cs = basinNow()?.channels;
    channelsBlock.hidden = !cs;
    if (!cs) {
      channelsKey = "";
      return;
    }
    const key = `${cs.length}|${lab.inflow}|${lab.outflow}`;
    if (key === channelsKey) {
      for (const sync of channelSyncs) sync();
      return;
    }
    channelsKey = key;
    channelSyncs = [];
    const kids = cs.map((_, i) => {
      const g = el("div");
      const now = () => basinNow()?.channels?.[i] ?? { angle: 0, width: WIDTH.default };
      const put = (c) => {
        const before = basinNow()?.channels ?? [];
        const next = { ...now(), ...c };
        const moves = followers(before, i, next);
        setChannel(config.land, i, next);
        for (const go of moves) go();
        channelsChanged();
      };
      channelSyncs.push(
        sliderRow(
          g,
          "Angle",
          0,
          359,
          1,
          () => (Math.round(now().angle) + 360) % 360,
          (v) => put({ angle: v }),
          (v) => `${Math.round(v)}\xB0`,
          null
        ),
        sliderRow(
          g,
          "Width",
          WIDTH.min,
          WIDTH.max,
          0.5,
          () => now().width,
          (v) => put({ width: v }),
          metres2,
          null
        ),
        sliderRow(
          g,
          "Flare",
          -90,
          90,
          1,
          () => now().flare ?? 0,
          (v) => put({ flare: v }),
          (v) => `${Math.round(v)}\xB0`,
          null
        ),
        sliderRow(
          g,
          "Flare from",
          0,
          40,
          0.5,
          () => now().flareFrom ?? 0,
          (v) => put({ flareFrom: v }),
          metres2,
          null
        ),
        sliderRow(
          g,
          "Turns",
          0,
          6,
          1,
          () => now().turns ?? 0,
          (v) => put({ turns: v }),
          (v) => String(Math.round(v)),
          null
        ),
        sliderRow(
          g,
          "Strength",
          0,
          8,
          0.5,
          () => now().strength ?? 0,
          (v) => put({ strength: v }),
          metres2,
          null
        ),
        sliderRow(
          g,
          "Randomness",
          0,
          99,
          1,
          () => now().seed ?? 0,
          (v) => put({ seed: v }),
          (v) => String(Math.round(v)),
          null
        )
      );
      channelSyncs.push(
        ...bankSliders(
          g,
          () => ({
            slope: now().slope ?? SLOPE.default,
            roughness: now().roughness ?? 0,
            size: now().size ?? ROUGH.size.default
          }),
          put,
          false
        )
      );
      g.append(
        row(
          "",
          chip("Shuffle", () => put({ seed: Math.floor(Math.random() * 100) }))
        )
      );
      const [fi, fo] = cs.length >= 2 ? flowPair(cs.length) : [-1, -1];
      const isIn = i === fi;
      const isOut = i === fo;
      const inChip = chip("In", () => {
        if (isIn) return;
        lab.outflow = isOut ? fi : fo;
        lab.inflow = i;
        channelsChanged();
      });
      const outChip = chip("Out", () => {
        if (isOut) return;
        lab.inflow = isIn ? fo : fi;
        lab.outflow = i;
        channelsChanged();
      });
      lit(inChip, isIn);
      lit(outChip, isOut);
      const flowChips = cs.length >= 2 ? [inChip, outChip] : [];
      const remove = cs.length > 1 ? [
        chip("Remove", () => {
          removeChannel(config.land, i);
          if (lab.inflow > i) lab.inflow--;
          if (lab.outflow > i) lab.outflow--;
          channelsChanged();
        })
      ] : [];
      const head = row(`Channel ${i + 1}`, ...flowChips, ...remove);
      const wrap = el("div");
      wrap.append(head, g);
      return wrap;
    });
    kids.push(
      row(
        "",
        chip("Add channel", () => {
          const angles = cs.map((c) => (c.angle + 360) % 360).sort((x, y) => x - y);
          let at0 = 0;
          let gap = -1;
          angles.forEach((x, k) => {
            const next = k + 1 < angles.length ? angles[k + 1] : angles[0] + 360;
            if (next - x > gap) {
              gap = next - x;
              at0 = x + (next - x) / 2;
            }
          });
          addChannel(config.land, { angle: Math.round(at0) % 360, width: WIDTH.default });
          channelsChanged();
        })
      )
    );
    channelsBox.replaceChildren(...kids);
  }
  refresher(["basin"], channelsView);
  channelsView();
  var skyName = () => skyNow().sunUp < -0.05 ? "Night" : coverOf() > 0.2 ? "Clouds" : "Clear";
  var skyRow = presetRow(() => {
    openPresets({
      title: "Sky",
      tabs: [
        [
          "Skies",
          [
            { id: "Clear", name: "Clear", help: "Blue sky with the sun" },
            { id: "Clouds", name: "Clouds", help: "Painted clouds with the sun" },
            { id: "Night", name: "Night", help: "Stars with the moon" }
          ]
        ]
      ],
      current: skyName(),
      preview: (id) => {
        const wind = windOf();
        if (id === "Night") {
          setWeather(0, wind);
          if (skyNow().sunUp >= -0.05) config = { ...config, time: 1 };
        } else {
          setWeather(id === "Clouds" ? 0.38 : 0, wind);
          if (skyNow().sunUp < 0.1) config = { ...config, time: 17 };
        }
        changed(["sky", "time"]);
      },
      restore: () => {
      },
      keep: () => {
      },
      done: refreshAll
    });
  }, "Sky");
  presets.append(skyRow.row);
  refresher(["sky", "time"], () => skyRow.show(skyName()));
  var waterPage = pane("Water");
  var waterSum = el("span", "built");
  var waterRow = more("Water", waterPage, row("Water", waterSum));
  presets.append(waterRow);
  waterPage.append(
    row(
      "Reset",
      chip("Still the water", () => {
        engine.reset();
        notice("hint", "The water is still; what drives it starts again", { ms: 2500 });
      })
    )
  );
  sliderRow(
    waterPage,
    "Wind",
    0,
    20,
    0.5,
    windOf,
    (v) => {
      setWeather(coverOf(), v);
      changed(["sky"]);
    },
    (v) => v ? `${v.toFixed(v % 1 ? 1 : 0)} m/s` : "off",
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Direction",
    -180,
    180,
    1,
    windDirOf,
    (v) => {
      setWeather(coverOf(), windOf(), v);
      changed([]);
    },
    (v) => `${Math.round(v)}\xB0`,
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Swell height",
    0,
    1.5,
    0.05,
    () => lab.swell.height,
    (v) => {
      lab.swell.height = v;
      changed([]);
    },
    (v) => v ? `${v.toFixed(2)} m` : "off",
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Swell period",
    2,
    12,
    0.5,
    () => lab.swell.period,
    (v) => {
      lab.swell.period = v;
      changed([]);
    },
    (v) => `${v} s`,
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Swell direction",
    -180,
    180,
    1,
    () => lab.swell.direction,
    (v) => {
      lab.swell.direction = v;
      changed([]);
    },
    (v) => `${Math.round(v)}\xB0`,
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Mirror",
    0,
    1,
    0.01,
    () => lab.mirror,
    (v) => {
      lab.mirror = v;
      changed([]);
    },
    (v) => `${Math.round(v * 100)}%`,
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Visibility",
    0.2,
    30,
    0.1,
    () => config.visibility,
    (v) => {
      config = { ...config, visibility: v };
      changed([]);
    },
    metres2,
    ["sky"]
  );
  sliderRow(
    waterPage,
    "Sea",
    0.2,
    0.9,
    0.01,
    () => config.sea,
    (v) => {
      config = { ...config, sea: v };
      changed(["land"], { land: true, current: true });
    },
    (v) => `${v.toFixed(2)} m`,
    ["sky"]
  );
  var waterList = el("div", "items");
  waterPage.append(
    para(
      "The rows are folded in order, top first. The order matters only around Over rows, which are set over what is above them."
    ),
    waterList
  );
  var objectsPage = pane("Objects");
  var objectsSum = el("span", "built");
  presets.append(more("Objects", objectsPage, row("Objects", objectsSum)));
  var objectList = el("div", "items");
  objectsPage.append(objectList);
  var selected = null;
  var selectedBank = -1;
  var hovered = null;
  var hoverSince = 0;
  var dragging = null;
  var rows = [];
  var pathSpot = (st) => ({
    get distance() {
      return pathShape(st).distance;
    },
    set distance(v) {
      const p = pathShape(st);
      setPathShape(st, v, p.angle, p.length, p.turn);
    },
    get angle() {
      return pathShape(st).angle;
    },
    set angle(v) {
      const p = pathShape(st);
      setPathShape(st, p.distance, v, p.length, p.turn);
    }
  });
  var objectsNow = () => objectsIn(config.land, basinNow());
  var armed = null;
  var openSync = null;
  var placeOf = (t) => "w" in t ? t.w : t.o.op === "path" ? pathSpot(t.o) : t.o;
  var nameOf = (t, i) => "w" in t ? `${WATER_PRESETS[waterPresetOf(t.w)].label} ${i + 1}` : `${OBJECTS[presetOf(t.o, config.sea)].label} ${i + 1}`;
  var stateParts = (t) => "w" in t ? ["water"] : ["objects", "land"];
  var touch = (t, geometry) => changed(stateParts(t), "w" in t ? { current: isVortex(t.w) } : geometry ? { land: true, current: true } : {});
  function formOf(t) {
    const f = el("section", "psec");
    const syncs = [];
    const add = (label, lo, hi, st, get, set, show3, geometry = true) => syncs.push(
      sliderRow(
        f,
        label,
        lo,
        hi,
        st,
        get,
        (v) => {
          set(v);
          touch(t, geometry);
        },
        show3,
        void 0
      )
    );
    if ("w" in t) {
      const w = t.w;
      f.append(para(WATER_PRESETS[waterPresetOf(w)].help));
      if (w.kind === "wavemaker") {
        add(
          "Period",
          0.4,
          12,
          0.05,
          () => w.period,
          (v) => w.period = v,
          (v) => `${v.toFixed(2)} s`
        );
        add(
          "Strength",
          1e-3,
          1.5,
          1e-3,
          () => w.height,
          (v) => w.height = v,
          (v) => `${(v * 100).toFixed(1)} cm`
        );
        const pulse = chip("Pulse", () => {
          w.pulse = !w.pulse;
          lit(pulse, w.pulse);
          touch(t, false);
        });
        lit(pulse, w.pulse);
        f.append(
          row(
            "Form",
            pulse,
            chip("Steady", () => {
              w.pulse = false;
              lit(pulse, false);
              touch(t, false);
            })
          )
        );
        if (w.length) {
          add(
            "Length",
            1,
            50,
            0.5,
            () => w.length,
            (v) => w.length = v,
            metres2
          );
          add(
            "Direction",
            -180,
            180,
            1,
            () => w.along - 90,
            (v) => w.along = v + 90,
            (v) => `${Math.round(v)}\xB0`
          );
        }
      } else if (isCalm(w)) {
        add(
          "Damping",
          0,
          1,
          0.01,
          () => w.damping,
          (v) => w.damping = v,
          (v) => `${Math.round(v * 100)}%`,
          false
        );
      } else if (isSurface(w)) {
        add(
          "Amplitude",
          5e-3,
          1.5,
          5e-3,
          () => w.amplitude,
          (v) => w.amplitude = v,
          (v) => `${(v * 100).toFixed(1)} cm`,
          false
        );
        add(
          "Frequency",
          0.1,
          5,
          0.1,
          () => w.frequency,
          (v) => w.frequency = v,
          (v) => `${v.toFixed(1)} /m`,
          false
        );
        add(
          "Churn",
          0,
          4,
          0.1,
          () => w.churn ?? 1,
          (v) => w.churn = v,
          (v) => v === 0 ? "still" : `${v.toFixed(1)}x`,
          false
        );
      } else if (isDrop(w)) {
        add(
          "Height",
          0.02,
          1.5,
          0.01,
          () => w.height,
          (v) => w.height = v,
          (v) => `${v.toFixed(2)} m`,
          false
        );
        if (w.kind === "wave")
          add(
            "Direction",
            0,
            360,
            1,
            () => w.direction ?? 0,
            (v) => w.direction = v,
            (v) => `${v.toFixed(0)}\xB0`,
            false
          );
      } else {
        if (w.kind === "whirlpool") {
          add(
            "Strength",
            0.1,
            100,
            0.1,
            () => Math.abs(w.circulation),
            (v) => w.circulation = Math.sign(w.circulation || 1) * v,
            (v) => v.toFixed(1)
          );
          const spin = [chip("Anticlockwise", () => setSpin(1)), chip("Clockwise", () => setSpin(-1))];
          const setSpin = (s) => {
            w.circulation = s * Math.abs(w.circulation);
            for (const [i, b] of spin.entries()) lit(b, i === 0 === s > 0);
            touch(t, true);
          };
          for (const [i, b] of spin.entries()) lit(b, i === 0 === w.circulation >= 0);
          f.append(row("Spin", ...spin));
        } else
          add(
            "Upwelling",
            0,
            60,
            0.1,
            () => w.rate,
            (v) => w.rate = v,
            (v) => v.toFixed(1)
          );
        add(
          "Radius",
          0.4,
          RADIUS_MAX / VORTEX_DISC,
          // its disc (VORTEX_DISC x the radius) up to the whole world
          0.1,
          () => w.radius,
          (v) => w.radius = v,
          metres2
        );
      }
      if (isSurface(w) || isDrop(w) || isCalm(w))
        add(
          "Radius",
          RADIUS_MIN,
          RADIUS_MAX,
          0.1,
          () => w.radius,
          (v) => w.radius = v,
          metres2,
          false
        );
      if (w.kind !== "wavemaker") {
        const how = [chip("Mean", () => setHow("mean")), chip("Over", () => setHow("over"))];
        const setHow = (h) => {
          w.how = h;
          for (const [i, b] of how.entries()) lit(b, i === 0 === (h === "mean"));
          touch(t, false);
        };
        for (const [i, b] of how.entries()) lit(b, i === 0 === (w.how === "mean"));
        f.append(row("How", ...how));
      }
      const move = (by) => () => {
        const i = lab.water.indexOf(w);
        const j = i + by;
        if (j < 0 || j >= lab.water.length) return;
        lab.water[i] = lab.water[j];
        lab.water[j] = w;
        shell.up();
        changed(["water"]);
        lists();
      };
      f.append(row("Order", chip("Earlier", move(-1)), chip("Later", move(1))));
    } else {
      const o = t.o;
      f.append(para(OBJECTS[presetOf(o, config.sea)].help));
      if (o.op === "path") {
        add(
          "Length",
          1,
          12,
          0.05,
          () => pathShape(o).length,
          (v) => {
            const p2 = pathShape(o);
            setPathShape(o, p2.distance, p2.angle, v, p2.turn);
          },
          (v) => `${v.toFixed(2)} m`
        );
        add(
          "Angle",
          -90,
          90,
          1,
          () => pathShape(o).turn,
          (v) => {
            const p2 = pathShape(o);
            setPathShape(o, p2.distance, p2.angle, p2.length, v);
          },
          (v) => `${Math.round(v)}\xB0`
        );
      } else {
        const own = o;
        add(
          "Size",
          0.1,
          5,
          0.05,
          () => own.radius,
          (v) => own.radius = v,
          (v) => `${v.toFixed(2)} m`
        );
        add(
          "Height",
          0.05,
          3,
          0.01,
          () => own.height,
          (v) => own.height = v,
          (v) => `${v.toFixed(2)} m`
        );
      }
    }
    const p = placeOf(t);
    add(
      "Distance",
      0,
      DOMAIN / 2,
      0.1,
      () => p.distance,
      (v) => p.distance = v,
      metres2
    );
    add(
      "Angle",
      -180,
      180,
      1,
      () => (p.angle + 540) % 360 - 180,
      (v) => p.angle = (v + 360) % 360,
      (v) => `${Math.round(v)}\xB0`
    );
    const placeBtn = el("button", "btn", "Place");
    placeBtn.type = "button";
    placeBtn.onclick = () => {
      armed = armed === t ? null : t;
      lit(placeBtn, armed === t);
      if (armed === t) {
        shell.shut();
        notice("hint", "Drag on the water to place it", { ms: 4e3 });
      }
    };
    const remove = el("button", "btn", "Remove");
    remove.type = "button";
    remove.onclick = () => {
      if ("w" in t) lab.water = lab.water.filter((x) => x !== t.w);
      else removeObject(config.land, t.o);
      armed = null;
      shell.up();
      changed(["water", "objects"], { land: "o" in t, current: true });
      lists();
    };
    const dup = el("button", "btn", "Duplicate");
    dup.type = "button";
    dup.onclick = () => {
      cancelAdd();
      select(null);
      openSync = null;
      armed = null;
      adding = { group: "copy", of: t };
      shell.shut();
      notice("hint", "Click the water to place the copy", { ms: 4e3 });
    };
    f.append(row("Place", placeBtn, dup, remove));
    const sync = () => {
      for (const s of syncs) s();
    };
    f.sync = sync;
    return f;
  }
  function lists() {
    rows.length = 0;
    const fill = (into, things, none, sum) => {
      into.replaceChildren(
        ...things.length ? things.map((t, i) => {
          const form = formOf(t);
          const r = more(nameOf(t, i), form, row(nameOf(t, i)));
          const mb = r.querySelector(".ico.more");
          if (mb) rows.push({ t, btn: mb });
          mb?.addEventListener("click", () => {
            openSync = form.sync ?? null;
            select(t);
          });
          return r;
        }) : [para(none)]
      );
      sum.textContent = things.length ? String(things.length) : "none";
    };
    fill(
      waterList,
      lab.water.map((w) => ({ w })),
      "Nothing added to the water: Add, Water.",
      waterSum
    );
    fill(
      objectList,
      objectsNow().map((o) => ({ o })),
      "No object: Add, Objects.",
      objectsSum
    );
  }
  lists();
  var adding = null;
  var openAdd = () => {
    openPresets({
      title: "Add",
      tabs: [
        [
          "Water",
          WATER_PRESET_IDS.map((id) => ({
            id: `water:${id}`,
            name: WATER_PRESETS[id].label,
            help: WATER_PRESETS[id].help
          }))
        ],
        ["Objects", OBJECT_PRESETS.map((k) => ({ id: `object:${k}`, name: OBJECTS[k].label, help: OBJECTS[k].help }))]
      ],
      preview: (id) => {
        const [group, what] = id.split(":");
        cancelAdd();
        select(null);
        openSync = null;
        adding = { group, ...group === "water" ? { preset: what } : { kind: what } };
        armed = null;
        shell.shut();
        notice("hint", "Click the water to place it", { ms: 5e3 });
      },
      restore: cancelAdd,
      keep: () => {
      }
    });
  };
  var addBtn = el("button", "btn glass", "+");
  addBtn.id = "addbtn";
  addBtn.title = "Add";
  addBtn.setAttribute("aria-label", "Add");
  addBtn.type = "button";
  addBtn.onclick = openAdd;
  document.body.append(addBtn);
  function made(a, x, z) {
    if (a.group === "copy") {
      const t = "w" in a.of ? { w: structuredClone(a.of.w) } : { o: structuredClone(a.of.o) };
      setSpot(t, x, z);
      return t;
    }
    const distance = Math.min(DOMAIN / 2, round(Math.hypot(x, z), 2));
    const angle = round((Math.atan2(z, x) * 180 / Math.PI + 360) % 360, 1);
    if (a.group === "water") {
      const w = WATER_PRESETS[a.preset].make(distance, angle);
      if (w.kind === "wave") w.direction = crossingAt(x, z);
      return { w };
    }
    return { o: newObject(a.kind, config.sea, distance, angle) };
  }
  function showPreview(x, z) {
    if (!adding) return;
    if (preview) setSpot(preview, x, z);
    else preview = made(adding, x, z);
    if ("w" in preview) changed(["water"], { current: isVortex(preview.w) });
  }
  function cancelAdd() {
    const had = preview && "w" in preview;
    adding = null;
    preview = null;
    if (had) changed(["water"], { current: true });
  }
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && adding) cancelAdd();
  });
  function place3(x, z) {
    const a = adding;
    if (!a) return;
    const t = made(a, x, z);
    cancelAdd();
    if ("w" in t) lab.water.push(t.w);
    else config = { ...config, land: addObject(config.land, t.o) };
    changed(["water", "objects", "land"], { land: "o" in t, current: true });
    lists();
    const list2 = "w" in t ? waterList : objectList;
    const mores = list2.querySelectorAll(".ico.more");
    shell.open();
    mores[mores.length - 1]?.click();
  }
  var same2 = (a, b) => "w" in a && "w" in b ? a.w === b.w : "o" in a && "o" in b && a.o === b.o;
  function crossingAt(x, z) {
    const [ux, uz] = engine.currentAt(x + DOMAIN / 2, z + DOMAIN / 2);
    if (Math.hypot(ux, uz) <= 0.03) return 0;
    return Math.round((deg(Math.atan2(uz, ux)) + 450) % 360);
  }
  var rad = (d) => d * Math.PI / 180;
  var deg = (r) => r * 180 / Math.PI;
  var allThings = () => [...lab.water.map((w) => ({ w })), ...objectsNow().map((o) => ({ o }))];
  var select = (t) => {
    selected = t;
    selectedBank = -1;
    if (!t) hovered = null;
  };
  var turnOf = (a) => ((a + 90) % 180 + 180) % 180 - 90;
  function centreOf(t) {
    const p = placeOf(t);
    return at(p.distance, p.angle);
  }
  var setSpot = (t, x, z) => {
    const d = round(Math.min(DOMAIN / 2, Math.hypot(x, z)), 2);
    const a = round((deg(Math.atan2(z, x)) + 360) % 360, 1);
    if ("o" in t && t.o.op === "path") {
      const p = pathShape(t.o);
      setPathShape(t.o, d, a, p.length, p.turn);
    } else {
      const p = placeOf(t);
      p.distance = d;
      p.angle = a;
    }
  };
  function shapeOf(t) {
    const [cx, cz] = centreOf(t);
    const handles = [{ x: cx, z: cz, drag: (x, z) => setSpot(t, x, z) }];
    if ("w" in t) {
      const w = t.w;
      if (isSurface(w) || isDrop(w) || isCalm(w)) {
        handles.push({
          x: cx + w.radius,
          z: cz,
          drag: (x, z) => w.radius = clamp(Math.hypot(x - cx, z - cz), RADIUS_MIN, RADIUS_MAX)
        });
        let crest;
        let grab;
        if (w.kind === "wave") {
          const cr = rad(w.direction ?? 0);
          const a = cr - Math.PI / 2;
          const r = w.radius + 0.5;
          crest = [
            [cx - w.radius * Math.cos(cr), cz - w.radius * Math.sin(cr)],
            [cx + w.radius * Math.cos(cr), cz + w.radius * Math.sin(cr)]
          ];
          let off;
          grab = {
            x: cx,
            z: cz,
            drag: (x, z) => {
              off ??= [x - cx, z - cz];
              setSpot(t, x - off[0], z - off[1]);
            }
          };
          handles.push({
            x: cx + r * Math.cos(a),
            z: cz + r * Math.sin(a),
            round: true,
            drag: (x, z) => {
              w.direction = Math.round((deg(Math.atan2(z - cz, x - cx)) + 450) % 360);
            }
          });
        }
        return { ring: [cx, cz, w.radius], ...crest ? { line: crest } : {}, ...grab ? { grab } : {}, handles };
      }
      if (isVortex(w)) {
        handles.push({ x: cx + w.radius, z: cz, drag: (x, z) => w.radius = clamp(Math.hypot(x - cx, z - cz), 0.4, 3) });
        return { ring: [cx, cz, w.radius], handles };
      }
      if (!w.length) return { ring: [cx, cz, 0.45], handles };
      const hx = Math.cos(rad(w.along)) * w.length / 2;
      const hz = Math.sin(rad(w.along)) * w.length / 2;
      const end = (sign) => ({
        x: cx + sign * hx,
        z: cz + sign * hz,
        drag: (x, z) => {
          w.along = (deg(Math.atan2((z - cz) * sign, (x - cx) * sign)) + 360) % 360;
          w.length = clamp(2 * Math.hypot(x - cx, z - cz), 1, 16);
        }
      });
      handles.push(end(1), end(-1), {
        x: cx + 2 * Math.cos(rad(w.along - 90)),
        z: cz + 2 * Math.sin(rad(w.along - 90)),
        round: true,
        drag: (x, z) => w.along = (deg(Math.atan2(z - cz, x - cx)) + 450) % 360
      });
      return {
        line: [
          [cx - hx, cz - hz],
          [cx + hx, cz + hz]
        ],
        handles
      };
    }
    const o = t.o;
    if (o.op === "path") {
      const pts = o.points;
      const a = at(pts[0]?.distance ?? 0, pts[0]?.angle ?? 0);
      const b = at(pts[pts.length - 1]?.distance ?? 0, pts[pts.length - 1]?.angle ?? 0);
      const turn = pathShape(o).turn;
      handles.push(
        { x: a[0], z: a[1], drag: (x, z) => setPathEnds(o, x, z, b[0], b[1]) },
        { x: b[0], z: b[1], drag: (x, z) => setPathEnds(o, a[0], a[1], x, z) },
        {
          x: cx + 1.6 * Math.cos(rad(turn)),
          z: cz + 1.6 * Math.sin(rad(turn)),
          round: true,
          drag: (x, z) => {
            const p = pathShape(o);
            setPathShape(o, p.distance, p.angle, p.length, turnOf(deg(Math.atan2(z - cz, x - cx))));
          }
        }
      );
      return { line: [a, b], handles };
    }
    const own = o;
    handles.push({ x: cx + own.radius, z: cz, drag: (x, z) => own.radius = clamp(Math.hypot(x - cx, z - cz), 0.1, 5) });
    return { ring: [cx, cz, own.radius], handles };
  }
  var sameGrip = (a, b) => a.x === b.x && a.z === b.z;
  function samePick(a, b) {
    if (!a || !b) return a === b;
    if ("bank" in a || "bank" in b) return "bank" in a && "bank" in b && a.bank === b.bank;
    return same2(a.t, b.t) && (a.h && b.h ? sameGrip(a.h, b.h) : a.h === b.h);
  }
  function preselectAlpha(now) {
    const t = (now - hoverSince) / 1e3;
    return t < 0.15 ? 0.55 + 0.45 * (t / 0.15) : t < 0.75 ? 1 - 0.45 * ((t - 0.15) / 0.6) : 0.55;
  }
  var HANDLE_RGB = "242,196,109";
  var toSegment = (x, z, a, b) => {
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const k = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
    return Math.hypot(x - a[0] - ex * k, z - a[1] - ez * k);
  };
  function pickAt(px, py) {
    const toLine = (pts) => {
      const q = pts.map(([qx, qz]) => engine.screenOf(qx, qz));
      let d = Infinity;
      for (let i = 1; i < q.length; i++) {
        const a = q[i - 1];
        const b2 = q[i];
        if (a && b2) d = Math.min(d, toSegment(px, py, a, b2));
      }
      return d;
    };
    let near = null;
    let nd = Infinity;
    let chosenBank = -1;
    for (const t of allThings()) {
      const s = shapeOf(t);
      const lead = selected && same2(selected, t) ? 6 : 0;
      for (const h of s.handles) {
        const q = engine.screenOf(h.x, h.z);
        const raw = q ? Math.hypot(q[0] - px, q[1] - py) : Infinity;
        const d = raw - lead;
        if (raw < 12 && d < nd) {
          nd = d;
          near = { t, h };
        }
      }
      const ring = s.ring;
      const edge = ring ? toLine(
        Array.from({ length: 49 }, (_, n) => [
          ring[0] + ring[2] * Math.cos(n / 48 * 2 * Math.PI),
          ring[1] + ring[2] * Math.sin(n / 48 * 2 * Math.PI)
        ])
      ) : Infinity;
      const lineD = s.line ? toLine(s.line) : Infinity;
      if (edge < 6 && edge + 3 < nd) {
        nd = edge + 3;
        near = { t };
      }
      if (lineD < 6 && lineD + 3 < nd) {
        nd = lineD + 3;
        near = s.grab ? { t, h: s.grab } : { t };
      }
    }
    const lines2 = channelsIn(config.land);
    if (lines2)
      lines2.forEach((c, j) => {
        const d = toLine(channelLine(c));
        if (d < 6 && d + 3 < nd) {
          nd = d + 3;
          near = null;
          chosenBank = j;
        }
      });
    if (chosenBank >= 0 && !near) return { bank: chosenBank };
    if (near) return near;
    const hit = engine.hit(px, py);
    if (!hit) return null;
    const [wx, wz] = hit;
    let best = null;
    let area = Infinity;
    for (const t of allThings()) {
      const s = shapeOf(t);
      const a = s.ring ? Math.hypot(wx - s.ring[0], wz - s.ring[1]) <= s.ring[2] ? Math.PI * s.ring[2] ** 2 : Infinity : s.line && toSegment(wx, wz, s.line[0], s.line[1]) <= 0.4 ? Math.hypot(s.line[1][0] - s.line[0][0], s.line[1][1] - s.line[0][1]) * 0.8 + 0.5 : Infinity;
      if (a < area) {
        area = a;
        best = t;
      }
    }
    if (best) return { t: best };
    const b = basinNow();
    if (!b) return null;
    const chs = channelsIn(config.land);
    if (chs) {
      const j = channelAt(chs, wx, wz, 1.5);
      return j === void 0 ? null : { bank: j };
    }
    if (b.bowl) return inBowl(b.bowl, wx, wz, 1.5) ? { bank: 0 } : null;
    const k = nearestSegment(b, wx, wz);
    const sg = b.segments[k];
    return sg && toSegment(wx, wz, sg.a, sg.b) <= 1.5 ? { bank: k } : null;
  }
  var shore;
  function shoreline() {
    const bed = engine.bed();
    const key = `${bed.version}|${bed.sea}`;
    if (shore?.key === key) return shore.segs;
    const N2 = bed.grid;
    const T = bed.extent / N2;
    const S = 2;
    const out = [];
    const hAt = (i, j) => bed.data[(j * N2 + i) * 4] - bed.sea;
    const X = (i) => (i + 0.5) * T - bed.extent / 2;
    for (let j = 0; j + S < N2; j += S)
      for (let i = 0; i + S < N2; i += S) {
        const c = [hAt(i, j), hAt(i + S, j), hAt(i + S, j + S), hAt(i, j + S)];
        const px = [i, i + S, i + S, i];
        const py = [j, j, j + S, j + S];
        const pts = [];
        for (let k = 0; k < 4; k++) {
          const a = c[k];
          const b = c[(k + 1) % 4];
          if (a < 0 === b < 0) continue;
          const f = a / (a - b);
          const x0 = px[k];
          const y0 = py[k];
          const x1 = px[(k + 1) % 4];
          const y1 = py[(k + 1) % 4];
          pts.push(X(x0 + (x1 - x0) * f), X(y0 + (y1 - y0) * f));
        }
        if (pts.length === 4) out.push(...pts);
        else if (pts.length === 8) {
          const mid = (c[0] + c[1] + c[2] + c[3]) / 4 < 0;
          const lo = c[0] < 0;
          const joinFirst = mid === lo;
          if (joinFirst)
            out.push(
              pts[0],
              pts[1],
              pts[6],
              pts[7],
              pts[2],
              pts[3],
              pts[4],
              pts[5]
            );
          else
            out.push(
              pts[0],
              pts[1],
              pts[2],
              pts[3],
              pts[4],
              pts[5],
              pts[6],
              pts[7]
            );
        }
      }
    shore = { key, segs: Float32Array.from(out) };
    return shore.segs;
  }
  var bankShore;
  function bankShoreline(k) {
    const all = shoreline();
    const bed = engine.bed();
    const chs = channelsIn(config.land);
    const bw = basinNow()?.bowl;
    const sg = basinNow()?.segments[k];
    const key = `${bed.version}|${bed.sea}|${k}|${chs ? "c" : bw ? "b" : "s"}`;
    if (bankShore?.key === key) return bankShore.segs.length ? bankShore.segs : void 0;
    const segs = [];
    for (let n = 0; n < all.length; n += 4) {
      const a = [all[n], all[n + 1]];
      const b = [all[n + 2], all[n + 3]];
      const mx = (a[0] + b[0]) / 2;
      const mz = (a[1] + b[1]) / 2;
      const own = chs ? channelAt(chs, mx, mz, 2) === k : bw ? inBowl(bw, mx, mz, 3) : !!sg && toSegment(mx, mz, sg.a, sg.b) <= 3;
      if (own) segs.push(a[0], a[1], b[0], b[1]);
    }
    bankShore = { key, segs };
    return segs.length ? segs : void 0;
  }
  function bankLine(k) {
    const chs = channelsIn(config.land);
    const c = chs?.[k];
    if (c) return channelLine(c);
    const bw = basinNow()?.bowl;
    if (bw) return k === 0 ? bowlLine(bw) : void 0;
    const s = basinNow()?.segments[k];
    return s ? [s.a, s.b] : void 0;
  }
  function openPick(p) {
    if ("t" in p) {
      const found = rows.find((r) => same2(r.t, p.t));
      if (!found) return;
      shell.open();
      found.btn.click();
    } else {
      shell.open();
      selectedBank = p.bank;
      banksView(p.bank);
      shell.drill("Basin", basinPage, basinBtn);
      const sec = basinNow()?.bowl ? bowlBlock : basinNow()?.channels ? channelsBox.children[p.bank] : banksBox.children[p.bank];
      sec?.scrollIntoView({ block: "nearest" });
    }
  }
  var ov = document.createElement("canvas");
  ov.style.cssText = "position:fixed;pointer-events:none;z-index:3";
  document.body.append(ov);
  function drawSelection() {
    const r = canvas.getBoundingClientRect();
    const dpr = devicePixelRatio || 1;
    const w = Math.round(r.width * dpr);
    const h = Math.round(r.height * dpr);
    if (ov.width !== w || ov.height !== h) {
      ov.width = w;
      ov.height = h;
    }
    Object.assign(ov.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const g = ov.getContext("2d");
    if (!g) throw new Error("the selection overlay has no 2d context");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, r.width, r.height);
    const P = (x, z) => {
      const s = engine.screenOf(x, z);
      return s ? [s[0] - r.left, s[1] - r.top] : null;
    };
    const stroke = (poly, alpha, wide) => {
      const pts = poly.map(([x, z]) => P(x, z));
      if (pts.some((p) => !p)) return;
      g.beginPath();
      for (const [i, p] of pts.entries()) {
        const q = p;
        if (i) g.lineTo(q[0], q[1]);
        else g.moveTo(q[0], q[1]);
      }
      g.lineWidth = wide;
      g.strokeStyle = `rgba(${HANDLE_RGB},${alpha})`;
      g.shadowColor = `rgba(${HANDLE_RGB},${alpha})`;
      g.shadowBlur = wide * 2;
      g.stroke();
    };
    const strokeSegs = (segs, alpha, wide) => {
      g.beginPath();
      for (let n = 0; n < segs.length; n += 4) {
        const p = P(segs[n], segs[n + 1]);
        const q = P(segs[n + 2], segs[n + 3]);
        if (!p || !q) continue;
        g.moveTo(p[0], p[1]);
        g.lineTo(q[0], q[1]);
      }
      g.lineWidth = wide;
      g.strokeStyle = `rgba(${HANDLE_RGB},${alpha})`;
      g.shadowColor = `rgba(${HANDLE_RGB},${alpha})`;
      g.shadowBlur = wide * 2;
      g.stroke();
    };
    const bankOutline = (k, alpha, wide) => {
      const sh = bankShoreline(k);
      if (!sh) {
        const bl2 = bankLine(k);
        if (bl2) stroke(bl2, alpha, wide);
        return;
      }
      strokeSegs(sh, alpha, wide);
      const bl = bankLine(k);
      if (channelsIn(config.land) && bl) stroke(bl, alpha, wide * 0.5);
      if (basinNow()?.bowl) {
        const p = P(0, 0);
        if (p) {
          g.shadowBlur = 0;
          g.beginPath();
          g.arc(p[0], p[1], wide * 1.6 + 2, 0, 2 * Math.PI);
          g.fillStyle = `rgba(${HANDLE_RGB},${alpha})`;
          g.fill();
          g.lineWidth = 1.5;
          g.strokeStyle = `rgba(0,0,0,${0.6 * alpha})`;
          g.stroke();
        }
      }
    };
    const outline = (s, alpha, wide) => {
      if (s.ring) {
        const [cx, cz, rr] = s.ring;
        stroke(
          Array.from(
            { length: 49 },
            (_, i) => [cx + rr * Math.cos(i / 48 * 2 * Math.PI), cz + rr * Math.sin(i / 48 * 2 * Math.PI)]
          ),
          alpha,
          wide
        );
      }
      if (s.line) stroke(s.line, alpha, wide);
    };
    const dot2 = (hd, alpha, weight, on = false) => {
      const p = P(hd.x, hd.z);
      if (!p) return;
      g.shadowBlur = 0;
      g.beginPath();
      g.arc(p[0], p[1], (hd.round ? 6 : 7) * weight + (on ? 2 : 0), 0, 2 * Math.PI);
      g.fillStyle = hd.round ? `rgba(255,232,180,${on ? 1 : alpha})` : `rgba(${HANDLE_RGB},${on ? 1 : alpha})`;
      g.fill();
      g.lineWidth = 1.5 * weight;
      g.strokeStyle = `rgba(0,0,0,${on ? 0.8 : 0.6 * alpha})`;
      g.stroke();
    };
    if (hovered && !(selected && "t" in hovered && same2(hovered.t, selected))) {
      if ("t" in hovered) {
        const a = preselectAlpha(performance.now());
        const swell = (a - 0.55) / 0.45;
        const s = shapeOf(hovered.t);
        outline(s, a, 1.5 * (1 + 2 * swell));
        for (const hd of s.handles) dot2(hd, a, 0.8 * (1 + 0.7 * swell), !!hovered.h && sameGrip(hd, hovered.h));
      } else {
        const a = preselectAlpha(performance.now());
        bankOutline(hovered.bank, a, 3 * (1 + 2 * ((a - 0.55) / 0.45)));
      }
    }
    if (selectedBank >= 0) {
      bankOutline(selectedBank, 0.9, 3);
    }
    const shown = selected ?? preview;
    if (shown) {
      const s = shapeOf(shown);
      outline(s, 0.9, 2);
      for (const hd of s.handles)
        dot2(hd, 0.95, 1, !!hovered && "t" in hovered && !!hovered.h && same2(hovered.t, shown) && sameGrip(hd, hovered.h));
    }
  }
  var banksBox = el("div");
  var banksBlock = block("Banks", banksBox);
  basinPage.append(banksBlock);
  var banksKey = "";
  var bankSyncs = [];
  function banksView(show3 = -1) {
    const b = basinNow();
    selectedBank = b && show3 < b.segments.length ? show3 : -1;
    banksBlock.hidden = !b || !!b.channels || !!b.bowl;
    if (!b || b.channels || b.bowl) {
      banksKey = "";
      return;
    }
    const key = `${b.name}|${b.segments.length}`;
    if (key === banksKey) {
      for (const sync of bankSyncs) sync();
    } else {
      banksKey = key;
      bankSyncs = [];
      banksBox.replaceChildren(
        ...b.segments.map((_, i) => {
          const g = el("div");
          const now = () => {
            const own = bankLandIn(config.land, b, i);
            return own ? bankOf(own) : { slope: SLOPE.default, roughness: 0, size: ROUGH.size.default };
          };
          bankSyncs.push(
            ...bankSliders(g, now, (v) => {
              setBank(config.land, b, i, v);
              changed(["basin"], { land: true, current: true, reset: true });
            })
          );
          const wrap = el("div");
          wrap.append(row(`Bank ${i + 1}`), g);
          return wrap;
        })
      );
    }
    for (const [i, c] of [...banksBox.children].entries()) c.classList.toggle("on", i === selectedBank);
  }
  refresher(["basin"], () => banksView(selectedBank));
  banksView(-1);
  var pointers = /* @__PURE__ */ new Map();
  var moved = 0;
  var downAt = 0;
  var panMode = false;
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      moved = 0;
      downAt = performance.now();
      panMode = e.button === 2 || e.shiftKey;
    }
    if (pointers.size === 1 && !adding) {
      const g = pickAt(e.clientX, e.clientY);
      if (g && "t" in g && g.h && selected && same2(selected, g.t)) {
        dragging = g.h;
        return;
      }
    }
    if (armed && pointers.size === 1) dragPlace(e);
  });
  function dragPlace(e) {
    if (!armed) return;
    const h = engine.hit(e.clientX, e.clientY);
    if (!h) return;
    const p = placeOf(armed);
    p.distance = round(Math.min(DOMAIN / 2, Math.hypot(h[0], h[1])), 2);
    p.angle = round((Math.atan2(h[1], h[0]) * 180 / Math.PI + 360) % 360, 1);
    touch(armed, true);
    openSync?.();
  }
  canvas.addEventListener("pointermove", (e) => {
    const was = pointers.get(e.pointerId);
    if (!was) {
      if (e.pointerType === "mouse") {
        const h = engine.hit(e.clientX, e.clientY);
        if (adding) {
          if (h) showPreview(h[0], h[1]);
          return;
        }
        const next = pickAt(e.clientX, e.clientY);
        if (!samePick(next, hovered)) hoverSince = performance.now();
        hovered = next;
        canvas.style.cursor = hovered ? "pointer" : "";
      }
      return;
    }
    const dx = e.clientX - was.x;
    const dy = e.clientY - was.y;
    moved += Math.abs(dx) + Math.abs(dy);
    const cam = engine.cam;
    if (dragging && selected && pointers.size === 1) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const h = engine.hit(e.clientX, e.clientY);
      if (h) {
        dragging.drag(h[0], h[1]);
        touch(selected, true);
        openSync?.();
      }
      return;
    }
    if (armed && pointers.size === 1) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragPlace(e);
      return;
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const o = pointers.get(e.pointerId);
      const other = a === o ? b : a;
      const before = Math.hypot(o.x - other.x, o.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 0 && after > 0) cam.dist = clamp(cam.dist * (before / after), 3, 60);
      pan(dx / 2, dy / 2);
    } else if (panMode) pan(dx, dy);
    else {
      cam.yaw += dx * 0.4;
      cam.pitch = clamp(cam.pitch + dy * 0.3, 6, 88);
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  function pan(dx, dy) {
    const cam = engine.cam;
    const k = cam.dist / canvas.clientHeight * 1.2;
    const yaw = cam.yaw * Math.PI / 180;
    cam.target = [
      clamp(cam.target[0] - (Math.cos(yaw) * dx - Math.sin(yaw) * dy) * k, 0, 20),
      clamp(cam.target[1] + (Math.sin(yaw) * dx + Math.cos(yaw) * dy) * k, 0, 20),
      cam.target[2]
    ];
  }
  var up = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (dragging) {
      dragging = null;
      return;
    }
    if (armed) {
      armed = null;
      return;
    }
    if (e.type === "pointerup" && pointers.size === 0 && moved < 8 && performance.now() - downAt < 500) {
      const h = engine.hit(e.clientX, e.clientY);
      if (h) {
        if (adding) place3(h[0], h[1]);
        else {
          const p = pickAt(e.clientX, e.clientY);
          if (p) openPick(p);
          else if (selected || selectedBank >= 0) {
            select(null);
            shell.up();
          }
        }
      } else if (adding) note("that click did not reach the water, so nothing was placed: click on the water");
    }
  };
  canvas.addEventListener("pointerleave", () => hovered = null);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      engine.cam.dist = clamp(engine.cam.dist * Math.exp(e.deltaY * 15e-4), 3, 60);
    },
    { passive: false }
  );
  var strip = createTimeStrip({
    time: () => config.time,
    set: (h) => {
      config = { ...config, time: h };
      changed(["time", "sky"]);
    },
    day: () => dayNumber(config.date) ?? 0,
    setDay: (d) => {
      config = { ...config, date: isoOf(d) };
      changed(["time", "sky"]);
    },
    lat: () => config.lat,
    journey: () => 0,
    setJourney: () => {
    }
  });
  var REACH = 3;
  var fovOf = (dist) => 2 * Math.atan(REACH / dist) * 180 / Math.PI;
  var distOf = (fov) => REACH / Math.tan(fov * Math.PI / 360);
  var compass = createCompass({
    yaw: () => engine.cam.yaw,
    turn: (d) => engine.cam.yaw = d,
    marks: () => {
      const h = heaven(config.date, config.time, config.lat);
      return [
        { kind: "sun", bearing: h.sun.bearing, elevation: h.sun.elevation * 180 / Math.PI },
        { kind: "moon", bearing: h.moon.bearing, elevation: h.moon.elevation * 180 / Math.PI }
      ];
    }
  });
  var stopGlide = () => {
  };
  var tilt = createTilt({
    pitch: () => -engine.cam.pitch,
    fov: () => fovOf(engine.cam.dist),
    range: () => [fovOf(60), fovOf(3)],
    hour: () => config.time,
    set: (pitch, fov) => {
      engine.cam.pitch = clamp(-pitch, 6, 88);
      engine.cam.dist = clamp(distOf(fov), 3, 60);
    },
    points: () => [],
    glideTo: (fov) => {
      stopGlide();
      const from = engine.cam.dist;
      const to = clamp(distOf(fov), 3, 60);
      stopGlide = tween(400, easeOutCubic, (e) => engine.cam.dist = e === 1 ? to : from + (to - from) * e);
    }
  });
  var PERSON_KEY = "water.person";
  var personOn = true;
  try {
    personOn = localStorage.getItem(PERSON_KEY) !== "off";
  } catch (e) {
    note(`the saved choice of the scale figure could not be read, so it is on: ${e}`);
  }
  engine.person(personOn);
  var personChip = chip("", () => {
    personOn = !personOn;
    engine.person(personOn);
    showPerson();
    try {
      localStorage.setItem(PERSON_KEY, personOn ? "on" : "off");
    } catch (e) {
      note(`the choice of the scale figure could not be saved: ${e}`);
    }
  });
  function showPerson() {
    personChip.textContent = personOn ? "On" : "Off";
    lit(personChip, personOn);
  }
  showPerson();
  shell.finish({
    intro: [
      para(
        "Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms arise, transform and dissolve."
      ),
      para("This page is its water lab."),
      row("Person", personChip),
      para("A blue person, 1.75 m tall, stands on the shore as a reference for size.")
    ],
    licence: [
      para("Phylomorph is offered under the Peer Production License."),
      para("The wave field follows iWave (Tessendorf, 2004), written from the paper.")
    ],
    debug: block(
      "Debug",
      row("Report", shell.copyBtn),
      para("Copies the build, the device, the config and its messages to the clipboard.")
    )
  });
  refreshAll();
  changed([], { land: true, current: true, reset: true });
  var win = window;
  win["__messages"] = log;
  win["__ready"] = "ready";
  win["__cam"] = engine.cam;
  win["__clock"] = (T) => engine.clockTo(T);
  win["__waiting"] = () => [];
  var paused = false;
  win["__pause"] = (p) => paused = p;
  var frame = () => {
    requestAnimationFrame(frame);
    if (paused) return;
    try {
      engine.step();
      engine.draw(lookNow());
      drawSelection();
      compass.update();
      strip.update();
      tilt.update();
    } catch (e) {
      problem(`a frame failed: ${e instanceof Error ? e.message : String(e)}`, e instanceof Error ? e.stack : void 0);
    }
  };
  requestAnimationFrame(frame);
})();
