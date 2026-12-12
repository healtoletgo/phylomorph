"use strict";
(() => {
  // src/phylomorph/terrain/language.ts
  var num = (n, label, def, min, max, step2, polar) => ({ kind: "num", n, label, def, min, max, step: step2, ...polar ? { polar } : {} });
  var metres = (n, label, def, min, max, step2, polar) => ({ ...num(n, label, def, min, max, step2, polar), length: true });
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
        num("falloff", "falloff", 1, 0.05, 1, 0.01)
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
      by: "ours, after Génevaux et al.",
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

  // src/phylomorph/studies/water-experiments.ts
  var P = (id, label, min, max, value, step2 = 0.01) => ({
    id,
    label,
    min,
    max,
    step: step2,
    value
  });
  var river = (speed, extra = {}) => ({
    kind: "stream",
    x: 30,
    y: 10,
    width: 19,
    speed,
    ...extra
  });
  var EXPERIMENTS = [
    {
      id: "glide",
      label: "Glide",
      note: "smooth, fast, quiet water with a slow bend",
      params: [P("speed", "speed m/s", 0.2, 3, 1.3), P("bend", "bend m", 0, 4, 1.8)],
      build: (p) => ({
        features: [
          river(p["speed"] ?? 1.3, { bend: p["bend"] ?? 1.8, bendLength: 50 }),
          { kind: "wave", x: 30, y: 10, length: 17, height: 0.05, speed: 1, radius: 40 }
        ]
      })
    },
    {
      id: "standing",
      label: "Standing wave",
      note: "water runs through crests that stay put",
      params: [
        P("height", "height m", 0.05, 0.6, 0.32),
        P("length", "length m", 2.5, 9, 5.2),
        P("speed", "speed m/s", 0.5, 3, 1.7)
      ],
      build: (p) => ({
        features: [
          river(p["speed"] ?? 1.7),
          {
            kind: "group",
            x: 20,
            y: 10,
            with: [
              {
                kind: "wave",
                direction: 17,
                length: p["length"] ?? 5.2,
                height: p["height"] ?? 0.32,
                speed: 0,
                radius: 8,
                width: 12
              },
              {
                kind: "wave",
                direction: -17,
                length: p["length"] ?? 5.2,
                height: p["height"] ?? 0.32,
                speed: 0,
                radius: 8,
                width: 12
              }
            ]
          }
        ]
      })
    },
    {
      id: "whirlpool",
      label: "Whirlpool",
      note: "a funnel that stays still while its water turns",
      params: [
        P("circulation", "circulation m2/s", 2, 30, 16),
        P("radius", "radius m", 0.8, 4, 2),
        P("rate", "drain m2/s", -8, 2, -3),
        P("depth", "dip m", 0.1, 1, 0.55)
      ],
      build: (p) => ({
        features: [
          river(0.7),
          {
            kind: "vortex",
            x: 20,
            y: 10,
            radius: p["radius"] ?? 2,
            circulation: p["circulation"] ?? 16,
            rate: p["rate"] ?? -3,
            height: -(p["depth"] ?? 0.55)
          }
        ]
      })
    },
    {
      id: "boil",
      label: "Upwelling boil",
      note: "water wells up from below, spreads and drifts downstream; it comes again",
      params: [
        P("rate", "rate m2/s", 1, 12, 6),
        P("height", "height m", 0.05, 0.6, 0.3),
        P("period", "period s", 4, 16, 10),
        P("radius", "radius m", 0.8, 4, 2.2)
      ],
      build: (p) => ({
        features: [
          river(0.9),
          {
            kind: "vortex",
            x: 16,
            y: 10,
            radius: p["radius"] ?? 2.2,
            circulation: 0,
            rate: p["rate"] ?? 6,
            height: p["height"] ?? 0.3,
            pulse: {
              period: p["period"] ?? 10,
              in: (p["period"] ?? 10) * 0.25,
              hold: (p["period"] ?? 10) * 0.2,
              out: (p["period"] ?? 10) * 0.4
            },
            drift: true,
            repeat: { count: 3, spacing: 0 }
          }
        ]
      })
    },
    {
      id: "seam",
      label: "Two currents",
      note: "a fast current beside a slow one: a shear seam, eddies rolling along it",
      params: [
        P("fast", "fast m/s", 1, 4, 2.4),
        P("slow", "slow m/s", 0, 1.5, 0.35),
        P("circulation", "eddies m2/s", 0, 12, 5),
        P("count", "eddies", 1, 5, 4, 1)
      ],
      build: (p) => ({
        features: [
          { kind: "stream", x: 30, y: 5.6, width: 11.2, speed: p["fast"] ?? 2.4 },
          { kind: "stream", x: 30, y: 14.6, width: 9.6, speed: p["slow"] ?? 0.35 },
          {
            kind: "vortex",
            x: 6,
            y: 10.1,
            radius: 1.6,
            circulation: p["circulation"] ?? 5,
            height: -0.1,
            drift: true,
            repeat: { count: Math.round(p["count"] ?? 4), spacing: 60 / Math.round(p["count"] ?? 4) }
          }
        ]
      })
    },
    {
      id: "train",
      label: "Wave train",
      note: "long glassy swells, crossing a little",
      params: [
        P("length", "length m", 4, 14, 8),
        P("height", "height m", 0.05, 0.7, 0.4),
        P("speed", "speed m/s", -3, 4, 2.2)
      ],
      build: (p) => ({
        features: [
          river(0.8),
          {
            kind: "wave",
            x: 30,
            y: 10,
            direction: 6,
            length: p["length"] ?? 8,
            height: p["height"] ?? 0.4,
            speed: p["speed"] ?? 2.2,
            radius: 38,
            width: 40
          },
          {
            kind: "wave",
            x: 30,
            y: 10,
            direction: -24,
            length: (p["length"] ?? 8) * 1.5,
            height: (p["height"] ?? 0.4) * 0.5,
            speed: (p["speed"] ?? 2.2) * 0.8,
            radius: 38,
            width: 40
          }
        ]
      })
    },
    {
      id: "chute",
      label: "Chute",
      note: "the surface falls away and the water accelerates, smooth as glass; a tongue pointing downstream",
      params: [P("drop", "drop m", 0.1, 1.2, 0.7), P("width", "width m", 1.5, 8, 4.5), P("vee", "V opening", 0, 1, 0.45)],
      build: (p) => ({
        features: [
          river(1),
          {
            kind: "ramp",
            x: 17,
            y: 10,
            direction: 0,
            height: -(p["drop"] ?? 0.7),
            width: p["width"] ?? 4.5,
            vee: p["vee"] ?? 0.45,
            span: 9,
            length: 22
          }
        ]
      })
    },
    {
      id: "ribbons",
      label: "Ribbons",
      note: "a rock sheds vortices; the turbulence is stretched into long ribbons and carried away",
      params: [
        P("circulation", "circulation m2/s", 1, 12, 6),
        P("period", "period s", 4, 14, 8),
        P("speed", "speed m/s", 0.8, 3, 1.8)
      ],
      build: (p) => ({
        features: [
          river(p["speed"] ?? 1.8),
          {
            kind: "group",
            x: 15.6,
            y: 10.5,
            repeat: { count: 3, spacing: 0 },
            pulse: { period: p["period"] ?? 8, in: 1.5, hold: (p["period"] ?? 8) * 0.3, out: (p["period"] ?? 8) * 0.4 },
            drift: true,
            with: [
              { kind: "vortex", y: -1, radius: 0.9, circulation: p["circulation"] ?? 6, height: -0.12 },
              { kind: "vortex", y: 1, radius: 0.9, circulation: -(p["circulation"] ?? 6), height: -0.12 }
            ]
          },
          // the rock's pillow: water piles against its upstream face
          { kind: "ramp", x: 12.2, y: 10.5, direction: 0, height: 0.12, width: 0.9, span: 1.6, length: 3 }
        ]
      })
    },
    {
      id: "transition",
      label: "Smooth to disturbed",
      note: "glide, into a chute, into a hydraulic jump, into a wave train",
      params: [
        P("drop", "drop m", 0.1, 1, 0.5),
        P("jump", "jump m", 0.1, 0.9, 0.5),
        P("height", "waves m", 0.05, 0.6, 0.3)
      ],
      build: (p) => ({
        features: [
          river(1.3),
          {
            kind: "ramp",
            x: 14,
            y: 10,
            direction: 0,
            height: -(p["drop"] ?? 0.5),
            width: 5,
            vee: 0.35,
            span: 9,
            length: 12
          },
          {
            kind: "ramp",
            x: 29,
            y: 10,
            direction: 0,
            height: p["jump"] ?? 0.5,
            width: 0.7,
            vee: -0.25,
            span: 9.5,
            length: 22
          },
          {
            kind: "wave",
            x: 50,
            y: 10,
            direction: 4,
            length: 6,
            height: p["height"] ?? 0.3,
            speed: 1.4,
            radius: 11,
            width: 40
          }
        ]
      })
    }
  ];

  // src/phylomorph/terrain/cells.glsl
  var cells_default = "// cells.glsl: our own, from Worley's cellular noise (1996) and Quilez's smooth Voronoi article. One feature point per lattice cell, moved by `jitter`.\n// Uniforms uV (the op's order): mode (0 F1, 1 F2-F1, 2 smooth, 3 peak, 4 blocks), scale (cell size, m; the grid is land-centred), jitter (0 a plain grid .. 1 free), sharpness (0..1), branching (not read), height (m), octaves, gain (each octave's height relative to the one below). uSeed shifts the points.\n// F1 (distance to the nearest point) makes basins ringed by ridges; F2-F1 is 0 on the border between two cells, so its inverse gives sharp ridgelines\n// with a little height per cell; smooth blends each cell's own random height with weights exp(-k d^2), which gives flat plateaus and soft cliffs.\nvec2 chash2(vec2 c, float seed) {\n  uvec2 q = uvec2(ivec2(c) + 4096) * uvec2(1597334677u, 3812015801u) ^ uvec2(uint(seed * 7.0 + 3.0) * 2654435761u, 374761393u);\n  q = (q.x ^ q.y) * uvec2(1103515245u, 134775813u) ^ q.yx;\n  q = (q ^ (q >> 15)) * uvec2(2246822519u, 3266489917u);\n  q ^= q >> 13;\n  return vec2(q) / 4294967296.0;\n}\n// blocks: each cell a flat face with its own height and tilt; sharpness rounds the edge (0 wide and soft, 1 sharp); a crack where F2-F1 is near 0 (granite and gneiss, weathered blocks).\n// One octave, in cell units (p already holds the seed's and the octave's shift); the result is about -1..1 of the height.\nfloat cellsOne(vec2 p, float mode, float jit, float sharp, float fp) {\n  vec2 ip = floor(p), f = p - ip;\n  float f1 = 8.0, f2 = 8.0, hc = 0.0, num = 0.0, den = 0.0;\n  vec2 oc = vec2(0.0), tc = vec2(0.5), oc2 = vec2(0.0), tc2 = vec2(0.5), ot = vec2(0.5);\n  float hc2 = 0.0;\n  float k = mix(6.0, 80.0, sharp);\n  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {\n    vec2 g = vec2(float(i), float(j)), h = chash2(ip + g, uSeed);\n    vec2 o = g + 0.5 + jit * (h - 0.5);\n    float d = length(o - f), cellH = chash2(ip + g + 91.0, uSeed + 3.0).x;\n    if (mode > 3.5) ot = chash2(ip + g + 53.0, uSeed + 7.0);\n    if (d < f1) { f2 = f1; hc2 = hc; oc2 = oc; tc2 = tc; f1 = d; hc = cellH; oc = o; tc = ot; } else if (d < f2) { f2 = d; hc2 = cellH; oc2 = o; tc2 = ot; }\n    float w = exp(-k * d * d);\n    num += w * cellH; den += w;\n  }\n  float r;\n  if (mode < 0.5) r = pow(clamp(f1 / 0.8, 0.0, 1.5), mix(2.2, 0.6, sharp));\n  else if (mode < 1.5) { float w = mix(0.5, 0.06, sharp); r = pow(1.0 - clamp((f2 - f1) / w, 0.0, 1.0), 1.0 + sharp) + 0.3 * hc; }\n  else if (mode < 2.5) r = num / max(den, 1e-6);\n  else if (mode < 3.5) r = max(1.0 - f1 / 0.75, 0.0) * (0.3 + 0.7 * hc); // peak: one cone per cell, a random height each\n  else {\n    // a plane per cell; across a border the two planes meet at their midpoint, over at least two footprints (fp, in cell units), so the step is resolved, not aliased on the sample grid\n    // the edge rounds only in a band near the border (F2-F1 small), the band narrower as sharpness grows; one even groove (0.08 cell wide, 0.12 of the height deep, neither under two footprints) along every border\n    float d = f2 - f1, band = mix(0.35, 0.06, sharp), w = max(band, 2.0 * fp), gw = max(0.08, 2.0 * fp);\n    float p1 = (hc - 0.5) + dot((tc - 0.5) * 0.8, f - oc), p2 = (hc2 - 0.5) + dot((tc2 - 0.5) * 0.8, f - oc2);\n    float round_ = 1.0 - smoothstep(0.0, band, d), groove = 1.0 - smoothstep(0.0, gw, d);\n    r = mix(p2, p1, 0.5 + 0.5 * smoothstep(0.0, w, d)) - 0.1 * round_ * round_ - 0.12 * groove;\n  }\n  return r;\n}\n// The octaves a sample `fine` metres wide shows (an octave whole: at least two footprints across) and one `coarse` metres wide did not; coarse <= 0: every octave the fine one shows.\n// The first octave is the plain land (one octave: what cells always was). Octaves left out for being finer go nowhere yet.\n// Octaves left out are not lost: cellsRelief(fine) is their slope variance (the relief), set in gR.\nfloat cellsRelief(float fine) {\n  float scale = uV[1], gain = uV[7];\n  int oct = int(uV[6]);\n  float v = 0.0, a = uV[5];\n  for (int o = 0; o < 8; o++) {\n    if (o >= oct) break;\n    float size = scale / exp2(float(o));\n    if (resolved(size, fine) < 1.0) { float s = RELIEF_K * a / size; v += s * s; }\n    a *= gain;\n  }\n  return v;\n}\nfloat cellsOctaves(vec2 uv, float fine, float coarse) {\n  float mode = uV[0], scale = uV[1], jit = uV[2], sharp = uV[3], gain = uV[7];\n  int oct = int(uV[6]);\n  float sum = 0.0, amp = 1.0;\n  for (int o = 0; o < 8; o++) {\n    if (o >= oct) break;\n    float size = scale / exp2(float(o));\n    if (resolved(size, fine) < 1.0) break;\n    vec2 sh = vec2(uSeed * 13.7, uSeed * 5.3) + float(o) * vec2(31.7, 17.3);\n    if ((coarse <= 0.0 || resolved(size, coarse) < 1.0) && gMax > 0) {\n      gMax--;\n      sum += amp * cellsOne(uv / size + sh, mode, jit, sharp, fine / size);\n    } else if (mode > 3.5 && coarse > 0.0 && gUp.z > 0.0 && size < 64.0 * coarse && gMax > 0) {\n      // blocks have edges and grooves far finer than the cell, and the level above holds this octave smoothed by its interpolation: add the exact function less that interpolation\n      // (the exact function at the level above's texel centres round the sample, blended by the weights that level is read with), so this level carries the edges it can show\n      gMax--;\n      vec2 t = (uv - gUp.xy) / gUp.z * gUp.w + 0.5 * gUp.w - 0.5, b = floor(t);\n      vec4 wx = crWeights(t.x - b.x), wy = crWeights(t.y - b.y);\n      float interp = 0.0;\n      for (int j = 0; j < 4; j++) for (int k = 0; k < 4; k++) {\n        vec2 c = clamp(b + vec2(float(k - 1), float(j - 1)), 0.0, gUp.w - 1.0);\n        vec2 at = gUp.xy + (c + 0.5 - 0.5 * gUp.w) * (gUp.z / gUp.w);\n        interp += wx[k] * wy[j] * cellsOne(at / size + sh, mode, jit, sharp, fine / size);\n      }\n      sum += amp * (cellsOne(uv / size + sh, mode, jit, sharp, fine / size) - interp);\n    }\n    amp *= gain;\n  }\n  gR = cellsRelief(fine);\n  return sum * uV[5]; // metres: uV[5] is height\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  fragColor = vec4(cellsOctaves((fragCoord / iResolution.xy / uSize - 0.5 + 0.5 * uOff) * 2.0, footprint, 0.0), 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/cone.glsl
  var cone_default = "// cone.glsl: our own. A cone of land: `height` (m) at its centre, falling straight to 0 at `radius`. The centre is `distance` from the middle of the land (0..1, in L, the land's radius) at `angle`\n// (degrees, 0 along +x, increasing toward +z); radius is in L. Uniforms uV: distance, angle, radius, height.\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));\n  fragColor = vec4(max(1.0 - length(p - c) / uV[2], 0.0) * uV[3], 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/flat.glsl
  var flat_default = "// flat.glsl: our own. A plain level land, tilted by `slope` (degrees) to rise toward `angle` (degrees, 0 along +x, increasing toward +z) from the middle. Uniforms uV: level, slope, angle.\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  fragColor = vec4(uV[0] + tan(radians(uV[1])) * dot(p, vec2(cos(radians(uV[2])), sin(radians(uV[2])))), 0.0, 0.0, 1.0);\n}\n";

  // src/phylomorph/terrain/island.glsl
  var island_default = "// island.glsl: our own. A round plateau that falls smoothly to 0 toward its edge. Put like a cone: `distance` (in L) from the middle at `angle` (degrees); radius is where it reaches 0\n// (in L); falloff is how much of that radius the fall takes. Uniforms uV: distance, angle, radius, falloff, height (m).\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));\n  fragColor = vec4(1.0 - smoothstep(uV[2] * (1.0 - uV[3]), uV[2], length(p - c)) * uV[4], 0.0, 0.0, 1.0);\n}\n";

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

  // src/phylomorph/terrain/noise.glsl
  var noise_default = "// noise.glsl: our own. One parameterised height noise for the page's `noise` op. Uniforms (uV, in the op's order): type (0 value, 1 gradient),\n// scale (size of the first feature, in L: the land's radius), octaves, gain (each octave's height relative to the one below: roughness), ridge (0 rounded .. 1 sharp\n// crests: a blend of the plain noise and 1-|noise|, squared), damping (Elevated's slope damping: an octave is divided by 1 + damping * |slope\n// below|^2), warp (domain warp), peaks (Musgrave's detail on peaks: an octave is weighted by the ridge below it). uSeed shifts the hash.\nuint nhash(int ix, int iy, int seed) {\n  uint h = uint(ix) * 374761393u ^ uint(iy) * 668265263u ^ uint(seed + 1) * 1442695041u;\n  h = (h ^ (h >> 13)) * 1274126177u;\n  return h ^ (h >> 16);\n}\nvec2 ngrad(int cx, int cy, int seed) {\n  float a = float(nhash(cx, cy, seed)) / 4294967296.0 * 6.283185307;\n  return vec2(cos(a), sin(a));\n}\nfloat nval(int cx, int cy, int seed) { return float(nhash(cx, cy, seed)) / 4294967296.0 * 2.0 - 1.0; }\n// (value, d/dx, d/dy) of the noise at p; the value runs about -1..1\nvec3 noiseD(vec2 p, int seed, bool grad) {\n  vec2 ip = floor(p), f = p - ip;\n  int ix = int(ip.x), iy = int(ip.y);\n  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);\n  vec2 d = 30.0 * f * f * (f - 1.0) * (f - 1.0);\n  if (!grad) {\n    float a = nval(ix, iy, seed), b = nval(ix + 1, iy, seed), c = nval(ix, iy + 1, seed), e = nval(ix + 1, iy + 1, seed);\n    float k = a - b - c + e;\n    return vec3(a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * k, d.x * ((b - a) + k * u.y), d.y * ((c - a) + k * u.x));\n  }\n  vec2 ga = ngrad(ix, iy, seed), gb = ngrad(ix + 1, iy, seed), gc = ngrad(ix, iy + 1, seed), gd = ngrad(ix + 1, iy + 1, seed);\n  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));\n  float k = va - vb - vc + vd;\n  const float S = 1.41;\n  return S * vec3(\n    va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,\n    ga.x + u.x * (gb.x - ga.x) + u.y * (gc.x - ga.x) + u.x * u.y * (ga.x - gb.x - gc.x + gd.x) + d.x * (u.y * k + vb - va),\n    ga.y + u.x * (gb.y - ga.y) + u.y * (gc.y - ga.y) + u.x * u.y * (ga.y - gb.y - gc.y + gd.y) + d.y * (u.x * k + vc - va));\n}\nvec2 nrot(vec2 p) { return vec2(2.0 * (0.8 * p.x - 0.6 * p.y), 2.0 * (0.6 * p.x + 0.8 * p.y)); }\n\n// relief: the slope variance of the octaves a sample `fine` metres wide leaves out (those not whole at it), in closed form: octave o is a wave of height amp * gain^o every scale / 2^o metres,\n// so its slope is about RELIEF_K * height / size, and the variances add (the loop stops being noise: a few multiply-adds)\nfloat noiseRelief(float fine) {\n  int oct = int(uV[2]);\n  float v = 0.0, a = uV[8];\n  for (int o = 0; o < 10; o++) {\n    if (o >= oct) break;\n    float size = uV[1] / exp2(float(o));\n    if (resolved(size, fine) < 1.0) { float s = RELIEF_K * a / size; v += s * s; }\n    a *= uV[3];\n  }\n  return v;\n}\n// The octaves of the noise a sample `fine` metres wide shows (whole: at least two footprints across) and a sample `coarse` metres wide did not; coarse <= 0: every octave the fine one shows\n// (that is the land at a level: noiseLand). The octaves below the band are stepped over, and evaluated only where the next octave reads their slope or ridge (damping, peaks).\nfloat noiseOctaves(vec2 uv, float fine, float coarse) {\n  bool grad = uV[0] > 0.5;\n  int oct = int(uV[2]);\n  float scale = uV[1], gain = uV[3], ridge = uV[4], damping = uV[5], warp = uV[6], peaks = uV[7];\n  int sd = int(uSeed) * 10;\n  vec2 p = uv / scale + vec2(uSeed * 17.31, uSeed * 9.17);\n  if (warp > 0.0) p += warp * 1.2 * vec2(noiseD(p * 0.6 + 3.1, 97, true).x, noiseD(p * 0.6 - 5.7, 98, true).x);\n  float sum = 0.0, amp = 1.0, wt = 1.0;\n  vec2 s = vec2(0.0);\n  for (int o = 0; o < 10; o++) {\n    if (o >= oct) break;\n    float size = scale / exp2(float(o));\n    if (resolved(size, fine) < 1.0) break; // an octave not whole at this footprint (finer than two of them) is left out, not aliased\n    bool shown = coarse <= 0.0 || resolved(size, coarse) < 1.0;\n    if (shown) { if (gMax <= 0) shown = false; else gMax--; } // a fragment adds at most gMax octaves\n    if (shown || damping > 0.0 || peaks > 0.0) {\n      vec3 n = noiseD(p, sd + o, grad);\n      s += n.yz;\n      float r = 1.0 - abs(n.x);\n      r *= r;\n      if (shown) sum += mix(n.x, r, ridge) * amp * mix(1.0, wt, peaks) / (1.0 + damping * dot(s, s));\n      wt = clamp(r * 2.0, 0.0, 1.0);\n    }\n    amp *= gain;\n    p = nrot(p);\n  }\n  gR = noiseRelief(fine);\n  return sum;\n}\nfloat noiseLand(vec2 uv) { return noiseOctaves(uv, footprint, 0.0); }\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  fragColor = vec4(noiseLand((fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff) * uV[8], 0.0, 0.0, 1.0); // metres: uV[8] is the first octave's height; // land-centred, in L\n}\n";

  // src/phylomorph/terrain/path.glsl
  var path_default = "// path.glsl: our own. A path of land: `height` (m) along a smooth curve through the placed points, falling (smoothly) to 0 at `radius` (m) from it. The curve is centripetal Catmull-Rom through every point;\n// the fall takes `falloff` of the radius, as an island's (1: all of it; less: a flat top, then the fall). It wanders sideways by `amplitude` (m), in bends `scale` (m) long, weighted to 0 at every\n// point and largest midway between them. Uniforms uV, in params order: the number of points, radius, scale, amplitude, height, falloff; the seed at 10; the points (x, z in m) from 16 on, two each (up to 8: the array is 32 long). A found course (uV[11] = 1) is a polyline of up to 64 points (the array 144 long), straight between them.\nvec2 pathPoint(int i) { return vec2(uV[16 + 2 * i], uV[17 + 2 * i]); }\n// the curve between p1 and p2 at u (0..1), its neighbours p0 and p3 (Barry and Goldman's form of the centripetal spline)\nvec2 pathCurve(vec2 p0, vec2 p1, vec2 p2, vec2 p3, float u) {\n  float t1 = sqrt(max(length(p1 - p0), 1e-3)), t2 = t1 + sqrt(max(length(p2 - p1), 1e-3)), t3 = t2 + sqrt(max(length(p3 - p2), 1e-3));\n  float t = mix(t1, t2, u);\n  vec2 a1 = mix(p0, p1, (t - 0.0) / t1), a2 = mix(p1, p2, (t - t1) / (t2 - t1)), a3 = mix(p2, p3, (t - t2) / (t3 - t2));\n  vec2 b1 = mix(a1, a2, (t - 0.0) / t2), b2 = mix(a2, a3, (t - t1) / (t3 - t1));\n  return mix(b1, b2, (t - t1) / (t2 - t1));\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff;\n  int n = int(uV[0]);\n  if (uV[11] > 0.5) {\n    // a found course (uV[11] set): the points are its polyline, straight between them\n    float bestL = 1e9;\n    vec2 pv = pathPoint(0);\n    for (int i = 1; i < 64; i++) {\n      if (i >= n) break;\n      vec2 c = pathPoint(i), d = c - pv, q = p - pv;\n      bestL = min(bestL, length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)));\n      pv = c;\n    }\n    fragColor = vec4((1.0 - smoothstep(uV[1] * (1.0 - uV[5]), uV[1], bestL)) * uV[4], 0.0, 0.0, 1.0);\n    return;\n  }\n  float best = 1e9, along = 0.0;\n  vec2 prev = pathPoint(0);\n  for (int i = 0; i < 7; i++) {\n    if (i >= n - 1) break;\n    vec2 p1 = pathPoint(i), p2 = pathPoint(i + 1);\n    vec2 p0 = i > 0 ? pathPoint(i - 1) : 2.0 * p1 - p2, p3 = i + 2 < n ? pathPoint(i + 2) : 2.0 * p2 - p1;\n    float chord = length(p2 - p1);\n    for (int j = 1; j <= 10; j++) {\n      float u = float(j) / float(10);\n      vec2 c = pathCurve(p0, p1, p2, p3, u), tg = pathCurve(p0, p1, p2, p3, min(u + 0.02, 1.0)) - pathCurve(p0, p1, p2, p3, max(u - 0.02, 0.0));\n      vec2 nrm = normalize(vec2(-tg.y, tg.x) + vec2(1e-6, 0.0));\n      float w = sin(3.14159265 * u), s = (along + u * chord) / max(uV[2], 1.0);\n      c += nrm * uV[3] * w * (2.0 * vnoiseM(vec2(s, uSeed * 13.0)) - 1.0);\n      vec2 d = c - prev, q = p - prev;\n      best = min(best, length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-6), 0.0, 1.0)));\n      prev = c;\n    }\n    along += chord;\n  }\n  fragColor = vec4((1.0 - smoothstep(uV[1] * (1.0 - uV[5]), uV[1], best)) * uV[4], 0.0, 0.0, 1.0);\n}\n";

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
    const place2 = (n, whole) => {
      const v = kid && valueAt(kid, n);
      return isRange(v) ? [v[0], v[1]] : typeof v === "number" ? [v, v] : whole;
    };
    const [d0, d1] = place2("distance", [0, 40 * cs]);
    const [a0, a1] = place2("angle", [0, 360]);
    const span = a1 >= a0 ? a1 - a0 : a1 + 360 - a0;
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
        if (span < 360 && ((Math.atan2(z, x) * 180 / Math.PI - a0) % 360 + 360) % 360 > span) continue;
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
          const list = grid.get(g) ?? [];
          grid.set(g, list);
          list.push(pts.length);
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

  // src/phylomorph/terrain/land.ts
  var MAX_COPIES_READ = 4096;
  var MAX_POINTS = 8;
  var MAT_PRELUDE = `vec3 gMat = vec3(0.0); vec2 gMP = vec2(1e30);
`;
  var usesMaterial = (land) => land.some((st) => !st.off && (st.material !== void 0 || (st.with ?? []).some(usesMaterial)));
  var SOURCES = { cells: cells_default, cone: cone_default, flat: flat_default, island: island_default, noise: noise_default, path: path_default };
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
    let out = text;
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
  var ball = (name, src, up, r) => `float ${name}(vec2 xz) {
  float R = ${r} / footprint;
  if (R < 0.5) return TH_${src}(xz); // narrower than half a footprint: the identity
  R = max(R, 1.0); float stride = max(1.0, floor(R / 12.0 + 0.5)); float best = ${up ? "-1e9" : "1e9"};
  for (int j = -12; j <= 12; j++) for (int i = -12; i <= 12; i++) {
    vec2 d = vec2(i, j) * stride; float r2 = dot(d, d); if (r2 > R * R) continue;
    float g = r2 == 0.0 ? 0.0 : (sqrt(R * R - r2) - R) * footprint, h = TH_${src}(xz + d * footprint);
    best = ${up ? "max(best, h + g)" : "min(best, h - g)"}; }
  return best; }
`;
  var definedIn = (text) => [...text.matchAll(/^(?:float|vec[234]|mat[234]|uint|int|bool|void)\s+(\w+)\s*\(/gm)].map((m) => m[1]);
  function compile(land, texel = 1e3 / 1024) {
    const fns = [];
    const uniforms = [];
    const notes = [];
    const marks = [];
    let count = 0;
    let reach = 0;
    let ghash = false;
    let salt = 0;
    let raw2 = false;
    let depth = 0;
    const bandable = /* @__PURE__ */ new Map();
    const tailPieces = [];
    const noises = [];
    const scatters = [];
    const note2 = (s) => {
      if (!notes.includes(s)) notes.push(s);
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
      const v = new Array(
        route ? 2 * MAX_ROUTE + 16 : op?.group === "source" && st.op === "path" ? 2 * MAX_POINTS + 16 : 16
      ).fill(0);
      stepParams(st).forEach((q, i) => {
        const x = valueIn(st, q);
        if (q.kind === "points") {
          const given = Array.isArray(x) ? x : [];
          if (!Array.isArray(x)) note2(`${st.op}: ${q.n} is ${JSON.stringify(x)}, not a list of places: used the default`);
          const list = Array.isArray(x) ? given : q.def;
          if (list.length > q.count[1])
            note2(
              `${st.op}: ${q.n} holds ${list.length} places, at most ${q.count[1]} are allowed: only the first ${q.count[1]} are used`
            );
          if (list.length < q.count[0])
            note2(
              `${st.op}: ${q.n} holds ${list.length} place${list.length === 1 ? "" : "s"}, at least ${q.count[0]} are needed: used the default`
            );
          const use = (list.length < q.count[0] ? q.def : list).slice(0, q.count[1]);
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
          const at = q.options.indexOf(String(x));
          if (x !== void 0 && at < 0)
            note2(`${st.op}: ${q.n} is "${String(x)}", not one of ${q.options.join(", ")}: used ${q.options[0]}`);
          v[i] = Math.max(0, at);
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
    const blurred = (src, sigma, metres2) => {
      const k = fns.length;
      fns.push(blur1(`bh_${k}`, src, "vec2(1.0, 0.0)", sigma));
      const id = bake(`bh_${k}`);
      fns.push(blur1(`bv_${k}`, id, "vec2(0.0, 1.0)", sigma));
      reach += 3 * metres2;
      return `bv_${k}`;
    };
    const landFn = (list) => {
      depth++;
      let body = ["float h = 0.0;", ...mat ? ["if (xz == gMP) gMat = vec3(0.0);"] : []];
      let bandNoise = -1;
      let bandOk = true;
      let tailFrom = list.length;
      for (let i = list.length - 1; i >= 0; i--) {
        const x = list[i];
        if (x.off || !opOf(x.op)) continue;
        if ((x.op === "union" || x.op === "replace") && x.how === "sum") tailFrom = i;
        else break;
      }
      const centred = raw2;
      raw2 = false;
      const close = () => {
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
        const id = bake(close());
        body = [`float h = T_${id}(xz);`, ...mat ? [`if (xz == gMP) gMat = TM_${id}(xz);`] : []];
        return id;
      };
      list.forEach((st0, k) => {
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
          fns.push(instance(st.op, Number(n)));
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
            raw2 = true;
            salt = 1;
            const wl = landFn(kids);
            const f12 = fns.length;
            const first = uniforms.splice(ub);
            const all = first.map(([, v]) => [...v]);
            for (let v = 1; v < VARIANTS; v++) {
              count = c0;
              raw2 = true;
              salt = v + 1;
              landFn(kids);
              fns.length = f12;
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
          const pre = close();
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
          const preFn = close();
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
      const name = close();
      if (bandNoise >= 0 && bandOk) bandable.set(name, bandNoise);
      depth--;
      return name;
    };
    const top = landFn(land);
    const last2 = bake(top);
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
      const scs = used.map(
        (x) => `uniform sampler2D sct_${x.n}, scb_${x.n}; uniform vec4 uSc_${x.n}; uniform vec2 uScG_${x.n};`
      );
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
        final: i === last2,
        scatters: used.map((x) => x.n),
        uniforms: m.nuni
      };
    });
    return { passes, uniforms, notes, reach, scatters, scales, fine: finePass(), material: mat };
  }

  // src/phylomorph/studies/water-land.ts
  function makeProgram(gl2, vs, fs, name) {
    const mk = (type, src, kind) => {
      const s = gl2.createShader(type);
      if (!s) throw new Error(`${name}: could not make a ${kind} shader (the graphics context may be lost)`);
      gl2.shaderSource(s, src);
      gl2.compileShader(s);
      if (!gl2.getShaderParameter(s, gl2.COMPILE_STATUS))
        throw new Error(`${name} ${kind} shader did not compile: ${gl2.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl2.createProgram();
    if (!p) throw new Error(`${name}: could not make a program`);
    gl2.attachShader(p, mk(gl2.VERTEX_SHADER, vs, "vertex"));
    gl2.attachShader(p, mk(gl2.FRAGMENT_SHADER, fs, "fragment"));
    gl2.linkProgram(p);
    if (!gl2.getProgramParameter(p, gl2.LINK_STATUS)) throw new Error(`${name} did not link: ${gl2.getProgramInfoLog(p)}`);
    return p;
  }
  var FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  function bedBaker(gl2, size, extent, report) {
    const texture2 = gl2.createTexture();
    const fbo = gl2.createFramebuffer();
    if (!texture2 || !fbo) throw new Error("could not make the bed texture");
    gl2.bindTexture(gl2.TEXTURE_2D, texture2);
    gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA32F, size, size, 0, gl2.RGBA, gl2.FLOAT, null);
    for (const [k, v] of [
      [gl2.TEXTURE_MIN_FILTER, gl2.NEAREST],
      [gl2.TEXTURE_MAG_FILTER, gl2.NEAREST],
      [gl2.TEXTURE_WRAP_S, gl2.CLAMP_TO_EDGE],
      [gl2.TEXTURE_WRAP_T, gl2.CLAMP_TO_EDGE]
    ])
      gl2.texParameteri(gl2.TEXTURE_2D, k, v);
    gl2.bindFramebuffer(gl2.FRAMEBUFFER, fbo);
    gl2.framebufferTexture2D(gl2.FRAMEBUFFER, gl2.COLOR_ATTACHMENT0, gl2.TEXTURE_2D, texture2, 0);
    const st = gl2.checkFramebufferStatus(gl2.FRAMEBUFFER);
    if (st !== gl2.FRAMEBUFFER_COMPLETE)
      throw new Error(`the ${size} x ${size} bed framebuffer is incomplete (0x${st.toString(16)})`);
    const temps = [];
    const grab = (n) => {
      const t = gl2.createTexture();
      const fb = gl2.createFramebuffer();
      if (!t || !fb) throw new Error("could not make a temporary texture");
      gl2.bindTexture(gl2.TEXTURE_2D, t);
      gl2.texImage2D(gl2.TEXTURE_2D, 0, gl2.RGBA32F, n, n, 0, gl2.RGBA, gl2.FLOAT, null);
      gl2.texParameteri(gl2.TEXTURE_2D, gl2.TEXTURE_MIN_FILTER, gl2.NEAREST);
      gl2.texParameteri(gl2.TEXTURE_2D, gl2.TEXTURE_MAG_FILTER, gl2.NEAREST);
      gl2.texParameteri(gl2.TEXTURE_2D, gl2.TEXTURE_WRAP_S, gl2.CLAMP_TO_EDGE);
      gl2.texParameteri(gl2.TEXTURE_2D, gl2.TEXTURE_WRAP_T, gl2.CLAMP_TO_EDGE);
      gl2.bindFramebuffer(gl2.FRAMEBUFFER, fb);
      gl2.framebufferTexture2D(gl2.FRAMEBUFFER, gl2.COLOR_ATTACHMENT0, gl2.TEXTURE_2D, t, 0);
      temps.push({ t, fb });
      return { t, fb };
    };
    const vao2 = gl2.createVertexArray();
    function bake(land) {
      const c = compile(land, extent / size);
      for (const n of c.notes) report(`land: ${n}`);
      if (c.scatters.length)
        throw new Error("the water lab does not bake a scatter (a land of copies); use cones and paths");
      const texel = extent / size;
      const want = Math.ceil(c.reach / texel) + (c.reach > 0 ? 6 : 0);
      const m = Math.min(want, size >> 2);
      if (m < want)
        report(`land: a filter looks ${Math.round(c.reach)} m aside; the lab's margin is ${Math.round(m * texel)} m`);
      const rp = size + 2 * m;
      const extp = texel * rp;
      for (const e of temps.splice(0)) {
        gl2.deleteTexture(e.t);
        gl2.deleteFramebuffer(e.fb);
      }
      const named = c.material;
      const outs = [];
      gl2.bindVertexArray(vao2);
      gl2.disable(gl2.DEPTH_TEST);
      c.passes.forEach((p, i) => {
        const body = `uniform vec2 uOrg; uniform float uExt, uRes; layout(location = 0) out vec4 o;
${p.glsl}
void main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; gXZ = xz; gRelief = 0.0;${named ? " gMP = xz; gMat = vec3(0.0);" : ""} float h = land(xz);${named ? " vec3 m = clamp(gMat, 0.0, 1.0);" : " vec3 m = vec3(0.0);"} ${p.final ? "o = vec4(h, m);" : "o = vec4(h, gRelief, m.x, floor(m.y * 4095.0 + 0.5) * 4096.0 + floor(m.z * 4095.0 + 0.5));"} }`;
        const prog = makeProgram(
          gl2,
          FULL,
          `#version 300 es
precision highp float; precision highp int;
${body}`,
          `land pass ${i}`
        );
        gl2.useProgram(prog);
        for (const [n, v] of c.uniforms.slice(0, p.uniforms)) gl2.uniform1fv(gl2.getUniformLocation(prog, n), v);
        const sz = p.final ? size : rp;
        const e = p.final ? null : grab(rp);
        outs[i] = e ? e.t : null;
        gl2.bindFramebuffer(gl2.FRAMEBUFFER, e ? e.fb : fbo);
        gl2.viewport(0, 0, sz, sz);
        p.reads.forEach((rd, unit) => {
          gl2.activeTexture(gl2.TEXTURE0 + unit);
          gl2.bindTexture(gl2.TEXTURE_2D, outs[rd] ?? null);
          gl2.uniform1i(gl2.getUniformLocation(prog, `t_${rd}`), unit);
        });
        gl2.uniform2f(gl2.getUniformLocation(prog, "uOrg"), 0, 0);
        gl2.uniform1f(gl2.getUniformLocation(prog, "uExt"), p.final ? extent : extp);
        gl2.uniform1f(gl2.getUniformLocation(prog, "uRes"), sz);
        gl2.uniform1f(gl2.getUniformLocation(prog, "footprint"), texel);
        gl2.uniform3f(gl2.getUniformLocation(prog, "uTF"), 0, 0, extp);
        gl2.drawArrays(gl2.TRIANGLES, 0, 3);
        gl2.deleteProgram(prog);
      });
      gl2.activeTexture(gl2.TEXTURE0);
      return { texture: texture2, size, extent, notes: c.notes };
    }
    return { bake, texture: texture2 };
  }

  // src/phylomorph/studies/water-glsl.ts
  var HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float LX = 60.0;
const float LY = 20.0;
const float PI = 3.14159265;
`;
  var VS_FULL = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
  var FS_FIELD = `${HEAD}
uniform sampler2D uFeat;
uniform int uN;
uniform float uTime;
uniform vec2 uSize;
out vec4 o;
float wrapx(float d) { return mod(d + LX * 0.5, LX) - LX * 0.5; }
void main() {
  vec2 p = gl_FragCoord.xy / uSize * vec2(LX, LY);
  float h = 0.0;
  vec2 u = vec2(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= uN) break;
    vec4 t0 = texelFetch(uFeat, ivec2(0, i), 0);
    vec4 t1 = texelFetch(uFeat, ivec2(1, i), 0);
    vec4 t2 = texelFetch(uFeat, ivec2(2, i), 0);
    int kind = int(t0.x + 0.5) - 1;
    vec2 pos = t0.yz;
    float ang = t0.w;
    float env = t2.x;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 perp = vec2(-dir.y, dir.x);
    vec2 d = p - pos;
    d.x = wrapx(d.x);
    if (kind == 0) { // stream: width, speed, bend, bendLength; from, to
      float along = dot(d, dir);
      float k = 2.0 * PI / t1.w;
      float across = dot(d, perp) - t1.z * sin(k * along);
      float slope = t1.z * k * cos(k * along);
      vec2 fd = normalize(dir + perp * slope);
      float w = exp(-pow(across / (0.5 * t1.x), 4.0));
      float ext = smoothstep(t2.y, t2.y + 4.0, p.x) * (1.0 - smoothstep(t2.z - 4.0, t2.z, p.x));
      u += fd * (t1.y * env * w * ext);
    } else if (kind == 1) { // vortex: radius, circulation, rate, height
      float r = length(d);
      float rc = t1.x;
      float f = 1.0 - exp(-r * r / (rc * rc));
      float inv = r > 1e-3 ? 1.0 / (2.0 * PI * r) : 0.0;
      u += (vec2(-d.y, d.x) * (t1.y * env) + d * (t1.z * env)) * (inv * f);
      h += t1.w * env * exp(-pow(r / (1.5 * rc), 2.0));
    } else if (kind == 2) { // wave: length, height, speed; radius, width
      float along = dot(d, dir);
      float across = dot(d, perp);
      float th = 2.0 * PI * (along - t1.z * uTime) / t1.x;
      float prof = 0.82 * (cos(th) + 0.2 * cos(2.0 * th - 0.6));
      float en = exp(-pow(across / max(t2.z, 0.1), 2.0));
      if (t1.w > 0.0) en *= exp(-pow(along / t1.w, 2.0));
      h += t1.y * env * prof * en;
    } else if (kind == 3) { // ramp: width, height, vee, span; length
      vec2 q = vec2(dot(d, dir), dot(d, perp));
      float s = q.x - t1.z * abs(q.y);
      float w = t1.x;
      float H = t1.y * env;
      float span = max(t1.w, 0.5);
      float se = 1.0 - smoothstep(0.7 * span, span, abs(q.y));
      float L = max(t2.y, 1.0);
      h += H * smoothstep(-w, w, s) * exp(-max(s, 0.0) / L) * se;
      if (H > 0.0) {
        float ud = exp(-max(s, 0.0) / (0.5 * L)) * smoothstep(0.0, 1.5 + w, s);
        h += H * 0.38 * ud * sin(2.0 * PI * s / (2.8 + 2.0 * w)) * se;
      }
      u += dir * (-H * 2.4 * exp(-pow(s / (0.9 * w + 0.4), 2.0)) * se);
    }
  }
  o = vec4(h, u, 1.0);
}`;
  var SKY_LIB = `
uniform float uTime;
const vec3 SUN = vec3(0.72, 0.64, 0.30);
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x) * 2.0 - 1.0;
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
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}
vec3 sky(vec3 rd) {
  float h = max(rd.z, 0.0);
  vec3 col = mix(vec3(0.98, 0.94, 0.86), vec3(0.04, 0.16, 0.50), pow(h, 0.3));
  vec2 uv = rd.xy / (h + 0.28) * 0.42 + vec2(uTime * 0.01, 0.0);
  float c = fbm(uv) * 0.5 + 0.5;
  float cl = smoothstep(0.55, 0.68, c) * smoothstep(0.0, 0.08, rd.z);
  float lit = clamp(0.5 + 0.9 * (fbm(uv + SUN.xy * 0.12) - fbm(uv)), 0.0, 1.0);
  vec3 cc = mix(vec3(0.34, 0.40, 0.52), vec3(1.15, 1.08, 1.0), lit);
  col = mix(col, cc, cl * 0.9);
  float sd = max(dot(rd, normalize(SUN)), 0.0);
  col += vec3(1.0, 0.92, 0.78) * (pow(sd, 700.0) * 14.0 + pow(sd, 90.0) * 1.4 + pow(sd, 14.0) * 0.45) * (1.0 - cl * 0.8);
  return col;
}
`;
  var WORLD = `${SKY_LIB}
const vec4 ROCKS[4] = vec4[4](vec4(14.0, 10.5, -0.8, 1.1), vec4(33.0, 6.5, -1.55, 1.0), vec4(46.0, 13.5, -1.45, 0.9), vec4(24.0, 15.0, -1.25, 0.8));
float terr(vec2 p) {
  float a = abs(p.y - 10.0);
  if (a < 10.0) {
    float c = a / 10.0;
    return -(0.6 + 1.2 * (1.0 - c * c));
  }
  float d = a - 10.0;
  float side = p.y < 10.0 ? 0.0 : 1.7;
  return -0.6 + 0.2 * d + 0.014 * d * d + 0.12 * d * sin(p.x * 0.11 + side) + 0.25 * noised(p * 0.08 + side).x * min(d, 5.0);
}
vec3 terrNormal(vec2 p) {
  vec2 e = vec2(0.15, 0.0);
  return normalize(vec3(terr(p - e.xy) - terr(p + e.xy), terr(p - e.yx) - terr(p + e.yx), 2.0 * e.x));
}
// the nearest hit of a ray on the world: t, and which thing (1 bank or bed, 2 a rock); -1 for none
float hit(vec3 ro, vec3 rd, float tmax, out int what, out vec3 n) {
  float best = tmax;
  what = -1;
  n = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < 4; i++) {
    vec3 oc = ro - ROCKS[i].xyz;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - ROCKS[i].w * ROCKS[i].w;
    float disc = b * b - c;
    if (disc > 0.0) {
      float t = -b - sqrt(disc);
      if (t > 0.0 && t < best) {
        best = t;
        what = 2;
        n = normalize(oc + rd * t);
      }
    }
  }
  float t = 0.05;
  float pt = 0.0;
  float prevAbove = 1.0;
  for (int i = 0; i < 110; i++) {
    vec3 p = ro + rd * t;
    if (t > best) break;
    if (p.z > 16.0 && rd.z > 0.0) break;
    float g = p.z - terr(p.xy);
    if (g < 0.0) {
      float lo = pt;
      float hi = t;
      for (int k = 0; k < 6; k++) {
        float m = 0.5 * (lo + hi);
        vec3 q = ro + rd * m;
        if (q.z - terr(q.xy) < 0.0) hi = m; else lo = m;
      }
      if (hi < best) {
        best = hi;
        what = 1;
        n = terrNormal((ro + rd * hi).xy);
      }
      break;
    }
    pt = t;
    t += max(0.08, min(0.02 * t, 2.5) + 0.3 * g * 0.35);
  }
  return best;
}
vec3 shadeWorld(vec3 ro, vec3 rd, float t, int what, vec3 n) {
  vec3 horizon = vec3(0.80, 0.84, 0.88);
  if (what < 0) return sky(rd);
  vec3 p = ro + rd * t;
  float lit = 0.30 + 0.70 * max(dot(n, normalize(SUN)), 0.0);
  float tex = 0.5 + 0.5 * noised(p.xy * 0.9).x * 0.5 + 0.25 * noised(p.xy * 3.1).x;
  vec3 base = what == 2 ? vec3(0.26, 0.26, 0.27) : vec3(0.19, 0.19, 0.20) * (0.8 + 0.4 * tex);
  float wet = 1.0 - smoothstep(0.0, 0.45, p.z);
  base *= 1.0 - 0.35 * wet;
  vec3 c = base * (lit * vec3(1.0, 0.97, 0.93) + 0.10 * sky(n) * 1.2);
  float fog = 1.0 - exp(-t * 0.0012);
  return mix(c, horizon * 0.95, fog);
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
  int what;
  vec3 n;
  float t = hit(uEye, rd, 600.0, what, n);
  vec3 c = shadeWorld(uEye, rd, t, what, n);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var VS_WATER = `${HEAD}
uniform mat4 uVP;
uniform sampler2D uField;
uniform vec4 uMesh; // x0, y0, cell, columns
out vec3 vP;
void main() {
  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.w);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = uMesh.xy + (vec2(float(ix), float(iy)) + corner) * uMesh.z;
  float h = textureLod(uField, clamp(p / vec2(LX, LY), 0.0, 1.0), 0.0).x;
  vP = vec3(p, h);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
  var FS_WATER = `${HEAD}
in vec3 vP;
uniform vec3 uEye;
uniform sampler2D uField;
uniform vec2 uTexel;
uniform float uRipple;
out vec4 o;
${WORLD}
vec4 F(vec2 p) { return textureLod(uField, clamp(p / vec2(LX, LY), 0.0, 1.0), 0.0); }

// the ripples: noise carried along u in two phases, stretched along the flow by the flow's own strain and convergence
vec2 ripples(vec2 p, vec2 u, float amp, float stretch, vec2 dir, float dist) {
  vec2 perp = vec2(-dir.y, dir.x);
  const float T = 2.4;
  float fa = fract(uTime / T);
  float fb = fract(uTime / T + 0.5);
  float wa = 1.0 - abs(2.0 * fa - 1.0);
  float wb = 1.0 - wa;
  vec2 g = vec2(0.0);
  for (int ph = 0; ph < 2; ph++) {
    float f = ph == 0 ? fa : fb;
    float w = ph == 0 ? wa : wb;
    vec2 pa = p - u * (f * T) + vec2(float(ph) * 7.3, float(ph) * 3.1);
    vec2 q = vec2(dot(pa, dir) / stretch, dot(pa, perp));
    vec3 n1 = noised(q * 0.9);
    vec3 n2 = noised(q * 2.2 + 11.0);
    vec2 gq = n1.yz * 1.0 + n2.yz * 0.45; // slope in the stretched frame, per unit q
    gq.x /= stretch;
    g += w * (dir * gq.x + perp * gq.y);
  }
  return g * amp * uRipple;
}

void main() {
  vec3 P = vP;
  vec3 V = P - uEye;
  float dist = length(V);
  vec3 rd = V / dist;
  // the water ends at the bank, and a rock in front hides it
  if (P.z < terr(P.xy) + 0.01) discard;
  for (int i = 0; i < 4; i++) {
    vec3 oc = uEye - ROCKS[i].xyz;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - ROCKS[i].w * ROCKS[i].w;
    float disc = b * b - c;
    if (disc > 0.0 && -b - sqrt(disc) > 0.0 && -b - sqrt(disc) < dist - 0.02) discard;
  }
  vec2 p = P.xy;
  float e = 0.22;
  float hx = (F(p + vec2(e, 0.0)).x - F(p - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (F(p + vec2(0.0, e)).x - F(p - vec2(0.0, e)).x) / (2.0 * e);
  vec2 u = F(p).yz;
  // the flow's own strain, shear and convergence decide the ripples
  float e2 = 0.5;
  vec2 uxp = F(p + vec2(e2, 0.0)).yz;
  vec2 uxm = F(p - vec2(e2, 0.0)).yz;
  vec2 uyp = F(p + vec2(0.0, e2)).yz;
  vec2 uym = F(p - vec2(0.0, e2)).yz;
  float dudx = (uxp.x - uxm.x) / (2.0 * e2);
  float dvdx = (uxp.y - uxm.y) / (2.0 * e2);
  float dudy = (uyp.x - uym.x) / (2.0 * e2);
  float dvdy = (uyp.y - uym.y) / (2.0 * e2);
  float div = dudx + dvdy;
  float vort = dvdx - dudy;
  float strain = 0.5 * length(vec2(dudx - dvdy, dvdx + dudy));
  float sp = length(u);
  vec2 dir = sp > 0.02 ? u / sp : vec2(1.0, 0.0);
  float dsp = (length(uxp) - length(uxm)) / (2.0 * e2) * dir.x + (length(uyp) - length(uym)) / (2.0 * e2) * dir.y;
  float shear = abs(vort) + strain;
  float conv = max(-div, 0.0);
  float activity = 0.12 * smoothstep(0.1, 1.6, sp) + 0.9 * smoothstep(0.08, 0.9, shear) + 0.8 * smoothstep(0.0, 0.6, conv);
  float calm = 1.0 - smoothstep(0.06, 0.30, dsp); // smooth where the flow accelerates
  float amp = 0.07 * activity * calm * (1.0 - smoothstep(40.0, 130.0, dist));
  float stretch = 1.0 + 6.0 * smoothstep(0.1, 1.0, shear + conv) + 2.0 * smoothstep(0.4, 2.5, sp);
  vec2 rip = ripples(p, u, amp, stretch, dir, dist);
  vec3 N = normalize(vec3(-hx - rip.x, -hy - rip.y, 1.0));
  N = normalize(mix(N, vec3(0.0, 0.0, 1.0), smoothstep(50.0, 220.0, dist)));
  float cosi = clamp(dot(-rd, N), 0.001, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  // reflection
  vec3 rl = reflect(rd, N);
  rl.z = max(rl.z, 0.015);
  rl = normalize(rl);
  int w1;
  vec3 n1;
  float t1 = hit(P + N * 0.02, rl, 500.0, w1, n1);
  vec3 refl = shadeWorld(P, rl, t1, w1, n1);
  // refraction down to the bed
  vec3 rf = refract(rd, N, 1.0 / 1.33);
  int w2;
  vec3 n2;
  float t2 = hit(P - N * 0.02, rf, 12.0, w2, n2);
  vec3 bed = w2 == 2 ? vec3(0.44) : vec3(0.36, 0.35, 0.32);
  float lit = 0.35 + 0.55 * max(dot(w2 < 0 ? vec3(0.0, 0.0, 1.0) : n2, normalize(SUN)), 0.0);
  vec3 tint = vec3(0.55, 0.80, 0.78);
  vec3 absorb = exp(-vec3(0.55, 0.20, 0.16) * t2);
  vec3 deep = vec3(0.006, 0.030, 0.034);
  vec3 refr = bed * lit * 0.8 * absorb + deep * (1.0 - absorb) * 1.6 + deep * 0.5 * tint;
  vec3 c = mix(refr, refl, clamp(fres * 1.25 + 0.03, 0.0, 1.0));
  float fog = 1.0 - exp(-dist * 0.0022);
  c = mix(c, vec3(0.76, 0.80, 0.84), fog);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

  // src/phylomorph/studies/water-pool-glsl.ts
  var GRID = 400;
  var DOMAIN = 20;
  var KR = 6;
  var COARSE = 100;
  var HEAD2 = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float PI = 3.14159265;
const float DOM = ${DOMAIN}.0;
const float GRID = ${GRID}.0;
const int KR = ${KR};
`;
  var VS_FULL2 = `${HEAD2}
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
  var FS_STEP = `${HEAD2}
uniform sampler2D uState; // GRID x GRID RGBA32F
uniform sampler2D uBed; // GRID x GRID: R bed height, GBA coverage of rock, snow, grass
uniform sampler2D uKernel; // (2KR+1)^2 R32F
uniform sampler2D uVel; // COARSE x COARSE RGBA32F: the current u (m/s)
uniform float uSea;
uniform float uDt;
uniform float uTime;
uniform float uCurrent; // 1 when there is a current
uniform float uK0; // the wavenumber the depth factor is tuned to
uniform float uPump; // how much a current over a slope raises the surface
uniform vec3 uWater[4]; // per material (soil, rock, snow, grass): reflection, transmission, friction
uniform int uNGen;
uniform vec4 uGenA[4]; // x, y (m), angle (rad), length (m; 0 a point)
uniform vec4 uGenB[4]; // period (s), height (m)
out vec4 o;
${BIL}
vec3 water(vec3 cov) { // the materials' terms, weighted by coverage; soil is the rest
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  return soil * uWater[0] + cov.x * uWater[1] + cov.y * uWater[2] + cov.z * uWater[3];
}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  float dx = DOM / GRID;
  vec4 bed = texelFetch(uBed, ip, 0);
  float d = uSea - bed.x;
  vec4 st = texelFetch(uState, ip, 0);
  bool land = d < 0.01;
  int m = int(GRID) - 1;
  if (land) {
    // a land texel gives back the share of the wave its material reflects: the mean of the water about it, times the reflection
    float s = 0.0;
    float n = 0.0;
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        ivec2 q = clamp(ip + ivec2(i, j), 0, m);
        if (uSea - texelFetch(uBed, q, 0).x >= 0.01) {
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
  if (uCurrent > 0.5) u = bil(uVel, ${COARSE}.0, p).xy;
  float conv = 0.0;
  for (int j = -KR; j <= KR; j++)
    for (int i = -KR; i <= KR; i++)
      conv += texelFetch(uKernel, ivec2(i + KR, j + KR), 0).x * texelFetch(uState, clamp(ip + ivec2(i, j), 0, m), 0).x;
  float D = tanh(uK0 * max(d, 0.0));
  vec3 w = water(bed.yzw);
  float shallow = smoothstep(0.2, 0.0, d);
  float damp = uDt * (0.06 + 7.0 * shallow + 3.0 * w.z * smoothstep(0.4, 0.0, d));
  float hn = hc + (1.0 - damp) * (hc - hp) - uDt * uDt * (9.81 / dx) * D * conv;
  if (uCurrent > 0.5 && d > 0.03) {
    vec2 gb = vec2(
      texelFetch(uBed, clamp(ip + ivec2(1, 0), 0, m), 0).x - texelFetch(uBed, clamp(ip - ivec2(1, 0), 0, m), 0).x,
      texelFetch(uBed, clamp(ip + ivec2(0, 1), 0, m), 0).x - texelFetch(uBed, clamp(ip - ivec2(0, 1), 0, m), 0).x) / (2.0 * dx);
    hn += uDt * uDt * uPump * (-dot(u, gb)); // the current over a rising bed lifts the surface (u . grad bed)
  }
  for (int g = 0; g < 4; g++) {
    if (g >= uNGen) break;
    vec4 a = uGenA[g];
    vec4 b = uGenB[g];
    vec2 r = p - a.xy;
    vec2 dir = vec2(cos(a.z), sin(a.z));
    float env;
    if (a.w > 0.0) { // a line, along the angle
      float al = dot(r, dir) / (0.5 * a.w);
      float cr = dot(r, vec2(-dir.y, dir.x));
      env = exp(-pow(al, 6.0)) * exp(-cr * cr / (2.0 * 0.12 * 0.12));
    } else {
      env = exp(-dot(r, r) / (2.0 * 0.16 * 0.16));
    }
    float ramp = smoothstep(0.0, 2.0, uTime);
    float v = b.y * ramp * sin(2.0 * PI * uTime / b.x);
    hn = mix(hn, v, env);
  }
  o = vec4(hn, st.x, 0.0, 1.0);
}`;
  var FS_ADV = `${HEAD2}
uniform sampler2D uState;
uniform sampler2D uBed;
uniform sampler2D uVel;
uniform float uDt;
uniform float uSea;
out vec4 o;
${BIL}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 st = texelFetch(uState, ip, 0);
  float dx = DOM / GRID;
  vec2 p = (vec2(ip) + 0.5) * dx;
  if (uSea - texelFetch(uBed, ip, 0).x < 0.01) {
    o = st;
    return;
  }
  vec2 u = bil(uVel, ${COARSE}.0, p).xy;
  vec4 a = bil(uState, GRID, p - u * uDt);
  o = vec4(a.x, a.y, 0.0, 1.0);
}`;
  var WORLD2 = `${SKY_LIB}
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
  float pt = 0.0;
  for (int i = 0; i < 220; i++) {
    vec3 p = ro + rd * t;
    if (t > tmax || (p.z > 1.65 && rd.z > 0.0)) return -1.0;
    vec4 b = bedAt(p.xy);
    float g = p.z - b.x;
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
      float e = 0.05;
      n = normalize(vec3(bedAt(q.xy - vec2(e, 0.0)).x - bedAt(q.xy + vec2(e, 0.0)).x, bedAt(q.xy - vec2(0.0, e)).x - bedAt(q.xy + vec2(0.0, e)).x, 2.0 * e));
      return hi;
    }
    pt = t;
    t += max(0.035, min(0.5 * g, 0.4));
  }
  return -1.0;
}
vec3 shadeLand(vec3 p, vec3 cov, vec3 n) {
  float soil = max(1.0 - cov.x - cov.y - cov.z, 0.0);
  vec3 alb = soil * uColours[0] + cov.x * uColours[1] + cov.y * uColours[2] + cov.z * uColours[3];
  alb *= 0.8 + 0.4 * (0.5 + 0.5 * noised(p.xy * 6.0).x);
  alb = pow(alb, vec3(0.8)) * 1.7; // the terrain's linear albedos are dark; a lab wants to see them
  float lit = 0.25 + 0.75 * max(dot(n, normalize(SUN)), 0.0);
  vec3 c = alb * (lit * vec3(1.0, 0.97, 0.93) + 0.35 * sky(n));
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
  var FS_SKY2 = `${HEAD2}
uniform vec3 uEye;
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec2 uTan;
uniform vec2 uRes;
out vec4 o;
${WORLD2}
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uF + uR * (q.x * uTan.x) + uU * (q.y * uTan.y));
  // a ray that misses the pool's box starts at the box's edge: the field is continued as its edge there
  vec3 c = world(uEye, rd, 120.0);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
  var VS_WATER2 = `${HEAD2}
uniform mat4 uVP;
uniform sampler2D uState;
uniform sampler2D uBed;
uniform float uSea;
uniform float uGain;
uniform vec4 uMesh; // cell (m), columns
out vec3 vP;
${BIL}
void main() {
  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.y);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = (vec2(float(ix), float(iy)) + corner) * uMesh.x;
  float h = bil(uState, GRID, p).x;
  float d = max(uSea - bil(uBed, GRID, p).x, 0.08);
  h *= uGain * clamp(pow(0.5 / d, 0.25), 1.0, 2.0); // Green's law: a wave grows as the water shoals
  vP = vec3(p, uSea + h);
  gl_Position = uVP * vec4(vP, 1.0);
}`;
  var FS_WATER2 = `${HEAD2}
in vec3 vP;
uniform vec3 uEye;
uniform float uGain;
out vec4 o;
${WORLD2}
void main() {
  vec3 P = vP;
  vec3 V = P - uEye;
  float dist = length(V);
  vec3 rd = V / dist;
  vec2 pp = P.xy;
  if (uSea - bedAt(pp).x < 0.004) discard; // land
  float e = 0.06;
  float hx = (bil(uState, GRID, pp + vec2(e, 0.0)).x - bil(uState, GRID, pp - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (bil(uState, GRID, pp + vec2(0.0, e)).x - bil(uState, GRID, pp - vec2(0.0, e)).x) / (2.0 * e);
  vec3 N = normalize(vec3(-hx * uGain * 1.4, -hy * uGain * 1.4, 1.0));
  N = normalize(mix(N, vec3(0.0, 0.0, 1.0), smoothstep(40.0, 120.0, dist)));
  float cosi = clamp(dot(-rd, N), 0.001, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 rl = reflect(rd, N);
  rl.z = max(rl.z, 0.02);
  rl = normalize(rl);
  vec3 refl = world(P + N * 0.03, rl, 80.0);
  vec3 rf = refract(rd, N, 1.0 / 1.33);
  vec3 cov;
  vec3 nb;
  float t2 = hitBed(P - N * 0.02, rf, 5.0, cov, nb);
  vec3 absorb = exp(-vec3(2.2, 0.9, 0.7) * max(t2, 0.0));
  vec3 deep = vec3(0.004, 0.028, 0.034);
  vec3 refr;
  if (t2 < 0.0) {
    refr = deep;
  } else {
    vec3 bedc = shadeLand(P + rf * t2, cov, nb);
    refr = bedc * 1.5 * absorb + deep * (1.0 - absorb) * 1.6;
  }
  vec3 c = mix(refr, refl, clamp(fres * 1.15 + 0.03, 0.0, 1.0));
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

  // src/phylomorph/studies/water-pool-steps.ts
  var place = (x, z) => ({
    distance: Math.round(Math.hypot(x, z) * 1e3) / 1e3,
    angle: Math.round((Math.atan2(z, x) * 180 / Math.PI + 360) % 360 * 1e3) / 1e3
  });
  var wall = (points2, radius = 0.35, height = 1.5) => [
    { op: "path", points: points2.map(([x, z]) => place(x, z)), radius, height, falloff: 0.1, material: "rock" }
  ];
  var SEA = 0.5;
  var rim = (gap = 0) => {
    const slab = (x1, z1, x2, z2) => wall(
      [
        [x1, z1],
        [x2, z2]
      ],
      4,
      1.5
    ).map((s) => ({ ...s, falloff: 0.02 }));
    const cut = (l) => gap ? [
      ...l,
      {
        op: "carve",
        depth: 1,
        with: [
          [{ op: "path", points: [place(-14, 0), place(14, 0)], radius: gap, height: 3, falloff: 0.02 }]
        ]
      }
    ] : l;
    const left = [cut(slab(-12, -14, -12, 14))];
    const right = [cut(slab(12, -14, 12, 14))];
    return [...left, ...right, slab(-14, 10, 14, 10), slab(-14, -10, 14, -10)];
  };
  var pool = (extra = [], gap = 0) => [
    { op: "flat", level: 0 },
    { op: "union", how: "max", softness: 0, with: [...rim(gap), ...extra] }
  ];
  var GEN = { ...place(-5.5, 0), period: 0.9, height: 0.035 };
  var rock = (x, z, radius, height) => [
    { op: "cone", ...place(x, z), radius, height, material: "rock" }
  ];
  var arc = (cx, r, from, to, n) => Array.from({ length: n }, (_, i) => {
    const a = (from + (to - from) * i / (n - 1)) * Math.PI / 180;
    return [cx + r * Math.cos(a), r * Math.sin(a)];
  });
  var POOL_STEPS = [
    {
      id: "pool",
      label: "1 Calm pool, one ripple generator",
      note: "A point generator, period 0.7 s, 3 cm. The waves spread in rings, reach the walls and come back.",
      env: { land: pool(), sea: SEA, waves: [GEN] }
    },
    {
      id: "wall",
      label: "2 + a wall",
      note: "A wall of rock across the pool, ending 2 m short of the far side: the waves reflect off it, and bend round its end.",
      env: {
        land: pool([
          wall([
            [2.5, -6],
            [2.5, 2]
          ])
        ]),
        sea: SEA,
        waves: [GEN]
      }
    },
    {
      id: "rock",
      label: "3 + a round rock",
      note: "A cone of rock, 1 m across at the water: behind it a shadow zone, and the waves close in again by diffraction.",
      env: { land: pool([rock(2, 0, 1.5, 1.5)]), sea: SEA, waves: [GEN] }
    },
    {
      id: "submerged",
      label: "4 + a submerged rock",
      note: "A mound whose top is 8 cm under the surface: shallow water is slow water, so the waves bend toward it (refraction).",
      env: { land: pool([rock(2, 0, 2.6, 0.42)]), sea: SEA, waves: [GEN] }
    },
    {
      id: "slope",
      label: "5 + a sandy slope",
      note: "The floor rises as a flat tilted 4.8 degrees (soil: sand is not a material yet) to the shore at x = 5: the waves slow, steepen and die.",
      env: {
        land: [...pool([[{ op: "flat", level: 0.083, slope: 4.76, angle: 0 }]])],
        sea: SEA,
        waves: [GEN]
      }
    },
    {
      id: "concave",
      label: "6 + a concave wall",
      note: "A wall bent as an arc about a centre 0.5 m left of the middle: it reflects the waves toward a point (focusing).",
      env: {
        land: pool([wall(arc(-0.5, 6.5, -55, 55, 7))]),
        sea: SEA,
        waves: [{ ...place(-1.5, 0), period: 0.9, height: 0.035 }]
      }
    },
    {
      id: "opening",
      label: "7 + a narrow opening",
      note: "A line generator makes plane waves. A wall with a 0.9 m opening: the waves spread out behind it as rings (diffraction).",
      env: {
        land: pool([
          wall([
            [2.5, -6],
            [2.5, -0.45]
          ]),
          wall([
            [2.5, 0.45],
            [2.5, 6]
          ])
        ]),
        sea: SEA,
        waves: [{ ...place(-6, 0), period: 0.9, height: 0.035, length: 8, along: 90 }]
      }
    },
    {
      id: "two",
      label: "8 + a second generator",
      note: "Two point generators 4 m apart, in step: where their waves meet they add or cancel (interference).",
      env: {
        land: pool(),
        sea: SEA,
        waves: [
          { ...place(-5, -2), period: 0.9, height: 0.035 },
          { ...place(-5, 2), period: 0.9, height: 0.035 }
        ]
      }
    },
    {
      id: "current",
      label: "9 + a current",
      note: "The walls open left and right; 0.6 m3/s flows in at the left and out at the right, round a submerged rock. It carries the waves, and over the mound it lifts a standing wave.",
      env: {
        land: pool([rock(2, 0, 2.6, 0.42)], 0.7),
        sea: SEA,
        waves: [GEN],
        flow: { flow: 0.6, course: [place(-9.3, 0), place(9.3, 0)] }
      }
    }
  ];

  // src/phylomorph/studies/water-pool.ts
  var $ = (id) => {
    const e = document.getElementById(id);
    if (!e) throw new Error(`the page has no #${id}`);
    return e;
  };
  var logEl = $("log");
  var lines = [];
  function note(msg) {
    lines.push(`${(/* @__PURE__ */ new Date()).toLocaleTimeString()} ${msg}`);
    while (lines.length > 10) lines.shift();
    logEl.textContent = lines.join("\n");
  }
  function problem(msg, err) {
    console.error(msg, err);
    note(`ERROR ${msg}${err ? `: ${err instanceof Error ? err.message : String(err)}` : ""}`);
  }
  window.addEventListener("error", (e) => problem("uncaught", e.error ?? e.message));
  window.addEventListener("unhandledrejection", (e) => problem("unhandled rejection", e.reason));
  var canvas = $("view");
  var gl = canvas.getContext("webgl2", { antialias: true, alpha: false, depth: true });
  if (!gl) {
    problem("this browser has no WebGL2");
    throw new Error("no WebGL2 in this browser");
  }
  var GL = gl;
  if (!GL.getExtension("EXT_color_buffer_float")) {
    problem("EXT_color_buffer_float is not available: the wave field cannot be rendered in float");
    throw new Error("no float render targets");
  }
  function glCheck(what) {
    const e = GL.getError();
    if (e) problem(`WebGL error ${e} after ${what}`);
  }
  var locs = /* @__PURE__ */ new Map();
  function loc(p, n) {
    let m = locs.get(p);
    if (!m) {
      m = /* @__PURE__ */ new Map();
      locs.set(p, m);
    }
    if (!m.has(n)) m.set(n, GL.getUniformLocation(p, n));
    return m.get(n) ?? null;
  }
  var f1 = (p, n, v) => GL.uniform1f(loc(p, n), v);
  var i1 = (p, n, v) => GL.uniform1i(loc(p, n), v);
  var f2 = (p, n, a, b) => GL.uniform2f(loc(p, n), a, b);
  var f3 = (p, n, v) => GL.uniform3f(loc(p, n), v[0], v[1], v[2]);
  function texture(w, h, internal, format, type, data = null) {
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
  }
  function target(tex, what) {
    const fb = GL.createFramebuffer();
    GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, tex, 0);
    const st = GL.checkFramebufferStatus(GL.FRAMEBUFFER);
    if (st !== GL.FRAMEBUFFER_COMPLETE) {
      const msg = `the ${what} framebuffer is incomplete (status ${st})`;
      problem(msg);
      throw new Error(msg);
    }
    return fb;
  }
  function build(vs, fs, name) {
    try {
      return makeProgram(GL, vs, fs, name);
    } catch (e) {
      problem(`shader ${name}`, e);
      throw e;
    }
  }
  var pStep = build(VS_FULL2, FS_STEP, "wave step");
  var pAdv = build(VS_FULL2, FS_ADV, "current");
  var pSky = build(VS_FULL2, FS_SKY2, "world");
  var pWater = build(VS_WATER2, FS_WATER2, "water");
  var vao = GL.createVertexArray();
  GL.bindVertexArray(vao);
  var stateTex = [0, 1].map(() => texture(GRID, GRID, GL.RGBA32F, GL.RGBA, GL.FLOAT));
  var stateFbo = stateTex.map((t, i) => target(t, `wave state ${i}`));
  var cur = 0;
  function kernel() {
    const N = 64;
    const sigma = 0.6;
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
            s += k * Math.exp(-sigma * k * k) * Math.cos(kx * i + ky * j);
          }
        K[(j + KR) * n + (i + KR)] = s / (N * N);
      }
    const mean = K.reduce((a, b) => a + b, 0) / K.length;
    const out = K.map((v) => v - mean);
    const at = (i, j) => (j + KR) * n + (i + KR);
    const eps = 6e-3;
    out[at(0, 0)] = out[at(0, 0)] + 4 * eps;
    for (const [i, j] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ])
      out[at(i, j)] = out[at(i, j)] - eps;
    return out;
  }
  var kernelTex = texture(2 * KR + 1, 2 * KR + 1, GL.R32F, GL.RED, GL.FLOAT, kernel());
  var velTex = texture(COARSE, COARSE, GL.RGBA32F, GL.RGBA, GL.FLOAT, new Float32Array(COARSE * COARSE * 4));
  var baker = bedBaker(GL, GRID, DOMAIN, (m) => note(m));
  var bedFbo = (() => {
    const fb = GL.createFramebuffer();
    GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
    GL.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, baker.texture, 0);
    return fb;
  })();
  var bedData = new Float32Array(GRID * GRID * 4);
  function solveFlow(e0) {
    const N = COARSE;
    const B = GRID / N;
    const h = DOMAIN / N;
    const depth = new Float32Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        let sum = 0;
        let landN = 0;
        for (let b = 0; b < B; b++)
          for (let a = 0; a < B; a++) {
            const d = e0.sea - bedData[((j * B + b) * GRID + (i * B + a)) * 4];
            if (d < 0.01) landN++;
            else sum += d;
          }
        depth[j * N + i] = landN > 0.3 * B * B ? 0 : sum / (B * B - landN);
      }
    const out = new Float32Array(N * N * 4);
    const flow = e0.flow;
    if (!flow || flow.course.length < 2) return out;
    const at = (p) => [
      DOMAIN / 2 + p.distance * Math.cos(p.angle * Math.PI / 180),
      DOMAIN / 2 + p.distance * Math.sin(p.angle * Math.PI / 180)
    ];
    const S = new Float32Array(N * N);
    const ends = [
      [...at(flow.course[0]), flow.flow],
      [...at(flow.course[flow.course.length - 1]), -flow.flow]
    ];
    for (const [x, y, q] of ends) {
      const w = new Float32Array(N * N);
      let tot = 0;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          if (depth[j * N + i] <= 0) continue;
          const dx = (i + 0.5) * h - x;
          const dy = (j + 0.5) * h - y;
          const v = Math.exp(-(dx * dx + dy * dy) / (2 * 0.5 * 0.5));
          w[j * N + i] = v;
          tot += v * h * h;
        }
      if (tot < 1e-6) {
        problem(
          `the flow's course starts or ends at (${x.toFixed(1)}, ${y.toFixed(1)}) m, which is not in the water: no current`
        );
        return out;
      }
      for (let k = 0; k < N * N; k++) S[k] = S[k] + q * w[k] / tot;
    }
    const phi = new Float32Array(N * N);
    const om = 1.9;
    const kf = (a, b) => Math.min(depth[a], depth[b]);
    for (let it = 0; it < 3500; it++)
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const c = j * N + i;
          if (depth[c] <= 0) continue;
          let kk = 0;
          let acc = 0;
          if (i > 0) {
            const k = kf(c, c - 1);
            kk += k;
            acc += k * phi[c - 1];
          }
          if (i < N - 1) {
            const k = kf(c, c + 1);
            kk += k;
            acc += k * phi[c + 1];
          }
          if (j > 0) {
            const k = kf(c, c - N);
            kk += k;
            acc += k * phi[c - N];
          }
          if (j < N - 1) {
            const k = kf(c, c + N);
            kk += k;
            acc += k * phi[c + N];
          }
          if (kk <= 0) continue;
          const g = (acc - S[c] * h * h) / kk;
          phi[c] = phi[c] + om * (g - phi[c]);
        }
    let peak = 0;
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const c = j * N + i;
        if (depth[c] <= 0) continue;
        const face = (o) => kf(c, o) > 0 ? (phi[o] - phi[c]) / h : 0;
        const ux = 0.5 * ((i < N - 1 ? face(c + 1) : 0) - (i > 0 ? face(c - 1) : 0));
        const uy = 0.5 * ((j < N - 1 ? face(c + N) : 0) - (j > 0 ? face(c - N) : 0));
        out[c * 4] = ux;
        out[c * 4 + 1] = uy;
        peak = Math.max(peak, Math.hypot(ux, uy));
      }
    note(`current: ${flow.flow} m3/s, fastest ${peak.toFixed(2)} m/s`);
    return out;
  }
  var hash = new URLSearchParams(location.hash.slice(1));
  var sel = $("exp");
  var g1 = document.createElement("optgroup");
  g1.label = "The pool experiment (part two)";
  for (const s of POOL_STEPS) g1.append(new Option(s.label, s.id));
  var g2 = document.createElement("optgroup");
  g2.label = "Phenomena (part one)";
  for (const e of EXPERIMENTS) g2.append(new Option(e.label, `one:${e.id}`));
  sel.append(g1, g2);
  var envBox = $("env");
  var env = POOL_STEPS[0].env;
  var stepId = hash.get("s") ?? "pool";
  var wavesUsed = { n: 0 };
  function setEnvironment(e, label) {
    try {
      const bed = baker.bake(e.land);
      GL.bindFramebuffer(GL.FRAMEBUFFER, bedFbo);
      GL.readPixels(0, 0, GRID, GRID, GL.RGBA, GL.FLOAT, bedData);
      void bed;
      env = e;
      GL.bindTexture(GL.TEXTURE_2D, velTex);
      GL.texSubImage2D(GL.TEXTURE_2D, 0, 0, 0, COARSE, COARSE, GL.RGBA, GL.FLOAT, solveFlow(e));
      wavesUsed.n = Math.min(4, e.waves.length);
      if (e.waves.length > 4) note("only the first four generators are used");
      note(
        `${label}: ${e.land.length} steps of land, ${e.waves.length} generator${e.waves.length === 1 ? "" : "s"}${e.flow ? ", a current" : ""}`
      );
      glCheck("baking the land");
      return true;
    } catch (err) {
      problem(`the environment (${label}) could not be set up; the previous one stays`, err);
      return false;
    }
  }
  function showStep(id) {
    const s = POOL_STEPS.find((x) => x.id === id) ?? POOL_STEPS[0];
    if (s.id !== id) note(`no step "${id}" (${POOL_STEPS.map((x) => x.id).join(", ")}); showing ${s.id}`);
    stepId = s.id;
    sel.value = s.id;
    $("note").textContent = s.note;
    envBox.value = JSON.stringify(s.env, null, 1);
    setEnvironment(s.env, s.id);
    resetWaves();
    writeAddress(false);
  }
  function applyBox() {
    let e;
    try {
      e = JSON.parse(envBox.value);
    } catch (err) {
      problem("the environment is not JSON", err);
      return;
    }
    if (!Array.isArray(e.land) || typeof e.sea !== "number" || !Array.isArray(e.waves)) {
      problem('the environment needs "land" (a list of steps), "sea" (a number, m) and "waves" (a list)');
      return;
    }
    if (setEnvironment(e, "your environment")) {
      resetWaves();
      writeAddress(true);
    }
  }
  function writeAddress(custom) {
    const h = new URLSearchParams(location.hash.slice(1));
    if (custom) {
      h.delete("s");
      h.set("e", JSON.stringify(env));
    } else {
      h.set("s", stepId);
      h.delete("e");
    }
    h.set("pitch", String(cam.pitch));
    h.set("yaw", String(cam.yaw));
    h.set("gain", String(cam.gain));
    history.replaceState(null, "", `#${h.toString()}`);
  }
  sel.addEventListener("change", () => {
    if (sel.value.startsWith("one:")) {
      location.href = `water-study.html#c=${encodeURIComponent(JSON.stringify({ x: sel.value.slice(4) }))}`;
      return;
    }
    showStep(sel.value);
  });
  $("apply").addEventListener("click", applyBox);
  var cam = {
    pitch: Number(hash.get("pitch") ?? "35") || 35,
    yaw: Number(hash.get("yaw") ?? "0") || 0,
    gain: Number(hash.get("gain") ?? "3") || 1.6
  };
  for (const [id, key] of [
    ["pitch", "pitch"],
    ["yaw", "yaw"],
    ["gain", "gain"]
  ]) {
    const input = $(id);
    const out = $(`${id}-out`);
    input.value = String(cam[key]);
    const show = () => {
      out.textContent = key === "gain" ? `x${cam[key].toFixed(1)}` : `${cam[key].toFixed(0)}°`;
    };
    input.addEventListener("input", () => {
      cam[key] = Number(input.value);
      show();
      writeAddress(hash.has("e") || stepId === "");
    });
    show();
  }
  var norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return v.map((x) => x / l);
  };
  var cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
  var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function camera(aspect) {
    const p = cam.pitch * Math.PI / 180;
    const yaw = cam.yaw * Math.PI / 180;
    const F = [Math.sin(yaw) * Math.cos(p), Math.cos(yaw) * Math.cos(p), -Math.sin(p)];
    const R = norm([Math.cos(yaw), -Math.sin(yaw), 0]);
    const U = cross(R, F);
    const ty = Math.max(Math.tan(21 * Math.PI / 180), Math.tan(29 * Math.PI / 180) / aspect);
    const tx = ty * aspect;
    const dist = 21;
    const aim = [DOMAIN / 2, DOMAIN / 2 - 0.5, 0.3];
    const eye = [
      aim[0] - F[0] * dist,
      aim[1] - F[1] * dist,
      aim[2] - F[2] * dist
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
  var SPEED = Math.max(1, Math.min(6, Math.round(Number(hash.get("speed") ?? "2") || 2)));
  var DT = 0.03;
  var simT = 0;
  var paused = false;
  var dprCap = Math.min(window.devicePixelRatio || 1, 2) * Math.min(1, Math.max(0.3, Number(hash.get("res") ?? "1") || 1));
  function resetWaves() {
    simT = 0;
    for (const fb of stateFbo) {
      GL.bindFramebuffer(GL.FRAMEBUFFER, fb);
      GL.clearColor(0, 0, 0, 1);
      GL.clear(GL.COLOR_BUFFER_BIT);
    }
  }
  function step() {
    GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[1 - cur]);
    GL.viewport(0, 0, GRID, GRID);
    GL.disable(GL.DEPTH_TEST);
    GL.useProgram(pStep);
    for (const [unit, tex, name] of [
      [0, stateTex[cur], "uState"],
      [1, baker.texture, "uBed"],
      [2, kernelTex, "uKernel"],
      [3, velTex, "uVel"]
    ]) {
      GL.activeTexture(GL.TEXTURE0 + unit);
      GL.bindTexture(GL.TEXTURE_2D, tex);
      i1(pStep, name, unit);
    }
    f1(pStep, "uSea", env.sea);
    f1(pStep, "uDt", DT);
    f1(pStep, "uTime", simT);
    f1(pStep, "uCurrent", env.flow ? 1 : 0);
    f1(pStep, "uK0", 6.5);
    f1(pStep, "uPump", Number(hash.get("pump") ?? "1.5"));
    GL.uniform3fv(loc(pStep, "uWater"), materialWater());
    i1(pStep, "uNGen", wavesUsed.n);
    const a = new Float32Array(16);
    const b = new Float32Array(16);
    env.waves.slice(0, 4).forEach((w, i) => {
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
      b.set([w.period, w.height, 0, 0], i * 4);
    });
    GL.uniform4fv(loc(pStep, "uGenA"), a);
    GL.uniform4fv(loc(pStep, "uGenB"), b);
    GL.drawArrays(GL.TRIANGLES, 0, 3);
    if (env.flow) {
      GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[cur]);
      GL.useProgram(pAdv);
      for (const [unit, tex, name] of [
        [0, stateTex[1 - cur], "uState"],
        [1, baker.texture, "uBed"],
        [2, velTex, "uVel"]
      ]) {
        GL.activeTexture(GL.TEXTURE0 + unit);
        GL.bindTexture(GL.TEXTURE_2D, tex);
        i1(pAdv, name, unit);
      }
      f1(pAdv, "uDt", DT);
      f1(pAdv, "uSea", env.sea);
      GL.drawArrays(GL.TRIANGLES, 0, 3);
    } else cur = 1 - cur;
    simT += DT;
  }
  var MESH = { cell: 0.1, cols: Math.round(DOMAIN / 0.1) };
  function draw() {
    const w = Math.max(2, Math.round(canvas.clientWidth * dprCap));
    const h = Math.max(2, Math.round(canvas.clientHeight * dprCap));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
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
      f1(p, "uSea", env.sea);
      f1(p, "uTime", simT);
      GL.uniform3fv(loc(p, "uColours"), materialColours());
      f1(p, "uGain", cam.gain);
    };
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
    GL.drawArrays(GL.TRIANGLES, 0, MESH.cols * MESH.cols * 6);
    glCheck("draw");
  }
  $("pause").addEventListener("click", () => {
    paused = !paused;
    $("pause").textContent = paused ? "Play" : "Pause";
  });
  $("hide").addEventListener("click", () => {
    $("panel").style.display = "none";
    canvas.addEventListener(
      "click",
      () => {
        $("panel").style.display = "";
      },
      { once: true }
    );
  });
  if (hash.get("panel") === "0") $("panel").style.display = "none";
  var win = window;
  win["__clock"] = (T) => {
    paused = true;
    resetWaves();
    while (simT < T) step();
    draw();
    GL.finish();
    return simT;
  };
  var raw = hash.get("e");
  if (raw) {
    try {
      const e = JSON.parse(raw);
      envBox.value = JSON.stringify(e, null, 1);
      sel.value = "";
      $("note").textContent = "Your own environment, from the address.";
      if (setEnvironment(e, "the address")) resetWaves();
      else showStep("pool");
    } catch (err) {
      problem('the address "e" is not an environment; showing the first step instead', err);
      showStep("pool");
    }
  } else {
    showStep(stepId);
  }
  note(`built ${true ? "2026-12-12T04:47:17.795Z" : "?"}`);
  var clock = hash.get("clock");
  if (clock !== null) {
    win["__clock"](Number(clock));
  }
  var statsEl = $("stats");
  var last = performance.now();
  var fps = 60;
  var shown = 0;
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1e3));
    last = now;
    if (dt > 0) fps += (1 / dt - fps) * 0.1;
    if (!paused) {
      for (let i = 0; i < SPEED; i++) step();
      draw();
    }
    if (now - shown > 300) {
      shown = now;
      statsEl.textContent = `t ${simT.toFixed(1)} s   ${fps.toFixed(0)} fps   ${canvas.width}x${canvas.height}`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  win["__bed"] = () => {
    const rows = [];
    for (let j = 39; j >= 0; j--) {
      let r = "";
      for (let i = 0; i < 40; i++) {
        const d = env.sea - bedData[((j * 10 + 5) * GRID + (i * 10 + 5)) * 4];
        r += d < 0.01 ? "#" : d < 1 ? String(Math.min(9, Math.floor(d * 10))) : ".";
      }
      rows.push(r);
    }
    return rows.join("\n");
  };
  win["__stat"] = () => {
    const px = new Float32Array(GRID * GRID * 4);
    GL.bindFramebuffer(GL.FRAMEBUFFER, stateFbo[cur]);
    GL.readPixels(0, 0, GRID, GRID, GL.RGBA, GL.FLOAT, px);
    let max = 0;
    let bad = 0;
    for (let i = 0; i < GRID * GRID; i++) {
      const v = px[i * 4];
      if (Number.isFinite(v)) max = Math.max(max, Math.abs(v));
      else bad++;
    }
    return `max |h| ${max.toFixed(4)} m, ${bad} texels not numbers, t ${simT.toFixed(1)}`;
  };
})();
//# sourceMappingURL=water-pool.js.map
