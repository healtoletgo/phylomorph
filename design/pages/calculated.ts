import { arr, box, change, fig, h3, link, svg, table } from '../lib.ts';
import type { Page } from '../page.ts';

const S = 'https://phylomorph.healtoletgo.com/';

const WORK = [
  'The shape of the land',
  'Which land can ever be seen',
  'What each pixel is looking at',
  'Its colour, in this light and air',
];

const DO: [string, number[], string, string, string][] = [
  ['Leave it alone', [0, 0, 0, 0], 'Nothing is drawn. The last picture is still right.', 'Nothing', 'now'],
  [
    'Move the Sun',
    [0, 0, 0, 1],
    'Only the colours are worked out again. The mountains keep their shape.',
    '2 KB',
    'now',
  ],
  [
    'Lower the snow',
    [0, 0, 0, 1],
    'Snow is a matter of colour here, so it costs the same as moving the Sun.',
    '2 KB',
    'now',
  ],
  ['Turn or zoom', [0, 0, 1, 1], 'Each pixel looks somewhere new. The land itself is untouched.', '2 KB', 'now'],
  [
    'Raise the land',
    [1, 1, 1, 1],
    'Its shape has changed, so everything after it has too. This is the dear one.',
    '3,300 KB',
    'now',
  ],
  ['Take a breath', [0, 0, 0, 1], 'Not built. If mist follows the breath, only the air should change.', '', 'then'],
  [
    'Close a flower',
    [0, 0, 2, 2],
    'Not built. Only the pixels showing the flower, and its shadow, should change.',
    '',
    'then',
  ],
];

const DO1 = DO[1];
if (!DO1)
  throw new Error('design/pages/calculated.ts: the table of what each action costs has no second row (Move the Sun)');

export const page: Page = {
  id: 'calculated',
  title: 'How one experience is calculated',
  summary: 'From a sentence to a pixel, with nothing wasted.',
  short: {
    idea: 'Start from what someone just asked to see, and work out only what that needs.',
    example: 'Move the Sun, and the mountains are recoloured but never reshaped.',
    today: 'It works for the land and sky. Some of it is still arranged by hand.',
    change: 'let anyone see the work',
    now: 'the kernel does half of it by itself',
  },
  weak: {
    grade: 2,
    text: 'Half of what is claimed here is still arranged by hand for one landscape. The clever part may turn out to be the arranging.',
    settle: { id: 'ev-stage', label: 'an automatic split' },
  },
  parts: [
    {
      kind: 'to',
      id: 'ca-to',
      title: 'Proposed: start from what is asked',
      body:
        `<p class="lead">A scene can be described far more richly than it ever needs to be worked out. What is calculated depends on what somebody just asked to see.</p>` +
        h3('ca-write', 'What was written') +
        `<pre>mountain   shape = alpine
           snow above 1700 m
Sun        afternoon
flower     within reach, unfolding
valley     mist follows the breath</pre><p>The mountain, the snow and the Sun exist today, set with sliders. The flower, the mist and this way of writing them don’t.</p>` +
        h3('ca-try', 'Change something') +
        `<p>Choose a change, and see what has to be done again. The first five were counted in <a href="${S}arising/?eye">The Eye</a>.</p>
<div class="calc" id="calc"><div class="does" role="group" aria-label="Change something">${DO.map(([t, , , , w], i) => `<button type="button" data-i="${i}" aria-pressed="${i === 1}"${w === 'then' ? ' class="then"' : ''}>${t}</button>`).join('')}</div>
<ol>${WORK.map((w, i) => `<li data-w="${DO1[1][i]}"><span>${w}</span> <b>${DO1[1][i] ? 'worked out again' : 'kept'}</b></li>`).join('')}</ol><p class="says" role="status">${DO1[2]} <span>Sent to the graphics chip: ${DO1[3]}.</span></p></div>
<script type="application/json" id="calc-data">${JSON.stringify(DO.map(([, w, s, b]) => [w, s, b]))}</script>
<p class="cap">Counted on a desktop computer, 21 December 2026, by asking the app what it had done after each change. These are counts of work and not timings.</p>` +
        h3('ca-path', 'From a sentence to a pixel') +
        fig(
          svg(
            900,
            330,
            'Writing becomes dependencies, which are reduced by what is known and by what is asked, and only the remainder is calculated',
            box(20, 30, 190, 74, 'What was written', 'forms and|relationships', 'soft') +
              arr('M212 67H246') +
              box(250, 30, 190, 74, 'What needs what', 'followed back from|the question') +
              arr('M442 67H476') +
              box(480, 30, 190, 74, 'Settle the known', 'and drop what|makes no difference') +
              arr('M672 67H706') +
              box(710, 30, 170, 74, 'What is left', 'a small formula', 'good') +
              arr('M795 106V146') +
              box(690, 150, 190, 70, 'Asked by the Eye', 'this way, this finely') +
              arr('M688 185H654') +
              box(460, 150, 190, 70, 'Graphics chip', 'once for each pixel') +
              arr('M458 185H424') +
              box(230, 150, 190, 70, 'The picture', '', 'good') +
              box(460, 252, 190, 60, 'Kept for next time', '') +
              arr('M555 222V248') +
              arr('M652 282H785V224', 'if it still holds', 720, 302),
          ),
          'It starts from the question and works backwards. Whatever the question doesn’t need is never reached.',
        ) +
        h3('ca-small', 'The question worth weeks of work') +
        `<blockquote>Given a rich, stable world and one fixed Eye, how small can the remaining work become, as someone turns, zooms, notices something, or changes one relationship?</blockquote>
<p>Most of what is unusual about Phylomorph, as a piece of engineering, is an attempt to answer that.</p>` +
        table(
          ['Something can be…', 'So it needs'],
          [
            ['written down, and never looked at', 'Nothing at all'],
            ['seen directly', 'Its appearance, as finely as a pixel can show'],
            ['out of sight, but casting a shadow', 'Only where it blocks the light'],
            ['seen only in a reflection', 'A second question, from the water'],
            ['opened up and inspected', 'Its whole description'],
          ],
        ) +
        h3('ca-angle', 'A mountain may never need to be solid') +
        `<p>Because it is only ever seen from one place, a far mountain could be a skyline and a few layers of slope, each made finer when looked at closely. A leaf in the hand needs something quite different. Both are allowed.</p>
<p>A reflection is a question too, and an author can ask a strange one. A river can reflect the stars at noon. A pool can hold a mountain that is no longer there.</p>`,
    },
    {
      kind: 'mid',
      id: 'ca-mid',
      body: change({
        id: 'ca-show',
        title: 'Show what had to be calculated',
        today: 'The app already counts what it redoes. The counts are in a report that only a programmer would open.',
        to: 'One switch, <b>Show the work</b>. What was kept stays quiet, and what was redone lights up. Touch it to see what caused it.',
        why: 'It would be a way to find faults, a way to make things faster and a way to explain the idea. It would also show at once whether the idea is working.',
        alternatives: [
          { option: 'A graph of drawing time only', why: 'Says that something was slow, and not why.' },
          {
            option: 'Leave it to outside tools',
            why: 'They show the graphics chip’s work, and know nothing of mountains or breath.',
          },
        ],
        note: `It answers the same question as ${link('re-why', 'asking why')}, with the cost added.`,
        step: 2,
        key: true,
      }),
    },
    {
      kind: 'from',
      id: 'ca-from',
      body:
        table(
          ['Step', 'Who does it today'],
          [
            ['Follow back from the question, and drop the rest', '<b>Built</b> The kernel does it'],
            ['Settle what can be settled once for each change', '<b>Built</b> The kernel does it'],
            ['Turn what is left into a program for the graphics chip', '<b>Built</b> The kernel does it'],
            ['Separate finding a surface from colouring it', '<b>Partly</b> Arranged by hand'],
            ['Keep a result, and know when it is out of date', '<b>Partly</b> Arranged by hand'],
            ['Work out which land can ever be seen', '<b>Partly</b> By a method written for land alone'],
            ['Redo only the part of the picture that changed', '<b>None</b>'],
          ],
        ) +
        '<p>That difference is the honest measure of progress. The more of this table the kernel does by itself, the closer the idea is to being true.</p>',
    },
  ],
};
