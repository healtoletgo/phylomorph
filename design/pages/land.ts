import { decision } from '../decide.ts';
import { B, fig, h3, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'land',
  title: 'Land',
  summary: 'Mountains and ground that look shaped by time.',
  short: {
    idea: 'Land convinces when it seems to have a history: raised, worn down and drained.',
    example: 'Rock shows where a slope is steep, and green gathers where water would run.',
    today: 'The shapes are good. The surface is smooth, like plastic.',
    change: 'let the ground follow the land',
    now: 'good shapes, bare surfaces',
  },
  parts: [
    {
      kind: 'to',
      id: 'la-to',
      title: 'Proposed: land that looks shaped by time',
      body:
        table(
          ['The&nbsp;form', ''],
          [
            ['What&nbsp;it&nbsp;is', 'Mountains and ground that look raised, worn down and drained.'],
            [
              'How&nbsp;it&nbsp;is&nbsp;written',
              `<pre>let ridge = mountain { where = @NE/4km..9km  height = 900m..1200m }
part summit = ridge.peak { height = 1150m }</pre>`,
            ],
            [
              'At&nbsp;each&nbsp;distance',
              'Near: earth and stones. Between: slopes, with rock where they are steep and green where water would run. Far: pale, blue layers, drawn simply, because no one can reach them.',
            ],
            ['It&nbsp;depends&nbsp;on', 'Its own number, and any summit the artist raises or lowers.'],
            [
              'It&nbsp;shapes',
              `Where <a href="#water">water</a> runs, where <a href="#plants">plants</a> grow, what casts a <a href="#light">shadow</a>, and what the Eye can see at all.`,
            ],
          ],
        ) +
        `
<p>Random bumps don’t look like land. Real land has a history: it was raised, worn down and drained, and what grows on it follows.</p>` +
        table(
          ['Real land has…', 'So Phylomorph’s land needs…'],
          [
            ['Drainage', 'Every slope leads down to a valley'],
            ['Wear and filling', 'Sharp ridges above, smooth ground below'],
            ['Layers', 'Cliffs and terraces where rock is harder'],
            ['Agreement', 'The river, its green banks and the bare ridge make sense together'],
          ],
        ) +
        h3('la-depth', 'Depth comes from layers') +
        fig(
          svg(
            900,
            250,
            'Layers of land from a dark near meadow to pale far peaks',
            `<rect width="900" height="250" fill="var(--dusk)"/><path d="M0 130 110 70 190 105 300 40 420 110 520 74 640 122 760 60 900 118V250H0Z" fill="var(--violet)" opacity=".28"/><path d="M0 165Q150 105 320 152T640 146 900 158V250H0Z" fill="var(--violet)" opacity=".42"/><path d="M0 196Q220 150 460 190T900 184V250H0Z" fill="var(--good)" opacity=".55"/><path d="M0 226Q300 192 560 222T900 214V250H0Z" fill="var(--good)"/>` +
              txt(16, 28, 'far: pale, blue, simple', B) +
              `<text x="884" y="243" text-anchor="end" font-size="15" font-weight="700" style="fill:var(--bg)">near: dark, warm, detailed</text>`,
          ),
          'Each layer is paler and bluer than the one in front. Colour carries the distance.',
        ) +
        h3('la-scale', 'Right at every scale') +
        ul([
          'Far things may be drawn more simply, because no one can ever reach them.',
          'A thing may be drawn differently near and far, but at the point of change both must look the same.',
          'Things are never enlarged with distance to make them easier to see.',
          'Zooming in reveals detail that was always there. It doesn’t invent new land.',
        ]),
    },
    {
      kind: 'mid',
      id: 'la-mid',
      body: decision('la-once') + decision('la-ground') + decision('la-names'),
    },
    {
      kind: 'from',
      id: 'la-now',
      body:
        `<div class="split"><div>` +
        table(
          ['Part', 'Today'],
          [
            ['Mountains', '<b>Built.</b> Two worn mountain ranges, with a river course cut through them'],
            ['Shape', 'About 507,000 heights, arranged by compass direction and distance from the Eye'],
            ['Editing', 'One summit can be raised or lowered'],
            ['Ground', '<b>Smooth.</b> Snow, rock and meadow colours, without grass or stones'],
            ['A headland and sea', '<b>Built,</b> as a separate scene'],
          ],
        ) +
        `<p>In daylight the smooth ground looks like plastic. At dusk, light and haze hide it.</p></div><figure><img src="i-saddle.jpg" alt="Two snowy ranges with a saddle between them"><figcaption>The Mountains study.</figcaption></figure></div>`,
    },
  ],
};
