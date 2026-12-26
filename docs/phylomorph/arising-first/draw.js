// src/arising/curves.js
var smooth = (from, to, x) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// src/arising/used.js
var NAMED = /\b(?:fn|struct|alias|const|override|var\s*(?:<[^>]*>)?)\s+([A-Za-z_]\w*)/;
var ENTRY = /@(?:vertex|fragment|compute)\b/;
function declarations(code2) {
  const bare = code2.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "");
  const found = [];
  let from = 0;
  let depth = 0;
  for (const { 0: mark, index } of bare.matchAll(/[{};]/g)) {
    if (mark === "{") depth++;
    else if (mark === "}") depth--;
    if (depth > 0) continue;
    found.push(bare.slice(from, index + 1).trim());
    from = index + 1;
  }
  const rest = bare.slice(from).trim();
  if (depth !== 0 || rest) throw new Error(`The WGSL ends inside a declaration: ${(rest || bare).slice(-120)}`);
  return found.filter((text) => text !== ";");
}
function used(code2) {
  const all = declarations(code2);
  const places = /* @__PURE__ */ new Map();
  const waiting = [];
  for (const [i, text] of all.entries()) {
    const name = NAMED.exec(text)?.[1];
    if (name) places.set(name, i);
    if (!name || ENTRY.test(text)) waiting.push(i);
  }
  const kept = new Set(waiting);
  for (let i = waiting.pop(); i !== void 0; i = waiting.pop())
    for (const [word] of (all[i] ?? "").matchAll(/[A-Za-z_]\w*/g)) {
      const at = places.get(word);
      if (at === void 0 || kept.has(at)) continue;
      kept.add(at);
      waiting.push(at);
    }
  return all.filter((_, i) => kept.has(i)).join("\n");
}

// src/arising/gpu.js
async function compileWGSL(device, label, whole) {
  const code2 = used(whole);
  const module = device.createShaderModule({ label, code: code2 });
  const info = await module.getCompilationInfo();
  const errors = info.messages.filter(({ type }) => type === "error");
  if (errors.length) {
    const lines = code2.split("\n");
    throw new Error(
      errors.map(
        ({ lineNum, linePos, message }) => `${label} WGSL ${lineNum}:${linePos}: ${message}
  ${lines[lineNum - 1] ?? ""}`
      ).join("\n")
    );
  }
  return module;
}
function allocator(device, stats) {
  const made = (object) => {
    stats.liveAllocations++;
    return object;
  };
  return {
    /** A buffer the GPU has no room for says so by its name: all a later frame would say is that it is invalid. */
    buffer(descriptor) {
      device.pushErrorScope("out-of-memory");
      const buffer = made(device.createBuffer(descriptor));
      stats.bufferBytes = (stats.bufferBytes ?? 0) + buffer.size;
      const [held, size] = [stats.bufferBytes, buffer.size].map((bytes) => (bytes / 1e6).toFixed(1));
      device.popErrorScope().then((error) => {
        if (!error) return;
        const what = `The GPU has no room for "${descriptor.label ?? "an unnamed buffer"}", ${size} MB (${held} MB of buffers in all)`;
        reportError(new Error(`${what}. Reload the page. ${error.message}`, { cause: error }));
      });
      return buffer;
    },
    texture: (descriptor) => made(device.createTexture(descriptor)),
    querySet: (descriptor) => made(device.createQuerySet(descriptor)),
    free(object) {
      if (object instanceof GPUBuffer) stats.bufferBytes -= object.size;
      object.destroy();
      stats.liveAllocations--;
    }
  };
}
async function readTexture(device, texture, bytesPerPixel, encoder = device.createCommandEncoder(), submit) {
  const { width, height } = texture;
  const rowSize = width * bytesPerPixel;
  const bytesPerRow = Math.ceil(rowSize / 256) * 256;
  const buffer = device.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  });
  try {
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow }, [width, height]);
    if (submit) submit(encoder);
    else device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(buffer.getMappedRange());
    const packed = new Uint8Array(rowSize * height);
    for (let y = 0; y < height; y++)
      packed.set(mapped.subarray(y * bytesPerRow, y * bytesPerRow + rowSize), y * rowSize);
    return packed;
  } finally {
    buffer.destroy();
  }
}

// src/arising/depth.js
var FORMAT = "depth32float";
var DEPTH = {
  /** hides what is farther */
  solid: { format: FORMAT, depthWriteEnabled: true, depthCompare: "less" },
  /** the land, the sea, the sky and what lies on them: drawn at 0 over the whole canvas, so everywhere but on a 0 (createMask) */
  behind: { format: FORMAT, depthWriteEnabled: false, depthCompare: "less" },
  /** over all of them, where nothing nearer hides it */
  blended: { format: FORMAT, depthWriteEnabled: false, depthCompare: "less" }
};
var FLOOR = (
  /* wgsl */
  `
@group(0) @binding(0) var hits: texture_2d<f32>;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
// (Safari refuses a pipeline whose shader gives no colour to a target, even one that is never written)
struct Floor { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn floor_fs(@builtin(position) p: vec4f) -> Floor {
  let h = textureLoad(hits, vec2i(p.xy), 0).x;
  let d = abs(h);
  return Floor(vec4f(0.0), select(d / (d + 50.0), 1.0, h == 0.0));
}`
);
async function createFloor(device, formats, stats) {
  const module = await compileWGSL(device, "Arising depth", FLOOR);
  const layout = device.createBindGroupLayout({
    label: "Arising depth",
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "unfilterable-float" } }]
  });
  const pipelines = /* @__PURE__ */ new Map();
  for (const format2 of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising depth ${format2}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: "whole" },
      fragment: { module, entryPoint: "floor_fs", targets: [{ format: format2, writeMask: 0 }] },
      depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: "always" }
    });
    pipelines.set(format2, pipeline);
    stats.pipelineBuilds++;
  }
  let from, group;
  return (pass, format2, hits) => {
    if (hits !== from) {
      from = hits;
      group = device.createBindGroup({ layout, entries: [{ binding: 0, resource: hits }] });
    }
    pass.setPipeline(pipelines.get(format2));
    pass.setBindGroup(0, group);
    pass.draw(3);
  };
}
var MASK = (
  /* wgsl */
  `
@group(0) @binding(0) var hits: texture_2d<f32>;
@group(0) @binding(1) var solids: texture_depth_2d;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
struct Laid { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn mask_fs(@builtin(position) p: vec4f) -> Laid {
  let d = abs(textureLoad(hits, vec2i(p.xy), 0).x);
  let floor_ = select(d / (d + 50.0), 1.0, d == 0.0);
  // (two of a float's steps: the floor's own depth, worked out again, may differ by one)
  return Laid(vec4f(0.0), select(1.0, 0.0, textureLoad(solids, vec2i(p.xy), 0) < floor_ - 1.2e-7));
}
@fragment fn again_fs(@builtin(position) p: vec4f) -> Laid {
  return Laid(vec4f(0.0), textureLoad(solids, vec2i(p.xy), 0));
}`
);
async function createMask(device, formats, stats) {
  const module = await compileWGSL(device, "Arising mask", MASK);
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: "Arising mask",
    entries: [
      { binding: 0, visibility, texture: { sampleType: "unfilterable-float" } },
      { binding: 1, visibility, texture: { sampleType: "depth" } }
    ]
  });
  const pipelines = /* @__PURE__ */ new Map();
  for (const format2 of formats)
    for (const step2 of ["mask", "again"]) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising ${step2} ${format2}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module, entryPoint: "whole" },
        fragment: { module, entryPoint: `${step2}_fs`, targets: [{ format: format2, writeMask: 0 }] },
        depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: "always" }
      });
      pipelines.set(step2 + format2, pipeline);
      stats.pipelineBuilds++;
    }
  return (pass, format2, step2, hits, solids) => {
    pass.setPipeline(pipelines.get(step2 + format2));
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: hits },
          { binding: 1, resource: solids }
        ]
      })
    );
    pass.draw(3);
  };
}
var REACH = (
  /* wgsl */
  `
@group(0) @binding(0) var solids: texture_depth_2d;
@group(0) @binding(1) var<uniform> pixel: vec4u;
@group(0) @binding(2) var<storage, read_write> depth: f32;
@compute @workgroup_size(1) fn reach() { depth = textureLoad(solids, pixel.xy, 0); }`
);
function createReach(device, stats) {
  const gpu = allocator(device, stats);
  const { UNIFORM, STORAGE, COPY_DST, COPY_SRC, MAP_READ } = GPUBufferUsage;
  const made = compileWGSL(device, "Arising reach", REACH).then((module) => {
    stats.pipelineBuilds++;
    return device.createComputePipelineAsync({
      label: "Arising reach",
      layout: "auto",
      compute: { module, entryPoint: "reach" }
    });
  });
  let pipeline = (
    /** @type {GPUComputePipeline | null} */
    null
  );
  let asked = null;
  async function answer({ tell, fail }, read, held) {
    try {
      await Promise.resolve();
      stats.readbacks++;
      await read.mapAsync(GPUMapMode.READ);
      const [depth] = new Float32Array(read.getMappedRange());
      tell(depth < 1 ? 50 * depth / (1 - depth) : 0);
    } catch (error) {
      fail(error);
    } finally {
      for (const buffer of held) gpu.free(buffer);
    }
  }
  return {
    /** Metres to what shows at a pixel of the picture; 0: the sky; null: another was asked for since. @returns {Promise<number|null>} */
    async at(x, y) {
      pipeline ??= await made;
      return new Promise((tell, fail) => {
        asked?.tell(null);
        asked = { at: [x, y], tell, fail };
      });
    },
    wanted: () => asked !== null,
    /** @param {GPUCommandEncoder} encoder @param {GPUTextureView} solids */
    encode(encoder, solids, width, height) {
      if (!asked || !pipeline) return;
      const one = asked;
      asked = null;
      const pixel = gpu.buffer({ label: "Arising reach pixel", size: 16, usage: UNIFORM | COPY_DST });
      const place = [Math.min(one.at[0], width - 1), Math.min(one.at[1], height - 1), 0, 0];
      device.queue.writeBuffer(pixel, 0, Uint32Array.from(place));
      const depth = gpu.buffer({ label: "Arising reach", size: 4, usage: STORAGE | COPY_SRC });
      const read = gpu.buffer({ label: "Arising reach read", size: 4, usage: COPY_DST | MAP_READ });
      const bound = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: solids },
          { binding: 1, resource: { buffer: pixel } },
          { binding: 2, resource: { buffer: depth } }
        ]
      });
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bound);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(depth, 0, read, 0, 4);
      void answer(one, read, [pixel, depth, read]);
    }
  };
}

// src/arising/bellstone-estuary.json
var bellstone_estuary_default = {
  provenance: { source: "src/landfall/scenes/bellstone-estuary.form", prelude: "src/landfall/prelude.form" },
  units: {
    position: "metres east and south",
    height: "metres",
    bearing: "degrees clockwise from north",
    windSpeed: "metres per second",
    visibility: "kilometres",
    materials: "sRGB",
    flowers: "linear light",
    rockAngle: "radians"
  },
  grid: { columns: 556, rows: 913, radialScale: 2, step: 0.011300692998524436 },
  sea: -13.65,
  groundAtEye: -1.65,
  eyeHeight: 1.7,
  latitude: 40,
  opening: { hour: 10, date: "2026-06-21" },
  growth: { grown: 1 },
  moons: 1,
  poses: ["lotus"],
  views: [
    { name: "Framed saddle", pan: 9, tilt: 8, fov: 40 },
    { name: "Single summit", pan: 26, tilt: 14, fov: 24 },
    { name: "Layered mountains", pan: 42, tilt: 11, fov: 32 },
    { name: "Boulder and mountain", pan: 63, tilt: 3, fov: 40 },
    { name: "Rolling grass hills", pan: 90, tilt: 9, fov: 30 },
    { name: "Wooded hillside", pan: 117, tilt: 5, fov: 38 },
    { name: "River valley", pan: 146, tilt: -2, fov: 27 },
    { name: "Rocky stream", pan: 159, tilt: -8, fov: 28 },
    { name: "Reflective bend", pan: 174, tilt: -6, fov: 21 },
    { name: "Solitary tree", pan: 195, tilt: -10, fov: 42 },
    { name: "River mouth", pan: 212, tilt: -5.5, fov: 17 },
    { name: "Sweeping coast", pan: 247.5, tilt: -6, fov: 48 },
    { name: "Open ocean", pan: 270, tilt: -5, fov: 34 },
    { name: "Rocky headland", pan: 285, tilt: -1, fov: 37 },
    { name: "Coastal hill", pan: 313, tilt: 10, fov: 32 },
    { name: "Woodland refuge", pan: 332, tilt: -6, fov: 55 },
    { name: "Grass and small stones", pan: 96, tilt: -28, fov: 58 },
    { name: "Woodland floor", pan: 339, tilt: -19, fov: 32 },
    { name: "Stream rocks and water", pan: 157.5, tilt: -8.7, fov: 10 },
    { name: "Headland rock face", pan: 287, tilt: -1, fov: 19 }
  ],
  scores: {
    anywhere: [
      { name: "Time as it is", passing: { rate: 1 } },
      { name: "A minute each second", passing: { rate: 60 } },
      { name: "A day in a minute", passing: { rate: 1440 } },
      { name: "Time running back", passing: { rate: -1e3 } },
      { name: "Ten breaths", breathing: { count: 10, inhale: 4, exhale: 6 } },
      { name: "The bell", bell: {} },
      {
        name: "A bell now and then",
        score: { contents: [{ bell: {} }, { silence: { duration: 600 } }], repeat: "forever" }
      }
    ],
    here: []
  },
  playing: [
    {
      name: "Yoga",
      score: {
        contents: [
          {
            score: {
              contents: [{ change: { poses: { "0": "lotus" } } }, { silence: { duration: 16.4 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "standing" } } }, { silence: { duration: 10.9 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "reach" } } }, { silence: { duration: 7 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "fold" } } }, { silence: { duration: 8.6 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "plank" } } }, { silence: { duration: 7.6 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "cobra" } } }, { silence: { duration: 9 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "dog" } } }, { silence: { duration: 9 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "fold" } } }, { silence: { duration: 8.3 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "reach" } } }, { silence: { duration: 9.2 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "standing" } } }, { silence: { duration: 7 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "tree" } } }, { silence: { duration: 8 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "warrior" } } }, { silence: { duration: 11.7 } }],
              repeat: 1
            }
          },
          {
            score: {
              contents: [{ change: { poses: { "0": "triangle" } } }, { silence: { duration: 8.6 } }],
              repeat: 1
            }
          }
        ],
        repeat: "forever"
      }
    },
    { name: "Three breaths", breathing: { count: 3, inhale: 4, exhale: 6 } }
  ],
  materials: {
    base: [0.3140830650917517, 0.39064294512971115, 0.15937952968794689],
    rock: [0.4686390719940227, 0.4276089361416342, 0.36615676782501305],
    rockAt: [0.9075712110370514, 0.2],
    snow: [0.9035586016407992, 0.9137240638674377, 0.9336567438283425],
    snowAt: [1700, 0.3],
    soil: [0.4812252985643192, 0.42223727572509484, 0.32604430067089524],
    pebbles: [0.5127371090533662, 0.48662481509563377, 0.4284659547559245],
    meadow: [0.3140830650917517, 0.39064294512971115, 0.15937952968794689]
  },
  weather: {
    cumulus: 0.28,
    windSpeed: 7.326819764473624,
    windFrom: 81.5,
    windGust: 0.75,
    visibility: 300,
    aurora: 0.45,
    mist: 0
  },
  meadow: {
    seed: 904324,
    height: [0.29, 0.81],
    where: {
      kind: "smoothstep",
      k: [0, 0.5],
      kids: [
        {
          kind: "inland",
          k: [
            2,
            0,
            -7000.000036373246,
            49999.99974705659,
            -2300.0000875933915,
            10000.00043147671,
            -1399.9999972617945,
            3999.999979680372,
            -899.9999091151581,
            1999.9997997084167,
            -599.9998062075671,
            999.9996743253879,
            -370.00008192715603,
            500.0001115428854,
            -304.9964974101369,
            431.97983351951547,
            -225.01033104177034,
            410.0166349362827,
            -149.98908215789555,
            397.9740760821389,
            -103.99181696246221,
            349.9767306619767,
            -85.99247753726875,
            279.9923281216868,
            -79.9950525040055,
            209.97828834163164,
            -78.01558142300657,
            150.02792758426756,
            -77.98931701019285,
            94.98461155515479,
            -64.00012793570205,
            40.00008010259191,
            -55,
            10103336092965664e-30,
            -74.99999993776363,
            -40.00000011669319,
            -155.00022191685383,
            -75.00010713143061,
            -340.0000809884428,
            -125.00002971140583,
            -494.99953371219954,
            -179.9998309602124,
            -515.0002633273156,
            -250.00012900355784,
            -419.99963372853784,
            -349.9996939382862,
            -290.0000799328104,
            -500.0001378349446,
            -369.9998326460667,
            -749.9996576285104,
            -550.0000520670288,
            -1200.000110070939,
            -999.9998474419054,
            -2499.999626368005,
            -2000.0000662744862,
            -5000.000181212702,
            -4300.000165760741,
            -12000.000423212767,
            -8000.000109734412,
            -50000.00038278185
          ],
          kids: []
        }
      ]
    },
    transmission: 0.9,
    flowers: [
      {
        petalCount: 4,
        petalWidth: 1.25,
        cup: 31.5,
        width: 0.0891,
        middleWidth: 0.17,
        petals: { color: [[0.80008, 0.074991, 0.020227], [0.80008, 0.074991, 0.020227]], transmission: 0.9 },
        middle: { color: [[0.01999, 0.015005, 0.019986], [0.01999, 0.015005, 0.019986]], transmission: 0.9 }
      },
      {
        petalCount: 5,
        petalWidth: 0.95,
        cup: 28.6,
        width: 0.046200000000000005,
        middleWidth: 0.24,
        petals: { color: [[0.90008, 0.56002, 0.02011], [0.90008, 0.56002, 0.02011]], transmission: 0.9 },
        middle: { color: [[0.59972, 0.36015, 99651e-7], [0.59972, 0.36015, 99651e-7]], transmission: 0.9 }
      },
      {
        petalCount: 10,
        petalWidth: 0.34,
        cup: 3.4,
        width: 0.0693,
        middleWidth: 0.3,
        petals: { color: [[0.77997, 0.77996, 0.72022], [0.77997, 0.77996, 0.72022]], transmission: 0.9 },
        middle: { color: [[0.75039, 0.4198, 0.02006], [0.75039, 0.4198, 0.02006]], transmission: 0.9 }
      },
      {
        petalCount: 8,
        petalWidth: 0.55,
        cup: 25.8,
        width: 0.05940000000000001,
        middleWidth: 0.24,
        petals: { color: [[0.084739, 0.13007, 0.79986], [0.084739, 0.13007, 0.79986]], transmission: 0.9 },
        middle: { color: [[0.089954, 0.030009, 0.31997], [0.089954, 0.030009, 0.31997]], transmission: 0.9 }
      },
      {
        petalCount: 5,
        petalWidth: 0.85,
        cup: 17.2,
        width: 0.066,
        middleWidth: 0.14,
        petals: { color: [[0.62013, 0.090014, 0.49983], [0.62013, 0.090014, 0.49983]], transmission: 0.9 },
        middle: { color: [[0.74996, 0.55004, 0.50001], [0.74996, 0.55004, 0.50001]], transmission: 0.9 }
      }
    ]
  },
  primarySummit: "summit",
  pins: [
    {
      name: "pass",
      x: 0,
      z: -11089.97,
      height: 748.245,
      bearing: 0,
      radiusFromEye: 11089.97,
      correction: -1232.6587499902475,
      radius: 800
    },
    {
      name: "summit",
      x: 3652.1241217396473,
      z: -8202.805051392566,
      height: 2914.743,
      bearing: 24.000000075000003,
      radiusFromEye: 8979.088,
      correction: 939.5005025579039,
      radius: 2500
    },
    {
      name: "ridge",
      x: 6676.958311420268,
      z: -7160.161177570013,
      height: 2372.408,
      bearing: 42.99999997499998,
      radiusFromEye: 9790.284999999998,
      correction: 390.94146683779945,
      radius: 2500
    },
    {
      name: "easternSummit",
      x: 7578.331828104652,
      z: -3533.834163459286,
      height: 1977.06,
      bearing: 65.00000002500002,
      radiusFromEye: 8361.764,
      correction: -2.145512776232408,
      radius: 2500
    },
    {
      name: "pass",
      x: 1086.0811928527073,
      z: 1174.9160150970965,
      height: 50,
      bearing: 137.25,
      radiusFromEye: 1600,
      correction: -2.4802864406523284,
      radius: 250
    },
    {
      name: "northTop",
      x: 1141.9079114945619,
      z: -1391.4188160529266,
      height: 235,
      bearing: 39.375,
      radiusFromEye: 1800,
      correction: 184.1953622173351,
      radius: 500
    },
    {
      name: "middleTop",
      x: 1215.4624004970956,
      z: -291.8067048198818,
      height: 180,
      bearing: 76.5,
      radiusFromEye: 1250,
      correction: 129.78185598827483,
      radius: 380
    },
    {
      name: "eastTop",
      x: 812.2668591637333,
      z: 112.35012017921346,
      height: 122,
      bearing: 97.875,
      radiusFromEye: 819.9999999999999,
      correction: 66.36306314911664,
      radius: 280
    },
    {
      name: "valleyTop",
      x: 1023.1681972249105,
      z: 626.9982776591389,
      height: 150,
      bearing: 121.5,
      radiusFromEye: 1200,
      correction: 93.72560389738628,
      radius: 380
    },
    {
      name: "nearTop",
      x: 519.9839619752906,
      z: 4.084028462129723,
      height: 52,
      bearing: 90.44999999999999,
      radiusFromEye: 519.9999999999999,
      correction: 5.9088312142608,
      radius: 170
    },
    {
      name: "backTop",
      x: 1435.4105035983132,
      z: 435.4270158816936,
      height: 225,
      bearing: 106.875,
      radiusFromEye: 1499.9999999999998,
      correction: 174.21295387224532,
      radius: 420
    },
    {
      name: "eye",
      x: 0,
      z: 0,
      height: -1.65,
      bearing: 0,
      radiusFromEye: 0,
      correction: 3.5566918528638785,
      radius: 12
    },
    {
      name: "control01",
      x: 0,
      z: -20,
      height: -1.15,
      bearing: 0,
      radiusFromEye: 20,
      correction: 2.5478613722170875,
      radius: 150
    },
    {
      name: "control02",
      x: 70.71067811865474,
      z: -70.71067811865476,
      height: 5,
      bearing: 45,
      radiusFromEye: 100,
      correction: 8.342024459736255,
      radius: 150
    },
    {
      name: "control03",
      x: 20,
      z: -12246467991473533e-31,
      height: -0.25,
      bearing: 90,
      radiusFromEye: 20,
      correction: 2.4669871901733975,
      radius: 150
    },
    {
      name: "control04",
      x: 100,
      z: -6123233995736766e-30,
      height: 4,
      bearing: 90,
      radiusFromEye: 100,
      correction: 4.446391331407167,
      radius: 150
    },
    {
      name: "control06",
      x: 92.38795325112868,
      z: 38.268343236508976,
      height: 13.35,
      bearing: 112.5,
      radiusFromEye: 100.00000000000001,
      correction: 11.406535879388311,
      radius: 150
    },
    {
      name: "control07",
      x: 14.142135623730951,
      z: 14.14213562373095,
      height: -6.15,
      bearing: 135,
      radiusFromEye: 20,
      correction: -2.301504901454999,
      radius: 150
    },
    {
      name: "control08",
      x: 24492935982947065e-31,
      z: 20,
      height: -7.25,
      bearing: 180,
      radiusFromEye: 20,
      correction: -2.626208025754619,
      radius: 150
    },
    {
      name: "control09",
      x: -7.653668647301784,
      z: 18.47759065022574,
      height: -7.45,
      bearing: 202.49999999999997,
      radiusFromEye: 19.999999999999996,
      correction: -2.5989786143972315,
      radius: 150
    },
    {
      name: "control10",
      x: -40,
      z: 7347880794884118e-30,
      height: -10.75,
      bearing: 270,
      radiusFromEye: 40,
      correction: -0.6759746824484267,
      radius: 150
    },
    {
      name: "control11",
      x: -14.142135623730955,
      z: -14.142135623730947,
      height: -2.15,
      bearing: 315,
      radiusFromEye: 20,
      correction: 1.4985398874465643,
      radius: 150
    },
    {
      name: "control12",
      x: -38.268343236508954,
      z: -92.38795325112868,
      height: 10.35,
      bearing: 337.5,
      radiusFromEye: 99.99999999999999,
      correction: 11.442847812304567,
      radius: 150
    },
    {
      name: "meadowFold",
      x: 74.07662554463533,
      z: -11.732584878017319,
      height: 8,
      bearing: 81,
      radiusFromEye: 75,
      correction: 7.514087472994504,
      radius: 33
    },
    {
      name: "southeast",
      x: 214.66081201888062,
      z: 100.09798043614467,
      height: 33.646,
      bearing: 114.99999997499998,
      radiusFromEye: 236.85200000000003,
      correction: 31.419464402081648,
      radius: 150
    },
    {
      name: "northwest",
      x: -71.47227187351623,
      z: -66.64897170428199,
      height: 24.137,
      bearing: 312.9999999749999,
      radiusFromEye: 97.72600000000001,
      correction: 25.551069889567287,
      radius: 150
    },
    {
      name: "coastalHill",
      x: -83.5997703545518,
      z: -136.42242629665478,
      height: 34,
      bearing: 328.5,
      radiusFromEye: 160,
      correction: 32.914535891236376,
      radius: 70
    },
    {
      name: "headlandHill",
      x: -285.6318083256401,
      z: -184.43012246546053,
      height: 40,
      bearing: 302.85,
      radiusFromEye: 339.99999999999994,
      correction: 46.23169636811275,
      radius: 150
    }
  ],
  detail: { wavelength: 90, height: 5, octaves: 9, seed: 1 },
  ranges: [
    {
      name: "alpine",
      sector: { from: 337.5, to: 97, near: 3500, far: 3e4, edge: 2600 },
      scatter: {
        number: 4,
        spacing: 2600,
        evenness: 0.35,
        reachIn: 1500,
        reachOut: 3e3,
        massRadius: [1800, 3200],
        massHeight: [0.55, 1.05]
      },
      cones: [
        [7349.46714323014, 532.144379382953, 2171, 2803.706430317834],
        [4878.753218473867, -5005.411035101861, 2313, 2622.3249251954257],
        [7621.956192981452, -1924.7646043542773, 2313, 2622.3249251954257],
        [6482.6940624043345, -5189.902146020904, 2675, 2315.59369051829],
        [6805.667412048206, -3560.7732673641294, 2675, 2315.59369051829],
        [1932.4107558932155, -6906.200813921168, 1642, 2491.399510577321],
        [210.55947663262486, -7527.345116203651, 2950, 2888.1925154011697],
        [9402.306204522029, 341.4747049100697, 2171, 2803.706430317834],
        [-2187.5664555467665, -7658.4540432319045, 1695, 2254.984999122098],
        [3420.2417335938662, -6340.346076106653, 2675, 2315.59369051829],
        [5014.4566849805415, -7442.460846668109, 3070, 2871.1502817925066],
        [9736.32472641766, -1610.377027373761, 2171, 2803.706430317834],
        [7554.4958740938455, -6683.089958736673, 2675, 2315.59369051829],
        [9851.359303761274, -3474.3748256005347, 3070, 2871.1502817925066],
        [8766.779426299036, -4995.599643979222, 2313, 2622.3249251954257],
        [41.56354903243482, -10163.738103630021, 1642, 2491.399510577321],
        [1594.9323383159935, -8461.583166290075, 2171, 2803.706430317834],
        [1941.7340382467955, -10346.371892374009, 2171, 2803.706430317834],
        [11329.924751631916, 1294.8819630313665, 2171, 2803.706430317834],
        [12856.95422408171, 671.5774129610509, 2681, 1822.2361714579165],
        [-1838.2899284362793, -9422.497743973508, 1695, 2254.984999122098],
        [3756.0889326501638, -9279.322296986356, 2313, 2622.3249251954257],
        [5116.260402649641, -10286.156373983249, 2681, 1822.2361714579165],
        [12676.852266816422, -1598.4191567637026, 2950, 2888.1925154011697],
        [11390.608464274555, -532.8872301615775, 1642, 2491.399510577321],
        [11171.37441537343, -2594.311587093398, 2313, 2622.3249251954257],
        [10365.305387880653, -7791.16246975027, 2675, 2315.59369051829],
        [10148.149404348806, -6069.677916169167, 1695, 2254.984999122098],
        [-3868.113204045221, -9466.718620993197, 2681, 1822.2361714579165],
        [6823.688599048182, -8245.298825018108, 2950, 2888.1925154011697],
        [7309.219000209123, -9856.123751355335, 1695, 2254.984999122098],
        [12217.029576236382, -4967.6985912024975, 2171, 2803.706430317834],
        [12807.715142983943, -3418.3408697135746, 2681, 1822.2361714579165],
        [2594.634574931115, -12086.141681764275, 2950, 2888.1925154011697],
        [1131.9065062794834, -12821.04991870001, 2171, 2803.706430317834],
        [9468.18189821206, -10236.327959503978, 2313, 2622.3249251954257],
        [8696.804556529969, -8285.527451243252, 1642, 2491.399510577321],
        [11846.370336180553, -7102.643778175116, 2313, 2622.3249251954257],
        [-960.196435265243, -12357.189370132983, 3070, 2871.1502817925066],
        [-2323.2917446643114, -11317.361113335937, 1695, 2254.984999122098],
        [4463.560493057594, -12886.66810207069, 2171, 2803.706430317834],
        [-4388.426325004548, -12149.976919265464, 2313, 2622.3249251954257],
        [-2881.7661982495338, -12920.543022081256, 3070, 2871.1502817925066],
        [6091.727011464536, -12072.393429046497, 2681, 1822.2361714579165],
        [7851.349995099008, -11577.418632432818, 2681, 1822.2361714579165],
        [2366.174290701747, -13880.005677882582, 2313, 2622.3249251954257],
        [10.885362140834332, -13971.357733663172, 2950, 2888.1925154011697]
      ],
      blur: 120,
      curve: { power: 1.1, contrast: 1.1, referenceHeight: 2928.393 },
      gullies: {
        scale: 700,
        octaves: 6,
        gain: 0.5,
        depth: 292.83930000000004,
        sharpness: 0.9,
        branching: 0.6,
        slopeDegrees: 3,
        seed: 0
      },
      erosion: 40,
      dilation: 40,
      crest: {
        radius: 1800,
        height: 1990.71,
        falloff: 0.8,
        points: [
          [7578.331828104652, -3533.834163459286],
          [7511.04519260799, -3844.292359809148],
          [7456.5677240283, -4168.27392098914],
          [7410.629700059923, -4501.27105872255],
          [7368.961398397203, -4838.775984732671],
          [7327.293096734483, -5176.280910742791],
          [7281.355072766106, -5509.2780484762025],
          [7226.877604186416, -5833.259609656193],
          [7159.590968689755, -6143.717806006054],
          [7075.225443970466, -6436.144849249077],
          [6969.5113077228925, -6706.032951108552],
          [6838.17883764138, -6948.874323307767],
          [6676.958311420268, -7160.161177570013],
          [6498.624317571561, -7320.988889546574],
          [6294.712159679548, -7448.420555341935],
          [6068.873349395875, -7548.441858492749],
          [5824.759398372189, -7627.038482535662],
          [5566.021818260133, -7690.196111007328],
          [5296.3121207113545, -7743.900427444393],
          [5019.281817377498, -7794.137115383508],
          [4738.582419910209, -7846.891858361322],
          [4457.865439961135, -7908.150339914486],
          [4180.782389181919, -7983.898243579648],
          [3910.984779224208, -8080.121252893458],
          [3652.1241217396473, -8202.805051392566],
          [3347.9094303325746, -8381.018550367497],
          [3043.6499671321826, -8580.885853996797],
          [2739.3521281089447, -8799.31356161556],
          [2435.022309233335, -9033.208272558873],
          [2130.666906475828, -9279.476586161829],
          [1826.2923158068982, -9535.025101759513],
          [1521.9049331970195, -9796.76041868702],
          [1217.5111546166681, -10061.589136279437],
          [913.1173760363143, -10326.417853871853],
          [608.7299934264366, -10588.15317079936],
          [304.3554027575071, -10843.701686397044],
          [0, -11089.97]
        ]
      }
    },
    {
      name: "hills",
      sector: { from: 15, to: 150, near: 480, far: 2800, edge: 300 },
      scatter: {
        number: 7,
        spacing: 420,
        evenness: 0.45,
        reachIn: 400,
        reachOut: 1100,
        massRadius: [300, 600],
        massHeight: [0.25, 0.5]
      },
      cones: [
        [396.0741268610582, 394.2018731776625, 86, 515.0799493538216],
        [331.0894008586183, -368.94819469191134, 86, 515.0799493538216],
        [604.0983692323789, 2.0234806509688497, 86, 515.0799493538216],
        [754.893198008649, 388.17446243483573, 108, 304.76489388383925],
        [411.29955366253853, 687.3589623346925, 107, 410.48436225391924],
        [660.6443940103054, -382.372243325226, 108, 304.76489388383925],
        [823.1141910329461, 708.043213239871, 86, 515.0799493538216],
        [417.5313064735383, -751.0221872432157, 66, 397.4967855261639],
        [1137.6804365683347, 287.3426911281422, 107, 410.48436225391924],
        [971.038695462048, 58.73138766735792, 86, 515.0799493538216],
        [1258.014698959887, 26.14612211007625, 66, 397.4967855261639],
        [728.1368624931201, -739.190463242121, 119, 533.1841104431078],
        [1199.3731501232833, -282.1595116518438, 92, 476.2124839704484],
        [919.0200367290527, -224.46297167334706, 108, 304.76489388383925],
        [1096.7351259710267, 784.2135679721832, 107, 410.48436225391924],
        [1254.9344435194507, 550.4703483078629, 86, 515.0799493538216],
        [832.5716810580343, 1178.4909318108112, 92, 476.2124839704484],
        [561.9272058131173, 967.2898953594267, 63, 448.1570379808545],
        [1138.2874155091122, -662.1005684696138, 124, 529.5322032412514],
        [1197.386498521082, 1060.169964088127, 86, 515.0799493538216],
        [285.90753697324544, -1028.2460860256106, 124, 529.5322032412514],
        [1637.2748824814335, 71.77326086908579, 108, 304.76489388383925],
        [1556.6239949455485, 378.6713108746335, 66, 397.4967855261639],
        [615.1280633406714, -1002.9330854862928, 119, 533.1841104431078],
        [801.6925583593547, -1215.5766370519996, 66, 397.4967855261639],
        [1498.6360187083483, -245.1542569231242, 119, 533.1841104431078],
        [1634.681134102866, 805.0905408896506, 119, 533.1841104431078],
        [1041.641638004221, -940.8730616793036, 86, 515.0799493538216],
        [1178.5475004231557, -1231.3660706486553, 63, 448.1570379808545],
        [1616.965943109244, -825.6506582116708, 92, 476.2124839704484],
        [1656.7676939349622, -523.0396353174001, 66, 397.4967855261639],
        [1492.032399661839, 1242.8044195566326, 86, 515.0799493538216],
        [1161.8926627049223, 1436.5814268775284, 92, 476.2124839704484],
        [924.7412357060239, 1593.3892077254131, 66, 397.4967855261639],
        [411.5454583475366, -1399.0729317488149, 108, 304.76489388383925],
        [2095.458549913019, 301.2140568578616, 66, 397.4967855261639],
        [1994.0461203223094, 30.80896407365799, 86, 515.0799493538216],
        [716.9786049658433, -1507.0263617718592, 119, 533.1841104431078],
        [1870.9009915636852, -309.75122365169227, 124, 529.5322032412514],
        [1901.6382459830493, 537.5301664369181, 124, 529.5322032412514],
        [1979.3312151823193, 812.0702834101394, 108, 304.76489388383925],
        [1468.3693786058575, -1123.0934873828664, 66, 397.4967855261639],
        [1530.9210672508925, 1533.7146819010377, 66, 397.4967855261639],
        [1093.5803658748046, -1542.1402918361127, 63, 448.1570379808545],
        [2061.1659444635734, -826.4667423209175, 108, 304.76489388383925],
        [2089.9162553809583, -507.2393896942958, 108, 304.76489388383925],
        [1816.8944250326604, 1236.5803783759475, 66, 397.4967855261639],
        [2076.14672140684, 1118.101213099435, 66, 397.4967855261639],
        [1234.2379292054102, 1791.5047497069463, 108, 304.76489388383925],
        [1222.5064010499045, 2094.875999512151, 119, 533.1841104431078],
        [1404.1114586032927, -1543.8622694509104, 63, 448.1570379808545],
        [1668.6285894317552, -1385.2172716939822, 86, 515.0799493538216],
        [1895.8750166650862, -1175.387230021879, 108, 304.76489388383925],
        [2317.841852917336, 81.3623716821894, 124, 529.5322032412514],
        [2513.2774360477924, 301.4974737446755, 92, 476.2124839704484],
        [1815.7558570895344, 1573.3616549475119, 124, 529.5322032412514],
        [2078.562857815996, 1442.6265532476828, 119, 533.1841104431078],
        [1653.015060313046, 1987.9852427076548, 86, 515.0799493538216],
        [694.6223621070385, -2002.1049569640309, 107, 410.48436225391924],
        [475.55990205612034, -1764.0452739782631, 108, 304.76489388383925],
        [2297.130730901845, -273.8357319077477, 63, 448.1570379808545],
        [2395.1617761561647, 622.141954516992, 86, 515.0799493538216],
        [1170.0123588368297, -1827.3513385327533, 63, 448.1570379808545],
        [1026.1511804815382, -2086.318977079354, 92, 476.2124839704484],
        [871.2058282736689, -1770.2674747724086, 86, 515.0799493538216],
        [2447.062919852324, -761.6522105131298, 119, 533.1841104431078],
        [2377.3274201340973, 1094.7171625681221, 119, 533.1841104431078],
        [1984.361852137372, -1570.9607580536976, 108, 304.76489388383925],
        [1959.2569378064945, 1893.2472842093557, 124, 529.5322032412514],
        [1669.3752413894981, -1843.5255953902379, 63, 448.1570379808545],
        [1477.8479096665978, -2053.1495081959292, 63, 448.1570379808545],
        [2465.484937503934, -1201.188860326074, 119, 533.1841104431078],
        [2185.9280295995995, -1166.992343296297, 107, 410.48436225391924],
        [2377.194963837974, 1468.2254668325186, 66, 397.4967855261639],
        [1502.786714443937, 2336.672661686316, 66, 397.4967855261639],
        [2756.149567309767, 75.54486269596964, 86, 515.0799493538216],
        [647.740297014825, -2375.170252220705, 63, 448.1570379808545],
        [2768.2835648255423, -408.98471967782825, 63, 448.1570379808545],
        [2542.3064028052613, -129.808628722094, 108, 304.76489388383925],
        [2728.1373820407316, 567.9998073354363, 108, 304.76489388383925],
        [2638.9638040820137, 836.8035408714786, 119, 533.1841104431078],
        [1051.337916716002, -2444.7175943199545, 119, 533.1841104431078],
        [1959.5441746199504, -1918.8845698535442, 124, 529.5322032412514],
        [2352.024642736651, -1459.5376214710996, 119, 533.1841104431078],
        [2217.8561530681327, 1703.2698717573658, 66, 397.4967855261639],
        [1437.7708017127588, -2347.9525125352666, 107, 410.48436225391924],
        [817.4891571421176, -2659.592065969482, 86, 515.0799493538216],
        [1777.8309386176988, -2149.739923705347, 63, 448.1570379808545]
      ],
      blur: 45,
      curve: { power: 1.05, contrast: 1, referenceHeight: 248.65 },
      gullies: {
        scale: 230,
        octaves: 6,
        gain: 0.5,
        depth: 37.2975,
        sharpness: 0.9,
        branching: 0.6,
        slopeDegrees: 3,
        seed: 0
      },
      erosion: 14,
      dilation: 14,
      crest: {
        radius: 240,
        height: 65.65,
        falloff: 1,
        points: [
          [1215.4624004970956, -291.8067048198818],
          [1209.371006314269, -390.44292649856567],
          [1203.342033787162, -500.53676848331725],
          [1197.3546756972019, -618.2690240054469],
          [1191.3881248258149, -739.8204862962657],
          [1185.421573954428, -861.3719485870851],
          [1179.434215864468, -979.1042041092145],
          [1173.405243337361, -1089.1980460939665],
          [1167.3138491545342, -1187.83426777265],
          [1161.1392260974144, -1271.1936623765773],
          [1154.8605669474277, -1335.4570231370585],
          [1148.4570644860014, -1376.8051432854045],
          [1141.9079114945619, -1391.4188160529266],
          [1128.5157035890843, -1354.062395530706],
          [1107.8737981157508, -1250.5403679140866],
          [1082.347862438537, -1093.565415115727],
          [1054.3035639214174, -895.8502190482861],
          [1026.1065699283683, -670.1074616244221],
          [1000.1225478233645, -429.04982475679384],
          [978.7171649703812, -185.38999035806012],
          [964.2560887333939, 48.15935965912013],
          [959.104986476378, 258.8855433820887],
          [965.6295255633086, 434.07587889818734],
          [986.195373358161, 561.0176842947569],
          [1023.1681972249105, 626.9982776591389],
          [1049.5624362663002, 637.0984202986606],
          [1083.8637743419467, 638.5366582922263],
          [1124.1342246410127, 632.4898676997514],
          [1168.4358003526602, 620.1349245811513],
          [1214.8305146660527, 602.6487049963414],
          [1261.3803807703523, 581.2080850052372],
          [1306.1474118547221, 556.989940667754],
          [1347.1936211083246, 531.1711480438073],
          [1382.581021720322, 504.9285831933126],
          [1410.3716268798778, 479.43912217618504],
          [1428.6274497761538, 455.8796410523402],
          [1435.4105035983132, 435.4270158816936],
          [1426.82979090122, 411.1893984306643],
          [1401.804510173295, 384.8027081918341],
          [1362.9035995871086, 356.7651875184061],
          [1312.695997315231, 327.57507876358403],
          [1253.7506415302314, 297.7306242805708],
          [1188.6364704046816, 267.7300664225702],
          [1119.92242211115, 238.0716475427851],
          [1050.177434822208, 209.25360999441926],
          [981.9704467104251, 181.77419613067582],
          [917.8703959483717, 156.13164830475813],
          [860.4462207086176, 132.82420886986958],
          [812.2668591637333, 112.35012017921348],
          [783.2753795130945, 98.90533266072939],
          [753.5296350634567, 84.16778218035479],
          [723.5087000664253, 68.76653107440568],
          [693.6916487736053, 53.33064167919783],
          [664.5575554366022, 38.48917633104725],
          [636.5854943070212, 24.871197366269755],
          [610.2545396364674, 13.105767121181255],
          [586.0437656765461, 3.821947932097629],
          [564.4322466788624, -2.351197864665256],
          [545.8990568950219, -4.784607932791435],
          [530.9232705766295, -2.849219935965067],
          [519.9839619752906, 4.084028462129723],
          [512.4808337765194, 36.21727104018839],
          [523.9568104737759, 91.06386704753565],
          [551.7005913676276, 165.3790517085589],
          [593.0008757586419, 255.91806024764526],
          [645.1463629473861, 359.4361278891825],
          [705.4257522344282, 472.68848985755767],
          [771.1277429203352, 592.4303813771581],
          [839.5410343056745, 715.4170376723707],
          [907.9543256910141, 838.403693967584],
          [973.656316376921, 958.1455854871845],
          [1033.9357056639628, 1071.3979474555592],
          [1086.0811928527073, 1174.9160150970965]
        ]
      }
    }
  ],
  shore: {
    level: -13.65,
    bank: 40,
    beach: 0.075,
    lip: 30,
    depth: 500,
    closed: false,
    points: [
      [-7000.000036373246, 49999.99974705659],
      [-2300.0000875933915, 10000.00043147671],
      [-1399.9999972617945, 3999.999979680372],
      [-899.9999091151581, 1999.9997997084167],
      [-599.9998062075671, 999.9996743253879],
      [-370.00008192715603, 500.0001115428854],
      [-304.9964974101369, 431.97983351951547],
      [-225.01033104177034, 410.0166349362827],
      [-149.98908215789555, 397.9740760821389],
      [-103.99181696246221, 349.9767306619767],
      [-85.99247753726875, 279.9923281216868],
      [-79.9950525040055, 209.97828834163164],
      [-78.01558142300657, 150.02792758426756],
      [-77.98931701019285, 94.98461155515479],
      [-64.00012793570205, 40.00008010259191],
      [-55, 10103336092965664e-30],
      [-74.99999993776363, -40.00000011669319],
      [-155.00022191685383, -75.00010713143061],
      [-340.0000809884428, -125.00002971140583],
      [-494.99953371219954, -179.9998309602124],
      [-515.0002633273156, -250.00012900355784],
      [-419.99963372853784, -349.9996939382862],
      [-290.0000799328104, -500.0001378349446],
      [-369.9998326460667, -749.9996576285104],
      [-550.0000520670288, -1200.000110070939],
      [-999.9998474419054, -2499.999626368005],
      [-2000.0000662744862, -5000.000181212702],
      [-4300.000165760741, -12000.000423212767],
      [-8000.000109734412, -50000.00038278185]
    ],
    authored: {
      knots: [
        [-7000.000036373246, 49999.99974705659],
        [-2300.0000875933915, 10000.00043147671],
        [-1399.9999972617945, 3999.999979680372],
        [-899.9999091151581, 1999.9997997084167],
        [-599.9998062075671, 999.9996743253879],
        [-370.00008192715603, 500.0001115428854],
        [-304.9964974101369, 431.97983351951547],
        [-225.01033104177034, 410.0166349362827],
        [-149.98908215789555, 397.9740760821389],
        [-103.99181696246221, 349.9767306619767],
        [-85.99247753726875, 279.9923281216868],
        [-79.9950525040055, 209.97828834163164],
        [-78.01558142300657, 150.02792758426756],
        [-77.98931701019285, 94.98461155515479],
        [-64.00012793570205, 40.00008010259191],
        [-55, 10103336092965664e-30],
        [-74.99999993776363, -40.00000011669319],
        [-155.00022191685383, -75.00010713143061],
        [-340.0000809884428, -125.00002971140583],
        [-494.99953371219954, -179.9998309602124],
        [-515.0002633273156, -250.00012900355784],
        [-419.99963372853784, -349.9996939382862],
        [-290.0000799328104, -500.0001378349446],
        [-369.9998326460667, -749.9996576285104],
        [-550.0000520670288, -1200.000110070939],
        [-999.9998474419054, -2499.999626368005],
        [-2000.0000662744862, -5000.000181212702],
        [-4300.000165760741, -12000.000423212767],
        [-8000.000109734412, -50000.00038278185]
      ],
      closed: false,
      sections: {}
    }
  },
  river: {
    implicit: true,
    sections: [
      [4999.999894878772, 2199.9999570936984, 1.5, 0.4, 150, 0],
      [4699.484656738346, 2033.4316351340253, 1.625, 0.41250000000000003, 150, 0],
      [4398.625831737469, 1864.151060469678, 1.75, 0.42500000000000004, 150, 0],
      [4098.454180457494, 1700.2949912146792, 1.875, 0.4375, 150, 0],
      [3800.000463479775, 1550.0001854830523, 2, 0.45, 150, 0],
      [3521.546651304525, 1422.6968418657839, 2.125, 0.4625, 148.75, 0],
      [3243.1840851009274, 1304.4204858143967, 2.25, 0.475, 147.5, 0],
      [2968.2296038957124, 1196.4339393983607, 2.375, 0.4875, 146.25, 0],
      [2700.000046715607, 1100.0000246871452, 2.5, 0.5, 145, 0],
      [2465.460163126099, 1028.6439551184135, 2.625, 0.5375, 143.75, 0],
      [2233.3932140401585, 968.8814771164386, 2.75, 0.575, 142.5, 0],
      [2009.6296869845266, 912.1782745897341, 2.875, 0.6125, 141.25, 0],
      [1800.000069485948, 850.0000314468125, 3, 0.65, 140, 0],
      [1638.9539034285528, 791.368482293431, 3.25, 0.7125, 132.5, 0],
      [1487.4108928625715, 730.0098311748625, 3.5, 0.775, 125, 0],
      [1342.1625340069781, 668.6463135303759, 3.75, 0.8375, 117.5, 0],
      [1200.0003230807479, 610.0001647992407, 4, 0.9, 110, 0],
      [1073.9013643310693, 557.5623470224838, 4.25, 0.9500000000000001, 105, 0],
      [950.3759664219667, 504.72443848603206, 4.5, 1, 100, 0],
      [831.662743973658, 457.02439729200233, 4.75, 1.05, 95, 0],
      [720.0003116063613, 420.0001815425116, 5, 1.1, 90, 0],
      [638.5104425285266, 404.04012798794565, 5.25, 1.125, 83.75, 0],
      [560.1226963294426, 396.1775378298308, 5.5, 1.15, 77.5, 0],
      [486.6736652462806, 387.72621094998806, 5.75, 1.175, 71.25, 0],
      [419.99994151621075, 369.99994723023883, 6, 1.2, 65, 0],
      [370.02617623259954, 345.18735484195065, 5.875, 1.2, 60.75, 0],
      [324.50291641949036, 314.93127328223574, 5.75, 1.2, 56.5, 0],
      [282.9782339973422, 282.2095933197009, 5.625, 1.2, 52.25, 0],
      [245.000200886614, 250.0002057229529, 5.5, 1.2, 48, 0],
      [216.80524274591582, 222.53639514059492, 5.375, 1.175, 45.5, 0],
      [191.53342452502312, 193.6069308982562, 5.25, 1.15, 43, 0],
      [167.99495017749604, 166.62405855175126, 5.125, 1.125, 40.5, 0],
      [145.00002365689463, 145.00002365689463, 5, 1.1, 38, 0],
      [128.9695210050355, 134.87879462070816, 5, 1.0750000000000002, 36, 0],
      [113.1400191686092, 127.49726437059428, 5, 1.05, 34, 0],
      [98.24047191690957, 120.61705292826261, 5, 1.025, 32, 0],
      [84.99983301923037, 111.99978031542274, 5, 1, 30, 0],
      [74.94289366627876, 101.56015136516505, 5.375, 0.95, 30.25, 0],
      [66.23817457678524, 89.7598437026442, 5.75, 0.9, 30.5, 0],
      [58.2629539637333, 78.27765061127994, 6.125, 0.8500000000000001, 30.75, 0],
      [50.39451004010647, 68.79236537449201, 6.5, 0.8, 31, 0],
      [44.85217616356134, 63.87873404373213, 6.25, 0.7625000000000001, 29.25, 0],
      [39.43675877089983, 59.829159875350655, 6, 0.7250000000000001, 27.5, 0],
      [34.22382311726764, 56.137886026906244, 5.75, 0.6875, 25.75, 0],
      [29.288934457810466, 52.299155655957605, 5.5, 0.65, 24, 0],
      [25.278078093957237, 48.49300189164687, 5.375, 0.625, 22.75, 0],
      [21.536697071926394, 44.56561703744747, 5.25, 0.6000000000000001, 21.5, 0],
      [17.849208602324964, 40.9302328808533, 5.125, 0.5750000000000001, 20.25, 0],
      [14.00002989575998, 38.000081209358314, 5, 0.55, 19, 0],
      [10.614331605085573, 36.069741091615, 6.25, 0.9625000000000001, 19.75, 0],
      [7.177253556680849, 34.49186673327578, 7.5, 1.375, 20.5, 0],
      [3.651556203875696, 33.41807931063824, 8.75, 1.7875, 21.25, 0],
      [3782142611140643e-30, 33, 10, 2.2, 22, 0],
      [-4.32909808389631, 33.473919202322, 9.5, 2.0500000000000003, 22, 0],
      [-8.83387096117228, 34.808582512576955, 9, 1.9000000000000001, 22, 0],
      [-13.4216598372945, 36.738849424707496, 8.5, 1.75, 22, 0],
      [-17.9998059177296, 38.99957943265628, 8, 1.6, 22, 0],
      [-23.452291562676045, 42.237607063952275, 7.5, 1.5375, 22, 0],
      [-28.934018783735524, 46.168662308615495, 7, 1.475, 22, 0],
      [-34.44863622688352, 50.51520999765337, 6.5, 1.4125, 22, 0],
      [-39.99979253809555, 54.99971496207336, 6, 1.35, 22, 0],
      [-46.3901092635352, 60.0218635915, 6.125, 1.3375000000000001, 22.25, 0],
      [-52.96042615333519, 65.28968506481905, 6.25, 1.3250000000000002, 22.5, 0],
      [-59.30046874129736, 70.91258163591826, 6.375, 1.3125, 22.75, 0],
      [-64.9999625612236, 76.99995555868541, 6.5, 1.3, 23, 0],
      [-69.61817265347788, 83.85200914351266, 6.875, 1.35, 23.5, 0],
      [-73.46477068146794, 91.30283038830895, 7.25, 1.4, 24, 0],
      [-77.32898559002825, 98.85224021996576, 7.625, 1.45, 24.5, 0],
      [-82.00004632399332, 106.00005956537453, 8, 1.5, 25, 0],
      [-88.05333577875236, 113.0090409077155, 8.75, 1.575, 26.25, 0],
      [-94.73389641006679, 119.64714129737277, 9.5, 1.65, 27.5, 0],
      [-102.0475361344737, 126.21170490893358, 10.25, 1.725, 28.75, 0],
      [-110.00006286851014, 133.00007591698517, 11, 1.8, 30, 0],
      [-121.37522292912863, 142.04128518301417, 12.25, 1.9000000000000001, 32, 0],
      [-134.0376414840734, 151.34214875599838, 13.5, 2, 34, 0],
      [-147.18119487829247, 160.721893163849, 14.75, 2.1, 36, 0],
      [-159.99975945673393, 169.99974493447712, 16, 2.2, 38, 0],
      [-172.11853674630396, 178.96765071009992, 16, 2.2, 38, 0],
      [-184.16945162413717, 187.88535406729596, 16, 2.2, 38, 0],
      [-196.19322153727563, 196.78297645712132, 16, 2.2, 38, 0],
      [-208.2305639327615, 205.690639330632, 16, 2.2, 38, 0]
    ],
    authored: {
      knots: [
        [4999.999894878772, 2199.9999570936984],
        [3800.000463479775, 1550.0001854830523],
        [2700.000046715607, 1100.0000246871452],
        [1800.000069485948, 850.0000314468125],
        [1200.0003230807479, 610.0001647992407],
        [720.0003116063613, 420.0001815425116],
        [419.99994151621075, 369.99994723023883],
        [245.000200886614, 250.0002057229529],
        [145.00002365689463, 145.00002365689463],
        [84.99983301923037, 111.99978031542274],
        [50.39451004010647, 68.79236537449201],
        [29.288934457810466, 52.299155655957605],
        [14.00002989575998, 38.000081209358314],
        [40413344371862654e-31, 33],
        [-17.9998059177296, 38.99957943265628],
        [-39.99979253809555, 54.99971496207336],
        [-64.9999625612236, 76.99995555868541],
        [-82.00004632399332, 106.00005956537453],
        [-110.00006286851014, 133.00007591698517],
        [-159.99975945673393, 169.99974493447712],
        [-208.2305639327615, 205.690639330632]
      ],
      closed: false,
      sections: {
        depth: [
          0.4,
          0.45,
          0.5,
          0.65,
          0.9,
          1.1,
          1.2,
          1.2,
          1.1,
          1,
          0.8,
          0.65,
          0.55,
          2.2,
          1.6,
          1.35,
          1.3,
          1.5,
          1.8,
          2.2,
          2.2
        ],
        valleyWidth: [300, 300, 290, 280, 220, 180, 130, 96, 76, 60, 62, 48, 38, 44, 44, 44, 46, 50, 60, 76, 76],
        width: [3, 4, 5, 6, 8, 10, 12, 11, 10, 10, 13, 11, 10, 20, 16, 12, 13, 16, 22, 32, 32]
      }
    }
  }
};

// src/arising/shape.js
var { columns, rows, radialScale, step } = bellstone_estuary_default.grid;
var nodes = columns * rows;
var heightBytes = nodes * Float32Array.BYTES_PER_ELEMENT;
var levelCount = bellstone_estuary_default.river.sections.length;
var levelBytes = 2 * levelCount * Float32Array.BYTES_PER_ELEMENT;
var workgroups = Math.ceil(nodes / 64);

// src/arising/flowers.js
var TUFT = 3;
var FLOWER_SHARE = 0.6;
var FLOWERS = { label: "flowers", bytes: 24, corners: [84, 33, 9], most: [5e4, 16e4, 12e4], binding: 5 };
var KINDS = bellstone_estuary_default.meadow.flowers;
var SEEN = 1.515 * KINDS.reduce((all, one) => all + one.width, 0) / Math.max(KINDS.length, 1);
var WIDEST = 1.1223 * Math.max(0, ...KINDS.map((one) => one.width));
function flowersOf(group, { rings: rings2, px }) {
  const ring = rings2[group.ring];
  const pixel = ring.near * px + 1e-9;
  if (SEEN / pixel < 2.1) return null;
  const tufts = Math.min(group.slots / TUFT, FLOWER_SHARE * ring.most * ring.sub ** 2 / TUFT + ring.sub ** 2);
  const size = WIDEST / pixel;
  const shape = size > 40 ? 0 : size > 6 ? 1 : 2;
  return { first: group.first, count: group.count, many: Math.ceil(tufts), shape };
}

// src/arising/picked.js
var MOST_JOBS = 256;
var ROW = 1024;
var DRAWS = 64;
function createPicked(device, stats, { label, bytes, corners, most, binding }, short) {
  const { VERTEX, COMPUTE } = GPUShaderStage;
  const gpu = allocator(device, stats);
  const picks = device.createBindGroupLayout({
    label: `Arising ${label} picked`,
    entries: [
      { binding: 0, visibility: COMPUTE, buffer: { type: "read-only-storage" } },
      { binding: 1, visibility: COMPUTE, buffer: { type: "read-only-storage" } },
      { binding: 2, visibility: COMPUTE, buffer: { type: "storage" } },
      { binding, visibility: COMPUTE, buffer: { type: "storage" } },
      { binding: 9, visibility: COMPUTE, texture: { sampleType: "unfilterable-float" } }
    ]
  });
  const drawn = device.createBindGroupLayout({
    label: `Arising ${label} drawn`,
    entries: [{ binding: binding + 1, visibility: VERTEX, buffer: { type: "read-only-storage" } }]
  });
  let held = null;
  const limits = [...most];
  let room = [0, 0, 0];
  let stood = [0, 0, 0];
  function grow(cells, hits) {
    if (held) for (const buffer of [held.jobs, held.stand, held.draws]) gpu.free(buffer);
    const { STORAGE, INDIRECT, COPY_DST, COPY_SRC } = GPUBufferUsage;
    const make = (part, length, usage) => gpu.buffer({ label: `Arising ${label} ${part}`, size: length, usage });
    const size = room.reduce((n, r) => n + r) * bytes;
    if (size > device.limits.maxStorageBufferBindingSize)
      throw new Error(
        `Arising ${label}: ${room.join(" + ")} of them take ${size} bytes, and this GPU binds ${device.limits.maxStorageBufferBindingSize}. List fewer (blades.js, listCells).`
      );
    const jobs = make("jobs", 32 * MOST_JOBS, STORAGE | COPY_DST);
    const stand = make("standing", size, STORAGE);
    const draws = make("draws", DRAWS, STORAGE | INDIRECT | COPY_DST | COPY_SRC);
    const entry = (at, buffer, length) => ({ binding: at, resource: { buffer, size: length } });
    held = {
      cells,
      hits,
      jobs,
      stand,
      draws,
      pick: device.createBindGroup({
        layout: picks,
        entries: [
          entry(0, jobs),
          entry(1, cells),
          entry(2, draws),
          entry(binding, stand),
          { binding: 9, resource: hits }
        ]
      }),
      drawn: device.createBindGroup({ layout: drawn, entries: [entry(binding + 1, stand)] })
    };
  }
  let reading = false;
  let unread = false;
  let ended = false;
  async function count2() {
    if (reading) {
      unread = true;
      return;
    }
    reading = true;
    const back = gpu.buffer({
      label: `Arising ${label} count`,
      size: DRAWS,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    try {
      do {
        await Promise.resolve();
        if (ended) return;
        unread = false;
        const encoder = device.createCommandEncoder({ label: `Arising ${label} count` });
        encoder.copyBufferToBuffer(held.draws, 0, back, 0, DRAWS);
        device.queue.submit([encoder.finish()]);
        stats.readbacks++;
        await back.mapAsync(GPUMapMode.READ);
        const read = new Uint32Array(back.getMappedRange().slice(0));
        back.unmap();
        const out = corners.map((_, shape) => read[12 + shape]);
        stood = corners.map((n, shape) => read[4 * shape] / n + out[shape]);
        if (out.some((n) => n > 0)) {
          const had = room.join(" + ");
          stood.forEach((n, shape) => {
            if (out[shape]) limits[shape] = Math.ceil(1.25 * n);
          });
          short(
            new Error(
              `Arising ${label}: ${stood.join(" + ")} stand in this view and there was room for ${had}, so ${out.reduce((a, b) => a + b)} were left out of a picture. The next picture has room. Raise \`most\` where these are described (blades.js, flowers.js).`
            )
          );
          return;
        }
      } while (unread);
    } finally {
      gpu.free(back);
      reading = false;
    }
  }
  function pick(encoder, pipeline, shared, cells, work, hits) {
    const need = corners.map((_, shape) => {
      const listed = work.reduce((n, job) => job.shape === shape ? n + job.count * job.many : n, 0);
      return Math.min(listed, limits[shape]);
    });
    if (held?.cells !== cells || held.hits !== hits || need.some((n, shape) => n > room[shape])) {
      room = need.map((n, shape) => Math.max(256, room[shape], Math.min(limits[shape], Math.ceil(1.25 * n))));
      grow(cells, hits);
    }
    const from = [0, room[0], room[0] + room[1]];
    const draws = new Uint32Array(DRAWS / 4);
    from.forEach((start, shape) => {
      draws.set([0, 1, shape * 2 ** 28 + start * corners[shape], 0], 4 * shape);
    });
    device.queue.writeBuffer(held.draws, 0, draws);
    if (!work.length) return;
    if (work.length > MOST_JOBS)
      throw new Error(`Arising ${label}: ${work.length} groups of blocks; room for ${MOST_JOBS}.`);
    const jobs = new Uint32Array(8 * work.length);
    let total = 0;
    work.forEach(({ first, count: blocks2, many, shape }, i) => {
      jobs.set([first, blocks2, many, shape, from[shape], room[shape], total, work.length], 8 * i);
      total += Math.ceil(blocks2 * many / 64);
    });
    device.queue.writeBuffer(held.jobs, 0, jobs);
    const pass = encoder.beginComputePass({ label: `Arising ${label} picked` });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, shared);
    pass.setBindGroup(1, held.pick);
    pass.dispatchWorkgroups(Math.min(total, ROW), Math.ceil(total / ROW));
    pass.end();
    count2().catch(short);
  }
  function draw(pass, pipeline) {
    if (!held) throw new Error(`Arising ${label}: pick the ones that show before drawing them.`);
    pass.setPipeline(pipeline);
    pass.setBindGroup(1, held.drawn);
    for (let shape = 0; shape < corners.length; shape++) pass.drawIndirect(held.draws, 16 * shape);
  }
  function destroy() {
    ended = true;
    if (held) for (const buffer of [held.jobs, held.stand, held.draws]) gpu.free(buffer);
  }
  return { layouts: { picks, drawn }, pick, draw, destroy, stood: () => stood };
}

// src/arising/radial.js
var columns2;
var rings;
var du;
var r0;
var sea;
var clearance;
var bins = 512;
var thresholds = Float64Array.from({ length: bins }, (_, i) => {
  const x = 2 * i / bins - 1;
  return 0.25 * x / (1 - Math.abs(x));
});

// src/arising/blades.js
var CELL0 = 0.16;
var ENDS = [3, 6, 12, 24, 48, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384];
var SEGS = [3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
var SUBS = [1, 1, 1, 1, 1, 1, 2, 4, 8, 16, 32, 64, 64, 64];
var RING_MAX = ENDS.length;
var DENSITY = 195 * 3.2;
var PX_REF = 104e-5;
var FAR_PX_M = 0.02;
var TUFT2 = 3;
var FACING_FROM = 3;
var FACING_MARGIN = 1.2;
var FAR_PX_M2 = 0.02;
var FACING_REF = 0.25;
var rowEdgeOf;
var rowEdge = () => rowEdgeOf ??= Float64Array.from({ length: rings + 1 }, (_, i) => r0 * Math.expm1(i * du));
var ground = { h: 0, facing: 0 };
function groundAt(heights, x, z, eye, wantFacing = true) {
  const r = Math.max(Math.sqrt(x * x + z * z), 1e-3);
  const dx = x / r;
  const dz = z / r;
  const i = Math.min(rings - 1, Math.floor(Math.log1p(r / r0) / du));
  const column = Math.atan2(-dz, dx) / du;
  const fc = Math.floor(column);
  const c0 = (fc % columns2 + columns2) % columns2;
  const c1 = (c0 + 1) % columns2;
  const w = column - fc;
  const a0 = i * columns2;
  const a1 = a0 + columns2;
  const h00 = heights[a0 + c0];
  const h01 = heights[a0 + c1];
  const h10 = heights[a1 + c0];
  const h11 = heights[a1 + c1];
  const h0 = h00 + (h01 - h00) * w;
  const h1 = h10 + (h11 - h10) * w;
  const edges = rowEdge();
  const lo = edges[i];
  const hi = edges[i + 1];
  const t = r <= lo ? 0 : r >= hi ? 1 : Math.log((r + r0) / (lo + r0)) / du;
  const u = Math.min(1, Math.max(0, t));
  const h = h0 + (h1 - h0) * u;
  if (h <= sea) {
    ground.h = sea;
    ground.facing = 0;
    return ground;
  }
  ground.h = h;
  if (!wantFacing) return ground;
  const radial = (h1 - h0) / (du * (r + r0));
  const dc0 = h01 - h00;
  const angular = (dc0 + (h11 - h10 - dc0) * t) / (du * r);
  const gx = radial * dx + angular * dz;
  const gz = radial * dz - angular * dx;
  const hg = h - eye;
  const dot = (gx * x - hg + gz * z) / (Math.sqrt(gx * gx + 1 + gz * gz) * Math.sqrt(x * x + hg * hg + z * z));
  ground.facing = Math.min(1, Math.max(0, dot));
  return ground;
}
function projector(view) {
  const focal = 1 / Math.hypot(view[4], view[5], view[6]);
  const rx = view[4] * focal, ry = view[5] * focal, rz = view[6] * focal;
  const ux = view[8] * focal, uy = view[9] * focal, uz = view[10] * focal;
  const [cx, cy, mode] = [view[12], view[13], view[14]];
  const at = [0, 0];
  return (x, y, z) => {
    const a = rx * x + ry * y + rz * z;
    const b = ux * x + uy * y + uz * z;
    const c = view[0] * x + view[1] * y + view[2] * z;
    if (mode > 2.5) {
      const az = Math.atan2(x, z) - Math.atan2(view[0], view[2]);
      const alt = Math.atan2(y, Math.hypot(x, z));
      const drop = Math.asin(Math.max(-1, Math.min(1, view[1]))) - alt;
      at[0] = cx + focal * Math.atan2(Math.sin(az), Math.cos(az));
      at[1] = cy + focal * drop;
      return at;
    }
    if (mode < 0.5) {
      if (c < 0.05) return null;
      const k2 = focal / c;
      at[0] = cx + a * k2;
      at[1] = cy - b * k2;
      return at;
    }
    const radial = Math.hypot(a, b);
    const angle = Math.atan2(radial, c);
    const radius = mode < 1.5 ? 2 * Math.tan(0.5 * angle) : angle;
    const k = radial > 0 ? focal * radius / radial : 0;
    at[0] = cx + a * k;
    at[1] = cy - b * k;
    return at;
  };
}
var count = (d, px) => {
  const f = d * px;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF)) / (1 + Math.max(0, f - FAR_PX_M) / FAR_PX_M);
};
var HIDE_FROM = 24;
var HIDE_HEIGHT = 1.2;
var HIDE_MARGIN = 5e-4;
function horizonOf(heights, eye) {
  const edges = rowEdge();
  const horizon2 = new Float32Array(columns2 * (rings + 1));
  const most = new Float64Array(columns2).fill(-Infinity);
  for (let i = 0; i <= rings; i++) {
    const row = i * columns2;
    const r = edges[i];
    for (let j = 0; j < columns2; j++) {
      if (r > 3) {
        const rise = (Math.min(heights[row + j], heights[row + (j + 1) % columns2]) - eye) / r;
        if (rise > most[j]) most[j] = rise;
      }
      horizon2[row + j] = most[j];
    }
  }
  return horizon2;
}
function hidden(xc, zc, radius, nearest, farthest, high, over) {
  const top = high + HIDE_HEIGHT;
  const rise = top / (top > 0 ? nearest : farthest) + HIDE_MARGIN;
  const row = columns2 * Math.min(rings, Math.floor(Math.log1p(nearest / r0) / du));
  const middle = Math.atan2(-zc, xc) / du;
  const span = Math.asin(Math.min(1, radius / Math.sqrt(xc * xc + zc * zc))) / du;
  for (let j = Math.floor(middle - span); j <= middle + span; j++)
    if (over[row + (j % columns2 + columns2) % columns2] <= rise) return false;
  return true;
}
function frustum(view, margin) {
  const focal = 1 / Math.hypot(view[4], view[5], view[6]);
  const cx = view[12] + margin;
  const cy = view[13] + margin;
  const rx = view[4] * focal, ry = view[5] * focal, rz = view[6] * focal;
  const ux = view[8] * focal, uy = view[9] * focal, uz = view[10] * focal;
  const [f0, f1, f2] = view;
  return (x0, x1, y0, y1, z0, z1) => {
    let left = true, right = true, top = true, bottom = true;
    for (let n = 0; n < 8; n++) {
      const x = n & 1 ? x1 : x0;
      const y = n & 2 ? y1 : y0;
      const z = n & 4 ? z1 : z0;
      const a = focal * (rx * x + ry * y + rz * z);
      const b = focal * (ux * x + uy * y + uz * z);
      const c = f0 * x + f1 * y + f2 * z;
      if (cx * c + a >= 0) left = false;
      if (cx * c - a >= 0) right = false;
      if (cy * c - b >= 0) top = false;
      if (cy * c + b >= 0) bottom = false;
      if (!(left || right || top || bottom)) return false;
    }
    return true;
  };
}
var BLOCKS_KEPT = 3e5;
var blocks = /* @__PURE__ */ new Map();
var nearCells = /* @__PURE__ */ new Map();
var horizon = new Float32Array(0);
var cacheEye = Number.NaN;
var cacheTerrain = null;
var cellBuf = new Float32Array(4096);
var cellCount = 0;
var mine = [];
var pushCell = (a, b, c, d) => {
  if (4 * cellCount + 4 > cellBuf.length) {
    const grown = new Float32Array(2 * cellBuf.length);
    grown.set(cellBuf);
    cellBuf = grown;
  }
  const at = 4 * cellCount++;
  cellBuf[at] = a;
  cellBuf[at + 1] = b;
  cellBuf[at + 2] = c;
  cellBuf[at + 3] = d;
};
function reportOf(listed) {
  return listed.rings.map((r, k) => {
    const ringGroups = listed.groups.filter((g) => g.ring === k);
    const blades = ringGroups.reduce((n, g) => n + g.count * g.slots, 0);
    return `ring ${k}: ${r.near.toFixed(1)}-${r.end.toFixed(1)} m, ${r.count} blocks of ${r.sub}x${r.sub} sub-cells, ${blades} blades, ${blades * (2 * r.segs - 1) * 3} vertices`;
  });
}
function listCells(view, grass, terrain) {
  if (!terrain) throw new Error("listCells: give the terrain (setTerrain) before listing the blades.");
  const [fx, fy, fz] = view.slice(0, 3);
  const px = Math.hypot(view[4], view[5], view[6]);
  const focal = 1 / px;
  const [cx, cy, mode] = view.slice(12, 15);
  const bearing = Math.atan2(fx, fz);
  const tilt = Math.asin(Math.max(-1, Math.min(1, fy)));
  const corner = Math.hypot(cx, cy) / focal;
  const half = mode === 0 ? Math.atan(corner) : mode === 1 ? 2 * Math.atan(corner / 2) : corner;
  const canvas = mode > 2.5;
  const all = canvas ? cx * px >= Math.PI : Math.abs(tilt) + half >= Math.PI / 2;
  const spread = all ? Math.PI : canvas ? cx * px : Math.asin(Math.min(1, Math.sin(half) / Math.cos(tilt)));
  const reach = Math.min(ENDS.at(-1), 0.5 * (grass[0] + grass[1]) / (3 * px)) * 1.001;
  const rings2 = [];
  cellCount = 0;
  const [bearingX, bearingZ, cosSpread, sinSpread] = [
    Math.sin(bearing),
    Math.cos(bearing),
    Math.cos(spread),
    Math.sin(spread)
  ];
  const projectAt = projector(view);
  const outside = frustum(view, 8);
  const allGroups = [];
  const eyeHeight = terrain.heights[0] + clearance;
  if (cacheEye !== eyeHeight || cacheTerrain !== terrain) {
    blocks.clear();
    nearCells.clear();
    horizon = horizonOf(terrain.heights, eyeHeight);
    cacheEye = eyeHeight;
    cacheTerrain = terrain;
  }
  const bandsAt = (k, d) => (k > 0 ? smooth(0.8 * ENDS[k - 1], ENDS[k - 1], d) : 1) * (k < ENDS.length - 1 ? 1 - smooth(0.8 * ENDS[k], ENDS[k], d) : 1);
  const keepAt = (k, d, facing) => {
    const f = d * px;
    const by = 1 + (Math.min(1, Math.max(0.1, facing / FACING_REF)) - 1) * smooth(FAR_PX_M2, 2 * FAR_PX_M2, f);
    return bandsAt(k, d) * Math.min(count(d, px) * by, 0.5 * Math.max(facing, 0.02) / (DENSITY * f * f));
  };
  let from = 0;
  for (let k = 0; k < ENDS.length && from < reach; k++) {
    const end = Math.min(ENDS[k], reach);
    const size = CELL0 * 2 ** k;
    const sub = SUBS[k];
    const subSize = size / sub;
    const near = k > 0 ? 0.8 * ENDS[k - 1] : 0;
    const mostSub = TUFT2 * Math.ceil(DENSITY * subSize * subSize / TUFT2);
    let share = 0;
    const last = Math.max(end, near + 1e-3);
    for (let n = 0; n <= 48; n++) {
      const d = Math.max(0.01, near + (last - near) * n / 48);
      share = Math.max(share, bandsAt(k, d) * Math.min(count(d, px), 0.5 / (DENSITY * (d * px) ** 2)));
    }
    const ringShare = Math.min(1, share * 1.02);
    const slotsOf = (most, keep) => Math.min(most, TUFT2 * Math.ceil(most * Math.min(ringShare, keep * 1.02) / TUFT2));
    const first = cellCount;
    const lo = Math.floor(-last / size) - 1;
    const hi = Math.ceil(last / size) + 1;
    mine.length = 0;
    const whole = slotsOf(mostSub * sub * sub, 1);
    const found = /* @__PURE__ */ new Set();
    const visit = (i, j, ax, ay, w) => {
      const x0 = (i + ax / sub) * size;
      const x1 = (i + (ax + w) / sub) * size;
      const z0 = (j + ay / sub) * size;
      const z1 = (j + (ay + w) / sub) * size;
      const byX = x0 > 0 ? x0 : x1 < 0 ? -x1 : 0;
      const byZ = z0 > 0 ? z0 : z1 < 0 ? -z1 : 0;
      const nearest = Math.sqrt(byX * byX + byZ * byZ) - 0.01;
      if (nearest >= end) return;
      const toX = Math.max(-x0, x1);
      const toZ = Math.max(-z0, z1);
      const farthest = Math.sqrt(toX * toX + toZ * toZ) + 0.01;
      if (farthest <= near) return;
      const xc = 0.5 * (x0 + x1);
      const zc = 0.5 * (z0 + z1);
      const radius = 0.5 * Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)) + 0.01;
      const d = Math.sqrt(xc * xc + zc * zc);
      if (!all && d > radius) {
        const own = radius / d;
        const past = cosSpread * Math.sqrt(1 - own * own) - sinSpread * own;
        if ((spread <= Math.PI / 2 || own < sinSpread) && xc * bearingX + zc * bearingZ < d * past) return;
      }
      const most = mostSub * w * w;
      const near3 = k < FACING_FROM;
      if (near3 && mode < 0.5) {
        const reachUp = 1.5 * Math.max(grass[0], grass[1]) + 0.1;
        const id = (k * 128 + i + 64) * 128 + j + 64;
        let cell = nearCells.get(id);
        if (!cell) {
          cell = { floor: Infinity, roof: -Infinity };
          for (let c = 0; c < 4; c++) {
            const h = groundAt(terrain.heights, c & 1 ? x1 : x0, c & 2 ? z1 : z0, eyeHeight, false).h - eyeHeight;
            cell.floor = Math.min(cell.floor, h);
            cell.roof = Math.max(cell.roof, h);
          }
          nearCells.set(id, cell);
        }
        const { floor, roof } = cell;
        if (outside(x0 - reachUp, x1 + reachUp, floor - 0.3, roof + 0.3 + reachUp, z0 - reachUp, z1 + reachUp)) return;
      }
      let facing = near3 ? 1 : 0;
      let kept = null;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, unseen = false, low = Infinity, high = -Infinity;
      if (!near3) {
        const id = ((((k * 128 + i + 64) * 128 + j + 64) * 64 + ax) * 64 + ay) * 8 + Math.log2(w);
        let block = blocks.get(id);
        if (!block) {
          const n2 = x1 - x0 > 30 ? 4 : 2;
          block = {
            n: n2,
            height: new Float64Array((n2 + 1) * (n2 + 1)),
            facing: 0,
            low: Infinity,
            high: -Infinity,
            hidden: null,
            // what it needs, and the size of a pixel that was worked out for
            need: 0,
            px: Number.NaN
          };
          for (let b = 0; b <= n2; b++)
            for (let a = 0; a <= n2; a++) {
              const g = groundAt(terrain.heights, x0 + (x1 - x0) * a / n2, z0 + (z1 - z0) * b / n2, eyeHeight);
              const up = g.h - eyeHeight;
              block.height[b * (n2 + 1) + a] = up;
              block.facing = Math.max(block.facing, g.facing);
              block.low = Math.min(block.low, up);
              block.high = Math.max(block.high, up);
            }
          if (blocks.size >= BLOCKS_KEPT) blocks.clear();
          blocks.set(id, block);
        }
        if (block.facing <= 0) return;
        kept = block;
        ({ low, high } = block);
        if (mode < 0.5) {
          const up = 1.5 * Math.max(grass[0], grass[1]) + 0.1 + 0.25 * (high - low);
          if (outside(x0 - up, x1 + up, low - up, high + up, z0 - up, z1 + up)) return;
        }
        facing = Math.min(1, block.facing * FACING_MARGIN);
        if (nearest > HIDE_FROM) {
          block.hidden ??= hidden(xc, zc, radius, nearest, farthest, high + 0.25 * (high - low), horizon);
          if (block.hidden) return;
        }
        const { n } = block;
        for (let b = 0; b <= n; b++)
          for (let a = 0; a <= n; a++) {
            const at = projectAt(x0 + (x1 - x0) * a / n, block.height[b * (n + 1) + a], z0 + (z1 - z0) * b / n);
            if (!at) unseen = true;
            else {
              minX = Math.min(minX, at[0]);
              maxX = Math.max(maxX, at[0]);
              minY = Math.min(minY, at[1]);
              maxY = Math.max(maxY, at[1]);
            }
          }
      }
      let inside = near3;
      if (!(near3 || unseen)) {
        const m = 0.25 * Math.max(maxX - minX, maxY - minY) + 8;
        if (maxX + m < 0 || minX - m > 2 * cx || maxY + m < 0 || minY - m > 2 * cy) return;
        inside = minX - m >= 0 && maxX + m <= 2 * cx && minY - m >= 0 && maxY + m <= 2 * cy;
      }
      if (!(inside || w === 1)) {
        const h = w / 2;
        for (let c = 0; c < 4; c++) visit(i, j, ax + (c & 1 ? h : 0), ay + (c & 2 ? h : 0), h);
        return;
      }
      let need = slotsOf(most, 1);
      if (kept) {
        if (kept.px !== px) {
          let keep = 0;
          const dLo = Math.max(nearest, near, 0.01);
          const dHi = Math.max(farthest, dLo);
          for (let n = 0; n <= 6; n++) keep = Math.max(keep, keepAt(k, dLo + (dHi - dLo) * n / 6, facing));
          kept.need = slotsOf(most, keep);
          kept.px = px;
        }
        need = kept.need;
      }
      if (need <= 0) return;
      const slots = Math.min(whole, TUFT2 * 2 ** Math.ceil(Math.log2(need / TUFT2)));
      found.add(slots);
      mine.push(i, j, ax, ay, w, slots);
    };
    for (let j = lo; j <= hi; j++) for (let i = lo; i <= hi; i++) visit(i, j, 0, 0, sub);
    const groups = [];
    for (const slots of [...found].sort((p, q) => p - q)) {
      const group = { ring: k, first: cellCount, count: 0, slots, segs: SEGS[k] };
      for (let at = 0; at < mine.length; at += 6)
        if (mine[at + 5] === slots)
          pushCell(mine[at], mine[at + 1], k + 16 * Math.log2(mine[at + 4]), mine[at + 2] * 256 + mine[at + 3]);
      group.count = cellCount - group.first;
      groups.push(group);
    }
    allGroups.push(...groups);
    const count1 = cellCount - first;
    rings2.push({
      first,
      count: count1,
      segs: SEGS[k],
      slots: slotsOf(mostSub * sub * sub, 1),
      most: mostSub,
      sub,
      size,
      near,
      end
    });
    from = end;
  }
  const table = new Float32Array(12 * RING_MAX);
  rings2.forEach((r, k) => {
    const next = rings2[k + 1];
    table.set(
      [r.size, r.near, r.end, r.slots, r.segs, r.most, r.sub, 0, k ? 0.8 * ENDS[k - 1] : 0, k ? ENDS[k - 1] : 0, 0, 0],
      12 * k
    );
    if (next) table.set([0.8 * ENDS[k], ENDS[k]], 12 * k + 10);
  });
  return { px, rings: rings2, groups: allGroups, cells: cellBuf.subarray(0, 4 * cellCount), table };
}
var BLADES = { label: "blades", bytes: 28, corners: [15, 9, 3], most: [3e4, 4e4, 15e5], binding: 3 };
var HEADS = { label: "seed heads", bytes: 24, corners: [12, 12, 12], most: [2e5, 0, 0], binding: 7 };
var SEED_EVERY = 15;
var HEAD_LONG = 0.055;
function headsOf(group, { rings: rings2, px }) {
  const ring = rings2[group.ring];
  if (ring.near * px > 1.25 * HEAD_LONG / 3) return null;
  return {
    first: group.first,
    count: group.count,
    many: Math.ceil(group.slots / SEED_EVERY) + ring.sub ** 2,
    shape: 0
  };
}
var KINDS2 = [
  {
    of: BLADES,
    pick: "blade_cs",
    draw: "blade_vs",
    jobOf: (g) => ({ first: g.first, count: g.count, many: g.slots, shape: 3 - g.segs })
  },
  { of: HEADS, pick: "head_cs", draw: "head_vs", jobOf: headsOf },
  { of: FLOWERS, pick: "flower_cs", draw: "flower_vs", jobOf: flowersOf }
];
function bladeShaders(device, formats, rendererStats, people, layouts) {
  const { VERTEX, FRAGMENT, COMPUTE } = GPUShaderStage;
  const uniforms = [0, 2, 3, 4, 5, 11, 12, 13, 14];
  const bindings = device.createBindGroupLayout({
    label: "Arising blades",
    entries: [
      ...uniforms.map((binding) => ({ binding, visibility: VERTEX | FRAGMENT | COMPUTE, buffer: {} })),
      { binding: 1, visibility: VERTEX | COMPUTE, buffer: { type: "read-only-storage" } },
      { binding: 7, visibility: VERTEX, texture: {} },
      { binding: 8, visibility: VERTEX, sampler: {} },
      { binding: 9, visibility: VERTEX | COMPUTE, texture: {} },
      { binding: 10, visibility: VERTEX | COMPUTE, texture: { sampleType: "unfilterable-float" } },
      ...people.layout(VERTEX)
    ]
  });
  const layoutOf = (...bindGroupLayouts) => device.createPipelineLayout({ bindGroupLayouts });
  async function build(label, source) {
    const module = await compileWGSL(device, label, source);
    const pipelines = /* @__PURE__ */ new Map();
    const picking = Promise.all(
      KINDS2.map(
        ({ pick }, i) => device.createComputePipelineAsync({
          label: `${label} ${pick}`,
          layout: layoutOf(bindings, layouts[i].picks),
          compute: { module, entryPoint: pick }
        })
      )
    );
    const make = (format2, entryPoint, { drawn }) => device.createRenderPipelineAsync({
      label: `${label} ${entryPoint} ${format2}`,
      layout: layoutOf(bindings, drawn),
      vertex: { module, entryPoint },
      fragment: { module, entryPoint: "blade_fs", targets: [{ format: format2 }] },
      primitive: { cullMode: "none" },
      depthStencil: DEPTH.solid
    });
    const drawing = formats.map((format2) => Promise.all(KINDS2.map(({ draw }, i) => make(format2, draw, layouts[i]))));
    const [picks, ...byFormat] = await Promise.all([picking, ...drawing]);
    for (const [i, format2] of formats.entries()) pipelines.set(format2, { picks, draws: byFormat[i] });
    rendererStats.pipelineBuilds += KINDS2.length * (1 + formats.length);
    return pipelines;
  }
  return { bindings, build };
}
async function createBlades(device, code2, grid, shadow, cover, formats, rendererStats, problem) {
  const short = (error) => {
    picked = "";
    problem(error);
  };
  const standing = KINDS2.map(({ of }) => createPicked(device, rendererStats, of, short));
  const { bindings, build } = bladeShaders(
    device,
    formats,
    rendererStats,
    shadow.people,
    standing.map((kind) => kind.layouts)
  );
  const shader = await build("Arising blades", code2);
  const gpu = allocator(device, rendererStats);
  const uniform = (size) => gpu.buffer({ label: "Arising blades", size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const ringBuffer = uniform(3 * RING_MAX * 16);
  let buffers = null;
  let group = null;
  let instances = null;
  let instanceBytes = 0;
  let listed = { rings: [], groups: [] };
  let terrain = null;
  let terrainCount = 0;
  let picked = "";
  let rule = "";
  let key = "";
  const stats = {
    /** the ring lines, worked out when read (the benchmark's report) */
    get report() {
      return reportOf(listed);
    },
    blades: 0,
    instances: 0,
    rings: 0,
    vertices: 0,
    drawnInstances: 0,
    drawnVertices: 0,
    drawnRings: 0,
    /** how many stood of each shape at the last pick read back */
    get stood() {
      return Object.fromEntries(KINDS2.map(({ of }, i) => [of.label, standing[i].stood()]));
    }
  };
  function setTerrain(packed) {
    terrain = { heights: packed.subarray(0, columns2 * (rings + 1)) };
    terrainCount++;
    key = "";
  }
  function set(values, lengths) {
    if (lengths.length !== 8) throw new Error(`Blades: expected 8 value blocks, got ${lengths.length}.`);
    buffers ??= [...lengths].map((n) => uniform(n * 4));
    let at = 0;
    rule = values.subarray(28, 40).join();
    lengths.forEach((n, i) => {
      device.queue.writeBuffer(buffers[i], 0, values, at, n);
      if (i === 2 || i === 3) rule += `/${values.subarray(at, at + n).join()}`;
      at += n;
    });
    const view = values.subarray(0, lengths[0]);
    stats.listMs = 0;
    stats.writeMs = 0;
    const next = `${Array.from(view.subarray(0, 16)).join()}/${view[18]}/${view[19]}`;
    if (next === key) return;
    key = next;
    const listStart = performance.now();
    listed = listCells(view, [view[18], view[19]], terrain);
    const listEnd = performance.now();
    stats.listMs = listEnd - listStart;
    if (listed.cells.byteLength > instanceBytes) {
      if (instances) gpu.free(instances);
      instanceBytes = Math.max(listed.cells.byteLength, 1024) * 2;
      instances = gpu.buffer({
        label: "Arising blade cells",
        size: instanceBytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
      });
    }
    device.queue.writeBuffer(instances, 0, listed.cells);
    device.queue.writeBuffer(ringBuffer, 0, listed.table);
    stats.writeMs = performance.now() - listEnd;
    stats.instances = listed.cells.length / 4;
    stats.rings = listed.rings.length;
    stats.blades = listed.groups.reduce((n, r) => n + r.count * r.slots, 0);
    stats.vertices = listed.groups.reduce((n, r) => n + r.count * r.slots * (2 * r.segs - 1) * 3, 0);
  }
  function shared() {
    group ??= device.createBindGroup({
      label: "Arising blades",
      layout: bindings,
      entries: [
        ...[0, 2, 3, 4, 11, 12, 13, 14].map((binding, i) => ({ binding, resource: { buffer: buffers[i] } })),
        { binding: 1, resource: { buffer: grid } },
        { binding: 5, resource: { buffer: ringBuffer } },
        { binding: 7, resource: shadow.view },
        { binding: 8, resource: shadow.filter },
        { binding: 9, resource: cover.map },
        { binding: 10, resource: cover.table },
        ...shadow.people.entries
      ]
    });
    return group;
  }
  function pick(encoder, hits) {
    if (!buffers || !instances) throw new Error("Blades: set the picture before drawing it.");
    const now = `${key}/${rule}/${terrainCount}/${cover.version}`;
    if (now === picked) return;
    picked = now;
    const { picks } = shader.values().next().value;
    const shown = listed.rings.length;
    const groups = listed.groups.filter((g) => g.ring < shown && g.count && g.slots);
    KINDS2.forEach(({ jobOf }, i) => {
      const work = groups.map((g) => jobOf(g, listed)).filter((job) => job !== null);
      standing[i].pick(encoder, picks[i], shared(), instances, work, hits);
    });
    stats.drawnRings = Math.min(shown, listed.rings.length);
    stats.drawnInstances = groups.reduce((n, g) => n + g.count, 0);
    stats.drawnVertices = groups.reduce((n, g) => n + g.count * g.slots * (2 * g.segs - 1) * 3, 0);
  }
  function encode(pass, format2) {
    const pipeline = shader.get(format2);
    pass.setBindGroup(0, shared());
    pipeline.draws.forEach((draw, i) => {
      standing[i].draw(pass, draw);
    });
  }
  function destroy() {
    for (const b of buffers ?? []) gpu.free(b);
    if (instances) gpu.free(instances);
    for (const kind of standing) kind.destroy();
    gpu.free(ringBuffer);
  }
  return { set, setTerrain, pick, encode, destroy, stats };
}

// src/arising/cover.js
var STONE_SIDE = 512;
function createCover(device, stats) {
  const gpu = allocator(device, stats);
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
  const size = [rings + 1, columns2];
  const map = gpu.texture({ label: "Arising ground cover", size, format: "rgba8unorm", usage });
  const table = gpu.texture({
    label: "Arising small stones",
    size: [STONE_SIDE, STONE_SIDE],
    format: "rgba32float",
    usage
  });
  const write = (texture, data, bytes, [w, h]) => device.queue.writeTexture({ texture }, data, { bytesPerRow: w * bytes }, [w, h]);
  const grass = new Uint8Array(size[0] * size[1] * 4);
  for (let i = 0; i < grass.length; i += 4) grass.set([255, 0, 0, 128], i);
  write(map, grass, 4, size);
  return {
    /** how many times `set` has changed it */
    version: 0,
    map: map.createView(),
    table: table.createView(),
    /** @param {{map: Uint8Array, table: Float32Array}} made */
    set(made) {
      this.version++;
      write(map, made.map, 4, size);
      write(table, made.table, 16, [STONE_SIDE, STONE_SIDE]);
    },
    destroy() {
      gpu.free(map);
      gpu.free(table);
    }
  };
}

// src/arising/field.js
var format = "rgba16float";
var devices = /* @__PURE__ */ new WeakMap();
var nextDevice = 0;
var nextHandle = 0;
var kernel = (source) => `
${source}
@group(0) @binding(0) var destination: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var<uniform> fieldSeed: f32;
@compute @workgroup_size(8, 8)
fn tabulate(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(destination);
  if (any(id.xy >= size)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
  textureStore(destination, id.xy, field(uv, fieldSeed));
}
`;
function createField(device, updateBindings) {
  if (!devices.has(device)) devices.set(device, ++nextDevice);
  const deviceGeneration = devices.get(device);
  const filtering = Object.freeze({
    addressModeU: "repeat",
    addressModeV: "clamp-to-edge",
    minFilter: "linear",
    magFilter: "linear"
  });
  const sampler = device.createSampler(filtering);
  const stats = { builds: 0, activeBytes: 0, generationMs: null, pipelineBuilds: 0, handle: null };
  let active;
  let lastSpec;
  let compiled;
  let revision = 0;
  let pending = Promise.resolve();
  let disposed = false;
  function prepare(input = lastSpec) {
    const { source, seed, width, height } = input ?? {};
    if (typeof source !== "string" || typeof seed !== "number" || !Number.isFinite(Math.fround(seed)) || ![width, height].every(
      (side) => Number.isInteger(side) && side > 0 && side <= device.limits.maxTextureDimension2D
    )) {
      return Promise.reject(new Error("Invalid retained field descriptor."));
    }
    const spec = { source, seed: Math.fround(seed), width, height };
    const token = revision;
    const result = pending.then(async () => {
      if (disposed || token !== revision) throw new Error("Retained field preparation was cancelled.");
      if (active && Object.keys(spec).every((key) => Object.is(spec[key], lastSpec[key]))) return stats.handle;
      const start = performance.now();
      if (compiled?.source !== source) {
        const module = await compileWGSL(device, "Arising retained field", kernel(source));
        const pipeline2 = await device.createComputePipelineAsync({
          label: "Arising field tabulation",
          layout: "auto",
          compute: { module, entryPoint: "tabulate" }
        });
        compiled = { source, pipeline: pipeline2, definition: ++stats.pipelineBuilds };
      }
      if (disposed || token !== revision) throw new Error("Retained field preparation was cancelled.");
      const { pipeline, definition } = compiled;
      const texture = device.createTexture({
        label: "Arising retained field",
        size: [width, height],
        format,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING
      });
      let params;
      try {
        params = device.createBuffer({ size: 4, usage: GPUBufferUsage.UNIFORM, mappedAtCreation: true });
        new Float32Array(params.getMappedRange())[0] = spec.seed;
        params.unmap();
        const view = texture.createView();
        const bindings = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: view },
            { binding: 1, resource: { buffer: params } }
          ]
        });
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindings);
        pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
        pass.end();
        device.queue.submit([encoder.finish()]);
        await device.queue.onSubmittedWorkDone();
        if (disposed || token !== revision) throw new Error("Retained field preparation was cancelled.");
        updateBindings(view, sampler);
        active?.destroy();
        active = texture;
        lastSpec = spec;
        stats.builds++;
        stats.activeBytes = width * height * 8;
        stats.generationMs = performance.now() - start;
        stats.handle = Object.freeze({
          id: ++nextHandle,
          deviceGeneration,
          format,
          filtering,
          width,
          height,
          seed: spec.seed,
          definition,
          ready: true
        });
        return stats.handle;
      } finally {
        params?.destroy();
        if (active !== texture) texture.destroy();
      }
    });
    pending = result.then(
      () => void 0,
      () => void 0
    );
    return result;
  }
  function evict() {
    revision++;
    updateBindings(null, null);
    active?.destroy();
    active = void 0;
    stats.activeBytes = 0;
    stats.handle = null;
  }
  function destroy() {
    disposed = true;
    evict();
    compiled = void 0;
  }
  return { prepare, evict, destroy, stats };
}

// src/arising/ground.js
var BINS = 1440;
var STEP = 2;
var REACH2 = 1024;
var FAR = 1.01;
var NEAR = Math.ceil(REACH2 / STEP);
var AT = Array.from({ length: NEAR + 140 }, (_, k) => k < NEAR ? (k + 1) * STEP : REACH2 * FAR ** (k + 1 - NEAR));
var MARGIN = 3e-3;
function ground2(heights, eye, levels) {
  const rows2 = AT.map((d) => Math.min(Math.log1p(d / r0) / du, rings - 1e-6));
  function water(east, north) {
    if (!levels) return sea;
    const row = Math.min(rings, Math.round(Math.log1p(Math.hypot(east, north) / r0) / du));
    const column = (Math.round(Math.atan2(-north, east) / du) % columns2 + columns2) % columns2;
    return Math.max(sea, levels[row * columns2 + column]);
  }
  function heightAt(row, column) {
    const [i, j] = [Math.floor(row), Math.floor(column)];
    const [u, w] = [row - i, column - j];
    const [j0, j1] = [(j % columns2 + columns2) % columns2, ((j + 1) % columns2 + columns2) % columns2];
    const at = (r) => heights[r * columns2 + j0] * (1 - w) + heights[r * columns2 + j1] * w;
    return at(i) * (1 - u) + at(i + 1) * u;
  }
  function height(east, north) {
    const row = Math.min(Math.log1p(Math.hypot(east, north) / r0) / du, rings - 1e-6);
    return heightAt(row, Math.atan2(-north, east) / du);
  }
  const steepest = [];
  function steepestToward(b) {
    const rises = new Float32Array(AT.length);
    const column = -(b + 0.5) / BINS * (2 * Math.PI) / du;
    let most = Number.NEGATIVE_INFINITY;
    for (let k = 0; k < AT.length; k++) {
      rises[k] = most;
      if (AT[k] >= 3) most = Math.max(most, (heightAt(rows2[k], column) - eye) / AT[k]);
    }
    return rises;
  }
  function hides(east, north, reach, top) {
    const away = Math.hypot(east, north);
    const near = away - reach;
    const beyond = Math.floor(Math.log(near / REACH2) / Math.log(FAR));
    const k = Math.min(AT.length - 1, near < REACH2 ? Math.floor(near / STEP) - 1 : NEAR - 1 + beyond);
    if (!(k >= 1)) return false;
    const rise = Math.max(top / Math.max(near, 1), top / (away + reach));
    const span = Math.ceil(reach / away / (2 * Math.PI) * BINS) + 1;
    const b0 = Math.floor(Math.atan2(north, east) / (2 * Math.PI) * BINS + BINS);
    for (let o = -span; o <= span; o++) {
      const b = ((b0 + o) % BINS + BINS) % BINS;
      steepest[b] ??= steepestToward(b);
      if (rise >= steepest[b][k] - MARGIN) return false;
    }
    return true;
  }
  return { eye, height, water, hides };
}

// src/arising/hits.js
async function compileHits(device, spec, format2, rendererStats) {
  const module = await compileWGSL(device, "Arising retained hits", spec.hits);
  const pipeline = await device.createRenderPipelineAsync({
    label: "Arising hits preparation",
    layout: "auto",
    vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format: format2 }] }
  });
  rendererStats.pipelineBuilds++;
  return pipeline;
}
async function createHits(device, spec, rendererStats, updateBindings) {
  const format2 = spec.format ?? "rg32float";
  const bytes = format2 === "rg32float" ? 8 : 16;
  const pipeline = await compileHits(device, spec, format2, rendererStats);
  const values = new Float32Array(spec.values);
  const prepared = new Float32Array(values.length);
  const gpu = allocator(device, rendererStats);
  const uniform = gpu.buffer({
    label: "Arising hits uniforms",
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  const grid = spec.gridBytes ? gpu.buffer({
    label: "Arising height samples and bounds",
    size: spec.gridBytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  }) : null;
  const entries = [{ binding: 0, resource: { buffer: uniform } }];
  if (grid) {
    entries.push({ binding: 1, resource: { buffer: grid } });
  }
  let changed = false;
  function setGrid(data) {
    if (data.byteLength !== grid.size) throw new Error("Wrong grid size");
    device.queue.writeBuffer(grid, 0, data);
    rendererStats.uploadedBytes += data.byteLength;
    stats.uploadedBytes += data.byteLength;
    changed = true;
  }
  const bindings = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
  const stats = { builds: 0, activeBytes: 0, uploadedBytes: 0 };
  let texture;
  let view;
  function setHits(next) {
    if (next.length !== values.length) throw new Error("Invalid retained hits uniform count.");
    values.set(next);
  }
  function resized(width, height) {
    return texture?.width !== width || texture?.height !== height;
  }
  function needsBuild(width, height) {
    return changed || resized(width, height) || values.some((value, i) => !Object.is(value, prepared[i]));
  }
  function encode(encoder, width, height, timestampWrites) {
    if (!needsBuild(width, height)) return false;
    device.queue.writeBuffer(uniform, 0, values);
    prepared.set(values);
    changed = false;
    stats.uploadedBytes += values.byteLength;
    rendererStats.uploadedBytes += values.byteLength;
    if (resized(width, height)) {
      if (texture) gpu.free(texture);
      texture = gpu.texture({
        label: "Arising retained hits",
        format: format2,
        size: [width, height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC
      });
      view = texture.createView();
      updateBindings(view);
      stats.activeBytes = width * height * bytes + (grid?.size ?? 0);
    }
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 0] }],
      timestampWrites
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindings);
    pass.draw(3);
    pass.end();
    stats.builds++;
    return true;
  }
  async function readHits() {
    const packed = await readTexture(device, texture, bytes);
    rendererStats.readbacks++;
    rendererStats.submissions++;
    return new Float32Array(packed.buffer);
  }
  function destroy() {
    if (grid) gpu.free(grid);
    if (texture) gpu.free(texture);
    gpu.free(uniform);
    stats.activeBytes = 0;
  }
  return { stats, grid, setHits, setGrid, readHits, needsBuild, encode, destroy };
}

// src/arising/noise.js
var STREAM = {
  MEADOW_PATCH: 11,
  ROCK_SHAPE: 19,
  ROCK_SPECK: 20,
  RIPPLE_AGE: 26,
  FOAM_A: 29,
  FOAM_B: 30,
  CAUSTIC_A: 38,
  CAUSTIC_B: 39,
  BED_A: 40,
  BED_B: 41,
  TREE_BARK: 44,
  TREE_SHADE: 45,
  SNOW: 46,
  FLOWER_DRIFT: 47,
  FLOWER_KIND: 48,
  FLOWER_TRAIT: 49,
  AIRBORNE_SEED: 50,
  FIREFLY: 51
};
var NOISE = (
  /* wgsl */
  `
${Object.entries(STREAM).map(([name, id]) => `const S_${name} = ${id}u;`).join("\n")}
fn mix32(x: u32) -> u32 {
  var h = x;
  h ^= h >> 15u; h *= 0x85ebca6bu; h ^= h >> 13u; h *= 0xc2b2ae35u; h ^= h >> 16u;
  return h;
}
fn hash3(a: u32, b: u32, c: u32) -> u32 { return mix32((a * 0x27d4eb2fu) ^ (b * 0x165667b1u) ^ (c * 0x9e3779b1u)); }
fn streamSalt(number: u32, stream: u32) -> u32 { return hash3(number, stream, 0x68e31da4u); }
fn hashAt(salt: u32, cell: vec3i) -> u32 {
  return hash3(bitcast<u32>(cell.x), bitcast<u32>(cell.y), salt ^ (bitcast<u32>(cell.z) * 0x85ebca6bu));
}
fn unit01(h: u32) -> f32 { return f32(h >> 8u) * (1.0 / 16777216.0); }
fn rand01(salt: u32, cell: vec3i) -> f32 { return unit01(hashAt(salt, cell)); }
fn rand4(salt: u32, cell: vec3i) -> vec4f {
  let h = hashAt(salt, cell);
  return vec4f(unit01(h), unit01(mix32(h + 0x9e3779b9u)), unit01(mix32(h + 0x3c6ef372u)), unit01(mix32(h + 0xdaa66d2bu)));
}
fn vnoise(p: vec2f, salt: u32) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let i = vec2i(fl);
  return mix(mix(rand01(salt, vec3i(i, 0)), rand01(salt, vec3i(i + vec2i(1, 0), 0)), f.x),
    mix(rand01(salt, vec3i(i + vec2i(0, 1), 0)), rand01(salt, vec3i(i + vec2i(1, 1), 0)), f.x), f.y);
}
fn vnoise3(p: vec3f, salt: u32) -> f32 {
  let fl = floor(p);
  var f = p - fl;
  f = f * f * (3.0 - 2.0 * f);
  let i = vec3i(fl);
  let a = mix(mix(rand01(salt, i), rand01(salt, i + vec3i(1, 0, 0)), f.x),
    mix(rand01(salt, i + vec3i(0, 1, 0)), rand01(salt, i + vec3i(1, 1, 0)), f.x), f.y);
  let b = mix(mix(rand01(salt, i + vec3i(0, 0, 1)), rand01(salt, i + vec3i(1, 0, 1)), f.x),
    mix(rand01(salt, i + vec3i(0, 1, 1)), rand01(salt, i + vec3i(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
// the same noise (w) and its slope (xyz)
fn vnoise3Grad(p: vec3f, salt: u32) -> vec4f {
  let fl = floor(p);
  let f = p - fl;
  let u = f * f * (3.0 - 2.0 * f);
  let du = 6.0 * f * (1.0 - f);
  let i = vec3i(fl);
  var a: vec4f;   // the cell's corners, near and far in z
  var b: vec4f;
  for (var k = 0; k < 4; k++) {
    let c = i + vec3i(k & 1, k >> 1u, 0);
    a[k] = rand01(salt, c);
    b[k] = rand01(salt, c + vec3i(0, 0, 1));
  }
  let m = mix(a, b, u.z);
  let d = b - a;
  return vec4f(du.x * mix(m.y - m.x, m.w - m.z, u.y), du.y * mix(m.z - m.x, m.w - m.y, u.x),
    du.z * mix(mix(d.x, d.y, u.x), mix(d.z, d.w, u.x), u.y), mix(mix(m.x, m.y, u.x), mix(m.z, m.w, u.x), u.y));
}
// the share of a feature \`size\` metres wide that a sample \`footprint\` wide shows: whole at two footprints, none at one
fn resolved(size: f32, footprint: f32) -> f32 { return 1.0 - smoothstep(0.5, 1.0, footprint / size); }
`
);
var LATTICE = 256;
function lattice() {
  const f = Math.fround;
  const part = (x) => f(x - Math.floor(x));
  const data = new Uint8Array(LATTICE * LATTICE);
  for (let y = 0; y < LATTICE; y++)
    for (let x = 0; x < LATTICE; x++) {
      const a = part(f(x * f(0.1031)));
      const b = part(f(y * f(0.1031)));
      const c = f(33.33);
      const d = f(f(f(a * f(b + c)) + f(b * f(a + c))) + f(a * f(a + c)));
      const sum = f(f(a + d) + f(b + d));
      data[y * LATTICE + x] = Math.round(part(f(sum * f(a + d))) * 255);
    }
  return data;
}
function createLattice(gpu, device) {
  const texture = gpu.texture({
    label: "Arising lattice",
    format: "r8unorm",
    size: [LATTICE, LATTICE],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  });
  device.queue.writeTexture({ texture }, lattice(), { bytesPerRow: LATTICE }, [LATTICE, LATTICE]);
  const linear = (
    /** @type {const} */
    { minFilter: "linear", magFilter: "linear" }
  );
  const filter = device.createSampler({ ...linear, addressModeU: "repeat", addressModeV: "repeat" });
  return { texture, view: texture.createView(), filter };
}
var LUMP = (
  /* wgsl */
  `
fn lump(p: vec2f) -> f32 {
  let i = floor(p);
  var f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return textureSampleLevel(lattice, smoothly, (i + f + 0.5) / ${LATTICE}.0, 0.0).r;
}`
);

// src/arising/ring.js
var RING_NUMBERS = 8;

// src/arising/light.js
function createLight(device, { code: code2, lengths }, grid, shadow, cover, { hits, solids }, formats, stats) {
  const gpu = allocator(device, stats);
  const VERTEX = GPUShaderStage.VERTEX;
  const COMPUTE = GPUShaderStage.COMPUTE;
  const EVERY = VERTEX | COMPUTE | GPUShaderStage.FRAGMENT;
  const blocks2 = [...code2.matchAll(/@group\(0\) @binding\((\d+)\) var<uniform>/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  const last = blocks2[blocks2.length - 1];
  const layout = device.createBindGroupLayout({
    label: "Arising light",
    entries: [
      ...blocks2.map((binding) => ({ binding, visibility: EVERY, buffer: {} })),
      { binding: 1, visibility: EVERY, buffer: { type: "read-only-storage" } },
      { binding: last + 1, visibility: EVERY, texture: {} },
      { binding: last + 2, visibility: EVERY, sampler: {} },
      { binding: last + 3, visibility: EVERY, texture: {} },
      ...shadow.people.layout(EVERY)
    ]
  });
  if (lengths.length !== blocks2.length)
    throw new Error(`Light: the shader declares ${blocks2.length} value blocks, the kernel gives ${lengths.length}.`);
  const buffers = Array.from(
    lengths,
    (n) => gpu.buffer({ label: "Arising light", size: n * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  );
  const group = device.createBindGroup({
    layout,
    entries: [
      ...blocks2.map((binding, i) => ({ binding, resource: { buffer: buffers[i] } })),
      { binding: 1, resource: { buffer: grid } },
      { binding: last + 1, resource: shadow.view },
      { binding: last + 2, resource: shadow.filter },
      { binding: last + 3, resource: cover.map },
      ...shadow.people.entries
    ]
  });
  const lattice2 = createLattice(gpu, device);
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const ring = gpu.buffer({ label: "Arising ring", size: 4 * RING_NUMBERS, usage: UNIFORM | COPY_DST });
  let held = new Float32Array(lengths[0]);
  function set(values) {
    let at = 0;
    for (const [i, n] of lengths.entries()) {
      device.queue.writeBuffer(buffers[i], 0, values, at, n);
      at += n;
    }
    held = values.slice(0, lengths[0]);
  }
  const context = {
    device,
    code: code2,
    layout,
    group,
    formats,
    depth: DEPTH,
    shade: shadow.context,
    stats,
    pictureValues: () => held,
    hits,
    solids,
    ring,
    lattice: lattice2
  };
  return {
    context,
    set,
    destroy() {
      for (const made of [...buffers, ring, lattice2.texture]) gpu.free(made);
    }
  };
}

// src/arising/shadow.js
var SHADOW = "rgba16float";
var HEIGHT = "r16float";
var ORDER = "depth32float";
var DARK = -0.04;
var code = () => (
  /* wgsl */
  `
const RINGS = ${rings}.0;
const COLUMNS = ${columns2}.0;
const DU = ${du};
const R0 = ${r0}.0;
@group(0) @binding(0) var<uniform> sun: vec4f;
@group(0) @binding(1) var heights: texture_2d<f32>;   // the surface's (the land's or the sea's), over the ground at the Eye
@group(0) @binding(2) var between: sampler;
fn groundOf(texel: vec2f) -> vec3f {
  let r = R0 * (exp(texel.x * DU) - 1.0);
  let a = texel.y * DU;
  return vec3f(r * cos(a), textureLoad(heights, vec2i(texel), 0).x - ${clearance}, -r * sin(a));
}
fn texelAt(texel: vec2f) -> f32 { return R0 * exp(texel.x * DU) * DU; }
fn onMap(texel: vec2f) -> vec4f {
  let at = 2.0 * texel / vec2f(RINGS + 1.0, COLUMNS) - 1.0;
  return vec4f(at.x, -at.y, 0.0, 1.0);
}
fn heightAt(p: vec2f) -> f32 {
  let row = min(log(1.0 + length(p) / R0) / DU, RINGS);
  let column = atan2(-p.y, p.x) / DU;
  return textureSampleLevel(heights, between, vec2f((row + 0.5) / (RINGS + 1.0), (column + 0.5) / COLUMNS), 0.0).x;
}
// the sun's ray over the ground: the way it goes toward the sun, and how far it climbs a metre
struct Ray { way: vec2f, rise: f32 }
fn sunRay() -> Ray {
  let level = max(length(sun.xz), 1e-3);
  return Ray(sun.xz / level, max(sun.y, 0.0) / level);
}
const DISC = 0.0047;   // the sun's angular radius
// a thing that hides the sun from the ground: how far over the ground one must stand to see it, and half the soft edge
struct Caster { @location(0) held: vec4f, @builtin(frag_depth) order: f32 }
fn caster(over: f32, soft: f32) -> Caster {
  // (flat ground under a sun overhead has no edge at all, and an edge of 0 is no number to divide by)
  return Caster(vec4f(over, max(soft, 1e-3), 1.0, 1.0), 0.5 + 0.5 * over / (abs(over) + 10.0));
}
/** the box of the map that the shade of a thing wide to either side and tall can reach (Landfall's shadeBoxes): a
 * strip of four corners, 0 to 3, and another, 4 to 7, for what of the box crosses the map's seam (drawBoxes) */
fn boxOf(foot: vec2f, wide: f32, tall: f32, id: u32) -> vec4f {
  if sun.y <= 0.01 { return vec4f(2.0, 2.0, 2.0, 1.0); }
  let ray = sunRay();
  let away = -ray.way;
  let long = min(tall / ray.rise, 40.0 * tall) * 1.25 + wide;   // (more, for ground that falls)
  // the strip of ground it can shade, sampled; where the Eye is in it, the box is every bearing
  let along = -dot(foot, away);
  let aside = abs(foot.x * away.y - foot.y * away.x);
  let middle = foot + away * 0.5 * long;
  let c0 = atan2(-middle.y, middle.x);
  var u = vec2f(1e9, 0.0);
  var a = vec2f(1e9, -1e9);
  for (var i = 0; i <= 24; i++) {
    for (var s = -1; s <= 1; s++) {
      let p = foot + away * (-wide + (long + wide) * f32(i) / 24.0) + vec2f(-away.y, away.x) * wide * f32(s);
      let ring = log(1.0 + length(p) / R0);
      var turn = atan2(-p.y, p.x) - c0;
      turn -= 6.283185307 * round(turn / 6.283185307);
      u = vec2f(min(u.x, ring), max(u.y, ring));
      a = vec2f(min(a.x, turn), max(a.y, turn));
    }
  }
  if aside < wide + 1.0 && along > -wide - 1.0 && along < long + 1.0 {
    u.x = 0.0;
    a = vec2f(-3.141592654, 3.141592654);
  } else if along > 0.0 && along < long {
    // (the nearest the strip comes may fall between samples)
    u.x = min(u.x, log(1.0 + max(0.0, aside - wide) / R0));
  }
  let near = max(0.0, floor(u.x / DU) - 2.0);
  let far = min(RINGS + 1.0, ceil(u.y / DU) + 3.0);
  let n = min(COLUMNS, ceil((a.y - a.x) / DU) + 5.0);
  var first = floor((c0 + a.x) / DU) - 2.0;
  first -= COLUMNS * floor(first / COLUMNS);
  var t = vec2f(first, min(COLUMNS, first + n));
  if id > 3u { t = vec2f(0.0, max(0.0, first + n - COLUMNS)); }
  return onMap(vec2f(select(near, far, (id & 1u) == 1u), select(t.x, t.y, (id & 2u) == 2u)));
}`
);
var land = () => (
  /* wgsl */
  `
@group(0) @binding(3) var<storage, read> grid: array<f32>;
const TAPS = 48;
const HIGHEST = 3200.0;  // metres: nothing stands higher over the lowest ground, so no ray is followed past it
@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn surface(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let at = vec2u(p.xy);
  return vec4f(max(grid[at.x * ${columns2}u + at.y], ${sea}) - grid[0], 0, 0, 1);
}
@fragment fn land(@builtin(position) at: vec4f) -> Caster {
  let texel = floor(at.xy);
  let p = groundOf(texel).xz;
  let h = textureLoad(heights, vec2i(texel), 0).x;
  let ray = sunRay();
  let rise = ray.rise;
  let size = texelAt(texel);
  // the edge is never sharper than the grid's texel, nor than the height's own half-float step
  let edge = 0.5 * size * rise + abs(h) / 1024.0;
  let first = 1.5 * size;
  let last = clamp(HIGHEST / max(rise, 0.02), 4.0 * first, 60000.0);
  let grow = pow(last / first, 1.0 / f32(TAPS - 1));
  var most = vec2f(-1e4, 1.0);
  var s = first;
  for (var k = 0; k < TAPS; k++) {
    let over = heightAt(p + ray.way * s) - s * rise - h;
    if over > most.x { most = vec2f(over, s * DISC + edge); }
    s *= grow;
  }
  return caster(most.x, most.y);
}`
);
var PEOPLE = { side: 512, most: 4, format: (
  /** @type {const} */
  "depth16unorm"
) };
function createPeopleLight(device, gpu) {
  const { side, most, format: format2 } = PEOPLE;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const pictures = gpu.texture({
    ...{ label: "Arising people's light", format: format2, size: [side, side, most] },
    usage: RENDER_ATTACHMENT | TEXTURE_BINDING
  });
  const nearer = device.createSampler({ compare: "less-equal", minFilter: "linear", magFilter: "linear" });
  const numbers = new Float32Array(8 * most);
  const facts = gpu.texture({
    ...{ label: "Arising lit people", format: "rgba32float", size: [2, most] },
    usage: TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  });
  let on = true;
  const write = () => {
    const now = numbers.map((x, i) => i % 8 === 7 && !(on && numbers[i - 4] > 0) ? 0 : x);
    device.queue.writeTexture({ texture: facts }, now, { bytesPerRow: 32 }, [2, most]);
  };
  write();
  return {
    format: format2,
    /** (20 and up are theirs in every group that has the shadow map: mountains.rs, shadow_code) the entries of a layout, for the stages that read them, and what they are */
    layout: (visibility) => [
      { binding: 20, visibility, texture: { sampleType: "depth", viewDimension: "2d-array" } },
      { binding: 21, visibility, sampler: { type: "comparison" } },
      { binding: 22, visibility, texture: { sampleType: "unfilterable-float" } }
    ],
    entries: [
      { binding: 20, resource: pictures.createView({ dimension: "2d-array" }) },
      { binding: 21, resource: nearer },
      { binding: 22, resource: facts.createView() }
    ],
    /** where person `person` is drawn */
    view(person) {
      if (person >= most) throw new Error(`Shadows: a scene can have ${most} people, and this one has more.`);
      return pictures.createView({ dimension: "2d", baseArrayLayer: person, arrayLayerCount: 1 });
    },
    /** Their picture is drawn: the ball round them [x, y, z, radius], and the way to the light. */
    drawn(person, ball, light) {
      numbers.set([...ball, ...light], 8 * person);
      write();
    },
    /** How much of them there is to shade anything, 0 to 1. */
    shades(person, value) {
      if (numbers[8 * person + 7] === value) return;
      numbers[8 * person + 7] = value;
      write();
    },
    /** Bench only: nobody shades anything. */
    show(shown) {
      on = shown;
      write();
    },
    destroy() {
      gpu.free(pictures);
      gpu.free(facts);
    }
  };
}
async function createShadow(device, stats) {
  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const texture = (label, format2) => gpu.texture({ label, format: format2, size: [rings + 1, columns2], usage: TEXTURE_BINDING | RENDER_ATTACHMENT });
  const map = texture("Arising shadows", SHADOW);
  const order = texture("Arising shadow casters", ORDER);
  const height = texture("Arising shadow heights", HEIGHT);
  const sunBuffer = gpu.buffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const filter = device.createSampler({ minFilter: "linear", magFilter: "linear", addressModeV: "repeat" });
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({
    label: "Arising shade",
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: VERTEX | FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} }
    ]
  });
  const group = device.createBindGroup({
    layout,
    entries: [
      { binding: 0, resource: { buffer: sunBuffer } },
      { binding: 1, resource: height.createView() },
      { binding: 2, resource: filter }
    ]
  });
  const highest = { format: ORDER, depthWriteEnabled: true, depthCompare: "greater" };
  const module = await compileWGSL(device, "Arising shadows", code() + land());
  const pipeline = (entryPoint, format2, from, depthStencil) => device.createRenderPipelineAsync({
    label: `Arising shadows, ${entryPoint}`,
    layout: from,
    vertex: { module, entryPoint: "full" },
    fragment: { module, entryPoint, targets: [{ format: format2 }] },
    depthStencil
  });
  const [surface, caster] = await Promise.all([
    pipeline("surface", HEIGHT, "auto"),
    pipeline("land", SHADOW, device.createPipelineLayout({ bindGroupLayouts: [layout] }), highest)
  ]);
  const view = map.createView();
  const people = createPeopleLight(device, gpu);
  const sun = new Float32Array(4);
  let on = true;
  let made = false;
  let fresh = null;
  function setSun([x, y, z]) {
    if (x === sun[0] && y === sun[1] && z === sun[2]) return;
    if (!(y < DARK && sun[1] < DARK)) made = false;
    sun.set([x, y, z]);
  }
  function encode(encoder, layers) {
    if (made) return;
    made = true;
    if (fresh) {
      const pass2 = encoder.beginRenderPass({
        colorAttachments: [{ view: height.createView(), loadOp: "clear", storeOp: "store" }]
      });
      pass2.setPipeline(surface);
      const entries = [{ binding: 3, resource: { buffer: fresh } }];
      pass2.setBindGroup(0, device.createBindGroup({ layout: surface.getBindGroupLayout(0), entries }));
      pass2.draw(3);
      pass2.end();
      fresh = null;
    }
    device.queue.writeBuffer(sunBuffer, 0, sun);
    const clearValue = [-1e4, 1, 1, 1];
    const pass = encoder.beginRenderPass({
      label: "Arising shadows",
      colorAttachments: [{ view, loadOp: "clear", storeOp: "store", clearValue }],
      depthStencilAttachment: {
        view: order.createView(),
        depthClearValue: 0,
        depthLoadOp: "clear",
        depthStoreOp: "discard"
      }
    });
    if (on) {
      pass.setPipeline(caster);
      pass.setBindGroup(0, group);
      pass.draw(3);
      for (const layer of layers) layer.shade?.(pass);
    }
    pass.end();
    stats.shadowMaps = (stats.shadowMaps ?? 0) + 1;
  }
  const by = { srcFactor: "zero", dstFactor: "src" };
  const over = { view, target: { format: SHADOW, writeMask: GPUColorWrite.ALPHA } };
  return {
    view,
    filter,
    people,
    setSun,
    encode,
    /** @type {ShadeContext} */
    context: {
      renew() {
        made = false;
      },
      code: code(),
      layout,
      group,
      over,
      people,
      solid: { target: { format: SHADOW, writeMask: GPUColorWrite.RED | GPUColorWrite.GREEN }, depthStencil: highest },
      veil: {
        target: { format: SHADOW, blend: { color: by, alpha: by }, writeMask: GPUColorWrite.BLUE },
        depthStencil: { format: ORDER, depthWriteEnabled: false, depthCompare: "always" }
      }
    },
    /** the land's heights changed: `grid` is the terrain's buffer */
    setTerrain(grid) {
      fresh = grid;
      made = false;
    },
    /** what casts shadows changed */
    renew() {
      made = false;
    },
    /** Bench only: light everything, as the CPU's colours are. */
    show(shown) {
      on = shown;
      made = false;
      people.show(shown);
    },
    destroy() {
      people.destroy();
      for (const held of [map, order, height, sunBuffer]) gpu.free(held);
    }
  };
}

// src/arising/draw.js
async function createDraw(canvas, code2, uniforms, fail = (error) => reportError(error), fieldSpec = null) {
  if (!navigator.gpu) throw new Error("Sky draw requires WebGPU.");
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error("Sky draw could not find a WebGPU adapter.");
  const timestamp = adapter.features.has("timestamp-query");
  const device = await adapter.requestDevice({ requiredFeatures: timestamp ? ["timestamp-query"] : [] });
  const { vendor, architecture, device: deviceName, description } = adapter.info ?? {};
  const info = { vendor, architecture, device: deviceName, description };
  device.addEventListener(
    "uncapturederror",
    ({ error }) => fail(new Error(error.message, { cause: error }), "Rendering the scene")
  );
  device.lost.then(({ reason, message }) => {
    if (reason !== "destroyed")
      fail(new Error(`GPU device lost (${reason}). ${message} Reload the scene to reconnect.`), "Rendering the scene");
  });
  try {
    const renderer = await setup(device, info, canvas, code2, uniforms, fieldSpec, fail);
    return {
      ...renderer,
      device,
      destroy() {
        renderer.destroy();
        device.destroy();
      }
    };
  } catch (error) {
    device.destroy();
    throw error;
  }
}
async function setup(device, info, canvas, code2, uniforms, fieldSpec, fail) {
  const stats = {
    adapter: info,
    uploadedBytes: 0,
    pipelineBuilds: 0,
    submissions: 0,
    readbacks: 0,
    liveAllocations: 0,
    bufferBytes: 0
  };
  const gpu = allocator(device, stats);
  const context = canvas.getContext("webgpu");
  const format2 = navigator.gpu.getPreferredCanvasFormat();
  const formats = [format2];
  const pictures = /* @__PURE__ */ new Map();
  let pipelines = /* @__PURE__ */ new Map();
  pictures.set("", pipelines);
  let retained = [null, null];
  let uniformBuffer;
  let lastWidth = 0;
  let lastHeight = 0;
  const hitsSpec = fieldSpec?.hits ? fieldSpec : null;
  const field = fieldSpec && !hitsSpec ? createField(device, updateBindings) : null;
  let hits;
  let blades = null;
  let light = null;
  let shadow = null;
  let cover = null;
  const layers = [];
  const depths = /* @__PURE__ */ new Map();
  let copied = false;
  let solidDepth = (
    /** @type {GPUTextureView | null} */
    null
  );
  const reach = fieldSpec?.blades ? createReach(device, stats) : null;
  let mask = null;
  stats.field = field?.stats ?? null;
  function updateBindings(view, sampler) {
    retained = [view, sampler];
    for (const entry of pictures.values().flatMap((map) => map.values())) {
      const resources = [{ binding: 0, resource: { buffer: uniformBuffer } }];
      if (view) resources.push({ binding: 1, resource: view });
      if (sampler) resources.push({ binding: 2, resource: sampler });
      if (shadow) resources.push({ binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.filter });
      if (shadow) resources.push(...shadow.people.entries);
      if (cover) resources.push({ binding: 4, resource: cover.map }, { binding: 5, resource: cover.table });
      entry.bindings = (field || hitsSpec) && !view ? null : device.createBindGroup({ layout: entry.pipeline.getBindGroupLayout(0), entries: resources });
    }
    lastWidth = 0;
  }
  let mainModule, floor;
  let compileFor;
  try {
    if (!context) throw new Error("Sky canvas could not open a WebGPU context.");
    const module = await compileWGSL(device, "Arising sky", code2);
    uniformBuffer = gpu.buffer({
      size: uniforms.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    if (hitsSpec && fieldSpec?.light) shadow = await createShadow(device, stats);
    const layout = hitsSpec ? device.createPipelineLayout({
      bindGroupLayouts: [
        device.createBindGroupLayout({
          entries: [
            { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
            { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "unfilterable-float" } },
            ...fieldSpec.light ? [
              { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
              { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: {} },
              {
                binding: 5,
                visibility: GPUShaderStage.FRAGMENT,
                texture: { sampleType: "unfilterable-float" }
              },
              ...shadow.people.layout(GPUShaderStage.FRAGMENT)
            ] : []
          ]
        })
      ]
    }) : "auto";
    async function compile(targetFormat, source = mainModule, into = pipelines) {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising sky ${targetFormat}`,
        layout,
        vertex: { module: source, entryPoint: "vs" },
        fragment: { module: source, entryPoint: "fs", targets: [{ format: targetFormat }] },
        depthStencil: fieldSpec?.blades ? DEPTH.behind : void 0
      });
      into.set(targetFormat, { pipeline, bindings: null });
      stats.pipelineBuilds++;
    }
    mainModule = module;
    compileFor = compile;
    if (fieldSpec?.light) {
      cover = createCover(device, stats);
    }
    const prepareHits = async () => {
      if (field) await field.prepare(fieldSpec);
      else if (hitsSpec) hits = await createHits(device, hitsSpec, stats, updateBindings);
      if (!fieldSpec?.blades) return;
      if (!hits?.grid) throw new Error("Blades need the terrain grid: give the draw a hits spec with gridBytes.");
      [floor, mask, blades] = await Promise.all([
        createFloor(device, formats, stats),
        createMask(device, formats, stats),
        createBlades(
          device,
          fieldSpec.blades,
          hits.grid,
          shadow,
          cover,
          formats,
          stats,
          (error) => fail(error, "Drawing the meadow")
        )
      ]);
    };
    await Promise.all([compile(format2), prepareHits()]);
    updateBindings(...retained);
    if (fieldSpec?.light) {
      const now = { hits: () => retained[0], solids: () => solidDepth };
      light = createLight(device, fieldSpec.light, hits.grid, shadow, cover, now, formats, stats);
    }
    stats.hits = hits?.stats ?? null;
    context.configure({ device, format: format2, alphaMode: "opaque" });
  } catch (error) {
    field?.destroy();
    hits?.destroy();
    blades?.destroy();
    light?.destroy();
    shadow?.destroy();
    cover?.destroy();
    uniformBuffer?.destroy();
    throw error;
  }
  function depthFor(name, width, height) {
    let held = depths.get(name);
    if (held?.width === width && held.height === height && !copied) return held;
    if (held) gpu.free(held);
    held = gpu.texture({
      label: `Arising ${name} depth`,
      size: [width, height],
      format: FORMAT,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | (copied ? GPUTextureUsage.COPY_SRC : 0)
    });
    depths.set(name, held);
    return held;
  }
  function encode(values, view, targetFormat, width, height, writes) {
    const encoder = device.createCommandEncoder();
    shadow?.encode(encoder, layers);
    if (hits) {
      const prepared = hits.encode(
        encoder,
        width,
        height,
        writes && {
          querySet: writes.querySet,
          beginningOfPassWriteIndex: writes.index,
          endOfPassWriteIndex: writes.index + 1
        }
      );
      if (writes) writes.record(prepared);
    }
    const standing = drawn;
    const look = standing.find((layer) => layer.under);
    const aside = look?.under?.(width, height, targetFormat) ?? null;
    if (blades && bladesOn) blades.pick(encoder, retained[0]);
    for (const layer of standing) layer.prepare?.(encoder);
    const { pipeline, bindings } = pipelines.get(targetFormat);
    if (!bindings) throw new Error("Retained input is not ready.");
    device.queue.writeBuffer(uniformBuffer, 0, values);
    stats.uploadedBytes += values.byteLength;
    let pass;
    const reads = !!reach?.wanted() || standing.some((layer) => layer.reads?.());
    const begin = (opens, closes, held) => encoder.beginRenderPass({
      colorAttachments: [
        { view: aside ?? view, loadOp: opens ? "clear" : "load", storeOp: "store", clearValue: [0, 0, 0, 1] }
      ],
      depthStencilAttachment: held && (held === solidDepth ? { view: held, depthReadOnly: true } : {
        view: held.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: closes ? "discard" : "store"
      }),
      // (a pass in the middle keeps no time: one that asks for neither end is refused, and the picture with it)
      timestampWrites: writes && (opens || closes && !aside) ? {
        querySet: writes.querySet,
        ...opens && { beginningOfPassWriteIndex: writes.index + 2 },
        ...closes && !aside && { endOfPassWriteIndex: writes.index + 3 }
      } : void 0
    });
    const land3 = () => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindings);
      pass.draw(3);
      for (const layer of standing) layer.surface?.(pass, targetFormat);
    };
    const solids = () => {
      if (blades && bladesOn) blades.encode(pass, targetFormat);
      for (const layer of standing) layer.solid?.(pass, targetFormat);
    };
    const depth = blades ? depthFor("picture", width, height) : void 0;
    if (depth) {
      pass = begin(true, false, depth);
      floor(pass, targetFormat, retained[0]);
      solids();
      pass.end();
      pass = begin(false, !reads, depthFor("mask", width, height));
      const held = depth.createView();
      mask(pass, targetFormat, "mask", retained[0], held);
      land3();
      mask(pass, targetFormat, "again", retained[0], held);
    } else {
      pass = begin(true, true);
      land3();
    }
    if (reads && depth) {
      pass.end();
      solidDepth = depth.createView();
      reach?.encode(encoder, solidDepth, width, height);
      pass = begin(false, true, solidDepth);
      for (const layer of standing) layer.onSolids?.(pass, targetFormat);
    }
    for (const layer of standing) layer.blended?.(pass, targetFormat);
    pass.end();
    solidDepth = null;
    const ends = writes && { querySet: writes.querySet, endOfPassWriteIndex: writes.index + 3 };
    if (aside) look?.over?.(encoder, view, targetFormat, ends);
    return encoder;
  }
  function submit(encoder) {
    device.queue.submit([encoder.finish()]);
    stats.submissions++;
  }
  const last = new Float32Array(uniforms.length);
  let lastHitsBuild;
  let heights = (
    /** @type {Float32Array | null} */
    null
  );
  let levels = (
    /** @type {Float32Array | undefined} */
    void 0
  );
  let land2 = (
    /** @type {import('./ground.js').Ground | null} */
    null
  );
  function setLand() {
    if (!heights) throw new Error("setLevels: set the grid (setGrid) before the water that lies on it.");
    const made = ground2(heights, heights[0] + clearance, levels);
    land2 = made;
    for (const layer of layers) layer.setLand?.(made);
    return made;
  }
  let bladesOn = true;
  let drawn = [];
  let layersOn = true;
  const timing = createTiming(device, stats, submit);
  const idle = () => device.queue.onSubmittedWorkDone();
  function draw(values, width = canvas.width, height = canvas.height) {
    if (field && !field.stats.handle) return false;
    const resized = width !== lastWidth || height !== lastHeight;
    const hitsChanged = hits && (lastHitsBuild !== hits.stats.builds || hits.needsBuild(width, height));
    if (!resized && !hitsChanged && !reach?.wanted() && values.every((value, index) => value === last[index]))
      return false;
    const view = context.getCurrentTexture().createView();
    submit(encode(values, view, format2, width, height, timing.writes()));
    last.set(values);
    lastWidth = width;
    lastHeight = height;
    lastHitsBuild = hits?.stats.builds;
    return true;
  }
  function destroy() {
    field?.destroy();
    hits?.destroy();
    blades?.destroy();
    for (const layer of layers) layer.destroy();
    light?.destroy();
    shadow?.destroy();
    cover?.destroy();
    for (const held of depths.values()) gpu.free(held);
    context?.unconfigure();
    timing.destroy();
    gpu.free(uniformBuffer);
    pictures.clear();
  }
  return {
    draw,
    ...createReadback(device, format2, stats, encode, submit),
    /** A picture to read: its colours as the screen has them, four bytes a pixel, and how far what each pixel shows is,
     * metres (Infinity: the sky). @returns {Promise<{colours: Uint8Array, far: Float32Array}>} */
    async seen(values, width, height) {
      const size = [width, height];
      const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC;
      const picture = device.createTexture({ label: "Arising seen", size, format: format2, usage });
      try {
        copied = true;
        let encoder;
        try {
          encoder = encode(values, picture.createView(), format2, width, height);
        } finally {
          copied = false;
        }
        const colours = readTexture(device, picture, 4, encoder, submit);
        const depth = readTexture(device, depths.get("picture"), 4);
        stats.readbacks += 2;
        const [bytes, deep] = await Promise.all([colours, depth]);
        if (format2 === "bgra8unorm")
          for (let i = 0; i < bytes.length; i += 4) [bytes[i], bytes[i + 2]] = [bytes[i + 2], bytes[i]];
        const far = new Float32Array(deep.buffer).map((d) => d < 1 ? 50 * d / (1 - d) : Number.POSITIVE_INFINITY);
        return { colours: bytes, far };
      } finally {
        picture.destroy();
        lastWidth = 0;
      }
    },
    stats,
    idle,
    timestamp: timing.timestamp,
    startTiming: timing.startTiming,
    finishTiming: timing.finishTiming,
    cancelTiming: timing.cancelTiming,
    destroy,
    setHits: hits?.setHits,
    /** The blades' values for the next picture (Mountains.bladeValues, bladeLengths). */
    setBlades: blades ? (values, lengths) => blades.set(values, lengths) : void 0,
    /** What a layer is made with (light.js), and the light's values for the next picture (Mountains.lightValues). */
    light: light?.context,
    setLight: light ? (values) => {
      light.set(values);
      shadow.setSun(values.subarray(24, 27));
    } : void 0,
    /** Draw this layer from now on: its surface on the land and the sea, its solid part after the blades, its blended part last.
     * @param {import('./light.js').Layer} layer */
    addLayer(layer) {
      layers.push(layer);
      if (layersOn) drawn.push(layer);
      if (land2) layer.setLand?.(land2);
      shadow.renew();
      lastWidth = 0;
    },
    /** Let a layer go. @param {import('./light.js').Layer} layer */
    removeLayer(layer) {
      for (const list of [layers, drawn]) if (list.includes(layer)) list.splice(list.indexOf(layer), 1);
      layer.destroy();
      shadow.renew();
      lastWidth = 0;
    },
    /** What a layer holds has changed by itself: the next picture is drawn though the view is the same. */
    redraw() {
      lastWidth = 0;
    },
    /** Whether anything drawn over or on the land changes by itself, wherever one looks. */
    moving: () => layers.some((layer) => layer.moving?.()),
    /** Bench only: leave the layers and every shadow out of the picture. */
    showLayers(on) {
      layersOn = on;
      drawn = on ? [...layers] : [];
      shadow?.show(on);
      lastWidth = 0;
    },
    /** Bench only: leave this one layer out of the picture (its shadow stays), or none (null). */
    leaveOut(name) {
      if (name !== null && !layers.some((layer) => layer.name === name))
        throw new Error(
          `leaveOut: no layer named ${JSON.stringify(name)}. The layers are ${layers.map((l) => l.name).join(", ")}.`
        );
      drawn = layers.filter((layer) => layer.name !== name);
      lastWidth = 0;
    },
    /** Bench only: build another picture (its own shader, the same bindings and resources) before any timing; `usePicture` swaps to it. */
    async addPicture(name, source, length) {
      if (length * 4 > uniformBuffer.size)
        throw new Error(
          `addPicture: the picture ${JSON.stringify(name)} reads ${length * 4} bytes of values, more than the ${uniformBuffer.size} the buffer holds. Build the biggest picture first.`
        );
      if (!name || pictures.has(name))
        throw new Error(
          `addPicture: the name ${JSON.stringify(name)} is empty or taken. Give each picture its own name.`
        );
      const map = /* @__PURE__ */ new Map();
      const module = await compileWGSL(device, "Arising sky", source);
      await compileFor(format2, module, map);
      pictures.set(name, map);
      updateBindings(...retained);
    },
    usePicture(name) {
      const map = pictures.get(name);
      if (!map) throw new Error(`usePicture: no picture named ${JSON.stringify(name)}. Add it with addPicture first.`);
      pipelines = map;
      lastWidth = 0;
    },
    showBlades(on) {
      bladesOn = on;
      lastWidth = 0;
    },
    bladeStats: blades?.stats,
    /** What covers the ground (cover.js), once it is made. */
    setCover(made) {
      cover.set(made);
      lastWidth = 0;
    },
    setGrid(data) {
      hits.setGrid(data);
      shadow?.setTerrain(hits.grid);
      blades?.setTerrain(data);
      heights = data.subarray(0, columns2 * (rings + 1));
      setLand();
    },
    /** The river's levels (water-store.js), as the heights are laid. Gives the land, with its water.
     * @param {Float32Array} given */
    setLevels(given) {
      levels = given;
      return setLand();
    },
    readHits: hits?.readHits,
    /** Metres to what shows at a pixel, whatever stands there; the next picture answers. */
    reach: reach?.at
  };
}
function createReadback(device, format2, stats, encode, submit) {
  const gpu = allocator(device, stats);
  async function readPixels(values, width, height) {
    const texture = gpu.texture({
      size: [width, height],
      format: format2,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
    });
    try {
      const encoder = encode(values, texture.createView(), format2, width, height);
      const bytes = await readTexture(device, texture, 4, encoder, (e) => {
        submit(e);
        stats.readbacks++;
      });
      if (format2 === "bgra8unorm")
        for (let i = 0; i < bytes.length; i += 4) [bytes[i], bytes[i + 2]] = [bytes[i + 2], bytes[i]];
      return bytes;
    } finally {
      gpu.free(texture);
    }
  }
  async function compare(values, width, height, points) {
    const bytes = await readPixels(values, width, height);
    return points.map(([x, y]) => {
      const offset = (y * width + x) * 4;
      return [bytes[offset], bytes[offset + 1], bytes[offset + 2]];
    });
  }
  return { compare, pixels: readPixels };
}
function createTiming(device, stats, submit) {
  const gpu = allocator(device, stats);
  const timestamp = device.features.has("timestamp-query");
  let timing;
  const ring = [{}, {}];
  function claim(count2) {
    const slot = ring.find((s) => !s.busy);
    if (!slot) return void 0;
    if (!slot.queries || slot.capacity < count2 * 4) {
      if (slot.queries) {
        gpu.free(slot.queries);
        gpu.free(slot.resolved);
        gpu.free(slot.readback);
      }
      const size = count2 * 32;
      slot.capacity = count2 * 4;
      slot.queries = gpu.querySet({ type: "timestamp", count: slot.capacity });
      slot.resolved = gpu.buffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
      slot.readback = gpu.buffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    }
    return slot;
  }
  function startTiming(count2) {
    if (!timestamp) return false;
    if (timing) throw new Error("Sky timing is already active.");
    const slot = claim(count2);
    if (!slot) return false;
    slot.busy = true;
    timing = { count: 0, hitsRan: [], limit: count2 * 4, slot };
    return true;
  }
  function cancelTiming() {
    if (!timing) return;
    timing.slot.busy = false;
    timing = void 0;
  }
  async function finishTiming() {
    if (!timing) throw new Error("Sky timing was not started (every slot of the timing ring was in use).");
    const { count: count2, hitsRan, slot } = timing;
    const { queries, resolved, readback } = slot;
    timing = void 0;
    const size = count2 * 32;
    try {
      const encoder = device.createCommandEncoder();
      encoder.resolveQuerySet(queries, 0, count2 * 4, resolved, 0);
      encoder.copyBufferToBuffer(resolved, 0, readback, 0, size);
      submit(encoder);
      stats.readbacks++;
      await readback.mapAsync(GPUMapMode.READ, 0, size);
      const times = new BigUint64Array(readback.getMappedRange(0, size));
      const ms = (from, to) => Number(times[to] - times[from]) / 1e6;
      const parts = Array.from({ length: count2 }, (_, i) => ({
        hits: hitsRan[i] ? ms(i * 4, i * 4 + 1) : 0,
        // the passes overlap on the GPU (the picture's own begin comes before the hits pass has ended): the picture is counted
        // from the hits pass's end, so the two never overlap and sum to the frame
        picture: hitsRan[i] ? ms(i * 4 + 1, i * 4 + 3) : ms(i * 4 + 2, i * 4 + 3),
        // the draw's first and last timestamps, absolute (ms), for a span of many frames
        start: Number(times[i * 4 + (hitsRan[i] ? 0 : 2)]) / 1e6,
        end: Number(times[i * 4 + 3]) / 1e6
      }));
      const totals = Array.from({ length: count2 }, (_, i) => hitsRan[i] ? ms(i * 4, i * 4 + 3) : parts[i].picture);
      return Object.assign(totals, { parts });
    } finally {
      if (readback.mapState === "mapped") readback.unmap();
      slot.busy = false;
    }
  }
  function writes() {
    let timestampWrites;
    if (timing) {
      const index = timing.count * 4;
      if (index >= timing.limit) throw new Error("Sky timing sample count exceeded.");
      timestampWrites = { querySet: timing.slot.queries, index };
      timing.hitsRan.push(false);
      timestampWrites.record = (ran) => {
        timing.hitsRan[index / 4] = ran;
      };
      timing.count++;
    }
    return timestampWrites;
  }
  return {
    timestamp,
    startTiming,
    finishTiming,
    cancelTiming,
    writes,
    destroy() {
      for (const s of ring) {
        if (s.queries) gpu.free(s.queries);
        if (s.resolved) gpu.free(s.resolved);
        if (s.readback) gpu.free(s.readback);
      }
    }
  };
}
export {
  createDraw
};
