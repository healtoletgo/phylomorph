// @ts-check
import { advance, angles, body, keys } from './clock.js';
import { eyeControls } from './eye.js';
import { boundedPitch, lenses, maxField } from './lens.js';
import { navigate } from './navigation.js';
import { studio } from './studio.js';

/** @template {keyof ArisingControls} K @param {K} id @returns {ArisingControls[K]} */
function el(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing control #${id}`);
  return /** @type {ArisingControls[K]} */ (element);
}
/** @param {HTMLInputElement} input */
function output(input) {
  const result = input.nextElementSibling;
  if (!(result instanceof HTMLOutputElement)) throw new Error(`Missing output for ${input.id}`);
  return result;
}
function syncControls(view) {
  const bearing = Math.round(((view.yaw % 360) + 360) % 360) % 360;
  const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / 45) % 8];
  el('angle').textContent = `${bearing}° ${cardinal}`;
  const minute = Math.floor(view.hour * 60 + 1e-7) % 1440;
  el('coast-hour').valueAsNumber = minute;
  el('coast-time').textContent = `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`;
  for (const id of /** @type {const} */ (['ridge', 'haze'])) {
    if (!(id in view)) continue;
    const input = el(`coast-${id}`);
    input.valueAsNumber = view[id];
    output(input).value = `${view[id].toFixed(2)}×`;
  }
}

function validate(v) {
  const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  const ranges = {
    yaw: [-1e8, 1e8],
    pitch: [-90, 90],
    fov: [0, 360],
    latitude: [-90, 90],
    hour: [0, 24],
    brightness: [0, 3],
    haze: [0, 3],
    ridge: [0.25, 2],
    tint: [0, 3],
    lift: [-800, 1400],
    snowLine: [250, 3500],
  };
  if (
    Object.entries(ranges).some(([key, range]) => key in v && !within(v[key], ...range)) ||
    !lenses.includes(v.lens) ||
    v.hour === 24 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v.date) ||
    !Number.isFinite(Date.parse(v.date)) ||
    new Date(v.date).toISOString().slice(0, 10) !== v.date ||
    (v.sun !== null &&
      (!Array.isArray(v.sun) || v.sun.length !== 2 || !Number.isFinite(v.sun[0]) || !within(v.sun[1], -90, 90))) ||
    (v.bandHeight != null && !within(v.bandHeight, 0, 10000)) ||
    ['snow', 'band', 'indexed', 'logarithmic'].some((k) => k in v && typeof v[k] !== 'boolean') ||
    (v.snowTint != null && !/^#[0-9a-f]{6}$/i.test(v.snowTint))
  )
    throw new RangeError('Invalid observation');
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
}

function mountainControls(canvas, study, scene, change, stop, toggleOptions, fail) {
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
    liftTo(Number(el('lift').value)).catch(fail);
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
    toggleOptions(false);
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
  const settings = el('coast-settings');
  const options = el('coast-options');

  function unpin() {
    el('coast-pin').hidden = true;
    el('coast-probe').hidden = true;
  }
  function toggleOptions(open) {
    if (open) {
      unpin();
      editor.dismiss();
    }
    options.hidden = !open;
    settings.setAttribute('aria-expanded', String(open));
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
    if ('yaw' in patch || 'pitch' in patch) follow = null;
    if (!('sun' in patch) && ['hour', 'date', 'latitude'].some((k) => k in patch)) next.sun = null;
    if ('elevation' in patch) next.sun = [body(view, 0)[0], patch.elevation];
    validate(next);
    {
      const { clientWidth: w, clientHeight: h } = canvas;
      next.fov = Math.min(next.fov, maxField(next.lens, w, h));
      next.pitch = boundedPitch(next, w, h);
    }
    const waiting = controls?.update(next, patch);
    view = next;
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
    const submitted = scene.draw(view);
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
  const editor = studio(
    { records: (data) => (definition.terrain ? model.setMoons(data) : model.records(data)) },
    canvas,
    () => {
      unpin();
      dirty = true;
      schedule();
    },
    current,
    definition.parts,
  );
  const close = () => {
    toggleOptions(false);
    unpin();
  };
  editor.onOpen = close;
  editor.sun = () => {
    const [az, alt] = body(view, 0).map((n) => (n * Math.PI) / 180);
    return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
  };
  editor.moveSun = (vector) => {
    stop();
    follow = null;
    void change({ sun: angles(vector) });
  };
  const pin = (x, y) => {
    if (el('headland').hidden) return;
    stop();
    close();
    showSample(canvas, scene, x, y, change);
  };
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
    editor.reset();
    el('rate').value = '1000';
    return change(opening);
  }
  el('reset').onclick = reset;
  window.addEventListener('resize', () => change({}));
  playButton.onclick = play;
  settings.onclick = () => toggleOptions(options.hidden);
  el('coast-unpin').onclick = unpin;
  el('coast-hour').oninput = () => {
    stop();
    return change({ hour: Number(el('coast-hour').value) / 60 });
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
  const controls = study ? mountainControls(canvas, study, scene, change, stop, toggleOptions, fail) : null;
  const syncEye = eyeControls(change, cancel, unpin);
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
    toggleOptions(false);
    unpin();
    busy = true;
    el('headland').inert = true;
    el('reset').disabled = true;
    status.onclick = null;
    status.textContent = 'Running benchmark…';
    try {
      await controls?.pending;
      await scene.idle();
      const { benchmark } = await import('./benchmark.js');
      return {
        build: 'BUILD_ID',
        scene: definition.id,
        ...(await benchmark(definition.benchmark, scene, canvas, view)),
      };
    } finally {
      busy = false;
      el('headland').inert = false;
      el('reset').disabled = false;
      status.textContent = '';
      await change({});
    }
  }
  document.body.classList.add('headland');
  el('angle').title = 'Bearing east of north';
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
      return change(patch);
    },
    drawIfChanged,
    replay,
    reset,
  };
  Object.assign(window, { arising: api });
  el('run-benchmark').onclick = () => showReplay(api).catch(fail);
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
    else el('date').value = current().date;
  };
  el('lat').oninput = () => change({ latitude: Number(el('lat').value) });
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
    el('lat').value = v.latitude;
    el('latitude').value = `${v.latitude}°`;
    if (orbit) {
      el('brightness').value = v.brightness;
      el('glow').value = `${Math.round(v.brightness * 100)}%`;
    }
  };
}
