// The compass: a band along the top, edge to edge; the heading in the middle, ticks and letters either side,
// the sun and the moon at
// their bearings. Drag to turn (it glides on after a flick, as the time strip does); tap a mark to face it.
import { dragSpeed, glide, onKeys, onWheel, repainted, sliderCanvas, tween, wheelBy } from './instrument.ts';
import { easeOutCubic, wrapDeg } from './math.ts';
import { ink, theme } from './theme.ts';
import { clamp, GOLD, needle, sized } from './ui.ts';

export type Luminary = { kind: 'sun' | 'moon'; bearing: number; elevation: number }; // degrees
type Source = { yaw: () => number; turn: (deg: number) => void; marks: () => Luminary[] };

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
    const band = ink('--band');
    c.strokeStyle = fg;
    c.fillStyle = fg;
    c.lineWidth = 1.4;
    for (let d = Math.floor((hd - 135) / 45) * 45; d <= hd + 135; d += 45) {
      // the eight directions, no ticks
      const x = w / 2 + (d - hd) * ppd;
      const e = fade(x);
      if (e <= 0) continue;
      const n = ((d % 360) + 360) % 360;
      const card = n % 90 === 0;
      c.font = card ? '600 13px system-ui, sans-serif' : '11px system-ui, sans-serif';
      c.globalAlpha = e * (card ? 1 : 0.75);
      c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][n / 45] ?? '', x, s.h / 2 + 1);
    }
    c.globalAlpha = 1;
    hit = [];
    for (const m of src.marks()) {
      // up: full; just below the horizon: dim (about to rise or just set); deep below: not shown
      const a = m.elevation >= 0 ? 1 : m.elevation > -18 ? 0.35 : 0;
      if (!a) continue;
      const dx = wrapDeg(m.bearing - hd);
      const x = clamp(w / 2 + dx * ppd, 18, w - 18);
      const y = s.h / 2 + 1; // stamped over the letters, outlined in the band's colour so both read
      hit.push({ x, b: hd + dx });
      c.globalAlpha = a;
      c.lineWidth = 2.5;
      c.strokeStyle = band;
      c.beginPath();
      if (m.kind === 'sun') {
        c.fillStyle = GOLD;
        c.arc(x, y, 5, 0, 7);
        c.stroke();
        c.fill();
      } else {
        // a crescent: the lit disc less a disc a little to one side; its outline the same shape a little larger,
        // in the band's colour
        const crescent = (grow: number, fill: string) => {
          c.beginPath();
          c.fillStyle = fill;
          c.arc(x, y, 5.5 + grow, 0, 7);
          c.arc(x + 2.8, y - 1.6, 4.6 - grow, 0, 7, true);
          c.fill('evenodd');
        };
        crescent(1.3, band);
        crescent(0, ink('--moon'));
      }
      if (Math.abs(dx * ppd) > w / 2 - 18) {
        c.shadowBlur = 0;
        c.strokeStyle = fg;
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
    c.shadowBlur = 0;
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
