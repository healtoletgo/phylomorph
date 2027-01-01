// The trial of meta/design/library.md: a person on level ground is given poses by name, and a slider seeks in the move there.
import { bring, openLevel, unpacked } from './level.js';
import { openPack } from './packed.ts';

const query = new URLSearchParams(location.search);
const number = (/** @type {string} */ name, /** @type {number} */ or) => {
  const text = query.get(name);
  if (text === null) return or;
  const value = Number(text);
  if (text.trim() === '' || !Number.isFinite(value))
    throw new Error(`The address has ${name}=${text}. Write a number, as ${name}=${or}.`);
  return value;
};
/** @template {Element} T @param {string} name @param {new () => T} kind */
function one(name, kind) {
  const found = document.querySelector(name);
  if (!(found instanceof kind)) throw new Error(`The page has no ${name}.`);
  return found;
}
const said = one('#said', HTMLPreElement);
const fail = (/** @type {any} */ error, action = 'Drawing') => {
  said.textContent += `${action} failed: ${error?.stack ?? error}\n`;
};
window.addEventListener('unhandledrejection', (event) => fail(event.reason, 'The page'));
window.addEventListener('error', (event) => fail(event.error ?? event.message, 'The page'));

const [canvas, slider, chosen, play] = [
  one('canvas', HTMLCanvasElement),
  one('#along', HTMLInputElement),
  one('#pose', HTMLSelectElement),
  one('#play', HTMLButtonElement),
];
const fitted = () => {
  canvas.width = canvas.clientWidth * devicePixelRatio;
  canvas.height = canvas.clientHeight * devicePixelRatio;
};
fitted();
let [from, to] = [query.get('from') ?? 'Standing at ease', query.get('pose') ?? 'Lotus'];
const text = `world {
  eyeHeight = ${number('eye', 1.7)}m
  part someone = person { where = @N/${number('far', 4.5)}m; facing = ${number('facing', 200)}°; pose = ${JSON.stringify(to)} }
  ${query.get('more') ?? ''}
}`;
const [scene, pack] = await Promise.all([
  openLevel(canvas, text, { fail }),
  bring('packs/index.json')
    .then((answer) => answer.json())
    .then((listed) => openPack([from, to], listed, (name) => unpacked(`packs/${name}`))),
]);
Object.assign(scene.view, { tilt: number('tilt', -19), fov: number('fov', 40) });
const [someone] = scene.people;
let way = pack.way(from, to);
/** when play was pressed, by the page's clock, less how far along it was; null: it stands @type {number | null} */
let began = null;
function show() {
  const { p, q } = way.at(Number(slider.value));
  scene.bodies.give(0, {
    ...{ p, q, facing: someone.facing },
    where: { x: someone.x, z: someone.z, up: number('up', 0) },
  });
  scene.draw();
}
function step(/** @type {number} */ now) {
  if (began === null) return;
  const at = Math.min(way.seconds, (now - began) / 1000);
  slider.value = String(at);
  show();
  if (at < way.seconds) return requestAnimationFrame(step);
  began = null;
  play.textContent = 'Play';
}
function run() {
  if (Number(slider.value) >= way.seconds) slider.value = '0';
  began = performance.now() - 1000 * Number(slider.value);
  play.textContent = 'Pause';
  requestAnimationFrame(step);
}
function go(/** @type {string} */ pose) {
  // (from where the body is, which is where the last way ended)
  const body = way.at(way.seconds);
  [from, to] = [to, pose];
  way = pack.way(from, to, body);
  slider.max = String(way.seconds);
  slider.value = '0';
  run();
}
chosen.append(...pack.poses.map((name) => new Option(name)));
chosen.value = to;
chosen.onchange = () => {
  if (chosen.value !== to) go(chosen.value);
};
slider.max = String(way.seconds);
slider.value = query.get('at') ?? '0';
slider.oninput = () => {
  began = null;
  play.textContent = 'Play';
  show();
};
play.onclick = () => {
  if (began === null) return run();
  began = null;
  play.textContent = 'Play';
};
window.addEventListener('resize', () => {
  fitted();
  show();
});
show();
// (raised after it has opened: the same picture as of one that opened there)
if (query.has('then')) {
  scene.stand(number('then', 1.7));
  show();
}
await scene.target.idle();
const { began: first, kernel, renderer, person } = scene.times;
const ms = {
  page: first,
  kernel: kernel - first,
  renderer: renderer - kernel,
  person: person - renderer,
  all: performance.now(),
};
document.documentElement.dataset['took'] = JSON.stringify(ms, (_, n) => (typeof n === 'number' ? Math.round(n) : n));
if (!query.has('at')) run();
