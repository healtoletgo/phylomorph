// @ts-check
import { advance, angles, body, keys, moment } from './clock.js';
import { eyeControls } from './eye.js';
import { el, instruments } from './instruments.js';
import { boundedPitch, direction, maxField } from './lens.js';
import { navigate } from './navigation.js';
import { studio } from './studio.js';
import { thoughts } from './thoughts.js';
import { validate, validatePatch } from './validation.js';

/** @param {HTMLInputElement} input */
function output(input) {
  const result = input.nextElementSibling;
  if (!(result instanceof HTMLOutputElement)) throw new Error(`Missing output for ${input.id}`);
  return result;
}
function syncControls(view) {
  for (const id of /** @type {const} */ (['ridge', 'haze'])) {
    if (!(id in view)) continue;
    const input = el(`coast-${id}`);
    input.valueAsNumber = view[id];
    output(input).value = `${view[id].toFixed(2)}×`;
  }
}

function showSample(canvas, scene, x, y, change) {
  const mountains = !!scene.study;
  const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(x)));
  const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(y)));
  const { owner, distance, rgb, transmission, height } = scene.probe(px, py);
  const hex =
    '#' +
    Array.from(rgb, (c) => c.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  const name = document.createElement('strong');
  name.textContent = distance > 0 ? `${owner} · ${distance.toFixed(1)} m` : owner;
  const detail = document.createElement('span');
  const chip = document.createElement('i');
  chip.style.backgroundColor = hex;
  detail.append(
    chip,
    mountains && owner === 'Land'
      ? `${hex} · ${height.toFixed(1)} m above sea`
      : distance > 0 && !mountains
        ? `${hex} · Air transmission ${(100 * transmission).toFixed(1)}%`
        : hex,
  );
  el('coast-sample').replaceChildren(name, detail);
  const compare = el('compare');
  compare.hidden = !scene.api?.compareProbe;
  compare.onclick = async () => {
    const [gpu] = await scene.api.compareProbe([[px, py]]);
    detail.textContent =
      hex +
      ' · GPU #' +
      Array.from(gpu, (c) => c.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
  };
  if (mountains) {
    const place = el('place-band');
    place.hidden = owner !== 'Land';
    place.onclick = () => change({ band: true, bandHeight: height });
  }
  const pin = el('coast-pin');
  pin.style.left = `${(x * canvas.clientWidth) / canvas.width}px`;
  pin.style.top = `${(y * canvas.clientHeight) / canvas.height}px`;
  pin.hidden = false;
  el('coast-probe').hidden = false;
  for (const animation of pin.getAnimations()) animation.cancel();
  if (!el('still').checked) pin.animate([{ scale: '0.4' }, { scale: '1.6' }, { scale: '1' }], { duration: 420 });
  return owner;
}

function mountainControls(canvas, study, scene, change, stop, close, fail) {
  const selector = el('mountain-view');
  /** @type {Promise<void>|null} */
  let pending = null;
  function liftTo(value) {
    el('lift').value = value;
    output(el('lift')).value = `${value} m`;
    pending ??= (async () => {
      do {
        const lift = Number(el('lift').value);
        await scene.rebuild(lift);
        change({ lift });
      } while (Number(el('lift').value) !== scene.stats.lift);
    })().finally(() => {
      pending = null;
    });
    return pending;
  }
  function syncPaint(next) {
    el('snowLine').value = next.snowLine;
    output(el('snowLine')).value = `${next.snowLine} m`;
    el('snowTint').value =
      '#' +
      study
        .paint(next)
        .slice(3)
        .map((c) =>
          Math.round(c * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    for (const key of /** @type {const} */ (['snow', 'band'])) el(key).checked = next[key];
  }
  syncPaint(scene.opening);
  el('snowLine').oninput = () => change({ snowLine: Number(el('snowLine').value) });
  el('snowTint').oninput = () => change({ snowTint: el('snowTint').value, snow: true });
  el('snow').onchange = () => change({ snow: el('snow').checked });
  el('natural').hidden = false;
  el('natural').onclick = () => change({ ...study.snowDefaults, band: false, bandHeight: null });
  document.body.classList.add('mountains');
  el('paint').hidden = false;
  el('lift').oninput = () => {
    stop();
    liftTo(Number(el('lift').value)).catch((error) => fail(error, 'Rebuilding the summit'));
  };
  el('band').onchange = () => change({ band: el('band').checked });
  selector.hidden = false;
  const custom = new Option('Choose a view…', '-1');
  custom.disabled = true;
  selector.add(custom);
  const featured = [0, 2, 4, 11];
  for (const i of new Set([...featured, ...study.views.keys()]))
    selector.add(new Option(study.views[i].name, String(i)));
  selector.value = '0';
  selector.onchange = () => {
    close();
    const { yaw, pitch } = study.framing(Number(selector.value), canvas.clientWidth / canvas.clientHeight);
    change({ yaw, pitch });
  };
  return {
    get pending() {
      return pending;
    },
    update(next, patch) {
      if (['snowLine', 'snowTint', 'band', 'snow'].some((key) => key in patch)) syncPaint(next);
      if ('yaw' in patch || 'pitch' in patch || 'fov' in patch) {
        selector.value = String(study.views.findIndex((v) => v.pan === next.yaw && v.tilt === next.pitch));
      }
      if ('lift' in patch && next.lift !== scene.stats.lift) {
        next.lift = scene.stats.lift;
        return liftTo(patch.lift);
      }
      return undefined;
    },
  };
}
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: Experimental viewer orchestration
export async function startViewer(canvas, definition, scene, query, fail) {
  const { opening, study, model } = scene;
  const retained = !definition.direct;
  /** @type {number|null} */
  let follow = null;
  let view = { ...opening };
  let scheduled = false,
    dirty = true,
    busy = false,
    flight = 0;
  /** @type {{initial:typeof view,start:number,rate:string}|null} */
  let clock = null;
  const status = el('status');
  const playButton = el('coast-play');
  const ui = instruments(canvas);

  function unpin() {
    el('coast-pin').hidden = true;
    el('compare').hidden = true;
    mind.present(null);
  }
  let frames = 0,
    lastDraw = 0,
    timer = 0;
  function remember(label) {
    clearTimeout(timer);
    timer = window.setTimeout(() => mind.record(label), 500);
  }
  function schedule() {
    if (scheduled || busy || flight >= 2) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      drawIfChanged();
    });
  }
  function change(patch) {
    const next = { ...view, ...patch };

    if (!('sun' in patch) && ['hour', 'date', 'latitude'].some((k) => k in patch)) next.sun = null;
    if ('elevation' in patch) next.sun = [body(view, 0)[0], patch.elevation];
    validate(next);
    if ('yaw' in patch || 'pitch' in patch) follow = null;
    {
      const { clientWidth: w, clientHeight: h } = canvas;
      next.fov = Math.min(next.fov, maxField(next.lens, w, h));
      next.pitch = boundedPitch(next, w, h);
    }
    const waiting = controls?.update(next, patch);
    view = next;
    const fields = Object.keys(patch);
    if (fields.length)
      remember(
        fields.every((k) => ['yaw', 'pitch', 'fov', 'lens'].includes(k))
          ? 'Changed view'
          : `Adjusted ${fields.join(', ')}`,
      );
    unpin();
    dirty = true;
    schedule();
    return waiting;
  }
  function setPlaying(playing) {
    playButton.setAttribute('aria-label', playing ? 'Pause day' : 'Play day');
    playButton.querySelector('path')?.setAttribute('d', playing ? 'M6 4h4v16H6ZM14 4h4v16h-4Z' : 'M7 4 20 12 7 20Z');
  }
  function stop() {
    clock = null;
    setPlaying(false);
  }
  function play() {
    if (busy) return;
    if (clock) return stop();
    clock = { initial: { ...view, animation: 0 }, start: performance.now(), rate: el('rate').value };
    unpin();
    setPlaying(true);
    schedule();
  }
  function drawIfChanged() {
    if (busy || flight >= 2 || (!dirty && !clock)) return false;
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    if (clock) view = { ...view, ...advance(clock.initial, performance.now() - clock.start, clock.rate), sun: null };
    if (follow !== null) {
      const [yaw, alt] = body(view, follow);
      view = { ...view, yaw, pitch: boundedPitch({ ...view, pitch: Math.max(alt, view.fov * 0.12) }, w, h) };
    }
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    syncControls(view);
    syncEye(view);
    syncTime(view);
    editor.upload();
    editor.mark();
    const start = performance.now();
    const submitted = scene.draw(view);
    lastDraw = performance.now() - start;
    frames++;
    dirty = false;
    if (submitted) {
      flight++;
      scene.idle().finally(() => {
        flight--;
        if (dirty || clock) schedule();
      });
    }
    if (clock) schedule();
    return submitted;
  }

  const current = () => view;
  const locked = () => busy;
  const restore = async (saved) => {
    validatePatch(saved, opening);
    cancel();
    stop();
    follow = null;
    await change(moment(saved));
  };
  const mind = thoughts({
    id: definition.id,
    current: () => moment(current()),
    restore,
    close: ui.close,
    fail,
    diagnostics: () =>
      `${retained ? 'Retained' : 'Direct'} · ${frames} draws · ${flight} in flight · last draw ${lastDraw.toFixed(2)} ms CPU`,
  });
  const editor = studio(
    { records: (data) => (definition.terrain ? model.setMoons(data) : model.records(data)) },
    canvas,
    () => {
      if (!el('headland').hidden) remember('Edited moon forms');
      unpin();
      dirty = true;
      schedule();
    },
    current,
    definition.parts,
  );
  const close = () => {
    ui.close();
    unpin();
  };
  editor.onOpen = () => {
    ui.open('forms');
    el('studio').scrollIntoView({ block: 'nearest' });
  };
  editor.momentum = () => el('momentum').checked && !el('still').checked;
  editor.sun = () => {
    const [az, alt] = body(view, 0).map((n) => (n * Math.PI) / 180);
    return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  };
  editor.moveSun = (vector) => {
    stop();
    follow = null;
    void change({ sun: angles(vector) });
  };
  const pin = (x, y, id) => {
    if (ui.waking()) return;
    stop();
    if (ui.compact()) ui.close();
    editor.focusPart(id);
    const owner = showSample(canvas, scene, x, y, change);
    const [az, alt] = angles(direction(view, x, y, canvas.width, canvas.height));
    const label = id ?? `${owner} · ${Math.round(az + 360) % 360}° / ${Math.round(alt)}°`;
    const selection = { id: id ?? label, label, x: x / devicePixelRatio, y: y / devicePixelRatio };
    el('selection').hidden = false;
    el('subject').textContent = label;
    const saved = moment(view);
    const edit = el('edit-subject');
    edit.hidden = !editor.api.current.parts.some((part) => part.id === id);
    edit.onclick = () => editor.select(id);
    el('return-to').onclick = async () => {
      await restore(saved);
      ui.close();
      mind.present(selection);
    };
    el('reflect').onclick = () => ui.open('thoughts');
    mind.select(selection);
  };
  for (const event of ['pointerdown', 'wheel', 'gesturestart'])
    canvas.addEventListener(event, () => {
      follow = null;
    });
  const cancel = navigate(canvas, current, change, pin, locked, editor);
  keys(current, change, locked, {
    play,
    close: () => {
      close();
      editor.dismiss();
    },
  });
  function reset() {
    cancel();
    stop();
    close();
    el('coast-unpin').click();
    editor.reset();
    el('rate').value = '1000';
    return change(opening);
  }
  el('reset').onclick = reset;
  window.addEventListener('resize', () => change({}));
  playButton.onclick = play;
  el('coast-unpin').onclick = () => {
    unpin();
    mind.select(null);
    el('selection').hidden = true;
  };
  el('coast-ridge').oninput = () => change({ ridge: Number(el('coast-ridge').value) });
  el('coast-haze').oninput = () => change({ haze: Number(el('coast-haze').value) });
  for (const name of /** @type {const} */ (['ridge', 'haze'])) showSetting(el(`coast-${name}`), name in view);
  const mode = el('coast-mode');
  mode.hidden = !definition.terrain && definition.sky !== 'orbit';
  const other = new URLSearchParams(query);
  for (const key of ['test', 'bench', 'replay']) other.delete(key);
  if (retained) other.set('direct', '');
  else other.delete('direct');
  mode.href = `?${other}`;
  mode.textContent = retained ? 'Try direct rendering' : 'Try retained rendering';
  const controls = study ? mountainControls(canvas, study, scene, change, stop, ui.close, fail) : null;
  const syncEye = eyeControls(change, cancel, unpin, current, stop);
  const syncTime = timeControls(definition, current, change, stop, (i) => {
    follow = i;
    close();
    void change({});
  });
  setPlaying(false);
  const snapshot = () => ({ ...definition, view: { ...view }, parts: editor.api.current.parts });
  el('inspect').onclick = () => {
    el('source').textContent = JSON.stringify(snapshot(), null, 2);
    el('description').showModal();
  };
  async function replay() {
    cancel();
    if (busy) throw new Error('Replay already running');
    stop();
    ui.close();
    unpin();
    mind.busy(true);
    busy = true;
    el('headland').inert = true;
    el('reset').disabled = true;
    status.onclick = null;
    status.textContent = 'Running benchmark…';
    try {
      await controls?.pending;
      await scene.idle();
      const { benchmark } = await import('./benchmark.js');
      const report = {
        build: 'BUILD_ID',
        scene: definition.id,
        ...(await benchmark(definition.benchmark, scene, canvas, view)),
      };
      mind.record(report.summary);
      return report;
    } finally {
      mind.busy(false);
      busy = false;
      el('headland').inert = false;
      el('reset').disabled = false;
      status.textContent = '';
      await change({});
    }
  }
  document.body.classList.add('headland');
  el('headland').hidden = false;
  status.textContent = '';
  drawIfChanged();
  const api = {
    report: /** @type {unknown} */ (undefined),
    build: 'BUILD_ID',
    scene: editor.api,
    study: definition.id,
    snapshot,
    ...scene.api,
    ...(study && retained && query.has('capture')
      ? { capture: async () => (await import('./mountain-test.js')).capture(scene) }
      : {}),
    diagnostics: () => ({ ...scene.stats, ...scene.diagnostics?.(), view: { ...view }, retained, inFlight: flight }),
    setObservation: (patch) => {
      if (busy) throw new Error('Replay in progress');
      validatePatch(patch, opening);
      return change(patch);
    },
    drawIfChanged,
    replay,
    reset,
  };
  Object.assign(window, { arising: api });
  el('run-benchmark').onclick = () => showReplay(api).catch((error) => fail(error, 'Running the benchmark'));
  if (['test', 'bench', 'replay'].some((key) => query.has(key))) await showReplay(api);
}
async function showReplay(api) {
  const status = el('status');
  api.report = undefined;
  const report = await api.replay();
  api.report = report;
  status.textContent = `${el('study').textContent} · ${report.build}\n${report.summary}\nTap to close`;
  status.onclick = () => {
    status.textContent = '';
    status.onclick = null;
  };
}

/** @param {HTMLInputElement} input @param {boolean} show */
function showSetting(input, show) {
  const label = input.closest('label');
  if (label) label.hidden = !show;
}
/** @param {import('./scenes.js').Scene} scene */
function timeControls(scene, current, change, stop, aim) {
  const orbit = scene.sky === 'orbit';
  showSetting(el('brightness'), orbit);
  el('pair').hidden = !orbit;
  if (scene.second) {
    el('pair').href = './';
    el('pair').textContent = 'Return to a single moon';
  }
  el('moonAim').hidden = scene.sky === 'light';
  el('starsAim').hidden = !orbit && !scene.visibility;
  el('date').onchange = () => {
    stop();
    if (el('date').value && el('date').validity.valid) change({ date: el('date').value });
    else {
      el('date').value = current().date;
      el('date').setCustomValidity('Choose a valid date between 1000 and 9999. The previous date is restored.');
      el('date').reportValidity();
      el('date').setCustomValidity('');
    }
  };
  el('brightness').oninput = () => change({ brightness: Number(el('brightness').value) });
  el('rate').onchange = () => {
    stop();
    el('coast-play').click();
  };
  el('starsAim').onclick = () => {
    stop();
    change({ hour: 0, yaw: 175, pitch: 37, fov: 52 });
  };
  el('orbit').onclick = () => change({ sun: null });
  for (const [index, id] of /** @type {const} */ (['sunAim', 'moonAim']).entries())
    el(id).onclick = () => {
      const v = current();
      if (body(v, index)[1] < 0) {
        stop();
        let best = -Infinity,
          hour = v.hour;
        for (let j = 0; j < 48; j++) {
          const t = { ...v, sun: null, hour: j / 2 };
          const score = body(t, index)[1] - (index ? Math.max(0, body(t, 0)[1] + 10) * 2 : 0);
          if (score > best) {
            best = score;
            hour = t.hour;
          }
        }
        change({ hour });
      }
      aim(index);
    };
  return (v) => {
    el('orbit').hidden = !v.sun;
    if (el('date').value !== v.date) el('date').value = v.date;
    if (orbit) {
      el('brightness').value = v.brightness;
      el('glow').value = `${Math.round(v.brightness * 100)}%`;
    }
  };
}
