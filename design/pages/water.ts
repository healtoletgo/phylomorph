import { decision } from '../decide.ts';
import { arr, B, fig, h3, rows, svg, table, txt } from '../lib.ts';
import type { Page } from '../page.ts';

const dot = (x: number, y: number, r: number, c = 'var(--violet)') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;

const wave = (x: number, y: number, w: number, a: number, c = 'var(--violet)') =>
  `<path d="M${x} ${y}q${w / 8} ${-a} ${w / 4} 0t${w / 4} 0 ${w / 4} 0 ${w / 4} 0" fill="none" stroke="${c}" stroke-width="4"/>`;

export const page: Page = {
  id: 'water',
  title: 'Water',
  summary: 'Rivers and seas composed from their movements.',
  short: {
    idea: 'Water is built from a few movements that an artist can place, and only simulated in small spots.',
    example: 'Put one standing wave behind a rock, and leave the rest of the river calm.',
    today: 'There is a sea. The river course is dry.',
    change: 'fill the dry river',
    now: 'a sea, and an empty riverbed',
  },
  parts: [
    {
      kind: 'to',
      id: 'wa-to',
      title: 'Proposed: water made from its own movements',
      body:
        table(
          ['The&nbsp;form', ''],
          [
            [
              'What&nbsp;it&nbsp;is',
              'Rivers and seas, made of a few movements an artist can place: flow, the surface’s shape, ripples and light.',
            ],
            ['How&nbsp;it&nbsp;is&nbsp;written', '<pre>part swell = wave { behind = boulder }</pre>'],
            [
              'At&nbsp;each&nbsp;distance',
              'Near: ripples, and what shows through. Between: waves and the shape of the surface. Far: a reflection of the sky and the land, and a colour.',
            ],
            [
              'It&nbsp;depends&nbsp;on',
              `The <a href="#land">land</a> (low ground, banks, rocks), the wind, and the movements placed by hand.`,
            ],
            ['It&nbsp;shapes', 'What the sky and the land look like mirrored, and the green of its banks.'],
          ],
        ) +
        `
<p>Water’s beauty is in its shape, and its shape comes from what it meets. A rock splits a stream, and an eddy turns behind it. Phylomorph describes those movements directly, so an artist can place one wave and leave the rest calm.</p>` +
        h3('wa-layers', 'Four layers') +
        fig(
          svg(
            900,
            300,
            'Flow, surface shape, ripples and light, stacked',
            rows([
              ['1. Flow', 'Where the water goes'],
              ['2. Shape', 'Waves, dips and drops in the surface'],
              ['3. Ripples', 'Fine texture, stretched by the flow'],
              ['4. Light', 'Reflection, and what shows through'],
            ])
              .map(
                ([a, b], i) =>
                  `<g transform="translate(${10 + i * 22} ${14 + i * 70})"><rect width="800" height="60" rx="6" fill="var(--bg)" stroke="var(--violet)" stroke-width="1.5"/>` +
                  txt(20, 36, a, B) +
                  txt(150, 36, b) +
                  [
                    arr('M560 30H760'),
                    wave(560, 34, 200, 26),
                    Array.from({ length: 7 }, (_, j) => wave(560 + j * 29, 30 + (j % 3) * 7, 24, 6)).join(''),
                    dot(600, 30, 14, '#f0934f') + arr('M622 30 690 46') + arr('M690 46 760 14'),
                  ][i] +
                  '</g>',
              )
              .join(''),
          ),
          'Each layer can be changed alone.',
        ) +
        h3('wa-words', 'A small vocabulary') +
        table(
          ['Basic movement', 'Combined, it gives'],
          [
            ['<b>Stream</b>: water going somewhere', 'A seam where two streams meet'],
            ['<b>Vortex</b>: water turning, rising or sinking', 'A whirlpool, a boil, an eddy'],
            ['<b>Wave</b>: a crest, moving or standing still', 'A swell, a riffle, a standing wave'],
            ['<b>Ramp</b>: a change of level', 'A smooth chute, a rapid'],
          ],
        ) +
        '<p>These come from a water study made in December 2026, together with published work on rivers.</p>' +
        h3('wa-mood', 'Water with a character') +
        '<p>Most computer-made rivers have one dial, from calm to rough, and turning it up just adds noise. Three rivers can move at the same speed and feel nothing alike. What differs is how the movement is arranged.</p>' +
        table(
          ['Mood', 'How the water moves'],
          [
            ['Stillness', 'A near-perfect mirror. A ripple appears, and is gone'],
            ['Surrender', 'It goes around everything, and nothing resists'],
            ['Power', 'Huge, slow, unbroken shapes. No fuss at all'],
            ['Conflict', 'Currents meet and fold over each other'],
            ['Joy', 'Quick ripples and dancing light'],
            ['Depth', 'A slow turning, as if something vast were underneath'],
          ],
        ) +
        '<p>All six use the same movements. A river might be very fast, mirror-bright, free of foam and full of tall, slow waves. No real river does that, and it could be exactly right.</p>' +
        h3('wa-answers', 'The land plays the water') +
        '<p>A bend or a stone can be thought of as playing the water, as a hand plays a string. There are two ways to draw that, and it isn’t decided which is better.</p>' +
        table(
          ['Way', 'How the wake appears'],
          [
            ['From the flow', 'The rock changes a described current, and the wake follows from it'],
            ['Painted', 'The rock is known to have a wake, so one is placed behind it'],
          ],
        ) +
        '<p><b>The test:</b> put a rock in the stream, slide it across, then take it away. Compare how the edges join, what changes downstream, and whether a change made by hand survives. Either way, the artist can move the wake, hide it or invent another.</p>',
    },
    {
      kind: 'mid',
      id: 'wa-mid',
      body: decision('wa-reflect') + decision('wa-compose') + decision('wa-river'),
    },
    {
      kind: 'from',
      id: 'wa-now',
      body: table(
        ['Part', 'Today'],
        [
          ['Sea', '<b>Built.</b> A surface with sun glitter, reflecting sky'],
          ['Rivers and lakes', '<b>None visible</b>'],
          ['Waves on a shore', '<b>None</b> in Arising'],
          ['Earlier versions', 'Had streams, rapids, whirlpools, shore waves and land reflections'],
        ],
      ),
    },
  ],
};
