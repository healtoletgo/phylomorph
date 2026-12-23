// @ts-check
// Frame Pressure (meta/design/frame-pressure.md): six arcs round the Consciousness button.
// Small pure functions first; one controller that owns no timer unless a ring is still moving.

export const TOLERANCE = 0.1;
export const MAX_LOAD = 200;
export const K = Math.log(MAX_LOAD / TOLERANCE);
export const SETTLING = [0.25, 2, 8]; // seconds: fast, medium, slow
export const THICKNESS = [2.5, 1.5, 1]; // CSS px, outside to inside
export const DIAMETER = 42;
export const BUDGET_MS = 1000 / 60;
/** @type {[number, [number, number, number]][]} */
const STOPS = [
  [0, [0x50, 0xb8, 0x73]],
  [50, [0xe6, 0xc5, 0x37]],
  [75, [0xf0, 0x8a, 0x3c]],
  [100, [0xe7, 0x46, 0x3a]],
  [150, [0xb0, 0x4f, 0xd0]],
  [200, [0x76, 0x2a, 0xc4]],
];

const toLinear = (v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (c) => {
  const v = c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
  return clamp(Math.round(v * 255), 0, 255);
};
/** sRGB bytes to OKLab (Ottosson). */
function toLab([r, g, b]) {
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
/** @param {number[]} lab */
function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(fromLinear);
}
/** @type {[number, number[]][]} */
const LABS = STOPS.map(([at, rgb]) => [at, toLab(rgb)]);

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/** Percentage of the frame budget; unbounded. */
export function loadPercent(workMs, budgetMs = BUDGET_MS) {
  if (!Number.isFinite(workMs) || workMs < 0)
    throw new RangeError(`Frame work must be a finite number of ms >= 0, got ${workMs}.`);
  if (!(budgetMs > 0)) throw new RangeError(`Frame budget must be > 0 ms, got ${budgetMs}.`);
  return (100 * workMs) / budgetMs;
}

/** What the ring can express: 0 to 200. */
export const displayTarget = (raw) => clamp(raw, 0, MAX_LOAD);

/** The average at `now`, from where it was anchored. */
export function smoothedLoad(anchor, target, anchorTime, settling, now) {
  const average = target + (anchor - target) * Math.exp((-K * Math.max(0, now - anchorTime)) / settling);
  return Math.abs(average - target) <= TOLERANCE * (1 + 1e-9) ? target : average;
}

/** The time at which the average is exactly the target. */
export function convergenceDeadline(anchor, target, anchorTime, settling) {
  const delta = Math.abs(anchor - target);
  return delta <= TOLERANCE ? anchorTime : anchorTime + (settling * Math.log(delta / TOLERANCE)) / K;
}

/** Centreline radius and width of each band, outermost first. */
export function bandRadii(diameter = DIAMETER, thickness = THICKNESS, minInterior = 2) {
  let outer = diameter / 2;
  const bands = thickness.map((width) => {
    const radius = outer - width / 2;
    outer -= width;
    return { radius, width };
  });
  if (!(outer * 2 >= minInterior))
    throw new RangeError(
      `Ring diameter ${diameter}px leaves an interior of ${outer * 2}px, under ${minInterior}px. Use a larger diameter or thinner bands.`,
    );
  return bands;
}

/** SVG path for one arc: 'cpu' fills the left, 'gpu' the right, both from the bottom centre. Zero load: ''. */
export function arcPath(side, diameter, radius, load) {
  if (!(load > 0)) return '';
  const c = diameter / 2;
  const r = radius;
  const f = (v) => Number(v.toFixed(3));
  const sign = side === 'cpu' ? -1 : 1;
  let x = c;
  let y = c - r;
  if (load < 100) {
    const theta = Math.PI * (load / 100);
    x = c + sign * r * Math.sin(theta);
    y = c + r * Math.cos(theta);
  }
  return `M${f(c)} ${f(c + r)}A${f(r)} ${f(r)} 0 0 ${side === 'cpu' ? 1 : 0} ${f(x)} ${f(y)}`;
}

/** Colour of a load: continuous over 0-200 in OKLab, capped at 200. */
export function loadColor(load) {
  const last = STOPS.length - 1;
  if (!(load > 0)) return hexOf(STOPS[0][1]);
  if (load >= STOPS[last][0]) return hexOf(STOPS[last][1]);
  let i = 1;
  while (load > STOPS[i][0]) i++;
  const [a0, lab0] = LABS[i - 1];
  const [a1, lab1] = LABS[i];
  const t = (load - a0) / (a1 - a0);
  if (t === 1) return hexOf(STOPS[i][1]);
  return hexOf(fromLab([0, 1, 2].map((k) => lab0[k] + t * (lab1[k] - lab0[k]))));
}
const hexOf = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** Six arcs ({d, stroke, width}; d '' = omitted) from six smoothed loads [cpu fast..slow, gpu fast..slow]; null loads are not drawn. */
export function representation(loads, diameter = DIAMETER, thickness = THICKNESS) {
  const bands = bandRadii(diameter, thickness);
  return loads.map((load, i) => {
    const band = bands[i % 3];
    if (load === null) return { d: '', stroke: '', width: band.width };
    return {
      d: arcPath(i < 3 ? 'cpu' : 'gpu', diameter, band.radius, load),
      stroke: loadColor(load),
      width: band.width,
    };
  });
}

/**
 * The numbers behind the ring, as text for the Messages panel: one row each for the processor (CPU, then GPU) with
 * its fast, medium and slow percent of the frame budget and its latest ms, and one for the frames in flight.
 * `snapshot` is the controller's: [cpu, gpu], each {loads: [3], ms} or null when not measured (or unavailable).
 */
export function formatNumbers(snapshot, flight) {
  if (!Array.isArray(snapshot) || snapshot.length !== 2)
    throw new TypeError(`Pressure numbers need a snapshot of [cpu, gpu], got ${JSON.stringify(snapshot)}.`);
  const row = (name, side) =>
    side
      ? `${name} ${side.loads.map((load, i) => `${Math.round(load)}% ${['fast', 'medium', 'slow'][i]}`).join(' · ')} · ${side.ms.toFixed(2)} ms`
      : `${name} not measured`;
  return [row('CPU', snapshot[0]), row('GPU', snapshot[1]), `${flight} in flight`].join('\n');
}

/**
 * The controller. `clock()` is a monotonic time in seconds; `request(fn)` schedules one callback and returns a
 * cancel function; `paint(arcs)` receives the six arcs, only when any differs from the last painted.
 * While every average is converged, nothing is scheduled.
 */
export function createPressure({
  clock,
  request,
  paint,
  visible = () => true,
  diameter = DIAMETER,
  thickness = THICKNESS,
}) {
  /** @returns {{target: number, anchors: number[], time: number, deadline: number, ms: number|null}} */
  const side = () => ({ target: 0, anchors: [0, 0, 0], time: -1, deadline: 0, ms: null });
  /** @type {{target: number, anchors: number[], time: number, deadline: number, ms: number|null}[]} */
  const sides = [side(), side()]; // cpu, gpu
  /** @type {(() => void) | null} */
  let cancel = null;
  let last = '';
  let dirty = true;
  bandRadii(diameter, thickness);

  function values(s, now) {
    return s.time >= 0
      ? s.anchors.map((a, i) => (now >= s.deadline ? s.target : smoothedLoad(a, s.target, s.time, SETTLING[i], now)))
      : [null, null, null];
  }
  function render() {
    if (!dirty || !visible()) return;
    const now = clock();
    const arcs = representation([...values(sides[0], now), ...values(sides[1], now)], diameter, thickness);
    dirty = false;
    const key = arcs.map((a) => a.d + a.stroke).join('|');
    if (key !== last) {
      last = key;
      paint(arcs);
    }
  }
  function converged(now) {
    return sides.every((s) => now >= s.deadline);
  }
  function tick() {
    cancel = null;
    dirty = true;
    render();
    if (!converged(clock())) wake();
  }
  function wake() {
    if (cancel || !visible() || converged(clock())) return;
    cancel = request(tick);
  }

  /** A measurement: processor 0 (cpu) or 1 (gpu), raw percent of frame budget. Returns true when it changed anything. */
  function measure(processor, raw) {
    if (!Number.isFinite(raw) || raw < 0)
      throw new RangeError(`Frame pressure must be a finite percent >= 0, got ${raw}.`);
    sides[processor].ms = (raw * BUDGET_MS) / 100; // the latest real measurement, which settling to idle does not erase
    return apply(processor, raw);
  }
  function apply(processor, raw) {
    const s = sides[processor];
    const target = displayTarget(raw);
    const now = clock();
    if (s.time >= 0 && target === s.target) return false;
    if (s.time >= 0)
      s.anchors = s.anchors.map((a, i) =>
        now >= s.deadline ? s.target : smoothedLoad(a, s.target, s.time, SETTLING[i], now),
      );
    else s.anchors = [target, target, target];
    s.target = target;
    s.time = now;
    s.deadline = Math.max(...s.anchors.map((a, i) => convergenceDeadline(a, target, now, SETTLING[i])));
    dirty = true;
    render();
    wake();
    return true;
  }

  return {
    measure,
    /** The scene went idle: pressure settles to zero (only on a side that has been measured). */
    idle() {
      for (const [i, s] of sides.entries()) if (s.time >= 0) apply(i, 0);
    },
    /** The ring became visible again: show where it is now, and carry on if it is still moving. */
    resume() {
      dirty = true;
      render();
      wake();
    },
    /** Hidden or unmounted: release the callback. State is kept. */
    suspend() {
      cancel?.();
      cancel = null;
    },
    /** The smoothed percents [fast, medium, slow] and the latest measured ms of each processor; null until measured. */
    snapshot() {
      const now = clock();
      return sides.map((s) => (s.time >= 0 ? { loads: values(s, now), ms: s.ms } : null));
    },
    /** Test and diagnostics. */
    get pending() {
      return cancel !== null;
    },
  };
}

const NS = 'http://www.w3.org/2000/svg';

/** Mount the six arcs in `button`, without changing its layout or behaviour; returns paint(arcs). */
export function mountRing(button, diameter = DIAMETER, thickness = THICKNESS) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${diameter} ${diameter}`);
  svg.setAttribute('width', String(diameter));
  svg.setAttribute('height', String(diameter));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('frame-pressure');
  const paths = thickness.concat(thickness).map(() => {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-linecap', 'butt');
    path.setAttribute('display', 'none');
    svg.append(path);
    return path;
  });
  button.append(svg);
  return {
    paint(arcs) {
      arcs.forEach((arc, i) => {
        const path = paths[i];
        if (arc.d === '') {
          if (path.getAttribute('display') !== 'none') path.setAttribute('display', 'none');
          return;
        }
        if (path.getAttribute('d') !== arc.d) path.setAttribute('d', arc.d);
        if (path.getAttribute('stroke') !== arc.stroke) path.setAttribute('stroke', arc.stroke);
        if (path.getAttribute('stroke-width') !== String(arc.width))
          path.setAttribute('stroke-width', String(arc.width));
        if (path.hasAttribute('display')) path.removeAttribute('display');
      });
    },
    unmount: () => svg.remove(),
  };
}
