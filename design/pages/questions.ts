import { questionsTable } from '../decide.ts';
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
        questionsTable() +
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
