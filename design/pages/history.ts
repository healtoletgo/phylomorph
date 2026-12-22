import { arr, B, change, fig, h3, link, mid, rows, svg, table } from '../lib.ts';
import type { Page } from '../page.ts';

const sm = 'style="font-size:14px"';

export const page: Page = {
  id: 'history',
  title: 'How it got here',
  summary: 'What each earlier version taught.',
  short: {
    idea: 'Five foundations in a month each taught something. This one should be repaired, not replaced.',
    example: 'Landfall had a lovely meadow, drawn in five different ways that had to be kept in agreement.',
    today: 'Arising is the fifth, and the simplest.',
    change: 'stop starting again',
    now: 'five foundations in a month',
  },
  weak: {
    grade: 2,
    text: 'Five foundations in a month is a habit, and this document could become the reason for a sixth.',
    settle: { id: 'hi-restart', label: 'repairing this one in place' },
  },
  parts: [
    {
      kind: 'to',
      id: 'hi-to',
      title: 'Proposed: carry the lessons, not the code',
      body:
        h3('hi-question', 'The question that came first') +
        `<blockquote>What is the language of dreams?</blockquote>
<p>Shawn Vincent has been asking this for decades, long before any of the versions below. How do appearances arise, take on meaning through what they are related to, change and dissolve? Buddhist thought on emptiness and dependent arising informs the question. Nobody needs those beliefs, or those words, to enjoy the result.</p>
<p>It also explains why beauty is one of ${link('ph-criteria', 'the criteria')}. Beauty is a way of testing an idea. If a description seems right on paper and the experience feels dead, the description needs another look.</p>` +
        h3('hi-lineage', 'Earlier attempts at the question') +
        table(
          ['Project', 'What it explored', 'What it asks of Phylomorph'],
          [
            [
              '<b>Moksa</b>',
              'Making particular things from a deliberately incomplete description',
              `How much can be left unsaid? ${link('ln-choose', 'Choosing')}`,
            ],
            [
              '<b>SoulScapes</b>',
              'Beings that draw closer with attention, attract or repel, gather, and hold spaces of their own',
              `Can nearness mean importance? ${link('ph-depth', 'Depth')}`,
            ],
            [
              '<b>Dreamfield</b>',
              'Affinity and attention as ways to arrange a field of experience',
              `What belongs near what? ${link('th-layout', 'Layout')}`,
            ],
            [
              '<b>Dreamweaver</b>',
              'Memory that returns by resonance. A dream being can express a memory without putting it into words',
              `Can the world remember with you? ${link('th-recall', 'Recall')}`,
            ],
            [
              '<b>Activity Beings</b>',
              'Intentions nested in one another, which unfold in time and become memories',
              `Is a practice one of these? ${link('pr-score', 'Practices')}`,
            ],
          ],
        ) +
        '<p>These are sources of questions, not features to bring back. Phylomorph has no universal force between things, doesn’t delete fading memories and doesn’t claim to model a mind.</p>' +
        h3('hi-lessons', 'Lessons from each version') +
        `
<p>Phylomorph has been rebuilt several times in under a month. Each version taught something that the next one kept. These lessons should outlast any version.</p>` +
        table(
          ['Lesson', 'Learned from', 'Where it applies'],
          [
            ['Whatever a thing is, describe it in the same way', 'Ink studies', '<a href="#mf-to">Matter and form</a>'],
            [
              'A transformation is one thing changing, never a fade',
              'Ink studies',
              '<a href="#mf-rules">What every transition keeps</a>',
            ],
            [
              'Don’t build everything from the material that lets it change',
              'Ink studies',
              '<a href="#mf-ink">Where ink fits now</a>',
            ],
            ['The easiest gesture belongs to looking around', 'Landfall', '<a href="#ux-gestures">Gestures</a>'],
            [
              'The picture must follow the finger exactly, with no smoothing',
              'Landfall',
              '<a href="#ux-now-good">What to keep</a>',
            ],
            [
              'A line that moves while zooming marks two ways of drawing that disagree',
              'Terrain, Landfall',
              '<a href="#la-scale">Right at every scale</a>',
            ],
            ['Simulated water is hard to direct', 'Water study', '<a href="#wa-compose">Composed water</a>'],
            [
              'Work stays done until what it depends on changes. A fixed Eye never does',
              'Bedrock',
              '<a href="#dr-eye">The fixed Eye</a>',
            ],
            ['Desktop speed doesn’t predict phone speed', 'Every version', '<a href="#pe-eye">Phone timings</a>'],
          ],
        ) +
        h3('hi-origin', 'How the current work began') +
        '<p>At the end of November 2026 there was a meditation app, Bell &amp; Silence. It needed to show that it was listening, waiting or connected without words, so drops of ink were taught to lean, gather and breathe. Hills appeared behind them, then grass, then a seated figure. Within days it was clear that all of these wanted to be one language, and Phylomorph became a project of its own. Both belong to Heal to Let Go.</p>',
    },
    {
      kind: 'mid',
      id: 'hi-mid',
      body:
        change({
          id: 'hi-restart',
          title: 'Stop starting again',
          today:
            'There have been five foundations. Each restart gained clarity and lost grass, water, trees or the body.',
          to: 'Keep Arising’s foundation, and replace parts of it in place.',
          why: 'Its central ideas have held up under review. Its faults can be mended one at a time.',
          alternatives: [
            {
              option: 'Start again with the lessons learned',
              why: 'Tempting, and it would lose the working sky, land, editing and tests.',
            },
            {
              option: 'Return to Landfall, which has more in it',
              why: 'More scenery, on a design that had grown too tangled to change.',
            },
          ],
          note: 'The exception: if <a href="#pl-scene">the connected scene</a> can’t be built without special cases, the foundation is wrong, and that should be admitted early.',
          step: 2,
          key: true,
        }) +
        change({
          id: 'hi-one',
          title: 'Keep one source of design truth',
          today:
            'The design is spread over dozens of notes, web pages and earlier reviews, and some contradict each other.',
          to: 'This document states the design. Older notes keep the reasoning and evidence.',
          why: 'A newcomer can’t tell which of two old pages is current.',
          alternatives: [
            { option: 'Delete the older notes', why: 'Loses the evidence for why things are as they are.' },
          ],
          step: 2,
        }),
    },
    {
      kind: 'from',
      id: 'hi-now',
      body:
        fig(
          svg(
            900,
            190,
            'Timeline from late November to 21 December 2026',
            arr('M20 92H884') +
              rows([
                ['Ink, plants, body', '28 Nov – 6 Dec', 90],
                ['Land, Terrain', '7 – 11 Dec', 250],
                ['Water study', '12 Dec', 400],
                ['Landfall', '13 – 17 Dec', 535],
                ['Bedrock', '17 – 18 Dec', 680],
                ['Arising', 'since 19 Dec', 820],
              ])
                .map(
                  ([a, b, x], i) =>
                    `<circle cx="${x}" cy="92" r="${i === 5 ? 14 : 9}" fill="var(--${i === 5 ? 'coral' : 'violet'})"/>` +
                    mid(x, i % 2 ? 142 : 46, a, B) +
                    mid(x, i % 2 ? 162 : 66, b, sm),
                )
                .join(''),
          ),
          'Dates in 2026.',
        ) +
        table(
          ['Version', 'What it was', 'What it achieved', 'Why it ended'],
          [
            [
              '<b>Ink studies</b>',
              'Separate studies of ink, plants and the body, then joined',
              'Transformation, light through leaves, a posed body',
              'Flat outlines couldn’t become a landscape',
            ],
            [
              '<b>Land and Terrain</b>',
              'A large natural landscape',
              'Weather, rivers, grass, places to visit',
              'Each feature was made in its own way',
            ],
            [
              '<b>Water study</b>',
              'A place to try water',
              'The vocabulary of movements',
              'It was a study. Its ideas moved on',
            ],
            [
              '<b>Landfall</b>',
              'A clean rewrite of the landscape',
              'The richest world so far: meadow, trees, water, clouds, night',
              'Complexity grew back. Grass was drawn five ways',
            ],
            [
              '<b>Bedrock</b>',
              'A fast version in Rust',
              'Proof that the fixed Eye saves enormous work',
              'Frozen when Arising began',
            ],
            [
              '<b>Arising</b>',
              'Descriptions first, pictures second',
              'One kernel for sky, land and editing',
              '<b>Current</b>',
            ],
          ],
        ) +
        '<figure class="pic"><img src="i-landfall.jpg" alt="A meadow and snowy mountain from Landfall"><figcaption>Landfall, the most complete earlier version.</figcaption></figure>',
    },
  ],
};
