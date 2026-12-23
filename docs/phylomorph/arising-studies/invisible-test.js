import { analyze } from './fragments.js?v=1fdb0990';
import { frame, timed } from './mountain-test.js?v=1fdb0990';
import { framing, views } from './mountains.js?v=1fdb0990';

function compare(ref, other, result) {
  for (let i = 0; i < ref.owners.length; i++) {
    if (other.owners && ref.owners[i] !== other.owners[i]) result.ownerErrors++;
    let different = false;
    for (let j = i * 4; j < i * 4 + 4; j++) {
      if (other.hits && ref.hits[j] !== other.hits[j]) different = true;
      const error = Math.abs(other.rgba[j] - ref.rgba[j]);
      result.maxChannel = Math.max(result.maxChannel, error);
      result.changedChannels += Number(error > 0);
    }
    if (different) result.hitErrors++;
  }
  result.pixels += ref.owners.length;
}

async function fidelity(paths, base, edited = false) {
  const [prefix, bands, direct] = paths;
  const measures = () => ({ pixels: 0, ownerErrors: 0, hitErrors: 0, maxChannel: 0, changedChannels: 0 });
  const index = measures(),
    fused = measures(),
    physical = measures();
  const cases = views.map((_, i) => framing(i, 1.6));
  cases.push(
    { yaw: 24, pitch: 16, fov: 5.2 },
    { yaw: 90, pitch: -89, fov: 38 },
    { yaw: 270, pitch: -0.1, fov: 8 },
    { yaw: 24, pitch: 12, fov: 16, hour: 18.8, band: true, snowTint: '#fb83ff' },
  );
  if (edited) cases.splice(2);
  for (const patch of cases) {
    const v = { ...base, ...patch };
    const reference = await frame(prefix, v);
    compare(reference, await frame(bands, v), index);
    compare(reference, await frame(bands, { ...v, logarithmic: false }), physical);
    const rgba = await direct.target.pixels(direct.prepare(v, 320, 200), 320, 200);
    compare(reference, { rgba }, fused);
  }
  return {
    index,
    fused: { pixels: fused.pixels, maxChannel: fused.maxChannel, changedChannels: fused.changedChannels },
    physical,
  };
}

async function runs(paths) {
  const series = {};
  async function sweep(path, name, logarithmic) {
    series[name] ??= { turn: { host: [], gpu: [] }, light: { host: [], gpu: [] } };
    const samples = series[name];
    const camera = { ...path.opening, indexed: true, logarithmic };
    path.draw(camera);
    await path.idle();
    const turn = await timed(path, 12, (i) => ({ yaw: 10 + i, indexed: true, logarithmic }), samples.turn);
    path.draw(camera);
    await path.idle();
    const start = path.target.stats.hits.builds;
    const light = await timed(path, 12, (i) => ({ hour: 12 + i * 0.7, indexed: true, logarithmic }), samples.light);
    const hits = path.target.stats.hits;
    if (hits.builds !== start) throw new Error('Lighting rebuilt visibility');
    const bytes = hits.activeBytes;
    // Retire this full-size comparison image before measuring another path.
    path.target.draw(path.prepare(camera, 1, 1), 1, 1);
    await path.idle();
    return { turn, light, bytes };
  }
  const plans = [
    [paths[0], 'prefix', true],
    [paths[1], 'bands', true],
    [paths[2], 'direct', true],
    [paths[1], 'physical', false],
  ];
  const results = {};
  for (const [path, name, log] of [...plans, ...plans.toReversed()]) results[name] = await sweep(path, name, log);
  return results;
}

function summary({ width, height, profile, results, comparison, edited }) {
  const timing = (t) => (t.gpu ? [t.gpu.medianMs, t.gpu.p95Ms].map((x) => x.toFixed(2)).join(' / ') : 'unavailable');
  const { prefix, bands, direct, physical } = results;
  const mib = (n) => (n / 1048576).toFixed(1);
  return [
    `${width} × ${height} · GPU median / p95 ms`,
    `Turn · 5b ${timing(prefix.turn)}`,
    `Bands ${timing(bands.turn)}`,
    `Direct ${timing(direct.turn)}`,
    `Physical ${timing(physical.turn)}`,
    `Relight · retained ${timing(bands.light)}`,
    `Direct ${timing(direct.light)}`,
    `Grid + visibility · ${mib(bands.bytes)} / ${mib(direct.bytes)} MiB`,
    `Visible cells · median ${profile.log.median} of 912`,
    `320 × 200 · ${comparison.index.hitErrors + edited.index.hitErrors} band hit differences`,
    `Direct max colour error ${Math.max(comparison.fused.maxChannel, edited.fused.maxChannel)}`,
    `Physical · max colour error ${Math.max(comparison.physical.maxChannel, edited.physical.maxChannel)}`,
  ].join('\n');
}

export async function measure(runtime, canvas, view) {
  const paths = [];
  try {
    await runtime.rebuild(0);
    const start = performance.now();
    const heights = runtime.samples();
    const profile = analyze(heights);
    const analysisMs = performance.now() - start;
    for (const [inverse, direct] of [
      [false, false],
      [true, false],
      [true, true],
    ]) {
      const path = await runtime.variant(inverse, direct);
      paths.push(path);
      path.load(heights);
    }
    const base = { ...runtime.opening, indexed: true };
    const revision = runtime.stats.revision;
    const comparison = await fidelity(paths, base);
    const results = await runs(paths);
    if (revision !== runtime.stats.revision) throw new Error('Terrain changed during observation');
    const editStart = performance.now();
    await runtime.rebuild(950);
    const editMs = performance.now() - editStart;
    const next = runtime.samples();
    for (const path of paths) path.load(next);
    const edited = await fidelity(paths, base, true);
    const { retainedBytes, scratchBytes, staticPasses } = runtime.stats.shape;
    const report = {
      shape: {
        retainedBytes,
        scratchBytes,
        staticPasses,
        setupMs: runtime.stats.setupMs,
        initialBakeMs: runtime.stats.initialBakeMs,
        editPackAndQueueMs: runtime.stats.packAndQueueMs,
      },
      width: canvas.width,
      height: canvas.height,
      analysisMs,
      profile,
      results,
      comparison,
      edited,
      editMs,
    };
    return { ...report, summary: summary(report) };
  } finally {
    for (const path of paths) path.destroy();
    await runtime.rebuild(view.lift);
  }
}
