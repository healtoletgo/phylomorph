import { gestures } from './clock.js';
import { createCoast, opening } from './coast.js';

const el = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const dusk = 20.5;
const early = 18.5;

function syncControls(view) {
  const bearing = Math.round((((view.yaw + 301) % 360) + 360) % 360) % 360;
  const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(bearing / 45) % 8];
  el('angle').textContent = `${bearing}° ${cardinal}`;
  const minute = Math.round(view.hour * 60);
  el('coast-hour').value = minute;
  el('coast-time').textContent = `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`;
  for (const id of ['ridge', 'haze']) {
    const input = el(`coast-${id}`);
    input.value = view[id];
    input.nextElementSibling.textContent = `${view[id].toFixed(2)}×`;
  }
}

function validate(view) {
  const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  if (
    !within(view.yaw, -1e8, 1e8) ||
    !within(view.pitch, -89, 89) ||
    !within(view.fov, 1, 120) ||
    !within(view.hour, 15, 21) ||
    !within(view.ridge, 0.25, 2) ||
    !within(view.haze, 0, 3) ||
    !within(view.tint, 0, 3)
  )
    throw new RangeError('Invalid headland observation');
}

function showSample(canvas, scene, x, y) {
  const px = Math.min(canvas.width - 1, Math.max(0, Math.floor(x)));
  const py = Math.min(canvas.height - 1, Math.max(0, Math.floor(y)));
  const { owner, distance, rgb, transmission } = scene.probe(px, py);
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
  detail.append(chip, distance > 0 ? `${hex} · Air transmission ${(100 * transmission).toFixed(1)}%` : hex);
  el('coast-sample').replaceChildren(name, detail);
  const pin = el('coast-pin');
  pin.style.left = `${(x * canvas.clientWidth) / canvas.width}px`;
  pin.style.top = `${(y * canvas.clientHeight) / canvas.height}px`;
  pin.hidden = false;
  el('coast-probe').hidden = false;
}

export async function startHeadland(canvas, fail) {
  const retained = !query.has('direct');
  const scene = await createCoast(canvas, fail, retained);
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
    view = next;
    unpin();
    dirty = true;
    schedule();
  }
  function setPlaying(playing) {
    playButton.setAttribute('aria-label', playing ? 'Pause sunset' : 'Play sunset');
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
    clock = { hour, start: performance.now() };
    unpin();
    setPlaying(true);
    schedule();
  }
  function drawIfChanged() {
    if (busy || flight >= 2 || (!dirty && !clock)) return false;
    const w = Math.round(canvas.clientWidth * devicePixelRatio);
    const h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    if (clock) {
      const hour = Math.min(dusk, clock.hour + (performance.now() - clock.start) / 12000);
      view = { ...view, hour };
      if (hour === dusk) stop();
    }
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    syncControls(view);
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

  gestures(
    canvas,
    () => view,
    change,
    (x, y) => {
      stop();
      toggleOptions(false);
      showSample(canvas, scene, x, y);
    },
    () => busy,
    {
      play,
      close: () => {
        toggleOptions(false);
        unpin();
      },
    },
  );
  const reset = () => {
    stop();
    toggleOptions(false);
    change(opening);
  };
  el('reset').onclick = reset;
  window.addEventListener('resize', () => change({}));
  playButton.onclick = play;
  settings.onclick = () => toggleOptions(options.hidden);
  el('coast-unpin').onclick = unpin;
  el('coast-hour').oninput = (e) => {
    stop();
    change({ hour: Number(e.target.value) / 60 });
  };
  el('coast-ridge').oninput = (e) => change({ ridge: Number(e.target.value) });
  el('coast-haze').oninput = (e) => change({ haze: Number(e.target.value) });
  const mode = el('coast-mode');
  mode.href = retained ? '?headland&direct' : '?headland';
  mode.textContent = retained ? 'Try direct rendering' : 'Try retained visibility';

  async function replay() {
    if (busy) throw new Error('Headland replay already running');
    stop();
    unpin();
    busy = true;
    status.onclick = null;
    status.textContent = 'Comparing direct and retained visibility…';
    try {
      await scene.idle();
      const { compare } = await import('./coast-test.js');
      return {
        build: 'BUILD_ID',
        scene: 'headland',
        ...(await compare(scene.target, canvas)),
      };
    } finally {
      busy = false;
      status.textContent = '';
      change({});
    }
  }

  document.body.classList.add('headland');
  el('angle').title = 'Bearing east of north';
  el('headland').hidden = false;
  status.textContent = '';
  drawIfChanged();
  window.arising = {
    build: 'BUILD_ID',
    scene: 'headland',
    diagnostics: () => ({ ...scene.stats, view: { ...view }, retained, inFlight: flight }),
    setObservation: change,
    drawIfChanged,
    replay,
    reset,
  };
  if (query.has('test')) {
    const report = await replay();
    window.arising.report = report;
    status.textContent = `The Headland · ${report.build}\n${report.summary}\nTap to close`;
    status.onclick = () => {
      status.textContent = '';
      status.onclick = null;
    };
  }
}
