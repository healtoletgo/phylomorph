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

export const COPY_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" ' +
  'stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 ' +
  '0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
export const DONE_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/** the copy icon button: the sheet's header and every notice use this one */
export function copyButton(cls = 'ico'): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  b.setAttribute('aria-label', 'copy report');
  b.title = 'Copy report';
  b.innerHTML = COPY_ICON;
  return b;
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

/** a clock reading of an hour: "6:30 am" */
export function clock(h: number): string {
  const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440;
  const hr = Math.floor(m / 60) % 12 || 12;
  return `${hr}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${m < 720 ? 'am' : 'pm'}`;
}

/** the clock reading of an hour in words: "noon" and "midnight", else as `clock` */
export function clockWords(h: number): string {
  const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440;
  return m === 0 ? 'midnight' : m === 720 ? 'noon' : clock(h);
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

export type SliderOpts = {
  label: string;
  min: number;
  max: number;
  step: number;
  /** one number, or two for a range */
  value: number | number[];
  /** a drag: the values as the thumbs read, mapped by `to` */
  input: (v: number[]) => void;
  /** a slider laid out on positions (log): `to` takes a position to a value, `from` a value to a position */
  to?: (p: number) => number;
  from?: (v: number) => number;
};

/**
 * the one slider: one thumb or two (a range), straight or log; the caller lays its inputs out and reads its values
 * through `input`
 */
export function slider(o: SliderOpts) {
  const to = o.to ?? ((p: number) => p);
  const from = o.from ?? ((v: number) => v);
  const ins = (Array.isArray(o.value) ? o.value : [o.value]).map(() => {
    const i = el('input');
    i.type = 'range';
    i.min = String(o.min);
    i.max = String(o.max);
    i.step = String(o.step);
    i.setAttribute('aria-label', o.label);
    return i;
  });
  const paint = () => {
    for (const i of ins) i.style.setProperty('--p', `${((Number(i.value) - o.min) / (o.max - o.min)) * 100}%`);
  };
  /** put the thumbs at these values */
  const write = (v: number | number[]) => {
    [v].flat().forEach((x, n) => {
      const i = ins[n];
      if (i) i.value = String(from(x));
    });
    paint();
  };
  for (const i of ins)
    i.oninput = () => {
      paint();
      o.input(ins.map((j) => to(Number(j.value))));
    };
  write(o.value);
  return { inputs: ins, write };
}

/** the needle, the same on the compass and the time strip: a gold point at the top and a line down the band's height */
/** the needle's gold (the page's --acc): the needle, and the tilt band's window edges */
export const GOLD = '#f2c46d';
export function needle(c: CanvasRenderingContext2D, w: number, h: number): void {
  const x = w / 2;
  c.save();
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.shadowColor = 'rgba(0,0,0,.45)';
  c.shadowBlur = 2;
  c.fillStyle = GOLD;
  c.fillRect(x - 1, 0, 2, h);
  c.beginPath();
  c.moveTo(x - 5, 0);
  c.lineTo(x + 5, 0);
  c.lineTo(x, 7);
  c.fill();
  c.restore();
}
