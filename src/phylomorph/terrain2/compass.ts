// The compass: a thin strip along the top; the heading in the middle, ticks and letters either side, the sun and the moon at their
// bearings. Drag to turn; tap a mark to face it. Drawn as terrain/'s compass is.
import { clamp, el, sized } from './ui.ts';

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
  let sig = '';
  let idle = 0;
  let glide = 0;

  const wake = (ms = 2800) => {
    cv.classList.add('awake');
    clearTimeout(idle);
    idle = window.setTimeout(() => cv.classList.remove('awake'), ms);
  };

  const draw = () => {
    const s = sized(cv);
    if (!s) return;
    const { c, w } = s;
    const hd = src.yaw();
    const ppd = w / 180;
    const fade = (x: number) => clamp((Math.min(x, w - x) - 14) / 36, 0, 1);
    c.shadowColor = 'rgba(0,0,0,.55)';
    c.shadowBlur = 3;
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
      c.moveTo(x, 1);
      c.lineTo(x, card ? 11 : inter ? 9 : ten ? 7 : 4);
      c.stroke();
      if (inter) {
        c.font = card ? '600 14px system-ui, sans-serif' : '12px system-ui, sans-serif';
        c.globalAlpha = e * (card ? 1 : 0.75);
        c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][n / 45] ?? '', x, 26);
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#f2c46d';
    c.beginPath();
    c.moveTo(w / 2 - 4, 0);
    c.lineTo(w / 2 + 4, 0);
    c.lineTo(w / 2, 6);
    c.fill();
    hit = [];
    for (const m of src.marks()) {
      // up: full; just below the horizon: dim (about to rise or just set); deep below: not shown
      const a = m.elevation >= 0 ? 1 : m.elevation > -18 ? 0.35 : 0;
      if (!a) continue;
      const dx = wrap(m.bearing - hd);
      const x = clamp(w / 2 + dx * ppd, 18, w - 18);
      const y = 35;
      hit.push({ x, b: hd + dx });
      c.globalAlpha = a;
      c.shadowBlur = m.kind === 'sun' ? 8 : 4;
      c.shadowColor = m.kind === 'sun' ? 'rgba(242,196,109,.9)' : 'rgba(180,200,230,.7)';
      c.beginPath();
      if (m.kind === 'sun') {
        c.fillStyle = '#f2c46d';
        c.arc(x, y, 5.5, 0, 7);
        c.fill();
      } else {
        c.fillStyle = '#e4ebf5';
        c.arc(x, y, 6, 0, 7);
        c.arc(x + 3, y - 1.6, 5, 0, 7, true);
        c.fill('evenodd');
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
  };

  /** called every frame: draws only when what it shows has moved */
  const update = () => {
    const k = `${src.yaw().toFixed(2)}|${src.marks().map((m) => `${m.bearing.toFixed(1)},${m.elevation.toFixed(0)}`)}|${cv.clientWidth}`;
    if (k === sig) return;
    const deg = ((src.yaw() % 360) + 360) % 360;
    cv.setAttribute('aria-valuenow', String(Math.round(deg)));
    cv.setAttribute(
      'aria-valuetext',
      `${Math.round(deg)} degrees, ${['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(deg / 45) % 8]}`,
    );
    if (sig && src.yaw().toFixed(2) !== sig.split('|')[0]) wake(2000);
    sig = k;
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

  let drag: { x: number; yaw: number; t: number; moved: boolean } | null = null;
  cv.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(glide);
    cv.setPointerCapture(e.pointerId);
    wake(6000);
    drag = { x: e.clientX, yaw: src.yaw(), t: performance.now(), moved: false };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) drag.moved = true;
    if (drag.moved) src.turn(drag.yaw - dx / (cv.clientWidth / 180)); // grab the strip: it follows the pointer
  });
  cv.addEventListener('pointerup', (e) => {
    const d = drag;
    drag = null;
    if (!d || d.moved || performance.now() - d.t > 400) return;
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
      wake();
      src.turn(src.yaw() + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.1);
    },
    { passive: false },
  );
  cv.addEventListener('pointerenter', () => wake(4000));
  cv.addEventListener('focus', () => wake(6000));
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
    wake(4000);
  });
  wake(5000);
  return { update };
}
