import init, { terrainLayout } from './arising.js';
import { el, instruments } from './instruments.js';
import { message, messages, reported, status, storyOf, waitFor } from './messages.js';
import { readLayout } from './radial.js';
import { movedTo, readScene, retired } from './scenes.js';
import { enableReport, showFailureBar, startViewer } from './viewer.js';

const canvas = document.querySelector('canvas');
// The canvas handles its own pinch before these events bubble to the page.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
/** whether what is under the pointer scrolls sideways itself */
const scrollsAcross = (/** @type {EventTarget | null} */ target) => {
  for (let at = target instanceof Element ? target : null; at; at = at.parentElement)
    if (at.scrollWidth > at.clientWidth && /auto|scroll/.test(getComputedStyle(at).overflowX)) return true;
  return false;
};
// Nor does the browser zoom, or go back a page, by a scroll anywhere on it: over a control as over the canvas, and before
// the scene is ready.
document.addEventListener(
  'wheel',
  (event) => {
    const across = Math.abs(event.deltaX) > Math.abs(event.deltaY) && !scrollsAcross(event.target);
    if (event.ctrlKey || event.metaKey || across) event.preventDefault();
  },
  { passive: false },
);
document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '0'].includes(event.key)) event.preventDefault();
});
// for the scripts that watch the page: every message so far
window.arisingMessages = messages;
const statusLine = el('status');
message(statusLine.textContent);
let operation = 'Opening Arising';
/** The words of the last Rust panic, set by the panic hook before the wasm traps. */
let panicText = null;
window.arisingPanic = (text) => {
  panicText = text;
};
function fail(thrown, action = operation) {
  const panicked = panicText !== null && thrown instanceof WebAssembly.RuntimeError;
  const error = panicked ? new Error(`Rust panic: ${panicText}`, { cause: thrown }) : thrown;
  if (panicked) panicText = null;
  const first = String(error?.message ?? error).split(/(?<=[.!?])\s/)[0];
  const line = `${action} failed: ${first.length > 160 ? `${first.slice(0, 157)}…` : first}`;
  // The whole story goes with the line, into the copied report; the bar shows the line.
  const story = `page ${document.title} · build BUILD_ID · ${innerWidth} × ${innerHeight} at ${devicePixelRatio}×`;
  const shown = message(line, { wrong: true, more: `${story}\n${storyOf(error)}` })?.label ?? line;
  const bar = () => showFailureBar(shown, () => startupReport(shown));
  bar();
  el('thoughts-toggle').classList.add('problem');
  el('problems').hidden = false;
  el('problems').onclick = bar;
}
/** A report before the viewer exists: the build, the device and every message. */
function startupReport(shown) {
  return [
    `Arising startup report · ${new Date().toISOString()}`,
    'build BUILD_ID',
    `page ${location.href}`,
    navigator.userAgent,
    shown,
    '',
    `MESSAGES (${messages.length})`,
    ...messages.map(reported),
  ].join('\n');
}
window.addEventListener('unhandledrejection', (event) => fail(event.reason));
window.addEventListener('error', (event) => fail(event.error ?? event.message));

const query = new URLSearchParams(location.search);
/** @param {import('./scenes.js').Scene} scene */
async function compile(scene) {
  const study = await import('./mountains.js');
  const still = () => el('still').checked || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const runtime = await study.createMountains(canvas, fail, { view: scene.view, still });
  return { ...runtime, study, still };
}

async function start() {
  const moved = movedTo(query);
  if (moved) {
    location.replace(moved);
    return;
  }
  const scene = readScene(query, location.hash);
  el('study').textContent = scene.title;
  const ui = instruments(canvas);
  enableReport(() => startupReport(operation));
  el('headland').hidden = false;
  try {
    await openScene(scene, ui);
  } catch (error) {
    ui.monitor.stage('');
    throw error;
  }
}
async function openScene(scene, ui) {
  const old = retired.filter((name) => query.has(name));
  if (old.length) message(`${old.join(', ')} in the address is retired. Showing ${scene.title}.`);
  operation = 'Loading the Arising runtime';
  status(statusLine, 'Loading Arising…');
  ui.monitor.stage(operation, statusLine);
  await waitFor('the Arising runtime', init());
  readLayout(terrainLayout());
  operation = 'Preparing the scene';
  message(`${operation} · ${scene.title}`);
  statusLine.textContent = `Preparing ${scene.title}…`;
  ui.monitor.stage(operation, statusLine);
  const runtime = await waitFor('the scene renderer', compile(scene), 60);
  operation = 'Starting the viewer';
  message(operation);
  // for measurement: the page's scene, its work counts and timings
  window.arisingRuntime = runtime;
  await startViewer(canvas, scene, runtime, query, fail, ui);
  operation = 'Running the viewer';
}
start().catch((error) => {
  statusLine.textContent = '';
  fail(error);
});
