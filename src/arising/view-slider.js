// The slider of views: all of them side by side in one loop, one of them always selected, and the eye goes with it from
// each to the next (Shawn, 2026-12-27). Let go, it comes to rest at the nearest.
import { body } from './clock.js';
import { ease } from './curves.js';
import { el } from './instruments.js';
import { clamp, wrap } from './lens.js';
import { along, between, looped, nearest, withOne } from './view-loop.js';

/** pixels from one view's name to the next */
const SPACING = 190;
const BODIES = ['Sun', 'Moon'];
/** how wide one looks at the Sun or the Moon, degrees */
const AT_BODY = 40;

/** @param {HTMLElement} ruler @param {{views: any[], following: () => number | null, aim: (index: number) => void}} scene */
export function viewSlider(ruler, { views, following, aim }, current, update) {
  const names = ruler.querySelector('.orient-views');
  const input = ruler.querySelector('input');
  const written = looped(views);
  /** the views there are now: those written, and the Sun and the Moon while they are up */
  let loop = [];
  let labels = [];
  /** where it stands on the loop, in views from the first, and the view that was so: turned away from by hand, it is the nearest */
  let at = 0;
  let stood = null;
  let frame = 0;
  let moving = false;
  /** where it is going, so that a step more is a step from there */
  let goal = null;

  const same = (a, b) => a && a.pan === b.pan && a.tilt === b.tilt && a.fov === b.fov;
  function gather(v) {
    const up = BODIES.flatMap((name, i) => {
      const [pan, tilt] = body(v, i);
      return tilt > 0 ? [{ name, body: i, pan: wrap(pan, 360), tilt, fov: AT_BODY }] : [];
    });
    const next = up.reduce(withOne, written);
    const other = next.length !== loop.length || next.some((one, i) => one.name !== loop[i].name);
    loop = next;
    if (!other) return;
    stood = null;
    labels = loop.map(({ name }, i) => {
      const label = document.createElement('span');
      label.dataset.view = String(i);
      label.textContent = name;
      return label;
    });
    names.replaceChildren(...labels);
  }
  function placed(v) {
    if (same(stood, v)) return at;
    const followed = following();
    const its = followed === null ? -1 : loop.findIndex((one) => one.body === followed);
    return its >= 0 ? its : nearest(loop, v);
  }
  function draw(v) {
    if (!moving) gather(v);
    at = placed(v);
    const [n, width] = [loop.length, ruler.clientWidth];
    const selected = wrap(Math.round(at), n);
    names.classList.toggle('rests', !moving);
    labels.forEach((label, i) => {
      const x = (wrap(i - at + n / 2, n) - n / 2) * SPACING;
      label.hidden = Math.abs(x) > width / 2 + SPACING;
      label.style.left = `${x}px`;
      label.classList.toggle('selected', i === selected);
    });
    input.setAttribute('aria-label', 'View');
    input.min = 0;
    input.max = loop.length - 1;
    input.step = 1;
    input.value = selected;
    input.setAttribute('aria-valuetext', loop[selected].name);
  }
  /** look from a place on the loop */
  function look(place, view) {
    at = place;
    stood = view;
    update(view);
    // (the page may round what it is given, or keep it off a pole)
    stood = current();
  }
  function cancel() {
    cancelAnimationFrame(frame);
    moving = false;
  }
  /** Go on to a place on the loop, and stay there. */
  function go(to) {
    cancel();
    const [from, set] = [at, current()];
    goal = to;
    stood = set;
    const end = loop[wrap(Math.round(to), loop.length)];
    const arrive = () => {
      moving = false;
      goal = null;
      if (end.body === undefined)
        look(wrap(Math.round(to), loop.length), { pan: end.pan, tilt: end.tilt, fov: end.fov });
      else {
        update({ fov: end.fov });
        aim(end.body);
      }
    };
    if (el('still').checked) return arrive();
    const steps = Math.abs(to - from);
    const long = clamp(350 + 350 * steps, 350, 2400);
    const began = performance.now();
    let expected = set;
    moving = true;
    const step = (now) => {
      if (current() !== expected) return cancel();
      const share = clamp((now - began) / long, 0, 1);
      if (share === 1) return arrive();
      const place = from + (to - from) * ease(share);
      // (it sets out from where one looks, which may be beside the loop)
      const joined = steps >= 1 ? Math.min(1, Math.abs(place - from)) : ease(share);
      look(place, between(set, along(loop, place), joined));
      expected = current();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  return {
    draw,
    cancel,
    /** Take hold of it: what gives the eye its place so many pixels on. */
    hold() {
      cancel();
      gather(current());
      const [from, set] = [placed(current()), current()];
      at = from;
      goal = null;
      return (delta) => {
        moving = true;
        const place = from + delta / SPACING;
        const road = along(loop, place);
        look(place, between(set, road, clamp(Math.abs(place - from), 0, 1)));
      };
    },
    /** Let go of it, with so many pixels still to run: it rests at a view. */
    rest: (run = 0) => go(Math.round(at + run / SPACING)),
    /** Go to a view by its number, by the shorter way round. */
    to(index) {
      gather(current());
      at = placed(current());
      const n = loop.length;
      go(at + wrap(index - at + n / 2, n) - n / 2);
    },
    step: (by) => go((goal !== null && same(stood, current()) ? goal : Math.round(at)) + by),
  };
}
