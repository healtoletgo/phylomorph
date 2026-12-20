import { comfortable, maxField } from './lens.js';

const windowAngle = matchMedia('(pointer: coarse)').matches ? 23 : 32;
const stops = [0, windowAngle, comfortable, 90];
const presets = [
  ['Window', 'perspective', windowAngle],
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
const el = (id) => document.getElementById(id);
// Reserve most of the thumb travel for everyday angles. The last
// interval reaches the current lens limit without crowding the labels.
const ticks = [0, 150, 480, 810, 1000];
function mapScale(value, from, to) {
  const i = from.findIndex((n, index) => index > 0 && n >= value);
  if (i < 0) return to.at(-1);
  return to[i - 1] + ((to[i] - to[i - 1]) * (value - from[i - 1])) / (from[i] - from[i - 1]);
}
export function eyeControls(change, cancel, unpin) {
  document.body.classList.add('eye');
  const panel = el('headland');
  panel.setAttribute('aria-label', 'Lens and time');
  panel.addEventListener('pointerdown', cancel);
  el('coast-options').prepend(el('mountain-tools'));
  el('coast-settings').setAttribute('aria-label', 'Scene, time and benchmark');
  el('coast-hour').min = 0;
  el('coast-hour').max = 1439;
  document.querySelectorAll('.coast-ticks span').forEach((item, i) => {
    item.textContent = ['0:00', '12:00', '24:00'][i];
  });
  el('lens-tools').hidden = false;
  const select = el('lens'),
    field = el('field-angle'),
    menu = el('lens-preset');
  for (const [name, , angle] of presets) menu.add(new Option(`${name} · ${angle}°`, name));
  menu.onchange = () => {
    const [, lens, fov] = presets.find(([name]) => name === menu.value);
    change({ lens, fov });
  };
  select.onchange = () => change({ lens: select.value });
  const canvas = document.querySelector('canvas');
  let scale = [];
  const marks = Array.from(el('field-marks').children);
  marks.forEach((button, i) => {
    const fov = stops[i + 1];
    button.style.left = `${ticks[i + 1] / 10}%`;
    button.title = `${button.textContent} · ${fov}°`;
    button.onclick = () => change({ fov });
  });
  field.oninput = () => change({ fov: Math.round(mapScale(Number(field.value), ticks, scale) * 10) / 10 });
  const hide = el('unclutter');
  hide.hidden = false;
  hide.onclick = () => {
    unpin();
    panel.hidden = !panel.hidden;
    hide.setAttribute('aria-expanded', String(!panel.hidden));
    hide.setAttribute('aria-label', panel.hidden ? 'Show controls' : 'Hide controls');
    document.body.classList.toggle('quiet', panel.hidden);
  };
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const stamp = document.querySelector('.coast-face span');
  let last = {};
  return (v) => {
    const previous = last;
    last = v;
    if (previous.date !== v.date || previous.latitude !== v.latitude)
      stamp.textContent = `${date.format(Date.parse(v.date))} · ${Math.abs(v.latitude)}°${v.latitude < 0 ? 'S' : 'N'}`;
    const limit = maxField(v.lens, canvas.clientWidth, canvas.clientHeight);
    if (previous.fov === v.fov && previous.lens === v.lens && scale.at(-1) === limit) return;
    scale = [...stops, limit];
    select.value = v.lens;
    field.value = mapScale(v.fov, scale, ticks);
    const value = Number(v.fov.toFixed(1));
    field.setAttribute('aria-valuetext', `${value} degrees of ${limit}`);
    el('field-value').value = `${value}° / ${limit}°`;
    marks.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(stops[i + 1] === value));
    });
    menu.value = presets.find(([, lens, angle]) => lens === v.lens && v.fov === angle)?.[0] ?? '';
  };
}
