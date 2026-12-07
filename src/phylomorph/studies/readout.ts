// The readout: output only, not a control. The compass shows the turn (the top of the ring is the way you face, N in gold);
// the tilt shows the view direction's angle above the horizon. Thin ink lines, no numbers, no tap. Updated only when drawn.

export type Look = { at: readonly number[]; to: readonly number[] };

const NS = 'http://www.w3.org/2000/svg';
const S = 38;

function el(parent: Element, tag: string, attrs: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent.appendChild(e);
  return e as SVGElement;
}
function frame(parent: HTMLElement, label: string): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '-19 -19 38 38');
  s.setAttribute('width', String(S));
  s.setAttribute('height', String(S));
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', label);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1');
  s.setAttribute('stroke-linecap', 'round');
  parent.appendChild(s);
  return s;
}

/** The compass and tilt, at the right end of `bar`. North is the sea, -z. `update` reads the camera; call it whenever the view is drawn. */
export function readout(bar: HTMLElement, look: () => Look, view: () => string): () => void {
  const box = document.createElement('div');
  box.className = 'readout';
  bar.appendChild(box);

  const compass = frame(box, 'Compass');
  const ring = el(compass, 'g', {});
  el(ring, 'circle', { r: 15, opacity: 0.55 });
  for (const [a, label] of [
    [0, 'N'],
    [90, 'E'],
    [180, 'S'],
    [270, 'W'],
  ] as const) {
    const r = (a * Math.PI) / 180;
    if (label === 'N') {
      const t = el(ring, 'text', {
        x: 0,
        y: -8.2,
        'text-anchor': 'middle',
        'font-size': 8,
        'font-weight': 600,
        fill: 'var(--gold)',
        stroke: 'none',
      });
      t.textContent = 'N';
    } else {
      el(ring, 'line', {
        x1: Math.sin(r) * 12.5,
        y1: -Math.cos(r) * 12.5,
        x2: Math.sin(r) * 15,
        y2: -Math.cos(r) * 15,
      });
    }
  }
  el(compass, 'path', { d: 'M0 -19 L-1.8 -16 H1.8 Z', fill: 'currentColor', stroke: 'none' });

  const tilt = frame(box, 'Tilt');
  // the arc: -90 (down) to +90 (up) along the right side, horizon across its middle
  el(tilt, 'path', { d: 'M0 -15 A15 15 0 0 1 0 15', opacity: 0.55 });
  el(tilt, 'line', { x1: -15, y1: 0, x2: 15, y2: 0 });
  const needle = el(tilt, 'line', { x1: 0, y1: 0, x2: 13, y2: 0, stroke: 'var(--gold)', 'stroke-width': 1.4 });
  el(tilt, 'circle', { r: 1.3, fill: 'currentColor', stroke: 'none' });

  let last = '';
  return () => {
    const { at, to } = look();
    const dx = (to[0] ?? 0) - (at[0] ?? 0);
    const dy = (to[1] ?? 0) - (at[1] ?? 0);
    const dz = (to[2] ?? 0) - (at[2] ?? 0);
    const heading = Math.atan2(dx, -dz) * (180 / Math.PI); // clockwise from the sea
    const tiltDeg = Math.atan2(dy, Math.hypot(dx, dz)) * (180 / Math.PI);
    const eye = view() === 'eye';
    const key = `${heading.toFixed(1)}|${tiltDeg.toFixed(1)}|${eye}`;
    if (key === last) return;
    last = key;
    ring.setAttribute('transform', `rotate(${(-heading).toFixed(2)})`);
    needle.setAttribute('transform', `rotate(${(-tiltDeg).toFixed(2)})`);
    tilt.style.display = eye ? '' : 'none';
  };
}
