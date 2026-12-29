for (let i = 0; i < 300 && !window.arisingRuntime?.turned; i++) await new Promise((r) => setTimeout(r, 100));
const r = window.arisingRuntime;
await r.furnished; await r.idle();
r.windClock.held = 10;
const [w, h] = [1080, 2050];
const t = await r.turned();
const device = r.target.device;
const to = device.createTexture({ size: [w, h], format: r.target.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
const base = { ...r.opening, lens: 'perspective', pan: 9, tilt: 5.5, fov: 60 };
const views = [0,90,180,-90].map((pan)=>["night "+pan,{hour:23,pan,tilt:-14,fov:95}]);
const out = [];
for (const [name, over] of views) {
  const view = { ...base, ...over };
  for (let i = 0; i < 2; i++) { t.make(view, w, h); await r.idle(); }
  t.show(view, w, h, to, false);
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
t.end();
return out;
