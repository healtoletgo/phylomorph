// The time strip: a ribbon that slides under a fixed mark; drag or scroll either way. Two scales, one at a time:
// the hours of a day (past midnight it is the next day, or the one before: the moon and the stars go on from where they
// were; glides on after a flick; under the hours, stylized sky colours: night, sunrise, day,
// sunset) and the months and years of the date (glides). The scale not showing is a
// compact label at the left; tap it to swap.

import { dragSpeed, glide, onKeys, onWheel, repainted, sliderCanvas, wheelBy } from './instrument.ts';
import { easeInOut } from './math.ts';
import { clamp, clock, clockWords, el, needle, sized } from './ui.ts';
import { isoOf } from './when.ts';

/**
 * the strip reads and sets the hour, and the day (a day number: days since 1970-01-01),
 * which the config keeps as a date; `lat` tells the summer's side
 */
type Source = {
  time: () => number;
  /** the day and the hour at once */
  set: (day: number, hours: number) => void;
  day: () => number;
  setDay: (day: number) => void;
  lat: () => number;
};
type Mode = 'time' | 'date';
const YEAR = 365.2425;
const MIN_PER = 420; // pixels to one day, at the least: a wider strip shows one day across its width
// the ribbon's colours by the hour: a sky, stylized; fixed colours, not the scene's
const SKY: [number, number, number, number][] = [
  [0, 10, 20, 52],
  [4, 18, 28, 74],
  [5, 46, 44, 110],
  [5.6, 168, 88, 128],
  [6.1, 236, 140, 96],
  [6.8, 242, 190, 136],
  [8, 108, 170, 222],
  [12, 78, 150, 216],
  [16.5, 96, 164, 220],
  [17.6, 238, 168, 104],
  [18.4, 226, 112, 76],
  [19, 164, 74, 120],
  [19.7, 60, 48, 112],
  [20.7, 22, 32, 80],
  [24, 10, 20, 52],
];
export const skyAt = (hr: number) => {
  let i = 1;
  while (i < SKY.length - 1 && (SKY[i]?.[0] ?? 24) < hr) i++;
  const [h0, r0, g0, b0] = SKY[i - 1] ?? [0, 0, 0, 0];
  const [h1, r1, g1, b1] = SKY[i] ?? [24, 0, 0, 0];
  const k = clamp((hr - h0) / (h1 - h0), 0, 1);
  const m = (a: number, b: number) => Math.round(a + (b - a) * k);
  return [m(r0, r1), m(g0, g1), m(b0, b1)] as const;
};
const css = ([r, g, b]: readonly number[]) => `rgb(${r},${g},${b})`;
/**
 * the hours' ink over the ribbon at `hr`: black or white, whichever contrasts more with the colour beneath (WCAG
 * relative luminance;
 * the better of the two is never under 4.6 to 1) */
const inkOf = ([r, g, b]: readonly number[]) => {
  const lin = (byte: number) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);
  return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#000' : '#fff';
};
const inkAt = (hr: number) => inkOf(skyAt(((hr % 24) + 24) % 24));

// the date's ribbon: a calm blue, lighter toward the summer of the chosen hemisphere (by the day's place in the year,
// the solstice at day 172)
const WINTER = [24, 36, 84] as const;
const SUMMER = [96, 148, 206] as const;
const seasonAt = (day: number, lat: number) => {
  const s = Math.sin((2 * Math.PI * (day - 80.5)) / YEAR); // 1 at the June solstice
  const k = clamp(0.5 + 0.5 * (lat < 0 ? -s : s), 0, 1);
  return [0, 1, 2].map((i) => Math.round((WINTER[i] ?? 0) + ((SUMMER[i] ?? 0) - (WINTER[i] ?? 0)) * k)) as [
    number,
    number,
    number,
  ];
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** the day number of the first of month `m` (counted from year 0 January) */
const monthStart = (m: number) => {
  const d = new Date(0);
  d.setUTCFullYear(Math.floor(m / 12), ((m % 12) + 12) % 12, 1);
  return Math.round(d.getTime() / 86400000);
};
const monthOf = (day: number) => {
  const d = new Date(day * 86400000);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
};
/** a year as the strip writes it: '26 where it is unambiguous (1950 to 2049), else in full, and BC before year 1 */
const yearLabel = (y: number) =>
  y >= 1950 && y <= 2049 ? `'${String(y % 100).padStart(2, '0')}` : y < 1 ? `${1 - y} BC` : String(y);
/** the day as a short label: Dec 8 '26 */
const dateLabel = (day: number) => {
  const d = new Date(Math.round(day) * 86400000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} ${yearLabel(d.getUTCFullYear())}`;
};
/** the hour alone: 12am, 5pm */
const hourLabel = (h: number) => {
  const k = Math.floor(((h % 24) + 24) % 24);
  return `${k % 12 || 12}${k < 12 ? 'am' : 'pm'}`;
};

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: backlog 4: split the time strip's drawing from its input
export function createTimeStrip(src: Source) {
  const box = el('div', 'glass');
  box.id = 'strip';
  const cv = sliderCanvas('time of day', 0, 24); // its label and range follow the scale showing (paint)
  const leftBtn = el('button', 'modebtn');
  leftBtn.type = 'button';
  box.append(cv, leftBtn);
  document.body.append(box);

  // one strip, three scales, never two at once: the hours of a day, the months and years (the hour holds),
  // or the way round the loop
  let mode: Mode = 'time';
  let pos = src.day(); // the date's position, in fractional days (the config keeps whole ones)
  const day = () => (Math.round(pos) === src.day() ? pos : src.day());
  // the hours are counted from 1970-01-01 too, so a drag over midnight takes the day with it
  const val = () => (mode === 'time' ? 24 * src.day() + src.time() : day());
  const per = () => Math.max(MIN_PER, cv.clientWidth); // pixels to one day (time) or one year (date)
  const pxPer = () => (mode === 'time' ? per() / 24 : per() / YEAR); // pixels to a unit: an hour, a day
  const left = (): Mode => (mode === 'time' ? 'date' : 'time');
  // the labels of the two scales not showing sit at the ends; the ribbon's own labels fade out before they reach one
  const edge = (x: number, w: number) => {
    const clearL = (leftBtn.offsetWidth || 64) + 8;
    const clearR = 8;
    const room = Math.min(x - clearL + 18, w - clearR - x + 18);
    return clamp((room - 18) / 30, 0, 1);
  };

  const drawTime = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const PER = per();
    const at = src.time() / 24;
    const n = 24;
    for (let x = 0; x < w; x += 2) {
      const hr = ((((at + (x - w / 2) / PER) * 24) % 24) + 24) % 24;
      c.fillStyle = css(skyAt(hr));
      c.fillRect(x, 0, 2, h);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '11px system-ui, sans-serif';
    c.lineWidth = 1;
    for (let k = Math.floor((at - w / 2 / PER - 1) * n); k <= (at + w / 2 / PER + 1) * n; k++) {
      const x = w / 2 + (k / n - at) * PER;
      if (x < -30 || x > w + 30) continue;
      if (((k % 3) + 3) % 3 !== 0) continue; // every third hour, labelled; no ticks
      const e = edge(x, w);
      if (e <= 0.03) continue;
      c.fillStyle = inkAt(k);
      c.globalAlpha = e; // under the needle too: the needle lies over it
      c.fillText(clock(k), x, h / 2 + 1);
    }
  };

  const drawDate = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const px = pxPer();
    const at = day();
    const lat = src.lat();
    for (let x = 0; x < w; x += 2) {
      c.fillStyle = css(seasonAt(at + (x + 1 - w / 2) / px, lat));
      c.fillRect(x, 0, 2, h);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const m0 = monthOf(Math.floor(at - w / 2 / px)) - 1;
    const m1 = monthOf(Math.ceil(at + w / 2 / px)) + 1;
    for (let m = m0; m <= m1; m++) {
      const a = monthStart(m);
      const x0 = w / 2 + (a - at) * px;
      const x1 = w / 2 + (monthStart(m + 1) - at) * px;
      c.globalAlpha = 0.28;
      c.fillStyle = '#fff';
      c.fillRect(Math.round(x0), 0, 1, h); // each month's first day
      const x = (x0 + x1) / 2;
      if (x < -30 || x > w + 30) continue;
      const e = edge(x, w);
      if (e <= 0.03) continue;
      const jan = ((m % 12) + 12) % 12 === 0;
      c.fillStyle = inkOf(seasonAt(a + 15, lat));
      c.globalAlpha = e;
      c.font = `${jan ? 'bold 11px' : '11px'} system-ui, sans-serif`;
      // the year stands at January
      c.fillText(jan ? yearLabel(Math.floor(m / 12)) : (MONTHS[((m % 12) + 12) % 12] ?? ''), x, h / 2 + 1);
    }
  };

  // a swap slides: the date comes in from the left as the time goes out to the right, and back;
  // the needle holds still over both
  const SLIDE = 320; // ms
  let slide: { from: HTMLCanvasElement; dir: number; t0: number } | null = null;
  const content = (c: CanvasRenderingContext2D, w: number, h: number) => {
    (mode === 'time' ? drawTime : drawDate)(c, w, h);
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  };
  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w, h } = s;
    if (slide) {
      const t = Math.min(1, (performance.now() - slide.t0) / SLIDE);
      const k = easeInOut(t); // ease in and out
      c.save();
      c.translate(slide.dir * w * (k - 1), 0);
      content(c, w, h);
      c.restore();
      c.drawImage(slide.from, slide.dir * w * k, 0, w, h);
      if (t < 1) requestAnimationFrame(draw);
      else slide = null;
    } else content(c, w, h);
    needle(c, w, h);
  };

  const paint = () => {
    // the scale not spinning is a compact label at the left; tap it to swap
    box.style.setProperty('--sw', `${box.clientWidth}px`);
    const name = { time: 'time of day', date: 'date' };
    const long = (m: Mode) => (m === 'time' ? clockWords(src.time()) : isoOf(day()));
    for (const [btn, m] of [[leftBtn, left()]] as [HTMLButtonElement, Mode][]) {
      btn.textContent = m === 'time' ? hourLabel(src.time()) : dateLabel(day());
      btn.title = `${name[m]}: tap to spin it`;
      btn.setAttribute('aria-label', `${name[m]} ${long(m)}: tap to spin it`);
    }
    cv.setAttribute('aria-label', name[mode]);
    cv.title = `${name[mode]}: drag, scroll or use the arrows`;
    if (mode === 'time') {
      cv.setAttribute('aria-valuemin', '0');
      cv.setAttribute('aria-valuemax', '24');
      cv.setAttribute('aria-valuenow', src.time().toFixed(2));
      cv.setAttribute('aria-valuetext', clockWords(src.time()));
    } else {
      cv.removeAttribute('aria-valuemin');
      cv.removeAttribute('aria-valuemax');
      cv.setAttribute('aria-valuenow', String(Math.round(day())));
      cv.setAttribute('aria-valuetext', isoOf(day()));
    }
    draw();
  };
  /**
   * the page calls this whenever it may have changed: the strip is made again only if the scale showing, the hour,
   * the day, the latitude or the box moved
   */
  const update = repainted(cv, () => `${mode}|${src.time()}|${day()}|${src.lat()}|${box.clientWidth}`, paint);
  const swapTo = (target: Mode, dir: number) => {
    // the picture as it was, without the needle, to slide away
    const sz = sized(cv);
    if (sz) {
      content(sz.c, sz.w, sz.h);
      const from = document.createElement('canvas');
      from.width = cv.width;
      from.height = cv.height;
      from.getContext('2d')?.drawImage(cv, 0, 0);
      slide = { from, dir, t0: performance.now() };
    }
    mode = target;
    stopGlide();
    pos = src.day();
    update();
  };
  leftBtn.onclick = () => swapTo(left(), 1); // the left one comes in from the left

  const move = (v: number) => {
    if (mode === 'time') {
      const d = Math.floor(v / 24);
      src.set(d, v - 24 * d);
    } else {
      pos = v;
      src.setDay(Math.round(v));
    }
  };
  let stopGlide = () => {};
  onKeys(cv, (e) => {
    // a quarter hour, an hour with shift; a day, a year
    const by = mode === 'time' ? (e.shiftKey ? 1 : 0.25) : e.shiftKey ? 365 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') move(val() - by);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') move(val() + by);
    else return false;
    return true;
  });
  let drag: { x: number; v: number; last: number; at: number; speed: number } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    stopGlide();
    cv.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, v: val(), last: e.clientX, at: performance.now(), speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    // units a ms; dragging right: the mark reads earlier
    drag.speed = dragSpeed(drag.speed, e.clientX - drag.last, pxPer(), now - drag.at);
    drag.last = e.clientX;
    drag.at = now;
    move(drag.v - (e.clientX - drag.x) / pxPer());
  });
  cv.addEventListener('pointerup', () => {
    const d = drag;
    drag = null;
    if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < (mode === 'time' ? 2.4e-4 : 1e-3)) return;
    // a flick of the date spins through years
    stopGlide = glide(
      d.speed * (mode === 'time' ? 1 : 8),
      mode === 'time' ? 320 : 700,
      mode === 'time' ? 5e-5 : 2e-4,
      (by) => move(val() + by),
    );
  });
  cv.addEventListener('pointercancel', () => {
    drag = null;
  });
  onWheel(cv, (e) => {
    const d = wheelBy(e);
    move(val() + (mode === 'time' ? d / 60 : d / 4));
  });
  return { update, box };
}
