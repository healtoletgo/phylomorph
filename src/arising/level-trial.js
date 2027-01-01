// The trial of meta/design/library.md, step 1: a slider seeks in a move; round, above and near bring the person to the Eye.
import { openLevel } from './level.js';

const query = new URLSearchParams(location.search);
const number = (/** @type {string} */ name, /** @type {number} */ or) => Number(query.get(name) ?? or);
const said = /** @type {HTMLElement} */ (document.querySelector('#said'));
const fail = (/** @type {any} */ error, action = 'Drawing') => {
  said.textContent += `${action} failed: ${error?.stack ?? error}\n`;
};
window.addEventListener('unhandledrejection', (event) => fail(event.reason, 'The page'));
window.addEventListener('error', (event) => fail(event.error ?? event.message, 'The page'));

const canvas = /** @type {HTMLCanvasElement} */ (document.querySelector('canvas'));
canvas.width = canvas.clientWidth * devicePixelRatio;
canvas.height = canvas.clientHeight * devicePixelRatio;
const answer = await fetch('trial-way.bin');
if (!answer.ok) throw new Error(`trial-way.bin: HTTP ${answer.status}. Write it with scripts of the movement library.`);
const way = new Float32Array(await answer.arrayBuffer());
const [count, turns, seconds] = way;
const scene = await openLevel(canvas, { eyeHeight: number('eye', 1.7), fail });
Object.assign(scene.view, { tilt: number('tilt', -12), fov: number('fov', 40) });
const slider = /** @type {HTMLInputElement} */ (document.querySelector('input'));
slider.max = String(seconds);
slider.value = query.get('at') ?? '0';
function show() {
  const first = 3 + Math.min(count - 1, Math.round(Number(slider.value) * 30)) * (3 + turns);
  scene.bodies.give(0, {
    p: /** @type {[number, number, number]} */ ([...way.subarray(first, first + 3)]),
    q: way.subarray(first + 3, first + 3 + turns),
    facing: number('facing', 0),
    where: { x: number('x', 0), z: -number('far', 4), up: number('up', 0) },
  });
  scene.draw();
}
slider.oninput = show;
show();
// (raised after it has opened: the same picture as of one that opened there)
if (query.has('then')) {
  scene.stand(number('then', 1.7));
  show();
}
await scene.target.idle();
const { began, kernel, renderer, person } = scene.times;
const ms = {
  page: began,
  kernel: kernel - began,
  renderer: renderer - kernel,
  person: person - renderer,
  all: performance.now(),
};
document.title = JSON.stringify(ms, (_, n) => (typeof n === 'number' ? Math.round(n) : n));
