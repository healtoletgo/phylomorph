import { h3, link, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const S = 'https://phylomorph.healtoletgo.com/';

const stop = (n: number, img: string, alt: string, href: string, name: string, t: string, doit: string, why: string) =>
  `<li><a href="${S}${href}"><img src="${img}.jpg" alt="${alt}"></a><div><h3 id="to-${n}">${n}. ${t}</h3><p><b>Try this.</b> ${doit}</p><p><b>Why it matters.</b> ${why}</p><p><a href="${S}${href}">Open ${name}</a></p></div></li>`;

export const page: Page = {
  id: 'tour',
  title: 'A five-minute tour',
  summary: 'Six studies to open, and what each one found.',

  parts: [
    {
      kind: 'to',
      id: 'to-six',
      title: 'Six discoveries',
      body:
        `<p class="aside"><b>New here?</b> Start with <a href="${S}">the introduction</a>: what Phylomorph is, the one scene this document follows, and the model. Then open these.</p>
<p class="lead">Each of these runs in the browser, and each found something the finished work needs. No single one has them all.</p>
<ol class="tour">${[
          stop(
            1,
            't-eye',
            'Snowy mountains over a green slope',
            'arising/?eye',
            'The Eye',
            'The world turns around you',
            'Hold a mountain under your finger, and pull.',
            'You never travel. The world comes round to you, and that one rule makes everything else cheaper to draw.',
          ),
          stop(
            2,
            't-headland',
            'The Sun setting behind a dark headland, over the sea',
            'arising/?headland',
            'The Headland',
            'Light changes the whole experience',
            'Take hold of the Sun, and drag it.',
            'Land, sea and sky answer together. The shape of the coast isn’t worked out again.',
          ),
          stop(
            3,
            't-landfall',
            'Pines and flowers below snowy peaks',
            'landfall/',
            'Landfall',
            'A description can become a world',
            'Look down into the meadow, then up to the far trees.',
            'This whole place is 450 lines of writing, using words that take 209 more to define.',
          ),
          stop(
            4,
            't-plant',
            'A leaf glowing green with the Sun behind it',
            'plant.html',
            'Plants',
            'The world comes within reach',
            'Look at the veins, where light passes through.',
            'A leaf close enough to touch does more for a sense of place than a distant range.',
          ),
          stop(
            5,
            't-vegetation',
            'A flower whose six petals each carry a word',
            'vegetation/study.html',
            'Vegetation',
            'A living thing can be an interface',
            'Choose a petal.',
            'Where does the flower end, and the menu begin?',
          ),
          stop(
            6,
            't-evening',
            'A seated figure at dusk, under a branch',
            'scene.html',
            'Evening, one breath',
            'You belong to the picture',
            'Watch for a minute. Then drag the Sun.',
            'A body, a branch and the light share one composition. It is among the oldest studies, and still one of the most affecting.',
          ),
        ].join('')}</ol>` +
        h3('to-seven', 'The seventh, which doesn’t exist yet') +
        `<p>One picture with the best of all six: the mountains, an extraordinary flower within reach, a hand resting in the same low light, a thought, and someone to talk to. No panel covers it.</p><p>It is a target, and every later version can be held against it. ${link('pl-steps', 'The order of work')} builds toward it.</p>` +
        h3('to-lost', 'What was lost on the way') +
        '<p>The newest studies are the most capable, and some of the oldest are the most moving. The early ones had something <em>right here</em>: a branch leaning in, a leaf near enough to touch, small imperfections. Getting that back matters as much as anything technical.</p>' +
        table(
          ['Study', 'Gets right', 'Lacks'],
          [
            ['The Eye', 'Scale, distance, ease of looking', 'Anything close, rich ground'],
            ['Bedrock', 'Standing in grass', 'Variety, depth'],
            ['Landfall', 'The most of nature in one place', 'One simple way of drawing it'],
            ['Plants and Vegetation', 'Light through leaves and petals', 'A world around them'],
            ['Evening', 'Composition, stillness, a person', 'Fine detail'],
            ['Human form', 'A body that can be posed', 'Warmth, grace'],
          ],
        ) +
        `<p>All the demos, old and new, are on <a href="${S}#demos">the home page</a>.</p>` +
        h3('now', 'Where it is today') +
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
        '<p>Two earlier versions, Landfall and Bedrock, had grass and more scenery. They are frozen, and Arising replaces them with a simpler foundation. <a href="https://phylomorph.healtoletgo.com/#demos">Every earlier version still runs</a> and can be opened.</p>',
    },
  ],
};
