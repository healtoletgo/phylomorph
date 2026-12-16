// The tilt and zoom band: a vertical band along the left of the scene, the horizon across its middle,
// straight up and straight down
// toward its ends (which reach half the widest view past them, so the window is always whole)
// (the sky's colour for the sun's height above it, the land's below). A window on it is what the view shows:
// drag the window to tilt, drag
// its top or bottom edge to zoom (the other edge stays, until the zoom reaches its limit:
// then it comes along, and the drag tilts).
// A tick and a label mark each named zoom point (1x, Life size) as the window would be at it:
// dragging an edge near one snaps to it, a tap
// on a label glides to it.
import { onKeys, onWheel, repainted, sliderCanvas } from './instrument.ts';
import { skyAt } from './strip.ts';
import { clamp, el, GOLD, sized } from './ui.ts';

type Source = {
  pitch: () => number; // degrees, up positive
  fov: () => number; // the view's height, degrees
  range: () => [number, number]; // the least and the most the view's height may be, degrees
  sun: () => number; // how high the sun stands, degrees
  /** a new tilt and height (the page clamps the tilt) */
  set: (pitch: number, fov: number) => void;
  /** the named zoom points (1x, Life size) as view heights, degrees; none where the view has no such zoom (Above) */
  points: () => { label: string; fov: number }[];
  /** glide to a view height (the instruments' glide, not a jump) */
  glideTo: (fov: number) => void;
};
const BAR = 12; // the bar's width, css pixels; its reach for a finger is the whole element
const BAR_WIDE = 18;

export function createTilt(src: Source) {
  const box = el('div');
  box.id = 'tilt';
  const cv = sliderCanvas('tilt and zoom: drag the window to tilt, its top or bottom edge to zoom', -90, 90);
  box.append(cv);
  document.body.append(box);

  // the band's ends, degrees of tilt: straight up or down, and half the widest view beyond
  const end = () => 90 + src.range()[1] / 2;
  const yOf = (deg: number, h: number) => ((end() - deg) / (2 * end())) * h; // a tilt to the band's pixels
  const degOf = (y: number, h: number) => end() - (y / h) * 2 * end();

  type Label = { fov: number; x0: number; x1: number; y0: number; y1: number };
  let labels: Label[] = [];
  const DETENT = 6; // css pixels of drag within which an edge sticks to a zoom point
  let wide = false; // a mouse near: the bar widens a little, easier to see what it grabs
  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w, h } = s;
    c.clearRect(0, 0, w, h); // past the bar: the scene, and the bar's wider reach for a finger
    const bw = wide ? BAR_WIDE : BAR;
    const sky = skyAt(src.sun());
    const day = (0.2126 * sky[0] + 0.7152 * sky[1] + 0.0722 * sky[2]) / 255; // how light that sky is
    const mix = (a: number, b: number) => Math.round(a + (b - a) * clamp(day * 1.6, 0, 1));
    const hy = yOf(0, h);
    c.fillStyle = `rgb(${sky[0]},${sky[1]},${sky[2]})`;
    c.fillRect(0, 0, bw, hy);
    c.fillStyle = `rgb(${mix(34, 122)},${mix(28, 98)},${mix(24, 74)})`; // the land: dark by night, earth by day
    c.fillRect(0, hy, bw, h - hy);
    // the window, what the view shows, at full colour; the rest dimmed
    const p = src.pitch();
    const t = src.fov();
    const y0 = Math.max(0, yOf(p + t / 2, h));
    const y1 = Math.min(h, yOf(p - t / 2, h));
    c.fillStyle = 'rgba(0,0,0,.6)';
    c.fillRect(0, 0, bw, y0);
    c.fillRect(0, y1, bw, h - y1);
    // its top and bottom edges in the needle's gold, as the compass and the strip mark where the view is
    c.save();
    c.shadowColor = 'rgba(0,0,0,.45)';
    c.shadowBlur = 2;
    c.fillStyle = GOLD;
    if (y0 > 0) c.fillRect(0, y0 - 1, bw, 2);
    if (y1 < h) c.fillRect(0, y1 - 1, bw, 2);
    c.restore();
    // the zoom points: a tick at each edge the window would have there,
    // the label beside one of them (the lower if the upper is at the end
    // of the band or on the last label)
    labels = [];
    c.font = '600 10px system-ui, sans-serif';
    c.textBaseline = 'middle';
    let lastY = -99;
    for (const pt of src.points()) {
      const a = yOf(p + pt.fov / 2, h);
      const b = yOf(p - pt.fov / 2, h);
      c.strokeStyle = 'rgba(255,255,255,.9)';
      c.lineWidth = 1;
      c.shadowColor = 'rgba(0,0,0,.6)';
      c.shadowBlur = 2;
      for (const y of [a, b]) {
        if (y < 0 || y > h) continue;
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(bw + 4, y);
        c.stroke();
      }
      const at = [a, b].find((y) => y > 8 && y < h - 8 && Math.abs(y - lastY) > 14);
      if (at === undefined) continue;
      lastY = at;
      c.fillStyle = '#fff';
      c.fillText(pt.label, bw + 6, at);
      labels.push({ fov: pt.fov, x0: 0, x1: cv.clientWidth, y0: at - 9, y1: at + 9 });
    }
    c.shadowBlur = 0;
  };

  const paint = () => {
    cv.setAttribute('aria-valuenow', String(Math.round(src.pitch())));
    cv.setAttribute('aria-valuetext', `tilt ${Math.round(src.pitch())} degrees, ${Math.round(src.fov())} degrees fov`);
    draw();
  };
  /**
   * the page calls this whenever it may have changed: the picture is made again only if the tilt, the height,
   * its limits or the sun moved
   */
  const update = repainted(
    cv,
    () => `${src.pitch()}|${src.fov()}|${src.range()}|${src.sun()}|${src.points().map((p) => p.fov)}`,
    paint,
  );

  type Drag = { part: 'move' | 'top' | 'bottom'; y: number; pitch: number; top: number; bottom: number };
  let drag: Drag | null = null;
  let tap: { fov: number; x: number; y: number } | null = null; // a label touched: a tap goes to its point
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    const h = cv.clientHeight;
    const y = e.clientY - cv.getBoundingClientRect().top;
    const x = e.clientX - cv.getBoundingClientRect().left;
    const hit = labels.find((l) => x >= l.x0 + BAR && x <= l.x1 && y >= l.y0 && y <= l.y1);
    if (hit) {
      tap = { fov: hit.fov, x: e.clientX, y: e.clientY };
      return;
    }
    const p = src.pitch();
    const t = src.fov();
    const top = p + t / 2;
    const bottom = p - t / 2;
    const y0 = yOf(top, h);
    const y1 = yOf(bottom, h);
    // what a finger takes: the window's middle always moves it; a band inside each edge (up to a quarter of the window)
    // and a finger's
    // width outside it zoom; farther off, the window comes to the finger and follows it
    const inside = Math.min(16, (y1 - y0) / 4);
    const FINGER = 44;
    let part: Drag['part'] = 'move';
    if (y < y0 - FINGER || y > y1 + FINGER) src.set(degOf(y, h), t);
    else if (y < y0 + inside) part = 'top';
    else if (y > y1 - inside) part = 'bottom';
    drag = { part, y, pitch: src.pitch(), top, bottom };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const h = cv.clientHeight;
    const y = e.clientY - cv.getBoundingClientRect().top;
    const detent = (t: number) => {
      const near = src.points().find((p) => Math.abs(t - p.fov) < (DETENT / h) * 2 * end());
      return near ? near.fov : t;
    };
    const by = ((drag.y - y) / h) * 2 * end(); // degrees the pointer moved, up positive
    if (drag.part === 'move') return src.set(drag.pitch + by, src.fov());
    const [lo, hi] = src.range();
    let top = drag.top;
    let bottom = drag.bottom;
    if (drag.part === 'top') {
      top += by;
      top = bottom + detent(top - bottom);
      const t = clamp(top - bottom, lo, hi);
      bottom = top - t; // past the limit, the other edge comes along
    } else {
      bottom += by;
      bottom = top - detent(top - bottom);
      const t = clamp(top - bottom, lo, hi);
      top = bottom + t;
    }
    src.set((top + bottom) / 2, top - bottom);
  });
  for (const t of ['pointerup', 'pointercancel'] as const)
    cv.addEventListener(t, (e) => {
      if (t === 'pointerup' && tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 8) src.glideTo(tap.fov);
      tap = null;
      drag = null;
    });
  onWheel(cv, (e) => src.set(src.pitch() - e.deltaY * 0.1, src.fov()));
  onKeys(cv, (e) => {
    const k = e.key;
    if (k === 'ArrowUp') src.set(src.pitch() + 3, src.fov());
    else if (k === 'ArrowDown') src.set(src.pitch() - 3, src.fov());
    else if (k === '+' || k === '=') src.set(src.pitch(), src.fov() / 1.1);
    else if (k === '-') src.set(src.pitch(), src.fov() * 1.1);
    else if (k === '1' || k === 'l' || k === 'L') {
      const pt = src.points()[k === '1' ? 0 : 1];
      if (!pt) return false;
      src.glideTo(pt.fov);
    } else return false;
    return true;
  });
  cv.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    wide = true;
    draw();
  });
  cv.addEventListener('pointerleave', () => {
    if (drag) return;
    wide = false;
    draw();
  });
  return { update };
}
