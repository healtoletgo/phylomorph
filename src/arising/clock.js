import { DaySky } from './arising.js';
import { createDraw } from './draw.js';

const el = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const second = query.has('pair');
const opening = {
  yaw: second ? 210 : 299,
  pitch: second ? 30 : 12,
  fov: 52,
  date: '2026-06-21',
  hour: second ? 19.5 : 19.1,
  latitude: 40,
  brightness: 1,
  animation: 0,
};
const dayMs = 86400000;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const two = (x) => String(x).padStart(2, '0');
export function observe(sky, w, h, v) {
  return sky.observe(
    new Float64Array([w, h, v.yaw, v.pitch, v.fov, Date.parse(v.date) / dayMs, v.hour, v.latitude, v.brightness, 23]),
  );
}
export function advance(initial, elapsed, rate) {
  const animation = initial.animation + elapsed / 1000;
  if (rate === 'sweep') return { animation, hour: 12 - 6 * Math.cos((elapsed * Math.PI) / 12000) };
  const total = initial.hour + (elapsed * (rate === 'cycle' ? 1440 : Number(rate))) / 3600000;
  const days = Math.floor(total / 24);
  return { animation, date: iso(Date.parse(initial.date) + days * dayMs), hour: total - days * 24 };
}
function controls(current, change, play, stop, aim) {
  const options = el('options');
  function toggle(open) {
    options.hidden = !open;
    el('settings').setAttribute('aria-expanded', String(open));
  }
  el('doneDay').onclick = () => toggle(false);
  el('hour').oninput = (e) => {
    stop();
    change({ hour: Number(e.target.value) / 60 });
  };
  el('date').onchange = (e) => {
    stop();
    if (e.target.value && e.target.validity.valid) change({ date: e.target.value });
    else e.target.value = current().date;
  };
  el('lat').oninput = (e) => change({ latitude: Number(e.target.value) });
  el('zoom').oninput = (e) => change({ fov: 52 / Number(e.target.value) });
  el('brightness').oninput = (e) => change({ brightness: Number(e.target.value) });
  el('play').onclick = play;
  el('rate').onchange = () => {
    stop();
    play();
  };
  el('sunAim').onclick = () => aim(0);
  el('moonAim').onclick = () => aim(1);
  el('starsAim').onclick = () => {
    stop();
    change({ hour: 0, yaw: 175, pitch: 37, fov: 52 });
  };
  if (second) {
    el('pair').href = './';
    el('pair').textContent = 'Return to a single moon ↗';
  }
  el('clock').hidden = false;
  const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  function update(v) {
    const yaw = Math.round(((v.yaw % 360) + 360) % 360) % 360;
    const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(yaw / 45) % 8];
    el('angle').textContent = `${yaw}° ${cardinal}`;
    el('angle').title = 'Bearing east of north';
    const minute = Math.floor(v.hour * 60 + 1e-7);
    el('time').textContent = `${two(Math.floor(minute / 60))}:${two(minute % 60)}`;
    const lat = `${Math.abs(v.latitude)}°${v.latitude < 0 ? 'S' : 'N'}`;
    el('stamp').textContent = `${format.format(Date.parse(v.date))} · ${lat}`;
    el('hour').value = minute;
    if (options.hidden) return;
    el('date').value = v.date;
    el('lat').value = v.latitude;
    el('latitude').textContent = lat;
    el('zoom').value = 52 / v.fov;
    el('magnification').textContent = `${(52 / v.fov).toFixed(1)}×`;
    el('brightness').value = v.brightness;
    el('glow').textContent = `${Math.round(v.brightness * 100)}%`;
  }
  el('settings').onclick = () => {
    toggle(options.hidden);
    update(current());
  };
  return { update, close: () => toggle(false) };
}
export function gestures(canvas, current, change, pin, locked, shortcuts) {
  const touches = new Map();
  let base;
  function begin() {
    const [one, other] = touches.values();
    if (!one) {
      base = null;
      return;
    }
    base = {
      ...current(),
      x: one.x,
      y: one.y,
      drag: one.drag,
      span: other ? Math.hypot(one.x - other.x, one.y - other.y) : 0,
    };
  }
  canvas.onpointerdown = (e) => {
    if (locked() || e.button !== 0 || touches.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, drag: false });
    if (touches.size === 2) for (const t of touches.values()) t.drag = true;
    begin();
  };
  canvas.onpointermove = (e) => {
    const t = touches.get(e.pointerId);
    if (!t) return;
    t.x = e.clientX;
    t.y = e.clientY;
    const dx = t.x - base.x,
      dy = t.y - base.y;
    if (touches.size === 2) {
      const [p, q] = touches.values();
      change({
        fov: clamp(
          (base.fov * base.span) / Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)),
          5.2,
          shortcuts?.maxFov ?? 52,
        ),
      });
    } else if (t.drag || Math.hypot(dx, dy) > 3) {
      t.drag = true;
      const angle = Math.PI / 180;
      const scale = (2 * Math.tan((base.fov * angle) / 2)) / canvas.clientHeight;
      change({
        yaw: base.yaw - Math.atan(dx * scale) / angle / Math.max(0.18, Math.cos(base.pitch * angle)),
        pitch: clamp(base.pitch + Math.atan(dy * scale) / angle, -89, 89),
      });
    }
  };
  canvas.onpointerup = (e) => {
    const t = touches.get(e.pointerId);
    if (t && !t.drag) pin((t.x * canvas.width) / canvas.clientWidth, (t.y * canvas.height) / canvas.clientHeight);
    touches.delete(e.pointerId);
    begin();
  };
  canvas.onlostpointercapture = (e) => {
    if (touches.delete(e.pointerId)) begin();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (!locked()) change({ fov: clamp(current().fov * Math.exp(e.deltaY * 0.002), 5.2, shortcuts?.maxFov ?? 52) });
  };
  keys(current, change, locked, shortcuts);
}
export function keys(current, change, locked, shortcuts) {
  window.addEventListener('keydown', (e) => {
    if (locked() || e.target.matches('input,select,button')) return;
    const v = current();
    const step = v.fov / 15;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      change({ yaw: v.yaw + (e.key === 'ArrowLeft' ? -step : step) });
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp')
      change({ pitch: clamp(v.pitch + (e.key === 'ArrowUp' ? step : -step), -89, 89) });
    else if (e.key === 'Home') el('reset').click();
    else if (e.key === ' ') {
      if (shortcuts) shortcuts.play();
      else el('play').click();
    } else if (e.key === 'Escape') {
      if (shortcuts) shortcuts.close();
      else {
        el('doneDay').click();
        el('close').click();
      }
    } else return;
    e.preventDefault();
  });
}
function validate(v) {
  const within = (n, l, h) => Number.isFinite(n) && n >= l && n <= h;
  if (
    !within(v.yaw, -1e8, 1e8) ||
    !within(v.pitch, -90, 90) ||
    !within(v.fov, 1, 120) ||
    !within(v.latitude, -90, 90) ||
    !within(v.brightness, 0, 3) ||
    !within(v.hour, 0, 24) ||
    v.hour === 24 ||
    !Number.isFinite(v.animation) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v.date) ||
    !Number.isFinite(Date.parse(v.date)) ||
    iso(Date.parse(v.date)) !== v.date
  )
    throw new RangeError('Invalid sky observation');
}
export async function startDay(canvas, makeProbe, fail) {
  document.body.classList.add('day');
  const direct = query.has('direct'),
    daylight = query.has('daylight');
  const sky = new DaySky(second, direct, daylight);
  const [width, height] = DaySky.resolution();
  const spec = direct || daylight ? null : { source: DaySky.field(), width, height, seed: 23 };
  let view = opening;
  let uniforms = observe(sky, 1, 1, view);
  const renderer = await createDraw(canvas, sky.code(), uniforms, fail, spec);
  let busy = false,
    flight = 0,
    dirty = true,
    scheduled = false,
    clock = null,
    follow = null;
  const current = () => view;
  function schedule() {
    if (scheduled || busy || flight >= 2) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      drawIfChanged();
    });
  }
  function change(values) {
    const next = { ...view, ...values };
    validate(next);
    if ('yaw' in values || 'pitch' in values) follow = null;
    view = next;
    dirty = true;
    schedule();
  }
  function stop() {
    clock = null;
    el('play').setAttribute('aria-label', 'Play');
    el('play').querySelector('path').setAttribute('d', 'M7 4 20 12 7 20Z');
  }
  function play() {
    if (clock) {
      stop();
      return;
    }
    clock = { initial: view, start: performance.now(), rate: el('rate').value };
    el('play').setAttribute('aria-label', 'Pause');
    el('play').querySelector('path').setAttribute('d', 'M6 4h4v16H6ZM14 4h4v16h-4Z');
    schedule();
  }
  const compareProbe = (points) => renderer.compare(uniforms, canvas.width, canvas.height, points);
  const probe = makeProbe(sky, compareProbe, () => busy);
  const panel = controls(current, change, play, stop, (i) => {
    follow = i;
    if (sky.body(i)[1] < 0) {
      stop();
      // Find the next above-horizon position on this date, preferring a dark sky for the Moon.
      let best = -Infinity,
        hour = view.hour;
      for (let j = 0; j < 48; j++) {
        observe(sky, 1, 1, { ...view, hour: j / 2 });
        const score = sky.body(i)[1] - (i === 1 ? Math.max(0, sky.body(0)[1] + 10) * 2 : 0);
        if (score > best) {
          best = score;
          hour = j / 2;
        }
      }
      change({ hour });
    }
    dirty = true;
    schedule();
  });
  function drawIfChanged() {
    if (busy || flight >= 2 || (!dirty && !clock)) return false;
    if (clock) view = { ...view, ...advance(clock.initial, performance.now() - clock.start, clock.rate) };
    dirty = false;
    const w = Math.round(canvas.clientWidth * devicePixelRatio),
      h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (!w || !h) return false;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    uniforms = observe(sky, w, h, view);
    if (follow !== null) {
      const [yaw, alt] = sky.body(follow);
      view = { ...view, yaw, pitch: clamp(alt, view.fov * 0.12, 89) };
      uniforms = observe(sky, w, h, view);
    }
    panel.update(view);
    probe.showPin();
    const sent = renderer.draw(uniforms);
    if (sent) {
      flight++;
      renderer.idle().finally(() => {
        flight--;
        if (clock || dirty) schedule();
      });
    }
    if (clock) schedule();
    return sent;
  }
  gestures(
    canvas,
    current,
    change,
    (x, y) => {
      stop();
      panel.close();
      probe.pin(sky.direction(x, y));
      probe.showPin();
    },
    () => busy,
  );
  el('reset').onclick = () => {
    stop();
    panel.close();
    probe.pin(null);
    change(opening);
  };
  window.addEventListener('resize', () => change({}));
  async function replay() {
    if (busy) throw new Error('Replay running');
    stop();
    busy = true;
    el('status').textContent = 'Checking day and night…';
    try {
      await renderer.idle();
      const test = await import('./day-test.js');
      return { build: 'BUILD_ID', scene: 'day', ...(await test.replay(renderer, canvas, observe, advance)) };
    } finally {
      busy = false;
      el('status').textContent = '';
      change({});
    }
  }
  el('status').textContent = '';
  drawIfChanged();
  window.arising = {
    build: 'BUILD_ID',
    scene: 'day',
    setObservation: change,
    drawIfChanged,
    replay,
    compareProbe,
    ambient: () => sky.ambient(),
    sample: (d) => sky.sample(new Float32Array(d)),
    body: (i) => sky.body(i),
    diagnostics: () => ({
      ...renderer.stats,
      view,
      stats: [...sky.stats()],
      astronomy: [...sky.astronomy()],
      inFlight: flight,
    }),
  };
  if (query.has('test')) {
    const r = await replay();
    window.arising.report = r;
    el('status').textContent = testSummary(r);
    el('status').onclick = () => {
      el('status').textContent = '';
    };
  }
}
function testSummary(r) {
  return [
    `Day & night · ${r.build}`,
    `${r.steps} changes · ${r.rebuilds} galaxy rebuilds`,
    `Max channel difference ${r.maxError}`,
    `${r.source} median / p95 ms · ${r.medianMs.toFixed(3)} / ${r.p95Ms.toFixed(3)}`,
    'Tap to close',
  ].join('\n');
}
