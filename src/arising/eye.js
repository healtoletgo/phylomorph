import { body, moment as perspective } from './clock.js';
import { expansive, maxField, windowField } from './lens.js';
import { message } from './messages.js';
import { validate } from './validation.js';
import { zoomStrip } from './zoom-strip.js';

const el = (id) => document.getElementById(id);
const wrap = (value, period) => ((value % period) + period) % period;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const day = 86400000;
const firstDay = Date.parse('1000-01-01');
const lastDay = Date.parse('9999-12-31');
const calendar = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const ranges = {
  yaw: ['Heading', 0, 360, 0.1, 1],
  pitch: ['Tilt', -89, 89, 0.1, 0.25],
  fov: ['Zoom', 0.1, 360, 0.1, 0.006],
  hour: ['Time', 0, 24, 1 / 60, 1 / 20],
  date: ['Date', firstDay, lastDay, day, day / 4],
  latitude: ['Latitude', -90, 90, 0.1, 0.25],
};
const dimensions = Object.keys(ranges);
function clockText(hour) {
  const minutes = Math.floor(wrap(hour, 24) * 60 + 1e-7) % 1440;
  const hours = Math.floor(minutes / 60);
  const detail = minutes % 60 ? `:${String(minutes % 60).padStart(2, '0')}` : '';
  return `${hours % 12 || 12}${detail}${hours < 12 ? 'am' : 'pm'}`;
}

function astrolabe(button) {
  button.innerHTML = `<svg class="orient-astrolabe" viewBox="0 0 40 40" aria-hidden="true">
    <circle class="orient-brass" cx="20" cy="20" r="18"/>
    <circle class="orient-etch" cx="20" cy="20" r="15.7"/>
    <circle class="orient-annual" cx="20" cy="20" r="17"/>
    <circle class="orient-daily" cx="20" cy="20" r="13"/>
    <g class="orient-needle">
      <path class="orient-etch" d="M20 4.3v2.3M20 33.4v2.3M4.3 20h2.3m26.8 0h2.3"/>
      <path d="M20 5.5 18.4 9.6 20 8.7 21.6 9.6Z" fill="currentColor"/>
    </g>
    <path class="orient-aperture"/>
    <circle class="orient-sun" cx="20" cy="7" r="1.9"/>
  </svg>`;
  const needle = button.querySelector('.orient-needle');
  const aperture = button.querySelector('.orient-aperture');
  const annual = button.querySelector('.orient-annual');
  const daily = button.querySelector('.orient-daily');
  const sun = button.querySelector('.orient-sun');
  let last;
  return (v) => {
    if (v === last) return;
    const bearing = wrap(v.yaw, 360);
    if (v.date !== last?.date) {
      const start = Date.parse(`${v.date.slice(0, 4)}-01-01`);
      const year = new Date(start);
      year.setUTCFullYear(year.getUTCFullYear() + 1);
      annual.setAttribute('transform', `rotate(${(360 * (Date.parse(v.date) - start)) / (+year - start)} 20 20)`);
    }
    if (v.hour !== last?.hour) daily.setAttribute('transform', `rotate(${v.hour * 15} 20 20)`);
    if (v.yaw !== last?.yaw) needle.setAttribute('transform', `rotate(${-bearing} 20 20)`);
    if (v.pitch !== last?.pitch || v.fov !== last?.fov) {
      const y = 20 - (v.pitch * 7) / 90;
      const half = 1.5 + (v.fov * 8) / 360;
      aperture.setAttribute(
        'd',
        `M${20 - half} ${y + 3} L20 ${y - 5} L${20 + half} ${y + 3} Q20 ${y} ${20 - half} ${y + 3}Z`,
      );
    }
    if (
      v.yaw !== last?.yaw ||
      v.hour !== last?.hour ||
      v.date !== last?.date ||
      v.latitude !== last?.latitude ||
      v.sun !== last?.sun
    ) {
      const [azimuth, altitude] = body(v, 0);
      const angle = ((azimuth - bearing) * Math.PI) / 180;
      const radius = 13 - (Math.max(0, altitude) * 6) / 90;
      sun.setAttribute('cx', 20 + Math.sin(angle) * radius);
      sun.setAttribute('cy', 20 - Math.cos(angle) * radius);
      sun.toggleAttribute('data-below', altitude < 0);
    }
    last = v;
  };
}

function valueAt(view, axis) {
  if (axis === 'date') return Date.parse(view.date);
  if (axis === 'yaw') return wrap(view.yaw, 360);
  return view[axis];
}

function adjust(axis, view, delta) {
  const [, min, max, step, gain] = ranges[axis];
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
  return { [axis]: axis === 'yaw' ? wrap(value, max) : clamp(value, min, max) };
}

function bindScrub(ruler, current, getMode, update, getStrip, momentum) {
  let drag = null;
  let frame;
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
      const fov = gesture.strip.pull(gesture.view.fov, delta);
      if (fov !== current().fov) update({ fov });
    } else update(adjust(gesture.axis, gesture.view, delta));
  }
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
        (field >= windowField && field <= expansive) ||
        (field < windowField && view.fov < windowField) ||
        (field > expansive && view.fov > expansive)
      )
        update({ fov: field });
      else update({ fov: clamp(field, windowField, expansive) });
      return;
    }
    if (!momentum() || event.timeStamp - gesture.at > 80 || Math.abs(velocity) < 0.06 || Math.abs(delta) < 4) return;
    if (strip && (current().fov === windowField || current().fov === expansive)) return;
    const start = performance.now();
    // Short flicks stay local, even when the last pair of events arrives together.
    const travel = Math.sign(velocity) * Math.min(Math.abs(velocity) * 180, Math.abs(delta) * (strip ? 0.85 : 2));
    let expected = current();
    const coast = (now) => {
      if (current() !== expected || !ruler.clientWidth || !momentum()) return;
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
}

const icons = {
  yaw: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 7l-2.5 6.5L7 17l3-7Z',
  pitch: 'M3 12h18M12 2v7m-3-4 3-3 3 3M12 22v-7m-3 4 3 3 3-3',
  fov: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6M7 10h6m-3-3v6',
  hour: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2',
  date: 'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M7 14h1m3 0h1m3 0h1m-9 4h1m3 0h1',
  latitude: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M4 6q8 4 16 0M4 18q8-4 16 0',
  views: 'M2 6h5l2-3h6l2 3h5v14H2ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
};
const winds = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

// Locate the labels using the same pixels per unit as the drag gesture.
function labels(axis, v, width) {
  const [, min, max, , gain] = ranges[axis];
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
      const jan = new Date(start).getUTCMonth() === 0;
      add((start - value) / gain, '│');
      add(((start + next) / 2 - value) / gain, jan ? new Date(start).getUTCFullYear() : monthName.format(start), true);
    }
  } else {
    const interval = axis === 'yaw' ? 45 : axis === 'hour' ? 3 : 15;
    for (
      let k = Math.floor(value / interval) - Math.ceil((width * gain) / interval / 2) - 1;
      k <= Math.ceil((value + (width * gain) / 2) / interval) + 1;
      k++
    ) {
      const n = k * interval,
        x = (n - value) / gain;
      if (axis === 'yaw') add(x, winds[wrap(k, 8)], k % 2 === 0);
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
    const [name, min, max, step, gain] = ranges[axis];
    const value = valueAt(v, axis);
    const width = ruler.clientWidth;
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
    if (axis === 'hour') {
      const cycle = 24 / gain;
      ruler.style.backgroundSize = `${cycle}px 100%`;
      ruler.style.backgroundPosition = `calc(50% + ${cycle / 2 - offset}px) 0`;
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
  const feedback = el('moment-status');
  for (const view of views) selector.add(new Option(view.animation ? `▶ ${view.name}` : view.name, view.name));
  if (study) {
    const group = document.createElement('optgroup');
    group.label = 'Perspectives';
    for (const i of new Set([0, 2, 4, 11, ...study.views.keys()]))
      group.append(new Option(study.views[i].name, `view-${i}`));
    selector.append(group);
  }
  const savedGroup = document.createElement('optgroup');
  savedGroup.label = 'Moments';
  selector.append(savedGroup);
  const key = `arising.moments.${el('study').textContent}`;

  let chosen;
  let moments = [{ name: 'Opening', view: perspective(current()) }];
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
    for (const item of saved) {
      validate(item.view);
      if (typeof item.name === 'string') moments.push(item);
    }
  } catch (error) {
    message(`Saved moments unavailable: ${error.message}`, feedback);
  }
  for (const [index, moment] of moments.entries()) savedGroup.append(new Option(moment.name, index));
  selector.onchange = () => {
    message('', feedback);
    const named = views.find((item) => item.name === selector.value);
    choose(named);
    el('view-play').hidden = !named?.animation;
    if (named) {
      chosen = null;
      if (named.animation) return;
      if (named.observation) update(named.observation);
      else aimBody(named.follow, current(), update, aim);
      return;
    }
    if (selector.value.startsWith('view-')) {
      const { pan: yaw, tilt: pitch } = study.views[Number(selector.value.slice(5))];
      chosen = null;
      update({ yaw, pitch });
      return;
    }
    chosen = moments[Number(selector.value)].view;
    update(perspective(chosen));
  };
  el('save-moment').onclick = () => {
    const view = perspective(current());
    const name = `${calendar.format(Date.parse(view.date))} · ${clockText(view.hour)} · ${Math.round(wrap(view.yaw, 360))}°`;
    chosen = view;
    moments = [...moments, { name, view }];
    savedGroup.append(new Option(name, moments.length - 1, false, true));
    try {
      localStorage.setItem(key, JSON.stringify(moments.slice(1)));
      message('Moment saved', feedback);
    } catch (error) {
      message(`Moment held for this visit: ${error.message}`, feedback);
    }
  };
  return (view) => {
    const rate = el('rate').value;
    const animation = views.find((item) => item.animation === rate);
    el('view-play').hidden = !animation;
    if (animation) {
      selector.value = animation.name;
      return;
    }
    const same = (target) =>
      view.sun?.[0] === target.sun?.[0] &&
      view.sun?.[1] === target.sun?.[1] &&
      [...dimensions, 'lens'].every((axis) => view[axis] === target[axis]);
    if (chosen && same(chosen)) return;
    chosen = null;
    const named = views.find((item) =>
      item.observation
        ? Object.entries(item.observation).every(([k, v]) => view[k] === v)
        : !item.animation && item.follow === following(),
    );
    if (named) {
      selector.value = named.name;
      return;
    }
    const index = study?.views.findIndex((v) => v.pan === view.yaw && v.tilt === view.pitch) ?? -1;
    selector.value = index >= 0 ? `view-${index}` : same(moments[0].view) ? '0' : '';
  };
}

function axisGrid(selector, setMode) {
  const grid = el('axis-grid');
  const descriptions = {
    yaw: 'Look around',
    pitch: 'Look up or down',
    fov: 'Lens and distance',
    hour: 'Set the clock',
    date: 'Change the season',
    latitude: 'North or south',
    views: 'Switch scene or view',
  };
  function show(open) {
    grid.hidden = !open;
    selector.setAttribute('aria-expanded', String(open));
  }
  for (const axis of [...dimensions, 'views']) {
    const button = document.createElement('button');
    button.type = 'button';
    const icon = selector.querySelector('svg').cloneNode(true);
    icon.querySelector('path').setAttribute('d', icons[axis]);
    const name = document.createElement('strong');
    name.textContent = ranges[axis]?.[0] ?? 'Scene & view';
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
    selector.title = ranges[axis]?.[0] ?? 'Scene & view';
    selector.setAttribute('aria-label', `Choose axis · ${selector.title}`);
  };
}

export function eyeControls(change, cancel, unpin, current, stop, momentum, sceneViews) {
  const panel = el('orient');
  const syncAstrolabe = astrolabe(el('orient-toggle'));
  const update = (patch) => {
    stop();
    change(patch);
  };
  const selector = el('orient-dimension');

  const playback = panel.querySelector('.orient-playback');
  const views = panel.querySelector('.orient-views');
  const lenses = panel.querySelector('.lens-picker');
  const rate = el('rate');
  rate.setAttribute('aria-label', 'Playback rate');
  playback.append(el('coast-play'), rate, el('orbit'));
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
  const setMode = (axis) => {
    selector.value = axis;
    icon.setAttribute('d', icons[axis]);
    highlight(axis);
    el('moment-status').hidden = axis !== 'views';
    ruler.dataset.axis = axis;
    ruler.hidden = !(axis in ranges);
    playback.hidden = axis !== 'hour';
    views.hidden = axis !== 'views';
    lenses.hidden = axis !== 'fov';
    sync(current());
  };
  function sync(v) {
    syncAstrolabe(v);
    if (panel.hidden) return;
    const axis = selector.value;
    if (axis === 'fov') {
      lens.value = v.lens;
      lens.title = lens.selectedOptions[0].textContent;
    }
    if (axis === 'views') syncViews(v);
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
        fov: clamp(value, start > windowField ? windowField : 0.1, start < expansive ? expansive : fieldLimit()),
      });
    } else update({ [axis]: value });
  };
  panel.addEventListener('pointerdown', () => {
    cancel();
    unpin();
  });
  new ResizeObserver(() => {
    if (!panel.hidden) sync(current());
  }).observe(panel);
  const highlight = axisGrid(selector, setMode);
  bindScrub(ruler, current, () => selector.value, update, getStrip, momentum);
  setMode('yaw');
  return sync;
}
