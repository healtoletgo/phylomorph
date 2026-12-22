import { arr, B, change, fig, fold, h3, link, mid, svg, table, txt, ul } from '../lib.ts';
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
  weak: {
    grade: 1,
    text: 'Grass took more effort than everything else in earlier versions, and has never been drawn by this method.',
    settle: { id: 'pa-patch', label: 'one patch of grass' },
  },
  parts: [
    {
      kind: 'to',
      id: 'pa-to',
      title: 'Proposed: one wind through living things',
      body:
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
      body:
        change({
          id: 'pa-patch',
          title: 'Then grow one patch of grass',
          today: 'There are no plants.',
          to: 'A single patch around the foot of <a href="#pa-flower">the first plant</a>, inside the connected scene. The meadow and forest come later.',
          why: 'Grass is the hardest test of the design: thousands of small moving things, seen from arm’s length to the horizon. If one patch needs a special path, so will everything after it.',
          alternatives: [
            {
              option: 'Bring back the earlier meadow whole',
              why: 'Beautiful, but it drew grass five different ways and spent weeks making them agree.',
            },
            { option: 'Begin with trees', why: 'Easier, and they would test less.' },
          ],
          step: 3,
        }) +
        change({
          id: 'pa-sum',
          title: 'Work out the far view from the near one',
          today: 'Earlier versions matched far grass to near grass by eye.',
          to: 'A distant patch’s colour is calculated from its own blades.',
          why: 'Then the two agree by construction, and changing a blade changes the hillside.',
          alternatives: [
            {
              option: 'Match them by hand',
              why: 'It worked, but every new look had to be matched again at every distance.',
            },
            { option: 'Draw every blade always', why: 'Far more blades than pixels.' },
          ],
          note: 'There is a risk: blades hide one another differently at different angles, so a simple average isn’t exact. The patch will show how much that matters.',
          step: 3,
        }) +
        change({
          id: 'pa-wind',
          title: 'Make wind a thing that can be painted',
          today: 'There is no wind.',
          to: 'One moving field that everything reads, and that a brush can calm or stir.',
          why: 'In an earlier version grass and water each had their own wind, and a gust changed as it crossed the shore.',
          alternatives: [{ option: 'Give each kind its own motion', why: 'Easier to tune, and visibly disconnected.' }],
          step: 5,
        }) +
        change({
          id: 'pa-flower',
          title: 'Make one extraordinary plant first',
          today: 'Nothing grows in Arising. The best leaves and petals are in separate studies.',
          to: 'One plant within reach, in the mountain valley, lit by the same Sun. It opens, casts a shadow and can be selected.',
          why: 'It is where presence comes from, and it puts something near and detailed into a method that has only drawn far, smooth land.',
          alternatives: [
            { option: 'Start with a meadow', why: 'A million plain blades prove speed, and move nobody.' },
            {
              option: 'Carry over the old plant study whole',
              why: 'It has its own lamp and its own way of drawing. Take what it learned about veins and thickness.',
            },
          ],
          note: `${link('pa-patch', 'The patch of grass')} grows around its foot, and comes next.`,
          step: 3,
          key: true,
        }),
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
