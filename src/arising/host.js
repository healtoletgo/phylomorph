import init from './arising.js';
import { compile } from './runtime.js';
import { readScene, scenes } from './scenes.js';
import { startViewer } from './viewer.js';

const el = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const message = el('status');
let operation = 'Opening Arising';
const incidents = [];
function fail(error, action = operation) {
  const seen = new Set();
  const chain = [];
  for (let cause = error; cause != null && !seen.has(cause); cause = cause.cause) {
    seen.add(cause);
    chain.push(cause.stack || cause.message || String(cause));
  }
  const context = `${action} · ${document.title} · build BUILD_ID`;
  const report = [
    context,
    new Date().toISOString(),
    navigator.userAgent,
    `${innerWidth} × ${innerHeight} at ${devicePixelRatio}×`,
    chain.join('\nCaused by '),
  ];
  incidents.unshift(report.join('\n'));
  if (incidents.length > 10) incidents.pop();
  const panel = el('failure');
  el('reason').textContent = `${action} · ${String(error)}`;
  el('trace').textContent = incidents.join('\n\n');
  panel.hidden = false;
}
el('dismiss-failure').onclick = () => {
  el('failure').hidden = true;
};
window.addEventListener('unhandledrejection', (event) => fail(event.reason));
window.addEventListener('error', (event) => fail(event.error ?? event.message));

const query = new URLSearchParams(location.search);
function studies(scene) {
  const studyTitle = el('study'),
    menu = el('studies');
  studyTitle.textContent = scene.title;
  document.title = `${scene.title} · Arising`;
  for (const [id, { title }] of Object.entries(scenes)) {
    const link = document.createElement('a');
    link.href = id === 'day' ? './' : `?${id}`;
    link.textContent = title;
    if (id === scene.id) link.setAttribute('aria-current', 'page');
    menu.append(link);
  }
  function toggle(open) {
    menu.hidden = !open;
    studyTitle.setAttribute('aria-expanded', String(open));
  }
  studyTitle.onclick = (e) => {
    e.preventDefault();
    toggle(menu.hidden);
  };
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target) && e.target !== studyTitle) toggle(false);
  });
}

async function watch(work, action) {
  const timer = setTimeout(() => {
    message.textContent = `${action} is still in progress…`;
  }, 1000);
  try {
    return await work;
  } finally {
    clearTimeout(timer);
  }
}
async function start() {
  const scene = readScene(query);
  studies(scene);
  operation = 'Loading the Arising runtime';
  await watch(init(), operation);
  operation = 'Preparing the scene';
  if (scene.terrain === 'v8') message.textContent = 'Shaping the mountains…';
  const runtime = await watch(compile(scene, canvas, fail), operation);
  operation = 'Starting the viewer';
  await startViewer(canvas, scene, runtime, query, fail);
  operation = 'Running the viewer';
}
start().catch((error) => {
  message.textContent = '';
  fail(error);
});
