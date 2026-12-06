// The light board: a sphere, the home page's hand and its leaf, white, still, under one fixed sun from each of eight directions.
import { drop, type Scene } from '../../ink/index.ts';
import { branchThing } from '../home-branch.ts';
import { make } from '../home-hand.ts';
import { colouring, demo, looks, matterOf } from '../home-kit.ts';
import {
  ambientOf,
  type BackgroundChoice,
  colourOf,
  directionOf,
  groundOf,
  isNight,
  LIGHTS,
  type LightChoice,
  setFixed,
  type TimeChoice,
} from '../lighting.ts';
import { choice, size } from './study.ts';

const COLUMNS = LIGHTS.filter((l) => l !== 'Moving');
const ROWS = ['Sphere', 'Hand', 'Leaf'] as const;

const board = document.getElementById('board') as HTMLElement;
board.append(document.createElement('span'));
for (const name of COLUMNS) {
  const h = document.createElement('div');
  h.className = 'head';
  h.textContent = name;
  board.append(h);
}
const scenes: Scene[] = [];
const options = { sun: false, still: true } as const;
ROWS.forEach((row, r) => {
  const label = document.createElement('div');
  label.className = 'row';
  label.textContent = row;
  board.append(label);
  COLUMNS.forEach((light, c) => {
    const id = `b${r}${c}`;
    const cell = document.createElement('canvas');
    cell.id = id;
    cell.setAttribute('role', 'img');
    cell.setAttribute('aria-label', `${row}, lit from ${light.toLowerCase()}`);
    board.append(cell);
    const s =
      r === 0
        ? demo(
            id,
            (sc) =>
              sc.add({
                material: (f) => matterOf(f),
                drops: (f) => [drop(f.w / 2, f.h / 2, (size(f) * 0.34) ** 2, {})],
              }),
            options,
          )
        : r === 1
          ? make(id, matterOf, false, options)
          : demo(id, branchThing, options);
    if (!s) return;
    s.set({
      still: true,
      key: { direction: directionOf(light) ?? [0, 0, 1], strength: 1, colour: colourOf('Day') },
      night: false,
      ambient: ambientOf('Day'),
    });
    scenes.push(s);
  });
});

function show(): void {
  const matter = (document.getElementById('matter') as HTMLSelectElement).value;
  const time = (document.getElementById('time') as HTMLSelectElement).value as TimeChoice;
  const background = (document.getElementById('background') as HTMLSelectElement).value as BackgroundChoice;
  colouring.mode = 'White';
  looks.translucent = matter === 'translucent' || matter === 'thickness';
  looks.transparent = matter === 'transparent';
  for (const s of scenes) {
    const direction = directionOf(COLUMNS[scenes.indexOf(s) % COLUMNS.length] as LightChoice) ?? [0, 0, 1];
    const key = {
      direction,
      strength: setFixed(direction, background) ? 0 : 1,
      colour: colourOf(time),
    };
    s.set({ night: isNight(time), ambient: ambientOf(time), key, view: matter === 'thickness' ? 'thickness' : null });
    s.canvas.style.background = groundOf(background, time);
    s.draw();
  }
}
choice('matter', show);
choice('time', show);
choice('background', show);
show();
