// The drawings of /forms/ (forms.ts). Most are one function, `compose`: a shape, with a matter on some part of it. The page
// draws with it here, and again in the browser when someone makes their own; so it uses nothing but what it is given.
import { svg } from './lib.ts';

interface Drawn {
  shapes: Record<string, { name: string; on: string; path: string; base: string }>;
  matters: Record<string, { name: string; fill: string; glows?: boolean; clear?: number }>;
  wheres: Record<string, { name: string; mask: string }>;
  whens: Record<string, { name: string }>;
}
const LINES =
  'M-5 30 18 36 30 22 48 30 70 18 105 26M18 36 24 60-5 82M24 60 46 66 48 30M46 66 60 88 57 105M46 66 72 56 70 18M72 56 92 66 105 58M92 66 84 90 60 88M30 22 33-5M70 18 74-5M24 60 30 86 26 105M30 86 60 88';
export const DRAWN: Drawn = {
  shapes: {
    rock: {
      name: 'Rock',
      on: 'on a rock',
      path: 'M10 82C10 62 16 46 32 36C44 26 66 26 78 42C88 54 92 68 91 82C70 88 30 88 10 82Z',
      base: '#6d6862',
    },
    trunk: {
      name: 'Birch',
      on: 'on a birch',
      path: 'M40 98C43 74 43 50 40 34L18 14 22 10 42 27 46 2H56L57 34 80 10 84 14 59 48C58 70 60 84 64 98Z',
      base: '#b9b2a4',
    },
    person: {
      name: 'Person',
      on: 'on a person',
      path: 'M50 6A10 11 0 1 1 49.9 6ZM45 27H55L56 33C66 34 70 42 71 54L80 70C92 74 94 86 84 90H16C6 86 8 74 20 70L29 54C30 42 34 34 44 33Z',
      base: '#8f6852',
    },
    mountain: {
      name: 'Mountain',
      on: 'on a mountain',
      path: 'M0 92 22 48 32 58 54 10 70 42 79 32 100 92Z',
      base: '#525c74',
    },
    moon: { name: 'Moon', on: 'on the moon', path: 'M50 12A38 38 0 1 1 49.9 12Z', base: '#a9a69c' },
    letter: {
      name: 'Word',
      on: 'on a word',
      path: 'M10 92 40 10H60L90 92H72L66 73H34L28 92ZM39 58H61L50 26Z',
      base: '#7d7468',
    },
    sky: {
      name: 'Sky',
      on: 'across the sky',
      path: 'M0 86C2 36 24 12 50 12S98 36 100 86Q50 98 0 86Z',
      base: '#3a4f8a',
    },
    swatch: { name: 'a piece of matter', on: '', path: 'M2 2H98V98H2Z', base: '#24345e' },
    cloud: {
      name: 'Cloud',
      on: 'in a cloud',
      path: 'M22 74A17 17 0 0 1 22 40A23 23 0 0 1 64 30A20 20 0 0 1 80 74Z',
      base: '#8d9bb4',
    },
  },
  matters: {
    gold: { name: 'Gold light', fill: '#ffc35c', glows: true },
    ember: { name: 'Ember', fill: '#ff6b3d', glows: true },
    snow: { name: 'Snow', fill: '#f3f7fc' },
    moss: { name: 'Moss', fill: '#7ba04b' },
    glass: { name: 'Glass', fill: '#a8e0f2', clear: 0.62 },
  },
  wheres: {
    lines: { name: 'along lines', mask: `<path d="${LINES}" fill="none" stroke="#fff" stroke-width="2.6"/>` },
    all: { name: 'everywhere', mask: '<rect x="-5" y="-5" width="110" height="110" fill="#fff"/>' },
    high: {
      name: 'above a height',
      mask: '<path d="M-5-5H105V46L88 51 76 44 62 54 48 45 34 55 20 46 8 52-5 46Z" fill="#fff"/>',
    },
    steep: {
      name: 'where it is steep',
      mask: '<path d="M-5-5H33L24 40 27 105H-5ZM105-5H68L76 40 73 105H105Z" fill="#fff"/>',
    },
    patches: {
      name: 'in patches',
      mask: '<g fill="#fff"><ellipse cx="28" cy="46" rx="11" ry="8"/><ellipse cx="54" cy="24" rx="9" ry="7"/><ellipse cx="66" cy="56" rx="14" ry="9"/><ellipse cx="38" cy="76" rx="13" ry="7"/><ellipse cx="82" cy="80" rx="9" ry="6"/><ellipse cx="50" cy="48" rx="4" ry="3"/><ellipse cx="14" cy="80" rx="6" ry="5"/></g>',
    },
    path: {
      name: 'along a path you draw',
      mask: '<path d="M48 105C30 84 72 74 50 54C32 38 62 26 50-5" fill="none" stroke="#fff" stroke-width="4"/>',
    },
  },
  whens: {
    always: { name: 'always' },
    breath: { name: 'with the breath' },
    touch: { name: 'at a touch' },
    score: { name: 'little by little, in a score' },
  },
};

/** One form: a shape, and on some part of it, at some times, a matter. `id` is its own on the page. */
export function compose(
  d: Drawn,
  shape: string,
  matter: string,
  where: string,
  when: string,
  id: string,
  place = '',
): string {
  const [s, m, w] = [d.shapes[shape], d.matters[matter], d.wheres[where]];
  if (!s || !m || !w) throw new Error(`The drawing has no ${!s ? shape : !m ? matter : where}.`);
  const on = `<g clip-path="url(#${id}c)"><g mask="url(#${id}m)"><rect x="-5" y="-5" width="110" height="110" fill="${m.fill}" opacity="${m.clear || 1}"/></g></g>`;
  const halo = m.glows ? `<g filter="url(#${id}b)" opacity=".95">${on}</g>` : '';
  const shade = m.glows ? '' : `<path d="${s.path}" fill="url(#${id}s)"/>`;
  return (
    `<svg viewBox="-6 -6 112 112" ${place} aria-hidden="true"><defs>` +
    `<clipPath id="${id}c"><path d="${s.path}" clip-rule="evenodd"/></clipPath>` +
    `<mask id="${id}m" maskUnits="userSpaceOnUse" x="-10" y="-10" width="120" height="120">${w.mask}</mask>` +
    `<filter id="${id}b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter>` +
    `<linearGradient id="${id}s"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#0a0c1c" stop-opacity=".5"/></linearGradient></defs>` +
    `<path d="${s.path}" fill="${s.base}" fill-rule="evenodd"/><path d="${s.path}" fill="url(#${id}s)" fill-rule="evenodd"/>` +
    `<g class="when-${when}">${halo}${on}${shade && `<g clip-path="url(#${id}c)">${shade}</g>`}</g></svg>`
  );
}
let made = 0;
export const drawn = (shape: string, matter = 'gold', where = 'lines', when = 'always', place = '') =>
  compose(DRAWN, shape, matter, where, when, `d${made++}`, place);
/** a shape with nothing on it */
export const bare = (shape: string, place = '') => drawn(shape, 'glass', 'none', 'always', place);
DRAWN.wheres['none'] = { name: 'nowhere', mask: '' };

/** dark cards in a row, each a drawing over its words */
export const cards = (list: [art: string, title: string, text?: string][], cls = '') =>
  `<div class="cards ${cls}">${list.map(([art, title, text]) => `<div class="card"><div class="night">${art}</div><p><b>${title}</b>${text ? `<br>${text}` : ''}</p></div>`).join('')}</div>`;

// ---- small signs of their own, 100 by 100
const sign = (inner: string) => `<svg viewBox="0 0 100 100" aria-hidden="true">${inner}</svg>`;
const eyeAt = (x: number, y: number, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-17 0Q0-15 17 0Q0 15-17 0Z" fill="#e8ecf6"/><circle r="6" fill="#141a2c"/></g>`;
const rays = (x: number, y: number, r: number) =>
  Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const p = (k: number) => `${(x + k * Math.cos(a)).toFixed(1)} ${(y + k * Math.sin(a)).toFixed(1)}`;
    return `M${p(r + 5)} ${p(r + 13)}`;
  }).join('');
export const SIGNS = {
  eye: sign(eyeAt(50, 50, 2.1)),
  sun: sign(
    `<circle cx="50" cy="50" r="20" fill="#ffb454"/><path d="${rays(50, 50, 20)}" stroke="#ffb454" stroke-width="3"/>`,
  ),
  daylight: sign(
    '<path d="M0 12 100 0V20L0 44Z M0 60 100 32V50L0 88Z" fill="#ffd79a" opacity=".55"/><path d="M0 96H100" stroke="#8fae6a" stroke-width="6"/>',
  ),
  score: sign(
    '<path d="M8 50H92" stroke="#cfd6ea" stroke-width="2"/><g fill="#ffc35c"><rect x="10" y="38" width="20" height="24" rx="4"/><rect x="36" y="38" width="9" height="24" rx="4"/><rect x="51" y="38" width="39" height="24" rx="4"/></g>',
  ),
  sound: sign(
    '<path d="M34 66C36 40 40 28 50 28S64 40 66 66ZM28 66H72V71H28Z" fill="#d9a441"/><circle cx="50" cy="77" r="5" fill="#d9a441"/><path d="M80 34Q92 50 80 66M20 34Q8 50 20 66" fill="none" stroke="#cfd6ea" stroke-width="3"/>',
  ),
  meadow: sign(
    Array.from({ length: 26 }, (_, i) => {
      const x = 4 + i * 3.7;
      const h = 34 + ((i * 37) % 30);
      return `<path d="M${x} 92Q${x + 1} ${92 - h * 0.6} ${x + 7 + (i % 4)} ${92 - h}" fill="none" stroke="${['#6b975a', '#8fb368', '#4f7a4a'][i % 3]}" stroke-width="2.6" stroke-linecap="round"/>`;
    }).join('') +
      '<g fill="#e88fb0"><circle cx="24" cy="44" r="4"/><circle cx="58" cy="36" r="4"/><circle cx="82" cy="50" r="4"/></g>',
  ),
  wave: sign(
    '<path d="M0 40Q12 28 25 40T50 40T75 40T100 40V100H0Z" fill="#3b6f9c"/><path d="M0 58Q12 48 25 58T50 58T75 58T100 58" fill="none" stroke="#a9d3ea" stroke-width="3"/>',
  ),
};

// ---- how one spot gets its colour, in four steps
const birchAt = (extra: string, matter = 'glass', where = 'none') =>
  `<svg viewBox="0 0 100 100" aria-hidden="true">${drawn('trunk', matter, where, 'always', 'width="100" height="100"')}${extra}</svg>`;
const SPOT = '<circle cx="50" cy="60" r="5" fill="none" stroke="#ffc35c" stroke-width="2.5"/>';
export const spot = cards(
  [
    [
      birchAt(`${SPOT}<path d="M45 60H18M25 54 17 60 25 66" fill="none" stroke="#ffc35c" stroke-width="2.5"/>`),
      '1. Shape',
      'What is here? “A birch trunk, facing left, 2 m up.”',
    ],
    [
      sign(
        '<circle cx="50" cy="50" r="42" fill="#e9e4d8"/><path d="M22 30H52M60 38H82M18 52H38M46 60H80M30 74H58" stroke="#2f2a28" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="42" fill="none" stroke="#ffc35c" stroke-width="3"/>',
      ),
      '2. Matter',
      'What is it like at that spot? “White and rough, with a dark mark.”',
    ],
    [
      sign(
        `<circle cx="20" cy="22" r="11" fill="#ffb454"/><path d="M30 30 62 62M38 22 74 52M22 38 52 74" stroke="#ffd79a" stroke-width="2.5"/><path d="M42 88Q50 44 92 40V92Z" fill="#e9e4d8"/><path d="M70 91Q72 60 92 40V92Z" fill="#3c3a4e"/>`,
      ),
      '3. Light',
      'What falls on it now? “Low evening sun, half shaded.”',
    ],
    [
      sign('<rect x="18" y="18" width="64" height="64" rx="6" fill="#d8a878"/>'),
      '4. The colour you see',
      'All three together, through the air between.',
    ],
  ],
  'four',
);
/** the Eye, the spot it looks at, and the light on it */
export const looking = svg(
  880,
  250,
  'The Eye looks along a line at one spot on a birch trunk. Light comes to the same spot from the sun.',
  `<rect width="880" height="250" rx="10" fill="#1a2138"/><path d="M0 214Q300 186 560 206T880 198V240Q880 250 870 250H10Q0 250 0 240Z" fill="#33472f"/>${eyeAt(90, 128, 1.7)}<text x="90" y="182" text-anchor="middle" fill="#fff" style="font-size:19px;font-weight:700">you</text><path d="M126 128H606" stroke="#cfd6ea" stroke-width="2" stroke-dasharray="7 6"/><circle cx="800" cy="50" r="22" fill="#ffb454"/><path d="M782 62 632 122" stroke="#ffb454" stroke-width="3"/>${drawn('trunk', 'glass', 'none', 'always', 'x="512" y="16" width="205" height="205"')}<circle cx="616" cy="128" r="9" fill="none" stroke="#ffc35c" stroke-width="3"/><text x="366" y="112" text-anchor="middle" fill="#fff" style="font-size:18px">one line of sight, one spot</text>`,
  'inset',
);

// ---- outline or surface
export const border = `<div class="cards two"><div class="card"><div class="night">${sign('<path d="M30 100 28 88 34 80 27 70 35 60 28 48 36 38 29 26 34 14 31 0H72L68 12 75 24 67 36 74 48 66 58 73 70 67 82 72 100Z" fill="#8a6a50"/>')}</div><p><b>It changes the outline: shape</b><br>The ridges of old bark, up close.</p></div><div class="card"><div class="night">${sign('<rect x="30" width="42" height="100" fill="#8a6a50"/><path d="M38 0V26M38 40V84M48 10V58M48 72V100M58 0V34M58 48V90M66 20V70" stroke="#4b3626" stroke-width="4"/>')}</div><p><b>It only changes how the surface looks: matter</b><br>The same bark, from further off.</p></div></div>`;

// ---- what depends on what, and how often it has to be worked out
export const often = (() => {
  const rows: [string, string, number][] = [
    ['When you write', 'the shape of a hill', 1],
    ['With the date', 'the colour of a leaf', 3],
    ['With the hour', 'where the shadows lie', 7],
    ['With the breath', 'the glow of a line', 24],
    ['With the wind', 'how a blade leans', 60],
  ];
  return svg(
    440,
    330,
    'Five rows. What depends only on what you write is worked out once, what depends on the date a few times, on the hour some more, and on breath or wind all the time.',
    rows
      .map(([when, what, n], i) => {
        const y = 14 + i * 63;
        const ticks = Array.from({ length: n }, (_, k) => `M${6 + (k * 428) / Math.max(n, 1.0001)} ${y + 28}v16`).join(
          '',
        );
        return `<text x="4" y="${y + 14}" fill="currentColor" font-weight="700" style="font-size:16px">${when}</text><text x="436" y="${y + 14}" text-anchor="end" fill="currentColor" style="font-size:15px">${what}</text><path d="M4 ${y + 44}H436" stroke="currentColor" opacity=".35"/><path d="${ticks}" stroke="var(--good)" stroke-width="4"/>`;
      })
      .join(''),
    'narrow',
  );
})();

// ---- today's tangle, and the one place that would replace it
export const tangle = (forms: string[], properties: [string, string][]) => {
  const yF = (i: number) => 34 + (i * 400) / (forms.length - 1);
  const yP = (i: number) => 34 + (i * 400) / (properties.length - 1);
  const words = (left: string[], right: string[]) =>
    left
      .map(
        (f, i) =>
          `<text x="112" y="${yF(i) + 5}" text-anchor="end" fill="currentColor" style="font-size:14px">${f}</text>`,
      )
      .join('') +
    right
      .map((p, i) => `<text x="330" y="${yP(i) + 5}" fill="currentColor" style="font-size:14px">${p}</text>`)
      .join('');
  const names = properties.map(([p]) => p);
  const now = properties.flatMap(([, marks], j) =>
    [...marks].flatMap((m, i) =>
      m === 'y' || m === 'p'
        ? [
            `<path d="M118 ${yF(i)}C200 ${yF(i)} 240 ${yP(j)} 324 ${yP(j)}" fill="none" stroke="var(--warn)" stroke-width="1.6" opacity="${m === 'y' ? 0.85 : 0.4}"/>`,
          ]
        : [],
    ),
  );
  const then =
    forms
      .map(
        (_, i) =>
          `<path d="M118 ${yF(i)}C160 ${yF(i)} 160 234 188 234" fill="none" stroke="var(--good)" stroke-width="1.8"/>`,
      )
      .join('') +
    names
      .map(
        (_, j) =>
          `<path d="M254 234C290 234 284 ${yP(j)} 324 ${yP(j)}" fill="none" stroke="var(--good)" stroke-width="1.8"/>`,
      )
      .join('') +
    '<circle cx="221" cy="234" r="38" fill="var(--bg)" stroke="var(--good)" stroke-width="3"/><text x="221" y="231" text-anchor="middle" fill="currentColor" font-weight="700" style="font-size:14px">where on</text><text x="221" y="248" text-anchor="middle" fill="currentColor" font-weight="700" style="font-size:14px">itself?</text>';
  return `<div class="sides"><figure>${svg(440, 460, `Forms on the left joined to properties on the right by ${now.length} separate lines.`, words(forms, names) + now.join(''))}<figcaption><b>Today: ${now.length} links, most of them made by hand.</b> The faint ones work only partly. Where there is no line, someone would have to write it.</figcaption></figure><figure>${svg(440, 460, 'The same forms and properties, all joined through one question in the middle: where on itself?', words(forms, names) + then)}<figcaption><b>Proposed: every form answers one question,</b> and every property asks it. A new form gets all the properties, and a new property reaches all the forms. The pairs that make no sense are refused, and say why.</figcaption></figure></div>`;
};

// ---- today's forms, gathered by how their shape is made
const MAKERS: [name: string, colour: string, from: string[], art: string][] = [
  ['A surface that lies', '#7fa36b', ['Ground', 'Range, pin', 'Coast', 'River, whitewater', 'Ocean'], 'mountain'],
  ['Strands and leaves', '#a5c46a', ['Plant: seven kinds', 'Grass', 'Flower', 'Menu'], 'trunk'],
  ['A body with joints', '#d39a78', ['Person'], 'person'],
  ['A rounded thing', '#b3a99b', ['Rock', 'Mushroom', 'Seed', 'Sun, moon, stars'], 'rock'],
  ['Letters', '#d8c48c', ['Words'], 'letter'],
  ['The dome of the sky', '#7f97d6', ['Sky', 'Weather'], 'sky'],
  ['Air you can see', '#a9bfd8', ['Clouds, mist, aurora'], 'cloud'],
];
export const gathered = (() => {
  const total = MAKERS.reduce((n, [, , from]) => n + from.length, 0);
  const row = 32;
  const high = total * row + 20;
  let k = 0;
  const parts = MAKERS.map(([name, colour, from, art], i) => {
    const y = 10 + ((i + 0.5) * (high - 20)) / MAKERS.length;
    const lines = from.map((f) => {
      const at = 10 + (k++ + 0.5) * row;
      return `<path d="M232 ${at}C400 ${at} 420 ${y} 560 ${y}" fill="none" stroke="${colour}" stroke-width="9" opacity=".6"/><text x="222" y="${at + 6}" text-anchor="end" fill="currentColor" style="font-size:17px">${f}</text>`;
    });
    return `${lines.join('')}<rect x="556" y="${y - 31}" width="62" height="62" rx="8" fill="#1a2138"/>${bare(art, `x="560" y="${y - 27}" width="54" height="54"`)}<text x="634" y="${y + 6}" fill="currentColor" font-weight="700" style="font-size:18px">${name}</text>`;
  });
  return svg(
    860,
    high,
    `Today’s forms on the left flow into seven ways of making a shape on the right: ${MAKERS.map(([n]) => n.toLowerCase()).join(', ')}.`,
    parts.join(''),
    'inset',
  );
})();

// ---- the plan
export const gate = svg(
  880,
  300,
  'The trial leads to a question: as beautiful, and as fast on the phone? Yes leads to moving the forms over. No leads back to the trial once, with a better idea. If that fails too, stop. Nothing has been moved.',
  `<g fill="var(--bg)" stroke="currentColor" stroke-width="2"><rect x="10" y="70" width="210" height="96" rx="10"/><path d="M430 30 590 118 430 206 270 118Z"/><rect x="660" y="70" width="210" height="96" rx="10" stroke="var(--good)" stroke-width="3"/></g>
<g fill="currentColor" text-anchor="middle" style="font-size:18px"><text x="115" y="112" font-weight="700">The trial</text><text x="115" y="138">beside the live version</text><text x="430" y="100" font-weight="700">As beautiful?</text><text x="430" y="126" font-weight="700">As fast, on</text><text x="430" y="150" font-weight="700">the phone?</text><text x="765" y="112" font-weight="700">Move the forms over</text><text x="765" y="138">one family at a time</text><text x="624" y="104" font-weight="700" fill="var(--good)">yes</text><text x="452" y="232" font-weight="700" fill="var(--warn)">no</text><text x="370" y="286">Change the idea and try once more. If that fails too, stop: nothing has been moved.</text></g>
<g fill="none" stroke="currentColor" stroke-width="2"><path d="M222 118H266" marker-end="url(#ARR)"/><path d="M592 118H656" stroke="var(--good)" marker-end="url(#ARR)"/><path d="M430 208V254H115V172" stroke="var(--warn)" marker-end="url(#ARR)"/></g>`,
  'inset',
);
export const shrink = (() => {
  const old = [46, 43, 42, 36, 29, 22, 15, 9, 4, 0];
  const fresh = [0, 0, 2, 6, 11, 16, 21, 26, 30, 32];
  const x = (i: number) => 50 + i * 38;
  const y = (v: number) => 210 - v * 4.4;
  const stairs = (list: number[]) => list.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}H${x(i + 1)}`).join('');
  return svg(
    440,
    262,
    'A sketch: the old code steps down from about forty-six thousand lines to nothing, while the new rises to about thirty-two thousand.',
    `<path d="M50 ${y(0)}H430" stroke="currentColor" opacity=".5"/><path d="${stairs(old)}V${y(0)}H50Z" fill="var(--warn)" opacity=".28"/><path d="${stairs(old)}" fill="none" stroke="var(--warn)" stroke-width="3"/><path d="${stairs(fresh)}V${y(0)}H50Z" fill="var(--good)" opacity=".35"/><path d="${stairs(fresh)}" fill="none" stroke="var(--good)" stroke-width="3"/><g fill="currentColor" style="font-size:15px"><text x="42" y="${y(46) + 5}" text-anchor="end">46k</text><text x="42" y="${y(32) + 5}" text-anchor="end">32k</text><text x="70" y="110" font-weight="700">old code</text><text x="385" y="${y(32) - 10}" font-weight="700">new</text><text x="88" y="234" text-anchor="middle">first steps</text><text x="145" y="252" text-anchor="middle">trial</text><text x="262" y="234" text-anchor="middle">light, plants, land, sky…</text><text x="411" y="252" text-anchor="middle">done</text></g>`,
    'narrow',
  );
})();

// ---- make your own: the same drawing, in the browser
const choice = (group: string, title: string, list: Record<string, { name: string }>, first: string) =>
  `<fieldset><legend>${title}</legend>${Object.entries(list)
    .filter(([k]) => k !== 'none' && k !== 'swatch')
    .map(
      ([k, { name }]) =>
        `<label><input type="radio" name="${group}" value="${k}"${k === first ? ' checked' : ''}><span>${name}</span></label>`,
    )
    .join('')}</fieldset>`;
export const mixer = `<form class="mixer" id="mixer"><div class="night" id="mixed">${drawn('mountain', 'gold', 'lines', 'breath')}</div><div class="choices">${choice('shape', 'What shape?', DRAWN.shapes, 'mountain')}${choice('matter', 'Of what?', DRAWN.matters, 'gold')}${choice('where', 'Where on it?', DRAWN.wheres, 'lines')}${choice('when', 'When?', DRAWN.whens, 'breath')}</div><p class="said" id="mixed-said" aria-live="polite">Gold light, along lines, with the breath, on a mountain.</p></form>`;
export const MIXER = `{const d=${JSON.stringify(DRAWN)};const compose=${compose.toString()};const f=document.getElementById('mixer');
f.addEventListener('submit',e=>e.preventDefault());f.addEventListener('change',()=>{const v=new FormData(f),g=k=>String(v.get(k));
document.getElementById('mixed').innerHTML=compose(d,g('shape'),g('matter'),g('where'),g('when'),'mix');
document.getElementById('mixed-said').textContent=d.matters[g('matter')].name+', '+d.wheres[g('where')].name+', '+d.whens[g('when')].name+', '+d.shapes[g('shape')].on+'.'})}`;
