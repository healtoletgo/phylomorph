// The compass: a band along the top, edge to edge; the heading in the middle, ticks and letters either side, the sun and the moon at
// their bearings. Drag to turn (it glides on after a flick, as the time strip does); tap a mark to face it.
import { clamp, el, needle, sized } from './ui.ts';

export type Mark = { kind: 'sun' | 'moon'; bearing: number; elevation: number }; // degrees
type Source = { yaw: () => number; turn: (deg: number) => void; marks: () => Mark[] };

const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export function createCompass(src: Source) {
  const cv = el('canvas');
  cv.id = 'compass';
  cv.tabIndex = 0;
  cv.setAttribute('role', 'slider');
  cv.setAttribute('aria-label', 'compass: arrows turn, S faces the sun, M the moon');
  cv.setAttribute('aria-valuemin', '0');
  cv.setAttribute('aria-valuemax', '360');
  document.body.append(cv);
  let hit: { x: number; b: number }[] = [];
  let glide = 0;

  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w } = s;
    const hd = src.yaw();
    const ppd = w / 180;
    const fade = (x: number) => clamp((Math.min(x, w - x) - 14) / 36, 0, 1);
    c.lineCap = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.lineWidth = 1.4;
    for (let d = Math.floor((hd - 92) / 5) * 5; d <= hd + 92; d += 5) {
      const x = w / 2 + (d - hd) * ppd;
      const e = fade(x);
      if (e <= 0) continue;
      const n = ((d % 360) + 360) % 360;
      const card = n % 90 === 0;
      const inter = n % 45 === 0;
      const ten = n % 15 === 0;
      c.globalAlpha = e * (card ? 0.95 : ten ? 0.8 : 0.45);
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, card ? 7 : inter ? 6 : ten ? 4 : 2.5);
      c.stroke();
      if (inter) {
        c.font = card ? '600 13px system-ui, sans-serif' : '11px system-ui, sans-serif';
        c.globalAlpha = e * (card ? 1 : 0.75);
        c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][n / 45] ?? '', x, s.h - 5);
      }
    }
    c.globalAlpha = 1;
    hit = [];
    for (const m of src.marks()) {
      // up: full; just below the horizon: dim (about to rise or just set); deep below: not shown
      const a = m.elevation >= 0 ? 1 : m.elevation > -18 ? 0.35 : 0;
      if (!a) continue;
      const dx = wrap(m.bearing - hd);
      const x = clamp(w / 2 + dx * ppd, 18, w - 18);
      const y = s.h / 2 + 1; // stamped over the letters, outlined in the band's colour so both read
      hit.push({ x, b: hd + dx });
      c.globalAlpha = a;
      c.lineWidth = 2.5;
      c.strokeStyle = '#0e1620';
      c.beginPath();
      if (m.kind === 'sun') {
        c.fillStyle = '#f2c46d';
        c.arc(x, y, 5, 0, 7);
        c.stroke();
        c.fill();
      } else {
        // a crescent: the lit disc less a disc a little to one side; its outline the same shape a little larger, in the band's colour
        const crescent = (grow: number, fill: string) => {
          c.beginPath();
          c.fillStyle = fill;
          c.arc(x, y, 5.5 + grow, 0, 7);
          c.arc(x + 2.8, y - 1.6, 4.6 - grow, 0, 7, true);
          c.fill('evenodd');
        };
        crescent(1.3, '#0e1620');
        crescent(0, '#e4ebf5');
      }
      if (Math.abs(dx * ppd) > w / 2 - 18) {
        c.shadowBlur = 0;
        c.strokeStyle = '#fff';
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

  /** the page calls this when the yaw, the sun or the moon moved (and the box calls it when it resizes) */
  const update = () => {
    const deg = ((src.yaw() % 360) + 360) % 360;
    cv.setAttribute('aria-valuenow', String(Math.round(deg)));
    cv.setAttribute(
      'aria-valuetext',
      `${Math.round(deg)} degrees, ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(deg / 45) % 8]}`,
    );
    draw();
  };

  const faceTo = (deg: number) => {
    cancelAnimationFrame(glide);
    const from = src.yaw();
    const by = wrap(deg - from);
    const t0 = performance.now();
    const go = (now: number) => {
      const k = clamp((now - t0) / 400, 0, 1);
      src.turn(from + by * (1 - (1 - k) ** 3));
      if (k < 1) glide = requestAnimationFrame(go);
    };
    glide = requestAnimationFrame(go);
  };

  type Drag = { x: number; yaw: number; t: number; moved: boolean; last: number; at: number; speed: number };
  let drag: Drag | null = null;
  const ppd = () => cv.clientWidth / 180; // pixels to a degree
  cv.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(glide);
    cv.setPointerCapture(e.pointerId);
    const now = performance.now();
    drag = { x: e.clientX, yaw: src.yaw(), t: now, moved: false, last: e.clientX, at: now, speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) drag.moved = true;
    const now = performance.now();
    drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / ppd() / Math.max(1, now - drag.at)); // degrees a ms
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
      let speed = d.speed;
      let t = performance.now();
      const go = (now: number) => {
        const dt = now - t;
        t = now;
        src.turn(src.yaw() + speed * dt);
        speed *= Math.exp(-dt / 320);
        if (Math.abs(speed) > 2e-3) glide = requestAnimationFrame(go);
      };
      glide = requestAnimationFrame(go);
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
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      src.turn(src.yaw() + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.1);
    },
    { passive: false },
  );
  cv.addEventListener('keydown', (e) => {
    const by = e.shiftKey ? 15 : 3;
    const kind = e.key === 's' ? 'sun' : e.key === 'm' ? 'moon' : '';
    if (e.key === 'ArrowLeft') src.turn(src.yaw() - by);
    else if (e.key === 'ArrowRight') src.turn(src.yaw() + by);
    else if (kind) {
      const m = src.marks().find((x) => x.kind === kind);
      if (m) faceTo(m.bearing);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  new ResizeObserver(update).observe(cv);
  return { update };
}
