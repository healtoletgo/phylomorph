// @ts-check
// What it costs to show a kept picture, turned and moved by the wind, instead of drawing it (turning.js), for the benchmark
// (eye-test.js).
const { GPUTextureUsage } = /** @type {any} */ (globalThis);

/** ms of one, by many given to the chip at once: its word may come late, but only once. As many as fill about so many ms.
 * @param {any} runtime @param {() => void} one @param {AbortSignal} [signal] @param {number} [fill] */
async function costOf(runtime, one, signal, fill = 1000) {
  const several = async (/** @type {number} */ count) => {
    signal?.throwIfAborted();
    const from = performance.now();
    for (let i = 0; i < count; i++) one();
    await runtime.idle();
    return (performance.now() - from) / count;
  };
  await several(1);
  const many = Math.min(60, Math.max(4, Math.round(fill / (await several(4)))));
  return { many, ms: await several(many) };
}

/** Shows it for so many ms as the page would: how far apart the screens come. @param {any} runtime
 * @param {(ms: number) => void} one is told how long it has gone on @param {AbortSignal} [signal] @param {number} [ms]
 * @param {number} [most] screens given to the chip and not yet done, at which the next waits */
async function paceOf(runtime, one, signal, ms = 2000, most = 2) {
  /** @type {number[]} */
  const gaps = [];
  let before = 0;
  let ahead = 0;
  let busy = 0;
  /** @type {any} */
  let wrong = null;
  const begun = performance.now();
  while (performance.now() < begun + ms) {
    const now = await new Promise((done) => requestAnimationFrame(done));
    signal?.throwIfAborted();
    if (wrong) throw wrong;
    if (ahead >= most) continue;
    if (before) gaps.push(now - before);
    before = now;
    const from = performance.now();
    one(from - begun);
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
  if (!gaps.length) return `fewer than two screens in ${ms / 1000} s`;
  const sorted = gaps.toSorted((a, b) => a - b);
  const at = (/** @type {number} */ part) => sorted[Math.floor(part * (sorted.length - 1))].toFixed(0);
  const rate = (1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0);
  return `${rate.toFixed(0)} screens a second, median ${at(0.5)} ms apart, one in twenty over ${at(0.95)}, the longest ${at(1)}; the page's own work at most ${busy.toFixed(0)} ms`;
}

/** ms that each part's own row is given */
const PART = 400;
/** What each part of a kept screen costs: what it takes with all of it, less what it takes without that part.
 * @param {any} runtime @param {HTMLCanvasElement} canvas @param {any} turned @param {any} view @param {GPUTextureView} to
 * @param {{signal: AbortSignal | undefined, say: (line: string) => void}} run */
async function measureParts(runtime, { width, height }, turned, view, to, { signal, say }) {
  const { target } = runtime;
  const cost = async (wind = true) =>
    (await costOf(runtime, () => turned.show(view, width, height, to, wind), signal, PART)).ms;
  /** @type {{name: string, ms: number}[]} */
  const parts = [];
  // (a phone slows as it warms: each is set against the whole just before it)
  let all = await cost();
  parts.push({ name: 'the wind', ms: all - (await cost(false)) });
  // (more than one layer may have one name)
  for (const name of new Set(target.liveLayers())) {
    all = await cost();
    target.leaveOut(name);
    parts.push({ name: String(name), ms: all - (await cost()) });
    target.leaveOut(null);
  }
  target.showLayers(false);
  parts.push({ name: 'turning what is kept', ms: await cost(false) });
  target.showLayers(true);
  parts.sort((a, b) => b.ms - a.ms);
  say(`A kept screen's parts, ms · ${parts.map(({ name, ms }) => `${name} ${ms.toFixed(2)}`).join(' · ')}`);
}

/** ms the pictures of every direction are waited for, and that the turn lasts; its degrees a second */
const [WAITS, TURNS, SPEED] = [8000, 4000, 30];
/** The page as it is used: at rest until every direction is there, then one long turn, the next pictures made behind it all the
 * while. @param {any} runtime @param {HTMLCanvasElement} canvas @param {any} turned @param {any} view
 * @param {{signal: AbortSignal | undefined, say: (line: string) => void}} run */
async function measureTurn(runtime, { width, height }, turned, view, { signal, say }) {
  const from = performance.now();
  while (!turned.round() && performance.now() < from + WAITS) {
    await new Promise((done) => requestAnimationFrame(done));
    signal?.throwIfAborted();
    turned.draw(view, width, height);
  }
  const waited = ((performance.now() - from) / 1000).toFixed(1);
  say(
    `Every direction ${turned.round() ? `was there after ${waited} s` : `was not there after ${waited} s: gaps are seen`}`,
  );
  const turning = (/** @type {number} */ ms) =>
    turned.draw({ ...view, pan: ((view.pan + (SPEED * ms) / 1000 + 540) % 360) - 180 }, width, height);
  // (as many screens ahead as the browser lets the page be)
  say(
    `A turn of ${(SPEED * TURNS) / 1000}°, pictures made behind it · ${await paceOf(runtime, turning, signal, TURNS, Infinity)}`,
  );
  say(`Its pieces · ${turned.report()}`);
}

/**
 * One view kept, then shown as it is and turned a little, the wind on it; its lines for the report. Says whether this is how the page draws here.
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
  let whole = Infinity;
  try {
    // (the least of a few, as the page itself finds out whether it must keep pictures here)
    for (let i = 0; i < 5; i++) {
      signal?.throwIfAborted();
      const begun = performance.now();
      runtime.target.redraw();
      runtime.draw(view);
      await runtime.idle();
      whole = Math.min(whole, performance.now() - begun);
    }
    say(`A whole picture, drawn anew · ${whole.toFixed(0)} ms at the least of 5`);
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
    await measureParts(runtime, canvas, turned, view, to, { signal, say });
    await measureTurn(runtime, canvas, turned, view, { signal, say });
    return turned.tooSlow(whole);
  } finally {
    runtime.target.showLayers(true);
    aside.destroy();
    turned.end();
    runtime.target.redraw();
  }
}
