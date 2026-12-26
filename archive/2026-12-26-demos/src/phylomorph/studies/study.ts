import { errors } from '../../ink/diag.ts';
import { coloursOf, type Frame, type Point, type Scene, scene } from '../../ink/index.ts';

type Options = NonNullable<Parameters<typeof scene>[1]> & { night?: boolean; ambient?: number };

export const reduced = matchMedia('(prefers-reduced-motion: reduce)');

export function demo(id: string, build: (s: Scene) => void, options: Options = {}): Scene {
  const view = document.getElementById(id);
  if (!(view instanceof HTMLCanvasElement)) throw new Error(`Missing example ${id}`);
  const s = scene(view, { maxDpr: 2, ...options });
  s.set({
    night: options.night ?? true,
    still: reduced.matches,
    ...(options.ambient === undefined ? {} : { ambient: options.ambient }),
  });
  reduced.addEventListener('change', () => s.set({ still: reduced.matches }));
  build(s);
  return s;
}

export function ground(s: Scene, f: Frame): void {
  const c = coloursOf(f.palette, f.night).ground;
  s.canvas.style.setProperty('--ground', `rgb(${c.join(' ')})`);
}

export const size = (f: Frame): number => Math.min(f.w, f.h);
export const point = (f: Frame, x: number, y: number): Point => [f.w * x, f.h * y];
export const phase = (f: Frame, ms = 5000): number => (f.t % ms) / ms;
export const pulse = (f: Frame, ms = 5000): number => 0.5 - 0.5 * Math.cos(2 * Math.PI * phase(f, ms));

export function choice<T extends string>(id: string, change: (value: T) => void): void {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLSelectElement)) throw new Error(`Missing chooser ${id}`);
  el.addEventListener('change', () => change(el.value as T));
}

export function slider(id: string, change: (value: number) => void): void {
  const el = document.getElementById(id);
  if (!(el instanceof HTMLInputElement)) throw new Error(`Missing slider ${id}`);
  el.addEventListener('input', () => change(el.valueAsNumber));
}

export function press(id: string, action: () => void): void {
  document.getElementById(id)?.addEventListener('click', action);
}

export function canvas(parent: HTMLElement, id: string, label: string, caption = label): void {
  const figure = document.createElement('figure');
  const el = document.createElement('canvas');
  el.id = id;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  const name = document.createElement('figcaption');
  name.textContent = caption;
  figure.append(el, name);
  parent.append(figure);
}

// ---- the page as one view with its controls on it (design 16) ----

/** One registry: a control's or action's name, its icon (24x24 line drawing) and its word. */
const ICONS = {
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  overview: 'M3 14c0-2.5 4-4.5 9-4.5s9 2 9 4.5-4 4.5-9 4.5-9-2-9-4.5zM8 9l4-5 4 5',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  weather: 'M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 8.5a4.8 4.8 0 0 1 .5 9.5zM3 21h3M9 21h3',
  clouds: 'M6 16a3.5 3.5 0 0 1-.4-7A5 5 0 0 1 15.500 7.5 4.200 4.200 0 0 1 16.500 16zM8 20h8',
  moon: 'M20 13.5A8.5 8.5 0 1 1 10.5 4a6.7 6.7 0 0 0 9.5 9.5z',
  latitude: 'M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M4 12h3M17 12h3',
  compression: 'M3 12h7M7 8l3 4-3 4M21 12h-7M17 8l-3 4 3 4M12 5v14',
  reset: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  exit: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  about: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v6M12 7.5v.5',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  world: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
} as const;
type Icon = keyof typeof ICONS;
export const REGISTRY: Record<string, { icon: Icon; label: string }> = {
  eye: { icon: 'eye', label: 'Eye' },
  overview: { icon: 'overview', label: 'Overview' },
  sun: { icon: 'sun', label: 'Sun' },
  weather: { icon: 'weather', label: 'Weather' },
  clouds: { icon: 'clouds', label: 'Clouds' },
  moon: { icon: 'moon', label: 'Moon age' },
  latitude: { icon: 'latitude', label: 'Moon latitude' },
  compression: { icon: 'compression', label: 'Compression' },
  reset: { icon: 'reset', label: 'Reset' },
  full: { icon: 'full', label: 'Full screen' },
  about: { icon: 'about', label: 'About' },
  copy: { icon: 'copy', label: 'Copy' },
  world: { icon: 'world', label: 'World' },
};

const registered = (name: string): { icon: Icon; label: string } => {
  const r = REGISTRY[name];
  if (!r) throw new Error(`No icon registered for "${name}"`);
  return r;
};
const svg = (icon: Icon): string =>
  `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;

function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  parent?: HTMLElement,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent?.append(e);
  return e;
}

/** a press that repeats while held (and works from the keyboard) */
function hold(b: HTMLElement, act: () => void): void {
  let wait = 0;
  let every = 0;
  const stop = (): void => {
    clearTimeout(wait);
    clearInterval(every);
  };
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    navigator.vibrate?.(6);
    act();
    wait = window.setTimeout(() => {
      every = window.setInterval(act, 70);
    }, 420);
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) b.addEventListener(ev, stop);
  b.addEventListener('click', (e) => {
    if (e.detail === 0) act();
  });
}

/** A control: a named value with steps, shown in some views. Its icon and word come from REGISTRY by name. */
export type Spec = {
  name: string;
  /** a number's value, or a choice's index */
  value: number;
  /** a number's range and step, or a choice's values */
  steps: { min: number; max: number; step: number } | string[];
  views: string[];
  /** the period of a cyclic number (the Sun's is 1, a day): drawn as a ribbon, dragged without end; the value keeps counting */
  cycle?: number;
  /** a whole number typed into a field (the World's), with ‹ › beside it, instead of a slider */
  typed?: boolean;
  show?: (v: number) => string;
  set: (v: number) => void;
};
export type Handle = { value: () => number; set: (v: number) => void };
type Lines = [string, string | number][];

/** the ribbon of a cyclic control: labels slide under a fixed mark; drag either way for ever; a flick glides and eases to a stop */
function ribbon(
  into: HTMLElement,
  spec: Spec,
  get: () => number,
  put: (v: number) => void,
  label: (at: number) => string,
): () => void {
  const cycle = spec.cycle ?? 1;
  const cv = node('canvas', 'ribbon', into);
  cv.setAttribute('role', 'slider');
  cv.setAttribute('aria-label', registered(spec.name).label);
  const PER = 520; // pixels to one cycle
  const draw = (): void => {
    const dpr = devicePixelRatio || 1;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w) return;
    if (cv.width !== Math.round(w * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const c = cv.getContext('2d');
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const v = get();
    const style = getComputedStyle(cv);
    const ink = style.getPropertyValue('--text') || '#ece7db';
    const gold = style.getPropertyValue('--gold') || '#f2c45e';
    const n = 24; // marks to a cycle
    const at = v / cycle;
    const first = Math.floor(at - w / 2 / PER - 1);
    c.textAlign = 'center';
    c.font = '13px system-ui, sans-serif';
    c.fillStyle = ink;
    c.strokeStyle = ink;
    for (let k = first * n; k <= (at + w / 2 / PER + 1) * n; k++) {
      const x = w / 2 + (k / n - at) * PER;
      if (x < -30 || x > w + 30) continue;
      const major = k % 3 === 0;
      c.globalAlpha = major ? 0.9 : 0.45;
      c.beginPath();
      c.moveTo(x, h - 4);
      c.lineTo(x, h - (major ? 20 : 12));
      c.stroke();
      if (major) c.fillText(label(((((k / n) % 1) + 1) % 1) * cycle), x, h - 26);
    }
    // fade the ribbon out toward both ends, so labels slide in and out
    c.globalCompositeOperation = 'destination-out';
    const fade = c.createLinearGradient(0, 0, w, 0);
    const edge = Math.min(0.3, 60 / w);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(edge, 'rgba(0,0,0,0)');
    fade.addColorStop(1 - edge, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = fade;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.strokeStyle = gold;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(w / 2, 4);
    c.lineTo(w / 2, h - 2);
    c.stroke();
  };
  let glide = 0;
  let drag: { x: number; v: number; last: number; at: number; speed: number } | undefined;
  cv.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(glide);
    cv.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, v: get(), last: e.clientX, at: performance.now(), speed: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    const dt = Math.max(1, now - drag.at);
    // dragging right slides the ribbon right: the mark reads earlier
    drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / PER / dt);
    drag.last = e.clientX;
    drag.at = now;
    put(drag.v - ((e.clientX - drag.x) / PER) * cycle);
  });
  const lift = (): void => {
    const d = drag;
    drag = undefined;
    if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-5) return;
    let speed = d.speed * cycle;
    let t = performance.now();
    const go = (now: number): void => {
      const dt = now - t;
      t = now;
      put(get() + speed * dt);
      speed *= Math.exp(-dt / 320);
      if (Math.abs(speed) > 2e-6) glide = requestAnimationFrame(go);
    };
    glide = requestAnimationFrame(go);
  };
  cv.addEventListener('pointerup', lift);
  cv.addEventListener('pointercancel', () => {
    drag = undefined;
  });
  return draw;
}

/**
 * The page: one full-window view (the elements marked data-view in #app), a View choice top left, page actions top right,
 * an icon bar along the bottom with one icon per control for the current view, and one panel at a time above the bar.
 */
export function page(o: {
  views: string[];
  view: string;
  /** the view changed (the page keeps each view's own camera) */
  change: (view: string, was: string) => void;
  reset: (view: string) => void;
  /** the About text (HTML) */
  about: string;
  diagnostics: () => Lines;
  /** the window's size changed (visual viewport, rotation, returning to the tab): draw the view again */
  redraw?: () => void;
  report: (settings: Lines) => string;
  /** the view's turn and tilt in degrees; the compass and tilt buttons draw them and set them (a number left out stays) */
  pose?: { get: () => { turn: number; tilt: number }; set: (turn?: number, tilt?: number) => void };
  copy: (text: string, field: HTMLTextAreaElement) => Promise<boolean>;
}): { control: (spec: Spec) => Handle; view: () => string; drawn: () => void } {
  const app = document.getElementById('app');
  if (!app) throw new Error('Missing #app');
  let current = o.view;
  const top = node('div', 'top left', app);
  const acts = node('div', 'top right', app);
  const panel = node('div', 'panel', app);
  panel.hidden = true;
  const bar = node('div', 'bar', app);
  const dock = node('div', 'dock', bar);
  let opened = '';
  let drawn = (): void => undefined;
  const entries: { spec: Spec; button: HTMLButtonElement; refresh: () => void; v: number }[] = [];

  const icon = (parent: HTMLElement, name: string, cls = 'icon'): HTMLButtonElement => {
    const r = registered(name);
    const b = node('button', cls, parent);
    b.type = 'button';
    b.setAttribute('aria-label', r.label);
    b.innerHTML = svg(r.icon);
    return b;
  };
  const close = (): void => {
    opened = '';
    panel.hidden = true;
    panel.replaceChildren();
    for (const b of document.querySelectorAll('#app .on')) b.classList.remove('on');
  };
  const open = (name: string, button: HTMLElement, fill: (into: HTMLElement) => (() => void) | undefined): void => {
    const was = opened;
    close();
    if (was === name) return;
    opened = name;
    button.classList.add('on');
    panel.hidden = false;
    fill(panel)?.();
  };

  // View: a choice, top left
  const views = node('div', 'segment', top);
  const viewButtons = o.views.map((name) => {
    const b = icon(views, name, 'icon word');
    node('span', '', b, registered(name).label);
    b.addEventListener('click', () => select(name));
    return [name, b] as const;
  });
  const select = (name: string): void => {
    if (name === current) return;
    const was = current;
    current = name;
    show();
    o.change(name, was);
  };
  const show = (): void => {
    for (const [n, b] of viewButtons) b.setAttribute('aria-pressed', String(n === current));
    for (const v of document.querySelectorAll<HTMLElement>('#app [data-view]'))
      v.hidden = v.dataset['view'] !== current;
    for (const e of entries) e.button.hidden = !e.spec.views.includes(current);
    const own = entries.find((e) => e.spec.name === opened);
    if (own?.button.hidden) close();
  };

  // the view follows the window: the shell's CSS size is 100dvh; these only ask for a frame when the window changes
  const refit = (): void => o.redraw?.();
  window.visualViewport?.addEventListener('resize', refit);
  window.addEventListener('orientationchange', refit);
  window.addEventListener('pageshow', refit);
  new ResizeObserver(refit).observe(document.documentElement);

  // page actions, top right: Reset, Full screen, About
  const reset = icon(acts, 'reset');
  hold(reset, () => o.reset(current));
  if (document.fullscreenEnabled) {
    const full = icon(acts, 'full');
    const flip = (): void => {
      const on = document.fullscreenElement !== null;
      full.innerHTML = svg(on ? 'exit' : 'full');
      full.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
    };
    full.addEventListener('click', () => {
      void (
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      ).catch((e: unknown) => {
        const why = `full screen refused (${e}); the page stays as it was`;
        errors.push(why);
      });
    });
    document.addEventListener('fullscreenchange', flip);
  }
  const about = icon(acts, 'about');
  about.addEventListener('click', () =>
    open('about', about, (into) => {
      into.classList.add('text');
      const body = node('div', 'about', into);
      body.innerHTML = o.about;
      // Diagnostics below the About text, built only now that the panel is open
      const row = node('div', 'row', into);
      node('strong', '', row, 'Diagnostics');
      const done = node('span', 'done', row);
      const copy = icon(row, 'copy');
      const text = node('textarea', 'diag', into);
      text.readOnly = true;
      text.spellcheck = false;
      text.value = o.report(o.diagnostics());
      copy.addEventListener('click', () => {
        void o.copy(text.value, text).then((ok) => {
          done.textContent = ok ? 'Copied' : 'Select the text and copy';
        });
      });
      return undefined;
    }),
  );
  // the compass and tilt: view actions at the bar's right end, drawn from the pose, tapped to face north and to level
  const pose = o.pose;
  if (pose) {
    const end = node('div', 'pose', bar);
    const wrap = (inner: string): string =>
      `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
    const compass = node('button', 'icon', end);
    compass.type = 'button';
    compass.setAttribute('aria-label', 'Face north');
    const tilt = node('button', 'icon', end);
    tilt.type = 'button';
    tilt.setAttribute('aria-label', 'Level');
    let last = '';
    drawn = (): void => {
      const p = pose.get();
      const key = `${p.turn.toFixed(1)}|${p.tilt.toFixed(1)}|${current}`;
      if (key === last) return;
      last = key;
      // the ring turns with the view: north is the bold wedge and N; E, S and W are small ticks
      compass.innerHTML = wrap(
        `<g transform="rotate(${p.turn.toFixed(1)} 12 12)"><circle cx="12" cy="12" r="9"/><path d="M12 1.5L8.6 7.2H15.4Z" fill="currentColor" stroke-width="1"/><path d="M21 12h-2.2M12 21v-2.2M3 12h2.2" stroke-width="1.7"/><text x="12" y="16.4" text-anchor="middle" font-size="9.5" font-weight="800" font-family="system-ui,sans-serif" fill="currentColor" stroke="none">N</text></g>`,
      );
      tilt.hidden = current !== 'eye';
      tilt.innerHTML = wrap(
        `<path d="M2.5 12H21.5" opacity="0.55"/><path d="M5 12H19" stroke-width="3" transform="rotate(${(-p.tilt).toFixed(1)} 5 12)" stroke="var(--gold)"/><circle cx="5" cy="12" r="1.8" fill="currentColor" stroke="none"/>`,
      );
    };
    const eases = { turn: 0, tilt: 0 };
    const toward = (turn: number | undefined, level: boolean): void => {
      const own = turn === undefined ? 'tilt' : 'turn';
      cancelAnimationFrame(eases[own]);
      const from = pose.get();
      const dTurn = turn === undefined ? 0 : ((((turn - from.turn + 540) % 360) + 360) % 360) - 180;
      const dTilt = level ? -from.tilt : 0;
      if (reduced.matches) {
        pose.set(turn, level ? 0 : undefined);
        return;
      }
      const t0 = performance.now();
      const go = (now: number): void => {
        const u = Math.min(1, (now - t0) / 300);
        const k = u * u * (3 - 2 * u);
        pose.set(turn === undefined ? undefined : from.turn + dTurn * k, level ? from.tilt + dTilt * k : undefined);
        if (u < 1) eases[own] = requestAnimationFrame(go);
        else pose.set(turn ?? undefined, level ? 0 : undefined);
      };
      eases[own] = requestAnimationFrame(go);
    };
    compass.addEventListener('click', () => toward(0, false));
    tilt.addEventListener('click', () => toward(undefined, true));
  }
  // a tap on the view closes the panel
  app.addEventListener('pointerdown', (e) => {
    if (opened && e.target instanceof HTMLCanvasElement && !e.target.classList.contains('ribbon')) close();
  });

  const control = (spec: Spec): Handle => {
    const r = registered(spec.name);
    const entry = { spec, button: icon(dock, spec.name), refresh: (): undefined => undefined, v: spec.value };
    const words = (v: number): string =>
      spec.show?.(v) ?? (Array.isArray(spec.steps) ? (spec.steps[Math.round(v)] ?? '') : String(Number(v.toFixed(3))));
    const put = (v: number): void => {
      const range = Array.isArray(spec.steps) ? { min: 0, max: spec.steps.length - 1, step: 1 } : spec.steps;
      let next = spec.cycle ? v : Math.min(range.max, Math.max(range.min, v));
      if (Array.isArray(spec.steps)) next = ((Math.round(v) % (range.max + 1)) + range.max + 1) % (range.max + 1);
      entry.v = next;
      spec.set(next);
      entry.refresh();
    };
    const stepBy = (dir: number): void => {
      const step = Array.isArray(spec.steps) ? 1 : spec.steps.step;
      put(Math.round((entry.v + dir * step) / step) * step);
    };
    entries.push(entry);
    show();
    entry.button.addEventListener('click', () =>
      open(spec.name, entry.button, (into) => {
        into.classList.remove('text');
        const head = node('div', 'row', into);
        node('strong', '', head, r.label);
        const value = node('output', '', head);
        const line = node('div', 'row', into);
        const back = node('button', 'step', line, '‹');
        back.type = 'button';
        back.setAttribute('aria-label', `${r.label} one step back`);
        let draw: (() => void) | undefined;
        if (spec.cycle)
          draw = ribbon(
            line,
            spec,
            () => entry.v,
            put,
            (at) => words(at),
          );
        else if (!Array.isArray(spec.steps)) {
          const input = node('input', spec.typed ? 'typed' : 'range', line);
          input.type = spec.typed ? 'number' : 'range';
          input.min = String(spec.steps.min);
          input.max = String(spec.steps.max);
          input.step = String(spec.steps.step);
          input.setAttribute('aria-label', r.label);
          if (spec.typed) input.addEventListener('change', () => put(Math.round(input.valueAsNumber) || 0));
          else input.addEventListener('input', () => put(input.valueAsNumber));
          draw = () => {
            input.value = String(entry.v);
          };
        } else node('span', 'choice', line);
        const fwd = node('button', 'step', line, '›');
        fwd.type = 'button';
        fwd.setAttribute('aria-label', `${r.label} one step on`);
        hold(back, () => stepBy(-1));
        hold(fwd, () => stepBy(1));
        entry.refresh = () => {
          value.textContent = words(entry.v);
          const c = line.querySelector('.choice');
          if (c) c.textContent = words(entry.v);
          draw?.();
        };
        entry.refresh();
        return () => requestAnimationFrame(() => entry.refresh());
      }),
    );
    return { value: () => entry.v, set: put };
  };
  show();
  return { control, view: () => current, drawn };
}
