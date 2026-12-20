import { shaping } from './shaping-wgsl.js';
import v8 from './v8.json' with { type: 'json' };

export { v8 };

const { columns, rows, radialScale, step } = v8.grid;
const nodes = columns * rows;
const heightBytes = nodes * Float32Array.BYTES_PER_ELEMENT;
const levelCount = v8.river.sections.length;
const levelBytes = 2 * levelCount * Float32Array.BYTES_PER_ELEMENT;
const workgroups = Math.ceil(nodes / 64);

function shapeInputs() {
  const control = [];
  const pack = (values) => {
    const start = control.length;
    for (const row of values) control.push(...row);
    return start;
  };
  const packCourse = (points) => {
    let length = 0;
    return pack(
      points.map(([x, z], i) => {
        if (i > 0) length += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
        return [x, z, length];
      }),
    );
  };

  const ranges = v8.ranges;
  const coneOffsets = ranges.map(({ cones }) => pack(cones));
  const crests = ranges.map(({ crest }) => packCourse(crest.points));
  const pins = pack(v8.pins.map(({ x, z, correction, radius }) => [x, z, correction, radius]));
  const primary = v8.pins.findIndex((pin) => pin.name === v8.primarySummit);
  if (primary < 0) throw new Error('V8 primary summit is missing');
  const coast = packCourse(v8.shore.points);
  const river = packCourse(v8.river.sections);
  const riverSection = pack(v8.river.sections.map((section) => section.slice(2)));
  const f32 = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  const floatArray = (a) => `array(${a.map(f32).join(', ')})`;
  const uintArray = (a) => `array(${a.map((n) => `${n}u`).join(', ')})`;
  const vectorArray = (a) => `array(${a.map((v) => `vec${v.length}f(${v.map(f32).join(', ')})`).join(', ')})`;
  const minConeRadius = ({ cones, blur }) => Math.min(...cones.map(([x, z, , r]) => Math.hypot(x, z) - r)) - blur - 0.1;
  const maxConeRadius = ({ cones, blur }) => Math.max(...cones.map(([x, z, , r]) => Math.hypot(x, z) + r)) + blur + 0.1;
  const code = `
const COLUMNS = ${columns}u;
const ROWS = ${rows}u;
const R0 = ${f32(radialScale)};
const DU = ${f32(step)};
const CONES = ${uintArray(coneOffsets)};
const CONE_COUNT = ${uintArray(ranges.map(({ cones }) => cones.length))};
const MASS_NEAR = ${floatArray(ranges.map(minConeRadius))};
const MASS_FAR = ${floatArray(ranges.map(maxConeRadius))};
const BLUR = ${floatArray(ranges.map(({ blur }) => blur))};
const CURVE = ${vectorArray(ranges.map(({ curve: c }) => [c.power, c.contrast, c.referenceHeight]))};
const GULLY_WAVE = ${vectorArray(ranges.map(({ gullies: g }) => [g.scale, g.octaves, g.gain, g.depth]))};
const GULLY_FORM = ${vectorArray(ranges.map(({ gullies: g }) => [g.sharpness, g.branching, g.slopeDegrees, g.seed]))};
const EROSION = ${floatArray(ranges.map(({ erosion }) => erosion))};
const DILATION = ${floatArray(ranges.map(({ dilation }) => dilation))};
const SECTOR = ${vectorArray(ranges.map(({ sector: a }) => [a.from, a.to, a.near, a.far]))};
const SECTOR_EDGE = ${floatArray(ranges.map(({ sector }) => sector.edge))};
const CREST = ${uintArray(crests)};
const CREST_COUNT = ${uintArray(ranges.map(({ crest }) => crest.points.length))};
const CREST_FORM = ${vectorArray(ranges.map(({ crest: a }) => [a.radius, a.height, a.falloff]))};
const PIN_OFFSET = ${pins}u;
const PIN_COUNT = ${v8.pins.length}u;
const PRIMARY_SUMMIT = ${primary}u;
const GROUND_AT_EYE = ${f32(v8.groundAtEye)};
const DETAIL_WAVELENGTH = ${f32(v8.detail.wavelength)};
const DETAIL_HEIGHT = ${f32(v8.detail.height)};
const DETAIL_OCTAVES = ${v8.detail.octaves}u;
const DETAIL_SEED = ${v8.detail.seed}u;
const SEA = ${f32(v8.sea)};
const BANK = ${f32(v8.shore.bank)};
const BEACH = ${f32(v8.shore.beach)};
const LIP = ${f32(v8.shore.lip)};
const OCEAN_DEPTH = ${f32(v8.shore.depth)};
const COAST = ${coast}u;
const COAST_COUNT = ${v8.shore.points.length}u;
const COAST_CLOSED = ${v8.shore.closed};
const RIVER = ${river}u;
const RIVER_COUNT = ${levelCount}u;
const RIVER_SECTION = ${riverSection}u;
const RIVER_IMPLICIT = ${v8.river.implicit};
const LEVELS = ${2 * nodes}u;
`;
  return { data: new Float32Array(control), code };
}

export async function createShape(device) {
  const { data, code } = shapeInputs();
  const module = device.createShaderModule({ label: 'V8 terrain shaping', code: code + shaping });
  const diagnostics = await module.getCompilationInfo();
  const errors = diagnostics.messages.filter(({ type }) => type === 'error');
  if (errors.length)
    throw new Error(errors.map(({ lineNum, message }) => `V8 shaping WGSL ${lineNum}: ${message}`).join('\n'));
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout] });
  const compilePipeline = (label, entryPoint, constants) =>
    device.createComputePipelineAsync({ label, layout: pipelineLayout, compute: { module, entryPoint, constants } });

  // Range 0 retains slot 2. Range 1 can reuse the two scratch slots and retains slot 1.
  // Once the range passes finish, the final height field reuses slot 0.
  const rangePasses = ['blur', 'gullies', 'erosion', 'dilation'];
  const ranges = v8.ranges.flatMap(({ name }, rangeIndex) => {
    const sources = [0, 0, 1, 0];
    const destinations = [0, 1, 0, rangeIndex === 0 ? 2 : 1];
    return rangePasses.map((pass, operation) =>
      compilePipeline(`${name} ${pass}`, 'rangePass', {
        operation,
        rangeIndex,
        sourceSlot: sources[operation],
        destinationSlot: destinations[operation],
      }),
    );
  });
  const [levels, land, ...staticPasses] = await Promise.all([
    compilePipeline('V8 running minimum', 'levels'),
    compilePipeline('V8 final height', 'land'),
    ...ranges,
  ]);

  const control = device.createBuffer({
    label: 'V8 terrain controls',
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const grid = device.createBuffer({
    label: 'V8 range grids and levels',
    size: 2 * heightBytes + levelBytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const edit = device.createBuffer({
    label: 'V8 summit offset',
    size: 4,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(control, 0, data);
  const stats = {
    retainedBytes: grid.size + control.size + edit.size,
    scratchBytes: heightBytes,
    staticPasses: 0,
    profilePasses: 0,
    bakeMs: 0,
    courseLevels: [],
    untrenchedLevels: [],
  };
  let destroyed = false;

  return {
    stats,
    async bake(liftMetres = 0) {
      if (destroyed) throw new Error('V8 terrain shaping has been destroyed');
      if (!Number.isFinite(Math.fround(liftMetres))) throw new Error('V8 summit offset must be finite');
      const start = performance.now();
      const read = device.createBuffer({
        label: 'V8 terrain readback',
        size: heightBytes + levelBytes,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      });
      const scratch = device.createBuffer({
        label: 'V8 temporary range and final heights',
        size: heightBytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      });
      try {
        const bind = device.createBindGroup({
          layout,
          entries: [
            { binding: 0, resource: { buffer: control } },
            { binding: 1, resource: { buffer: grid } },
            { binding: 2, resource: { buffer: edit } },
            { binding: 3, resource: { buffer: scratch } },
          ],
        });

        device.queue.writeBuffer(edit, 0, new Float32Array([liftMetres]));
        const encoder = device.createCommandEncoder({ label: 'V8 terrain bake' });
        const dispatch = (pipeline, groups) => {
          const pass = encoder.beginComputePass({ label: pipeline.label });
          pass.setPipeline(pipeline);
          pass.setBindGroup(0, bind);
          pass.dispatchWorkgroups(groups);
          pass.end();
        };
        const needsRanges = stats.staticPasses === 0;
        if (needsRanges) for (const stage of staticPasses) dispatch(stage, workgroups);
        dispatch(levels, 1);
        dispatch(land, workgroups);
        encoder.copyBufferToBuffer(scratch, 0, read, 0, heightBytes);
        encoder.copyBufferToBuffer(grid, 2 * heightBytes, read, heightBytes, levelBytes);
        device.queue.submit([encoder.finish()]);
        if (needsRanges) stats.staticPasses = staticPasses.length;
        stats.profilePasses += 2;
        await read.mapAsync(GPUMapMode.READ);
        const values = new Float32Array(read.getMappedRange());
        const heights = values.slice(0, nodes);
        stats.courseLevels = Array.from(values.subarray(nodes, nodes + levelCount));
        stats.untrenchedLevels = Array.from(values.subarray(nodes + levelCount));
        stats.bakeMs = performance.now() - start;
        return heights;
      } finally {
        read.destroy();
        scratch.destroy();
      }
    },
    destroy() {
      destroyed = true;
      control.destroy();
      grid.destroy();
      edit.destroy();
    },
  };
}
