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
  sun: ['#FFF7C2', '#FF9A55'], // at dusk it has set: below the horizon, reddened as it went
  // the glow reddens with the Sun as it sets and stays with it until it is down (shore.css --sun-glow fades it after)
  glowCore: ['#FFFBD5', '#FFD7A8'],
  glowInner: ['#FFE58Bb0', '#FFB07Ab0'],
  glowOuter: ['#FFB24B00', '#FFB24B00'],
  moon: ['#FFF4D6', '#FFF4D6'], // at dawn it has set below the horizon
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
  grass: ['#C0D488', '#2A3826'],
  grassLit: ['#B9D681', '#3B5030'],
  hill: ['#83A34F', '#344B30'],
  earth: ['#C6A16E', '#58402E'],
  soil: ['#59402B', '#2A211A'],
  sand: ['#E4D3A0', '#8A8468'],
  mtnHaze: ['#BCC8D2', '#8E7AA0'],
  mtnFar: ['#96AABB', '#74648C'],
  mtnShade: ['#2A4058', '#1E1636'],
  rim: ['#0000', '#FF9E6A'],
  hazeFar: ['#E6D2C2', '#B86A8E'],
  mtnNear: ['#748E9C', '#56516E'],
  hazeNear: ['#A9AFA8', '#6E5470'],
  foothill: ['#68866B', '#3E5150'],
  snow: ['#F4F1E6', '#D9D3EC'],
  canopy: ['#355C27', '#14291B'],
  foliage: ['#507C30', '#203B25'],
  foliageLit: ['#86AA48', '#46644F'], // dawn: the low Sun; dusk: the Moon and the last light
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
  warnBg: ['#D6A596', '#4A2E2E'],
  good: ['#1D4211', '#C3DD9C'],
  goodBg: ['#B9D681', '#3B5030'],
  brand: ['#0F2C45', '#FFF8E9'],
  brandLeaf: ['#2F6A1A', '#B6C98E'],
  // attention (the current place, keyboard focus, what is selected or active), the same at both hours and in
  // every season: one composite line from the selection guide (meta/design/selection): a champagne-white core,
  // a pale gold body, an amber bloom, and a dark hairline that keeps it on light glass
  goldCore: ['#FFF4CC', '#FFF4CC'],
  gold: ['#FFD478', '#FFD478'],
  goldBloom: ['#FFB521', '#FFB521'],
  goldLine: ['#18130B', '#18130B'],
} satisfies Record<string, [Hex, Hex]>;
type Material = keyof typeof PALETTE;

/** the seasons, in the order the corner button steps through them; PALETTE is summer's */
export const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** what each season changes from summer, [dawn, dusk] like PALETTE: the scene and the page's surface (grass,
 * grassLit), never the interface's colours (ink, links, rules, callouts, the glass), which are the hour's alone */
const SEASON_COLOURS: Record<Exclude<Season, 'summer'>, Partial<Record<Material, [Hex, Hex]>>> = {
  // clear and cool: a vivid young green, an aqua sky with soft pink, the tree a cloud of blossom
  spring: {
    zenith: ['#3A9EE0', '#16204A'],
    upper: ['#7CCBEF', '#34488A'],
    middle: ['#B4E6F2', '#8C7CCC'],
    rose: ['#FFB7C8', '#F28CC4'],
    orange: ['#FFC98A', '#FFA48C'],
    horizon: ['#FFF2C8', '#FFDAAA'],
    reflect: ['#4AA2C4', '#3A5288'],
    grass: ['#A4D97E', '#2C5236'],
    grassLit: ['#B6E58E', '#3A6644'],
    hill: ['#62B04A', '#2E6038'],
    foothill: ['#5E9A70', '#355A52'],
    canopy: ['#E58AAE', '#6A3E5E'],
    foliage: ['#F4B0C8', '#9E6A8E'],
    foliageLit: ['#FFE2EC', '#D2A8C4'],
  },
  // amber light through haze: a tawny meadow, rust hills, a crimson and orange tree
  fall: {
    zenith: ['#4A86C0', '#1A1630'],
    upper: ['#8FB4D2', '#3E3266'],
    middle: ['#E8C8A4', '#9A4868'],
    rose: ['#F48E6E', '#CC3E30'],
    orange: ['#FF8A2E', '#FF7A1C'],
    horizon: ['#FFCE7A', '#FFB23C'],
    cloud: ['#FFC4A0', '#F07A5A'],
    reflect: ['#4A82A0', '#383C64'],
    deep: ['#24587A', '#162440'],
    mtnHaze: ['#C8BCB0', '#8C6E8E'],
    hazeFar: ['#ECCCA8', '#B85E78'],
    hazeNear: ['#B8A88E', '#6E4E62'],
    grass: ['#E0BE76', '#46301C'],
    grassLit: ['#E8C67E', '#5A3E24'],
    hill: ['#B87838', '#64401E'],
    foothill: ['#8E7456', '#4E4038'],
    canopy: ['#A02A1A', '#401814'],
    foliage: ['#DC5A22', '#6A2E1E'],
    foliageLit: ['#F6A834', '#94602E'],
    trunk: ['#4E3A2A', '#2A2018'],
  },
  // cold and pale: snow on the land and the page, a white-blue sky, a grey sea; at dusk the snow is blue
  // under the Moon. The tree is bare and the snow lies lower on the mountains (shore.css)
  winter: {
    zenith: ['#6E9CC8', '#0E1430'],
    upper: ['#A8CAE6', '#2A3466'],
    middle: ['#D8E6F0', '#6A6AA6'],
    rose: ['#EAC0C8', '#9A74B0'],
    orange: ['#F2CCA0', '#C8949A'],
    horizon: ['#FFF4E0', '#E8C8B0'],
    cloud: ['#F4E4E4', '#B898C0'],
    reflect: ['#6A92AE', '#3A4670'],
    deep: ['#3E6680', '#18243E'],
    mtnHaze: ['#D4DCE4', '#8A86A8'],
    mtnFar: ['#A8B8C6', '#76708E'],
    hazeFar: ['#ECE6E4', '#A87896'],
    hazeNear: ['#C4CCD2', '#6A607A'],
    grass: ['#F2F5F7', '#283656'],
    grassLit: ['#FCFDFE', '#344466'],
    hill: ['#E2EAF0', '#3C4C6E'],
    foothill: ['#AEBECC', '#46526E'],
    sand: ['#DCD8D0', '#76767A'],
    snow: ['#FFFFFF', '#E2E6F6'],
    trunk: ['#4A3E36', '#24222A'],
  },
};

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
/** where the Sun and Moon stand, in banner heights, so they keep their place against the land at any width:
 * `shore` is how far out to sea from the shore (the tree stands 0.56 banners inland, so the light is on its
 * sea side), `y` is from the banner's top, `r` the radius. A phone has no sea; there shore.css sets them over
 * the land, inland of the tree, and turns the tree to face them. Their reflections read the same numbers. */
/** how high the headland at the shore stands above the sea, in the land's units (300 = the banner's height) */
const HEADLAND = 39;
const SUN = { shore: 0.5, r: 0.1 };
const MOON = { shore: 0.85, y: 0.36, r: 0.055 };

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
  const seasons: [Season, Partial<Record<Material, [Hex, Hex]>>][] = [
    ['summer', {}],
    ...Object.entries(SEASON_COLOURS),
  ] as never;
  for (const [season, own] of seasons)
    for (const [fg, bg, min] of READING)
      for (const [i, hour] of ['dawn', 'dusk'].entries()) {
        const at = (m: Material) => (own[m] ?? PALETTE[m])[i] as string;
        const r = contrast(at(fg), at(bg));
        if (r < min) {
          const where = own[bg]
            ? `SEASON_COLOURS.${season}.${bg}[${i}]`
            : own[fg]
              ? `SEASON_COLOURS.${season}.${fg}[${i}]`
              : `PALETTE.${fg}[${i}]`;
          problems.push(
            `design/shore.ts: ${fg} on ${bg} in ${season} at ${hour} has contrast ${r.toFixed(2)}, below ${min}. ` +
              `Change ${where} (now ${own[bg] ? at(bg) : at(fg)}) until it passes.`,
          );
        }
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
type Pt = [number, number];
/** each main peak gets two lower spurs, one to each side, so a range reads as ridges and not as even bumps */
function withSpurs(rand: () => number, mains: Peak[]): Peak[] {
  return mains.flatMap(([x, h, w]) => [
    [x, h, w] as Peak,
    [x - w * (0.75 + rand() * 0.4), h * (0.45 + rand() * 0.2), w * (0.35 + rand() * 0.15)] as Peak,
    [x + w * (0.7 + rand() * 0.4), h * (0.4 + rand() * 0.25), w * (0.3 + rand() * 0.15)] as Peak,
  ]);
}
/** a skyline in the land frame: the highest of its peaks at each x, roughened, gated near the shore */
function skyline(rand: () => number, peaks: Peak[], gate: [number, number], rough: number): Pt[] {
  const n = 321;
  const noise = Array.from({ length: n }, () => rand() - 0.5);
  // a little fractal noise: the sum of the same values at three scales
  const at = (i: number) =>
    (noise[i % n] as number) + 0.5 * (noise[(i * 3) % n] as number) + 0.25 * (noise[(i * 7) % n] as number);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 1600;
    let h = 0;
    // exponent near 1: a pointed peak with straight flanks, not a bump
    for (const [px, ph, pw] of peaks) h = Math.max(h, ph * Math.exp(-((Math.abs(x - px) / pw) ** 1.2)));
    h *= smooth(gate[0], gate[1], x);
    pts.push([f1(x), f1(300 - h - at(i) * rough * (0.3 + h / 160))]);
  }
  return pts;
}
const fill = (pts: Pt[]) => `M0 300L${pts.map((p) => p.join(' ')).join('L')}L1600 300Z`;

type Face = { peak: number; end: number };
/** the summits of a skyline (its local highs that stand at least `rise` above the valleys beside them), each with the index of the valley to its right */
function summits(pts: Pt[], rise: number): Face[] {
  const win = 8;
  const highs: number[] = [];
  for (let i = win; i < pts.length - win; i++) {
    const y = (pts[i] as Pt)[1];
    let top = true;
    for (let j = i - win; j <= i + win; j++) if ((pts[j] as Pt)[1] < y) top = false;
    if (top && 300 - y > rise && (highs.length === 0 || i - (highs[highs.length - 1] as number) > win)) highs.push(i);
  }
  return highs.map((peak, k) => {
    const limit = Math.min(peak + 45, (highs[k + 1] ?? pts.length - 1) as number);
    let end = peak;
    for (let j = peak; j <= limit; j++) if ((pts[j] as Pt)[1] > (pts[end] as Pt)[1]) end = j;
    return { peak, end };
  });
}
/** the shadow face of each summit: the skyline down its right side, closed by a ridge that runs from the summit to a foot short of the valley */
function shadows(rand: () => number, pts: Pt[], faces: Face[]): string {
  return faces
    .map(({ peak, end }) => {
      const [px, py] = pts[peak] as Pt;
      const [ex] = pts[end] as Pt;
      const foot = px + (ex - px) * (0.25 + rand() * 0.25);
      const kink = [f1(px + (foot - px) * 0.5 + (rand() - 0.5) * 14), f1(py + (300 - py) * 0.5)];
      return `M${px} ${py}${pts
        .slice(peak + 1, end + 1)
        .map((p) => `L${p.join(' ')}`)
        .join('')}L${f1(ex - 40)} 300L${f1(foot)} 300L${kink.join(' ')}Z`;
    })
    .join('');
}
/** snow that follows the faces: a jagged cap on each high summit, with tongues running down gullies on the lit side */
function snow(rand: () => number, pts: Pt[], faces: Face[], minHeight: number, depth = 0.3): string {
  let d = '';
  for (const { peak } of faces) {
    const [px, py] = pts[peak] as Pt;
    if (300 - py < minHeight) continue;
    const reach = (300 - py) * depth;
    const from = Math.max(0, peak - 7),
      to = Math.min(pts.length - 1, peak + 5);
    const top = pts.slice(from, to + 1);
    const low: Pt[] = [];
    for (let i = top.length - 1; i >= 0; i--) {
      const [x, y] = top[i] as Pt;
      // tongues: deep on the lit (left) side, short on the shaded side
      const lit = x < px ? 1 : 0.45;
      const tongue = (i % 4 === 1 ? 0.4 + rand() * 0.6 : 0.1 + rand() * 0.15) * reach * lit;
      low.push([f1(x + 2 + (rand() - 0.5) * 4), f1(y + 5 + tongue)]);
    }
    d += `M${top.map((p) => p.join(' ')).join('L')}L${low.map((p) => p.join(' ')).join('L')}Z`;
  }
  return d;
}

function landFrame(): string {
  const rand = seeded(7829);
  const nearMains: Peak[] = [
    [400, 88, 80],
    [585, 136, 105],
    [775, 108, 85],
    [995, 146, 115],
    [1195, 96, 95],
    [1400, 124, 105],
  ];
  const haze = skyline(
    rand,
    withSpurs(rand, [
      [620, 100, 150],
      [1000, 130, 190],
      [1380, 118, 170],
    ]),
    [160, 480],
    4,
  );
  const near = skyline(rand, withSpurs(rand, nearMains), [280, 470], 8);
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
      [60, 13, 80], // in front of the headland, up to the middle of its face
      [430, 14, 200],
      [900, 10, 220],
      [1400, 12, 220],
    ],
    [24, 96], // it starts low by the shore, so the headland's face shows, and rises in front of its right side
    0.6,
  );
  const nearFaces = summits(near, 60),
    hazeFaces = summits(haze, 60);
  const stop = (o: number, m: Material) => `<stop offset="${o}" style="stop-color:var(--${m})"/>`;
  return `<svg class="land-sky" viewBox="0 0 1600 300" preserveAspectRatio="xMinYMax slice" aria-hidden="true" focusable="false">
<defs><linearGradient id="hz-haze" x1="0" y1="0" x2="0" y2="1">${stop(0.2, 'mtnHaze')}${stop(0.9, 'hazeFar')}</linearGradient>
<linearGradient id="hz-near" x1="0" y1="0" x2="0" y2="1">${stop(0.4, 'mtnNear')}${stop(1, 'hazeNear')}</linearGradient>
<filter id="paper" x="-5%" y="-30%" width="110%" height="160%"><feDropShadow dx="2.2" dy="1.6" stdDeviation="2.2" flood-color="#0b1c37" flood-opacity=".3"/></filter></defs>
<path d="${fill(haze)}" fill="url(#hz-haze)"/>
<path d="${shadows(rand, haze, hazeFaces)}" fill="var(--mtnShade)" opacity=".09"/>
<g filter="url(#paper)"><path d="${fill(near)}" fill="url(#hz-near)"/>
<path class="winter-snow" d="${snow(seeded(4411), near, nearFaces, 60, 0.62)}" fill="var(--snow)" opacity=".92"/>
<path d="${snow(rand, near, nearFaces, 105)}" fill="var(--snow)" opacity=".92"/>
<path d="${shadows(rand, near, nearFaces)}" fill="var(--mtnShade)" opacity=".2"/></g>
<path d="${fill(foot)}" fill="var(--foothill)" filter="url(#paper)"/>
<path d="${fill(coast)}" fill="var(--hill)" filter="url(#paper)"/>
${headland()}
<path d="${fill(meadow)}" fill="var(--grass)" filter="url(#paper)"/>
${tree(seeded(311), 168, 297)}
</svg>`;
}

/** the tree's boughs, [width, points from the foot of the trunk]: hidden in the crown most of the year,
 * the whole tree in winter, when the leaves are gone (shore.css) */
const BOUGHS: [number, Pt[]][] = [
  [
    3.2,
    [
      [-14, -60],
      [-30, -84],
      [-44, -96],
    ],
  ],
  [
    2.2,
    [
      [-30, -84],
      [-28, -106],
      [-34, -122],
    ],
  ],
  [
    1.6,
    [
      [-38, -91],
      [-56, -100],
    ],
  ],
  [
    3.4,
    [
      [0, -71],
      [-2, -96],
      [4, -126],
    ],
  ],
  [
    2,
    [
      [-2, -96],
      [-16, -116],
      [-20, -128],
    ],
  ],
  [
    1.6,
    [
      [2, -112],
      [14, -126],
    ],
  ],
  [
    3.2,
    [
      [13, -63],
      [30, -82],
      [48, -96],
    ],
  ],
  [
    2.2,
    [
      [30, -82],
      [34, -106],
      [44, -120],
    ],
  ],
  [
    1.6,
    [
      [40, -91],
      [58, -96],
    ],
  ],
];
/** a tree as cut paper: a rounded trunk and three stacked layers of foliage (shade, body, and a lit piece
 * toward the sea, where the Sun rises and the last light and the Moon are), each casting a soft shadow
 * on the one behind; and the tree's own shadow on the meadow, away from the light */
function tree(rand: () => number, x: number, y: number): string {
  const lobed = (ox: number, oy: number, rx: number, ry: number, lobes: number, amp: number, n = 72) => {
    const phase = rand() * 6;
    return closed(
      Array.from({ length: n }, (_, i) => {
        const t = (i / n) * 2 * Math.PI;
        const k = 1 + amp * Math.sin(lobes * t + phase);
        const flat = Math.sin(t) > 0 ? 0.74 : 1; // a crown is flatter underneath
        return [ox + Math.cos(t) * rx * k, oy + Math.sin(t) * ry * k * flat] as Pt;
      }),
    );
  };
  // the trunk and its two limbs, one outline, softened by closed()
  const outline: Pt[] = [
    [-10, 0],
    [-5, -5],
    [-4, -28],
    [-6, -44],
    [-21, -60],
    [-18, -64],
    [-3, -51],
    [-1, -72],
    [4, -72],
    [5, -55],
    [17, -66],
    [20, -62],
    [6, -46],
    [5, -28],
    [6, -5],
    [11, 0],
  ];
  const trunk = closed(outline.map(([dx, dy]) => [x + dx * 0.72, y + dy] as Pt));
  const cx = x + 4,
    cy = y - 94;
  // a bough above the crown's middle is kept well inside it (within 3/4 of the canopy's outline, whose lobes
  // dip 7% and which is flatter underneath), so no tip pokes through the leaves; in winter they are the tree
  const inCrown = (px: number, py: number): [number, number] => {
    const ox = cx + 4,
      oy = cy + 2;
    if (py > oy + 10) return [px, py];
    const ry = py < oy ? 37 : 37 * 0.74;
    const r = Math.hypot((px - ox) / 54, (py - oy) / ry);
    const k = r > 0.75 ? 0.75 / r : 1;
    return [ox + (px - ox) * k, oy + (py - oy) * k];
  };
  return `<g class="tree">
<ellipse cx="${x + 30}" cy="${y + 1}" rx="36" ry="3.2" fill="#0b1c37" opacity=".18"/>
<path d="${trunk}" fill="var(--trunk)" filter="url(#paper)"/>
<g class="boughs" fill="none" style="stroke:var(--trunk)" stroke-linecap="round" filter="url(#paper)">${BOUGHS.map(
    ([w, d]) =>
      `<path d="${d
        .map(
          ([dx, dy], i) =>
            `${i ? 'L' : 'M'}${inCrown(x + dx, y + dy)
              .map(f1)
              .join(' ')}`,
        )
        .join('')}" stroke-width="${w}"/>`,
  ).join('')}</g>
<g class="leaves"><path d="${lobed(cx + 4, cy + 2, 54, 37, 7, 0.07)}" fill="var(--canopy)" filter="url(#paper)"/>
<path d="${lobed(cx - 3, cy - 3, 45, 30, 6, 0.08)}" fill="var(--foliage)" filter="url(#paper)"/>
<path d="${lobed(cx - 21, cy - 13, 27, 15, 5, 0.09)}" fill="var(--foliageLit)" filter="url(#paper)"/></g>
</g>`;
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
  // ripples, grouped into paths by colour, strength and distance band, so the page holds a hundred elements, not thousands.
  // Perspective: toward the viewer (larger y) strokes get longer, thicker and further apart; below 400px the water calms.
  const groups = new Map<string, string>();
  const add = (key: string, d: string) => groups.set(key, (groups.get(key) ?? '') + d);
  const band = (y: number) => (y < 140 ? 0 : y < 400 ? 1 : 2);
  for (let y = 1.5; y < 900; y += 1.1 + y * 0.02 + rand() * (0.8 + y * 0.01)) {
    const grow = 1 + y / 160;
    let x = rand() * 8;
    while (x < 300) {
      const len = (1.6 + rand() * 4.5) * grow;
      const tone = y < 90 ? 'rippleWarm' : y < 260 ? 'rippleMid' : 'rippleCool';
      const strength = Math.min(3, Math.floor(rand() * 4));
      const curve = y > 300 && rand() < 0.2 ? `q${f1(len / 2)} ${f1(-0.6 - rand())} ${f1(len)} 0` : `h${f1(len)}`;
      if (rand() < 0.72) add(`${tone}|${strength}|${band(y)}`, `M${f1(x)} ${f1(y)}${curve}`);
      else add(`deep|${strength}|${band(y)}`, `M${f1(x)} ${f1(y + 0.8)}h${f1(len * 0.8)}`);
      x += len + (3 + rand() * 8) * grow;
    }
  }
  const STRENGTH = [0.12, 0.2, 0.3, 0.42];
  const WIDTH = [0.4, 0.6, 0.95]; // by band: thicker as the water comes toward us
  const CALM = [1, 1, 0.5]; // by band: quiet water under the navigation
  const ripples = [...groups]
    .map(([key, d]) => {
      const [tone, s, b] = key.split('|') as [string, string, string];
      const w = f1((WIDTH[Number(b)] as number) * (0.8 + Number(s) * 0.25));
      return `<path d="${d}" stroke="var(--${tone})" stroke-width="${w}" opacity="${f1((STRENGTH[Number(s)] as number) * (CALM[Number(b)] as number) * 100) / 100}"/>`;
    })
    .join('');
  // the Sun's broken path: many fine strokes near the horizon, fewer and wider toward us, and fainter as it widens
  let sun = '';
  for (let i = 0; i < 150; i++) {
    const y = 235 * rand() ** 2.1 + 1;
    const half = 1 + y * 0.06 + rand() * (1 + y * 0.03);
    const cx = (rand() - 0.5) * (2 + y * 0.1);
    sun += `<path d="M${f1(cx - half)} ${f1(y)}h${f1(half * 2)}" stroke-width="${f1(0.3 + rand() * 0.5 + y * 0.008)}" opacity="${f1(Math.max(0.08, 0.8 - y / 230))}"/>`;
  }
  // the Moon's: quieter, lower, a crescent's worth
  let moon = '';
  for (let i = 0; i < 38; i++) {
    const y = 90 + rand() * 230;
    const half = 1 + rand() * (2 + y * 0.02);
    moon += `<path d="M${f1((rand() - 0.5) * 10 - half)} ${f1(y)}h${f1(half * 2)}" stroke-width="${f1(0.5 + rand())}" opacity="${f1(0.15 + rand() * 0.3)}"/>`;
  }
  // each star above the water, mirrored about the horizon and broken in two
  const reflected = SEA_STARS.map((s) => {
    const y = (300 - s.y) * 1.6;
    if (y > 880 || s.o < 0.3) return '';
    const len = 1.2 + s.r * 2.4;
    return `<path d="M${f1(s.x - len / 2)} ${f1(y)}h${f1(len * 0.55)}m${f1(len * 0.25)} ${f1(1.4)}h${f1(len * 0.4)}" stroke-width="${f1(s.r * 1.6)}" opacity="${f1(s.o * 0.7)}"/>`;
  }).join('');
  const strokes = (colour: string, body: string) => `<g stroke="var(--${colour})" stroke-linecap="round">${body}</g>`;
  // the Sun's and Moon's paths each lie in their own strip, centred under them (shore.css .sun-path, .moon-path)
  const path = (cls: string, colour: string, body: string) =>
    `<svg class="path ${cls}" viewBox="-40 0 80 900" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g fill="none" vector-effect="non-scaling-stroke">${strokes(colour, body)}</g></svg>`;
  return (
    `<svg class="water" viewBox="0 0 300 900" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g fill="none" vector-effect="non-scaling-stroke">${ripples}${strokes('star', reflected)}</g></svg>` +
    path('sun-path', 'sunPath', sun) +
    path('moon-path', 'moonPath', moon)
  );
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 600" preserveAspectRatio="none"><g fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke"><path d="${light}" stroke="#fff" stroke-width="1" opacity=".08"/><path d="${dark}" stroke="#0b1c37" stroke-width="1.2" opacity=".13"/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** the bank's edge at a depth into the land: slow sines, so it never visibly repeats a scallop (period 1200px) */
const wiggle = (y: number, k: number, phase: number) => {
  const t = (y / 1200) * 2 * Math.PI;
  return (
    k * (Math.sin(t * 2 + phase) * 2.4 + Math.sin(t * 5 + 1 + phase * 2) * 1.5 + Math.sin(t * 13 + 2 + phase * 3) * 0.5)
  );
};
/** each band has its own phase, so the sand widens and narrows along the shore instead of running in even stripes */
const edge = (inset: number, k: number, phase = 0) => {
  const pts: string[] = [];
  for (let y = 0; y <= 1200; y += 8) pts.push(`${f1(inset + wiggle(y, k, phase))} ${y}`);
  return pts;
};
/** the headland at the shore, in the land's units (x 0 is the shore, y 300 the sea's horizon): a grassy hill
 * that rises from the meadow to a sharp lip over the sea, and under it a bare earth face, lit from the sea and
 * undercut a little beneath the lip, down to the horizon, where the beach comes out from under it (bank()).
 * The meadow lies in front of the face's right side. */
function headland(): string {
  const top = 300 - HEADLAND;
  // the hill: a sheet of turf that comes to a point just past the face, its underside a thin overhang
  const hill =
    `M-5 ${top + 7}L2 ${top + 1.5}C10 ${top - 1} 24 ${top} 44 ${top + 3}C120 ${top + 10} 220 ${top + 24} 330 300` +
    `L30 300C34 ${top + 26} 32 ${top + 14} 24 ${top + 7}C16 ${top + 7.5} 6 ${top + 7.5} -5 ${top + 7}Z`;
  return (
    `<g class="headland-face">${face()}</g>` +
    // a phone has no sea, so no cliff: there the face's place is hill (shore.css)
    `<path class="headland-fill" d="M-6 ${top + 6}H34V300H-6Z" fill="var(--hill)"/>` +
    `<path d="${hill}" fill="var(--hill)" filter="url(#paper)"/>`
  );
}
/** the headland's earth face, from under the lip to the horizon */
function face(): string {
  const top = 300 - HEADLAND,
    low = 300;
  const body =
    `M-1 ${top + 6}L28 ${top + 7}C36 ${top + 18} 35 ${top + 30} 33 ${low}L2 ${low}` +
    `C3 ${top + 30} 4 ${top + 20} 2 ${top + 14}C1 ${top + 10} -1 ${top + 8} -1 ${top + 6}Z`;
  const shade = `M24 ${top + 10}C31 ${top + 18} 30 ${top + 30} 28 ${low}L33 ${low}C35 ${top + 30} 36 ${top + 18} 28 ${top + 7}Z`;
  return (
    `<path d="${body}" style="fill:color-mix(in srgb,var(--earth) 82%,var(--soil))"/>` +
    `<path d="${shade}" style="fill:var(--soil)" opacity=".45"/>`
  );
}
/** the beach, in the bank's frame (px; x 0 is 30px out to sea from the land's edge, so the shore is at 30):
 * at full width the wet edge is at 12, dry sand from 18, and the grass from 54 (the beach reaches 24px under
 * the land's padding). At the top it comes out from under the headland's face, narrow, tapering to almost nothing (SHORE + 1.5),
 * with no wet edge yet; over APPROACH px down the page it widens out toward the sea to its full width. */
const SHORE = 30,
  APPROACH = 360;
/** the bank's width in px: the shore.css .bank width (64px, left -30px) must agree */
const W = 64;
/** the shore on the land's left, tiled down its height: a faint shadow on the water, a thin foam line, wet sand, dry sand, then the meadow's lit edge */
function bank(): string {
  const layer = (inset: number, k: number, phase: number, fillCss: string, extra = '') =>
    `<path d="M${W} 0L${edge(inset, k, phase).join('L')}L${W} 1200Z" style="fill:${fillCss}" ${extra}/>`;
  const foam = (inset: number, k: number, phase: number, width: number, opacity: number) =>
    `<path d="M${edge(inset, k, phase).join('L')}" fill="none" style="stroke:var(--foam)" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round"/>`;
  // the far end of the beach, under the banner: it comes out from under the headland, narrow, and widens and
  // moves out toward us over APPROACH px; the wet sand and the foam come into view only lower down, where
  // they are near enough to see
  const ease = (t: number) => {
    const u = Math.min(1, Math.max(0, t));
    return u * u * (3 - 2 * u);
  };
  const ys = Array.from({ length: APPROACH / 6 + 1 }, (_, i) => i * 6);
  const band = (at: (y: number) => number) => ys.map((y) => `${f1(at(y))} ${y}`).join('L');
  const toward = (top: number, inset: number, k: number, phase: number, from: number, to: number) => (y: number) =>
    top + (inset + wiggle(y, k, phase) - top) * ease((y / APPROACH - from) / (to - from));
  const piece = (at: (y: number) => number, fillCss: string) =>
    `<path d="M${W} 0L${band(at)}L${W} ${APPROACH}Z" style="fill:${fillCss}"/>`;
  const approach =
    `<linearGradient id="foam-near" gradientUnits="userSpaceOnUse" x1="0" y1="${APPROACH * 0.55}" x2="0" y2="${APPROACH * 0.95}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>` +
    `<mask id="foam-mask"><rect width="${W}" height="${APPROACH}" fill="url(#foam-near)"/></mask>` +
    piece(toward(SHORE - 1, 12, 1.2, 0, 0.5, 1), 'color-mix(in srgb,var(--sand) 62%,var(--soil))') +
    `<path d="M${band(toward(SHORE - 1, 12.5, 1.2, 0, 0.5, 1))}" fill="none" style="stroke:var(--foam)" stroke-width="1.6" stroke-linecap="round" mask="url(#foam-mask)"/>` +
    piece(toward(SHORE - 1, 18, 1.5, 0.7, 0, 1), 'var(--sand)') +
    piece(toward(SHORE + 1.5, 54, 2.6, 3.4, 0, 1), 'var(--grassLit)') +
    piece(toward(SHORE + 3, 55.6, 2.6, 3.4, 0, 1), 'var(--grass)');
  return (
    `<svg class="bank" aria-hidden="true" focusable="false"><defs><pattern id="bank" width="${W}" height="1200" patternUnits="userSpaceOnUse">` +
    layer(12, 1.2, 0, 'color-mix(in srgb,var(--sand) 62%,var(--soil))') + // wet sand, darker
    foam(12.5, 1.2, 0, 1.6, 0.95) + // the wave's edge on the sand
    layer(18, 1.5, 0.7, 'var(--sand)') + // dry sand
    layer(54, 2.6, 3.4, 'var(--grassLit)', 'filter="url(#bank-paper)"') + // the meadow, a sheet of paper over the sand
    `<filter id="bank-paper" x="-50%" width="200%"><feDropShadow dx="0" dy="1" stdDeviation="1.4" flood-color="#0b1c37" flood-opacity=".28"/></filter>` +
    layer(55.6, 2.6, 3.4, 'var(--grass)') +
    `</pattern></defs>${approach}<rect y="${APPROACH}" width="${W}" height="100%" fill="url(#bank)"/></svg>`
  );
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
<div class="corner"><div class="search"><button type="button" class="search-open" aria-label="Search" aria-expanded="false" aria-controls="find" title="Search (/)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></g></svg></button><input id="find" type="search" placeholder="Search" aria-label="Search" autocomplete="off" enterkeyhint="search"><ul id="hits" hidden></ul></div><a class="gh" href="https://github.com/healtoletgo/phylomorph" aria-label="Source on GitHub" title="Source on GitHub"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg></a><button type="button" class="season" aria-label="Summer" title="Season"><svg class="i-spring" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-9"/><path d="M12 12c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5z"/><path d="M12 15c0-3-2.4-5.2-6-5.2 0 3 2.4 5.2 6 5.2z"/></g></svg><svg class="i-summer" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9.5" r="6"/><path d="M12 15.5V21M12 12l-2.2-2.2M12 13.2l2.6-2.6"/></g></svg><svg class="i-fall" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19C5 10.5 10 5 19 5c0 9-5.5 14-14 14z"/><path d="M5 19l8-8M9.5 14.5h3.4M12.4 11.6V8.4"/></g></svg><svg class="i-winter" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.6 4.4L12 6l2.4-1.6M9.6 19.6L12 18l2.4 1.6M4 10.6l2.6-.9-.6-2.7M20 13.4l-2.6.9.6 2.7M4 13.4l2.6.9-.6 2.7M20 10.6l-2.6-.9.6-2.7"/></g></svg></button><button type="button" class="hour" aria-label="Dawn" title="Dawn or dusk"><svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/></svg></button></div>
</header>`;
}

const vars = (i: 0 | 1) =>
  Object.entries(PALETTE)
    .map(([k, v]) => `--${k}:${v[i]}`)
    .join(';');
/** seconds the colours take to change from one hour to the other: the time the Sun takes to set (shore.css .sun) */
const HOUR_S = 1.8;
const PROPERTIES = `${[...Object.keys(PALETTE), 'nav-ink', 'glass', 'current']
  .map((k) => `@property --${k}{syntax:'<color>';inherits:true;initial-value:transparent}`)
  .join('')}@property --sun-glow{syntax:'<number>';inherits:true;initial-value:1}`;

/** the world's CSS: the palette at both hours, the banner, the water and the shore */
function css(): string {
  return `${PROPERTIES}
:root{${vars(0)};--sea-far:27%;--sea:27%;--banner:clamp(170px,21vw,250px);transition:${Object.keys(PALETTE)
    .map((k) => `--${k} ${HOUR_S}s ease`)
    .join(',')}}
@media(prefers-color-scheme:dark){:root:not([data-mode=light]){${vars(1)};color-scheme:dark}}
:root[data-mode=dark]{${vars(1)};color-scheme:dark}
${Object.entries(SEASON_COLOURS)
  .map(([season, colours]) => {
    const at = (i: 0 | 1) =>
      Object.entries(colours)
        .map(([k, v]) => `--${k}:${v[i]}`)
        .join(';');
    const s = `:root[data-season=${season}]`;
    return `${s}{${at(0)}}@media(prefers-color-scheme:dark){${s}:not([data-mode=light]){${at(1)}}}${s}[data-mode=dark]{${at(1)}}`;
  })
  .join('\n')}
@media(prefers-reduced-motion:reduce){:root{transition:none}}
${fs
  .readFileSync(new URL('shore.css', import.meta.url), 'utf8')
  .replace('WATER_TILE', waterTile())
  .replace('OCEAN_GRADIENT', `linear-gradient(${OCEAN.map(([at, m]) => `var(--${m}) ${at}px`).join(',')})`)
  .replaceAll('HOUR_S', `${HOUR_S}s`)
  .replaceAll('SUN_SHORE', String(SUN.shore))
  .replaceAll('SUN_R', String(SUN.r))
  .replaceAll('MOON_SHORE', String(MOON.shore))
  .replaceAll('MOON_Y', String(MOON.y))
  .replaceAll('MOON_R', String(MOON.r))}`;
}

/** the browser half of the world: Dawn and Dusk, Top, Contents and search */
function client(): string {
  const ts = fs.readFileSync(new URL('shore-client.ts', import.meta.url), 'utf8');
  return transformSync(ts, { loader: 'ts', format: 'iife' }).code;
}

/** read before the first paint, so the page never flashes the other hour */
const MODE_FIRST = `addEventListener('error',e=>{const n=document.getElementById('note');const t='Something on this page failed: '+(e.message||e.error||'unknown error')+'. The text still reads; please report it.';if(n){n.textContent=t;n.hidden=false}else console.error(t)});addEventListener('unhandledrejection',e=>{const n=document.getElementById('note');if(n){n.textContent='Something on this page failed: '+String(e.reason);n.hidden=false}});{const r=document.documentElement;r.classList.add('js');r.dataset.season='summer';try{const m=localStorage.getItem('phylomorph-mode');if(m==='light'||m==='dark')r.dataset.mode=m;const s=localStorage.getItem('phylomorph-season');if(${JSON.stringify(SEASONS)}.includes(s))r.dataset.season=s}catch(e){r.dataset.modeError=String(e)}}`;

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

/** the search field of a page outside the design document: Enter searches the document, at `design` */
export const searchTheDesign = (design: string) =>
  `{const f=document.getElementById('find');f.placeholder='Search the design';f.addEventListener('keydown',e=>{const q=f.value.trim();if(e.key==='Enter'&&q)location.href='${design}?q='+encodeURIComponent(q)})}`;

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
<button type="button" class="open-nav" aria-controls="contents" aria-expanded="false" aria-label="Contents"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
<main class="land" id="main" tabindex="-1">${bank()}<div class="band" aria-hidden="true"><div><span></span></div></div>${p.main}</main>
</div>
<div id="note" role="status" hidden></div>
<script>${client()}</script>
<script>${p.script}</script>
</body></html>
`;
}
