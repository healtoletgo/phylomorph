// @ts-check
// The wind, two ways (wind.html): one view, drawn anew every screen as the Eye is, or kept and only moved (swayed.js). To judge how
// it looks, and what it costs on the device in hand.
import init, { terrainLayout } from './arising.js';
import { messages, reported, storyOf, waitFor } from './messages.js';
import { readLayout } from './radial.js';
import { readScene } from './scenes.js';

const { GPUTextureUsage } = /** @type {any} */ (globalThis);
/** a part of this page, not of index.html (scripts/arising-controls.ts checks that one's) */
const part = (/** @type {string} */ name) => /** @type {HTMLElement} */ (document.querySelector(`#${name}`));
const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('canvas'));
/** @type {string[]} */
const wrong = [];
function fail(/** @type {any} */ error, doing = 'Showing the meadow') {
  wrong.push(`${doing} failed.\n${storyOf(error)}`);
  part('status').textContent = `${doing} failed: ${error?.message ?? error}`;
  show();
}
window.addEventListener('unhandledrejection', (event) => fail(event.reason));
window.addEventListener('error', (event) => fail(event.error ?? event.message));

/** @type {{label: string, kept: boolean, nearest: boolean}[]} */
const WAYS = [
  { label: 'Moved', kept: true, nearest: false },
  { label: 'Moved, near grass drawn', kept: true, nearest: true },
  { label: 'All drawn, as now', kept: false, nearest: false },
];
/** @type {string[]} */
const costs = [];
/** for the report: how the screens came, a way at a time @type {Map<string, string>} */
const paces = new Map();
const report = () =>
  [
    `The wind, two ways · ${new Date().toISOString()} · build BUILD_ID`,
    navigator.userAgent,
    `canvas ${canvas.width} × ${canvas.height}`,
    ...['', 'ONE PICTURE, MS', ...costs, '', 'SCREENS', ...paces.values()],
    ...['', `WRONG (${wrong.length})`, ...wrong, '', 'MESSAGES', ...messages.map(reported)],
  ].join('\n');
function show() {
  part('report').textContent = report();
  part('report').hidden = false;
}

async function start() {
  await waitFor('the Arising runtime', init());
  readLayout(terrainLayout());
  const { createMountains } = await import('./mountains.js');
  const dense = devicePixelRatio;
  canvas.width = Math.round(innerWidth * dense);
  canvas.height = Math.round(innerHeight * dense);
  const scene = readScene(new URLSearchParams());
  const runtime = await createMountains(canvas, fail, { view: scene.view, still: () => false });
  // for the scripts that watch the page
  Object.assign(window, { arisingRuntime: runtime });
  part('status').textContent = 'Growing the grass and the trees…';
  await runtime.furnished;
  const view = { ...runtime.opening };
  const swaying = await runtime.swaying();
  await runtime.idle();

  /** ms one picture takes, by many given to the chip at once: its word may come late, but only once */
  async function costOf(/** @type {number} */ many, /** @type {() => void} */ one) {
    one();
    await runtime.idle();
    const from = performance.now();
    for (let i = 0; i < many; i++) one();
    await runtime.idle();
    return (performance.now() - from) / many;
  }
  const aside = runtime.target.device.createTexture({
    ...{
      label: 'Arising wind, timed',
      size: [canvas.width, canvas.height],
      format: navigator.gpu.getPreferredCanvasFormat(),
    },
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  async function measure() {
    for (const { label, kept, nearest } of WAYS) {
      part('status').textContent = `Timing: ${label}…`;
      await new Promise((done) => setTimeout(done, 30));
      if (kept) swaying.keep(view, nearest);
      const to = aside.createView();
      const ms = kept
        ? await costOf(40, () => swaying.encoded(view, to, nearest))
        : await costOf(3, () => {
            runtime.target.redraw();
            runtime.draw(view);
          });
      costs.push(`${label}: ${ms.toFixed(ms < 20 ? 2 : 0)} (one in ${kept ? 40 : 3})`);
    }
    aside.destroy();
  }
  runtime.drawTogether(true);
  await measure();

  let way = WAYS[0];
  /** @type {number[]} */
  let gaps = [];
  let before = 0;
  let ahead = 0;
  let busy = 0;
  const buttons = WAYS.map((one) => {
    const button = document.createElement('button');
    button.textContent = one.label;
    button.onclick = () => choose(one);
    return button;
  });
  const copy = document.createElement('button');
  copy.textContent = 'Copy report';
  copy.onclick = () => {
    const failed = (/** @type {any} */ error) => {
      part('status').textContent = `Could not copy it (${error?.message ?? error}): select it below.`;
      show();
    };
    if (!navigator.clipboard) return failed('this browser has no clipboard');
    navigator.clipboard.writeText(report()).then(() => {
      copy.textContent = 'Copied';
    }, failed);
  };
  part('ways').replaceChildren(...buttons, copy);
  /** @param {typeof WAYS[number]} one */
  function choose(one) {
    way = one;
    gaps = [];
    busy = 0;
    if (one.kept) swaying.keep(view, one.nearest);
    WAYS.forEach((each, i) => {
      buttons[i].setAttribute('aria-pressed', String(each === one));
    });
  }
  function tell() {
    if (gaps.length < 5) return;
    const sorted = gaps.toSorted((a, b) => a - b);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const worst = sorted[Math.floor(0.95 * (sorted.length - 1))];
    const text = `${way.label}: ${(1000 / mean).toFixed(0)} screens a second, one in twenty over ${worst.toFixed(0)} ms apart`;
    paces.set(way.label, `${text}; the page’s own work ${busy.toFixed(1)} ms`);
    part('status').textContent =
      `${text}. ${costs[WAYS.indexOf(way)].replace(/.*: /, 'One picture: ').replace(/ \(.*/, ' ms')}.`;
  }
  let told = 0;
  function screen(/** @type {number} */ now) {
    requestAnimationFrame(screen);
    if (ahead >= 2) return;
    if (before && now - before < 3000) gaps.push(now - before);
    if (gaps.length > 240) gaps.shift();
    before = now;
    const from = performance.now();
    if (way.kept) swaying.draw(view, way.nearest);
    else {
      runtime.target.redraw();
      runtime.draw(view);
    }
    busy += 0.1 * (performance.now() - from - busy);
    ahead++;
    runtime.idle().then(
      () => ahead--,
      (/** @type {any} */ error) => fail(error, 'Waiting for the graphics chip'),
    );
    if (now - told > 700) {
      told = now;
      tell();
    }
  }
  choose(way);
  requestAnimationFrame(screen);
  Object.assign(window, { arisingWind: { choose, WAYS, report, swaying, view } });
}
start().catch(fail);
