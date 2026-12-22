import { h3, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'questions',
  title: 'Open questions',
  summary: 'What is still undecided, and where the design came from.',
  short: {
    idea: 'Twenty questions are open. Each has a recommendation, so no one has to wait.',
    example: 'Should grass answer a shadow at once, or slowly? At once, so that the link itself can be judged.',
    today: 'None of these blocks the first step.',
  },

  parts: [
    {
      kind: 'to',
      id: 'oq-list',
      title: 'Questions still open',
      body:
        `
<p>Each has a recommendation, so work can go on until someone decides otherwise.</p>` +
        table(
          ['Question', 'Recommendation', 'Because'],
          [
            [
              'Should the three marks be called Menu, Orient and Thoughts?',
              'Yes',
              '<a href="#ux-names">A newcomer can guess what they do</a>',
            ],
            [
              'Should scrolling look around, and only a pinch zoom?',
              'Yes',
              '<a href="#ux-gesture">Looking is the most common act</a>',
            ],
            [
              'Does grass change at once, or grow over time?',
              'At once, at first',
              'Growth would hide whether the relationship itself works',
            ],
            [
              'How do real distances become felt distances?',
              'Leave metres alone until a thought and a mountain share a scene',
              '<a href="#ph-depth">One case won’t settle the scale</a>',
            ],
            [
              'What does the light of consciousness look like?',
              'Try a faint light that a thought gives to what it is about',
              '<a href="#li-any">It uses a light that reaches one place only</a>',
            ],
            [
              'Do words in the scene speak, or are they the viewer’s own thoughts?',
              'Treat them as the viewer’s unless an author signs them',
              '<a href="#th-companion">Every voice should be known</a>',
            ],
            [
              'Two people: one shared world, or each seeing through the other’s eyes?',
              'Don’t choose yet. Keep <a href="#ar-origin">the Eye’s place explicit</a>',
              'It leaves both possible',
            ],
            [
              'Should sound come before the body?',
              'Yes. Start with one bell',
              'It tests something with no place, at little cost',
            ],

            [
              'Will people see the scene’s text?',
              'Only those who ask. Touch comes first',
              '<a href="#ln-to">The text and the controls are one thing</a>, so nobody is missing anything',
            ],
            [
              'If someone recolours a generated wake, and its rock is removed?',
              'Keep the edit with the rock, and restore both on Undo',
              '<a href="#pn-over">Edits belong to what they were made on</a>',
            ],
            [
              'Which answers first: touch, weather or something close by?',
              'Touch',
              '<a href="#mk-answer">It teaches newcomers that the world can be touched</a>',
            ],
            [
              'Does changing a scene while it is playing need its own notation?',
              'No. Treat a change over time as one more value',
              '<a href="#ln-rules">One way to say each thing</a>',
            ],
            [
              'Which mark for Orient at rest: a compass, or a tiny horizon?',
              'Try both on a phone',
              '<a href="#ux-orient">A dream isn’t navigated by numbers</a>, though some people want them',
            ],
            [
              'If someone chooses one flower, does it still follow its rule?',
              'Yes, until they freeze it. If the rule goes, the flower stays',
              '<a href="#ln-choose">Choosing</a> and <a href="#pn-over">freezing</a> are different wishes',
            ],
            [
              'What if a shared light depends on a private thought?',
              'Ask before exporting, and never send the thought',
              '<a href="#mk-share">A place can give something away too</a>',
            ],
            [
              'Should a wake come from the flow, or be painted?',
              'Build both for one rock, and compare',
              '<a href="#wa-answers">Neither has been shown to be better</a>',
            ],
            [
              'How are the pieces of a mountain matched to the pieces of a word?',
              'Try colour, edges and position, and judge by eye',
              '<a href="#tr-manner">It is a question of beauty</a>, and nothing can settle it on paper',
            ],
            [
              'Are forms, relationships and attention enough for everything?',
              'Treat it as a guess, and test it on the connected scenes',
              '<a href="#ph-three">It would be far simpler, if true</a>',
            ],
            [
              'Is the reference place the sixteen-view coast?',
              'Yes',
              '<a href="#vw-coast">It is already described in full</a>',
            ],
          ],
        ) +
        h3('oq-order', 'When goals conflict') +
        '<p>Choose in this order: simplicity, familiarity, elegance, beauty, then speed. Accessibility, privacy and honesty about errors are never traded.</p>' +
        h3('oq-check', 'A one-page checklist') +
        ul([
          'Phylomorph represents experience. Worlds, bodies and thoughts arise in it.',
          'The Eye is fixed. Turning turns the world, and zoom changes how much is seen.',
          'Any phenomenon can affect another. A place and a shape are optional.',
          'Whatever a person makes can be changed, undone and kept.',
          'Physics is a starting point. The artist can overrule it.',
          'At rest: the scene, three marks, silence.',
          'The first gesture looks around. The view never moves uninvited.',
          'Things transform. They never crossfade, and nothing has to be conserved.',
          'No new basic idea until two different phenomena need it.',
          'Thoughts are private until deliberately shared.',
          'An error says what happened, what still works and what to do.',
          'Use ordinary words. Every gesture also has a button and a key.',
        ]),
    },
    {
      kind: 'mid',
      id: 'oq-src',
      title: 'Where this came from',
      body:
        '<p>This document replaces the following as the statement of the design. They remain as records of the reasoning.</p>' +
        table(
          ['Subject', 'Earlier sources, by title'],
          [
            [
              'Philosophy',
              'Intention: consciousness, not a world · A compiler for subjective experience · Compositional naturalism and procedural painting · A miniature universe of subjective experience',
            ],
            [
              'Matter, form and ink',
              'Matter and form: the design in full · One ink, every look · Ink core, Ink and light, and the guides · Every look, six mechanisms',
            ],
            [
              'Experience',
              'Phylomorph, the experience · A world that answers · Bell & Silence’s rules (a sister app) · Selection affordances · Twelve small explorers',
            ],
            ['Body', 'Human form in the ink language · The human form, with its notes on bones, points and chakras'],
            ['Light and sky', 'Lighting: one light · Light and air · Bodies in the sky · Weather · Look target'],
            [
              'Land',
              'Terrain notes · Spatial detail · Land form and number · The fixed-Eye coast, version 8 · The believable dream',
            ],
            [
              'Water',
              'The water lab · Water vocabulary · Procedural Riverscapes (Peytavie and others, 2019) · Interactive Water Surfaces (Tessendorf, 2004)',
            ],
            ['Plants and wind', 'The natural world · Flows and what they move · Grass and middle-distance notes'],
            [
              'Language',
              'The landscape language: the problem · Form Language 0.2 and its research archive · Landfall’s language, and its review of 15 December',
            ],
            [
              'Architecture and drawing',
              'Persistent perceptual field · Towards zero computation · Bedrock’s architecture review · Landfall, if written today · The engine audit · Rendering rethink · How Landfall works',
            ],
            ['Evidence', 'The notes and measurements kept with each Arising study'],
          ],
        ) +
        '<p>An addendum of 21 December 2026 restored 21 points from earlier conversations, and removed one: that ink is conserved.</p><p>Where sources disagreed, the later decision was used. Where a decision had never been tested, this document says so.</p>',
    },
  ],
};
