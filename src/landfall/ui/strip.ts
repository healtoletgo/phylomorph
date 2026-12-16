// The strip: where one stands in space and time. A ribbon that slides under a fixed mark; drag, flick or scroll it
// either way. Three scales, always in one order: the latitude, the date, the hour. One is open; the other two are
// labels, each on its own side of it, and a tap on one opens it where it stands. The hours run on past midnight into
// the next day, or back into the one before (the moon and the stars go on from where they were). The hours and the
// latitudes are coloured by the sky the sun gives them; the date by its season. A red line on each is now: the viewer's
// own latitude (about), date and clock.

import { note } from '../log.ts';
import { sunElevation } from '../sky/when.ts';
import { dragSpeed, glide, onKeys, onWheel, repainted, sliderCanvas, wheelBy } from './instrument.ts';
import { easeInOut } from './math.ts';
import { clamp, clock, clockWords, el, needle, sized } from './ui.ts';
import { dayNumber, isoOf } from './when.ts';
import { latitudeOfZone } from './zones.ts';

/**
 * the strip reads and sets the hour, and the day (a day number: days since 1970-01-01),
 * which the config keeps as a date, and the
 * latitude (degrees, north over 0)
 */
type Source = {
  time: () => number;
  /** the day and the hour at once */
  set: (day: number, hours: number) => void;
  day: () => number;
  setDay: (day: number) => void;
  lat: () => number;
  setLat: (lat: number) => void;
};
type Mode = 'latitude' | 'date' | 'time';
const MODES: readonly Mode[] = ['latitude', 'date', 'time']; // as they stand, left to right
const YEAR = 365.2425;
const MIN_PER = 420; // pixels to one day, at the least: a wider strip shows one day across its width
const LATITUDES = 40; // degrees of latitude across the strip's width (over 10 pixels each, or the marks' names meet)
// the sky's colour by how high the sun stands, degrees: stylized; fixed colours, not the scene's
const SKY: [number, number, number, number][] = [
  [-18, 10, 20, 52],
  [-12, 20, 30, 78],
  [-8, 48, 45, 111],
  [-4, 166, 82, 124],
  [-0.5, 232, 126, 86],
  [5, 240, 180, 122],
  [13, 104, 168, 222],
  [50, 78, 150, 216],
];
export const skyAt = (sun: number) => {
  let i = 1;
  while (i < SKY.length - 1 && (SKY[i]?.[0] ?? 90) < sun) i++;
  const [h0, r0, g0, b0] = SKY[i - 1] ?? [0, 0, 0, 0];
  const [h1, r1, g1, b1] = SKY[i] ?? [90, 0, 0, 0];
  const k = clamp((sun - h0) / (h1 - h0), 0, 1);
  const m = (a: number, b: number) => Math.round(a + (b - a) * k);
  return [m(r0, r1), m(g0, g1), m(b0, b1)] as const;
};
const css = ([r, g, b]: readonly number[]) => `rgb(${r},${g},${b})`;
/**
 * a label's ink over the ribbon: black or white, whichever contrasts more with the colour beneath (WCAG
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

/** a latitude as it is written: 49°N, 33°S, 0° */
const latLabel = (lat: number) => {
  const d = Math.round(lat);
  return d === 0 ? '0°' : `${Math.abs(d)}°${d > 0 ? 'N' : 'S'}`;
};
/** and as it is said */
const latWords = (lat: number) => {
  const d = Math.round(lat);
  return d === 0 ? 'the equator' : `${Math.abs(d)} degrees ${d > 0 ? 'north' : 'south'}`;
};
/** the Earth's own circles, where the sun's year turns, and its poles */
const CIRCLES: [number, string][] = [
  [90, 'N pole'],
  [66.56, 'Arctic'],
  [23.44, 'Cancer'],
  [0, 'Equator'],
  [-23.44, 'Capricorn'],
  [-66.56, 'Antarctic'],
  [-90, 'S pole'],
];
/** a few places people know, from the northernmost one lived in to the southernmost city, none near another mark */
const PLACES: [number, string][] = [
  [82.5, 'Alert'],
  [51.5, 'London'],
  [40.7, 'New York'],
  [35.7, 'Tokyo'],
  [19.1, 'Mumbai'],
  [6.5, 'Lagos'],
  [-6.2, 'Jakarta'],
  [-33.9, 'Sydney'],
  [-54.8, 'Ushuaia'],
];

/** what the strip needs of a scale; every one has all of it */
type Scale = {
  /** the closed scale's label, and the value in words */
  label: () => string;
  words: () => string;
  value: () => number;
  move: (v: number) => void;
  /** it came to rest: the value settles */
  settle: () => void;
  /** the viewer's own value, wherever it stands on the ribbon (the hour: in each day shown); none: not known */
  now: () => number[];
  /** what that is, in words */
  nowWords: () => string;
  /** where it ends, if it does */
  range?: [number, number];
  /** pixels to a unit, on a strip this wide; under 0: it counts up to the left */
  per: (w: number) => number;
  /** what a key moves it, and a key with shift */
  step: [number, number];
  /** units a pixel of the wheel, down or to the right */
  wheel: number;
  /** a flick: the least speed that is one (units a ms), how much faster it spins, its fall (ms), where it stops */
  flick: { least: number; spin: number; fall: number; stop: number };
  draw: (c: CanvasRenderingContext2D, w: number, h: number) => void;
};

/** today, by the viewer's calendar */
const today = () => {
  const t = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  return dayNumber(`${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`) as number;
};
/** the viewer's clock, in hours, to the minute */
const clockNow = () => new Date().getHours() + new Date().getMinutes() / 60;
const NOW = '#ff3b30'; // as calendars mark it

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: backlog 4: split the strip's drawing from its input
export function createStrip(src: Source) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const here = latitudeOfZone(zone);
  if (here === null) note(`the time zone ${zone} names no place, so the latitudes do not show where you are`);
  const box = el('div', 'glass');
  box.id = 'strip';
  const cv = sliderCanvas('time of day', 0, 24); // its label and range follow the open scale (paint)
  const ends = [el('div', 'closed'), el('div', 'closed right')] as const;
  box.append(cv, ...ends);
  document.body.append(box);

  let mode: Mode = 'time';
  let pos = src.day(); // the date's position, in fractional days (the config keeps whole ones)
  const day = () => (Math.round(pos) === src.day() ? pos : src.day());
  // the ribbon's own labels fade out before they reach a closed scale's
  const edge = (x: number, w: number) => {
    const [l, r] = ends.map((e) => e.offsetWidth + 8) as [number, number];
    return clamp(Math.min(x - l, w - r - x) / 30, 0, 1);
  };
  /** a label of the ribbon, in the ink that shows on `ground` */
  const write = (
    c: CanvasRenderingContext2D,
    [w, h]: readonly [number, number],
    x: number,
    text: string,
    ground: readonly number[],
    bold = false,
  ) => {
    if (x < -40 || x > w + 40) return;
    const e = edge(x, w);
    if (e <= 0.03) return;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `${bold ? 'bold ' : ''}11px system-ui, sans-serif`;
    c.fillStyle = inkOf(ground);
    c.globalAlpha = e; // under the needle too: the needle lies over it
    c.fillText(text, x, h / 2 + 1);
    c.globalAlpha = 1;
  };
  /** the ribbon itself: a colour for what stands at each place along it */
  const colourIn = (c: CanvasRenderingContext2D, w: number, h: number, colour: (v: number) => readonly number[]) => {
    const { value, per } = scales[mode];
    const [at, px] = [value(), per(w)];
    for (let x = 0; x < w; x += 2) {
      c.fillStyle = css(colour(at + (x + 1 - w / 2) / px));
      c.fillRect(x, 0, 2, h);
    }
  };
  const line = (c: CanvasRenderingContext2D, x: number, y: number, h: number) => {
    c.globalAlpha = 0.28;
    c.fillStyle = '#fff';
    c.fillRect(Math.round(x), y, 1, h);
    c.globalAlpha = 1;
  };

  const drawTime = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const at = scales.time.value();
    const px = scales.time.per(w);
    const sky = (hours: number) => skyAt(sunElevation(0, hours, src.lat()));
    colourIn(c, w, h, sky);
    // every third hour, labelled; no ticks
    for (let k = 3 * Math.floor((at - w / 2 / px) / 3); k <= at + w / 2 / px + 3; k += 3)
      write(c, [w, h], w / 2 + (k - at) * px, clock(k), sky(k));
  };

  const drawDate = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const at = day();
    const px = scales.date.per(w);
    const lat = src.lat();
    colourIn(c, w, h, (d) => seasonAt(d, lat));
    const m0 = monthOf(Math.floor(at - w / 2 / px)) - 1;
    const m1 = monthOf(Math.ceil(at + w / 2 / px)) + 1;
    for (let m = m0; m <= m1; m++) {
      const a = monthStart(m);
      const x0 = w / 2 + (a - at) * px;
      line(c, x0, 0, h); // each month's first day
      const jan = ((m % 12) + 12) % 12 === 0;
      // the year stands at January
      const text = jan ? yearLabel(Math.floor(m / 12)) : (MONTHS[((m % 12) + 12) % 12] ?? '');
      write(c, [w, h], (x0 + w / 2 + (monthStart(m + 1) - at) * px) / 2, text, seasonAt(a + 15, lat), jan);
    }
  };

  const drawLatitude = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const at = src.lat();
    const px = scales.latitude.per(w);
    const sky = (lat: number) => (Math.abs(lat) > 90 ? [0, 0, 0] : skyAt(sunElevation(src.day(), src.time(), lat)));
    colourIn(c, w, h, sky);
    // (the equator and the poles have their names instead)
    for (const k of [15, 30, 45, 60, 75].flatMap((d) => [-d, d]))
      write(c, [w, h], w / 2 + (k - at) * px, latLabel(k), sky(k));
    for (const marks of [CIRCLES, PLACES])
      for (const [lat, mark] of marks) {
        const x = w / 2 + (lat - at) * px;
        for (const y of [0, h - 4]) line(c, x, y, 4); // (a tick above its name and one below)
        // (a pole's name stands on the Earth's side of it)
        const aside = Math.abs(lat) < 90 ? 0 : -28 * Math.sign(lat * px);
        write(c, [w, h], x + aside, mark, sky(lat), marks === CIRCLES);
      }
  };

  const scales: Record<Mode, Scale> = {
    latitude: {
      label: () => latLabel(src.lat()),
      words: () => latWords(src.lat()),
      value: src.lat,
      move: src.setLat,
      settle: () => src.setLat(Math.round(src.lat())), // it slides under the finger, and rests on a whole degree
      now: () => (here === null ? [] : [here]),
      nowWords: () =>
        here === null ? '' : `the red line is about where you are, ${latLabel(here)}, by your time zone`,
      range: [-90, 90],
      per: (w) => -Math.max(MIN_PER, w) / LATITUDES, // north at the left
      step: [1, 15],
      wheel: -1 / 12,
      flick: { least: 4e-3, spin: 1, fall: 320, stop: 1e-3 },
      draw: drawLatitude,
    },
    date: {
      label: () => dateLabel(day()),
      words: () => isoOf(day()),
      value: day,
      move: (v) => {
        pos = v;
        src.setDay(Math.round(v));
      },
      settle: () => {},
      now: () => [today()],
      nowWords: () => 'the red line is today',
      per: (w) => Math.max(MIN_PER, w) / YEAR,
      step: [1, 365],
      wheel: 1 / 4,
      flick: { least: 1e-3, spin: 8, fall: 700, stop: 2e-4 }, // spins through years
      draw: drawDate,
    },
    time: {
      label: () => hourLabel(src.time()),
      words: () => clockWords(src.time()),
      // the hours are counted from 1970-01-01, so a drag over midnight takes the day with it
      value: () => 24 * src.day() + src.time(),
      move: (v) => {
        const d = Math.floor(v / 24);
        src.set(d, v - 24 * d);
      },
      settle: () => {},
      now: () => [-1, 0, 1].map((d) => 24 * (src.day() + d) + clockNow()),
      nowWords: () => `the red line is now, ${clock(clockNow())} by your clock`,
      per: (w) => Math.max(MIN_PER, w) / 24,
      step: [0.25, 1],
      wheel: 1 / 60,
      flick: { least: 2.4e-4, spin: 1, fall: 320, stop: 5e-5 },
      draw: drawTime,
    },
  };
  const name: Record<Mode, string> = { latitude: 'latitude', date: 'date', time: 'time of day' };
  const move = (v: number) => {
    const [lo, hi] = scales[mode].range ?? [-Infinity, Infinity];
    scales[mode].move(clamp(v, lo, hi));
  };
  const pxPer = () => scales[mode].per(cv.clientWidth);

  const buttons = Object.fromEntries(
    MODES.map((m) => {
      const b = el('button', 'modebtn');
      b.type = 'button';
      b.onclick = () => swapTo(m);
      return [m, b];
    }),
  ) as Record<Mode, HTMLButtonElement>;
  /** each closed scale's label on its side of the open one */
  const arrange = () => {
    const open = MODES.indexOf(mode);
    ends[0].replaceChildren(...MODES.slice(0, open).map((m) => buttons[m]));
    ends[1].replaceChildren(...MODES.slice(open + 1).map((m) => buttons[m]));
  };
  arrange();

  // a swap slides: what opens comes in from its own side as what closes goes out at the other;
  // the needle holds still over both
  const SLIDE = 320; // ms
  let slide: { from: HTMLCanvasElement; dir: number; t0: number } | null = null;
  const content = (c: CanvasRenderingContext2D, w: number, h: number) => {
    const { draw: ribbon, now, value, per } = scales[mode];
    ribbon(c, w, h);
    c.shadowBlur = 0;
    c.globalAlpha = 1;
    for (const v of now()) {
      const x = Math.round(w / 2 + (v - value()) * per(w));
      // dark round it, or it is lost on a red dusk
      for (const [colour, more] of [
        ['rgba(0,0,0,.6)', 1],
        [NOW, 0],
      ] as const) {
        c.fillStyle = colour;
        c.fillRect(x - 1 - more, 0, 2 + 2 * more, h);
        c.beginPath();
        c.arc(x, h - 4, 3.5 + more, 0, 2 * Math.PI);
        c.fill();
      }
    }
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
    for (const m of MODES) {
      buttons[m].textContent = scales[m].label();
      buttons[m].title = `${name[m]}: tap to spin it`;
      buttons[m].setAttribute('aria-label', `${name[m]} ${scales[m].words()}: tap to spin it`);
    }
    cv.setAttribute('aria-label', name[mode]);
    const mark = scales[mode].nowWords();
    cv.title = [`${name[mode]}: drag, scroll or use the arrows`, mark].filter(Boolean).join('; ');
    cv.setAttribute('aria-description', mark);
    const ends_ = mode === 'time' ? [0, 24] : scales[mode].range;
    for (const [i, side] of (['min', 'max'] as const).entries())
      if (ends_) cv.setAttribute(`aria-value${side}`, String(ends_[i]));
      else cv.removeAttribute(`aria-value${side}`);
    const at = mode === 'time' ? src.time() : scales[mode].value();
    cv.setAttribute('aria-valuenow', at.toFixed(mode === 'time' ? 2 : 0));
    cv.setAttribute('aria-valuetext', scales[mode].words());
    draw();
  };
  /** the page calls this whenever it may have changed: the strip is made again only if something it shows has */
  const update = repainted(
    cv,
    () => `${mode}|${src.time()}|${day()}|${src.lat()}|${box.clientWidth}|${scales[mode].now()}`,
    paint,
  );
  const swapTo = (target: Mode) => {
    rest();
    // the picture as it was, without the needle, to slide away
    const sz = sized(cv);
    if (sz) {
      content(sz.c, sz.w, sz.h);
      const from = document.createElement('canvas');
      from.width = cv.width;
      from.height = cv.height;
      from.getContext('2d')?.drawImage(cv, 0, 0);
      slide = { from, dir: MODES.indexOf(target) < MODES.indexOf(mode) ? 1 : -1, t0: performance.now() };
    }
    mode = target;
    pos = src.day();
    arrange();
    cv.focus({ preventScroll: true }); // (its own button is gone)
    update();
  };

  let stopGlide = () => {};
  let idle = 0; // the wheel says nothing when it stops: it has when it is quiet this long
  /** whatever moved it is over: it stands still, and settles */
  const rest = () => {
    stopGlide();
    clearTimeout(idle);
    scales[mode].settle();
  };
  onKeys(cv, (e) => {
    const by = scales[mode].step[e.shiftKey ? 1 : 0];
    const right = by * Math.sign(pxPer()); // left and right go by the ribbon, up and down by the number
    const to = { ArrowLeft: -right, ArrowDown: -by, ArrowRight: right, ArrowUp: by }[e.key];
    if (to === undefined) return false;
    rest();
    move(scales[mode].value() + to);
    return true;
  });
  let drag: { x: number; v: number; last: number; at: number; speed: number } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    stopGlide();
    clearTimeout(idle);
    cv.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, v: scales[mode].value(), last: e.clientX, at: performance.now(), speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    // units a ms; dragging right: the mark reads what lies to its left
    drag.speed = dragSpeed(drag.speed, e.clientX - drag.last, pxPer(), now - drag.at);
    drag.last = e.clientX;
    drag.at = now;
    move(drag.v - (e.clientX - drag.x) / pxPer());
  });
  cv.addEventListener('pointerup', () => {
    const d = drag;
    drag = null;
    if (!d) return;
    const { least, spin, fall, stop } = scales[mode].flick;
    if (performance.now() - d.at > 80 || Math.abs(d.speed) < least) rest();
    else stopGlide = glide(d.speed * spin, fall, stop, (by) => move(scales[mode].value() + by), undefined, rest);
  });
  cv.addEventListener('pointercancel', () => {
    drag = null;
    rest();
  });
  onWheel(cv, (e) => {
    stopGlide();
    clearTimeout(idle);
    move(scales[mode].value() + wheelBy(e) * scales[mode].wheel);
    idle = window.setTimeout(rest, 200);
  });
  /** it stands still: something else moves the day and the hour now */
  const stop = () => {
    drag = null;
    rest();
  };
  setInterval(update, 20_000); // now moves on by itself
  return { update, stop, box };
}
