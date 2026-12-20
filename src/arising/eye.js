const presets = [
  ['Landfall', 'perspective', 50],
  ['Quiet', 'stereographic', 60],
  ['Natural', 'stereographic', 78],
  ['Glide', 'equidistant', 78],
  ['Canvas', 'canvas', 78],
  ['Panorama', 'canvas', 110],
  ['Wide', 'equidistant', 96],
  ['Expansive', 'stereographic', 110],
];
const el = (id) => document.getElementById(id);
export function eyeControls(change, cancel, unpin) {
  document.body.classList.add('eye');
  const panel = el('headland');
  panel.setAttribute('aria-label', 'Lens and time');
  panel.addEventListener('pointerdown', cancel);
  el('coast-options').prepend(el('mountain-tools'));
  el('coast-settings').setAttribute('aria-label', 'Views, benchmark and mountain settings');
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
  field.oninput = () => change({ fov: Number(field.value) });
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
    if (previous.date !== v.date) stamp.textContent = `${date.format(Date.parse(v.date))} · 40°N`;
    if (previous.fov === v.fov && previous.lens === v.lens) return;
    select.value = v.lens;
    field.value = v.fov;
    field.nextElementSibling.value = `${Number(v.fov.toFixed(1))}°`;
    menu.value = presets.find(([, lens, angle]) => lens === v.lens && v.fov === angle)?.[0] ?? '';
  };
}
