import { arr, box, change, fig, h3, svg, table } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'forms',
  title: 'Forms and appearances',
  summary: 'What can appear, and how light meets it.',
  short: {
    idea: 'Everything is a form, and all that is ever seen of it is how it appears.',
    example: 'The light that glows through a leaf against the Sun glows through the edge of an ear.',
    today: 'Separate studies show it. The current version has its own rules for each thing.',
    change: 'one rule for light on everything',
    now: 'proven in studies, missing from the app',
  },
  weak: {
    grade: 3,
    text: 'One rule for skin, leaf, rock and water is a hope. It has only been shown in separate studies.',
    settle: { id: 'mf-values', label: 'light that responds to matter' },
  },
  parts: [
    {
      kind: 'to',
      id: 'mf-to',
      title: 'Proposed: only how things appear',
      body:
        `
<p>Anything that can appear is a <b>form</b>: a mountain, a word, a button, a warmth, a thought. How it looks from the Eye right now is its <b>appearance</b>. Nothing more is assumed. Phylomorph has no substance that everything is secretly made of.</p>` +
        fig(
          svg(
            900,
            190,
            'A form, together with where it is and what it is related to, gives an appearance to the Eye',
            box(10, 40, 220, 110, 'A form', 'a leaf: thin, green,|veined, pale beneath', 'soft') +
              arr('M232 95H306') +
              box(310, 40, 220, 110, 'Its situation', 'over your hand,|with the Sun behind it', 'soft') +
              arr('M532 95H606') +
              box(610, 40, 280, 110, 'An appearance', 'glowing green, veins dark,|edges bright', 'good'),
          ),
          'The leaf hasn’t changed when the Sun moves behind it. Its appearance has.',
        ) +
        h3('mf-few', 'How few ideas does it take?') +
        `<p>Three may be enough: <a href="#ph-three">forms, relationships and attention</a>. Other words are useful, and each can be made from those.</p>` +
        table(
          ['Word', 'What it comes down to'],
          [
            ['A particular flower, here', 'A form, given a place'],
            ['An appearance', 'What a form gives, when attention asks from the Eye'],
            ['A transition', 'A relationship between two appearances and a value that moves from 0 to 1'],
            ['A material', 'Some of a form’s values: thin, rough, pale beneath'],
            ['A button, a menu, a selection', 'Forms. An app may still use ordinary ones'],
            ['The whole experience', 'Every form, asked about from the Eye'],
          ],
        ) +
        h3('mf-forms', 'Different forms hold together differently') +
        table(
          ['Form', 'What organises it', 'What moves it', 'How it looks'],
          [
            ['<b>Plant</b>', 'Growth, along stems and veins', 'Age and wind', 'Each leaf keeps its own edge'],
            ['<b>Body</b>', 'A skeleton with real joints', 'Pose and breath', 'Skin over bone, clothes over skin'],
            [
              '<b>Mountain</b>',
              'Rock, worn down by water',
              'Light and weather. It hardly moves',
              'Layers, ridges and distance',
            ],
            ['<b>Words</b>', 'Letters on a line', 'Attention', 'Sharp at any size'],
            ['<b>Ink</b>', 'Surface tension', 'Breath, a bell, time', 'Runs together like mercury'],
          ],
        ) +
        '<p>Ink was once meant to be underneath all of these. It is now <a href="#mf-ink">one look, and one manner of change</a>, and a beautiful one.</p>' +
        h3('mf-props', 'A property works wherever it makes sense') +
        '<p>A property belongs to no single kind of thing. It works wherever it has what it needs. A vein is a thicker path, so it can run through a leaf, a hand or a word: anything with a surface to travel along. A warmth with no shape has nowhere to put one, and the app should say so.</p>' +
        table(
          ['To use…', 'There must be…'],
          [
            ['A vein', 'Something for it to run along'],
            ['A shadow', 'Something to receive it'],
            ['A transformation', 'Some way to say which part becomes which'],
          ],
        ) +
        table(
          ['Property', 'First seen in', 'Also gives'],
          [
            ['Light shining through what is thin', 'A leaf against the Sun', 'Ears and fingertips glowing red'],
            ['A paler back', 'A leaf turning over', 'The lining of a coat'],
            ['Pattern and roughness', 'Bark', 'Freckles, rock, a dry brush stroke'],
            ['Its own glow', 'Warm ink', 'A meridian on a body, a thought in the dark'],
          ],
        ) +
        h3('mf-look', 'Five ways to draw anything') +
        '<p>Plain ink, silhouette, outline, transparent and glowing. A leaf, a hand and a ring of ink can each be drawn in all five, by day and by night. They are part of how a thing looks, so it can move from one to another without being replaced.</p>',
    },
    {
      kind: 'mid',
      id: 'mf-mid',
      body: change({
        id: 'mf-values',
        title: 'Let light respond to what a thing is like, never to its name',
        today: 'Moons, land and sea each have their own shading rules.',
        to: 'One rule reads thickness, roughness and colour, whatever the thing is.',
        why: 'A rule for “leaf” helps leaves. A rule for “thin and lets light through” helps ears, petals and paper.',
        alternatives: [
          { option: 'Keep a rule for each kind', why: 'Easier to tune, but every new kind starts from nothing.' },
        ],
        note: 'Specialised drawing is still fine if it gives the same answer more cheaply.',
        step: 4,
        key: true,
      }),
    },
    {
      kind: 'from',
      id: 'mf-now',
      body: `<div class="shots">${[
        ['i-ink', 'A ring of ink gathering drops', 'Ink that joins and parts'],
        ['i-plant', 'A leaf lit from behind, with visible veins', 'Light through a leaf'],
        ['i-body', 'A seated grey figure with shaded hands and feet', 'A posed, shaded body'],
      ]
        .map(([f, a, c]) => `<figure><img src="${f}.jpg" alt="${a}"><figcaption>${c}</figcaption></figure>`)
        .join('')}</div>
<p>These three studies came before Arising. Each was built separately, and later work began to join them into one system. Arising started again from light and landscape, so <b>none of this is in the current version</b>. The studies remain as working references for how good each should look.</p>`,
    },
  ],
};
