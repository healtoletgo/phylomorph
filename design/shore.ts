// The Living Shore: the one place the site's look is described (meta/design/shore.md).
// A painted coast at the top, which scrolls away; below it a quiet sea that holds the navigation, and paper to read
// on. The home page, the vision and the design document all render through `shell()`.
//
// The paintings are docs/phylomorph/img/shore/, one for each season and hour, made by meta/design/shore-art/. They
// share one frame (FRAME), so the tree, the coast and the horizon stay where they are when the season changes.

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { STYLE as LOGO_STYLE, logo } from './logo.ts';
import type { Frame } from './shore-turn.ts';

// ---------------------------------------------------------------------------------------------
// Palette: every colour at dawn (the light scheme) and at dusk (the dark one)

type Hex = `#${string}`;
export const PALETTE = {
  paper: ['#FAF3E3', '#20251F'],
  sky: ['#7FA8DE', '#050E22'], // what an over-drag at the top shows
  ink: ['#23251F', '#E9E6DC'],
  ink2: ['#565749', '#B8B7AB'],
  heading: ['#171C19', '#F6F2E8'],
  link: ['#17605D', '#91D5CD'],
  visited: ['#5A4A78', '#C3B4E6'],
  rule: ['#A39B86', '#6B716A'],
  codePaper: ['#20302F', '#10171A'],
  codeInk: ['#F1E9D6', '#EFE8D8'],
  good: ['#2C6B4F', '#93CFA9'],
  warn: ['#9A3D1B', '#F2A681'],
  // callouts: the rule and label of each role; its tint is a little of it in the paper (style.css)
  example: ['#2B6F61', '#86CBB9'],
  information: ['#36648A', '#97BFE0'],
  important: ['#85590A', '#E6C06E'],
  // the masthead, on the sky
  brand: ['#15211F', '#FBF5E6'],
  brandLeaf: ['#2F6A1A', '#C9DDA0'],
  // the navigation, on the sea
  sea: ['#0E3A4F', '#0B1829'],
  navInk: ['#F5F3EA', '#E6EAF0'],
  // attention: the current place, and the keyboard's focus (on light paper gold is too faint, so there it is teal)
  current: ['#FFD477', '#FFD477'],
  focus: ['#17605D', '#FFD477'],
} satisfies Record<string, [Hex, Hex]>;
type Material = keyof typeof PALETTE;

/** the seasons, in the order the corner button steps through them; PALETTE is summer's */
export const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
/** what each season changes from summer, [dawn, dusk]: the paper, and never what is written on it */
const SEASON_COLOURS: Record<Season, Partial<Record<Material, [Hex, Hex]>>> = {
  spring: { paper: ['#F5F5E9', '#192623'] },
  summer: {},
  fall: { paper: ['#FAEFDC', '#29221F'], sky: ['#8FA9C6', '#050E22'] },
  winter: { paper: ['#F2F5F6', '#192333'], sky: ['#9FB6D8', '#050E22'] },
};
const HOURS = ['dawn', 'dusk'] as const;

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
  ['ink', 'paper', 7],
  ['heading', 'paper', 7],
  ['ink2', 'paper', 4.5],
  ['link', 'paper', 4.5],
  ['visited', 'paper', 4.5],
  ['warn', 'paper', 4.5],
  ['good', 'paper', 4.5],
  ['example', 'paper', 4.5],
  ['information', 'paper', 4.5],
  ['important', 'paper', 4.5],
  ['focus', 'paper', 3],
  ['codeInk', 'codePaper', 7],
  ['navInk', 'sea', 7],
  ['current', 'sea', 7],
];
export function checkContrast(): string[] {
  const problems: string[] = [];
  for (const season of SEASONS)
    for (const [fg, bg, min] of READING)
      for (const [i, hour] of HOURS.entries()) {
        const own = SEASON_COLOURS[season];
        const at = (m: Material) => (own[m] ?? PALETTE[m])[i] as string;
        const r = contrast(at(fg), at(bg));
        if (r < min)
          problems.push(
            `design/shore.ts: ${fg} (${at(fg)}) on ${bg} (${at(bg)}) in ${season} at ${hour} has contrast ` +
              `${r.toFixed(2)}, below ${min}. Change one of them in PALETTE or SEASON_COLOURS until it passes.`,
          );
      }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// The paintings

/** the frame every painting shares, in its own pixels: where the coast and the horizon are, and how much there is */
const FRAME: Frame = {
  width: 3972,
  height: 683,
  coast: 1051,
  horizon: 563,
  crest: 560, // the meadow's top under the Sun, in the paintings with no sea
  sun: [899, 565, 37],
  inlandSun: [899, 535, 37],
  moon: [894, 338, 40],
};
/** each season and hour twice: with the sea, and inland, for a screen too narrow to have the sea beside the paper */
const PAINTINGS = SEASONS.flatMap((s) => HOURS.flatMap((h) => [`${s}-${h}.webp`, `${s}-${h}-inland.webp`]));
const ART = [...PAINTINGS, ...HOURS.flatMap((h) => [`sea-${h}.webp`, `shore-${h}.webp`])];
const artFile = (f: string) => new URL(`../docs/phylomorph/img/shore/${f}`, import.meta.url);

/** puts the paintings in a folder of their own, for a page published away from the site */
export function copyShore(folder: string) {
  fs.mkdirSync(folder, { recursive: true });
  for (const f of ART) fs.copyFileSync(artFile(f), `${folder}/${f}`);
}

// ---------------------------------------------------------------------------------------------
// The page shell

function banner(homeHref: string, homeLabel: string, art: string): string {
  return `<header class="banner" id="top" data-art="${art}">
<div class="art" aria-hidden="true"></div>
<a class="brand" href="${homeHref}" aria-label="${homeLabel}">${logo('s')}</a>
<div class="corner"><div class="search"><button type="button" class="search-open" aria-label="Search" aria-expanded="false" aria-controls="find" title="Search (/)"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></g></svg></button><input id="find" type="search" placeholder="Search" aria-label="Search" autocomplete="off" enterkeyhint="search"><ul id="hits" hidden></ul></div><a class="gh" href="https://github.com/healtoletgo/phylomorph" aria-label="Source on GitHub" title="Source on GitHub"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg></a><button type="button" class="season" aria-label="Summer" title="Season"><svg class="i-spring" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-9"/><path d="M12 12c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5z"/><path d="M12 15c0-3-2.4-5.2-6-5.2 0 3 2.4 5.2 6 5.2z"/></g></svg><svg class="i-summer" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9.5" r="6"/><path d="M12 15.5V21M12 12l-2.2-2.2M12 13.2l2.6-2.6"/></g></svg><svg class="i-fall" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19C5 10.5 10 5 19 5c0 9-5.5 14-14 14z"/><path d="M5 19l8-8M9.5 14.5h3.4M12.4 11.6V8.4"/></g></svg><svg class="i-winter" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.6 4.4L12 6l2.4-1.6M9.6 19.6L12 18l2.4 1.6M4 10.6l2.6-.9-.6-2.7M20 13.4l-2.6.9.6 2.7M4 13.4l2.6.9-.6 2.7M20 10.6l-2.6-.9.6-2.7"/></g></svg></button><button type="button" class="hour" aria-label="Dawn" title="Dawn or dusk"><svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/></svg></button></div>
</header>`;
}

/** every colour is known to the browser as a colour, so it can move from one to the next */
const COLOURS = `${Object.entries(PALETTE)
  .map(([k, v]) => `@property --${k}{syntax:"<color>";inherits:true;initial-value:${v[0]}}`)
  .join('')}@property --night{syntax:"<number>";inherits:true;initial-value:0}`;
/**
 * a change of season or hour (shore-client.ts sets .turning and --turn): the paper, the sea and the sky move with the
 * painting's light. The inks cross in a moment at the middle, when the paper is between the two and takes either
 */
const GROUNDS = ['paper', 'sky', 'sea', 'codePaper', 'rule'];
const TURNING = `:root.turning{transition:${[...GROUNDS, 'night'].map((k) => `--${k} var(--turn) cubic-bezier(.4,.05,.6,.95)`).join()},${Object.keys(
  PALETTE,
)
  .filter((k) => !GROUNDS.includes(k))
  .map((k) => `--${k} .2s linear calc(var(--turn)/2 - .1s)`)
  .join()}}`;

/** the look's CSS: the palette and the painting at each season and hour, then shore.css */
function css(art: string): string {
  const colours = (own: Partial<Record<Material, [Hex, Hex]>>, i: 0 | 1) =>
    Object.entries(own)
      .map(([k, v]) => `--${k}:${v[i]};`)
      .join('');
  const night = (i: 0 | 1) => `--night:${i};--water:var(--water-${HOURS[i]})`;
  /** one rule for each hour: dusk when the button says so, or when the system does and the button has said nothing */
  const hours = (root: string, at: (i: 0 | 1) => string) =>
    `${root}{${at(0)}}@media(prefers-color-scheme:dark){${root}:not([data-mode=light]){${at(1)}}}${root}[data-mode=dark]{${at(1)}}`;
  return `${COLOURS}${TURNING}:root{${HOURS.map((h) => `--water-${h}:url(${art}sea-${h}.webp);--foam-${h}:url(${art}shore-${h}.webp)`).join(';')}}${hours(':root', (i) => `${colours(PALETTE, i)}${night(i)};color-scheme:${i ? 'dark' : 'light'}`)}
${SEASONS.map((s) => hours(`:root[data-season=${s}]`, (i) => `${colours(SEASON_COLOURS[s], i)}--art:url(${art}${s}-${HOURS[i]}.webp);--inland:url(${art}${s}-${HOURS[i]}-inland.webp)`)).join('\n')}
${fs
  .readFileSync(new URL('shore.css', import.meta.url), 'utf8')
  .replaceAll('FRAME_COAST', String(FRAME.coast))
  .replaceAll('FRAME_LAND', String(FRAME.width - FRAME.coast))
  .replaceAll('FRAME_HEIGHT', String(FRAME.height))
  .replaceAll('FRAME_SEA', String(FRAME.height - FRAME.horizon))}`;
}

/** the browser half: the hour, the season, Contents, search and where you are */
function client(): string {
  const built = buildSync({
    entryPoints: [fileURLToPath(new URL('shore-client.ts', import.meta.url))],
    bundle: true,
    write: false,
    format: 'iife',
    define: { FRAME: JSON.stringify(FRAME) },
  });
  return (built.outputFiles[0] as { text: string }).text;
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
  /** the folder of the paintings, as this page reaches it, ending in / */
  art: string;
  /** how much of the first screen the landscape takes: most on the home page, least where people come to read */
  landscape: 'tall' | 'middle' | 'low';
  /** the navigation's own lists, set on the water above the Top control */
  nav: string;
  /** the reading surface */
  main: string;
  /** extra CSS for this page's content */
  style: string;
  /** this page's own script, run after the shell's */
  script: string;
};

// one book serif, whose drawing changes with its size, and its sans
const FONTS =
  'https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@400..700&family=Source+Serif+4:ital,opsz,wght@0,8..60,400..700;1,8..60,400..700&display=swap';

/** the search field of a page outside the design document: Enter searches the document, at `design` */
export const searchTheDesign = (design: string) =>
  `{const f=document.getElementById('find');f.placeholder='Search the design';f.addEventListener('keydown',e=>{const q=f.value.trim();if(e.key==='Enter'&&q)location.href='${design}?q='+encodeURIComponent(q)})}`;

export function shell(p: Shell): string {
  const problems = checkContrast();
  if (problems.length) throw new Error(`The site's colours fail their contrast check:\n${problems.join('\n')}`);
  const missing = ART.filter((f) => !fs.existsSync(artFile(f)));
  if (missing.length)
    throw new Error(`docs/phylomorph/img/shore/ lacks ${missing.join(', ')}. See meta/design/shore-art/.`);
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${p.title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="${p.description}">
${p.head}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<style>${css(p.art)}${LOGO_STYLE}${p.style}</style>
<script>${MODE_FIRST}</script></head><body data-landscape="${p.landscape}">
<a class="skip" href="#main">Skip to the text</a>
<div class="sea" aria-hidden="true"><i class="dawn"></i><i class="dusk"></i></div>
${banner(...p.home, p.art)}
<div class="shore">
<nav class="sea-nav" id="contents" aria-label="Contents">
${p.nav}
<div class="tools"><button type="button" class="to-top"><span aria-hidden="true">↑</span> Top</button></div>
</nav>
<button type="button" class="open-nav" aria-controls="contents" aria-expanded="false" aria-label="Contents"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
<main class="land" id="main" tabindex="-1"><div class="band" aria-hidden="true"><div><span></span></div></div>${p.main}</main>
</div>
<div id="note" role="status" hidden></div>
<script>${client()}</script>
<script>${p.script}</script>
</body></html>
`;
}
