// @ts-check

import estuary from './bellstone-estuary.json' with { type: 'json' };
import { createChoices } from './choices.js';
import { angles, body, keys, outOfSight } from './clock.js';
import { startConsciousness } from './consciousness.js';
import { eyeControls } from './eye.js';
import { el } from './instruments.js';
import { createKept } from './kept.js';
import { boundedTilt, direction, maxField, VIEW, viewOf } from './lens.js';
import { answered, message, messages, reported, said, storyOf } from './messages.js';
import { navigate } from './navigation.js';
import { createOwners } from './owners.js';
import { createPlay } from './play.js';
import { formatNumbers, hexOf, loadPercent, smoothedLoad } from './pressure.js';
import { reconnect, reconnected } from './reconnect.js';
import { openScene } from './scene-sheet.js';
import { validate, validatePatch } from './validation.js';

/** said once in the messages, as the same words again only count */
const HOURS =
  'A view saved before 24 December 2026 has an hour with it. It is left as it is now: a view says only where to look.';

/** what is open over the picture, and closes by its own Escape */
const OPEN = 'dialog[open], body > :not(.choices) [aria-expanded="true"]:not(#orient-toggle)';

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

async function showSample(canvas, runtime, x, y, way) {
  const mountains = !!runtime.study;
  const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(x)));
  const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(y)));
  const { rgb, transmission, height, ...land } = runtime.probe(px, py);
  const found = runtime.select ? await runtime.select(way, land.distance, px, py) : land;
  if (!found) return null;
  const { owner, distance } = found;
  const hex = hexOf(rgb);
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
  compare.hidden = !runtime.api?.compareProbe;
  compare.onclick = async () => {
    const [gpu] = await runtime.api.compareProbe([[px, py]]);
    detail.textContent = `${hex} · GPU ${hexOf(gpu)}`;
  };
  const pin = el('coast-pin');
  pin.style.left = `${(x * canvas.clientWidth) / canvas.width}px`;
  pin.style.top = `${(y * canvas.clientHeight) / canvas.height}px`;
  pin.hidden = false;
  el('coast-probe').hidden = false;
  for (const animation of pin.getAnimations()) animation.cancel();
  if (!el('still').checked) pin.animate([{ scale: '0.4' }, { scale: '1.6' }, { scale: '1' }], { duration: 420 });
  return { owner, distance, thing: found.thing };
}

function mountainControls(study, runtime, change, fail) {
  /** @type {Promise<void>|null} */
  let pending = null;
  function liftTo(value) {
    el('lift').value = value;
    output(el('lift')).value = `${value} m`;
    pending ??= (async () => {
      do {
        const lift = Number(el('lift').value);
        await runtime.rebuild(lift);
        change({ lift });
      } while (Number(el('lift').value) !== runtime.stats.lift);
    })().finally(() => {
      pending = null;
    });
    return pending;
  }
  function syncSnow(next) {
    el('snowLine').value = next.snowLine;
    output(el('snowLine')).value = `${next.snowLine} m`;
    el('snow').checked = next.snow;
  }
  syncSnow(runtime.opening);
  /** the sliders of what the scene has of growth and weather, each with its words */
  const SLIDERS = /** @type {const} */ ({
    grown: (n) => `${Math.round(100 * n)}%`,
    cumulus: (n) => `${Math.round(100 * n)}%`,
    windSpeed: (n) => `${n.toFixed(1)} m/s`,
    aurora: (n) => `${Math.round(100 * n)}%`,
    mist: (n) => `${Math.round(100 * n)}%`,
  });
  const NAMES = /** @type {(keyof typeof SLIDERS)[]} */ (Object.keys(SLIDERS));
  function syncSliders(next, patch) {
    for (const name of NAMES) {
      if (!(name in patch)) continue;
      const input = el(name);
      input.value = next[name];
      output(input).value = SLIDERS[name](next[name]);
    }
  }
  syncSliders(runtime.opening, runtime.opening);
  for (const name of NAMES) el(name).oninput = () => change({ [name]: Number(el(name).value) });
  el('snowLine').oninput = () => change({ snowLine: Number(el('snowLine').value) });
  el('snow').onchange = () => change({ snow: el('snow').checked });
  el('natural').hidden = false;
  el('natural').onclick = () => change({ ...study.snowDefaults });
  document.body.classList.add('mountains');
  el('mountain').hidden = false;
  el('lift').oninput = () => {
    liftTo(Number(el('lift').value)).catch((error) => fail(error, 'Rebuilding the summit'));
  };
  return {
    get pending() {
      return pending;
    },
    update(next, patch) {
      if ('snowLine' in patch || 'snow' in patch) syncSnow(next);
      syncSliders(next, patch);
      if ('lift' in patch && next.lift !== runtime.stats.lift) {
        next.lift = runtime.stats.lift;
        return liftTo(patch.lift);
      }
      return undefined;
    },
  };
}
/** How long the scene took to open, and what came last. @param {number} first @param {number} shown @param {any} runtime */
function openedWhen(first, shown, { came, stats }) {
  const after = (/** @type {number} */ ms) => `${(ms / 1000).toFixed(1)} s`;
  const last = Object.entries(came)
    .filter(([, ms]) => ms <= shown)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([name, ms]) => `${name} ${after(ms)}`);
  const { laidAt, builtAt } = stats.plants;
  return [
    `Opened: the first picture after ${after(first)}, all that shows after ${after(shown)}, everything after ${after(performance.now())}.`,
    `The last to come: ${last.join(', ')}. The plants' leaves were laid out after ${after(laidAt)}, their programs built after ${after(builtAt)}.`,
  ].join(' ');
}
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: Experimental viewer orchestration
export async function startViewer(canvas, definition, runtime, query, fail, ui) {
  const { opening, study } = runtime;
  /** @type {number|null} */
  let follow = null;
  let view = { ...opening };
  let scheduled = false,
    dirty = true,
    draining = false,
    busy = false,
    flight = 0;
  /** who has each thing there is one of */
  const owners = runtime.owners ?? createOwners();
  const status = el('status');
  const playButton = el('coast-play');

  function unpin() {
    el('coast-pin').hidden = true;
    el('compare').hidden = true;
    consciousness.present(null);
  }
  let lastDraw = 0,
    timer = 0;
  const { monitor } = ui;
  const { pressure } = monitor;
  runtime.pressure = pressure; // for measurement, with window.arisingRuntime
  // A lost GPU device cannot draw again: stop the frame loop, and open the scene again as it was.
  let deviceLost = false;
  runtime.target?.device?.lost.then(({ reason, message: words }) => {
    if (reason === 'destroyed') return;
    deviceLost = true;
    pressure.clear(0);
    pressure.clear(1);
    monitor.frames(0);
    monitor.stage('');
    reconnect(view, words);
  });
  const gpu = runtime.target;
  let gpuTimed = Boolean(gpu?.timestamp),
    gpuBusy = false;
  if (!gpuTimed) message('GPU frame timing is unavailable here, so the pressure ring shows CPU work only.');
  // Scheduling uses the last timely GPU measurements. A benchmark or a UI refresh cannot change it.
  let timedAt = -Infinity;
  let gpuLoad = 0;
  async function readGpu() {
    gpuBusy = true;
    const started = performance.now();
    // Retire a slow read without reusing its buffer. startTiming can only claim a free slot.
    let retired = false;
    const late = setTimeout(() => {
      retired = true;
      gpuBusy = false;
      pressure.clear(1);
      message('Waiting over a second for GPU timing. Drawing continues without it.');
    }, 1000);
    try {
      const [ms] = await gpu.finishTiming();
      const now = performance.now();
      if (deviceLost || retired || now - started >= 1000) return;
      const load = loadPercent(ms);
      gpuLoad = now - timedAt >= 1000 ? load : smoothedLoad(gpuLoad, load, timedAt / 1000, 2, now / 1000);
      timedAt = now;
      monitor.sample(1, ms);
    } catch (error) {
      gpuTimed = false;
      pressure.clear(1);
      message(`GPU frame timing failed and is off: ${String(error)}`);
    } finally {
      clearTimeout(late);
      if (!retired) gpuBusy = false;
    }
  }
  /** whether another picture is wanted now */
  const moves = () => dirty || play.passing.moves() || runtime.moving?.(view);
  function settle() {
    if (flight === 0 && !moves()) pressure.idle();
  }
  function remember(label) {
    clearTimeout(timer);
    timer = window.setTimeout(() => consciousness.record(label), 500);
  }
  function schedule() {
    if (scheduled || busy || draining || deviceLost || flight >= 2) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      drawIfChanged();
    });
  }
  /**
   * The one place the view is replaced: each axis whose value differs from the old one gets the time of the change,
   * for the report's "unchanged for". Fixed storage: one time per axis, nothing scheduled.
   */
  const changedAt = {};
  const born = performance.now();
  function setView(next) {
    const now = performance.now();
    for (const key of new Set([...Object.keys(view), ...Object.keys(next)])) {
      const same = JSON.stringify(view[key]) === JSON.stringify(next[key]);
      if (!same || !(key in changedAt)) changedAt[key] = now;
    }
    view = next;
  }
  /** times of the last frames drawn (a ring of 240), for the report's frames in the last 2 s */
  const drawTimes = new Array(240).fill(-Infinity);
  let drawCount = 0;
  /** when the first picture was drawn, ms from the page's start @type {number|null} */
  let firstAt = null;
  /** Someone changes something, and takes it from what else moves it. */
  function change(patch) {
    if (['hour', 'date', 'sun', 'elevation'].some((k) => k in patch)) owners.act('hour');
    if (VIEW.some((k) => k in patch)) owners.act('view');
    return move(patch);
  }
  function move(patch) {
    const next = { ...view, ...patch };

    if (!('sun' in patch) && ['hour', 'date', 'latitude'].some((k) => k in patch)) next.sun = null;
    if ('elevation' in patch) next.sun = [body(view, 0)[0], patch.elevation];
    validate(next);
    if ('pan' in patch || 'tilt' in patch) follow = null;
    {
      const { clientWidth: w, clientHeight: h } = canvas;
      next.fov = Math.min(next.fov, maxField(next.lens, w, h));
      next.tilt = boundedTilt(next, w, h);
    }
    const waiting = controls?.update(next, patch);
    setView(next);
    const fields = Object.keys(patch);
    if (fields.length)
      remember(fields.every((k) => VIEW.includes(k)) ? 'Changed view' : `Adjusted ${fields.join(', ')}`);
    unpin();
    dirty = true;
    schedule();
    return waiting;
  }
  /** What goes on has been told: draw if it moves anything. */
  function told() {
    if (moves()) schedule();
  }
  /**
   * Whether the next picture may be asked for before the GPU says this one is done. That word comes late on a phone, more
   * than a screen's refresh after the work, and waiting for it left every other refresh out (35 pictures a second where 60
   * had room, 2026-12-24). Without room to spare each picture waits for the last, so that the GPU is never kept full.
   */
  function roomAhead() {
    return gpuTimed && performance.now() - timedAt < 1000 && gpuLoad < 80;
  }
  function drawIfChanged() {
    if (busy || draining || deviceLost || flight >= 2) return false;
    if (!moves()) {
      settle();
      return false;
    }
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    const passed = play.passing.at();
    if (passed) setView({ ...view, ...passed, sun: null });
    if (follow !== null) {
      const [pan, alt] = body(view, follow);
      setView({ ...view, pan, tilt: boundedTilt({ ...view, tilt: Math.max(alt, view.fov * 0.12) }, w, h) });
    }
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    syncControls(view);
    syncEye(view);
    syncTime(view);
    // (one picture in four is timed: reading the time back is a second piece of work for the GPU)
    const timed = gpuTimed && !gpuBusy && drawCount % 4 === 0 && gpu.startTiming(1);
    const start = performance.now();
    let submitted;
    try {
      submitted = runtime.draw(view);
    } catch (error) {
      if (timed) gpu.cancelTiming();
      throw error;
    }
    lastDraw = performance.now() - start;
    drawTimes[drawCount++ % drawTimes.length] = performance.now();
    dirty = false;
    if (submitted) {
      firstAt ??= performance.now();
      choices?.drawn();
      monitor.sample(0, lastDraw);
      if (timed) void readGpu();
      monitor.frames(++flight);
      runtime.idle().finally(() => {
        flight--;
        if (deviceLost) return;
        monitor.frames(flight);
        if (moves()) schedule();
        else settle();
      });
    } else if (timed) gpu.cancelTiming();
    if (play.passing.moves() || (submitted && roomAhead() && moves())) schedule();
    return submitted;
  }

  // What stands on the land arrives after it.
  /** @type {ReturnType<typeof import('./choices.js').createChoices>|null} */
  let choices = null;
  const current = () => view;
  const locked = () => busy;
  const restore = async (saved) => {
    cancel();
    follow = null;
    if ('hour' in saved) message(HOURS);
    await change(viewOf(saved));
  };
  const consciousness = startConsciousness({
    // Day and its two-moon variation have always shared private notes.
    id: definition.second ? 'day' : definition.id,
    current: () => viewOf(current()),
    restore,
    close: ui.close,
    fail,
  });
  // (with Reduce motion nothing is drawn until something changes: ticked or not, by hand or by the device, it is a change)
  for (const setting of [el('still'), matchMedia('(prefers-reduced-motion: reduce)')])
    setting.addEventListener('change', () => {
      dirty = true;
      schedule();
    });
  /** The day has passed to an hour, which may not have been drawn. */
  const arrive = (day) => {
    setView({ ...view, ...day, sun: null });
    dirty = true;
    schedule();
  };
  const play = createPlay({
    outOfSight,
    ...{ owners, rows: consciousness.going, clock: runtime.clock ?? (() => performance.now() / 1000) },
    ...{
      current,
      change,
      move: (patch) => void move(patch),
      arrive,
      still: runtime.still ?? (() => el('still').checked),
      busy: () => busy,
    },
    ...{ unpin: () => el('coast-unpin').click(), fail, told },
  });
  function furnished() {
    if (runtime.seeds)
      choices = createChoices({
        ...{
          canvas,
          seeds: runtime.seeds,
          answers: runtime.answers,
          opens: runtime.opens,
          within: runtime.within(),
          play,
        },
        ...{ current, fail, busy: () => busy },
      });
    play.add(runtime.kinds?.() ?? {});
    dirty = true;
    schedule();
    const shown = runtime.shownAt?.();
    if (firstAt === null || shown == null) return;
    message(openedWhen(firstAt, shown, runtime));
  }

  const close = () => {
    ui.close();
    unpin();
  };
  /** Whether a flick of an axis goes on: not once a practice has begun that moves the same thing. @param {string} axis */
  const momentum = (axis) =>
    el('momentum').checked &&
    !el('still').checked &&
    !(VIEW.includes(axis) ? owners.taken('view') : ['hour', 'date'].includes(axis) && owners.taken('hour'));
  const sun = {
    at() {
      const [az, alt] = body(view, 0).map((n) => (n * Math.PI) / 180);
      return [Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt)];
    },
    move(vector) {
      follow = null;
      void change({ sun: angles(vector) });
    },
  };
  const select = async (x, y, id) => {
    if (ui.waking()) return;
    if (id === undefined && choices?.press(x, y)) return;
    if (ui.compact()) ui.close();
    const way = direction(view, x, y, canvas.width, canvas.height);
    dirty = true;
    schedule();
    const found = await showSample(canvas, runtime, x, y, way);
    if (found?.thing?.touched) choices?.touch(found.thing);
    if (!found) return; // (something else was selected, or nothing, before the picture could say what this is)
    const { owner } = found;
    const [az, alt] = angles(way);
    const label = id ?? `${owner} · ${Math.round(az + 360) % 360}° / ${Math.round(alt)}°`;
    const selection = { id: id ?? label, label, x: x / devicePixelRatio, y: y / devicePixelRatio };
    el('selection').hidden = false;
    el('subject').textContent = label;
    const saved = viewOf(view);
    el('return-to').onclick = async () => {
      await restore(saved);
      ui.close();
      consciousness.present(selection);
    };
    el('reflect').onclick = () => ui.write();
    consciousness.select(selection);
  };
  const pin = (...at) => {
    select(...at).catch((error) => fail(error, 'Finding what was touched'));
  };
  for (const event of ['pointerdown', 'wheel', 'gesturestart'])
    canvas.addEventListener(event, () => {
      follow = null;
    });
  const cancel = navigate(canvas, current, change, pin, locked, {
    ...{ sun, momentum: () => momentum('pan') },
  });
  keys(current, change, locked, {
    play: play.toggleDay,
    close,
  });
  function reset() {
    cancel();
    close();
    el('coast-unpin').click();
    return change(opening);
  }
  el('reset').onclick = reset;
  window.addEventListener('resize', () => change({}));
  const menu = el('scores');
  function closeMenu() {
    menu.hidden = true;
    playButton.setAttribute('aria-expanded', 'false');
  }
  /** One of the menu's buttons. @param {string} name @param {() => void} run */
  function choice(name, run) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    button.onclick = () => {
      run();
      closeMenu();
      playButton.focus({ preventScroll: true });
    };
    return button;
  }
  /** where the nearest seed's stone is, for what begins from one */
  const home = () => {
    const homes = (runtime.seeds ?? []).filter((seed) => seed.stone).map((seed) => seed.home());
    return homes.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0] ?? [0, 0, 0];
  };
  playButton.onclick = () => {
    if (!menu.hidden) return closeMenu();
    const paused = play.day();
    const day = paused === null ? [] : [choice(paused ? 'Let the day go on' : 'Pause the day', play.toggleDay)];
    // (some wait for what plays them to be made)
    const scores = [...estuary.scores.anywhere, ...(study?.scores.here ?? []), ...(study?.playing ?? [])].filter(
      play.can,
    );
    const legend = /** @type {Element} */ (menu.querySelector('legend'));
    menu.replaceChildren(legend, ...day, ...scores.map((leaf) => choice(leaf.name, () => play.begin(leaf, home))));
    menu.hidden = false;
    playButton.setAttribute('aria-expanded', 'true');
    menu.querySelector('button')?.focus({ preventScroll: true });
  };
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.target instanceof Node && !menu.contains(event.target) && !playButton.contains(event.target))
        closeMenu();
    },
    true,
  );
  // Escape, before anything else that takes it: an open dialog, list or panel keeps its own; then it stops the newest that goes on;
  // then it leads back out of the seed's leaves. (The bar of the axes is always there, and is no such panel.)
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      // (in the field, it only leaves the field)
      if (event.target instanceof Element && event.target.id === 'say-line') return;
      if (!menu.hidden) closeMenu();
      else if (document.querySelector(OPEN) || !(play.processes.stopNewest() || choices?.escape())) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true },
  );
  el('coast-unpin').onclick = () => {
    unpin();
    runtime.unselect?.();
    consciousness.select(null);
    el('selection').hidden = true;
  };
  el('coast-ridge').oninput = () => change({ ridge: Number(el('coast-ridge').value) });
  el('coast-haze').oninput = () => change({ haze: Number(el('coast-haze').value) });
  for (const name of /** @type {const} */ (['ridge', 'haze'])) showSetting(el(`coast-${name}`), name in view);
  const controls = study ? mountainControls(study, runtime, change, fail) : null;
  const syncEye = eyeControls(change, cancel, unpin, current, momentum, {
    study,
    views: definition.views,
    following: () => follow,
    choose() {
      follow = null;
    },
    aim(index) {
      // (a practice that leads the view would turn away from it)
      play.motion.halt();
      follow = index;
      void change({});
    },
  });
  const syncTime = timeControls(definition, change);
  const snapshot = () => ({ ...definition, view: { ...view } });
  el('inspect').onclick = () => openScene(definition, view, runtime.written, fail);
  /** the last benchmark's time and stop, for the copied report */
  /** @type {{seconds: number, stopped: number|null}|null} */
  let lastRun = null;
  /** @param {string} text @param {() => void} onclick */
  function statusButton(text, onclick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.onclick = onclick;
    return button;
  }
  /** LOAD: Frame Pressure's smoothed loads, latest ms, frames in flight, the renderer's counters, frames drawn lately. */
  function loadSection() {
    const now = performance.now();
    const recent = drawTimes.filter((t) => now - t <= 2000).length;
    const counters = runtime.stats
      ? ['submissions', 'pipelineBuilds', 'readbacks', 'liveAllocations', 'bufferBytes', 'uploadedBytes']
          .filter((k) => k in runtime.stats)
          .map((k) => `${k} ${runtime.stats[k]}`)
          .join(' · ')
      : 'not available: this scene has no renderer counters';
    return [
      'LOAD (percent of the 16.7 ms frame budget)',
      formatNumbers(pressure.snapshot(), flight),
      `frames drawn in the last 2 s: ${recent}${recent > 0 && !moves() ? ' (nothing is changing)' : ''}`,
      `renderer ${counters}`,
    ];
  }
  /** VIEW, STILL FOR: each axis of the view with the time since it last changed, and since any did. */
  function stillSection() {
    const now = performance.now();
    const since = (key) => ((now - (changedAt[key] ?? born)) / 1000).toFixed(1);
    const axes = Object.keys(view).map(
      (key) =>
        `${key} ${typeof view[key] === 'number' ? Number(view[key].toFixed(2)) : JSON.stringify(view[key])} · unchanged for ${since(key)} s`,
    );
    const latest = Math.max(born, ...Object.values(changedAt));
    return [
      'VIEW, STILL FOR',
      ...axes,
      `view unchanged for ${((now - latest) / 1000).toFixed(1)} s`,
      `going on: ${
        play.processes
          .going()
          .map(({ name, time }) => name + (time.paused() ? ' (paused)' : ''))
          .join(', ') || 'nothing'
      }`,
    ];
  }
  /** The one text of everything: build, device, scene, view, time taken, then every message with its time. */
  function report() {
    const stats = runtime.target?.stats;
    const adapter = stats?.adapter;
    const gpuInfo = adapter
      ? ['vendor', 'architecture', 'device', 'description']
          .map((key) => `${key} ${adapter[key] || '(none)'}`)
          .join(' · ')
      : 'not available: this scene has no GPU target';
    const lines = [
      `Arising report · ${new Date().toISOString()}`,
      `build ${'BUILD_ID'}`,
      `page ${location.href}`,
      '',
      'DEVICE',
      `user agent ${navigator.userAgent}`,
      `screen ${screen.width} × ${screen.height} · devicePixelRatio ${window.devicePixelRatio} · canvas ${canvas.width} × ${canvas.height}`,
      `GPU ${gpuInfo}`,
      `timestamp-query ${runtime.target?.timestamp ? 'available' : 'not available'}`,
      '',
      `SCENE ${definition.id} (${definition.title})`,
      JSON.stringify(snapshot(), null, 2),
      '',
      ...loadSection(),
      '',
      ...stillSection(),
      '',
      'BENCHMARK',
      lastRun
        ? `time taken ${lastRun.seconds.toFixed(1)} s${lastRun.stopped ? ` · stopped at row ${lastRun.stopped}` : ''}`
        : 'not run in this session',
      '',
      `MESSAGES (${messages.length})`,
      ...messages.map(reported),
    ];
    return lines.join('\n');
  }
  reporter.current = report;
  /** Copy the report. The text is built and written in the click itself: iOS wants the user's gesture, with no await first. */
  function copyReport(copied) {
    copyText(report(), status, copied);
  }
  async function benchmark() {
    cancel();
    if (busy || draining) throw new Error('The previous benchmark is still using the GPU. Wait or reload the scene.');
    owners.act('hour');
    ui.close();
    unpin();
    consciousness.busy(true);
    busy = true;
    monitor.stage('Benchmark');
    const controlsToPause = [el('forms-toggle'), el('orient-toggle'), el('thought-content')];
    for (const control of controlsToPause) control.inert = true;
    el('reset').disabled = true;
    status.onclick = null;
    const stopper = new AbortController();
    const progress = document.createElement('span');
    progress.textContent = 'Benchmark · starting';
    status.replaceChildren(
      progress,
      ' ',
      statusButton('Stop', () => stopper.abort('stopped with the Stop button')),
    );
    const onHidden = () => {
      if (document.visibilityState === 'hidden') stopper.abort('the page was hidden');
    };
    document.addEventListener('visibilitychange', onHidden);
    const { signal } = stopper;
    const stopped = new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
    // Do not hold the controls for a browser permission or a late lock release.
    const awake = navigator.wakeLock?.request('screen').catch((error) => {
      message(`Screen wake lock refused: ${error}. Keep the screen awake by hand during the benchmark.`);
    });
    if (!awake) message('Screen wake lock is unavailable. Keep the screen awake by hand during the benchmark.');
    const started = performance.now();
    let row = 1;
    let measuring;
    try {
      const setup = Promise.all([import('./eye-test.js'), controls?.pending, runtime.furnished, runtime.idle()]);
      const [bench] = await Promise.race([setup, stopped]);
      signal.throwIfAborted();
      measuring = bench.measure(runtime, canvas, view, {
        signal,
        sample: monitor.sample,
        progress: (at, rows) => {
          row = at;
          progress.textContent = `Benchmark · row ${at} of ${rows}`;
          monitor.stage(progress.textContent);
        },
      });
      const result = { build: 'BUILD_ID', scene: definition.id, ...(await Promise.race([measuring, stopped])) };
      lastRun = { seconds: (performance.now() - started) / 1000, stopped: null };
      message(`${definition.title} · ${result.build}\n${result.summary}`);
      return result;
    } catch (error) {
      if (!signal.aborted || error !== signal.reason) throw error;
      lastRun = { seconds: (performance.now() - started) / 1000, stopped: row };
      message(`Benchmark stopped at row ${row}: ${error}.`);
      // Only the timed run changes renderer switches. Keep its finally blocks ahead of the next viewer frame.
      if (measuring) {
        draining = true;
        measuring
          .catch((late) => {
            if (late !== signal.reason) fail(late, 'Stopping the benchmark');
          })
          .then(() => runtime.idle())
          .then(() => {
            draining = false;
            monitor.stage('');
            schedule();
          })
          .catch((late) => fail(late, 'Waiting for the GPU after Stop. Reload the scene'));
      }
      return { ...lastRun, results: [] };
    } finally {
      document.removeEventListener('visibilitychange', onHidden);
      awake
        ?.then((lock) => lock?.release())
        .catch((error) => message(`Could not release the screen wake lock: ${error}`));
      consciousness.busy(false);
      busy = false;
      monitor.stage(draining ? 'Waiting for the GPU after Stop. Reload if the wait continues' : '');
      for (const control of controlsToPause) control.inert = false;
      el('reset').disabled = false;
      status.textContent = '';
      dirty = true;
      schedule();
    }
  }
  document.body.classList.add('headland');
  monitor.stage('');
  el('headland').classList.remove('loading');
  status.textContent = '';
  drawIfChanged();
  /** what reads a line said to the scene, once one has been @type {ReturnType<typeof import('./saying.js').createSaying>|null} */
  let saying = null;
  const kept = createKept(definition.id);
  const sayingFrom = () =>
    Promise.all([
      ...[import('./saying.js'), import('./reading.js')],
      ...[runtime.written.read(), runtime.written.library()],
    ]).then(([{ createSaying }, { askReader }, source, library]) =>
      createSaying({
        ...{ reader: askReader(source, library), current: () => view, motion: play.motion, room: runtime.room, kept },
        async show(added) {
          await runtime.furnished; // (what draws them is made by then)
          await runtime.show(added);
          dirty = true;
          schedule();
        },
        play: {
          ...{ can: play.can },
          begin: (leaf) => play.begin(leaf, home, { told: true }),
        },
      }),
    );
  /** What lines added to the scene before stands there again. (The language comes for it only if there is any.) */
  function addAgain() {
    if (!runtime.written || kept.read().parts.length === 0) return;
    saying ??= sayingFrom();
    saying.catch((error) => {
      saying = null; // (the next line asks for it again)
      fail(error, 'Adding what you said before to the scene');
    });
  }
  /** Say a line of the language to the scene; it gives what changes, or fails with what was wrong (saying.js). The line and
   * its answer are two lines of the conversation, whoever says it. `by`: the first of them, if it is there already.
   * @param {string} line @param {import('./messages.js').Message} [by] */
  async function say(line, by = said(String(line))) {
    const refuse = (/** @type {string} */ why, /** @type {unknown} */ cause = undefined) => {
      answered(by, why, { wrong: true, ...(cause ? { more: storyOf(cause) } : {}) });
      return new Error(why, { cause });
    };
    if (!runtime.written || !definition.wind)
      throw refuse(`${definition.title} has no weather to speak to. Open ?eye and say it there.`);
    saying ??= sayingFrom();
    // (one that did not load is asked for again by the next line)
    const read = await saying.catch((error) => {
      saying = null;
      throw refuse(`The language did not load, so the line was not read. Say it again. ${error}`, error);
    });
    if (busy) throw refuse('A benchmark is running. Say the line when it is done.');
    play.processes.giveWay();
    return read(line, by);
  }
  if (runtime.written && definition.wind) consciousness.listens(say);
  const api = {
    say,
    result: /** @type {unknown} */ (undefined),
    report,
    build: 'BUILD_ID',
    study: definition.id,
    snapshot,
    ...runtime.api,
    diagnostics: () => ({
      ...runtime.stats,
      ...runtime.diagnostics?.(),
      view: { ...view },
      inFlight: flight,
    }),
    setObservation: (patch) => {
      if (busy) throw new Error('Benchmark in progress');
      validatePatch(patch, opening);
      return change(patch);
    },
    drawIfChanged,
    benchmark,
    reset,
  };
  Object.assign(window, { arising: api });
  reconnected((was) => {
    validatePatch(was, opening);
    void change(was);
  });
  const ready = () => message(`${definition.title} ready · ${api.build}`);
  if (runtime.furnished) {
    message('Controls available. Preparing scene layers…');
    monitor.preparing(true);
    runtime.furnished
      .then(() => {
        if (deviceLost) return;
        furnished();
        addAgain();
        if (study) play.open(study.playing, home, query.has('benchmark'));
        ready();
      })
      .catch((error) => fail(error, 'Preparing scene layers'))
      .finally(() => monitor.preparing(false));
  } else ready();
  enableReport(report);
  if (!definition.benchmark) el('run-benchmark').hidden = true;
  else
    el('run-benchmark').onclick = () =>
      showBenchmark(api, copyReport).catch((error) => fail(error, 'Running the benchmark'));
  if (query.has('benchmark')) {
    if (definition.benchmark) await showBenchmark(api, copyReport);
    else message(`${definition.title} has no benchmark. Open ?eye&benchmark: only that scene has one.`);
  }
}
const COPY_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>';
const CHECK_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>';
/** Show the check in a copy button for 1.5 s, then its own icon again. One timer per button, restarted by a second click. */
function flashCheck(button, icon) {
  clearTimeout(button.checkTimer);
  button.innerHTML = CHECK_ICON;
  button.checkTimer = setTimeout(() => {
    button.innerHTML = icon;
  }, 1500);
}
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
/** @param {string} label @param {string} icon @param {(event: MouseEvent) => void} onclick */
function iconButton(label, icon, onclick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = icon;
  button.onclick = onclick;
  return button;
}
/** The viewer's `report()`, once it exists: a failure bar copies it. */
/** @type {{current: (() => string) | null}} */
const reporter = { current: null };
export function enableReport(report) {
  const button = el('copy');
  button.onclick = () => copyText(report(), el('status'), () => flashCheck(button, COPY_ICON));
}
/** Copy `text`; if the browser refuses, say so in Messages and show it in a box in `status` to copy by hand. */
function copyText(text, status, copied) {
  const failed = (reason) => {
    message(`Could not copy the report: ${reason}. It is shown in the box to select and copy by hand.`);
    const box = document.createElement('textarea');
    box.readOnly = true;
    box.rows = 12;
    box.value = text;
    status.append(box);
    box.select();
  };
  if (!navigator.clipboard) return failed('this browser has no clipboard');
  navigator.clipboard.writeText(text).then(
    () => {
      message(`Report copied (${text.length} characters)`);
      copied?.();
    },
    (error) => failed(error?.message ?? String(error)),
  );
}
/** the words of the failure bar, while it shows @type {HTMLElement | undefined} */
let failureText;
/** The failure bar: one short line, a ghost copy icon (the whole report, Messages included) and a ghost close icon. `fallback` builds the report when the viewer has none yet. */
export function showFailureBar(line, fallback) {
  const status = el('status');
  status.onclick = null;
  // (an error that repeats changes the words alone: new buttons each time could never be pressed)
  if (failureText?.isConnected) {
    failureText.textContent = line;
    return;
  }
  failureText = fillStatusBar(status, line, (done) => copyText((reporter.current ?? fallback)(), status, done));
}
/** The status bar's one shape: a ghost close icon, one short line and a ghost copy icon; `copy(done)` copies and calls `done` on success. It gives the line's element. */
function fillStatusBar(status, line, copy) {
  const text = document.createElement('span');
  text.textContent = line;
  const actions = document.createElement('span');
  actions.className = 'actions';
  actions.append(
    iconButton('Copy report', COPY_ICON, (event) => {
      const button = event.currentTarget;
      copy(() => flashCheck(button, COPY_ICON));
    }),
  );
  const close = iconButton('Close', CLOSE_ICON, () => {
    status.textContent = '';
  });
  close.classList.add('close');
  status.replaceChildren(close, text, ' ', actions);
  return text;
}
async function showBenchmark(api, copyReport) {
  const status = el('status');
  api.result = undefined;
  const result = await api.benchmark();
  api.result = result;
  fillStatusBar(
    status,
    result.stopped ? `Benchmark stopped at row ${result.stopped}` : 'Benchmark complete',
    copyReport,
  );
}

/** @param {HTMLInputElement} input @param {boolean} show */
function showSetting(input, show) {
  const label = input.closest('label');
  if (label) label.hidden = !show;
}
/** @param {import('./scenes.js').Scene} scene */
function timeControls(scene, change) {
  const orbit = !scene.terrain;
  showSetting(el('brightness'), orbit);
  el('brightness').oninput = () => change({ brightness: Number(el('brightness').value) });
  el('orbit').onclick = () => change({ sun: null });
  return (v) => {
    el('orbit').hidden = !v.sun;
    if (orbit) {
      el('brightness').value = v.brightness;
      el('glow').value = `${Math.round(v.brightness * 100)}%`;
    }
  };
}
