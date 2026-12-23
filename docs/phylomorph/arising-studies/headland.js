import { advance, gestures, keys } from './clock.js?v=40e44119';
import { opening as coastOpening, createCoast } from './coast.js?v=40e44119';
import { eyeControls } from './eye.js?v=40e44119';
import { boundedPitch, lenses, maxField } from './lens.js?v=40e44119';
import { navigate } from './navigation.js?v=40e44119';

const el = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const dusk = 20.5;
const eye = query.has('eye');
const invisible = eye || query.has('invisible');
const mountains = invisible || query.has('mountains');
const early = mountains ? 12 : 18.5;

function syncControls(view) {
  const bearing = Math.round((((view.yaw + (mountains ? 0 : 301)) % 360) + 360) % 360) % 360;
  const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / 45) % 8];
  el('angle').textContent = `${bearing}° ${cardinal}`;
  const minute = eye ? Math.floor(view.hour * 60 + 1e-7) % 1440 : Math.round(view.hour * 60);
  el('coast-hour').value = minute;
  el('coast-time').textContent = `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`;
  for (const id of mountains ? ['haze'] : ['ridge', 'haze']) {
    const input = el(`coast-${id}`);
    input.value = view[id];
    input.nextElementSibling.textContent = `${view[id].toFixed(2)}×`;
  }
}

function validate(view) {
  const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  if (
    (mountains && view.bandHeight !== null && !within(view.bandHeight, 0, 10000)) ||
    !within(view.haze, 0, 3) ||
    !within(view.yaw, -1e8, 1e8) ||
    !within(view.pitch, -89, 89) ||
    !within(view.fov, eye ? 0 : 1, eye ? 360 : 120) ||
    (eye
      ? !within(view.hour, 0, 24) ||
        !view.logarithmic ||
        !view.indexed ||
        !lenses.includes(view.lens) ||
        !Number.isFinite(Date.parse(view.date))
      : !within(view.hour, mountains ? 9 : 15, 21)) ||
    (mountains
      ? !within(view.lift, -800, 1400) ||
        !within(view.snowLine, 250, 3500) ||
        ![view.band, view.snow, view.indexed, view.logarithmic].every((v) => typeof v === 'boolean') ||
        (view.snowTint !== null && !/^#[0-9a-f]{6}$/i.test(view.snowTint))
      : !within(view.ridge, 0.25, 2) || !within(view.tint, 0, 3))
  )
    throw new RangeError('Invalid landscape observation');
}

function showSample(canvas, scene, x, y, change) {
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
  let pending = null;
  function liftTo(value) {
    el('lift').value = value;
    el('lift').nextElementSibling.value = `${value} m`;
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
    el('snowLine').nextElementSibling.value = `${next.snowLine} m`;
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
    for (const key of ['snow', 'band']) el(key).checked = next[key];
  }
  syncPaint(scene.opening);
  el('snowLine').oninput = (e) => change({ snowLine: Number(e.target.value) });
  el('snowTint').oninput = (e) => change({ snowTint: e.target.value, snow: true });
  el('snow').onchange = (e) => change({ snow: e.target.checked });
  el('natural').hidden = false;
  el('natural').onclick = () => change({ ...study.snowDefaults, band: false, bandHeight: null });
  document.body.classList.add('mountains');
  el('headland').setAttribute('aria-label', 'Mountain observation');
  el('coast-hour').min = 540;
  document.querySelector('.coast-ticks').firstElementChild.textContent = '9:00';
  document.querySelector('.coast-ticks').children[1].textContent = '15:00';
  el('coast-settings').setAttribute('aria-label', 'Summit, luminous band and haze');
  el('compare-link').hidden = true;
  if (invisible && !eye) {
    document.body.classList.add('invisible');
    const mode = el('execution');
    mode.hidden = false;
    mode.href = scene.stats.direct ? '?invisible' : '?invisible&direct';
    mode.textContent = scene.stats.direct ? 'Try retained' : 'Try direct';
  }
  el('paint').hidden = false;
  el('lift').oninput = (e) => {
    stop();
    liftTo(Number(e.target.value)).catch(fail);
  };
  el('band').onchange = (e) => change({ band: e.target.checked });
  el('mountain-tools').hidden = false;
  const custom = new Option('Choose a view…', '-1');
  custom.disabled = true;
  selector.add(custom);
  const featured = [0, 2, 4, 11];
  for (const i of new Set([...featured, ...study.views.keys()]))
    selector.add(new Option(study.views[i].name, String(i)));
  selector.value = '0';
  selector.onchange = () => {
    toggleOptions(false);
    const { yaw, pitch, fov } = study.framing(Number(selector.value), canvas.clientWidth / canvas.clientHeight);
    change(eye ? { yaw, pitch } : { yaw, pitch, fov });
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
    },
  };
}
async function compareScene(scene, canvas, view) {
  if (eye) {
    const { measure } = await import('./eye-test.js?v=40e44119');
    return { build: '40e44119', scene: 'eye', ...(await measure(scene, canvas, view)) };
  }
  if (invisible) {
    const { measure } = await import('./invisible-test.js?v=40e44119');
    return { build: '40e44119', scene: 'invisible', ...(await measure(scene, canvas, view)) };
  }
  if (mountains) {
    const { measure } = await import('./mountain-test.js?v=40e44119');
    return { build: '40e44119', scene: 'mountains', ...(await measure(scene, canvas, view)) };
  }
  const { compare } = await import('./coast-test.js?v=40e44119');
  return { build: '40e44119', scene: 'headland', ...(await compare(scene.target, canvas)) };
}
function resetHandler(cancel, stop, toggleOptions, opening, study, canvas, change) {
  return () => {
    cancel?.();
    stop();
    toggleOptions(false);
    if (mountains) {
      el('lift').value = 0;
      el('lift').nextElementSibling.value = '0 m';
      if (!eye) Object.assign(opening, study.framing(0, canvas.clientWidth / canvas.clientHeight));
    }
    return change(opening);
  };
}
function attachNavigation(canvas, scene, current, change, locked, play, stop, toggleOptions, unpin) {
  const pin = (x, y) => {
    if (el('headland').hidden) return;
    stop();
    toggleOptions(false);
    showSample(canvas, scene, x, y, change);
  };
  const shortcuts = {
    play,
    maxFov: mountains ? 78 : 52,
    close: () => {
      toggleOptions(false);
      unpin();
    },
  };
  const cancel = eye ? navigate(canvas, current, change, pin, locked) : null;
  if (eye) keys(current, change, locked, shortcuts);
  else gestures(canvas, current, change, pin, locked, shortcuts);
  return cancel;
}
async function createLandscape(canvas, fail) {
  const retained = eye || (mountains && !invisible) || !query.has('direct');
  if (mountains) el('status').textContent = 'Shaping the mountains…';
  const study = mountains ? await import('./mountains.js?v=40e44119') : null;
  const scene = mountains
    ? await study.createMountains(canvas, fail, {
        eye,
        inverse: eye || (invisible && !query.has('prefix')),
        direct: !retained,
      })
    : await createCoast(canvas, fail, retained);
  const opening = mountains ? scene.opening : coastOpening;

  return { retained, study, scene, opening };
}
export async function startHeadland(canvas, fail) {
  const { retained, study, scene, opening } = await createLandscape(canvas, fail);
  let view = { ...opening };
  let scheduled = false,
    dirty = true,
    busy = false,
    flight = 0,
    clock = null;
  const status = el('status');
  const playButton = el('coast-play');
  const settings = el('coast-settings');
  const options = el('coast-options');

  function unpin() {
    el('coast-pin').hidden = true;
    el('coast-probe').hidden = true;
  }
  function toggleOptions(open) {
    if (open) unpin();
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
    validate(next);
    if (eye) {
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
    playButton.setAttribute(
      'aria-label',
      eye ? (playing ? 'Pause day' : 'Play day') : playing ? 'Pause sunset' : 'Play sunset',
    );
    playButton.querySelector('path').setAttribute('d', playing ? 'M6 4h4v16H6ZM14 4h4v16h-4Z' : 'M7 4 20 12 7 20Z');
  }
  function stop() {
    clock = null;
    setPlaying(false);
  }
  function play() {
    if (busy) return;
    if (clock) return stop();
    const hour = view.hour < early || view.hour >= dusk ? early : view.hour;
    clock = { hour, initial: { ...view, animation: 0 }, start: performance.now() };
    unpin();
    setPlaying(true);
    schedule();
  }
  function drawIfChanged() {
    if (busy || flight >= 2 || (!dirty && !clock)) return false;
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    if (eye && clock) {
      const { date, hour } = advance(clock.initial, performance.now() - clock.start, 1000);
      view = { ...view, date, hour };
    } else if (clock) {
      const hour = Math.min(dusk, clock.hour + (performance.now() - clock.start) / (mountains ? 3600 : 12000));
      view = { ...view, hour };
      if (hour === dusk) stop();
    }
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    syncControls(view);
    syncEye?.(view);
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

  const cancel = attachNavigation(
    canvas,
    scene,
    () => view,
    change,
    () => busy,
    play,
    stop,
    toggleOptions,
    unpin,
  );
  const reset = resetHandler(cancel, stop, toggleOptions, opening, study, canvas, change);
  el('reset').onclick = reset;
  window.addEventListener('resize', () => change({}));
  playButton.onclick = play;
  settings.onclick = () => toggleOptions(options.hidden);
  el('coast-unpin').onclick = unpin;
  el('coast-hour').oninput = (e) => {
    stop();
    return change({ hour: Number(e.target.value) / 60 });
  };
  el('coast-ridge').oninput = (e) => change({ ridge: Number(e.target.value) });
  el('coast-haze').oninput = (e) => change({ haze: Number(e.target.value) });
  const mode = el('coast-mode');
  mode.href = retained ? '?headland&direct' : '?headland';
  mode.textContent = retained ? 'Try direct rendering' : 'Try retained visibility';

  const controls = mountains ? mountainControls(canvas, study, scene, change, stop, toggleOptions, fail) : null;
  const syncEye = eye ? eyeControls(change, cancel, unpin) : null;
  if (eye) setPlaying(false);
  async function replay() {
    cancel?.();
    if (busy) throw new Error('Replay already running');
    stop();
    toggleOptions(false);
    unpin();
    busy = true;
    el('headland').inert = true;
    el('reset').disabled = true;
    status.onclick = null;
    status.textContent = eye ? 'Comparing lenses…' : 'Comparing visibility…';
    try {
      await controls?.pending;
      await scene.idle();
      return await compareScene(scene, canvas, view);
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
  window.arising = {
    build: '40e44119',
    scene: eye ? 'eye' : invisible ? 'invisible' : mountains ? 'mountains' : 'headland',
    ...(!eye && mountains && retained && query.has('capture')
      ? { capture: async () => (await import('./mountain-test.js?v=40e44119')).capture(scene) }
      : {}),
    diagnostics: () => ({ ...scene.stats, view: { ...view }, retained, inFlight: flight }),
    setObservation: (patch) => {
      if (busy) throw new Error('Replay in progress');
      return change(patch);
    },
    drawIfChanged,
    replay,
    reset,
  };
  if (mountains) el('run-benchmark').onclick = () => showReplay(replay).catch(fail);
  if (query.has('test')) await showReplay(replay);
}
async function showReplay(replay) {
  const status = el('status');
  window.arising.report = undefined;
  const report = await replay();
  window.arising.report = report;
  status.textContent = `${eye ? 'The Eye' : invisible ? 'Invisible Mountain' : mountains ? 'Mountains' : 'The Headland'} · ${report.build}\n${report.summary}\nTap to close`;
  status.onclick = () => {
    status.textContent = '';
    status.onclick = null;
  };
}
