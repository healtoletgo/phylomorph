import init from './arising.js';
import { compile } from './runtime.js';
import { readScene, scenes } from './scenes.js';
import { startViewer } from './viewer.js';

const el = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const message = el('status');
function fail(error) {
  message.textContent = String(error);
}
window.addEventListener('unhandledrejection', (event) => fail(event.reason));
window.addEventListener('error', (event) => fail(event.message));
const query = new URLSearchParams(location.search);
const scene = readScene(query);
function studies() {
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

async function start() {
  studies();
  await init();
  if (scene.terrain === 'v8') message.textContent = 'Shaping the mountains…';
  const runtime = await compile(scene, canvas, fail);
  await startViewer(canvas, scene, runtime, query, fail);
}
start().catch(fail);
