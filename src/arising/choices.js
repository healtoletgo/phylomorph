// @ts-check
// What touching a thing does, and the leaves it may open into: a press on the picture, the real buttons laid over the things and the
// leaves for a keyboard or a screen reader, the turn of the view and the running on of the day (meta/design/seed.md).

import { body } from './clock.js';
import { focal, project, viewOf } from './lens.js';

/** seconds a turn of the view takes */
const TURN = 1.8;
/** the least reach of a finger, points */
const FINGER = 26;

/** where the moon is, with room for others about it; null while it is under the horizon */
function moonFrom(v) {
  const [pan, up] = body(v, 1);
  return up > 0 ? { pan, tilt: Math.max(14, 0.8 * up), fov: 95 } : null;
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
  /** Take away all but these. Whether one of those that go had the focus. @param {Set<unknown>} used */
  function keep(used) {
    let lost = false;
    for (const [key, b] of buttons) {
      if (used.has(key)) continue;
      lost ||= b === document.activeElement;
      b.remove();
      buttons.delete(key);
    }
    return lost;
  }
  return { buttons, button, keep };
}
/** Lay a button over a place of the picture. @param {HTMLButtonElement} b @param {number[]} at @param {number} reach @param {number} scale */
function putOver(b, at, reach, scale) {
  const [x, y] = /** @type {[number, number]} */ (at);
  const size = `${Math.round(Math.max(44, 2 * reach * scale))}px`;
  const place = `translate(${Math.round(x * scale)}px, ${Math.round(y * scale)}px) translate(-50%, -50%)`;
  if (b.style.transform !== place) b.style.transform = place;
  if (b.style.width !== size) b.style.width = b.style.height = size;
}

/** Where to look at what a leaf changes: at the bodies, at the moon, or from where one was. The day is seen from anywhere.
 * @param {any} change @param {any} before @param {any} now @param {() => any} bodies */
function seenFrom(change, before, now, bodies) {
  if (['pan', 'tilt', 'fov', 'hour', 'date'].some((name) => name in change)) return null;
  if ('layers' in change) return bodies();
  if (change.moons > 0) return moonFrom(now) ?? before ?? {};
  if (change.moons === 0) return before ?? {};
  return before;
}

/**
 * @param {{canvas: HTMLCanvasElement, within: Awaited<ReturnType<typeof import('./within.js').createWithin>>,
 *   seeds: Awaited<ReturnType<typeof import('./seed.js').createSeed>>[], play: ReturnType<typeof import('./play.js').createPlay>,
 *   answers: () => {thing: any, name: string, at: [number, number, number], reach: number}[], opens: (thing: any) => Promise<Awaited<ReturnType<typeof import('./seed.js').createSeed>>>,
 *   current: () => any, busy: () => boolean, fail: (error: unknown, action: string) => void}} given `answers`: what answers a
 *   touch, and where it is; `opens`: what a thing grows, made when it is first touched
 * @returns `press` answers a press at a place of the picture (pixels): whether a seed took it
 */
export function createChoices({ canvas, seeds, answers, opens, within, play, current, busy, fail }) {
  const box = document.createElement('div');
  box.className = 'choices';
  const back = Object.assign(document.createElement('button'), {
    type: 'button',
    className: 'choices-back',
    hidden: true,
  });
  back.textContent = 'Back to the leaves';
  document.body.append(box, back);

  const { processes, words } = play;
  const { glide, halt } = play.motion;
  /** the view a seed was opened from, to return to */
  let before = /** @type {{pan: number, tilt: number, fov: number}|null} */ (null);
  let open = /** @type {typeof seeds[number]|null} */ (null);

  const toPlant = (seed) => {
    back.hidden = true;
    glide(seed.frame(canvas.width, canvas.height), TURN);
  };

  function toggle(seed) {
    const opening = !seed.growth.isOpen();
    if (opening) {
      // one plant at a time
      if (open && open !== seed && open.growth.isOpen()) open.growth.toggle();
      else before = viewOf(current());
    }
    seed.growth.toggle();
    open = opening ? seed : null;
    back.hidden = true;
    if (opening) toPlant(seed);
    else if (before) {
      glide(before, TURN);
      before = null;
    }
    drawn();
  }
  words.offer(
    seeds.map((seed) => ({ leaf: seed.touched, seed })),
    (leaf, seed) => processes.begin(leaf, current(), seed.home),
  );
  /** Do what a leaf says, from where it is: a leaf of a menu, or all that touching a thing does. */
  function act(leaf, home) {
    if (processes.kindOf(leaf)) {
      if (!processes.begin(leaf, before ?? current(), home)) back.hidden = before === null;
    } else {
      const { change } = leaf;
      play.motion.come(change);
      play.moonless(leaf);
      const seen = seenFrom(change, before, current(), () => within.frame(canvas.width, canvas.height));
      if (seen) glide(seen, TURN * 1.4);
      if (seen || ['pan', 'tilt', 'fov'].some((name) => name in change)) back.hidden = open === null;
    }
    play.update();
    lay();
  }
  function give(seed, shown) {
    if (!shown.leaf.menu) return act(shown.leaf, seed.home);
    seed.growth.shoot(shown);
    toPlant(seed);
    play.update();
    lay();
  }
  /** A seed's stone is touched, or what stands for another thing. */
  const touchSeed = (seed) => (seed.touched.menu ? toggle(seed) : act(seed.touched, seed.home));
  /** A thing is touched: it does what it says. @param {any} thing */
  function touch(thing) {
    if (!thing.touched.menu) {
      const at = answers().find((one) => one.thing === thing)?.at ?? [thing.x, 0, -thing.z];
      return act(thing.touched, () => at);
    }
    opens(thing).then(touchSeed, (error) => fail(error, `Growing what “${thing.touched.name}” opens into`));
  }
  back.onclick = () => open && toPlant(open);

  // ---- the buttons over the leaves
  const { buttons, button, keep } = buttonsIn(box);
  /** all that the last layout followed from */
  let laid = '';
  /** Lay each button over what it presses, and take away those whose leaf has gone. */
  function lay() {
    if (busy()) return drawn(); // (asked again in a moment)
    if (open && !seeds.includes(open)) {
      // (what it grew from is gone)
      open = null;
      back.hidden = true;
      if (before) glide(before, TURN);
      before = null;
    }
    const [w, h] = [canvas.width, canvas.height];
    const { pan, tilt, fov, lens } = current();
    const all = answers();
    const now = [
      pan,
      tilt,
      fov,
      lens,
      w,
      h,
      canvas.clientWidth,
      ...seeds.map((seed) => seed.growth.key()),
      ...all.map(({ name, at }) => [name, at]),
    ].join();
    if (now === laid) return;
    laid = now;
    const scale = canvas.clientWidth / w || 1;
    const used = new Set();
    // (off the screen each keeps its place in the order: pressing it brings the plant into view)
    for (const { thing, name, at, reach } of all) {
      used.add(thing.touched);
      const press = () => touch(thing);
      const b = button(thing.touched, name, press, () => {});
      const plant = seeds.find((seed) => seed.touched === thing.touched);
      if (thing.touched.menu) b.setAttribute('aria-expanded', String(plant?.growth.isOpen() ?? false));
      const half = (reach * focal(current(), w, h)) / Math.hypot(...at);
      putOver(b, project(current(), at, w, h) ?? [w / 2, h], half, scale);
    }
    for (const seed of seeds) {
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
        if (leaf.menu) over.setAttribute('aria-expanded', String(shown.open));
        putOver(over, middle, half, scale);
      }
    }
    // focus goes to the stone when its leaf has drawn back
    if (keep(used) && seeds[0]) buttons.get((open ?? seeds[0])?.touched)?.focus({ preventScroll: true });
  }
  /** the layout that waits: many pictures ask for one */
  let waiting = 0;
  /** A picture has been drawn: what the buttons lie over may have moved. */
  function drawn() {
    if (waiting) return;
    waiting = window.setTimeout(() => {
      waiting = 0;
      lay();
    }, 120);
  }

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
  drawn();
  return {
    drawn,
    touch,
    /** Escape, with nothing going on: back to the leaves, and then the plant closes. Whether there was one open. */
    escape() {
      if (!open) return false;
      const seed = open;
      if (!back.hidden) back.click();
      else {
        toggle(seed);
        buttons.get(seed.touched)?.focus({ preventScroll: true });
      }
      return true;
    },
    press(x, y) {
      const hit = find(x, y);
      // (a leaf stands before the drops, which may be all over the meadow)
      if (!hit) return processes.press(canvas.width, canvas.height, x, y, FINGER * devicePixelRatio);
      if (hit.found === 'stone') touchSeed(hit.seed);
      else give(hit.seed, hit.found);
      return true;
    },
  };
}
