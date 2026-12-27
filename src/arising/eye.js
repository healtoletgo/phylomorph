import { body } from './clock.js';
import { ease } from './curves.js';
import { el } from './instruments.js';
import { clamp, detailField, expansive, maxField, viewOf, wrap } from './lens.js';
import { annualAngle, compassRotation, dailyAngle, daysIn, describe } from './orientation.js';
import { createPresent } from './present.js';
import { zoomStrip } from './zoom-strip.js';

const day = 86400000;
const firstDay = Date.parse('1000-01-01');
const lastDay = Date.parse('9999-12-31');
const ranges = {
  latitude: ['Latitude', -90, 90, 0.1, 0.25],
  pan: ['Direction', 0, 360, 0.1, NaN], // (gainOf)
  tilt: ['Tilt', -89, 89, 0.1, 0.25],
  fov: ['Zoom', 0.1, 360, 0.1, 0.006],
  date: ['Date', firstDay, lastDay, day, day / 4],
  hour: ['Time', 0, 24, 1 / 60, 1 / 20],
};
const dimensions = Object.keys(ranges);
/** as the grid of axes lays them */
const order = ['views', ...dimensions];
function clockText(hour) {
  const minutes = Math.floor(wrap(hour, 24) * 60 + 1e-7) % 1440;
  const hours = Math.floor(minutes / 60);
  const detail = minutes % 60 ? `:${String(minutes % 60).padStart(2, '0')}` : '';
  return `${hours % 12 || 12}${detail}${hours < 12 ? 'am' : 'pm'}`;
}

// The Orientation instrument (meta/design/orientation.md): built once, then only what changed is set.
function orientation(button) {
  button.innerHTML = `<span class="orientation-instrument" aria-hidden="true">
    <span class="orientation-daily-ring"></span>
    <span class="orientation-annual-ring"></span>
    <span class="orientation-compass"><svg viewBox="0 0 100 100" focusable="false"><path fill="#FF7777" d="M50 0 L70 43 L30 43 Z"/></svg></span>
  </span><span id="orientation-description" class="visually-hidden"></span>`;
  button.setAttribute('aria-describedby', 'orientation-description');
  const instrument = button.firstElementChild;
  const compass = instrument.querySelector('.orientation-compass');
  const description = button.lastElementChild;
  let last;
  let spoken = '';
  return (v) => {
    if (v === last) return;
    if (v.pan !== last?.pan) compass.style.transform = `rotate(${compassRotation(v.pan)}deg)`;
    if (v.hour !== last?.hour) instrument.style.setProperty('--daily-angle', `${dailyAngle(v.hour)}deg`);
    if (v.date !== last?.date) instrument.style.setProperty('--annual-angle', `${annualAngle(v.date)}deg`);
    const text = describe(v.pan, v.hour, v.date);
    if (text !== spoken) description.textContent = spoken = text;
    last = v;
  };
}

function valueAt(view, axis) {
  if (axis === 'date') return Date.parse(view.date);
  if (axis === 'pan') return wrap(view.pan, 360);
  return view[axis];
}

/** How much of it a pixel of its slider is. A turn of the compass is wider than the slider, so that no direction is on it
 * twice. @param {string} axis @param {number} width the slider's, pixels */
const gainOf = (axis, width) => (axis === 'pan' ? 360 / Math.max(720, 1.15 * width) : ranges[axis][4]);

/** @param {string} axis @param {number} delta pixels @param {number} [width] the slider's */
function adjust(axis, view, delta, width = 0) {
  const [, min, max, step] = ranges[axis];
  const gain = gainOf(axis, width);
  if (axis === 'hour') {
    const stamp = clamp(
      Date.parse(view.date) + Math.round((view.hour + delta * gain) / step) * step * (day / 24),
      firstDay,
      lastDay + day - day / 1440,
    );
    const time = new Date(Math.round(stamp)).toISOString();
    return { date: time.slice(0, 10), hour: Number(time.slice(11, 13)) + Number(time.slice(14, 16)) / 60 };
  }
  const next = valueAt(view, axis) + delta * gain;
  const value = Math.round(next / step) * step;
  if (axis === 'date') return { date: new Date(clamp(value, min, max)).toISOString().slice(0, 10) };
  return { [axis]: axis === 'pan' ? wrap(value, max) : clamp(value, min, max) };
}

/** How far along its slider one view is from another, in the slider's own pixels: over 0 to the right. */
function distance(axis, from, to) {
  const gain = ranges[axis][4];
  if (axis !== 'hour') return (valueAt(to, axis) - valueAt(from, axis)) / gain;
  return ((Date.parse(to.date) - Date.parse(from.date)) / (day / 24) + to.hour - from.hour) / gain;
}
/** the furthest it slides, pixels: past a day, or a year, it sets out from that near, as days or years would flicker by */
const FURTHEST = { hour: 24 / ranges.hour[4], date: (365 * day) / ranges.date[4], latitude: Infinity };

/** ms after which a scroll is a new one */
const SCROLL_ENDS = 200;
function bindScrub(ruler, current, getMode, update, getStrip, momentum) {
  let drag = null;
  let frame;
  /** two fingers' scroll along it, which moves it as a drag does: from the view it began in, so that no part of a step is lost */
  let scroll = null;
  function cancel() {
    cancelAnimationFrame(frame);
    drag = null;
  }
  for (const type of ['pointerdown', 'wheel', 'keydown', 'change']) window.addEventListener(type, cancel, true);
  ruler.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const axis = getMode();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      at: event.timeStamp,
      view: current(),
      axis,
      delta: 0,
      velocity: 0,
      strip: axis === 'fov' ? getStrip() : null,
      target: event.target.dataset.field,
    };
    ruler.setPointerCapture(event.pointerId);
  });
  function move(gesture, delta) {
    if (gesture.strip) {
      const now = current().fov;
      const pulled = gesture.strip.pull(gesture.view.fov, delta);
      // (only a drag goes into the red: a scroll stops at it, as it does on the view, or comes back out)
      const fov = gesture.scrolls ? clamp(pulled, Math.min(detailField, now), Math.max(expansive, now)) : pulled;
      if (fov !== current().fov) update({ fov });
    } else update(adjust(gesture.axis, gesture.view, delta, ruler.clientWidth));
  }
  ruler.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.ctrlKey) return; // (a pinch)
      const axis = getMode();
      if (!scroll || scroll.axis !== axis || scroll.now !== current() || event.timeStamp - scroll.at > SCROLL_ENDS)
        scroll = { axis, scrolls: true, view: current(), delta: 0, strip: axis === 'fov' ? getStrip() : null };
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? ruler.clientWidth : 1;
      const along = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      scroll.delta += along * unit;
      move(scroll, scroll.delta);
      scroll.now = current();
      scroll.at = event.timeStamp;
      // (at an end nothing is saved up, so that it comes away as soon as the fingers turn back)
      const [, min, max] = ranges[axis];
      const value = valueAt(scroll.now, axis);
      if ((axis === 'date' || axis === 'latitude' || axis === 'tilt') && (value <= min || value >= max)) scroll = null;
      if (axis === 'fov' && (along < 0 ? value <= detailField : value >= expansive)) scroll = null;
    },
    { passive: false },
  );
  ruler.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const delta = drag.x - event.clientX;
    if (delta === drag.delta) return;
    const elapsed = Math.max(8, event.timeStamp - drag.at);
    drag.velocity = clamp((delta - drag.delta) / elapsed, -2, 2);
    drag.delta = delta;
    drag.at = event.timeStamp;
    move(drag, delta);
  });
  ruler.addEventListener('pointerup', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const gesture = drag;
    drag = null;
    const { strip, view, delta, velocity, target } = gesture;
    if (strip && target && Math.abs(delta) < 4) {
      const field = Number(target);
      if (
        (field >= detailField && field <= expansive) ||
        (field < detailField && view.fov < detailField) ||
        (field > expansive && view.fov > expansive)
      )
        update({ fov: field });
      else update({ fov: clamp(field, detailField, expansive) });
      return;
    }
    if (
      !momentum(gesture.axis) ||
      event.timeStamp - gesture.at > 80 ||
      Math.abs(velocity) < 0.06 ||
      Math.abs(delta) < 4
    )
      return;
    if (strip && (current().fov === detailField || current().fov === expansive)) return;
    const start = performance.now();
    // Short flicks stay local, even when the last pair of events arrives together.
    const travel = Math.sign(velocity) * Math.min(Math.abs(velocity) * 180, Math.abs(delta) * (strip ? 0.85 : 2));
    let expected = current();
    const coast = (now) => {
      if (current() !== expected || !ruler.clientWidth || !momentum(gesture.axis)) return;
      const decay = Math.exp(-Math.max(0, now - start) / 180);
      move(gesture, delta + travel * (1 - decay));
      expected = current();
      if (Math.abs(travel) * decay > 0.25) frame = requestAnimationFrame(coast);
    };
    frame = requestAnimationFrame(coast);
  });
  ruler.addEventListener('lostpointercapture', (event) => {
    if (drag?.id === event.pointerId) drag = null;
  });
  /** Slide it to a view of its axis; whoever touches anything meanwhile stops it. */
  return function slide(axis, to) {
    cancel();
    const from = current();
    const far = clamp(distance(axis, from, to), -FURTHEST[axis], FURTHEST[axis]);
    if (el('still').checked || Math.abs(far) < 1) return update(to);
    const start = performance.now();
    const long = clamp(400 + Math.abs(far), 500, 1600);
    let expected = from;
    const go = (now) => {
      if (current() !== expected) return;
      const share = clamp((now - start) / long, 0, 1);
      if (share === 1) return update(to);
      const patch = adjust(axis, to, far * (ease(share) - 1));
      if (axis === 'date') patch.hour = from.hour + (to.hour - from.hour) * ease(share);
      update(patch);
      expected = current();
      frame = requestAnimationFrame(go);
    };
    frame = requestAnimationFrame(go);
  };
}

const icons = {
  pan: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 7l-2.5 6.5L7 17l3-7Z',
  tilt: 'M3 12h18M12 2v7m-3-4 3-3 3 3M12 22v-7m-3 4 3 3 3-3',
  fov: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6m-3-3v6',
  hour: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  date: 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 4h1m3 0h1',
  latitude: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M4 6q8 4 16 0M4 18q8-4 16 0',
  views: 'M2 6h5l2-3h6l2 3h5v14H2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
};
const winds = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const dayName = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

// Locate the labels using the same pixels per unit as the drag gesture.
function labels(axis, v, width) {
  const [, min, max] = ranges[axis];
  const gain = gainOf(axis, width);
  const value = valueAt(v, axis);
  const marks = [];
  function add(x, text, strong = false) {
    if (Math.abs(x) <= width / 2 + 80) marks.push({ x, text, strong });
  }
  if (axis === 'date') {
    const at = new Date(value);
    const year = at.getUTCFullYear();
    for (let m = -Math.ceil(width / 224) - 1; m <= Math.ceil(width / 224) + 1; m++) {
      const start = Date.UTC(year, at.getUTCMonth() + m, 1);
      const next = Date.UTC(year, at.getUTCMonth() + m + 1, 1);
      if (start < min || start > max) continue;
      add((start - value) / gain, '│');
      add(((start + next) / 2 - value) / gain, monthName.format(start), true);
    }
  } else {
    const interval = axis === 'pan' ? 45 : axis === 'hour' ? 3 : 15;
    for (
      let k = Math.floor(value / interval) - Math.ceil((width * gain) / interval / 2) - 1;
      k <= Math.ceil((value + (width * gain) / 2) / interval) + 1;
      k++
    ) {
      const n = k * interval,
        x = (n - value) / gain;
      if (axis === 'pan') add(x, winds[wrap(k, 8)], k % 2 === 0);
      else if (axis === 'hour') add(x, clockText(n), k % 2 === 0);
      else if (n >= min && n <= max) {
        if (axis === 'latitude') add(x, n === 0 ? 'Equator' : `${Math.abs(n)}°${n > 0 ? 'N' : 'S'}`, !n);
        else add(x, n === 0 ? 'Level' : `${n}°`, !n);
      }
    }
  }
  return marks;
}
function scaleStrip(ruler, getStrip) {
  const track = ruler.firstElementChild;
  const input = ruler.querySelector('input');
  let last = '';
  let origin = 0;
  return (axis, v, limit) => {
    const [name, min, max, step] = ranges[axis];
    const value = valueAt(v, axis);
    const width = ruler.clientWidth;
    const gain = gainOf(axis, width);
    const strip = axis === 'fov' ? getStrip() : null;
    const offset = strip ? strip.position(value) : value / gain;
    const key = [axis, width, v.lens, limit, strip ? 0 : Math.floor(offset / 60)].join('/');
    if (last !== key) {
      last = key;
      origin = strip ? 0 : offset;
      input.setAttribute('aria-label', name);
      input.min = min;
      input.max = axis === 'fov' ? limit : max;
      input.step = step;
      track.replaceChildren(
        ...(strip?.marks ?? labels(axis, v, width)).map(({ x, text, strong, field, red }) => {
          const label = document.createElement(strong ? 'strong' : 'span');
          if (strip) {
            label.dataset.field = field;
            label.classList.toggle('beyond', red);
          }
          label.style.left = `${x}px`;
          label.textContent = text;
          return label;
        }),
      );
    }
    if (strip) {
      ruler.style.setProperty('--near', `${strip.low - offset}px`);
      ruler.style.setProperty('--far', `${strip.high - offset}px`);
    }
    if (axis === 'hour' || axis === 'date') {
      // (its colours are laid from midnight, or from New Year, to the next)
      const share = (axis === 'hour' ? dailyAngle(value) : annualAngle(v.date)) / 360;
      const cycle = (axis === 'hour' ? 24 : daysIn(v.date) * day) / gain;
      ruler.style.backgroundSize = `${cycle}px 100%`;
      ruler.style.backgroundPosition = `${width / 2 - share * cycle}px 0`;
    }
    input.value = value;
    input.setAttribute(
      'aria-valuetext',
      axis === 'date' ? v.date : axis === 'hour' ? clockText(value) : `${value.toFixed(1)}°`,
    );
    track.style.transform = `translateX(${origin - offset}px)`;
  };
}

// Keep a body in view as the day advances. If it is below the horizon,
// find a visible time, preferring a dark sky for the Moon.
function aimBody(index, view, update, aim) {
  if (body(view, index)[1] < 0) {
    let best = -Infinity,
      hour = view.hour;
    for (let j = 0; j < 48; j++) {
      const t = { ...view, sun: null, hour: j / 2 };
      const score = body(t, index)[1] - (index ? Math.max(0, body(t, 0)[1] + 10) * 2 : 0);
      if (score > best) {
        best = score;
        hour = t.hour;
      }
    }
    update({ hour });
  }
  aim(index);
}

function viewControls({ study, views, aim, following, choose }, current, update) {
  const selector = el('views');
  const opening = viewOf(current());
  selector.add(new Option('Opening', 'opening'));
  for (const view of views) selector.add(new Option(view.name, view.name));
  const group = document.createElement('optgroup');
  group.label = 'Perspectives';
  for (const i of new Set([0, 2, 4, 11, ...study.views.keys()]))
    group.append(new Option(study.views[i].name, `view-${i}`));
  selector.append(group);
  selector.onchange = () => {
    const named = views.find((item) => item.name === selector.value);
    choose();
    if (named) {
      if (named.observation) update(named.observation);
      else aimBody(named.follow, current(), update, aim);
      return;
    }
    if (selector.value.startsWith('view-')) {
      const { pan, tilt } = study.views[Number(selector.value.slice(5))];
      update({ pan, tilt });
      return;
    }
    update(opening);
  };
  return (view) => {
    const named = views.find((item) =>
      item.observation
        ? Object.entries(item.observation).every(([k, v]) => view[k] === v)
        : item.follow === following(),
    );
    if (named) {
      selector.value = named.name;
      return;
    }
    const atOpening = Object.entries(opening).every(([axis, value]) => view[axis] === value);
    const index = study.views.findIndex((v) => v.pan === view.pan && v.tilt === view.tilt);
    selector.value = atOpening ? 'opening' : index >= 0 ? `view-${index}` : '';
  };
}

function axisGrid(selector, setMode) {
  const grid = el('axis-grid');
  const descriptions = {
    pan: 'Look around',
    tilt: 'Look up or down',
    fov: 'Lens and distance',
    hour: 'Set the clock',
    date: 'Change the season',
    latitude: 'North or south',
    views: 'Switch view',
  };
  function show(open) {
    grid.hidden = !open;
    selector.setAttribute('aria-expanded', String(open));
  }
  for (const axis of order) {
    const button = document.createElement('button');
    button.type = 'button';
    const icon = selector.querySelector('svg').cloneNode(true);
    icon.querySelector('path').setAttribute('d', icons[axis]);
    const name = document.createElement('strong');
    name.textContent = ranges[axis]?.[0] ?? 'View';
    const description = document.createElement('small');
    description.textContent = descriptions[axis];
    button.append(icon, name, description);
    button.value = axis;
    button.onclick = () => {
      setMode(axis);
      show(false);
      selector.focus({ preventScroll: true });
    };
    grid.append(button);
  }
  selector.onclick = () => {
    show(grid.hidden);
    if (!grid.hidden) grid.querySelector('[aria-pressed=true]').focus();
  };
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (!grid.hidden && !grid.contains(event.target) && !selector.contains(event.target)) show(false);
    },
    true,
  );
  return (axis) => {
    for (const button of grid.children) button.setAttribute('aria-pressed', String(button.value === axis));
    selector.title = ranges[axis]?.[0] ?? 'View';
    selector.setAttribute('aria-label', `Choose axis · ${selector.title}`);
  };
}

/** The day and the time each show over the other's slider, and take one there. */
function otherControl(setMode) {
  const other = el('orient-other');
  const year = el('orient-year');
  other.onclick = () => setMode(other.value);
  const says = (element, text) => {
    if (element.textContent !== text) element.textContent = text;
  };
  return (axis, v) => {
    const shows = axis === 'hour' || axis === 'date';
    other.hidden = !shows;
    year.hidden = axis !== 'date';
    if (!shows) return;
    other.value = axis === 'hour' ? 'date' : 'hour';
    says(other, axis === 'hour' ? dayName.format(Date.parse(v.date)) : clockText(v.hour));
    other.title = `Go to the ${ranges[other.value][0].toLowerCase()} slider`;
    says(year, String(Number(v.date.slice(0, 4))));
  };
}

/** Now, or Here: where the one at the page really is, marked on the slider, and the way there while it is not there. */
function presentControl(ruler, present) {
  const button = el('orient-present');
  const mark = ruler.querySelector('.present');
  let last = '';
  return (axis, v) => {
    const to = present.of(axis);
    const far = to && distance(axis, v, to);
    mark.hidden = far === null || Math.abs(far) > ruler.clientWidth / 2 + 8;
    if (!mark.hidden) mark.style.translate = `${far}px`;
    button.hidden = !(axis in FURTHEST) || (far !== null && Math.abs(far) < 1);
    const place = axis === 'latitude';
    const name = place ? 'Here' : 'Now';
    const text = present.looking() && place ? 'Looking…' : !to ? name : far < 0 ? `‹ ${name}` : `${name} ›`;
    if (`${axis} ${text}` === last) return;
    last = `${axis} ${text}`;
    button.textContent = text;
    button.title = place ? 'Go to the latitude where you are' : 'Go to the day and the time it is now';
    button.setAttribute('aria-label', `${name}: ${button.title.toLowerCase()}`);
  };
}

/** Make a change to what the bar holds: what it held goes out to one side as the new comes in from the other. */
function slideTo(stage, side, change) {
  const page = stage.firstElementChild;
  for (const old of [...stage.children].slice(1)) old.remove();
  if (!side || !stage.clientWidth || el('still').checked) return change();
  const old = page.cloneNode(true);
  old.inert = true;
  old.setAttribute('aria-hidden', 'true');
  for (const node of old.querySelectorAll('[id]')) node.removeAttribute('id');
  const lists = old.querySelectorAll('select');
  page.querySelectorAll('select').forEach((list, i) => {
    lists[i].selectedIndex = list.selectedIndex;
  });
  change();
  stage.append(old);
  const how = { duration: 260, easing: 'ease-out' };
  const by = (share) => ({ translate: `${100 * share * side}% 0` });
  page.animate([by(1), by(0)], how);
  old.animate([by(0), by(-1)], how).onfinish = () => old.remove();
}

export function eyeControls(change, cancel, unpin, current, momentum, sceneViews) {
  const panel = el('orient');
  const syncOrientation = orientation(el('orient-toggle'));
  const update = (patch) => void change(patch);
  const selector = el('orient-dimension');

  const views = panel.querySelector('.orient-views');
  const lenses = panel.querySelector('.lens-picker');
  const syncViews = viewControls(sceneViews, current, update);
  const lens = el('lens');
  lens.onchange = () => update({ lens: lens.value });
  const ruler = panel.querySelector('.orient-ruler');

  const input = ruler.querySelector('input');
  const icon = panel.querySelector('.axis-picker path');
  const canvas = document.querySelector('canvas');
  const fieldLimit = () => maxField(current().lens, canvas.clientWidth, canvas.clientHeight);
  let cached;
  function getStrip() {
    const { lens: name } = current();
    const limit = fieldLimit();
    if (cached?.name !== name || cached.limit !== limit) cached = { name, limit, strip: zoomStrip(name, limit) };
    return cached.strip;
  }
  const drawScale = scaleStrip(ruler, getStrip);
  const stage = panel.querySelector('.orient-stage');
  const setMode = (axis) => {
    const [from, to] = [selector.value, axis].map((name) => order.indexOf(name));
    slideTo(stage, from < 0 ? 0 : Math.sign(to - from), () => showMode(axis));
  };
  const showMode = (axis) => {
    selector.value = axis;
    icon.setAttribute('d', icons[axis]);
    highlight(axis);
    ruler.dataset.axis = axis;
    ruler.hidden = !(axis in ranges);
    el('coast-play').hidden = axis !== 'hour';
    el('sun-controls').hidden = axis !== 'hour';
    views.hidden = axis !== 'views';
    lenses.hidden = axis !== 'fov';
    sync(current());
    if (axis === 'latitude') void present.allowed();
  };
  function sync(v) {
    syncOrientation(v);
    if (panel.hidden) return;
    const axis = selector.value;
    if (axis === 'fov') {
      lens.value = v.lens;
      lens.title = lens.selectedOptions[0].textContent;
    }
    if (axis === 'views') syncViews(v);
    syncOther(axis, v);
    syncPresent(axis, v);
    if (!(axis in ranges)) return;
    drawScale(axis, v, fieldLimit());
  }
  input.oninput = () => {
    const axis = selector.value;
    const value = input.valueAsNumber;
    if (axis === 'date') update({ date: new Date(value).toISOString().slice(0, 10) });
    else if (axis === 'hour') update(adjust(axis, current(), (value - current().hour) / ranges.hour[4]));
    else if (axis === 'fov') {
      const start = current().fov;
      update({
        fov: clamp(value, start > detailField ? detailField : 0.1, start < expansive ? expansive : fieldLimit()),
      });
    } else update({ [axis]: value });
  };
  for (const type of ['pointerdown', 'wheel'])
    panel.addEventListener(
      type,
      () => {
        cancel();
        unpin();
      },
      { passive: true, capture: true },
    );
  const syncOther = otherControl(setMode);
  const present = createPresent(() => sync(current()));
  const syncPresent = presentControl(ruler, present);
  // (its own clock goes on)
  setInterval(() => {
    if (!panel.hidden && !document.hidden) syncPresent(selector.value, current());
  }, 20_000);
  let touched = 0;
  for (const type of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(type, () => touched++, true);
  el('orient-present').onclick = async () => {
    const axis = selector.value;
    const at = touched;
    cancel();
    unpin();
    // (an answer that comes after they went on only marks the slider)
    if (!present.of(axis) && (!(await present.look()) || at !== touched)) return;
    slide(axis, present.of(axis));
  };
  // (what the picture moves up by, while this is the sheet at the foot: orient.css)
  const push = () => document.body.style.setProperty('--orient-height', `${panel.hidden ? 0 : panel.offsetHeight}px`);
  new MutationObserver(push).observe(panel, { attributeFilter: ['hidden'] });
  new ResizeObserver(() => {
    if (panel.hidden) return;
    push();
    sync(current());
  }).observe(panel);
  const highlight = axisGrid(selector, setMode);
  const slide = bindScrub(ruler, current, () => selector.value, update, getStrip, momentum);
  setMode('hour');
  return sync;
}
