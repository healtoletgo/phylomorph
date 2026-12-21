import { body, moment as perspective } from './clock.js';
import { comfortable, focal, maxField, zoom } from './lens.js';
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
  pitch: ['Tilt', -89, 89, 0.1, 0.25],
  fov: ['Zoom', 0.1, 360, 0.1, 0.006],
  hour: ['Time', 0, 24, 1 / 60, 1 / 20],
  date: ['Date', firstDay, lastDay, day, day / 4],
  latitude: ['Latitude', -90, 90, 0.1, 0.25],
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

function bindScrub(ruler, current, getMode, update, fieldLimit) {
  let drag;
  ruler.addEventListener('pointerdown', (event) => {
    if (drag || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, view: current(), axis: getMode(), delta: 0 };
    ruler.setPointerCapture(event.pointerId);
  });
  ruler.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId || drag.axis !== getMode()) return;
    const delta = drag.x - event.clientX;
    if (delta !== drag.delta) {
      drag.delta = delta;
      update(adjust(drag.axis, drag.view, delta, fieldLimit()));
    }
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
  lens: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM8 2.9 14 8h7M3 8l4 8h10l4-8M7 16l5-8M17 16l-5-8M7 16l-1 4M17 16l1 4',
};
const winds = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const monthName = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });

// Locate the labels using the same pixels per unit as the drag gesture.
function labels(axis, v, width, limit) {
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
  } else if (axis === 'fov') {
    const scale = focal({ ...v, fov: Math.max(v.fov, 0.1) }, 1, 1) / focal({ ...v, fov: comfortable }, 1, 1);
    for (let k = -20; k <= 22; k++) {
      const ratio = 2 ** (k / 2);
      const x = Math.log(scale / ratio) / gain;
      if (zoom(v, ratio / scale) <= limit) add(x, `${Number(ratio.toPrecision(2))}×`, k % 2 === 0);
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
function scaleStrip(ruler) {
  const track = ruler.firstElementChild;
  const input = ruler.querySelector('input');
  let last = '';
  let origin = 0;
  return (axis, v, limit) => {
    const [name, min, max, step, gain] = ranges[axis];
    const value = valueAt(v, axis);
    const width = ruler.clientWidth;
    const offset = axis === 'fov' ? -Math.log(focal({ ...v, fov: Math.max(v.fov, 0.1) }, 1, 1)) / gain : value / gain;
    const key = [axis, width, v.lens, limit, Math.floor(offset / 60)].join('/');
    if (last !== key) {
      last = key;
      origin = offset;
      input.setAttribute('aria-label', name);
      input.min = min;
      input.max = axis === 'fov' ? limit : max;
      input.step = step;
      track.replaceChildren(
        ...labels(axis, v, width, limit).map(({ x, text, strong }) => {
          const label = document.createElement(strong ? 'strong' : 'span');
          label.style.left = `${x}px`;
          label.textContent = text;
          return label;
        }),
      );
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
  const selector = el('orient-dimension');
  for (const axis of dimensions) selector.add(new Option(ranges[axis][0], axis), selector.length - 2);
  const playback = panel.querySelector('.orient-playback');
  const views = panel.querySelector('.orient-views');
  const lenses = panel.querySelector('.orient-lenses');
  const rate = el('rate');
  rate.setAttribute('aria-label', 'Playback rate');
  playback.append(el('coast-play'), rate, el('aim'));
  const syncViews = viewControls(views, current, update);
  const syncLens = lensControls(lenses, update);
  const ruler = panel.querySelector('.orient-ruler');
  const drawScale = scaleStrip(ruler);
  const input = ruler.querySelector('input');
  const icon = panel.querySelector('.axis-picker path');
  const canvas = document.querySelector('canvas');
  const fieldLimit = () => maxField(current().lens, canvas.clientWidth, canvas.clientHeight);
  const setMode = (axis) => {
    selector.value = axis;
    icon.setAttribute('d', icons[axis]);
    selector.title = selector.selectedOptions[0].textContent;
    ruler.dataset.axis = axis;
    ruler.hidden = !(axis in ranges);
    playback.hidden = axis !== 'hour';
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
    drawScale(axis, v, fieldLimit());
  }
  input.oninput = () => {
    const axis = selector.value;
    const value = input.valueAsNumber;
    if (axis === 'date') update({ date: new Date(value).toISOString().slice(0, 10) });
    else if (axis === 'hour') update(adjust(axis, current(), (value - current().hour) / ranges.hour[4], fieldLimit()));
    else update({ [axis]: value });
  };
  panel.addEventListener('pointerdown', () => {
    cancel();
    unpin();
  });
  new ResizeObserver(() => {
    if (!panel.hidden) sync(current());
  }).observe(panel);
  selector.onchange = () => setMode(selector.value);
  bindScrub(ruler, current, () => selector.value, update, fieldLimit);
  setMode('yaw');
  return sync;
}
