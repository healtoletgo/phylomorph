// What the page's instruments (the compass, the strip, the tilt) share:
// a canvas that is a slider for the keyboard and a screen reader,
// the drag's speed, the glide after a flick, an eased move, the wheel and the keys,
// and a picture repainted only when what it shows changed.
import { clamp, el } from './ui.ts';

/**
 * a canvas that is a slider (`id`, if given, is for the page's styles):
 * focusable, with its label and range for a screen reader
 */
export function sliderCanvas(label: string, min: number, max: number, id = ''): HTMLCanvasElement {
  const cv = el('canvas');
  if (id) cv.id = id;
  cv.tabIndex = 0;
  cv.setAttribute('role', 'slider');
  cv.setAttribute('aria-label', label);
  cv.setAttribute('aria-valuemin', String(min));
  cv.setAttribute('aria-valuemax', String(max));
  return cv;
}

/**
 * the drag's speed in units a ms, smoothed over the moves (`prev` the last;
 * `dx` the pointer's move in pixels this move, `perUnit` pixels to a unit, `dt` ms since the last move);
 * dragging right reads earlier
 */
export const dragSpeed = (prev: number, dx: number, perUnit: number, dt: number) =>
  0.7 * prev + 0.3 * (-dx / perUnit / Math.max(1, dt));

/**
 * a flick's glide: `step(by)` is called each frame with the distance gone,
 * the speed (units a ms) falling by e in `tau` ms, until it is under `min`; a frame is at most `maxDt` ms;
 * `rest` is called when it has come to rest. Returns what stops it
 */
export function glide(
  speed: number,
  tau: number,
  min: number,
  step: (by: number) => void,
  maxDt = Number.POSITIVE_INFINITY,
  rest = () => {},
): () => void {
  let id = 0;
  let t = performance.now();
  let v = speed;
  const go = (now: number) => {
    const dt = Math.min(maxDt, now - t);
    t = now;
    step(v * dt);
    v *= Math.exp(-dt / tau);
    if (Math.abs(v) > min) id = requestAnimationFrame(go);
    else rest();
  };
  id = requestAnimationFrame(go);
  return () => cancelAnimationFrame(id);
}

/**
 * an eased move over `ms`: `step(k)` each frame with the eased progress 0..1, the last one at 1. Returns what stops it
 */
export function tween(ms: number, ease: (k: number) => number, step: (k: number) => void): () => void {
  const t0 = performance.now();
  let id = 0;
  const go = (now: number) => {
    const k = clamp((now - t0) / ms, 0, 1);
    step(ease(k));
    if (k < 1) id = requestAnimationFrame(go);
  };
  id = requestAnimationFrame(go);
  return () => cancelAnimationFrame(id);
}

/** the wheel's larger move, up or sideways */
export const wheelBy = (e: WheelEvent) => (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY);

/** the wheel over `cv`: the page does not scroll */
export const onWheel = (cv: HTMLElement, run: (e: WheelEvent) => void) =>
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      run(e);
    },
    { passive: false },
  );

/** the keys over `cv`: `run` says whether it took the key; a key taken goes no further */
export const onKeys = (cv: HTMLElement, run: (e: KeyboardEvent) => boolean) =>
  cv.addEventListener('keydown', (e) => {
    if (!run(e)) return;
    e.preventDefault();
    e.stopPropagation();
  });

/**
 * the picture of `cv`: `paint` runs when `key()` (everything the picture reads) or the box's size changed,
 * and always when the box resizes. Returns the page's `update`
 */
export function repainted(cv: HTMLCanvasElement, key: () => string, paint: () => void) {
  let last = '';
  const update = (force = false) => {
    const k = `${cv.clientWidth}x${cv.clientHeight}@${window.devicePixelRatio}|${key()}`;
    if (!force && k === last) return;
    last = k;
    paint();
  };
  new ResizeObserver(() => update(true)).observe(cv);
  return () => update();
}
