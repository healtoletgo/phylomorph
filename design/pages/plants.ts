import { decision } from '../decide.ts';
import { arr, B, fig, fold, h3, mid, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const pic = (f: string, a: string, c: string) =>
  `<figure class="pic"><img src="${f}.jpg" alt="${a}"><figcaption>${c}</figcaption></figure>`;

const tree = (x: number, y: number, s = 1, c = 'var(--good)') =>
  `<path d="M${x} ${y}v${-26 * s}" stroke="currentColor" stroke-width="${4 * s}"/><path d="M${x} ${y - 78 * s}q${26 * s} ${28 * s} ${15 * s} ${54 * s}h${-30 * s}q${-11 * s} ${-26 * s} ${15 * s} ${-54 * s}z" fill="${c}"/>`;

const wave = (x: number, y: number, w: number, a: number, c = 'var(--violet)') =>
  `<path d="M${x} ${y}q${w / 8} ${-a} ${w / 4} 0t${w / 4} 0 ${w / 4} 0 ${w / 4} 0" fill="none" stroke="${c}" stroke-width="4"/>`;

const blade = (x: number, y: number, h: number, l: number) =>
  `<path d="M${x} ${y}q${l * 0.2} ${-h * 0.6} ${l} ${-h}" fill="none" stroke="var(--good)" stroke-width="5" stroke-linecap="round"/>`;

export const page: Page = {
  id: 'plants',
  title: 'Plants and wind',
  summary: 'Grass, trees and the air that moves them.',
  short: {
    idea: 'One wind moves the grass, the trees and the water, and each answers in its own way.',
    example: 'A gust crosses the meadow, reaches the oak a moment later, then wrinkles the lake.',
    today: 'Nothing grows in the current version.',
    change: 'one flower, then one patch of grass',
    now: 'nothing growing yet',
  },
  parts: [
    {
      kind: 'to',
      id: 'pa-to',
      title: 'Proposed: one wind through living things',
      body:
        table(
          ['The&nbsp;form', ''],
          [
            ['What&nbsp;it&nbsp;is', 'Grass, flowers and trees, each one itself, and the one wind that moves them.'],
            [
              'How&nbsp;it&nbsp;is&nbsp;written',
              `<pre>part meadow = grass { where = @*/2m..300m
                      height = 30cm * (1 - 0.5 * shade.depth) }</pre>`,
            ],
            [
              'At&nbsp;each&nbsp;distance',
              'At arm’s length, single blades lit from behind; across a meadow, tufts; on a hillside, a sheen the wind moves; on a far range, a colour. All four must agree where they meet.',
            ],
            [
              'It&nbsp;depends&nbsp;on',
              `The <a href="#land">land</a> (slope and wetness), the <a href="#light">light</a> (shade), and the wind.`,
            ],
            ['It&nbsp;shapes', 'The shadows on the ground, and most of what is within reach.'],
          ],
        ) +
        `
<p>Wind crosses the grass, then the trees, then the water, and each answers in its own way. That shared movement is what makes a place feel alive.</p>` +
        fig(
          svg(
            900,
            250,
            'One wind; grass, tree, water and cloud each respond differently',
            arr('M20 40H880') +
              arr('M20 58H840') +
              txt(20, 24, 'one wind, with gusts that travel', B) +
              [60, 80, 100, 120, 140, 160].map((x, i) => blade(x, 205, 74 + (i % 3) * 12, 40)).join('') +
              mid(120, 234, 'grass bends') +
              `<g transform="rotate(5 330 205)">${tree(330, 205, 1.3)}</g>` +
              mid(330, 234, 'a tree sways, later') +
              wave(460, 182, 180, 22) +
              wave(470, 200, 160, 12) +
              mid(550, 234, 'water ripples') +
              `<g fill="var(--violet)" opacity=".45"><circle cx="760" cy="135" r="24"/><circle cx="792" cy="122" r="32"/><circle cx="828" cy="138" r="22"/></g>` +
              mid(795, 234, 'a cloud drifts'),
          ),
          'A sheltered place calms everything in it. A stiffer plant only calms itself.',
        ) +
        h3('pa-scale', 'Grass has a different picture at each scale') +
        table(
          ['Seen from', 'It is'],
          [
            ['Arm’s length', 'Single blades, bent and lit from behind'],
            ['Across a meadow', 'Tufts, with bare earth between'],
            ['A hillside', 'A soft texture where wind shows as moving sheen'],
            ['A far range', 'A colour'],
          ],
        ) +
        '<p>These must agree. As the view zooms, no line or jump should show where one becomes another.</p>' +
        h3('pa-number', 'Every plant is itself') +
        '<p>One number decides everything about a plant: each branch, leaf and vein. The same number always gives the same plant, so it can be saved in a few characters. Moving the Sun or the wind never changes which plant it is.</p>' +
        h3('pa-grow', 'They arrive by growing') +
        '<p>A new tree grows up from a seed. A removed one folds its leaves and sinks into the ground. Nothing simply appears.</p>' +
        h3('pa-many', 'How to describe a million of something') +
        '<p>Nobody lists every tree. A forest can be described by three things: where it grows, how it is spread, and what one tree is like. A grove can hold smaller groups in the same way. Stones, leaves, stars and raindrops may fit the same description.</p>' +
        ul([
          '<b>One meadow</b> runs from the feet to the horizon. Moving between ways of drawing never replants it.',
          '<b>A blade is always itself.</b> Zoom in, look away, come back: the same blade, with any change made to it.',
          '<b>Editing one patch</b> never reshuffles its neighbours.',
          '<b>Finding one tree</b> never means working out the whole forest.',
          '<b>What is within reach is part of the world</b>, even when nobody is looking. It just isn’t worked out until someone does.',
        ]) +
        fold(
          'For builders',
          '<p>Members come from fixed cells of the world, the identity of their parent and a local number. Searches for a place or a neighbour have a set limit, and so does memory. On a phone, measure close detail, the average look, wind, cell edges and extreme zoom.</p>',
        ) +
        h3('pa-reach', 'Within reach') +
        '<p>Mountains say how large a world is. What is close says that you are <em>in</em> it. Between a finer range of mountains and a plainer one with a single luminous flower forty centimetres away, the flower wins.</p>' +
        table(
          ['One extraordinary plant has', 'So that'],
          [
            ['Petals and leaves that are all a little different', 'It was grown, and not stamped'],
            ['Veins, and thin and thick places', 'Light passes through it unevenly'],
            ['An upper and a lower side', 'A turning leaf changes colour'],
            ['Shadows of one part on another', 'It has depth in the hand'],
            ['A bitten edge, a fading petal', 'It has a history'],
            ['A stem that carries each movement', 'It moves as one thing'],
            ['Roots in real ground', 'It belongs there'],
          ],
        ) +
        '<p>Then it joins in. It opens. It answers a breath. A word appears inside it. It becomes something else.</p>',
    },
    {
      kind: 'mid',
      id: 'pa-mid',
      body: decision('pa-patch') + decision('pa-sum') + decision('pa-wind') + decision('pa-flower'),
    },
    {
      kind: 'from',
      id: 'pa-now',
      body:
        pic(
          'i-landfall',
          'A wide yellow-green meadow in front of a snow-capped mountain',
          'An earlier version, Landfall. It had meadows, trees, flowers and wind.',
        ) +
        '<p><b>Arising has no plants and no wind.</b> That was a deliberate restart, not an oversight: the earlier meadow looked good, but it was made of too many separate parts to build on.</p>',
    },
  ],
};
