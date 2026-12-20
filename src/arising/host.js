import init, { Sky } from './arising.js';
import { createDraw } from './draw.js';

const el = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas');
const message = el('status');
function fail(error) {
  message.textContent = String(error);
}
window.addEventListener('unhandledrejection', (event) => fail(event.reason));
window.addEventListener('error', (event) => fail(event.message));
const query = new URLSearchParams(location.search);
const eye = query.has('eye');
const invisible = eye || query.has('invisible');
const mountains = invisible || query.has('mountains');
const headland = mountains || query.has('headland');
const first = query.has('first') || query.has('bench');
const day = !first && !query.has('moons') && !query.has('replay');
const opening = { yaw: 0, pitch: 10, elevation: first ? 1.8 : -6 };
function studies() {
  const title = el('study'),
    menu = el('studies');
  const index = eye ? 6 : invisible ? 5 : mountains ? 4 : headland ? 3 : day ? 2 : first ? 0 : 1;
  const name = [
    'First light',
    'Two moons',
    'Day & night',
    'The Headland',
    'Mountains',
    'Invisible Mountain',
    'The Eye',
  ][index];
  title.textContent = name;
  document.title = `${name} · Arising`;
  canvas.setAttribute(
    'aria-label',
    eye
      ? 'Drag or scroll to look around. Pinch to zoom. Tap to sample.'
      : day
        ? 'Drag to look around. Pinch or scroll to zoom. Tap to sample light.'
        : first
          ? canvas.getAttribute('aria-label')
          : 'Two moons. Drag a moon to move it, tap to edit, or swipe the sky to turn.',
  );
  menu.children[index].setAttribute('aria-current', 'page');
  function toggle(open) {
    menu.hidden = !open;
    title.setAttribute('aria-expanded', String(open));
  }
  title.onclick = (e) => {
    e.preventDefault();
    toggle(menu.hidden);
  };
  document.addEventListener('pointerdown', (e) => {
    if (!menu.contains(e.target) && e.target !== title) toggle(false);
  });
}

function keyboard(current, locked, setObservation, reset) {
  window.addEventListener('keydown', (e) => {
    if (locked() || e.target.matches('input,textarea,select')) return;
    const view = current();
    const step = e.shiftKey ? 0.1 : 1;
    switch (e.key) {
      case 'ArrowRight':
        setObservation({ yaw: view.yaw + step });
        break;
      case 'ArrowLeft':
        setObservation({ yaw: view.yaw - step });
        break;
      case 'ArrowUp':
        setObservation({ elevation: Math.min(30, view.elevation + step) });
        break;
      case 'ArrowDown':
        setObservation({ elevation: Math.max(-12, view.elevation - step) });
        break;
      case 'Home':
        reset();
        break;
      case 'Escape':
        el('close').click();
        break;
      default:
        return;
    }
    e.preventDefault();
  });
}
const px = () => canvas.width / canvas.clientWidth;
const py = () => canvas.height / canvas.clientHeight;
function makeProbe(sky, compareProbe, locked) {
  let pinned,
    revision = 0;
  function row(label, rgb) {
    const hex =
      '#' +
      Array.from(rgb, (c) => c.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    const line = document.createElement('span'),
      chip = document.createElement('i');
    chip.style.backgroundColor = hex;
    line.append(chip, `${label} ${hex}`);
    return line;
  }
  function showPin() {
    revision++;
    el('probe').hidden = !pinned;
    for (const hint of document.querySelectorAll('footer > span')) hint.hidden = !first || !!pinned;
    const [x, y] = pinned ? sky.project(pinned) : [];
    const visible = x >= 0 && y >= 0 && x < canvas.width && y < canvas.height;
    el('pin').hidden = !visible;
    el('compare').disabled = !visible;
    if (!pinned) return;
    const result = el('result');
    result.replaceChildren(row('CPU', sky.colour(pinned)));
    if (visible) {
      el('pin').style.left = `${x / px()}px`;
      el('pin').style.top = `${y / py()}px`;
    } else result.append('Offscreen');
  }

  el('compare').onclick = async () => {
    if (locked() || !pinned) return;
    const stamp = revision;
    const [x, y] = sky.project(pinned).map(Math.floor);
    const cpu = sky.pixel(x, y);
    el('compare').disabled = true;
    try {
      const [gpu] = await compareProbe([[x, y]]);
      if (stamp === revision) el('result').replaceChildren(row('CPU', cpu), row('GPU', gpu));
    } finally {
      if (stamp === revision) el('compare').disabled = false;
    }
  };
  el('close').onclick = () => {
    pinned = null;
    showPin();
  };
  return {
    showPin,
    pin(d) {
      pinned = d;
    },
  };
}
function gestures(sky, editor, probe, locked, current, setObservation) {
  let gesture;
  canvas.onpointerdown = (e) => {
    if (locked() || gesture || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = sky.sun();
    gesture = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      yaw: current().yaw,
      moon: editor?.hit(e.clientX * px(), e.clientY * py()),
      sunY: y,
      near: Math.hypot(x / px() - e.clientX, y / py() - e.clientY) < 48,
    };
  };
  canvas.onpointermove = (e) => {
    const g = gesture;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (g.moon) {
      if (!g.mode && Math.hypot(dx, dy) >= 4) g.mode = 'move';
      if (g.mode) editor.move(g.moon, dx * px(), dy * py(), g);
      return;
    }
    if (!g.mode && Math.hypot(dx, dy) >= 4)
      g.mode =
        (g.near || (current().elevation < 0 && Number.isFinite(g.sunY))) && Math.abs(dy) > Math.abs(dx)
          ? 'lift'
          : 'turn';
    if (g.mode === 'lift') setObservation({ elevation: sky.elevation(g.sunY + dy * py()) });
    if (g.mode === 'turn') setObservation({ yaw: g.yaw - sky.turn(dx * px()) });
  };
  canvas.onpointerup = (e) => {
    if (gesture?.id !== e.pointerId) return;
    if (!gesture.mode && gesture.moon) {
      probe.pin(null);
      probe.showPin();
      editor.select(gesture.moon.id);
    } else if (!gesture.mode) {
      editor?.dismiss();
      probe.pin(sky.direction(Math.floor(e.clientX * px()) + 0.5, Math.floor(e.clientY * py()) + 0.5));
      probe.showPin();
    }
    gesture = null;
  };
  canvas.onlostpointercapture = () => {
    gesture = null;
  };
  return () => {
    gesture = null;
  };
}
async function start() {
  await init();
  studies();
  if (headland) {
    const { startHeadland } = await import('./headland.js');
    await startHeadland(canvas, fail);
    return;
  }
  if (day) {
    const { startDay } = await import('./clock.js');
    await startDay(canvas, makeProbe, fail);
    return;
  }
  const sky = first ? new Sky() : Sky.moons();
  let view = opening;
  let uniforms = sky.observe(1, 1, 0, 0, 0);
  const renderer = await createDraw(canvas, sky.code(), uniforms, fail);
  let dirty = true,
    scheduled = false,
    busy = false,
    inFlight = 0;
  function schedule() {
    if (scheduled || busy || inFlight >= 2) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      drawIfChanged();
    });
  }
  function setObservation(values) {
    const { yaw, pitch, elevation } = { ...view, ...values };
    if (
      ![yaw, pitch, elevation].every(Number.isFinite) ||
      Math.abs(pitch) > 80 ||
      Math.abs(yaw) > 1e8 ||
      elevation < -12 ||
      elevation > 30
    )
      throw new RangeError('Invalid sky observation');
    view = { yaw, pitch, elevation };
    dirty = true;
    schedule();
  }
  function drawIfChanged() {
    if (!dirty || busy || inFlight >= 2) return false;
    dirty = false;
    const w = Math.round(canvas.clientWidth * devicePixelRatio),
      h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    editor?.upload();
    uniforms = sky.observe(w, h, view.yaw, view.pitch, view.elevation);
    el('angle').textContent = `${view.elevation.toFixed(1)}°`;
    editor?.mark();
    probe.showPin();
    const sent = renderer.draw(uniforms);
    if (sent) {
      inFlight++;
      renderer.idle().finally(() => {
        inFlight--;
        if (dirty) schedule();
      });
    }
    return sent;
  }
  function compareProbe(points) {
    return renderer.compare(uniforms, canvas.width, canvas.height, points);
  }
  const probe = makeProbe(sky, compareProbe, () => busy);
  const editor = first
    ? null
    : (await import('./studio.js')).studio(
        sky,
        canvas,
        () => setObservation({}),
        () => view,
      );
  function reset() {
    editor?.reset();
    probe.pin(null);
    cancel();
    setObservation(opening);
  }
  el('reset').onclick = reset;
  const cancel = gestures(
    sky,
    editor,
    probe,
    () => busy,
    () => view,
    setObservation,
  );
  keyboard(
    () => view,
    () => busy,
    setObservation,
    reset,
  );
  window.addEventListener('resize', () => setObservation({}));
  async function replay() {
    if (busy) throw new Error('Replay already running');
    busy = true;
    cancel();
    message.textContent = first ? 'Checking First light…' : 'Checking Two moons…';
    try {
      await renderer.idle();
      if (editor) {
        const test = await import('./moon-replay.js');
        return { build: 'BUILD_ID', scene: 'two-moons', ...(await test.replay(Sky.moons(), renderer, canvas)) };
      }
      const test = await import('./replay.js');
      return {
        build: 'BUILD_ID',
        scene: 'first-light',
        ...(await test.replay(sky, renderer, canvas, test.directShader(sky.code()))),
      };
    } finally {
      busy = false;
      message.textContent = '';
      setObservation({});
    }
  }
  message.textContent = '';
  drawIfChanged();
  window.arising = {
    scene: editor?.api,
    build: 'BUILD_ID',
    setObservation,
    drawIfChanged,
    compareProbe,
    replay,
    reset,
    sample(d) {
      if (d.length !== 3 || !Array.from(d).every(Number.isFinite) || Math.abs(Math.hypot(...d) - 1) > 0.001)
        throw new RangeError('Expected a unit direction');
      return sky.sample(new Float32Array(d));
    },
    diagnostics: () => ({
      ...renderer.stats,
      view,
      inFlight,
      stats: [...sky.stats()],
      plan: sky.dump(),
      sun: [...sky.sun()],
    }),
  };
}
async function launch() {
  await start();
  if (query.has('replay') && !first) {
    const report = await window.arising.replay();
    window.arising.report = report;
    message.textContent = [
      `Two moons · ${report.build} · ${report.resolution.join(' × ')}`,
      `${report.rounds} edit sequences · ${report.pipelines} new pipelines`,
      `Max channel difference ${report.maxError}`,
      `${report.method} · median / p95 ms`,
      ...report.measurements.map(
        ({ count, draw }) =>
          `${count} ${count === 1 ? 'moon' : 'moons'}   ${draw.medianMs.toFixed(3)} / ${draw.p95Ms.toFixed(3)}`,
      ),
      'Tap to close',
    ].join('\n');
    message.onclick = () => {
      message.textContent = '';
    };
    return;
  }
  if (!query.has('bench')) return;
  const report = await window.arising.replay();
  window.arising.report = report;
  const { timings, ordinaryFrames: f, comparisons } = report;
  const stats = ({ draw }) => [draw.medianMs, draw.p95Ms].map((n) => n.toFixed(3)).join(' / ');
  message.textContent = [
    `First light · ${report.build} · ${report.resolution.join(' × ')}`,
    `${timings.method} (median / p95 ms)`,
    `Generated ${stats(timings.generated)}`,
    `Direct ${stats(timings.direct)}`,
    `Max channel difference ${Math.max(...comparisons.map((c) => c.maxChannelError))}`,
    `${f.submissions} frames · ${f.idleSubmissions} idle draws`,
    `${f.pipelineBuilds} builds · ${f.readbacks} reads · ${f.liveAllocations} allocation change`,
    'Tap to close',
  ].join('\n');
  message.onclick = () => {
    message.textContent = '';
    message.onclick = null;
  };
}
launch().catch(fail);
