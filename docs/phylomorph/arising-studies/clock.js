// @ts-check

import { moon_direction, sun_direction } from './arising.js?v=1fdb0990';
import { validateSun } from './validation.js?v=1fdb0990';

const dayMs = 86400000;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
// A saved perspective must not roll back subsequent edits to the landscape.
export function moment({ yaw, pitch, fov, lens, date, hour, latitude, sun }) {
  return { yaw, pitch, fov, lens, date, hour, latitude, sun };
}
export function advance(initial, elapsed, rate) {
  const animation = initial.animation + elapsed / 1000;
  if (rate === 'sweep') return { animation, hour: 12 - 6 * Math.cos((elapsed * Math.PI) / 12000) };
  const total = initial.hour + (elapsed * (rate === 'cycle' ? 1440 : Number(rate))) / 3600000;
  const days = Math.floor(total / 24);
  return { animation, date: iso(Date.parse(initial.date) + days * dayMs), hour: total - days * 24 };
}
export function keys(current, change, locked, shortcuts) {
  window.addEventListener('keydown', (e) => {
    if (locked() || (e.target instanceof Element && e.target.closest('input,textarea,select,button,summary,dialog')))
      return;
    const v = current();
    const step = v.fov / 15;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      change({ yaw: v.yaw + (e.key === 'ArrowLeft' ? -step : step) });
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp')
      change({ pitch: clamp(v.pitch + (e.key === 'ArrowUp' ? step : -step), -89, 89) });
    else if (e.key === 'Home') document.getElementById('reset')?.click();
    else if (e.key === ' ') {
      shortcuts.play();
    } else if (e.key === 'Escape') {
      shortcuts.close();
    } else return;
    e.preventDefault();
  });
}

/** @param {Iterable<number>} vector @returns {[number,number]} */
export function angles([x, y, z]) {
  return [(Math.atan2(x, z) * 180) / Math.PI, (Math.atan2(y, Math.hypot(x, z)) * 180) / Math.PI];
}
/** @returns {[number,number]} */
export function body(v, index) {
  if (!index && v.sun) return v.sun;
  return angles((index ? moon_direction : sun_direction)(Date.parse(v.date) / dayMs, v.hour, v.latitude));
}

/** @param {{sun?:[number,number]|null}} view @returns {[] | [bearing:number,elevation:number]} */
export function sunAngles({ sun }) {
  if (sun == null) return [];
  validateSun(sun);
  return sun;
}
