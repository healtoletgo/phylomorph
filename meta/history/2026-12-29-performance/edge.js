
const frame = () => new Promise((f) => requestAnimationFrame(f));
for (let i = 0; i < 600 && !window.arisingRuntime?.apart?.(); i++) await frame();
const r = window.arisingRuntime, t = r.apart(), device = r.target.device, [w, h] = [1080, 2050], out = [];
const to = device.createTexture({ size: [w, h], format: r.target.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const base = { ...r.opening };
async function take(name, pan) {
  t.show({ ...base, pan }, w, h, to.createView(), false);
  const row = 4 * 1088;
  const read = device.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({ texture: to }, { buffer: read, bytesPerRow: row }, [w, h]);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const all = new Uint8Array(read.getMappedRange());
  const tight = new Uint8Array(4 * w * h);
  for (let y = 0; y < h; y++) tight.set(all.subarray(y * row, y * row + 4 * w), 4 * y * w);
  read.destroy();
  const zipped = new Uint8Array(await new Response(new Blob([tight]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = '';
  for (let i = 0; i < zipped.length; i += 32768) s += String.fromCharCode(...zipped.subarray(i, i + 32768));
  out.push([name, btoa(s)]);
}
const wait = async (ok, ms = 9000) => { const e = performance.now() + ms; while (!ok() && performance.now() < e) await frame(); return ok(); };
const sharp = () => /all round(?!, coarse)/.test(t.report());
await wait(() => t.round()); await take('coarse 69', 69);
await wait(sharp); await new Promise((f) => setTimeout(f, 2500)); await take('sharp 69', 69); await take('sharp 180', 180);
return out;
