import { detailField, direction, expansive, focal, project, zoom } from './lens.js?v=1fdb0990';

const RAD = Math.PI / 180;
const COAST_MS = 325;
const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
const near = (angle, reference) => angle - 360 * Math.round((angle - reference) / 360);

// Solve the pitch from the ray's height, then yaw from its bearing. This works
// for every radial lens because direction supplies the ray in camera space.
function keepUnder(view, ray, [x, y], { width, height }) {
  if (!view.fov) return { yaw: view.yaw, pitch: view.pitch, fov: 0 };
  if (view.lens === 'canvas') {
    const [px, py] = project(view, ray, width, height);
    const degrees = 1 / (RAD * focal(view, width, height));
    return {
      yaw: view.yaw + (px - x) * degrees,
      pitch: clamp(view.pitch + (y - py) * degrees, -89, 89),
      fov: view.fov,
    };
  }
  const [right, up, forward] = direction({ ...view, yaw: 0, pitch: 0 }, x, y, width, height);
  const lift = Math.atan2(up, forward) / RAD;
  const high = Math.asin(clamp(ray[1] / Math.hypot(up, forward), -1, 1)) / RAD;
  const a = near(high - lift, view.pitch);
  const b = near(180 - high - lift, view.pitch);
  const pitch = clamp(Math.abs(a - view.pitch) <= Math.abs(b - view.pitch) ? a : b, -89, 89);
  const bearing = Math.atan2(right, forward * Math.cos(pitch * RAD) - up * Math.sin(pitch * RAD));
  const yaw = near((Math.atan2(ray[0], ray[2]) - bearing) / RAD, view.yaw);
  return { yaw, pitch, fov: view.fov };
}

// A gesture stays between Detail and Expansive. A field already past either end
// (chosen on the strip) stays put or moves back, and never jumps to the stop.
function zoomed(view, scale) {
  const fov = zoom(view, scale);
  return { ...view, fov: clamp(fov, Math.min(detailField, view.fov), Math.max(expansive, view.fov)) };
}

// Avoid a single wheel notch spinning past the scene at the pinhole limit.
const motionFocal = (v, box) => focal({ ...v, fov: Math.min(v.fov, 120) }, box.width, box.height);
const point = (e, box) => [e.clientX - box.left, e.clientY - box.top];
const middle = ([x, y], [a, b]) => [(x + a) / 2, (y + b) / 2];
const distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b);
const sight = (view, [x, y], { width, height }) => direction(view, x, y, width, height);

/** Attach Eye gestures. Cancel the active gesture when another control takes over. */
export function navigate(canvas, current, change, pin, locked = () => false, editor) {
  const pointers = new Map();
  let tap;
  let body;
  let grab;
  let motion;
  let frame = null;
  let safariScale;
  let cursor;

  const stop = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };
  const cancel = () => {
    stop();
    const ids = [...pointers.keys()];
    pointers.clear();
    tap = body = grab = motion = safariScale = undefined;
    for (const id of ids) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
  };
  const ready = () => {
    if (!locked()) return true;
    cancel();
    return false;
  };
  const startGrab = (p, at, box) => {
    const view = current();
    grab = sight(view, p, box);
    motion = [{ ...view, at }];
  };
  const pixels = ([x, y], box) => [(x * canvas.width) / box.width, (y * canvas.height) / box.height];
  const bodyAt = (p, box) => {
    if (!editor || !current().fov) return;
    const moon = editor.hit(...pixels(p, box));
    if (moon) return { moon, p };
    const sun = editor.sun?.();
    const centre = sun && project(current(), sun, box.width, box.height);
    if (centre && distance(p, centre) <= 24) return { centre, p };
  };
  const remember = (view, at) => {
    motion = [...motion.filter((sample) => at - sample.at <= 40 && sample.at < at), { ...view, at }];
  };
  const fling = (now, box) => {
    if (!current().fov || !motion || motion.length < 2) return;
    const [first] = motion;
    const last = motion.at(-1);
    if (now - last.at > 50) return;
    const elapsed = Math.max(16, last.at - first.at);
    let yaw = (near(last.yaw, first.yaw) - first.yaw) / elapsed;
    let pitch = (last.pitch - first.pitch) / elapsed;
    const perPixel = 1 / (RAD * motionFocal(last, box));
    if (Math.hypot(yaw, pitch) < perPixel * 0.12) return;
    let then = performance.now();
    let expected = current();
    const coast = (at) => {
      frame = null;
      const view = current();
      if (locked() || ['yaw', 'pitch', 'fov', 'lens'].some((key) => view[key] !== expected[key])) return;
      const fall = Math.exp(-clamp(at - then, 0, 50) / COAST_MS);
      const travel = COAST_MS * (1 - fall);
      const tilt = clamp(view.pitch + pitch * travel, -89, 89);
      change({ yaw: view.yaw + yaw * travel, pitch: tilt });
      expected = current();
      yaw *= fall;
      pitch = Math.abs(tilt) === 89 || expected.pitch !== tilt ? 0 : pitch * fall;
      then = at;
      if (Math.hypot(yaw, pitch) > perPixel * 0.006) frame = requestAnimationFrame(coast);
    };
    frame = requestAnimationFrame(coast);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !ready()) return;
    const caught = frame !== null;
    stop();
    const box = canvas.getBoundingClientRect();
    const p = point(e, box);
    tap = pointers.size === 0 && !caught ? { id: e.pointerId, p } : undefined;
    body = pointers.size === 0 ? bodyAt(p, box) : undefined;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, p);
    if (pointers.size === 1) startGrab(p, e.timeStamp, box);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') cursor = e;
    if (!ready() || !pointers.has(e.pointerId)) return;
    const box = canvas.getBoundingClientRect();
    const p = point(e, box);
    const before = [...pointers.values()];
    pointers.set(e.pointerId, p);
    if (tap && distance(tap.p, p) > 6) tap = undefined;
    const view = current();
    if (body) {
      if (tap) return;
      const dx = p[0] - body.p[0];
      const dy = p[1] - body.p[1];
      if (body.moon) editor.move(body.moon, ...pixels([dx, dy], box), body);
      else {
        const [x, y] = body.centre;
        editor.moveSun(sight(view, [clamp(x + dx, 0, box.width), clamp(y + dy, 0, box.height)], box));
      }
    } else if (pointers.size === 1 && !tap) {
      const next = keepUnder(view, grab, p, box);
      change(next);
      remember(current(), e.timeStamp);
    } else if (pointers.size === 2) {
      const [a, b] = pointers.values();
      const previous = distance(...before);
      const next = zoomed(view, previous > 0 && distance(a, b) > 0 ? distance(a, b) / previous : 1);
      change(keepUnder(next, sight(view, middle(...before), box), middle(a, b), box));
    }
  });
  const end = (e) => {
    if (!ready() || !pointers.delete(e.pointerId)) return;
    const box = canvas.getBoundingClientRect();
    if (e.type === 'pointerup' && pointers.size === 0) {
      const p = point(e, box);
      if (tap?.id === e.pointerId && distance(tap.p, p) <= 6) {
        if (body) pin(...pixels(p, box), body.moon?.id ?? 'Sun');
        else pin(...pixels(p, box));
      } else if (!body && editor?.momentum?.() !== false) {
        fling(e.timeStamp, box);
      }
    }
    tap = body = grab = motion = undefined;
    if (pointers.size === 1) startGrab(pointers.values().next().value, e.timeStamp, box);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, end);

  const magnify = (e, scale) => {
    const box = canvas.getBoundingClientRect();
    const source = Number.isFinite(e.clientX) && Number.isFinite(e.clientY) ? e : cursor;
    const p = source ? point(source, box) : [box.width / 2, box.height / 2];
    const view = current();
    change(keepUnder(zoomed(view, scale), sight(view, p, box), p, box));
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (!ready() || pointers.size || safariScale !== undefined) return;
      stop();
      const box = canvas.getBoundingClientRect();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.height : 1;
      if (e.ctrlKey || e.deltaMode || !e.deltaX) {
        magnify(e, Math.exp(-0.01 * clamp(e.deltaY * unit, -25, 25)));
      } else {
        // Landfall's scroll gain, with bounded yaw near the poles. Native
        // trackpad inertia continues to arrive as wheel events.
        const view = current();
        const degrees = (2.5 * unit) / (RAD * motionFocal(view, box));
        change({
          yaw:
            view.yaw + (degrees * e.deltaX) / (view.lens === 'canvas' ? 1 : Math.max(0.2, Math.cos(view.pitch * RAD))),
          pitch: clamp(view.pitch - degrees * e.deltaY, -89, 89),
        });
      }
    },
    { passive: false },
  );
  canvas.addEventListener('gesturestart', (e) => {
    e.preventDefault();
    if (!ready() || pointers.size) return;
    stop();
    safariScale = 1;
  });
  canvas.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (!ready() || pointers.size || safariScale === undefined || !(e.scale > 0)) return;
    magnify(e, e.scale / safariScale);
    safariScale = e.scale;
  });
  canvas.addEventListener('gestureend', (e) => {
    e.preventDefault();
    safariScale = undefined;
  });
  return cancel;
}
