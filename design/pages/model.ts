import { decision } from '../decide.ts';
import { arr, box, fig, h3, svg, table } from '../lib.ts';
import { WORDS } from '../meta.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'model',
  title: 'The model',
  summary: 'Three things a person meets, two an author writes, three the machine runs, and one rule.',
  short: {
    idea: 'Phylomorph is one small model, seen by three readers: the person, the author and the machine.',
    example:
      'The grass is shorter in the shade: a relationship to the person, an expression to the author, an edge to the machine.',
    today: 'The machine’s half runs. The person’s half is proven in separate studies, not yet in Arising.',
    change: 'let one form read another',
    now: 'the machine runs, the forms are studies',
  },
  parts: [
    {
      kind: 'to',
      id: 'mo-to',
      title: 'One model, three readers',
      body:
        '<p>The person in the scene, the author who writes it, and the machine that works it out each see the same few things. Each reader sees the one before, written down.</p>' +
        table(
          ['The person meets', 'The author writes', 'The machine runs'],
          [
            [
              '<b>A form</b>: anything that can appear. A mountain, a word, a warmth, a button',
              '<b>An object</b>: named values, which a copy can vary. <code>oak { height = 14m }</code>',
              'A group of <b>nodes</b>. A node’s value is its answer',
            ],
            [
              '<b>A relationship</b>: one form depending on another',
              '<b>An expression</b> that names another form’s value. <code>shade.depth</code>',
              'An <b>edge</b>, from the node it reads to the node that reads it',
            ],
            [
              '<b>Attention</b>: what is being looked at, now, and how closely',
              'Nothing. An author never writes it',
              'The <b>query</b> each pixel makes: which direction, how wide, at what moment, for which value',
            ],
          ],
        ) +
        `<p>Underneath all three is one rule: <b>an answer stays settled until something it depends on changes.</b> An answer is a node’s value, and it depends on the nodes it has edges from. The fixed Eye is the rule’s best example, because the Eye never changes. <a href="#runs">How one experience is calculated</a> shows the rule at work.</p>` +
        h3('mf-forms-only', 'Forms, and only how they appear') +
        '<p>Anything that can appear is a form: a mountain, a word, a button, a warmth, a thought. How it looks from the Eye right now is its <b>appearance</b>. Nothing more is assumed. Phylomorph has no substance that everything is secretly made of.</p>' +
        fig(
          svg(
            900,
            190,
            'A form, together with where it is and what it is related to, gives an appearance to the Eye',
            box(10, 40, 220, 110, 'A form', 'a leaf: thin, green,|veined, pale beneath', '') +
              arr('M232 95H306') +
              box(310, 40, 220, 110, 'Its situation', 'over your hand,|with the Sun behind it', '') +
              arr('M532 95H606') +
              box(610, 40, 280, 110, 'An appearance', 'glowing green, veins dark,|edges bright', ''),
          ),
          'The leaf hasn’t changed when the Sun moves behind it. Its appearance has.',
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
        h3('mo-rel', 'Relationships') +
        `<p>A relationship is one form reading a value of another: the grass reads the shade, the shade reads the summit and the Sun, the moonlight reads where a thought is. It is what separates one experience from a set of effects. Moons already do it: one moon can be lit by the Sun or by another, and a loop between them is refused by name. The same check refuses every loop. Owning a thing, placing it and depending on it are three different links; <a href="#ln-inside">Writing a scene</a> says how each is written.</p>` +
        h3('mo-att', 'Attention') +
        '<p>Nothing is worked out until something asks. What asks is attention: each pixel queries what lies in its direction, and the query carries four things.</p>' +
        table(
          ['A query carries', 'Because'],
          [
            ['Where: a direction', 'Turning the head only changes which queries are made'],
            [
              'How finely: the width one pixel covers',
              'A pixel may cover one leaf or a square kilometre. Zooming asks for finer answers, and the world stays as it was',
            ],
            [
              'How much it matters',
              'A forest behind thick mist adds almost nothing. A star is smaller than a pixel, and must never be skipped',
            ],
            ['Which value: colour, distance, wind', 'A shadow needs to know only what is in the way, not its colour'],
          ],
        ) +
        `<p>A person’s own attention is the same idea at a larger scale: what is selected, what is in focus, and how much room each thing gets. <a href="#th-states">Thoughts and attention</a> keeps those three apart.</p>` +
        h3('mf-few', 'Everything else is made from these') +
        table(
          ['Word', 'What it comes down to'],
          [
            ['Appearance', 'What a form gives when attention queries it, from the Eye'],
            ['A particular flower, here', 'A form, given a place'],
            ['Input', 'A node that reads nothing, whose value comes from outside: the Eye, the time, a breath, a bell'],
            ['Function', 'A named expression with parameters'],
            [
              'Kind',
              'An object that others copy. Changing the kind changes every copy; changing a copy changes only that one',
            ],
            ['Material', 'Some of a form’s values: thin, rough, pale beneath'],
            ['Place', 'A value. Widen its numbers and a point becomes a line, an area, then a volume'],
            ['Field', 'An expression of place: a value everywhere on the land or in the sky'],
            ['Change over time', 'An expression of the time. A mountain growing taller needs nothing new'],
            [
              'Transition',
              'A relationship between two forms’ appearances, with a progress from 0 to 1. See <a href="#transform">Becoming</a>',
            ],
            ['A button, a menu, a selection', 'Forms. An app may still use ordinary ones'],
            ['Saved scene', 'The writing itself. Saving, undo, recovery and sharing all rest on it'],
            [
              'Edit',
              'A change to an input, or to the writing, and so to the graph. Undo removes it. The code calls it a patch',
            ],
            ['The whole experience', 'Every form, queried from the Eye'],
          ],
        ) +
        '<p>The rule for adding to the model: no new basic idea until at least two really different forms need it.</p>' +
        h3('mf-props', 'A property works wherever it has what it needs') +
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
        '<p>Plain ink, silhouette, outline, transparent and glowing. A leaf, a hand and a ring of ink can each be drawn in all five, by day and by night. They are part of how a thing looks, so it can move from one to another without being replaced.</p>' +
        h3('mo-retired', 'The lists this replaces') +
        '<p>Earlier versions of this design named the core six different ways. Each maps onto the model above, and the model is the one to use.</p>' +
        table(
          ['Earlier list', 'Its words, in the model'],
          [
            [
              'Seven ideas (The approach)',
              'value and expression are expressions; domain is a place; demand is attention; contribution is appearance; representation and evaluation are how the machine chooses to answer',
            ],
            [
              'Six ideas (The system)',
              'expression is an expression; field is an expression of place; edit is derived; relationship is a relationship; phenomenon is form; contribution is appearance',
            ],
            ['Three building blocks (Writing a scene)', 'value, expression, object: the author’s column'],
            ['Five parts, one job each (The approach)', 'the three readers and the rule, drawn as boxes'],
            ['Emit, hide, dim, transform', 'examples of the basic operations, which stay open'],
            ['Phenomenon', 'form. One word for one meaning'],
            ['Step, in the runtime', 'node, as the kernel’s code already says. Step means a stage of the plan'],
          ],
        ) +
        h3('words', 'Words used in this document') +
        table(
          ['Word', 'Meaning here'],
          WORDS.map(({ term, meaning }) => [`<b>${term}</b>`, meaning]),
        ),
    },
    {
      kind: 'mid',
      id: 'mf-mid',
      body: decision('ar-relate') + decision('mf-values') + decision('ar-open'),
    },
    {
      kind: 'from',
      id: 'mf-now',
      body:
        table(
          ['Part of the model', 'Today'],
          [
            [
              'Expressions, nodes and edges',
              '<b>Built</b> The kernel, for sky and land. Inputs are still numbered, not named',
            ],
            ['Fields', '<b>Built</b>'],
            ['Edits', '<b>Built</b> For moons'],
            ['Relationships', '<b>Partly</b> One case: a moon lit by another moon'],
            ['Forms with a lasting identity', '<b>Not built</b>'],
            ['Appearance, queried by attention', '<b>Partly</b> For pixels, by the kernel'],
          ],
        ) +
        `<div class="shots">${[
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
