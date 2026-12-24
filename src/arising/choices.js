// @ts-check
// What the leaves of a seed do, and the page's side of them: a press on the picture, the real buttons laid over the
// leaves for a keyboard or a screen reader, the turn of the gaze and the running on of the day (meta/design/seed.md).

import { createWords } from './breathing-words.js';
import { body } from './clock.js';
import { createMotion } from './motion.js';
import { createRows } from './process-rows.js';
import { createProcesses } from './processes.js';

/** seconds a turn of the gaze takes, and the day's run to another hour */
const TURN = 1.8;
const RUN = 5;
/** the least reach of a finger, points */
const FINGER = 26;

/** where the moon is, with room for others about it; null while it is under the horizon */
function moonFrom(v) {
  const [yaw, up] = body(v, 1);
  return up > 0 ? { yaw, pitch: Math.max(14, 0.8 * up), fov: 95 } : null;
}

/** Real buttons, each made once for what it presses (its key). @param {HTMLElement} box */
function buttonsIn(box) {
  /** @type {Map<unknown, HTMLButtonElement>} */
  const buttons = new Map();
  function button(key, name, press, hold) {
    let b = buttons.get(key);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.onfocus = () => hold(true);
      b.onblur = () => hold(false);
      buttons.set(key, b);
      box.append(b);
    }
    b.onclick = press;
    if (b.textContent !== name) b.textContent = name;
    return b;
  }
  return { buttons, button };
}

/**
 * @param {{canvas: HTMLCanvasElement, kinds: Record<string, import('./processes.js').Kind>, owners: ReturnType<typeof import('./owners.js').createOwners>, clock: () => number, unpin: () => void, fail: (error: unknown, action: string) => void, rows: HTMLElement, within: Awaited<ReturnType<typeof import('./within.js').createWithin>>, seeds: Awaited<ReturnType<typeof import('./seed.js').createSeed>>[],
 *   current: () => any, change: (patch: any) => unknown, stop: () => void, still: () => boolean, busy: () => boolean}} given
 *   `stop` ends whatever else moves the view; `still` says that nothing may move by itself
 * @returns `press` answers a press at a place of the picture (pixels): whether a seed took it
 */
export function createChoices({
  canvas,
  seeds,
  kinds,
  owners,
  clock,
  fail,
  rows,
  within,
  current,
  change,
  stop,
  still,
  busy,
  unpin,
}) {
  const box = document.createElement('div');
  box.className = 'choices';
  const back = Object.assign(document.createElement('button'), {
    type: 'button',
    className: 'choices-back',
    hidden: true,
  });
  back.textContent = 'Back to the leaves';
  document.body.append(box, back);

  const { glide, turn, grow, weather, halt } = createMotion({ current, change, stop, still, busy });
  /** the view a seed was opened from, to return to */
  let before = /** @type {{yaw: number, pitch: number, fov: number}|null} */ (null);
  let open = /** @type {typeof seeds[number]|null} */ (null);
  const gazeOf = ({ yaw, pitch, fov }) => ({ yaw, pitch, fov });

  const toPlant = (seed) => {
    back.hidden = true;
    glide(seed.frame(canvas.width, canvas.height), TURN);
  };

  function toggle(seed) {
    const opening = !seed.growth.isOpen();
    if (opening) {
      // one plant at a time
      if (open && open !== seed && open.growth.isOpen()) open.growth.toggle();
      else before = gazeOf(current());
    }
    seed.growth.toggle();
    open = opening ? seed : null;
    back.hidden = true;
    if (opening) toPlant(seed);
    else if (before) {
      glide(before, TURN);
      before = null;
    }
  }
  const words = createWords({
    leaves: seeds.flatMap((seed) => seed.leaves.map((leaf) => ({ leaf, seed }))),
    begin: (leaf, seed) => processes.begin(leaf, current(), seed.home),
    processes: () => processes,
  });
  const processes = createProcesses({
    ...{ kinds, clock, owners, current, unpin, fail, ...words },
    turn: (gaze) => glide(gaze, TURN * 1.4),
    lead: (gaze, first) => turn(gaze, TURN * 1.4, first),
  });
  const shownRows = createRows(rows, processes);
  function give(seed, shown) {
    const { leaf } = shown;
    if (leaf.leaves) {
      seed.growth.shoot(shown);
      toPlant(seed);
    } else if (leaf.view) {
      glide({ yaw: leaf.view.pan, pitch: leaf.view.tilt, fov: leaf.view.fov }, TURN * 1.4);
      back.hidden = false;
    } else if (leaf.body) {
      change({ layers: leaf.body.layers });
      const gaze = within.frame(canvas.width, canvas.height);
      if (gaze) glide(gaze, TURN * 1.4);
      back.hidden = false;
    } else if (processes.kindOf(leaf)) {
      if (processes.begin(leaf, before ?? current(), seed.home)) back.hidden = before === null;
    } else if (leaf.sky) {
      change({ moons: leaf.sky.moons });
      const there = leaf.sky.moons > 0 ? moonFrom(current()) : before;
      if (leaf.sky.moons > 0 && !there) words.say('The moon is under the horizon now.');
      glide(there ?? before ?? {}, TURN * 1.4);
      back.hidden = false;
    } else if (leaf.growth || leaf.weather || leaf.look) {
      // these are seen from where one was
      if (leaf.growth) grow(leaf.growth.grown);
      if (leaf.weather) weather(leaf.weather);
      if (leaf.look) change({ look: leaf.look.style });
      if (before) {
        glide(before, TURN * 1.4);
        back.hidden = false;
      }
    } else glide(leaf.moment, leaf.moment?.hour === undefined ? 0 : RUN);
    lay();
  }
  back.onclick = () => open && toPlant(open);

  // ---- the buttons over the leaves
  const { buttons, button } = buttonsIn(box);
  /** Lay each button over what it presses, and take away those whose leaf has gone. */
  function lay() {
    words.tell();
    shownRows.update();
    if (busy()) return;
    const [w, h] = [canvas.width, canvas.height];
    const scale = canvas.clientWidth / w || 1;
    const used = new Set();
    /** @param {HTMLButtonElement} b @param {number[]} at @param {number} reach */
    const put = (b, at, reach) => {
      const [x, y] = /** @type {[number, number]} */ (at);
      const size = `${Math.round(Math.max(44, 2 * reach * scale))}px`;
      const place = `translate(${Math.round(x * scale)}px, ${Math.round(y * scale)}px) translate(-50%, -50%)`;
      if (b.style.transform !== place) b.style.transform = place;
      if (b.style.width !== size) b.style.width = b.style.height = size;
    };
    for (const seed of seeds) {
      const stone = seed.stoneOn(current(), w, h);
      used.add(seed);
      const b = button(
        seed,
        'The seed',
        () => toggle(seed),
        () => {},
      );
      b.setAttribute('aria-expanded', String(seed.growth.isOpen()));
      // (off the screen it keeps its place in the order: pressing it brings the plant into view)
      put(b, stone?.middle ?? [w / 2, h], stone?.half ?? 0);
      if (!seed.growth.isOpen()) continue;
      for (const { shown, middle, half } of seed.onScreen(current(), w, h)) {
        const { leaf } = shown;
        used.add(leaf);
        const over = button(
          leaf,
          leaf.name,
          () => give(seed, shown),
          (on) => seed.hold(on ? leaf : null),
        );
        if (leaf.leaves) over.setAttribute('aria-expanded', String(shown.open));
        put(over, middle, half);
      }
    }
    for (const [key, b] of buttons) {
      if (used.has(key)) continue;
      // focus goes to the stone when its leaf has drawn back
      const lost = b === document.activeElement;
      b.remove();
      buttons.delete(key);
      if (lost && seeds[0]) buttons.get(open ?? seeds[0])?.focus({ preventScroll: true });
    }
  }
  window.setInterval(lay, 120);

  const find = (x, y) => {
    for (const seed of seeds) {
      const found = seed.find(current(), canvas.width, canvas.height, x, y, FINGER * devicePixelRatio);
      if (found) return { seed, found };
    }
    return null;
  };
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || event.buttons) return;
    const at = canvas.getBoundingClientRect();
    const to = canvas.width / at.width;
    const hit = find((event.clientX - at.left) * to, (event.clientY - at.top) * to);
    for (const seed of seeds) seed.hold(hit?.seed === seed && hit.found !== 'stone' ? hit.found.leaf : null);
    canvas.style.cursor = hit ? 'pointer' : '';
  });
  for (const type of ['pointerdown', 'wheel', 'gesturestart']) canvas.addEventListener(type, halt);
  // (first of all, for the clock's keys take Escape too; an open panel or dialog keeps its own)
  const onEscape = (event) => {
    if (event.key !== 'Escape') return;
    if (document.querySelector('dialog[open], body > :not(.choices) [aria-expanded="true"]')) return;
    // the first stop what goes on, the newest first; the next goes back to the leaves, the last closes the plant
    const stopped = processes.stopNewest();
    if (!stopped && !open) return;
    event.preventDefault();
    event.stopPropagation();
    if (stopped) return;
    if (!back.hidden) back.click();
    else {
      const seed = open;
      toggle(seed);
      buttons.get(seed)?.focus({ preventScroll: true });
    }
  };
  window.addEventListener('keydown', onEscape, { capture: true });
  return {
    press(x, y) {
      const hit = find(x, y);
      // (a leaf stands before the drops, which may be all over the meadow)
      if (!hit) return processes.press(canvas.width, canvas.height, x, y, FINGER * devicePixelRatio);
      if (hit.found === 'stone') toggle(hit.seed);
      else give(hit.seed, hit.found);
      return true;
    },
  };
}
