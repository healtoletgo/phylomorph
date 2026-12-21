import { body, moment as perspective } from './clock.js';
import { comfortable, maxField, zoom } from './lens.js';
import { validate } from './validation.js';

const el = (id) => document.getElementById(id);
const wrap = (value, period) => ((value % period) + period) % period;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const day = 86400000;
const firstDay = Date.parse('1000-01-01');
const lastDay = Date.parse('9999-12-31');
const calendar = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const ranges = {
  yaw: ['Heading', 0, 360, 0.1, 1],
  pitch: ['Tilt', -89, 89, 0.1, 0.5],
  fov: ['Zoom', 0.1, 360, 0.1, 0.006],
  hour: ['Time', 0, 24, 1 / 60, 1 / 12],
  date: ['Date', firstDay, lastDay, day, day / 4],
  latitude: ['Latitude', -90, 90, 0.1, 0.5],
};
const dimensions = Object.keys(ranges);
const presets = [
  ['Window', 'perspective', matchMedia('(pointer: coarse)').matches ? 23 : 32],
  ['Comfortable', 'perspective', comfortable],
  ['Expansive', 'perspective', 90],
  ['Landfall', 'perspective', 50],
  ['Quiet', 'stereographic', 60],
  ['Natural', 'stereographic', 78],
  ['Glide', 'equidistant', 78],
  ['Canvas', 'canvas', 78],
  ['Panorama', 'canvas', 110],
  ['Wide', 'equidistant', 96],
  ['Surround', 'stereographic', 110],
];

function clockText(hour) {
  const minutes = Math.floor(wrap(hour, 24) * 60 + 1e-7) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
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

function adjust(axis, view, delta, limit) {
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
  const next = axis === 'fov' ? zoom(view, Math.exp(-delta * gain)) : valueAt(view, axis) + delta * gain;
  const value = Math.round(next / step) * step;
  if (axis === 'date') return { date: new Date(clamp(value, min, max)).toISOString().slice(0, 10) };
  return { [axis]: axis === 'yaw' ? wrap(value, max) : clamp(value, min, axis === 'fov' ? limit : max) };
}

function bindScrub(ruler, current, getMode, setMode, update, fieldLimit) {
  let drag;
  ruler.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, view: current() };
    ruler.setPointerCapture(event.pointerId);
  });
  ruler.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    const travelX = event.clientX - (drag.lastX ?? drag.x);
    const travelY = event.clientY - (drag.lastY ?? drag.y);
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    const mode = getMode();
    if (Math.abs(y) > 26 && Math.abs(travelY) > Math.abs(travelX)) {
      const next = wrap(dimensions.indexOf(mode) + Math.sign(y), dimensions.length);
      setMode(dimensions[next]);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, view: current() };
    } else if (Math.abs(x) >= 1 && Math.abs(travelX) >= Math.abs(travelY)) {
      update(adjust(mode, drag.view, -x, fieldLimit()));
    }
  });
  ruler.addEventListener('lostpointercapture', (event) => {
    if (drag?.id === event.pointerId) drag = null;
  });
}

function viewControls(slot, current, update) {
  const mountain = el('mountain-view');
  const selector = slot.querySelector('select');
  if (!mountain.hidden) slot.prepend(mountain);
  const key = `arising.moments.${el('study').textContent}`;
  const feedback = slot.querySelector('output');
  let chosen;
  let moments = [{ name: 'Opening', view: perspective(current()) }];
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
    for (const item of saved) {
      validate(item.view);
      if (typeof item.name === 'string') moments.push(item);
    }
  } catch (error) {
    feedback.value = `Saved moments unavailable: ${error.message}`;
  }
  for (const [index, moment] of moments.entries()) selector.add(new Option(moment.name, index));
  selector.onchange = () => {
    chosen = moments[Number(selector.value)].view;
    update(perspective(chosen));
  };
  slot.querySelector('button').onclick = () => {
    const view = perspective(current());
    const name = `${calendar.format(Date.parse(view.date))} · ${clockText(view.hour)} · ${Math.round(wrap(view.yaw, 360))}°`;
    chosen = view;
    moments = [...moments, { name, view }];
    selector.add(new Option(name, moments.length - 1, false, true));
    try {
      localStorage.setItem(key, JSON.stringify(moments.slice(1)));
      feedback.value = 'Moment saved';
    } catch (error) {
      feedback.value = `Moment held for this visit: ${error.message}`;
    }
  };
  return (view) => {
    if (chosen && [...dimensions, 'lens'].some((axis) => view[axis] !== chosen[axis])) {
      selector.selectedIndex = 0;
      chosen = null;
    }
  };
}

function lensControls(slot, update) {
  const projection = el('lens');
  const menu = el('lens-preset');
  slot.append(projection, menu);
  for (const [name, , angle] of presets) menu.add(new Option(`${name} · ${angle}°`, name));
  menu.onchange = () => {
    const [, lens, fov] = presets.find(([name]) => name === menu.value);
    update({ lens, fov });
  };
  projection.onchange = () => update({ lens: projection.value });
  return (v) => {
    projection.value = v.lens;
    menu.value = presets.find(([, lens, angle]) => lens === v.lens && v.fov === angle)?.[0] ?? '';
  };
}

export function eyeControls(change, cancel, unpin, current, stop) {
  const panel = el('orient');
  const syncAstrolabe = astrolabe(el('orient-toggle'));
  const update = (patch) => {
    stop();
    change(patch);
  };
  const close = el('orient-close');
  const selector = el('orient-dimension');
  for (const axis of dimensions) selector.add(new Option(ranges[axis][0], axis), selector.length - 2);
  const main = panel.querySelector('.orient-main');
  main.append(close);
  const playback = panel.querySelector('.orient-playback');
  const views = panel.querySelector('.orient-views');
  const lenses = panel.querySelector('.orient-lenses');
  const date = el('date');
  date.setAttribute('aria-label', 'Calendar date');
  main.insertBefore(date, close);
  const rate = el('rate');
  rate.setAttribute('aria-label', 'Playback rate');
  playback.append(el('coast-play'), rate, el('aim'));
  const syncViews = viewControls(views, current, update);
  const syncLens = lensControls(lenses, update);
  const ruler = panel.querySelector('.orient-ruler');
  const ticks = ruler.firstElementChild;
  const numeric = el('orient-value');
  const precision = numeric.parentElement;
  const time = el('orient-time');
  const canvas = document.querySelector('canvas');
  const fieldLimit = () => maxField(current().lens, canvas.clientWidth, canvas.clientHeight);
  const setMode = (axis) => {
    selector.value = axis;
    const range = ranges[axis];
    if (range) {
      const [name, min, max, step] = range;
      numeric.setAttribute('aria-label', name === 'Zoom' ? 'Field of view in degrees' : `${name} in degrees`);
      numeric.min = min;
      numeric.max = axis === 'fov' ? fieldLimit() : max;
      numeric.step = step;
    }
    ruler.dataset.axis = axis;
    ruler.hidden = !range;
    precision.hidden = !range || axis === 'date' || axis === 'hour';
    time.hidden = playback.hidden = axis !== 'hour';
    date.hidden = axis !== 'date';
    views.hidden = axis !== 'views';
    lenses.hidden = axis !== 'lens';
    sync(current());
  };
  function sync(v) {
    syncAstrolabe(v);
    if (panel.hidden) return;
    const axis = selector.value;
    if (axis === 'lens') syncLens(v);
    if (axis === 'views') syncViews(v);
    if (!(axis in ranges)) return;
    const value = valueAt(v, axis);
    ticks.style.transform = `translateX(${-wrap(value / ranges[axis][4], 44)}px)`;
    if (axis === 'fov') numeric.max = fieldLimit();
    if (document.activeElement !== numeric) numeric.value = Number(value.toFixed(1));
    if (document.activeElement !== time) time.value = clockText(v.hour);
  }
  numeric.onchange = () => {
    const axis = selector.value;
    if (numeric.validity.valid && Number.isFinite(numeric.valueAsNumber))
      update({ [axis]: axis === 'yaw' ? wrap(numeric.valueAsNumber, 360) : numeric.valueAsNumber });
    numeric.value = Number(valueAt(current(), axis).toFixed(1));
  };
  time.onchange = () => {
    if (time.value) {
      const [hour, minute] = time.value.split(':').map(Number);
      update({ hour: hour + minute / 60 });
    }
    time.value = clockText(current().hour);
  };
  panel.addEventListener('pointerdown', () => {
    cancel();
    unpin();
  });
  new MutationObserver(() => {
    if (!panel.hidden) sync(current());
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  selector.onchange = () => setMode(selector.value);
  bindScrub(ruler, current, () => selector.value, setMode, update, fieldLimit);
  setMode('yaw');
  return sync;
}
