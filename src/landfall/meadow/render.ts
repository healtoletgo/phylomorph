import { pieces } from './pieces.ts';
import bytes from './slopes.bin';

// Ground samples from the reference world. Rows span 1 to 8192 m logarithmically,
// columns are bearings 30 to 150 degrees. Store rise over distance in units of 1/16384.
const slopes = Float32Array.from(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2), (v) => v / 16384);
const rad = Math.PI / 180;
const span = 2 * rad;
const step = Math.sqrt(16 / 624);
const rows = Math.ceil(100 / step);
function layout() {
  const offsets: number[] = [];
  const data: number[] = [];
  for (let s = 0; s < 60; s++) {
    for (let r = 0; r <= rows; r++) {
      offsets.push(data.length / 4);
      if (r === rows) break;
      const d = 1 + r * step;
      const count = Math.max(1, Math.round((span * (d + step / 2)) / step));
      for (let j = 0; j < count; j++) data.push((s - 30 + j / count) * span, d, span / count, step);
    }
  }
  return { cells: new Float32Array(data), offsets };
}
function buffer(device: GPUDevice, data: Float32Array) {
  const b = device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE, mappedAtCreation: true });
  new Float32Array(b.getMappedRange()).set(data);
  b.unmap();
  return b;
}

export async function meadow(device: GPUDevice, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('webgpu');
  if (!ctx) throw new Error('WebGPU canvas unavailable');
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const module = device.createShaderModule({ code: pieces });
  const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === 'error');
  if (errors.length) throw new Error(errors.map((m) => m.lineNum + ' ' + m.message).join('\n'));
  const { cells, offsets } = layout();
  const terrain = buffer(device, slopes),
    roots = buffer(device, cells);
  const parents = device.createBuffer({ size: cells.length * 8, usage: GPUBufferUsage.STORAGE });
  const gather = await device.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint: 'gather' } });
  const bind = (pipeline: GPURenderPipeline | GPUComputePipeline, entries: [number, GPUBuffer][]) =>
    device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: entries.map(([binding, b]) => ({ binding, resource: { buffer: b } })),
    });
  const setup = device.createCommandEncoder();
  const calc = setup.beginComputePass();
  calc.setPipeline(gather);
  calc.setBindGroup(
    0,
    bind(gather, [
      [1, terrain],
      [2, roots],
      [4, parents],
    ]),
  );
  calc.dispatchWorkgroups(Math.ceil(cells.length / 256));
  calc.end();
  device.queue.submit([setup.finish()]);
  const make = (entryPoint: string) =>
    device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint },
      primitive: { topology: 'triangle-strip' },
      fragment: { module, entryPoint: 'show', targets: [{ format }] },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less-equal' },
    });
  const [sky, hill, blade] = await Promise.all([make('sky'), make('hill'), make('blade')]);
  const frame = () => device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const fine = frame(),
    coarse = frame();
  const air = bind(sky, [[0, fine]]),
    land = bind(hill, [
      [0, fine],
      [1, terrain],
    ]);
  const grass = (b: GPUBuffer) =>
    bind(blade, [
      [0, b],
      [1, terrain],
      [2, roots],
      [3, parents],
    ]);
  const near = grass(fine),
    far = grass(coarse);
  let depth: GPUTexture | undefined;
  return (yaw: number, tilt: number, fov: number, time: number) => {
    const { width, height } = canvas;
    if (!depth || depth.width !== width || depth.height !== height) {
      depth?.destroy();
      depth = device.createTexture({
        size: [width, height],
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    }
    const a = (yaw - 90) * rad,
      b = tilt * rad;
    const y = 1 / Math.tan((fov * rad) / 2);
    const view = new Float32Array([
      Math.cos(a),
      Math.sin(a),
      Math.cos(b),
      Math.sin(b),
      (y * height) / width,
      y,
      time,
      0,
    ]);
    device.queue.writeBuffer(coarse, 0, view);
    new Uint32Array(view.buffer)[7] = 1;
    device.queue.writeBuffer(fine, 0, view);
    const cmd = device.createCommandEncoder();
    const pass = cmd.beginRenderPass({
      colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }],
      depthStencilAttachment: {
        view: depth.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      },
    });
    pass.setPipeline(sky);
    pass.setBindGroup(0, air);
    pass.draw(3);
    pass.setPipeline(hill);
    pass.setBindGroup(0, land);
    pass.draw(770, 512);
    pass.setPipeline(blade);
    const half = Math.atan(width / height / y / Math.max(0.4, Math.cos(b) - Math.abs(Math.sin(b)) / y));
    const split = Math.min(rows, Math.max(0, Math.round(((0.011 * height * y) / 2 - 1) / step)));
    for (const detailed of [true, false]) {
      pass.setBindGroup(0, detailed ? near : far);
      const n = detailed ? 16 : 1;
      for (let s = 0; s < 60; s++) {
        const gap = Math.abs((s - 29.5) * span - a) - half - span / 2;
        const maxRow = gap <= 0 ? rows : Math.min(rows, Math.ceil(1 / Math.sin(gap) / step));
        const start = detailed ? 0 : split,
          end = Math.min(maxRow, detailed ? split : rows);
        if (end <= start) continue;
        const base = s * (rows + 1);
        const first = offsets[base + start] as number;
        pass.draw(5, n * ((offsets[base + end] as number) - first), 0, n * first);
      }
    }
    pass.end();
    device.queue.submit([cmd.finish()]);
  };
}
