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

/** The one thing that answers a touch at a point of the picture, or null: within its reach, or a finger's of it if it is smaller.
 * @param {HTMLCanvasElement} canvas @param {any} v the view @param {{form: any, at: any, reach: number}[]} all what answers
 * @param {number} x @param {number} y @param {boolean} small only what a finger would miss: the rest is found by what is drawn there */
function thingAt(canvas, v, all, x, y, small) {
  const [w, h] = [canvas.width, canvas.height];
  const finger = FINGER * devicePixelRatio;
  for (const { form, at, reach } of all) {
    const half = (reach * focal(v, w, h)) / Math.hypot(...at);
    const middle = reach > 0 && !(small && half >= finger) ? project(v, at, w, h) : null;
    if (middle && Math.hypot(x - middle[0], y - middle[1]) < Math.max(half, finger)) return { form, at };
  }
  return null;
}

/** What a touch does, of each form and of each leaf of a plant that stands. @param {{form: any}[]} answers @param {any[]} menus */
const touchesOf = (answers, menus) => [
  ...answers.map(({ form }) => form.touched),
  ...menus.flatMap(({ touched, growth }) => (touched ? [] : growth.touches)),
];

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
 *   menus: Awaited<ReturnType<typeof import('./menu.js').createMenu>>[], play: ReturnType<typeof import('./play.js').createPlay>,
 *   answers: () => {form: any, name: string, at: [number, number, number], reach: number}[], home: () => number[], opens: (form: any, at: number[]) => Promise<Awaited<ReturnType<typeof import('./menu.js').createMenu>>>,
 *   current: () => any, busy: () => boolean, fail: (error: unknown, action: string) => void}} given `answers`: what answers a
 *   touch, and where it is; `home`: where what the page begins starts from; `opens`: what a form grows, made when it is first touched
 * @returns `press` answers a press at a place of the picture (pixels): whether a leaf or a small thing took it
 */
export function createChoices({ canvas, menus, home, answers, opens, within, play, current, busy, fail }) {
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
  /** the view a menu was opened from, to return to */
  let before = /** @type {{pan: number, tilt: number, fov: number}|null} */ (null);
  let open = /** @type {typeof menus[number]|null} */ (null);
  /** the last that was: focus goes back to what it grew from */
  let last = open;

  const toPlant = (plant) => {
    back.hidden = true;
    glide(plant.frame(canvas.width, canvas.height), TURN);
  };

  function toggle(plant) {
    const opening = !plant.growth.isOpen();
    if (opening) {
      // one plant at a time
      if (open && open !== plant && open.growth.isOpen()) open.growth.toggle();
      else before = viewOf(current());
    }
    plant.growth.toggle();
    open = opening ? plant : null;
    last = plant;
    back.hidden = true;
    if (opening) toPlant(plant);
    else if (before) {
      glide(before, TURN);
      before = null;
    }
    drawn();
  }
  words.offer(touchesOf(answers(), menus), (leaf) => processes.begin(leaf, current(), home));
  /** Do what a leaf says, from where it is: a leaf of a plant, or all that touching a thing does. */
  function act(leaf, from) {
    if (processes.kindOf(leaf)) {
      if (!processes.begin(leaf, before ?? current(), from)) back.hidden = before === null;
    } else {
      const { change } = leaf;
      play.motion.come(change, undefined, leaf.duration);
      play.moonless(leaf);
      const seen = seenFrom(change, before, current(), () => within.frame(canvas.width, canvas.height));
      if (seen) glide(seen, TURN * 1.4);
      if (seen || ['pan', 'tilt', 'fov'].some((name) => name in change)) back.hidden = open === null;
    }
    play.update();
    lay();
  }
  function give(plant, shown) {
    if (!shown.shoot.touched.plant) return act(shown.shoot.touched, plant.home);
    plant.growth.openFrom(shown);
    toPlant(plant);
    play.update();
    lay();
  }
  /** A form is touched: it does what it says. @param {any} form @param {number[]} at where, from the Eye */
  function touch(form, at) {
    if (!form.touched.plant) return act(form.touched, () => at);
    opens(form, at).then(toggle, (error) => fail(error, `Growing what “${form.touched.name}” opens into`));
  }
  back.onclick = () => open && toPlant(open);

  // ---- the buttons over the leaves
  const { buttons, button, keep } = buttonsIn(box);
  /** all that the last layout followed from */
  let laid = '';
  /** Lay each button over what it presses, and take away those whose leaf has gone. */
  function lay() {
    if (busy()) return drawn(); // (asked again in a moment)
    if (open && !menus.includes(open)) {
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
      ...menus.map((plant) => plant.growth.key()),
      ...all.map(({ name, at }) => [name, at]),
    ].join();
    if (now === laid) return;
    laid = now;
    const scale = canvas.clientWidth / w || 1;
    const used = new Set();
    // (off the screen each keeps its place in the order: pressing it brings the plant into view)
    for (const { form, name, at, reach } of all) {
      const { touched } = form;
      used.add(touched);
      const b = button(
        touched,
        name,
        () => touch(form, at),
        () => {},
      );
      const grown = menus.find((plant) => plant.touched === touched);
      if (touched.plant) b.setAttribute('aria-expanded', String(grown?.growth.isOpen() ?? false));
      const half = (reach * focal(current(), w, h)) / Math.hypot(...at);
      putOver(b, project(current(), at, w, h) ?? [w / 2, h], half, scale);
    }
    for (const plant of menus) {
      if (!plant.growth.isOpen()) continue;
      for (const { shown, middle, half } of plant.onScreen(current(), w, h)) {
        const { shoot } = shown;
        used.add(shoot);
        const over = button(
          shoot,
          shoot.text,
          () => give(plant, shown),
          (on) => plant.hold(on ? shoot : null),
        );
        if (shoot.touched.plant) over.setAttribute('aria-expanded', String(shown.open));
        putOver(over, middle, half, scale);
      }
    }
    // focus goes to what it grew from when a leaf has drawn back
    if (keep(used)) buttons.get((open ?? last)?.touched)?.focus({ preventScroll: true });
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
    for (const plant of menus) {
      const found = plant.find(current(), canvas.width, canvas.height, x, y, FINGER * devicePixelRatio);
      if (found) return { plant, found };
    }
    return null;
  };
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || event.buttons) return;
    const at = canvas.getBoundingClientRect();
    const to = canvas.width / at.width;
    const [x, y] = [(event.clientX - at.left) * to, (event.clientY - at.top) * to];
    const hit = find(x, y);
    for (const plant of menus) plant.hold(hit?.plant === plant ? hit.found.shoot : null);
    canvas.style.cursor = hit || thingAt(canvas, current(), answers(), x, y, false) ? 'pointer' : '';
  });
  for (const type of ['pointerdown', 'wheel', 'gesturestart']) canvas.addEventListener(type, halt);
  drawn();
  return {
    drawn,
    touch,
    /** Escape, with nothing going on: back to the leaves, and then the plant closes. Whether there was one open. */
    escape() {
      if (!open) return false;
      const plant = open;
      if (!back.hidden) back.click();
      else {
        toggle(plant);
        buttons.get(plant.touched)?.focus({ preventScroll: true });
      }
      return true;
    },
    press(x, y) {
      const hit = find(x, y);
      // (a leaf stands before the drops, which may be all over the meadow)
      if (hit) give(hit.plant, hit.found);
      else if (!processes.press(canvas.width, canvas.height, x, y, FINGER * devicePixelRatio)) {
        const thing = thingAt(canvas, current(), answers(), x, y, true);
        if (!thing) return false;
        touch(thing.form, thing.at);
      }
      return true;
    },
  };
}
