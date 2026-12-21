import { createScene, DISC_CAPACITY } from './forms.js';
import { project, direction as ray } from './lens.js';
import { message } from './messages.js';

const el = (id) => document.getElementById(id);
const RAD = Math.PI / 180;
const anglesOf = ([east, up, north]) => [Math.atan2(east, north) / RAD, Math.atan2(up, Math.hypot(east, north)) / RAD];
const separation = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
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
function drawer(scene, apply, example, close) {
  const text = el('patch');
  const done = document.createElement('button');
  done.type = 'button';
  done.textContent = 'Done';
  done.onclick = close;
  el('apply').after(done);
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
      close();
    } catch (error) {
      if (!(error instanceof SyntaxError) && typeof error.pointer !== 'string') throw error;
      const path = error.pointer ?? '/';
      message(error.message.startsWith(path) ? error.message : `${path} · ${error.message}`, el('issue'));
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
function listParts(parts, select) {
  const list = el('parts');
  if (!parts.some((p) => p.id === el('subject').textContent)) el('edit-subject').hidden = true;
  if (list.children.length !== parts.length || parts.some(({ id }, i) => list.children[i].textContent !== id)) {
    list.replaceChildren(
      ...parts.map(({ id }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = id;
        button.onclick = () => select(id);
        return button;
      }),
    );
  }
}
export function studio(model, canvas, queue, view, initialParts) {
  const scene = createScene(initialParts);
  let selected, mode, records, uploaded;
  const parts = () => scene.current.parts;
  const part = () => parts().find((p) => p.id === selected);
  const cast = (x, y) => ray(view(), x, y, canvas.width, canvas.height);
  const locate = (vector) => project(view(), vector, canvas.width, canvas.height);
  const add = () => {
    const ops = addMoon(parts(), 0);
    const { bearing, elevation } = ops[0].inputs;
    const [az, alt] = anglesOf(
      cast(canvas.width * (0.5 + bearing.deg / 72), canvas.height * (0.5 - elevation.deg / 100)),
    );
    Object.assign(ops[0].inputs, { bearing: { deg: az }, elevation: { deg: Math.max(0, alt) } });
    return ops;
  };
  function mark() {
    const marker = el('chosen');
    const p = part();
    const at = mode === 'edit' && p && locate(direction(selected));
    const [x, y] = at || [-1, -1];
    marker.hidden = !(canvas.width && canvas.height && x >= 0 && x <= canvas.width && y >= 0 && y <= canvas.height);
    if (marker.hidden) return;
    const box = canvas.getBoundingClientRect();
    const scale = box.width / canvas.width;
    const radiansPerPixel = separation(cast(x, y), cast(x + 1, y));
    const diameter = (2 * p.inputs.radius.deg * RAD * scale) / radiansPerPixel;
    marker.style.left = `${box.left + x * scale}px`;
    marker.style.top = `${box.top + (y * box.height) / canvas.height}px`;
    marker.style.width = `${Math.min(box.width, diameter + 38)}px`;
  }
  function show(next) {
    mode = next;
    el('edit').hidden = mode !== 'edit' || !part();
    el('drawer').hidden = mode !== 'json';
    el('json').setAttribute('aria-expanded', String(mode === 'json'));
    el('tip').hidden = !!mode || !parts().length;
    mark();
    el('issue').textContent = '';
    if (mode) editor.onOpen?.();
  }
  function select(id) {
    if (!parts().some((p) => p.id === id))
      throw new Error(`Moon "${id}" is no longer in the scene. Choose a current moon in Forms and parts.`);
    selected = id;
    el('parts').closest('details').open = true;
    show('edit');
    render(part());
  }
  function sync() {
    listParts(parts(), select);
    el('undo').disabled = !scene.canUndo;
    el('forms-toggle').classList.toggle('edited', scene.canUndo);
    el('add').disabled = parts().length >= DISC_CAPACITY;
    el('tip').hidden = !!mode || !parts().length;
    el('tip').textContent = 'Drag a moon in the sky or choose one above to edit.';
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
      if (typeof error.pointer !== 'string') throw error;
      if (mode === 'edit') render(part());
      message(`${error.pointer} · ${error.message}`, el('issue'));
      return null;
    }
  }
  const render = controls(scene, (key, value, group) => change([field(selected, key, value)], group), select);
  const example = drawer(
    scene,
    apply,
    () => (parts().length < DISC_CAPACITY ? add() : [field(parts()[0].id, 'radius', { deg: 4 })]),
    () => show(null),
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
  function direction(id) {
    const item = parts().find((p) => p.id === id);
    if (!item) throw new Error(`Unknown part ${id}`);
    const az = item.inputs.bearing.deg * RAD;
    const alt = item.inputs.elevation.deg * RAD;
    return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  }
  function hit(x, y) {
    if (!view().fov) return;
    const target = cast(x, y);
    let best,
      nearest = Infinity;
    for (const p of parts().toReversed()) {
      if (p.inputs.elevation.deg + p.inputs.radius.deg <= 0) continue;
      const vector = direction(p.id);
      const at = locate(vector);
      if (!at) continue;
      const [cx, cy] = at;
      const distance = Math.hypot(x - cx, y - cy);
      if (target[1] >= 0 && separation(target, vector) <= 2 * Math.sin((p.inputs.radius.deg * RAD) / 2))
        return { id: p.id, cx, cy };
      if (distance < nearest && distance < (28 * canvas.height) / canvas.clientHeight) {
        best = { id: p.id, cx, cy };
        nearest = distance;
      }
    }
    return best;
  }
  const editor = {
    api: {
      get current() {
        return scene.current;
      },
      apply,
      undo,
      direction,
    },
    hit,
    focusPart(id) {
      if (mode !== 'edit') return;
      if (parts().some((p) => p.id === id)) {
        selected = id;
        render(part());
        mark();
      } else show(null);
    },
    mark,
    select,
    upload() {
      if (uploaded === records) return;
      if (!model.records(new Float32Array(records))) throw new Error('The renderer rejected the moon records.');
      uploaded = records;
    },
    move({ id, cx, cy }, dx, dy, key) {
      const x = Math.min(canvas.width, Math.max(0, cx + dx)),
        y = Math.min(canvas.height, Math.max(0, cy + dy));
      if (mode === 'edit') selected = id;
      change(angles(id, anglesOf(cast(x, y))), key);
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
  el('studio').hidden = false;
  sync();
  return editor;
}
