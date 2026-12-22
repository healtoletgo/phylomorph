// The Living Shore: the one place the site's world is described (meta/design/shore.md).
// A coast seen from a meadow: open ocean on the left, land and mountains on the right. The sky,
// the water's colour, the celestial bodies and their reflections, the mountains, the tree and the
// shoreline are all worked out here, once, from one palette and one seed, and both the home page
// and the design document render through `shell()`.
//
// Geometry in two frames, so nothing round is ever stretched:
// - the sea frame: x from 0 to 300 across the ocean's width (CSS --sea-far), used by the sky above
//   the ocean and the water below it, so a star, the Sun, the Moon and their reflections share x;
// - the land frame: a 1600 x 300 drawing anchored at the shore, bottom-left, cropped (never
//   stretched) to whatever width the land has.

import fs from 'node:fs';
import { transformSync } from 'esbuild';
import { STYLE as LOGO_STYLE, logo } from './logo.ts';

// ---------------------------------------------------------------------------------------------
// Palette: every material at dawn and at dusk. A colour that one hour lacks is transparent there.

type Hex = `#${string}`;
export const PALETTE = {
  // sky, top to horizon
  zenith: ['#258BD8', '#101938'],
  upper: ['#60B6EF', '#293B79'],
  middle: ['#91D0F5', '#6254A0'],
  rose: ['#FF9B94', '#E34C91'],
  orange: ['#FFAD48', '#FF7044'],
  horizon: ['#FFE5A2', '#FFB854'],
  cloud: ['#FFD3BF', '#F38AAE'],
  // the Sun (dawn only), the Moon and stars (dusk only)
  sun: ['#FFF7C2', '#FFF7C200'],
  glowCore: ['#FFFBD5', '#FFFBD500'],
  glowInner: ['#FFE58Bb0', '#FFE58B00'],
  glowOuter: ['#FFB24B00', '#FFB24B00'],
  moon: ['#FFF4D600', '#FFF4D6'],
  moonGlow: ['#E7EAFF00', '#E7EAFF66'],
  star: ['#F7F5FF00', '#F7F5FF'],
  // water
  reflect: ['#438FBC', '#344979'],
  deep: ['#28658C', '#142B4A'],
  sunPath: ['#FFF0B0', '#FFF0B000'],
  moonPath: ['#E6E9FF00', '#E6E9FF'],
  rippleWarm: ['#FFF2BC', '#FFD0BB'],
  rippleMid: ['#FFD0BB', '#E4C4E7'],
  rippleCool: ['#B6D7ED', '#9FB4E0'],
  foam: ['#EDF2DC', '#C9D3E8'],
  // land
  grass: ['#A5C66B', '#263822'],
  grassLit: ['#B9D681', '#3B5030'],
  hill: ['#83A34F', '#344B30'],
  earth: ['#C6A16E', '#58402E'],
  soil: ['#59402B', '#2A211A'],
  sand: ['#C7B581', '#77745C'],
  mtnFar: ['#96AABB', '#74648C'],
  hazeFar: ['#E6D2C2', '#B86A8E'],
  mtnNear: ['#748E9C', '#56516E'],
  hazeNear: ['#A9AFA8', '#6E5470'],
  foothill: ['#68866B', '#3E5150'],
  snow: ['#F4F1E6', '#D9D3EC'],
  canopy: ['#355C27', '#14291B'],
  foliage: ['#507C30', '#203B25'],
  foliageLit: ['#8DA94B', '#3C5230'],
  trunk: ['#665037', '#30291F'],
  // lettering, by the surface it sits on
  ink: ['#192B10', '#FFFFFF'],
  ink2: ['#2C411C', '#DCE7D1'],
  link: ['#102F4A', '#CFE4FF'],
  rule: ['#6F8E45', '#4F6844'],
  earthInk: ['#22160A', '#FFF1D8'],
  codeInk: ['#F5E4BD', '#F5E5C4'],
  botanical: ['#2F5321', '#B9D394'],
  warn: ['#7A2A0C', '#FFB08A'],
  warnBg: ['#D9AE7A', '#4A2C1E'],
  good: ['#1D4211', '#C3DD9C'],
  goodBg: ['#B9D681', '#3B5030'],
  brand: ['#0F2C45', '#FFF8E9'],
  brandLeaf: ['#2F6A1A', '#B6C98E'],
} satisfies Record<string, [Hex, Hex]>;
type Material = keyof typeof PALETTE;

/** the ocean's colour by distance below the horizon, in CSS pixels: the sky's sequence, mirrored */
export const OCEAN: [number, Material][] = [
  [0, 'horizon'],
  [22, 'orange'],
  [85, 'rose'],
  [210, 'middle'],
  [380, 'reflect'],
  [850, 'deep'],
];
const SKY: [number, Material][] = [
  [0, 'zenith'],
  [24, 'upper'],
  [49, 'middle'],
  [76, 'rose'],
  [92, 'orange'],
  [100, 'horizon'],
];
/** where the Sun and Moon stand, as a share of the ocean's width; their reflections read the same */
const SUN = { x: 0.6, r: 0.1 }; // r: a share of the banner's height
const MOON = { x: 0.72, y: 0.22, r: 0.075 };

// ---------------------------------------------------------------------------------------------
// Contrast: the reading pairs are checked when the site is built, not hoped for.

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return 0.2126 * lin(((n >> 16) & 255) / 255) + 0.7152 * lin(((n >> 8) & 255) / 255) + 0.0722 * lin((n & 255) / 255);
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const READING: [Material, Material, number][] = [
  ['ink', 'grass', 7],
  ['ink2', 'grass', 4.5],
  ['link', 'grass', 4.5],
  ['warn', 'grass', 4.5],
  ['good', 'grass', 4.5],
  ['earthInk', 'earth', 7],
  ['codeInk', 'soil', 7],
  ['ink', 'warnBg', 4.5],
  ['ink', 'goodBg', 4.5],
];
export function checkContrast(): string[] {
  const problems: string[] = [];
  for (const [fg, bg, min] of READING)
    for (const [i, hour] of ['dawn', 'dusk'].entries()) {
      const r = contrast(PALETTE[fg][i] as string, PALETTE[bg][i] as string);
      if (r < min)
        problems.push(
          `design/shore.ts PALETTE: ${fg} on ${bg} at ${hour} has contrast ${r.toFixed(2)}, below ${min}. ` +
            `Darken or lighten PALETTE.${fg}[${i}] (now ${PALETTE[fg][i]}) until it passes.`,
        );
    }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// Seeded randomness: one seed for the land, one for the water, so dawn and dusk are one place.

function seeded(seed: number) {
  let s = seed % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
const f1 = (n: number) => Math.round(n * 10) / 10;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** a closed, rounded outline through points, as an SVG path */
function closed(pts: [number, number][]): string {
  const mid = (a: [number, number], b: [number, number]) => `${f1((a[0] + b[0]) / 2)} ${f1((a[1] + b[1]) / 2)}`;
  const at = (i: number) => pts[(i + pts.length) % pts.length] as [number, number];
  let d = `M${mid(at(-1), at(0))}`;
  for (let i = 0; i < pts.length; i++) d += `Q${f1(at(i)[0])} ${f1(at(i)[1])} ${mid(at(i), at(i + 1))}`;
  return `${d}Z`;
}
/** a soft irregular blob, for foliage and clouds */
function blob(rand: () => number, cx: number, cy: number, rx: number, ry: number, wobble = 0.18, n = 18) {
  const k = Array.from({ length: n }, () => 1 + (rand() - 0.5) * 2 * wobble);
  const r = k.map((v, i) => (v + (k[(i + 1) % n] as number) + (k[(i + n - 1) % n] as number)) / 3);
  return closed(
    r.map((v, i) => [cx + Math.cos((i / n) * 2 * Math.PI) * rx * v, cy + Math.sin((i / n) * 2 * Math.PI) * ry * v]),
  );
}

// ---------------------------------------------------------------------------------------------
// The land frame: mountains that descend to the shore, the coastal hills, the meadow and the tree.

type Peak = [x: number, height: number, width: number];
/** a skyline in the land frame: the highest of its peaks at each x, roughened, gated near the shore */
function skyline(rand: () => number, peaks: Peak[], gate: [number, number], rough: number): [number, number][] {
  const n = 321;
  const noise = Array.from({ length: n }, () => rand() - 0.5);
  // a little fractal noise: the sum of the same values at three scales
  const at = (i: number) =>
    (noise[i % n] as number) + 0.5 * (noise[(i * 3) % n] as number) + 0.25 * (noise[(i * 7) % n] as number);
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 1600;
    let h = 0;
    for (const [px, ph, pw] of peaks) h = Math.max(h, ph * Math.exp(-((Math.abs(x - px) / pw) ** 1.6)));
    h *= smooth(gate[0], gate[1], x);
    pts.push([f1(x), f1(300 - h - at(i) * rough * (0.3 + h / 120))]);
  }
  return pts;
}
const fill = (pts: [number, number][]) => `M0 300L${pts.map((p) => p.join(' ')).join('L')}L1600 300Z`;

function landFrame(): string {
  const rand = seeded(7829);
  const far = skyline(
    rand,
    [
      [540, 150, 130],
      [720, 205, 150],
      [890, 172, 110],
      [1080, 214, 170],
      [1280, 160, 140],
      [1470, 190, 160],
    ],
    [200, 520],
    7,
  );
  const near = skyline(
    rand,
    [
      [400, 98, 90],
      [575, 142, 110],
      [770, 118, 95],
      [990, 152, 120],
      [1190, 104, 100],
      [1400, 132, 110],
    ],
    [280, 470],
    9,
  );
  const foot = skyline(
    rand,
    [
      [190, 40, 90],
      [330, 62, 120],
      [540, 56, 140],
      [780, 50, 160],
      [1060, 46, 180],
      [1360, 52, 170],
    ],
    [50, 230],
    4,
  );
  const coast = skyline(
    rand,
    [
      [100, 22, 80],
      [260, 34, 110],
      [490, 28, 150],
      [820, 30, 200],
      [1220, 26, 200],
    ],
    [0, 100],
    2,
  );
  const meadow = skyline(
    rand,
    [
      [150, 9, 120],
      [430, 14, 200],
      [900, 10, 220],
      [1400, 12, 220],
    ],
    [0, 45],
    0.6,
  );
  // snow on the nearer range's high peaks, above a ragged line
  const snowline = Array.from(
    { length: 81 },
    (_, i) => `${i * 20} ${f1(176 + (rand() - 0.5) * 14 + Math.sin(i * 1.7) * 4)}`,
  );
  const stop = (o: number, m: Material) => `<stop offset="${o}" style="stop-color:var(--${m})"/>`;
  return `<svg class="land-sky" viewBox="0 0 1600 300" preserveAspectRatio="xMinYMax slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="hz-far" x1="0" y1="0" x2="0" y2="1">${stop(0.35, 'mtnFar')}${stop(1, 'hazeFar')}</linearGradient>
<linearGradient id="hz-near" x1="0" y1="0" x2="0" y2="1">${stop(0.5, 'mtnNear')}${stop(1, 'hazeNear')}</linearGradient>
<clipPath id="snowline"><path d="M0 0L1600 0L${snowline.slice().reverse().join('L')}Z"/></clipPath></defs>
<path d="${fill(far)}" fill="url(#hz-far)"/>
<path d="${fill(near)}" fill="url(#hz-near)"/>
<path d="${fill(near)}" fill="var(--snow)" clip-path="url(#snowline)" opacity=".9"/>
<path d="${fill(foot)}" fill="var(--foothill)"/>
<path d="${fill(coast)}" fill="var(--hill)"/>
<path d="${fill(meadow)}" fill="var(--grass)"/>
${tree(seeded(311), 168, 297)}
</svg>`;
}

/** a broadleaf tree near the shore, leaning landward, lit from the sea side */
function tree(rand: () => number, x: number, y: number): string {
  const limb = (pts: [number, number][], w0: number, w1: number) => {
    // a tapered limb: offset the centre line to each side and join
    const side = (s: number) =>
      pts.map(([px, py], i) => {
        const [qx, qy] = pts[Math.min(i + 1, pts.length - 1)] as [number, number];
        const [ox, oy] = pts[Math.max(i - 1, 0)] as [number, number];
        const dx = qx - ox,
          dy = qy - oy,
          len = Math.hypot(dx, dy) || 1;
        const w = (w0 + (w1 - w0) * (i / (pts.length - 1))) / 2;
        return [f1(px - (dy / len) * w * s), f1(py + (dx / len) * w * s)] as [number, number];
      });
    const l = side(1),
      r = side(-1).reverse();
    return `M${l.map((p) => p.join(' ')).join('L')}L${r.map((p) => p.join(' ')).join('L')}Z`;
  };
  const trunk = limb(
    [
      [x, y],
      [x + 1, y - 22],
      [x + 4, y - 44],
      [x + 6, y - 58],
    ],
    10,
    5,
  );
  const limbs = [
    limb(
      [
        [x + 5, y - 52],
        [x - 10, y - 72],
        [x - 26, y - 84],
      ],
      4.2,
      1.4,
    ),
    limb(
      [
        [x + 6, y - 56],
        [x + 14, y - 80],
        [x + 18, y - 104],
      ],
      4.4,
      1.6,
    ),
    limb(
      [
        [x + 6, y - 50],
        [x + 28, y - 66],
        [x + 48, y - 76],
      ],
      3.6,
      1.2,
    ),
    limb(
      [
        [x + 4, y - 60],
        [x - 2, y - 90],
        [x - 4, y - 108],
      ],
      3,
      1,
    ),
  ];
  // the crown: one lobed outline in shade, the lit body inset toward the sea, and a few lit patches on
  // its sea-facing rim; a silhouette first, as a painter would block it in, not a heap of circles
  const cx = x + 12,
    cy = y - 98,
    rx = 64,
    ry = 40;
  const phase = [rand() * 6, rand() * 6, rand() * 6];
  const crown = (k: number, ox: number, oy: number, n = 72) =>
    closed(
      Array.from({ length: n }, (_, i) => {
        const t = (i / n) * 2 * Math.PI;
        const lobes =
          1 +
          0.1 * Math.sin(5 * t + (phase[0] ?? 0)) +
          0.06 * Math.sin(11 * t + (phase[1] ?? 0)) +
          0.035 * Math.sin(23 * t + (phase[2] ?? 0));
        // flatter below, as a crown is
        const sy = Math.sin(t) > 0 ? 0.72 : 1;
        return [cx + ox + Math.cos(t) * rx * k * lobes, cy + oy + Math.sin(t) * ry * k * lobes * sy] as [
          number,
          number,
        ];
      }),
    );
  const shade = crown(1, 0, 0);
  const body = crown(0.86, -5, -4);
  let lit = '';
  for (let i = 0; i < 7; i++) {
    const t = Math.PI * (1.05 + i * 0.09) + (rand() - 0.5) * 0.12;
    lit += blob(rand, cx + Math.cos(t) * rx * 0.66, cy + Math.sin(t) * ry * 0.6, 7 + rand() * 7, 4.5 + rand() * 4, 0.3);
  }
  return `<g class="tree"><path d="${trunk}${limbs.join('')}" fill="var(--trunk)"/><path d="${shade}" fill="var(--canopy)"/><path d="${body}" fill="var(--foliage)"/><path d="${lit}" fill="var(--foliageLit)" opacity=".85"/></g>`;
}

// ---------------------------------------------------------------------------------------------
// The sea frame: stars above the ocean, and the water below it, which reflects them.

type Star = { x: number; y: number; r: number; o: number };
/** the first stars of evening: thicker high up, fading toward the bright horizon */
function stars(rand: () => number, n: number, width: number): Star[] {
  return Array.from({ length: n }, () => {
    const y = 300 * rand() ** 1.7;
    const bright = rand() < 0.08;
    return {
      x: f1(rand() * width),
      y: f1(y),
      r: f1(bright ? 1 + rand() * 0.5 : 0.35 + rand() * 0.6),
      o: f1((1 - y / 330) * (bright ? 1 : 0.5 + rand() * 0.5)),
    };
  });
}
/** a star as a round dot that stays round however the frame is stretched */
const dots = (s: Star[]) =>
  s.map((p) => `<path d="M${p.x} ${p.y}h0" stroke-width="${f1(p.r * 2.2)}" opacity="${p.o}"/>`).join('');

const SEA_STARS = stars(seeded(4101), 42, 300);

function seaSky(): string {
  const rand = seeded(2203);
  // a few thin wisps of cloud, low in the warm part of the sky
  const wisps = [
    [60, 190, 70, 4],
    [180, 158, 90, 3.2],
    [250, 214, 60, 3.6],
    [120, 232, 50, 2.6],
  ]
    .map(([x, y, rx, ry]) => blob(rand, x as number, y as number, rx as number, ry as number, 0.35, 22))
    .join('');
  return `<svg class="sea-sky" viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true" focusable="false">
<path d="${wisps}" fill="var(--cloud)" opacity=".55"/>
<g fill="none" stroke="var(--star)" stroke-linecap="round" vector-effect="non-scaling-stroke">${dots(SEA_STARS).replaceAll('<path ', '<path vector-effect="non-scaling-stroke" ')}</g>
</svg>`;
}
function landStars(): string {
  const s = stars(seeded(5303), 80, 1600).filter((p) => p.y < 200);
  return `<svg class="land-stars" viewBox="0 0 1600 300" preserveAspectRatio="xMinYMax slice" aria-hidden="true" focusable="false"><g fill="none" stroke="var(--star)" stroke-linecap="round">${dots(s)}</g></svg>`;
}

/** the water's first 900 pixels: ripples by perspective, and the broken light of Sun, Moon and stars */
function water(): string {
  const rand = seeded(9181);
  // ripples, grouped into a few paths by colour and strength, so the page holds a dozen elements, not thousands
  const groups = new Map<string, string>();
  const add = (key: string, d: string) => groups.set(key, (groups.get(key) ?? '') + d);
  for (let y = 1.5; y < 900; y += 1.3 + y * 0.011 + rand() * (1 + y * 0.008)) {
    let x = rand() * 8;
    while (x < 300) {
      const len = 2 + rand() * (5 + Math.min(y, 900) * 0.03);
      const tone = y < 90 ? 'rippleWarm' : y < 260 ? 'rippleMid' : 'rippleCool';
      const strength = Math.min(3, Math.floor(rand() * 4));
      const curve = y > 300 && rand() < 0.2 ? `q${f1(len / 2)} ${f1(-0.6 - rand())} ${f1(len)} 0` : `h${f1(len)}`;
      if (rand() < 0.72) add(`${tone}|${strength}`, `M${f1(x)} ${f1(y)}${curve}`);
      else add(`deep|${strength}`, `M${f1(x)} ${f1(y + 0.8)}h${f1(len * 0.8)}`);
      x += len + 4 + rand() * (10 + y * 0.025);
    }
  }
  const STRENGTH = [0.12, 0.2, 0.3, 0.42];
  const ripples = [...groups]
    .map(([key, d]) => {
      const [tone, s] = key.split('|') as [string, string];
      const w = f1(0.45 + Number(s) * 0.25);
      return `<path d="${d}" stroke="var(--${tone})" stroke-width="${w}" opacity="${STRENGTH[Number(s)]}"/>`;
    })
    .join('');
  // the Sun's broken path: narrow and bright at the horizon, wider and more broken toward us
  let sun = '';
  for (let i = 0; i < 90; i++) {
    const y = 235 * rand() ** 1.5 + 1;
    const half = 1.5 + y * 0.07 + rand() * 3;
    const cx = SUN.x * 300 + (rand() - 0.5) * (2 + y * 0.09);
    sun += `<path d="M${f1(cx - half)} ${f1(y)}h${f1(half * 2)}" stroke-width="${f1(0.6 + rand() * 2)}" opacity="${f1(Math.max(0.15, 1 - y / 260))}"/>`;
  }
  // the Moon's: quieter, lower, a crescent's worth
  let moon = '';
  for (let i = 0; i < 38; i++) {
    const y = 90 + rand() * 230;
    const half = 1 + rand() * (2 + y * 0.02);
    moon += `<path d="M${f1(MOON.x * 300 + (rand() - 0.5) * 10 - half)} ${f1(y)}h${f1(half * 2)}" stroke-width="${f1(0.5 + rand())}" opacity="${f1(0.15 + rand() * 0.3)}"/>`;
  }
  // each star above the water, mirrored about the horizon and broken in two
  const reflected = SEA_STARS.map((s) => {
    const y = (300 - s.y) * 1.6;
    if (y > 880 || s.o < 0.3) return '';
    const len = 1.2 + s.r * 2.4;
    return `<path d="M${f1(s.x - len / 2)} ${f1(y)}h${f1(len * 0.55)}m${f1(len * 0.25)} ${f1(1.4)}h${f1(len * 0.4)}" stroke-width="${f1(s.r * 1.6)}" opacity="${f1(s.o * 0.7)}"/>`;
  }).join('');
  const strokes = (colour: string, body: string) => `<g stroke="var(--${colour})" stroke-linecap="round">${body}</g>`;
  return `<svg class="water" viewBox="0 0 300 900" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g fill="none" vector-effect="non-scaling-stroke">${ripples}${strokes('sunPath', sun)}${strokes('moonPath', moon)}${strokes('star', reflected)}</g></svg>`;
}

/** below the first 900 pixels the water repeats a tile: white glints and dark troughs, any hour */
function waterTile(): string {
  const rand = seeded(9182);
  let light = '',
    dark = '';
  for (let y = 3; y < 597; y += 7 + rand() * 9) {
    for (let x = rand() * 20; x < 300; ) {
      const len = 6 + rand() * 22;
      if (rand() < 0.6) light += `M${f1(x)} ${f1(y)}h${f1(len)}`;
      else dark += `M${f1(x)} ${f1(y)}h${f1(len)}`;
      x += len + 10 + rand() * 30;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 600" preserveAspectRatio="none"><g fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"><path d="${light}" stroke="#fff" stroke-width="1" opacity=".13"/><path d="${dark}" stroke="#0b1c37" stroke-width="1.2" opacity=".22"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** the shoreline's edge, as a mask tile 1200 px tall: a sum of slow sines, so it never visibly repeats a scallop */
function shoreTile(inset: number): string {
  const pts: string[] = [];
  for (let y = 0; y <= 1200; y += 12) {
    const t = (y / 1200) * 2 * Math.PI;
    const x = inset + Math.sin(t * 2) * 2.4 + Math.sin(t * 7 + 1) * 1.1 + Math.sin(t * 19 + 2) * 0.45;
    pts.push(`${f1(x)} ${y}`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 1200" preserveAspectRatio="none"><path d="M24 0L${pts.join('L')}L24 1200Z"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

// ---------------------------------------------------------------------------------------------
// The banner and the page shell.

function banner(homeHref: string, homeLabel: string): string {
  const sky = SKY.map(([at, m]) => `var(--${m}) ${at}%`).join(',');
  return `<header class="banner" id="top" style="background:linear-gradient(${sky})">
${seaSky()}
<div class="sun" aria-hidden="true"></div>
<svg class="moon" viewBox="-1 -1 2 2" aria-hidden="true" focusable="false"><path d="M0.2 -0.98A1 1 0 1 0 0.2 0.98A0.78 0.78 0 1 1 0.2 -0.98Z" fill="var(--moon)"/></svg>
<div class="land-side">${landStars()}${landFrame()}</div>
<a class="brand" href="${homeHref}" aria-label="${homeLabel}">${logo('s')}</a>
<div class="corner"><a class="gh" href="https://github.com/healtoletgo/phylomorph" aria-label="Source on GitHub" title="Source on GitHub"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg></a><button type="button" class="hour" aria-label="Dusk" aria-pressed="false" title="Dawn or dusk"><svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/></svg></button></div>
</header>`;
}

const vars = (i: 0 | 1) =>
  Object.entries(PALETTE)
    .map(([k, v]) => `--${k}:${v[i]}`)
    .join(';');
const PROPERTIES = Object.keys(PALETTE)
  .map((k) => `@property --${k}{syntax:'<color>';inherits:true;initial-value:transparent}`)
  .join('');

/** the world's CSS: the palette at both hours, the banner, the water and the shore */
function css(): string {
  return `${PROPERTIES}
:root{${vars(0)};--sea-far:27%;--sea:27%;--banner:clamp(210px,30vw,320px);transition:${Object.keys(PALETTE)
    .map((k) => `--${k} .9s ease`)
    .join(',')}}
@media(prefers-color-scheme:dark){:root:not([data-mode=light]){${vars(1)};color-scheme:dark}}
:root[data-mode=dark]{${vars(1)};color-scheme:dark}
@media(prefers-reduced-motion:reduce){:root{transition:none}}
${fs
  .readFileSync(new URL('shore.css', import.meta.url), 'utf8')
  .replace('WATER_TILE', waterTile())
  .replace('SHORE_SAND', shoreTile(6))
  .replace('SHORE_GRASS', shoreTile(12))
  .replace('OCEAN_GRADIENT', `linear-gradient(${OCEAN.map(([at, m]) => `var(--${m}) ${at}px`).join(',')})`)
  .replaceAll('SUN_X', String(SUN.x))
  .replaceAll('SUN_R', String(SUN.r))
  .replaceAll('MOON_X', String(MOON.x))
  .replaceAll('MOON_Y', String(MOON.y))
  .replaceAll('MOON_R', String(MOON.r))}`;
}

/** the browser half of the world: Dawn and Dusk, Top, Contents, and ink that suits the water under it */
function client(): string {
  const ts = fs.readFileSync(new URL('shore-client.ts', import.meta.url), 'utf8');
  const oceanTable = Object.fromEntries(OCEAN.map(([at, m]) => [at, [PALETTE[m][0], PALETTE[m][1]]]));
  return transformSync(ts.replace('= OCEAN_JSON;', `= ${JSON.stringify(oceanTable)};`), {
    loader: 'ts',
    format: 'iife',
  }).code;
}

/** read before the first paint, so the page never flashes the other hour */
const MODE_FIRST = `addEventListener('error',e=>{const n=document.getElementById('note');const t='Something on this page failed: '+(e.message||e.error||'unknown error')+'. The text still reads; please report it.';if(n){n.textContent=t;n.hidden=false}else console.error(t)});addEventListener('unhandledrejection',e=>{const n=document.getElementById('note');if(n){n.textContent='Something on this page failed: '+String(e.reason);n.hidden=false}});{const r=document.documentElement;r.classList.add('js');try{const m=localStorage.getItem('phylomorph-mode');if(m==='light'||m==='dark')r.dataset.mode=m}catch(e){r.dataset.modeError=String(e)}}`;

export type Shell = {
  title: string;
  description: string;
  /** extra tags for the head: icons, og:image */
  head: string;
  /** where the logo leads, and what it says */
  home: [href: string, label: string];
  /** the navigation's own lists, set on the water above the Top control */
  nav: string;
  /** the reading surface */
  main: string;
  /** extra CSS for this page's content */
  style: string;
  /** this page's own script, run after the world's */
  script: string;
};

const FONTS =
  'https://fonts.googleapis.com/css2?family=Alegreya:ital,wght@0,400;0,500;0,700;1,400&family=Alegreya+Sans:wght@400;500;700&display=swap';

export function shell(p: Shell): string {
  const problems = checkContrast();
  if (problems.length) throw new Error(`The site's colours fail their contrast check:\n${problems.join('\n')}`);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${p.title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${p.description}">
${p.head}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<style>${css()}${LOGO_STYLE}${p.style}</style>
<script>${MODE_FIRST}</script></head><body>
<a class="skip" href="#main">Skip to the text</a>
${banner(...p.home)}
<div class="shore">
<div class="sea" aria-hidden="true">${water()}<div class="sea-on"></div></div>
<nav class="sea-nav" id="contents" aria-label="Contents">
${p.nav}
<div class="tools"><button type="button" class="to-top"><span aria-hidden="true">↑</span> Top</button></div>
</nav>
<button type="button" class="open-nav" aria-controls="contents" aria-expanded="false">Contents</button>
<main class="land" id="main" tabindex="-1">${p.main}</main>
</div>
<div id="note" role="status" hidden></div>
<script>${client()}</script>
<script>${p.script}</script>
</body></html>
`;
}
