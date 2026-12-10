// Small helpers shared by the interface's parts.
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** sentence case: the first letter up, the rest as it is (every row label, name and tab reads so) */
export const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** an element with a class and a text */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** a canvas sized to its box at the device's pixel ratio; null until it has a box */
export function sized(cv: HTMLCanvasElement): { c: CanvasRenderingContext2D; w: number; h: number } | null {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (!w || !h) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const c = cv.getContext('2d');
  if (!c) return null;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, h);
  return { c, w, h };
}

/** a clock reading of an hour: "6:30 am", "noon" and "midnight" when `long` */
export function clock(h: number, long = false): string {
  const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440;
  if (long && m === 0) return 'midnight';
  if (long && m === 720) return 'noon';
  const hr = Math.floor(m / 60) % 12 || 12;
  return `${hr}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${m < 720 ? 'am' : 'pm'}`;
}

/** a row: a label left, its control right */
export function row(label: string, ...ctl: HTMLElement[]): HTMLDivElement {
  const r = el('div', 'row');
  if (label) r.append(el('span', 'lab', label));
  const c = el('div', 'ctl');
  c.append(...ctl);
  r.append(c);
  if (!label) r.classList.add('bare');
  return r;
}

/** a chip: a small button */
export function chip(text: string, run: () => void): HTMLButtonElement {
  const b = el('button', 'btn chip', text);
  b.type = 'button';
  b.onclick = run;
  return b;
}

/** lit: the chip or button is the one in use */
export const lit = (b: HTMLElement, on: boolean): void => {
  b.classList.toggle('on', on);
};
