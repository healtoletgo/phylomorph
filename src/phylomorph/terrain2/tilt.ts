// The tilt and zoom band: a vertical band along the left of the scene, the horizon across its middle, straight up and straight down
// toward its ends (which reach half the widest view past them, so the window is always whole) (the sky's colour for the hour above it, the land's below). A window on it is what the view shows: drag the window to tilt, drag
// its top or bottom edge to zoom (the other edge stays, until the zoom reaches its limit: then it comes along, and the drag tilts).
import { skyAt } from './timestrip.ts';
import { clamp, el, GOLD, sized } from './ui.ts';

type Source = {
  pitch: () => number; // degrees, up positive
  tall: () => number; // the view's height, degrees
  range: () => [number, number]; // the least and the most the view's height may be, degrees
  hour: () => number;
  /** a new tilt and height (the page clamps the tilt) */
  set: (pitch: number, tall: number) => void;
};
const BAR = 12; // the bar's width, css pixels; its reach for a finger is the whole element
const BAR_WIDE = 18;

export function createTilt(src: Source) {
  const box = el('div');
  box.id = 'tilt';
  const cv = el('canvas');
  cv.tabIndex = 0;
  cv.setAttribute('role', 'slider');
  cv.setAttribute('aria-label', 'tilt and zoom: drag the window to tilt, its top or bottom edge to zoom');
  cv.setAttribute('aria-valuemin', '-90');
  cv.setAttribute('aria-valuemax', '90');
  box.append(cv);
  document.body.append(box);

  const end = () => 90 + src.range()[1] / 2; // the band's ends, degrees of tilt: straight up or down, and half the widest view beyond
  const yOf = (deg: number, h: number) => ((end() - deg) / (2 * end())) * h; // a tilt to the band's pixels
  const degOf = (y: number, h: number) => end() - (y / h) * 2 * end();

  let wide = false; // a mouse near: the bar widens a little, easier to see what it grabs
  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w, h } = s;
    c.clearRect(0, 0, w, h); // past the bar: the scene, and the bar's wider reach for a finger
    const bw = wide ? BAR_WIDE : BAR;
    const sky = skyAt(((src.hour() % 24) + 24) % 24);
    const day = (0.2126 * sky[0] + 0.7152 * sky[1] + 0.0722 * sky[2]) / 255; // how light the hour's sky is
    const mix = (a: number, b: number) => Math.round(a + (b - a) * clamp(day * 1.6, 0, 1));
    const hy = yOf(0, h);
    c.fillStyle = `rgb(${sky[0]},${sky[1]},${sky[2]})`;
    c.fillRect(0, 0, bw, hy);
    c.fillStyle = `rgb(${mix(34, 122)},${mix(28, 98)},${mix(24, 74)})`; // the land: dark by night, earth by day
    c.fillRect(0, hy, bw, h - hy);
    // the window, what the view shows, at full colour; the rest dimmed
    const p = src.pitch();
    const t = src.tall();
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
  };

  const update = () => {
    cv.setAttribute('aria-valuenow', String(Math.round(src.pitch())));
    cv.setAttribute(
      'aria-valuetext',
      `tilt ${Math.round(src.pitch())} degrees, ${Math.round(src.tall())} degrees tall`,
    );
    draw();
  };

  type Drag = { part: 'move' | 'top' | 'bottom'; y: number; pitch: number; top: number; bottom: number };
  let drag: Drag | null = null;
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    const h = cv.clientHeight;
    const y = e.clientY - cv.getBoundingClientRect().top;
    const p = src.pitch();
    const t = src.tall();
    const top = p + t / 2;
    const bottom = p - t / 2;
    const y0 = yOf(top, h);
    const y1 = yOf(bottom, h);
    // what a finger takes: the window's middle always moves it; a band inside each edge (up to a quarter of the window) and a finger's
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
    const by = ((drag.y - y) / h) * 2 * end(); // degrees the pointer moved, up positive
    if (drag.part === 'move') return src.set(drag.pitch + by, src.tall());
    const [lo, hi] = src.range();
    let top = drag.top;
    let bottom = drag.bottom;
    if (drag.part === 'top') {
      top += by;
      const t = clamp(top - bottom, lo, hi);
      bottom = top - t; // past the limit, the other edge comes along
    } else {
      bottom += by;
      const t = clamp(top - bottom, lo, hi);
      top = bottom + t;
    }
    src.set((top + bottom) / 2, top - bottom);
  });
  for (const t of ['pointerup', 'pointercancel'] as const)
    cv.addEventListener(t, () => {
      drag = null;
    });
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      src.set(src.pitch() - e.deltaY * 0.1, src.tall());
    },
    { passive: false },
  );
  cv.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowUp') src.set(src.pitch() + 3, src.tall());
    else if (k === 'ArrowDown') src.set(src.pitch() - 3, src.tall());
    else if (k === '+' || k === '=') src.set(src.pitch(), src.tall() / 1.1);
    else if (k === '-') src.set(src.pitch(), src.tall() * 1.1);
    else return;
    e.preventDefault();
    e.stopPropagation();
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
  new ResizeObserver(update).observe(cv);
  return { update };
}
