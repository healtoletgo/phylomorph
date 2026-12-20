import { framing, snowDefaults, views } from './mountains.js';
import { distribution } from './replay.js';
import { v8 } from './shape.js';

function check(ok, message) {
  if (!ok) throw new Error(message);
}
function owners(hits) {
  return Uint8Array.from({ length: hits.length / 4 }, (_, i) => (hits[4 * i] < 0 ? 1 : hits[4 * i] > 0 ? 2 : 0));
}
const w = 320,
  h = 200;
export async function frame(scene, v) {
  const rgba = await scene.target.pixels(scene.prepare(v, w, h), w, h);
  const hits = await scene.target.readDepth();
  return { rgba, hits, owners: owners(hits) };
}

export async function capture(scene) {
  const frames = [];
  const encode = (data) => {
    let s = '';
    for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192));
    return btoa(s);
  };
  for (const i of views.keys()) {
    const v = { ...scene.opening, ...framing(i, w / h) };
    const image = await frame(scene, v);
    const physical = await frame(scene, { ...v, logarithmic: false });
    frames.push({ rgba: encode(image.rgba), owners: encode(image.owners), physical: encode(physical.owners) });
  }
  return frames;
}

function checkCourse(stats) {
  function verify(input, levels) {
    let low = Infinity;
    check(
      input.every((v, i) => {
        low = Math.min(low, v);
        return low === levels[i];
      }),
      'Invalid downstream level',
    );
  }
  const { before, beforeLevels, after, afterLevels } = v8.runningMinimum;
  verify(before, beforeLevels);
  verify(after, afterLevels);
  verify(stats.shape.untrenchedLevels, stats.shape.courseLevels);
}

// Compare whole signed hits, including normals, before testing final colour.
async function verifyIndex(scene, base) {
  const result = { frames: 0, pixels: 0, ownerErrors: 0, hitErrors: 0, maxChannel: 0 };
  const cases = views.map((_, i) => framing(i, w / h));
  cases.push(
    { yaw: 24, pitch: 16, fov: 5.2 },
    { yaw: 270, pitch: -0.1, fov: 8 },
    { yaw: 90, pitch: -89, fov: 38 },
    { yaw: 9, logarithmic: false },
  );
  if (base.lift) cases.splice(2);
  for (const patch of cases) {
    const v = { ...base, ...patch };
    const ref = await frame(scene, { ...v, indexed: false });
    const test = await frame(scene, { ...v, indexed: true });
    result.frames++;
    result.pixels += w * h;
    for (let i = 0; i < ref.owners.length; i++) {
      if (ref.owners[i] !== test.owners[i]) result.ownerErrors++;
      let different = false;
      for (let j = i * 4; j < i * 4 + 4; j++) {
        if (ref.hits[j] !== test.hits[j]) different = true;
        result.maxChannel = Math.max(result.maxChannel, Math.abs(ref.rgba[j] - test.rgba[j]));
      }
      if (different) result.hitErrors++;
    }
  }
  return result;
}

export async function timed(scene, count, patch, samples = { host: [], gpu: [] }) {
  const { target } = scene;
  if (target.timestamp) target.startTiming(count);
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    check(scene.draw({ ...scene.opening, ...patch(i) }), 'Missing benchmark frame');
    samples.host.push(performance.now() - start);
    if (i % 3 === 2) await scene.idle();
  }
  await scene.idle();
  if (target.timestamp) samples.gpu.push(...(await target.finishTiming()));
  return { host: distribution(samples.host), gpu: target.timestamp ? distribution(samples.gpu) : null };
}

async function compareTurns(scene) {
  // Warm both paths and reverse order halfway through the same 12 bearings.
  for (const indexed of [false, true]) scene.draw({ ...scene.opening, indexed, yaw: 10 });
  await scene.idle();
  const scan = { host: [], gpu: [] },
    index = { host: [], gpu: [] };
  const sweep = (indexed) => timed(scene, 12, (i) => ({ yaw: 10 + i, indexed }), indexed ? index : scan);
  await sweep(false);
  await sweep(true);
  const turn = await sweep(true);
  return [await sweep(false), turn];
}

export async function measure(scene, canvas, view) {
  const { stats } = scene;
  const { width, height } = canvas;
  const base = { ...scene.opening, ...framing(0, w / h) };
  const probes = { count: 0, ownerErrors: 0, depthM: 0, heightM: 0, rootM: 0, colour: 0 };
  try {
    await scene.rebuild(0);
    for (const index of [0, 2, 4, 11, 12, 18]) {
      const image = await frame(scene, { ...base, ...framing(index, w / h) });
      for (let y = 7; y < h; y += 19)
        for (let x = 11; x < w; x += 31) {
          const p = scene.probe(x, y);
          const i = 4 * (x + y * w);
          probes.count++;
          if (p.owner !== ['Sky', 'Land', 'Sea'][image.owners[i / 4]]) {
            probes.ownerErrors++;
            continue;
          }
          probes.depthM = Math.max(probes.depthM, Math.abs(p.distance - Math.abs(image.hits[i])));
          probes.heightM = Math.max(probes.heightM, Math.abs(p.elevation - image.hits[i + 1]));
          if (p.distance) probes.rootM = Math.max(probes.rootM, Math.abs(p.root - image.hits[i + 1]));
          p.rgb.forEach((c, j) => {
            probes.colour = Math.max(probes.colour, Math.abs(c - image.rgba[i + j]));
          });
        }
    }
    checkCourse(stats);
    const original = await frame(scene, base);
    const revision = stats.revision;
    const before = stats.depth.builds;
    const paint = await frame(scene, { ...base, snowTint: '#ea65ff', snowLine: 900, band: true });
    const auto = await frame(scene, { ...base, band: true });
    const authored = await frame(scene, { ...base, band: true, bandHeight: base.snowLine * 0.55 });
    check(
      auto.rgba.every((c, i) => c === authored.rgba[i]) && auto.rgba.some((c, i) => c !== original.rgba[i]),
      'Band attachment mismatch',
    );
    const bare = await frame(scene, { ...base, snow: false });
    const restored = await frame(scene, { ...base, ...snowDefaults });
    const changed = paint.rgba.reduce((n, c, i) => n + Number(c !== original.rgba[i]), 0);
    check(changed && bare.rgba.some((c, i) => c !== original.rgba[i]), 'Paint did not change');
    check(
      restored.rgba.every((c, i) => c === original.rgba[i]) && before === stats.depth.builds,
      'Restore changed geometry or colour',
    );
    const comparison = await verifyIndex(scene, base);
    const [scan, turn] = await compareTurns(scene);
    scene.draw(scene.opening);
    await scene.idle();
    const retainedBytes = stats.depth.activeBytes;
    const warm = stats.depth.builds;
    const light = await timed(scene, 60, (i) => ({ hour: 12 + i / 7 }));
    const relightBuilds = stats.depth.builds - warm;
    check(!relightBuilds && revision === stats.revision, 'Unexpected rebuild');
    check(!scene.draw({ ...scene.opening, hour: 12 + 59 / 7 }), 'Redundant submission');
    const start = performance.now();
    await scene.rebuild(950);
    const editMs = performance.now() - start;
    checkCourse(stats);

    const edit = await frame(scene, { ...base, lift: 950 });
    const silhouette = edit.owners.reduce((n, c, i) => n + Number(c !== original.owners[i]), 0);
    check(silhouette && stats.revision === revision + 1, 'Missing summit edit');
    const edited = await verifyIndex(scene, { ...base, lift: 950 });
    const format = (t) => (t.gpu ? [t.gpu.medianMs, t.gpu.p95Ms].map((n) => n.toFixed(2)).join(' / ') : 'unavailable');
    const summary = [
      `${width} × ${height} · GPU median / p95 ms`,
      `Turn · scan ${format(scan)}`,
      `Turn · indexed ${format(turn)}`,
      `+${(stats.horizonBytes / 1048576).toFixed(2)} MiB · ${comparison.hitErrors + edited.hitErrors} hit differences`,
      `Max channel difference ${Math.max(comparison.maxChannel, edited.maxChannel)}`,
      `Relight ${format(light)}`,
      `60 frames · ${relightBuilds} rebuilds`,
      `${probes.count} probes · ${probes.ownerErrors} owner errors`,
      `Max depth error ${probes.depthM.toFixed(3)} m`,
      `Summit edit ${editMs.toFixed(1)} ms`,
      `${silhouette} changed pixels at 320 × 200`,
    ].join('\n');
    return {
      width,
      height,
      setupMs: stats.setupMs,
      initialBakeMs: stats.initialBakeMs,
      retainedBytes,
      staticPasses: stats.shape.staticPasses,
      scan,
      turn,
      comparison,
      edited,
      horizonBytes: stats.horizonBytes,
      light,
      relightBuilds,
      probes,
      editMs,
      silhouette,
      changed,
      summary,
    };
  } finally {
    await scene.rebuild(view.lift);
  }
}
