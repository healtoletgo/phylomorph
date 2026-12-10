// The time strip: a ribbon of hours that slides under a fixed mark; drag or scroll either way, it wraps round midnight and glides on
// after a flick. Under the hours, stylized sky colours: night, sunrise, day, sunset.
import { clamp, clock, el, needle, sized } from './ui.ts';

type Source = { time: () => number; set: (hours: number) => void };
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
const inkAt = (hr: number) => {
  const lin = (byte: number) => {
    const v = byte / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = skyAt(((hr % 24) + 24) % 24);
  const l = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#000' : '#fff';
};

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
    const edge = (x: number) => clamp((Math.min(x, w - x) - 18) / 30, 0, 1); // a label fades out toward the ends before it can reach them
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
      const e = edge(x);
      if (e <= 0.03) continue;
      c.fillStyle = inkAt(k);
      c.globalAlpha = e; // under the needle too: the needle lies over it
      c.fillText(clock(k, false), x, h / 2 + 1);
    }
    c.shadowBlur = 0;
    c.globalAlpha = 1;
    needle(c, w, h);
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
