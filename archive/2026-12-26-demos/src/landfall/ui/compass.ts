// The compass: a band along the top, edge to edge; the heading in the middle, ticks and letters either side,
// the sun and the moon at
// their bearings. Drag to turn (it glides on after a flick, as the time strip does); tap a mark to face it.
import { dragSpeed, glide, onKeys, onWheel, repainted, sliderCanvas, tween, wheelBy } from './instrument.ts';
import { easeOutCubic, wrapDeg } from './math.ts';
import { ink, theme } from './theme.ts';
import { clamp, needle, sized } from './ui.ts';

export type Luminary = { kind: 'sun' | 'moon'; bearing: number; elevation: number }; // degrees
type Source = { yaw: () => number; turn: (deg: number) => void; marks: () => Luminary[] };

const WINDS = 'N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW'.split(' ');
/** the compass's width, pixels, from which the directions between the eight have room */
const WIDE = 600;

/** the sun: a disc and its rays */
function drawSun(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.beginPath();
  c.arc(x, y, 3.1, 0, 7);
  c.fill();
  c.lineWidth = 1.3;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const [dx, dy] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    c.moveTo(x + 5.2 * dx, y + 5.2 * dy);
    c.lineTo(x + 7.2 * dx, y + 7.2 * dy);
  }
  c.stroke();
}

/** the moon: a crescent, a disc less another that covers its upper right */
function drawMoon(c: CanvasRenderingContext2D, x: number, y: number): void {
  const [disc, bite, off, way] = [6.2, 5.2, 3.3, -0.6];
  // the horns, where the two edges cross, seen from each middle
  const a = Math.acos((disc ** 2 + off ** 2 - bite ** 2) / (2 * disc * off));
  const b = Math.acos((bite ** 2 + off ** 2 - disc ** 2) / (2 * bite * off));
  c.beginPath();
  c.arc(x, y, disc, way + a, way - a + 2 * Math.PI);
  c.arc(x + off * Math.cos(way), y + off * Math.sin(way), bite, way + Math.PI + b, way + Math.PI - b, true);
  c.fill();
}

export function createCompass(src: Source) {
  const cv = sliderCanvas('compass: arrows turn, S faces the sun, M the moon', 0, 360, 'compass');
  document.body.append(cv);
  let hit: { x: number; b: number }[] = [];
  let stop = () => {}; // what ends the move or glide under way

  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w } = s;
    const hd = src.yaw();
    const ppd = w / 180;
    const fade = (x: number) => clamp((Math.min(x, w - x) - 14) / 36, 0, 1);
    c.lineCap = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const fg = ink('--fg');
    c.strokeStyle = fg;
    c.fillStyle = fg;
    const bodies = src.marks().flatMap((m) => {
      // up: full; just below the horizon: dim (about to rise or just set); deep below: not shown
      const a = m.elevation >= 0 ? 1 : m.elevation > -18 ? 0.35 : 0;
      const dx = wrapDeg(m.bearing - hd);
      return a ? [{ ...m, a, dx, x: clamp(w / 2 + dx * ppd, 18, w - 18) }] : [];
    });
    const by = w >= WIDE ? 22.5 : 45;
    for (let d = Math.floor((hd - 135) / by) * by; d <= hd + 135; d += by) {
      // the directions, no ticks: the four, the four between, and where there is room the eight between those, each
      // fainter than the last; a letter makes way for the sun or the moon
      const x = w / 2 + (d - hd) * ppd;
      const n = Math.round((((d % 360) + 360) % 360) / 22.5) % 16;
      const [font, strength] = n % 4 === 0 ? ['600 13px', 1] : n % 2 === 0 ? ['11px', 0.7] : (['9.5px', 0.38] as const);
      const name = WINDS[n] as string;
      const clear = 8 + 3.5 * name.length;
      const room = Math.min(1, ...bodies.map((m) => clamp((Math.abs(m.x - x) - clear) / 6, 0, 1)));
      const e = fade(x) * room;
      if (e <= 0) continue;
      c.font = `${font} system-ui, sans-serif`;
      c.globalAlpha = e * strength;
      c.fillText(name, x, s.h / 2 + 1);
    }
    hit = [];
    for (const m of bodies) {
      const { dx, x } = m;
      const y = s.h / 2 + 1;
      hit.push({ x, b: hd + dx });
      c.globalAlpha = m.a;
      (m.kind === 'sun' ? drawSun : drawMoon)(c, x, y);
      if (Math.abs(dx * ppd) > w / 2 - 18) {
        c.lineWidth = 1.6;
        c.beginPath();
        const k = dx > 0 ? 1 : -1;
        c.moveTo(x + k * 11, y - 4);
        c.lineTo(x + k * 15, y);
        c.lineTo(x + k * 11, y + 4);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    needle(c, w, s.h);
  };

  const paint = () => {
    const deg = ((src.yaw() % 360) + 360) % 360;
    cv.setAttribute('aria-valuenow', String(Math.round(deg)));
    cv.setAttribute(
      'aria-valuetext',
      `${Math.round(deg)} degrees, ${
        ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(deg / 45) % 8]
      }`,
    );
    draw();
  };
  /**
   * the page calls this whenever it may have changed: the picture is made again only if the yaw,
   * the sun or the moon moved (or the box resized)
   */
  const update = repainted(
    cv,
    () => `${theme()}|${src.yaw()}|${src.marks().map((m) => `${m.kind},${m.bearing},${m.elevation}`)}`,
    paint,
  );

  const faceTo = (deg: number) => {
    stop();
    const from = src.yaw();
    const by = wrapDeg(deg - from);
    stop = tween(400, easeOutCubic, (k) => src.turn(from + by * k));
  };

  type Drag = { x: number; yaw: number; t: number; moved: boolean; last: number; at: number; speed: number };
  let drag: Drag | null = null;
  const ppd = () => cv.clientWidth / 180; // pixels to a degree
  cv.addEventListener('pointerdown', (e) => {
    stop();
    cv.setPointerCapture(e.pointerId);
    const now = performance.now();
    drag = { x: e.clientX, yaw: src.yaw(), t: now, moved: false, last: e.clientX, at: now, speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) drag.moved = true;
    const now = performance.now();
    drag.speed = dragSpeed(drag.speed, e.clientX - drag.last, ppd(), now - drag.at); // degrees a ms
    drag.last = e.clientX;
    drag.at = now;
    if (drag.moved) src.turn(drag.yaw - dx / ppd()); // grab the band: it follows the pointer
  });
  cv.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    if (d?.moved) {
      // a flick: glide on, slowing as the time strip does
      if (performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-3) return;
      stop = glide(d.speed, 320, 2e-3, (by) => src.turn(src.yaw() + by));
      return;
    }
    if (!d || performance.now() - d.t > 400) return;
    const px = e.clientX - cv.getBoundingClientRect().left;
    let best: { x: number; b: number } | null = null;
    for (const m of hit) if (Math.abs(m.x - px) < 24 && (!best || Math.abs(m.x - px) < Math.abs(best.x - px))) best = m;
    if (best) faceTo(best.b);
  });
  cv.addEventListener('pointercancel', () => {
    drag = null;
  });
  onWheel(cv, (e) => src.turn(src.yaw() + wheelBy(e) * 0.1));
  onKeys(cv, (e) => {
    const by = e.shiftKey ? 15 : 3;
    const kind = e.key === 's' ? 'sun' : e.key === 'm' ? 'moon' : '';
    if (e.key === 'ArrowLeft') src.turn(src.yaw() - by);
    else if (e.key === 'ArrowRight') src.turn(src.yaw() + by);
    else if (kind) {
      const m = src.marks().find((x) => x.kind === kind);
      if (m) faceTo(m.bearing);
    } else return false;
    return true;
  });
  return { update };
}
