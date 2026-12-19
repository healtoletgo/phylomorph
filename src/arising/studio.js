import { createScene, DISC_CAPACITY } from './forms.js';

const el = (id) => document.getElementById(id);
const colours = [
  ['Ivory', [1, 0.84, 0.59]],
  ['Ice', [0.58, 0.76, 1]],
  ['Rose', [1, 0.42, 0.44]],
  ['Lilac', [0.68, 0.45, 1]],
  ['Jade', [0.29, 1, 0.77]],
];
const field = (id, key, value) => ({ set: `${id}.${key}`, value });
const angles = (id, [bearing, elevation]) => [
  field(id, 'bearing', { deg: bearing }),
  // Keep a dragged moon reachable when the horizon hides its lower half.
  field(id, 'elevation', { deg: Math.max(0, elevation) }),
];

export function addMoon(parts, yaw) {
  const used = new Set(parts.map((p) => p.id));
  let index = 0;
  while (used.has(`moon-${String.fromCharCode(97 + index)}`)) index++;
  const add = `moon-${String.fromCharCode(97 + index)}`;
  const n = parts.length;
  const [x, y] = [
    [0, 23],
    [6, 17],
    [2, 28],
    [-9, 13],
    [10, 26],
    [-2, 10],
    [9, 8],
    [-10, 29],
  ][n];
  const inputs = {
    bearing: { deg: yaw + x },
    elevation: { deg: y },
    radius: { deg: n === 1 ? 2.7 : 2.1 },
    light: { ref: n ? `${parts[0].id}.direction` : 'sun.direction' },
  };
  return [{ add, form: 'Moon', inputs }, field(add, 'tint', colours[n % colours.length][1])];
}
function drawer(scene, apply, example) {
  const text = el('patch');
  function refresh() {
    text.value = JSON.stringify({ base: scene.current.revision, ops: example() }, null, 2);
    text.removeAttribute('aria-invalid');
    el('issue').textContent = '';
  }
  el('fresh').onclick = refresh;
  el('apply').onclick = () => {
    try {
      const patch = JSON.parse(text.value);
      apply(patch);
      refresh();
      el('json').click();
    } catch (error) {
      const path = error.pointer ?? '/';
      el('issue').textContent = error.message.startsWith(path) ? error.message : `${path} · ${error.message}`;
      text.setAttribute('aria-invalid', 'true');
      // Locate the offending member even when several operations edit the same input.
      const [, , op, ...keys] = path.split('/');
      const key = keys.at(-1) ?? 'base';
      const tokens = [...text.value.matchAll(/"(?:[^"\\]|\\.)*"\s*:|[{}[\]]/g)];
      let depth = 0,
        index = -1,
        start = 0,
        end = text.value.length;
      for (const token of tokens) {
        const t = token[0];
        if (t === '{' || t === '[') {
          if (depth === 2 && t === '{') index++;
          depth++;
        } else if (t === '}' || t === ']') depth--;
        else if ((op === undefined || index === Number(op)) && t.startsWith(`"${key}"`)) {
          start = token.index;
          end = text.value.indexOf('\n', start);
          if (end < 0) end = text.value.length;
          break;
        }
      }
      text.focus();
      text.setSelectionRange(start, end);
      // On mobile the keyboard may still be opening when selection changes.
      requestAnimationFrame(() => {
        const before = text.value.slice(0, start);
        const columns = Math.max(1, Math.floor((text.clientWidth - 20) / 9.65));
        const lines = before.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / columns)), 0);
        text.scrollTop = lines * 21 - text.clientHeight / 2;
      });
    }
  };
  return refresh;
}
function controls(scene, modify, select) {
  const which = el('which'),
    radius = el('size'),
    light = el('light');
  which.onchange = () => select(which.value);
  let slide;
  radius.onpointerdown = () => {
    slide = Symbol();
  };
  radius.onchange = () => {
    slide = undefined;
  };
  radius.oninput = () => modify('radius', { deg: Number(radius.value) }, slide);
  light.onchange = () => modify('light', { ref: light.value });
  for (const [name, rgb] of colours) {
    const button = document.createElement('button');
    button.type = 'button';
    button.title = name;
    button.setAttribute('aria-label', name);
    button.style.backgroundColor = `rgb(${rgb.map((c) => Math.round(255 * Math.sqrt(c))).join(' ')})`;
    button.onclick = () => modify('tint', rgb);
    el('tints').append(button);
  }
  return (part) => {
    if (!part) return;
    const { parts } = scene.current;
    const { inputs, id } = part;
    which.replaceChildren(...parts.map((p) => new Option(p.label, p.id)));
    which.value = id;
    radius.max = Math.max(10, inputs.radius.deg);
    radius.value = inputs.radius.deg;
    el('degrees').textContent = `${inputs.radius.deg.toFixed(1)}°`;
    const options = [new Option('Sun', 'sun.direction')];
    for (const p of parts) {
      if (p.id === id) continue;
      options.push(
        new Option(`Link to ${p.label}’s light`, `${p.id}.light`),
        new Option(`From ${p.label}`, `${p.id}.direction`),
      );
    }
    light.replaceChildren(...options);
    if (inputs.light.ref === 'self.direction' || inputs.light.ref === `${id}.direction`) {
      light.add(new Option('Own direction', inputs.light.ref));
    }
    light.value = inputs.light.ref;
    for (const [i, b] of [...el('tints').children].entries())
      b.setAttribute('aria-pressed', String(colours[i][1].every((n, j) => n === inputs.tint[j])));
  };
}

export function pack(scene) {
  const resolved = scene.resolve();
  return resolved.flatMap(({ inputs: m }) => [
    m.bearing.deg,
    m.elevation.deg,
    m.radius.deg,
    ...m.tint,
    resolved.findIndex((p) => m.light.ref === `${p.id}.direction`),
  ]);
}
export function studio(sky, canvas, queue, view) {
  const scene = createScene();
  let selected, mode, records, uploaded;
  const parts = () => scene.current.parts;
  const part = () => parts().find((p) => p.id === selected);
  const add = () => addMoon(parts(), view().yaw % 360);
  function mark() {
    const marker = el('chosen');
    if (mode !== 'edit' || !part()) {
      marker.hidden = true;
      return;
    }
    const [x, y] = sky.project(direction(selected));
    marker.hidden = !(x >= 0 && x <= canvas.width && y >= 0 && y <= canvas.height);
    if (marker.hidden) return;
    const scale = canvas.clientHeight / canvas.height;
    marker.style.left = `${x * scale}px`;
    marker.style.top = `${y * scale}px`;
    marker.style.width = `${2 * sky.radiusPixels(part().inputs.radius.deg) * scale + 38}px`;
  }
  function show(next) {
    mode = next;
    el('edit').hidden = mode !== 'edit' || !part();
    el('drawer').hidden = mode !== 'json';
    el('json').setAttribute('aria-expanded', String(mode === 'json'));
    el('tip').hidden = !!mode;
    mark();
    el('issue').textContent = '';
  }
  function select(id) {
    selected = id;
    show('edit');
    render(part());
  }
  function sync() {
    el('undo').disabled = !scene.canUndo;
    el('add').disabled = parts().length >= DISC_CAPACITY;
    el('tip').textContent = parts().length ? 'Drag a moon or tap it to edit' : 'Add a moon to begin';
    el('issue').textContent = '';
    if (!part() && mode === 'edit') show(null);
    if (mode === 'edit') render(part());
    const next = pack(scene);
    if (!records || records.length !== next.length || next.some((n, i) => records[i] !== n)) {
      records = next;
      queue();
    }
  }
  function apply(patch, key) {
    const result = scene.apply(patch, key);
    sync();
    return result;
  }
  function change(ops, key) {
    try {
      return apply({ base: scene.current.revision, ops }, key);
    } catch (error) {
      if (mode === 'edit') render(part());
      el('issue').textContent = error.message;
      return null;
    }
  }
  const render = controls(scene, (key, value, group) => change([field(selected, key, value)], group), select);
  const example = drawer(scene, apply, () =>
    parts().length < DISC_CAPACITY ? add() : [field(parts()[0].id, 'radius', { deg: 4 })],
  );
  el('json').onclick = () => {
    if (mode === 'json') show(null);
    else {
      show('json');
      example();
    }
  };
  el('add').onclick = () => {
    const ops = add();
    if (change(ops)) select(ops[0].add);
  };
  el('remove').onclick = () => change([{ remove: selected }]);
  el('done').onclick = () => show(null);
  function undo() {
    const result = scene.undo();
    sync();
    return result;
  }
  el('undo').onclick = undo;
  el('studio').hidden = false;
  sync();
  function direction(id) {
    const item = parts().find((p) => p.id === id);
    if (!item) throw new Error(`Unknown part ${id}`);
    return sky.bearing(item.inputs.bearing.deg, item.inputs.elevation.deg);
  }
  function hit(x, y) {
    let best,
      nearest = Infinity;
    for (const p of parts().toReversed()) {
      if (p.inputs.elevation.deg + p.inputs.radius.deg <= 0) continue;
      const [cx, cy] = sky.project(direction(p.id));
      const distance = Math.hypot(x - cx, y - cy);
      if (distance <= sky.radiusPixels(p.inputs.radius.deg)) return { id: p.id, cx, cy };
      if (distance < nearest && distance < (28 * canvas.height) / canvas.clientHeight) {
        best = { id: p.id, cx, cy };
        nearest = distance;
      }
    }
    return best;
  }
  return {
    api: {
      get current() {
        return scene.current;
      },
      apply,
      undo,
      direction,
    },
    hit,
    mark,
    select,
    upload() {
      if (uploaded === records) return;
      if (!sky.records(new Float32Array(records))) throw new Error('The renderer rejected the moon records.');
      uploaded = records;
    },
    move({ id, cx, cy }, dx, dy, key) {
      const x = Math.min(canvas.width, Math.max(0, cx + dx)),
        y = Math.min(canvas.height, Math.max(0, cy + dy));
      if (mode === 'edit') selected = id;
      change(angles(id, sky.angles(x, y)), key);
    },
    dismiss() {
      show(null);
    },
    reset() {
      scene.reset();
      selected = null;
      show(null);
      sync();
    },
  };
}
