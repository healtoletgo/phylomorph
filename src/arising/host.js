import init, { terrainLayout } from './arising.js';
import { el, instruments } from './instruments.js';
import { message, messages, status } from './messages.js';
import { readLayout } from './radial.js';
import { compile } from './runtime.js';
import { readScene, retired, scenes } from './scenes.js';
import { enableReport, showFailureBar, startViewer } from './viewer.js';

const canvas = document.querySelector('canvas');
// The canvas handles its own pinch before these events bubble to the page.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (event) => event.preventDefault(), { passive: false });
}
document.addEventListener(
  'wheel',
  (event) => {
    if (event.ctrlKey || event.metaKey) event.preventDefault();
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
const repeats = new Map();
/** The words of the last Rust panic, set by the panic hook before the wasm traps. */
let panicText = null;
window.arisingPanic = (text) => {
  panicText = text;
};
function fail(thrown, action = operation) {
  const panicked = panicText !== null && thrown instanceof WebAssembly.RuntimeError;
  const error = panicked ? new Error(`Rust panic: ${panicText}`, { cause: thrown }) : thrown;
  if (panicked) panicText = null;
  const seen = new Set();
  const chain = [];
  for (let cause = error; cause != null && !seen.has(cause); cause = cause.cause) {
    seen.add(cause);
    chain.push(cause.stack || cause.message || String(cause));
  }
  // The whole story goes to Messages, which the copied report carries.
  message(
    [
      `${action} failed · ${String(error)}`,
      `page ${document.title} · build BUILD_ID · ${innerWidth} × ${innerHeight} at ${devicePixelRatio}×`,
      chain.join('\nCaused by '),
    ].join('\n'),
  );
  const first = String(error?.message ?? error).split(/(?<=[.!?])\s/)[0];
  const line = `${action} failed: ${first.length > 160 ? `${first.slice(0, 157)}…` : first}`;
  const times = (repeats.get(line) ?? 0) + 1;
  repeats.set(line, times);
  const shown = times > 1 ? `${line} ×${times}` : line;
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
    ...messages.map(({ time, label }) => `${new Date(time).toISOString()}  ${label}`),
  ].join('\n');
}
window.addEventListener('unhandledrejection', (event) => fail(event.reason));
window.addEventListener('error', (event) => fail(event.error ?? event.message));

const query = new URLSearchParams(location.search);
function studies(scene) {
  const studyTitle = el('study'),
    menu = el('studies');
  studyTitle.textContent = scene.title;
  document.title = `${scene.title} · Arising`;
  for (const [id, { title }] of Object.entries(scenes)) {
    menu.add(new Option(title, id, id === scene.id, id === scene.id));
  }
  // A history restore can resurrect the destination in the old page's select.
  window.addEventListener('pageshow', () => {
    menu.value = scene.id;
  });
  menu.onchange = () => {
    const destination = menu.value;
    menu.value = scene.id;
    if (destination !== scene.id) location.assign(`?${destination}`);
  };
}

async function watch(work, action) {
  const started = performance.now();
  const timer = setInterval(() => {
    if (!statusLine.childElementCount)
      statusLine.textContent = `${action}… ${Math.floor((performance.now() - started) / 1000)} s`;
  }, 1000);
  try {
    return await work;
  } finally {
    clearInterval(timer);
  }
}
async function start() {
  const scene = readScene(query, location.hash);
  studies(scene);
  const ui = instruments(canvas);
  enableReport(() => startupReport(operation));
  el('headland').hidden = false;
  const old = retired.filter((name) => query.has(name));
  if (old.length) message(`${old.join(', ')} in the address is retired. Showing ${scene.title}.`);
  operation = 'Loading the Arising runtime';
  status(statusLine, 'Loading Arising…');
  await watch(init(), operation);
  readLayout(terrainLayout());
  operation = 'Preparing the scene';
  message(`${operation} · ${scene.title}`);
  statusLine.textContent = `Preparing ${scene.title}…`;
  const runtime = await watch(compile(scene, canvas, fail), operation);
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
