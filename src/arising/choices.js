// @ts-check
// What the leaves of a seed do, and the page's side of them: a press on the picture, the real buttons laid over the
// leaves for a keyboard or a screen reader, the turn of the gaze and the running on of the day (meta/design/seed.md).
import { createWords } from './breathing-words.js';
import { createMotion } from './motion.js';

/** seconds a turn of the gaze takes, and the day's run to another hour */
const TURN = 1.8;
const RUN = 5;
/** the least reach of a finger, points */
const FINGER = 26;

/**
 * @param {{canvas: HTMLCanvasElement, breathing: Awaited<ReturnType<typeof import('./breathing.js').createBreathing>>, within: Awaited<ReturnType<typeof import('./within.js').createWithin>>, seeds: Awaited<ReturnType<typeof import('./seed.js').createSeed>>[],
 *   current: () => any, change: (patch: any) => unknown, stop: () => void, still: () => boolean, busy: () => boolean}} given
 *   `stop` ends whatever else moves the view; `still` says that nothing may move by itself
 * @returns `press` answers a press at a place of the picture (pixels): whether a seed took it
 */
export function createChoices({ canvas, seeds, breathing, within, current, change, stop, still, busy }) {
  const box = document.createElement('div');
  box.className = 'choices';
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'choices-back';
  back.textContent = 'Back to the leaves';
  back.hidden = true;
  document.body.append(box, back);

  const { glide, grow, weather, halt } = createMotion({ current, change, stop, still, busy });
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
  /** The drop hangs over the land where one looks, so the gaze comes level, and wide enough for the circle. */
  function breathe(of, { yaw, pitch, fov }, seed) {
    const gaze = { yaw, pitch: Math.min(12, Math.max(4, pitch)), fov: Math.max(45, fov) };
    breathing.start(of, gaze, seed.home());
    glide(gaze, TURN * 1.4);
  }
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
    } else if (leaf.growth || leaf.weather || leaf.breathing) {
      // these are seen from where one was
      if (leaf.growth) grow(leaf.growth.grown);
      if (leaf.weather) weather(leaf.weather);
      if (leaf.breathing) breathe(leaf.breathing, before ?? current(), seed);
      if (before) {
        if (!leaf.breathing) glide(before, TURN * 1.4);
        back.hidden = false;
      }
    } else glide(leaf.moment, leaf.moment?.hour === undefined ? 0 : RUN);
    lay();
  }
  const { tell } = createWords({
    ...{ breathing, leaves: seeds.flatMap((seed) => seed.leaves.map((leaf) => ({ leaf, seed }))) },
    begin: (of, seed) => breathe(of, current(), seed),
  });

  back.onclick = () => {
    if (open) toPlant(open);
  };

  // ---- the buttons over the leaves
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
  /** Lay each button over what it presses, and take away those whose leaf has gone. */
  function lay() {
    tell();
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
    // the first lets the breathing go, the next goes back to the leaves, the last closes the plant
    const let_ = breathing.letGo();
    if (!let_ && !open) return;
    event.preventDefault();
    event.stopPropagation();
    if (let_) return;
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
      if (breathing.find(current(), canvas.width, canvas.height, x, y, FINGER * devicePixelRatio)) {
        breathing.letGo();
        return true;
      }
      const hit = find(x, y);
      if (!hit) return false;
      if (hit.found === 'stone') toggle(hit.seed);
      else give(hit.seed, hit.found);
      return true;
    },
  };
}
