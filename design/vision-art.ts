// The drawings of the vision page (vision.ts), one for each thing that is quicker to see than to read. Each is 440 wide
// and has large words, so that a phone shows it whole; they use the page's own colours, by day and by night.
import { svg } from './lib.ts';

const SUN = '#f0934f';
const say = (x: number, y: number, words: string, o = '') =>
  `<text x="${x}" y="${y}" fill="currentColor" style="font-size:15px" ${o}>${words}</text>`;
const mid = (x: number, y: number, words: string, o = '') => say(x, y, words, `text-anchor="middle" ${o}`);
const BOLD = 'font-weight="700"';
const QUOTE = 'font-style="italic"';
const line = (d: string, o = '') => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" ${o}/>`;
const arrow = (d: string) => line(d, 'marker-end="url(#ARR)"');
const at = (x: number, y: number, s: number, inner: string, o = '') =>
  `<g transform="translate(${x} ${y}) scale(${s})" ${o}>${inner}</g>`;

/** things drawn about their foot, at 0 0 */
const birch =
  '<path d="M0 0C2-26 4-44 12-74" fill="none" stroke="currentColor" stroke-width="5"/><path d="M3-22 20-38M7-44-10-60" stroke="currentColor" stroke-width="2.5" fill="none"/>' +
  [
    [14, -82, 19],
    [-10, -68, 14],
    [28, -58, 15],
    [8, -62, 16],
  ]
    .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--good)"/>`)
    .join('');
const hills = '<path d="M-60 0-26-40-12-26 8-56 34-22 46-32 74 0Z" fill="currentColor" opacity=".45"/>';
const sun = `<circle r="13" fill="${SUN}"/>`;
const river = '<path d="M-46 0Q-10-9 0-18Q8-26-4-34L6-34Q24-24 18-14Q12-4 46 0Z" fill="var(--violet)" opacity=".75"/>';
const eye =
  '<path d="M-17 0Q0-15 17 0Q0 15-17 0Z" fill="var(--bg)" stroke="currentColor" stroke-width="2"/><circle r="6" fill="currentColor"/>';

const frame = (i: number, wide: number, inner: string) =>
  `<g transform="translate(${i * (wide + 10)} 0)"><rect x="1" y="1" width="${wide - 2}" height="120" rx="8" fill="var(--dusk)"/><path d="M1 98Q${wide / 2} 90 ${wide - 1} 98V113Q${wide - 1} 121 ${wide - 9} 121H9Q1 121 1 113Z" fill="var(--good)" opacity=".35"/>${inner}</g>`;

/** at the top: what it is like */
export const moment = svg(
  440,
  172,
  'Three pictures. You ask for a birch by the river. It appears, and you look at it for a while. A voice answers with the words: we swam here.',
  frame(0, 140, mid(70, 52, '“A birch', QUOTE) + mid(70, 72, 'by the river”', QUOTE)) +
    frame(1, 140, at(40, 96, 0.6, hills) + at(92, 116, 0.9, river) + at(34, 104, 0.95, birch) + at(118, 24, 0.8, sun)) +
    frame(
      2,
      140,
      at(40, 96, 0.6, hills) +
        at(92, 116, 0.9, river) +
        at(34, 104, 0.95, birch) +
        at(118, 24, 0.8, sun) +
        mid(105, 62, 'we swam', QUOTE) +
        mid(105, 79, 'here', QUOTE),
    ) +
    mid(70, 143, 'You ask,') +
    mid(70, 161, 'in a few words') +
    mid(220, 143, 'It is there, and') +
    mid(220, 161, 'you look a while') +
    mid(370, 143, 'A voice in') +
    mid(370, 161, 'your mind answers'),
);

/** 1: one space around the Eye, with what comes from the world and what comes from the mind */
export const around = svg(
  440,
  330,
  'One round space with the Eye at its centre. On one side is what comes from the world: hills, the sun, a birch and a river. On the other is what comes from your mind: words, a bell and a glimmer. Your hands are below.',
  '<circle cx="220" cy="165" r="162" fill="var(--dusk)" stroke="currentColor" stroke-width="1.4"/>' +
    at(220, 162, 1.25, eye) +
    mid(220, 198, 'you', BOLD) +
    mid(156, 70, 'from the world', BOLD) +
    mid(284, 70, 'from your mind', BOLD) +
    at(128, 136, 0.8, hills) +
    at(174, 102, 1, sun) +
    at(94, 226, 0.85, birch) +
    at(150, 246, 0.9, river) +
    mid(300, 116, '“we swam here”', QUOTE) +
    at(
      338,
      166,
      1.5,
      `<path d="M-11 6Q-8 2-8-5Q-7-14 0-14Q7-14 8-5Q8 2 11 6Z" fill="${SUN}"/><circle cy="9" r="3" fill="${SUN}"/>`,
    ) +
    at(
      286,
      218,
      1,
      `<path d="M0-16Q2-2 16 0Q2 2 0 16Q-2 2-16 0Q-2-2 0-16Z" fill="var(--violet)"/><circle cx="20" cy="-14" r="3" fill="var(--violet)"/><circle cx="-18" cy="13" r="2.4" fill="var(--violet)"/>`,
    ) +
    [-1, 1]
      .map((side) =>
        at(
          220 + side * 30,
          288,
          1.25,
          `<path transform="scale(${side} 1)" d="M-7 4V-12M-2 2V-19M3 2V-20M8 4V-15M13 12 18-3" stroke="currentColor" stroke-width="4.4" stroke-linecap="round"/><path transform="scale(${side} 1)" d="M-9 2H10L13 12Q8 18 1 18Q-9 16-9 2Z" fill="currentColor"/>`,
        ),
      )
      .join(''),
);

/** 2: many conversations in one scene, and one conversation in many scenes */
export const between = svg(
  440,
  178,
  'Two scenes, the estuary and a desert at night. Two conversations happen in the estuary. A third begins there and moves to the desert.',
  '<rect x="1" y="1" width="438" height="82" rx="8" fill="var(--good)" fill-opacity=".25"/><rect x="1" y="95" width="438" height="82" rx="8" fill="var(--dusk)"/>' +
    say(12, 22, 'The estuary', BOLD) +
    say(12, 116, 'A desert at night', BOLD) +
    ['M20 50H112', 'M146 50H238', 'M272 50H318C346 50 326 142 356 142H420']
      .map(
        (d) =>
          `<path d="${d}" fill="none" stroke="var(--violet)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
      )
      .join('') +
    mid(66, 73, 'Monday') +
    mid(192, 73, 'Tuesday') +
    say(264, 73, 'Today') +
    say(218, 164, 'and on into the night'),
);

const bits = [
  [64, 30, 6],
  [80, 44, 5],
  [50, 48, 5],
  [92, 60, 4],
  [66, 62, 6],
  [38, 66, 4],
  [78, 74, 4],
  [54, 78, 4],
];
/** 3: the sun becomes a sentence */
export const becoming = svg(
  440,
  172,
  'Three pictures. The sun stands over the hills. It comes apart into pieces of its own colour. The pieces have become the words: stay a while.',
  frame(0, 140, at(66, 97, 0.8, hills) + at(70, 34, 1.3, sun)) +
    frame(
      1,
      140,
      at(66, 97, 0.8, hills) +
        bits.map(([x, y, r]) => `<circle cx="${x}" cy="${(y ?? 0) - 6}" r="${r}" fill="${SUN}"/>`).join(''),
    ) +
    frame(
      2,
      140,
      at(66, 97, 0.8, hills) +
        `<text x="70" y="48" text-anchor="middle" fill="${SUN}" style="font-size:21px" font-weight="700" font-style="italic">stay a while</text>`,
    ) +
    mid(70, 143, 'The sun') +
    mid(220, 143, 'comes apart, still') +
    mid(220, 161, 'in its own colours,') +
    mid(370, 143, 'and is a sentence'),
);

/** 4: what was said, and what was worked out around it */
export const settled = svg(
  440,
  268,
  'A birch leans over a river. You said only: a birch by the river. Its lean, the light in its leaves, its roots in the bank, the shade on the grass and its reflection were worked out.',
  '<path d="M0 186Q90 176 172 188Q196 194 206 214L440 214V268H0Z" fill="var(--good)" opacity=".3"/><path d="M206 206H440V268H224Q214 230 206 206Z" fill="var(--violet)" opacity=".6"/>' +
    '<ellipse cx="128" cy="192" rx="46" ry="6" fill="#000" opacity=".3"/>' +
    '<path d="M176 190Q188 198 192 214M172 190Q176 204 172 218M178 190Q198 194 206 206" fill="none" stroke="currentColor" stroke-width="2.4"/>' +
    at(180, 192, 1.55, birch) +
    `<g opacity=".35" transform="translate(236 210) scale(1.1 -.55)"><circle cx="14" cy="-60" r="19" fill="var(--good)"/><circle cx="30" cy="-42" r="15" fill="var(--good)"/><circle cx="-4" cy="-44" r="14" fill="var(--good)"/></g>` +
    `<rect x="1" y="8" width="140" height="58" rx="8" fill="var(--bg)" stroke="${SUN}" stroke-width="2"/>` +
    say(12, 30, 'You said', BOLD) +
    say(12, 52, '“a birch by the river”', `${QUOTE} `) +
    say(294, 30, 'Worked out', BOLD) +
    say(294, 56, 'it leans to the light') +
    line('M290 52 238 66') +
    say(294, 132, 'light in its leaves') +
    line('M290 128 246 112') +
    say(294, 194, 'its reflection') +
    line('M296 199 272 226') +
    say(6, 140, 'its shade') +
    line('M62 146 104 186') +
    say(20, 246, 'its roots grip the bank') +
    line('M162 236 178 214'),
);

/** 5: the same language at every depth */
export const depths = svg(
  440,
  250,
  'Four steps, each inside the last. A scene is made of a river, a meadow and a birch. A birch is made of a trunk, branches and leaves. A leaf is a shape, a colour and a stir of wind. Those are made of the two building blocks, expressions and objects, and little else.',
  [
    ['A scene', 'a river, a meadow, a birch'],
    ['The birch', 'a trunk, branches, leaves'],
    ['One leaf', 'a shape, a colour, a stir of wind'],
    ['The bottom', 'two building blocks, and little else'],
  ]
    .map(([name, parts], i) => {
      const x = 1 + i * 46;
      const y = 1 + i * 63;
      return (
        `<rect x="${x}" y="${y}" width="290" height="50" rx="8" fill="${i === 3 ? 'var(--good)' : 'var(--dusk)'}" fill-opacity="${i === 3 ? '.35' : '1'}" stroke="currentColor" stroke-width="1.3"/>` +
        say(x + 12, y + 21, name ?? '', BOLD) +
        say(x + 12, y + 40, parts ?? '') +
        (i < 3 ? arrow(`M${x + 22} ${y + 51}V${y + 88}H${x + 43}`) : '')
      );
    })
    .join(''),
);

/** 5: the picture and its structure, side by side, with the same river lit in both */
export const structure = svg(
  440,
  190,
  'On the left a picture of hills, a birch and a river, and on the right the list of what it is made of. The river is lit up in both.',
  '<rect x="1" y="1" width="226" height="188" rx="8" fill="var(--dusk)"/><path d="M1 130Q110 118 227 130V181Q227 189 219 189H9Q1 189 1 181Z" fill="var(--good)" opacity=".35"/>' +
    at(80, 126, 1.1, hills) +
    at(188, 34, 1, sun) +
    `<g transform="translate(140 184) scale(1.6)"><path d="M-46 0Q-10-9 0-18Q8-26-4-34L6-34Q24-24 18-14Q12-4 46 0Z" fill="var(--violet)" stroke="${SUN}" stroke-width="2.4"/></g>` +
    at(48, 160, 1, birch) +
    `<rect x="243" y="1" width="196" height="188" rx="8" fill="var(--bg)" stroke="currentColor" stroke-width="1.3"/><rect x="250" y="66" width="182" height="27" rx="5" fill="${SUN}" fill-opacity=".3" stroke="${SUN}" stroke-width="2"/>` +
    say(256, 26, 'The estuary', BOLD) +
    say(272, 55, 'Hills') +
    say(272, 85, 'River', BOLD) +
    say(290, 113, 'width: 12 m') +
    say(290, 139, 'its rough water') +
    say(272, 168, 'Birch'),
);

/** 5: an error on its way up */
export const upward = svg(
  440,
  236,
  'Three boxes, one above another. An error starts at the bottom, in the code that draws the river. It goes up to the agent that asked for the river, which tries again. Only if that fails does it go on up to you.',
  [
    ['You', 'You hear only what nobody', 'below you could put right.'],
    ['The agent that asked', 'It tries again, or adds what it', 'was doing and passes it up.'],
    ['The code that draws', 'Something goes wrong here.', ''],
  ]
    .map(([who, a, b], i) => {
      const y = 1 + i * 86;
      return (
        `<rect x="1" y="${y}" width="172" height="52" rx="8" fill="${i === 0 ? 'var(--good)' : 'var(--dusk)'}" fill-opacity="${i === 0 ? '.35' : '1'}" stroke="currentColor" stroke-width="1.3"/>` +
        mid(87, y + 31, who ?? '', BOLD) +
        say(190, y + (b ? 22 : 31), a ?? '') +
        (b ? say(190, y + 41, b) : '') +
        (i ? arrow(`M87 ${y - 1}V${y - 31}`) : '')
      );
    })
    .join(''),
);

/** 6: when the machine works */
export const effort = svg(
  440,
  212,
  'How hard the machine works over time. There is a tall block while you edit, a sliver when you open the scene, and next to nothing while you are in it.',
  line('M14 6V150H434') +
    '<path d="M40 150V34Q40 26 48 26H112Q120 26 120 34V150Z" fill="var(--good)"/><path d="M190 150V140H214V150Z" fill="var(--good)"/><path d="M266 149Q282 145 296 149T326 149T356 149T386 149T424 149" fill="none" stroke="var(--good)" stroke-width="3.5"/>' +
    say(134, 50, 'how hard the') +
    say(134, 69, 'machine works') +
    mid(80, 174, 'You edit', BOLD) +
    mid(80, 194, 'a moment') +
    mid(202, 174, 'You open it', BOLD) +
    mid(202, 194, 'instant') +
    mid(346, 174, 'You are in it', BOLD) +
    mid(346, 194, 'instant, every time'),
);
