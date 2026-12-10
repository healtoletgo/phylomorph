// The time strip: a ribbon of hours that slides under a fixed mark; drag or scroll either way, it wraps round midnight and glides on
// after a flick. Day white, night black under the hours; sunrise and sunset marked in gold. Drawn as terrain/'s ribbon is.
import { clamp, clock, el, sized } from './ui.ts';

type Source = { time: () => number; set: (hours: number) => void };
const MIN_PER = 420; // pixels to one day, at the least: a wider strip shows one day across its width
const RISE = 5.5; // the hours the ribbon's light turns at
const SET = 18.5;

export function createTimeStrip(src: Source) {
  const box = el('div', 'glass');
  box.id = 'strip';
  const cv = el('canvas');
  cv.tabIndex = 0;
  cv.setAttribute('role', 'slider');
  cv.setAttribute('aria-valuemin', '0');
  cv.setAttribute('aria-valuemax', '24');
  cv.setAttribute('aria-label', 'time of day');
  cv.title = 'time of day: drag, scroll or use the arrows';
  box.append(cv);
  document.body.append(box);

  const per = () => Math.max(MIN_PER, cv.clientWidth);
  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w, h } = s;
    const PER = per();
    const at = src.time() / 24;
    const n = 24;
    const ink = '#f3f6f9';
    const gold = '#f2c46d';
    const edge = (x: number) => clamp((Math.min(x, w - x) - 18) / 30, 0, 1); // a label fades out toward the ends before it can reach them
    for (let x = 0; x < w; x += 2) {
      const hr = ((((at + (x - w / 2) / PER) * 24) % 24) + 24) % 24;
      const day = clamp(Math.min(hr - RISE, SET - hr) / 1.2 + 0.5, 0, 1);
      const g = Math.round(14 + day * 226);
      c.fillStyle = `rgb(${g},${g},${g})`;
      c.fillRect(x, 0, 2, h);
    }
    c.globalCompositeOperation = 'difference'; // the hours stay legible on white and black alike
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.font = '12px system-ui, sans-serif';
    c.fillStyle = ink;
    c.strokeStyle = ink;
    c.lineWidth = 1;
    for (let k = Math.floor((at - w / 2 / PER - 1) * n); k <= (at + w / 2 / PER + 1) * n; k++) {
      const x = w / 2 + (k / n - at) * PER;
      if (x < -30 || x > w + 30) continue;
      const major = ((k % 3) + 3) % 3 === 0;
      const e = edge(x);
      c.globalAlpha = (major ? 0.9 : 0.45) * (0.3 + 0.7 * e);
      c.beginPath();
      c.moveTo(x, h - 3);
      c.lineTo(x, h - (major ? 11 : 7));
      c.stroke();
      if (major && e > 0.03) {
        c.globalAlpha = 0.9 * e; // under the mark too: the mark lies over it
        c.fillText(clock(k, false), x, h - 15);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = gold; // sunrise and sunset: small marks at the top edge, pointing the way the sun goes
    for (let d = -1; d <= 1; d++)
      for (const [hr, up] of [
        [RISE, true],
        [SET, false],
      ] as [number, boolean][]) {
        const x = w / 2 + (hr / 24 + d - at) * PER;
        if (x < 8 || x > w - 8) continue;
        c.globalAlpha = 0.95 * edge(x) ** 0.5;
        c.beginPath();
        if (up) {
          c.moveTo(x - 4, 9);
          c.lineTo(x + 4, 9);
          c.lineTo(x, 3);
        } else {
          c.moveTo(x - 4, 3);
          c.lineTo(x + 4, 3);
          c.lineTo(x, 9);
        }
        c.fill();
      }
    c.globalAlpha = 1;
    c.strokeStyle = gold;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(w / 2, 11);
    c.lineTo(w / 2, h - 1);
    c.stroke();
  };

  const update = () => {
    cv.setAttribute('aria-valuenow', src.time().toFixed(2));
    cv.setAttribute('aria-valuetext', clock(src.time(), true));
    draw();
  };

  const move = (h: number) => src.set(((h % 24) + 24) % 24);
  let glide = 0;
  cv.addEventListener('keydown', (e) => {
    const by = e.shiftKey ? 1 : 0.25; // a quarter hour, an hour with shift
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') move(src.time() - by);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') move(src.time() + by);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  let drag: { x: number; v: number; last: number; at: number; speed: number } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(glide);
    cv.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, v: src.time(), last: e.clientX, at: performance.now(), speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.at);
    drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / per() / dt); // dragging right: the mark reads earlier
    drag.last = e.clientX;
    drag.at = now;
    move(drag.v - ((e.clientX - drag.x) / per()) * 24);
  });
  cv.addEventListener('pointerup', () => {
    const d = drag;
    drag = null;
    if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-5) return;
    let speed = d.speed * 24;
    let t = performance.now();
    const go = (now: number) => {
      const dt = now - t;
      t = now;
      move(src.time() + speed * dt);
      speed *= Math.exp(-dt / 320);
      if (Math.abs(speed) > 5e-5) glide = requestAnimationFrame(go);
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
      move(src.time() + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 60);
    },
    { passive: false },
  );
  new ResizeObserver(update).observe(cv);
  return { update, box };
}
