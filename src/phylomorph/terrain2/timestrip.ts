// The time strip: a ribbon that slides under a fixed mark; drag or scroll either way. Three scales, one at a time: the hours of a day (wraps round midnight,
// glides on after a flick; under the hours, stylized sky colours: night, sunrise, day, sunset), the months and years of the date (glides), and the journey,
// the way round the loop the solar system travels (journey.ts): a flick there spins it on as on a bearing, slowing over minutes, until a touch
// on the ribbon. The two scales not showing are compact labels at the ends: in the cycle date, time, journey, the one before at the left, the one after at the right.
import { AROUND, travelled } from './journey.ts';
import { PASSES } from './journeystars.ts';
import { clamp, clock, el, needle, sized } from './ui.ts';
import { isoOf } from './when.ts';

/** the strip reads and sets the hour, and the day (a day number: days since 1970-01-01), which the config keeps as a date; `lat` tells the summer's side */
type Source = {
  time: () => number;
  set: (hours: number) => void;
  day: () => number;
  setDay: (day: number) => void;
  lat: () => number;
  journey: () => number;
  setJourney: (deg: number) => void;
};
type Mode = 'time' | 'date' | 'journey';
const CYCLE: Mode[] = ['date', 'time', 'journey'];
const JOURNEY_PX_PER_LY = 8; // the journey's ribbon: pixels to a light year along the loop, whatever the width
const FLICK_MIN = 0.05; // px/ms: a slower lift than this leaves the journey where the finger put it
const BEARING = 120; // seconds: a flicked journey spins on as on a bearing, its speed falling by e in two minutes
const FASTEST = 1.5; // seconds a loop takes at the hardest flick: a harder flick is faster, up to this
const SLOWEST = 3600; // and when it has run down so far, a loop an hour, it stops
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
/** the hours' ink over the ribbon at `hr`: black or white, whichever contrasts more with the colour beneath (WCAG relative luminance;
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

// the date's ribbon: a calm blue, lighter toward the summer of the chosen hemisphere (by the day's place in the year, the solstice at day 172)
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
/** how far round the loop, in words: '42 light years along the journey' */
const journeyLabel = (deg: number) =>
  `${Math.round(travelled(deg)) % Math.round(AROUND)} light years along the journey`;
/** the journey's compact label: a star with the streaks of speed behind it */
const JOURNEY_ICON =
  '<svg viewBox="0 0 24 16" width="24" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 5h8M4 8h7M2 11h8" opacity=".7"/><path d="M18 2.5l1.3 4.2 4.2 1.3-4.2 1.3L18 13.5l-1.3-4.2L12.5 8l4.2-1.3z" fill="currentColor" stroke-width="1"/></svg>';
/** the hour alone: 12am, 5pm */
const hourLabel = (h: number) => {
  const k = Math.floor(((h % 24) + 24) % 24);
  return `${k % 12 || 12}${k < 12 ? 'am' : 'pm'}`;
};

export function createTimeStrip(src: Source) {
  const box = el('div', 'glass');
  box.id = 'strip';
  const cv = el('canvas');
  cv.tabIndex = 0;
  cv.setAttribute('role', 'slider');
  const leftBtn = el('button', 'modebtn');
  const rightBtn = el('button', 'modebtn right');
  leftBtn.type = 'button';
  rightBtn.type = 'button';
  box.append(cv, leftBtn, rightBtn);
  document.body.append(box);

  // one strip, three scales, never two at once: the hours of a day, the months and years (the hour holds), or the way round the loop
  let mode: Mode = 'time';
  let pos = src.day(); // the date's position, in fractional days (the config keeps whole ones)
  const day = () => (Math.round(pos) === src.day() ? pos : src.day());
  const val = () => (mode === 'time' ? src.time() : mode === 'date' ? day() : src.journey());
  const per = () => Math.max(MIN_PER, cv.clientWidth); // pixels to one day (time) or one year (date)
  const PX_PER_DEG = (JOURNEY_PX_PER_LY * AROUND) / 360; // the journey's pixels to a degree
  const pxPer = () => (mode === 'time' ? per() / 24 : mode === 'date' ? per() / YEAR : PX_PER_DEG); // pixels to a unit: an hour, a day, a degree
  const other = (m: Mode, by: number) => CYCLE[(CYCLE.indexOf(m) + by + CYCLE.length) % CYCLE.length] as Mode;
  const left = () => other(mode, -1);
  const right = () => other(mode, 1);
  // the labels of the two scales not showing sit at the ends; the ribbon's own labels fade out before they reach one
  const edge = (x: number, w: number) => {
    const clearL = (leftBtn.offsetWidth || 64) + 8;
    const clearR = (rightBtn.offsetWidth || 64) + 8;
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
      c.fillText(clock(k, false), x, h / 2 + 1);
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
      c.fillText(jan ? yearLabel(Math.floor(m / 12)) : (MONTHS[((m % 12) + 12) % 12] ?? ''), x, h / 2 + 1); // the year stands at January
    }
  };

  // the journey's ribbon: a deep blue, a tick each light year along the journey (longer each 10) and a number each 10, and the bright
  // stars' names where it passes them. Where two would overlap, a star's name wins over a number, then the one nearer the needle
  let homeX = Number.NaN; // where home was drawn on the ribbon, for a tap
  const drawJourney = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const at = src.journey();
    c.fillStyle = 'rgb(12,16,38)';
    c.fillRect(0, 0, w, h);
    const x = (deg: number) => w / 2 + (((((deg - at + 540) % 360) + 360) % 360) - 180) * PX_PER_DEG; // the nearest of the loop's turns
    const ofLy = (ly: number) => (ly / AROUND) * 360;
    const all = Math.floor(AROUND);
    c.fillStyle = '#fff';
    for (let ly = 0; ly < all; ly++) {
      c.globalAlpha = ly % 10 ? 0.18 : 0.4;
      c.fillRect(Math.round(x(ofLy(ly))), h - (ly % 10 ? 3 : 6), 1, ly % 10 ? 3 : 6);
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    type Mark = { px: number; text: string; star: boolean; half: number };
    const marks: Mark[] = [];
    c.font = '11px system-ui, sans-serif';
    for (const [deg, name] of PASSES)
      marks.push({ px: x(deg), text: name, star: true, half: c.measureText(name).width / 2 + 8 });
    c.font = '10px system-ui, sans-serif';
    for (let ly = 0; ly < all - 5; ly += 10) {
      const text = `${ly} ly`;
      marks.push({ px: x(ofLy(ly)), text, star: false, half: c.measureText(text).width / 2 + 6 });
    }
    // home: the solar system's place, a house outlined as the compass's sun and moon are; a tap on it goes home
    homeX = x(0);
    c.save();
    c.globalAlpha = edge(homeX, w);
    c.lineWidth = 2.5;
    c.strokeStyle = '#0e1620';
    c.fillStyle = '#fff';
    c.beginPath();
    const hx = homeX;
    const hy = h / 2;
    c.moveTo(hx, hy - 7);
    c.lineTo(hx + 7, hy - 1);
    c.lineTo(hx + 5, hy - 1);
    c.lineTo(hx + 5, hy + 6);
    c.lineTo(hx - 5, hy + 6);
    c.lineTo(hx - 5, hy - 1);
    c.lineTo(hx - 7, hy - 1);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
    marks.push({ px: homeX, text: '', star: true, half: 12 }); // the icon's room: no label over it
    marks.sort((a, b) => (a.star === b.star ? Math.abs(a.px - w / 2) - Math.abs(b.px - w / 2) : a.star ? -1 : 1));
    const shown: Mark[] = [];
    for (const m of marks) {
      if (shown.some((o) => Math.abs(o.px - m.px) < o.half + m.half)) continue;
      const e = edge(m.px, w);
      if (e <= 0.03) continue;
      shown.push(m);
      if (!m.text) continue;
      c.globalAlpha = e * (m.star ? 1 : 0.6);
      c.font = m.star ? '11px system-ui, sans-serif' : '10px system-ui, sans-serif';
      c.fillText(m.text, m.px, h / 2);
    }
  };

  // a swap slides: the date comes in from the left as the time goes out to the right, and back; the needle holds still over both
  const SLIDE = 320; // ms
  let slide: { from: HTMLCanvasElement; dir: number; t0: number } | null = null;
  const content = (c: CanvasRenderingContext2D, w: number, h: number) => {
    (mode === 'time' ? drawTime : mode === 'date' ? drawDate : drawJourney)(c, w, h);
    c.shadowBlur = 0;
    c.globalAlpha = 1;
  };
  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w, h } = s;
    if (slide) {
      const t = Math.min(1, (performance.now() - slide.t0) / SLIDE);
      const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease in and out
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

  const update = () => {
    // the two not spinning are compact labels: the one before in the cycle at the left, the one after at the right; tap one to swap
    box.style.setProperty('--sw', `${box.clientWidth}px`);
    const name = { time: 'time of day', date: 'date', journey: 'journey' };
    const long = (m: Mode) =>
      m === 'time' ? clock(src.time(), true) : m === 'date' ? isoOf(day()) : journeyLabel(src.journey());
    for (const [btn, m] of [
      [leftBtn, left()],
      [rightBtn, right()],
    ] as [HTMLButtonElement, Mode][]) {
      if (m === 'journey') btn.innerHTML = JOURNEY_ICON;
      else btn.textContent = m === 'time' ? hourLabel(src.time()) : dateLabel(day());
      btn.title = `${name[m]}: tap to spin it`;
      btn.setAttribute('aria-label', `${name[m]} ${long(m)}: tap to spin it`);
    }
    cv.setAttribute('aria-label', name[mode]);
    cv.title = `${name[mode]}: drag, scroll or use the arrows`;
    if (mode === 'time') {
      cv.setAttribute('aria-valuemin', '0');
      cv.setAttribute('aria-valuemax', '24');
      cv.setAttribute('aria-valuenow', src.time().toFixed(2));
      cv.setAttribute('aria-valuetext', clock(src.time(), true));
    } else if (mode === 'journey') {
      cv.setAttribute('aria-valuemin', '0');
      cv.setAttribute('aria-valuemax', '360');
      cv.setAttribute('aria-valuenow', src.journey().toFixed(1));
      cv.setAttribute('aria-valuetext', journeyLabel(src.journey()));
    } else {
      cv.removeAttribute('aria-valuemin');
      cv.removeAttribute('aria-valuemax');
      cv.setAttribute('aria-valuenow', String(Math.round(day())));
      cv.setAttribute('aria-valuetext', isoOf(day()));
    }
    draw();
  };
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
    cancelAnimationFrame(glide);
    pos = src.day();
    update();
  };
  leftBtn.onclick = () => swapTo(left(), 1); // the left one comes in from the left
  rightBtn.onclick = () => swapTo(right(), -1);

  const move = (v: number) => {
    if (mode === 'time') src.set(((v % 24) + 24) % 24);
    else if (mode === 'journey') src.setJourney(((v % 360) + 360) % 360);
    else {
      pos = v;
      src.setDay(Math.round(v));
    }
  };
  let glide = 0;
  // the journey's spin, whatever the strip shows: degrees a ms, round and round, slowing as on a bearing (BEARING) until it all but stops;
  // a touch on the ribbon stops it
  let drift = 0;
  const stopDrift = () => cancelAnimationFrame(drift);
  const startDrift = (start: number) => {
    stopDrift();
    let speed = start;
    let t = performance.now();
    const go = (now: number) => {
      const dt = Math.min(100, now - t);
      t = now;
      src.setJourney((((src.journey() + speed * dt) % 360) + 360) % 360);
      speed *= Math.exp(-dt / (BEARING * 1000));
      if (Math.abs(speed) > 360 / (SLOWEST * 1000)) drift = requestAnimationFrame(go);
    };
    drift = requestAnimationFrame(go);
  };
  cv.addEventListener('keydown', (e) => {
    const by =
      mode === 'time' ? (e.shiftKey ? 1 : 0.25) : mode === 'date' ? (e.shiftKey ? 365 : 1) : e.shiftKey ? 10 : 1; // a quarter hour, an hour with shift; a day, a year; a degree, ten
    if (mode === 'journey' && (e.key === 'Home' || e.key === 'h')) goHome();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') move(val() - by);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') move(val() + by);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  let drag: { x: number; v: number; last: number; at: number; speed: number } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(glide);
    stopDrift();
    cv.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, v: val(), last: e.clientX, at: performance.now(), speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.at);
    drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / pxPer() / dt); // units a ms; dragging right: the mark reads earlier
    drag.last = e.clientX;
    drag.at = now;
    move(drag.v - (e.clientX - drag.x) / pxPer());
  });
  /** glides home the shorter way round, easing in and out */
  const goHome = () => {
    stopDrift();
    const from = src.journey();
    const by = ((((0 - from + 540) % 360) + 360) % 360) - 180;
    const t0 = performance.now();
    const ms = 600 + 8 * Math.abs(by); // longer the farther
    const go = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      src.setJourney((((from + by * k) % 360) + 360) % 360);
      if (t < 1) drift = requestAnimationFrame(go);
    };
    drift = requestAnimationFrame(go);
  };
  cv.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    // a tap (not a drag) on home goes home, as a tap on the compass's sun faces it
    if (d && mode === 'journey' && Math.abs(e.clientX - d.x) < 6) {
      const px = e.clientX - cv.getBoundingClientRect().left;
      if (Math.abs(px - homeX) < 24) {
        goHome();
        return;
      }
    }
    if (d && mode === 'journey') {
      // the flick's speed is the spin's: the ribbon goes on as fast as the finger left it (to a loop in FASTEST), in its direction;
      // lifting slowly leaves it
      const v = Math.abs(d.speed) * PX_PER_DEG; // px/ms
      if (performance.now() - d.at > 80 || v < FLICK_MIN) return;
      startDrift(Math.sign(d.speed) * Math.min(Math.abs(d.speed), 360 / (FASTEST * 1000)));
      return;
    }
    if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < (mode === 'time' ? 2.4e-4 : 1e-3)) return;
    let speed = d.speed * (mode === 'time' ? 1 : 8); // a flick of the date spins through years
    let t = performance.now();
    const go = (now: number) => {
      const dt = now - t;
      t = now;
      move(val() + speed * dt);
      speed *= Math.exp(-dt / (mode === 'time' ? 320 : 700));
      if (Math.abs(speed) > (mode === 'time' ? 5e-5 : 2e-4)) glide = requestAnimationFrame(go);
    };
    glide = requestAnimationFrame(go);
  });
  cv.addEventListener('pointercancel', () => {
    drag = null;
  });
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      move(val() + (mode === 'time' ? d / 60 : mode === 'date' ? d / 4 : d / PX_PER_DEG));
    },
    { passive: false },
  );
  new ResizeObserver(update).observe(cv);
  return { update, box };
}
