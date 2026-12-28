// @ts-check
// What it costs to show a kept picture, turned and moved by the wind, instead of drawing it (turning.js), for the benchmark
// (eye-test.js).
const { GPUTextureUsage } = /** @type {any} */ (globalThis);

/** ms of one, by many given to the chip at once: its word may come late, but only once. As many as fill about a second.
 * @param {any} runtime @param {() => void} one @param {AbortSignal} [signal] */
async function costOf(runtime, one, signal) {
  const several = async (/** @type {number} */ count) => {
    signal?.throwIfAborted();
    const from = performance.now();
    for (let i = 0; i < count; i++) one();
    await runtime.idle();
    return (performance.now() - from) / count;
  };
  await several(1);
  const many = Math.min(60, Math.max(4, Math.round(1000 / (await several(4)))));
  return { many, ms: await several(many) };
}

/** Shows it for a while as the page would: how far apart the screens come. @param {any} runtime @param {() => void} one
 * @param {AbortSignal} [signal] */
async function paceOf(runtime, one, signal) {
  /** @type {number[]} */
  const gaps = [];
  let before = 0;
  let ahead = 0;
  let busy = 0;
  /** @type {any} */
  let wrong = null;
  for (const end = performance.now() + 2000; performance.now() < end; ) {
    const now = await new Promise((done) => requestAnimationFrame(done));
    signal?.throwIfAborted();
    if (wrong) throw wrong;
    if (ahead >= 2) continue;
    if (before) gaps.push(now - before);
    before = now;
    const from = performance.now();
    one();
    busy = Math.max(busy, performance.now() - from);
    ahead++;
    runtime.idle().then(
      () => ahead--,
      (/** @type {any} */ error) => {
        wrong = error;
      },
    );
  }
  await runtime.idle();
  if (!gaps.length) return 'fewer than two screens in 2 s';
  const sorted = gaps.toSorted((a, b) => a - b);
  const at = (/** @type {number} */ part) => sorted[Math.floor(part * (sorted.length - 1))].toFixed(0);
  const rate = (1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0);
  return `${rate.toFixed(0)} screens a second, median ${at(0.5)} ms apart, one in twenty over ${at(0.95)}; the page's own work at most ${busy.toFixed(0)} ms`;
}

/**
 * One view kept, then shown as it is and turned a little, the wind on it; its lines for the report.
 * @param {any} runtime @param {HTMLCanvasElement} canvas @param {any} view @param {{signal?: AbortSignal, say: (line: string) => void}} run
 */
export async function measureMoved(runtime, canvas, view, { signal, say }) {
  const { width, height } = canvas;
  const turned = await runtime.turned();
  const aside = runtime.target.device.createTexture({
    ...{ label: 'Arising kept, timed', size: [width, height], format: runtime.target.format },
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const to = aside.createView();
  try {
    signal?.throwIfAborted();
    const from = performance.now();
    turned.make(view, width, height);
    await runtime.idle();
    say(`Kept, the wind on it · making the picture took ${(performance.now() - from).toFixed(0)} ms`);
    for (const [name, pan] of /** @type {[string, number][]} */ ([
      ['Kept, the wind on it', 0],
      ['Kept, the wind on it, turned', 3],
    ])) {
      const seen = { ...view, pan: view.pan + pan };
      const { many, ms } = await costOf(runtime, () => turned.show(seen, width, height, to), signal);
      say(`${name} · ${ms.toFixed(2)} ms a screen (of ${many} at once)`);
      say(`${name} · ${await paceOf(runtime, () => turned.show(seen, width, height), signal)}`);
    }
  } finally {
    aside.destroy();
    turned.end();
    runtime.target.redraw();
  }
}
