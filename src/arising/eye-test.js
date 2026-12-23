import { boundedPitch, lenses, project } from './lens.js';
import { frame, timed } from './mountain-test.js';

// At 0.25° per pixel, crossing north by 8° and tilting up 4° should
// translate all terrain silhouettes left 32 pixels and down 16 pixels.
async function checkTranslation(scene, view) {
  const start = { ...view, lens: 'canvas', fov: 80, yaw: 356, pitch: 6, hour: 10 };
  const a = await frame(scene, start);
  const b = await frame(scene, { ...start, yaw: 4, pitch: 10 });
  let changed = 0;
  for (let y = 0; y < 184; y++)
    for (let x = 32; x < 320; x++) {
      if (a.owners[y * 320 + x] !== b.owners[(y + 16) * 320 + x - 32]) changed++;
    }
  return { pixels: 288 * 184, changed };
}

export async function measure(scene, canvas, view) {
  const { stats } = scene;
  const { revision, pipelineBuilds } = stats;
  const { width, height } = canvas;
  const timings = {};
  let probes = 0,
    ownerErrors = 0,
    maxPixelError = 0,
    maxChannel = 0;
  // the CPU probes know the picture and its mean, not the instanced blades: compare with the blades left out
  scene.target.showBlades(false);
  try {
    for (const lens of lenses) {
      for (const [fov, pitch] of [
        [50, 8],
        [78, -20],
        [120, 53],
      ]) {
        const v = { ...view, lens, fov, pitch, yaw: 9 };
        v.pitch = boundedPitch(v, 320, 200);
        const image = await frame(scene, v);
        for (let y = 1; y < 200; y += 22)
          for (let x = 1; x < 320; x += 29) {
            const p = scene.probe(x, y);
            const pixel = project(v, p.ray, 320, 200);
            if (!pixel) throw new Error('Ray behind Eye');
            maxPixelError = Math.max(maxPixelError, Math.hypot(pixel[0] - x - 0.5, pixel[1] - y - 0.5));
            const i = y * 320 + x;
            if (p.owner !== ['Sky', 'Land', 'Sea'][image.owners[i]]) ownerErrors++;
            for (let j = 0; j < 3; j++) maxChannel = Math.max(maxChannel, Math.abs(p.rgb[j] - image.rgba[4 * i + j]));
            probes++;
          }
      }
    }
  } finally {
    scene.target.showBlades(true);
  }
  const translation = await checkTranslation(scene, view);
  const samples = Object.fromEntries(lenses.map((lens) => [lens, { host: [], gpu: [] }]));
  for (const lens of [...lenses, ...lenses.toReversed()]) {
    const patch = (i) => ({ ...view, lens, fov: 78, yaw: 8 + i, pitch: 4 + 0.6 * i, hour: 10 });
    scene.draw(patch(-1));
    await scene.idle();
    timings[lens] = await timed(scene, 12, patch, samples[lens]);
  }
  // the same pan with the blades left out (the picture and its mean alone): what the blades cost is the difference
  scene.target.showBlades(false);
  const off = {};
  try {
    for (const lens of [lenses[0], 'canvas']) {
      const patch = (i) => ({ ...view, lens, fov: 78, yaw: 8 + i, pitch: 4 + 0.6 * i, hour: 10 });
      scene.draw(patch(-1));
      await scene.idle();
      off[lens] = await timed(scene, 12, patch);
    }
  } finally {
    scene.target.showBlades(true);
  }
  scene.draw(view);
  await scene.idle();
  const before = stats.depth.builds;
  const light = await timed(scene, 24, (i) => ({ ...view, hour: (view.hour + i + 0.5) % 24 }));
  const rebuilds = stats.depth.builds - before;
  if (stats.revision !== revision || stats.pipelineBuilds !== pipelineBuilds || rebuilds)
    throw new Error('Unexpected rebuild');
  const walkOff = off[lenses[0]];
  const time = (t) => (t.gpu ? [t.gpu.medianMs, t.gpu.p95Ms].map((n) => n.toFixed(2)).join(' / ') : 'unavailable');
  const summary = [
    `${width} × ${height} · GPU median / p95 ms`,
    'Pan + tilt at 78°',
    ...lenses.map((lens) => `${lens} · ${time(timings[lens])}`),
    `Pan at 78°, blades left out · ${time(walkOff)}`,
    `Canvas at 78°, blades left out · ${time(off.canvas)}`,
    `24 h relight · ${time(light)}`,
    '0 terrain or pipeline rebuilds',
    `320 × 200 · ${probes} probes`,
    `${ownerErrors} owner errors`,
    `Canvas shift · ${translation.changed} owner changes`,
    `Projection error ≤ ${Math.ceil(maxPixelError * 1000) / 1000} px`,
    `Max colour difference ${maxChannel} (blades left out)`,
  ].join('\n');
  return { summary, timings, walkOff, light, translation, probes, ownerErrors, maxPixelError, maxChannel, rebuilds };
}
