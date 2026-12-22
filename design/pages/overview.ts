import { arr, B, fig, h3, mid, svg, table, txt, ul } from '../lib.ts';
import { WORDS } from '../meta.ts';
import type { Page } from '../page.ts';

const ring = (r: number, o: number) =>
  `<path d="M${450 - r} 440A${r} ${r} 0 0 1 ${450 + r} 440" fill="none" stroke="currentColor" stroke-width="1.3" opacity="${o}"/>`;

export const concept = svg(
  900,
  480,
  'The Eye at the centre, with thoughts and breath closest, body and grass further out, mountains beyond, and the Sun and stars at infinity',
  `<path d="M30 440A420 420 0 0 1 870 440Z" fill="var(--dusk)"/>` +
    ring(420, 0.5) +
    ring(300, 0.5) +
    ring(180, 0.5) +
    `<circle cx="450" cy="428" r="34" fill="var(--violet)"/>` +
    mid(450, 434, 'The Eye', `${B} style="fill:var(--bg);font-size:14px"`) +
    `<path d="M322 318h96v40h-62l-14 13v-13h-20z" fill="var(--bg)" stroke="currentColor" stroke-width="1.5"/>` +
    mid(370, 344, 'a thought') +
    `<path d="M494 352q14-18 28 0t28 0 28 0" fill="none" stroke="var(--violet)" stroke-width="4"/>` +
    mid(536, 334, 'a breath') +
    `<path d="M212 392q-10-30-22-40M216 392q0-34 4-50M221 392q8-26 24-38" fill="none" stroke="var(--good)" stroke-width="5" stroke-linecap="round"/>` +
    mid(218, 418, 'grass') +
    `<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M668 412v-32q0-9 7-9t7 9v-22q0-8 7-8t7 8v24q0-8 7-8t7 8v22q0 22-20 22t-22-14z"/></g>` +
    mid(690, 336, 'a hand') +
    `<path d="M250 268 310 178 338 214 366 170 424 268Z" fill="var(--violet)" opacity=".55"/><path d="M310 178 338 214 366 170 424 268H330Z" fill="var(--violet)" opacity=".5"/>` +
    mid(336, 292, 'a mountain') +
    `<circle cx="585" cy="128" r="38" fill="#f0934f"/>` +
    mid(585, 190, 'the Sun') +
    [
      [410, 64],
      [455, 44],
      [430, 96],
      [486, 78],
      [508, 50],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="currentColor"/>`)
      .join('') +
    mid(452, 122, 'stars') +
    txt(642, 466, 'near') +
    arr('M680 461H824') +
    txt(832, 466, 'infinite'),
);

export const page: Page = {
  id: 'overview',
  title: 'Phylomorph',
  summary: 'A library for building dreamlike experiences, and the complete plan for making it.',

  parts: [
    {
      kind: 'to',
      id: 'what',
      title: 'What is the language of dreams?',
      body:
        `
<div class="hero"><img src="dusk.jpg" alt="Snowy mountains turned pink by a low Sun, over a dark meadow, drawn live by Arising"></div>
<p class="lead">In a dream a mountain can become a face, and a sentence a landscape. Something enormously far away can feel close. Mountains, bodies, memories and words all belong to one experience. What would it be like to describe that, and to build with it?</p>
<p>Phylomorph is a software library for finding out. An app gives it a description of things and how they relate, and it draws a living place around a person who can look at it, touch it and change it.</p>` +
        h3('want', 'The experience we want') +
        `<p>A flower is unfolding near your hand. The last light on the peaks shines through its petals. You touch it, and can see how it is made.</p>
<p>“Make the mountains open like these petals,” you say. They begin to. “Let the light in the flower fill the valley.” It does. “What was I thinking about, last time I was here?” A photograph is there beside the river, with a few words, and the valley takes on that evening’s light.</p>
<p>You look down. The same light is in the veins of your hand. You close your eyes. A bell sounds. When you open them, it is night.</p>
<p class="aside"><b>How much of that is real today?</b> The mountains, the light and private notes. The rest is what this document plans. ${'<a href="#tour">Six studies</a>'} already show separate pieces of it.</p>` +
        h3('aims', 'Four ambitions, and a fifth') +
        table(
          ['Ambition', 'The question'],
          [
            ['<b>Philosophy</b>', 'What is the language of dreams? <a href="#philosophy">The idea</a>'],
            [
              '<b>Engineering</b>',
              'How little work can a rich experience take? <a href="#calculated">How one is calculated</a>',
            ],
            [
              '<b>Art</b>',
              'How beautiful, close and alive can a described world be? <a href="#painting">Painting nature</a>',
            ],
            ['<b>Use</b>', 'Is this a better way to build apps? <a href="#library">Using it as a library</a>'],
            ['<b>Play</b>', 'Is it fun to be in, and to change? <a href="#ph-fun">It should be</a>'],
          ],
        ) +
        '<p>They are one problem and not five. Because everything is seen from a single fixed point, the world can be described far more richly than it ever has to be calculated. That one fact serves the philosophy, the speed and the beauty together.</p>' +
        h3('first', 'The first app') +
        `<p>Phylomorph is being made first for <a href="https://bell.healtoletgo.com/">Bell &amp; Silence</a>, a meditation app that already plays practices with bells, breath and words. It will give them landscapes, on the web, on phones and on desktops. <b>Arising</b>, the current version of Phylomorph, is the laboratory where the library is worked out.</p>` +
        h3('picture', 'The idea in one picture') +
        fig(
          concept,
          'Everything appears around one still point, called the Eye. Thoughts are close and stars are infinitely far, but they share one space. Nothing here is “the interface” and nothing is “the world”.',
        ) +
        h3('weakest', 'The three weakest points') +
        '<!--WEAK3-->' +
        h3('who', 'Who it is for') +
        table(
          ['Someone who wants to…', 'Can…'],
          [
            ['be somewhere quiet', 'watch a sunset, and never learn that anything can be changed'],
            ['remember', 'attach a private thought or a photograph to a mountain, and find it there later'],
            ['make something', 'reshape a mountain, add a moon, or let moonlight fall on one tree only'],
            ['understand', 'open any part, see how it is made, and change it'],
          ],
        ) +
        '<p>There is no point where a visitor “becomes” a creator. They get curious about something and follow it.</p>' +
        h3('rules', 'Four ideas that decide everything else') +
        `<div class="four">${[
          [
            'The Eye is fixed',
            'The person never walks. Turning brings the world round, and zooming changes how much of it they see. <a href="#dr-eye">Why it matters</a>',
          ],
          [
            'Everything can affect everything',
            'A shadow can change the grass. A thought can choose where light falls. <a href="#pl-scene">An example</a>',
          ],
          [
            'The artist outranks physics',
            'Real light and weather are the starting point. Any of it can be overruled. <a href="#ph-physics">Why</a>',
          ],
          ['Nothing is lost', 'Every change is saved, and can be undone. <a href="#ux-save">How</a>'],
        ]
          .map(([a, b]) => `<div><b>${a}</b><p>${b}</p></div>`)
          .join('')}</div>` +
        h3('read', 'Three ways through') +
        table(
          ['You want to…', 'Go to'],
          [
            ['<b>See it</b><br>5 minutes', '<a href="#tour">Six studies to open and play with</a>'],
            [
              '<b>Understand it</b><br>15 minutes',
              '<a href="#philosophy">The idea</a>, <a href="#transform">Becoming</a>, <a href="#calculated">How one experience is calculated</a>. The purple box at the top of each page gives the short version',
            ],
            [
              '<b>Build it</b><br>as long as it takes',
              '<a href="#plan">The order of work</a>, <a href="#changes">every change</a>, <a href="#library">the library</a>, <a href="#language">the language</a>, <a href="#weak">the weak points</a>',
            ],
          ],
        ) +
        table(
          ['Tab', 'The question it answers'],
          [
            ['<a href="#philosophy">Philosophy</a>', 'What is this really about?'],
            ['<a href="#experience">Experience</a>', 'What is it like to use?'],
            ['<a href="#light">Nature</a>', 'What should it look like?'],
            ['<a href="#language">Language</a>', 'How is a scene written down, and how does writing become a picture?'],
            ['<a href="#approach">Architecture</a>', 'How does it work underneath?'],
            ['<a href="#performance">Implementation</a>', 'Is it fast, and does it break?'],
            ['<a href="#plan">Plan</a>', 'What happens next, and why in that order?'],
            ['<a href="#review">Review</a>', 'What could be wrong with all this?'],
          ],
        ) +
        '<p>Pages run from what is proposed, to what has to change, to what exists today. A word with a dotted underline shows its meaning when tapped.</p>',
    },
    {
      kind: 'mid',
      id: 'gap',
      title: 'What has to change',
      body:
        `<p>The first idea is built. The other three are partly built or missing. These six changes matter most. <a href="#changes">All of them are listed under Plan.</a></p>` +
        table(
          ['Change', 'Why it matters', 'Tab'],
          [
            [
              'Save everything, and make everything undoable',
              'Today a page reload discards what a person made',
              '<a href="#ux-save">Experience</a>',
            ],
            [
              'Bring thoughts into the scene',
              'They live in a separate panel, which contradicts the central idea',
              '<a href="#ph-thought">Philosophy</a>',
            ],
            [
              'Let one phenomenon affect another',
              'Only moons can do this now',
              '<a href="#ar-relate">Architecture</a>',
            ],
            [
              'Make shadows and grass',
              'Without them the land has little scale or depth',
              '<a href="#na-shadow">Nature</a>',
            ],
            [
              'Let an app use it',
              'A library that no app has used is only a hope',
              '<a href="#lb-input">Architecture</a>',
            ],
            [
              'Prove that things can transform',
              'It is the founding claim, and nothing tests it yet',
              '<a href="#pl-second">Plan</a>',
            ],
          ],
        ),
    },
    {
      kind: 'from',
      id: 'now',
      title: 'Where it is today',
      body:
        `<p>The current version is called <b>Arising</b>. It is live at <a href="https://phylomorph.healtoletgo.com/arising/">phylomorph.healtoletgo.com/arising</a> and needs a browser with WebGPU, the modern way for web pages to use graphics hardware. These are real pictures from it.</p>
<div class="shots">${[
          ['first', 'First light'],
          ['moons', 'A moon lit by the Sun'],
          ['head', 'The Headland'],
          ['eye', 'The Eye, by day'],
          ['night', 'Day and night, at midnight'],
          ['dusk-s', 'The Eye, at dusk'],
        ]
          .map(([f, c]) => `<figure><img src="${f}.jpg" alt="${c}"><figcaption>${c}</figcaption></figure>`)
          .join('')}</div>` +
        table(
          ['Works well', 'Partly there', 'Not there yet'],
          [
            [
              ul([
                'Skies, sunsets, stars and moons',
                'Looking around by touch',
                'Mountains, sea and changing daylight',
                'Private notes with photos or audio',
              ]),
              ul([
                'Editing: full for moons, a few sliders for land',
                'Undo: moons only',
                'Saving: notes and settings only',
              ]),
              ul([
                'Grass, trees, rivers, clouds, cast shadows',
                'The body, and ambient sound',
                'Thoughts inside the scene',
                'Anything turning into anything else',
                'Other people, or an AI companion',
              ]),
            ],
          ],
        ) +
        '<p>Two earlier versions, Landfall and Bedrock, had grass and more scenery. They are frozen, and Arising replaces them with a simpler foundation. <a href="https://phylomorph.healtoletgo.com/#demos">Every earlier version still runs</a> and can be opened.</p>' +
        h3('words', 'Words used in this document') +
        table(
          ['Word', 'Meaning here'],
          WORDS.map(({ term, meaning }) => [`<b>${term}</b>`, meaning]),
        ),
    },
  ],
};
