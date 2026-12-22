import { arr, B, box, change, fig, h3, link, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const st = (y: number, t: string, s: string, k: string, r: [string, string]) =>
  box(20, y, 520, 58, t, s, k) + txt(570, y + 26, r[0], B) + txt(570, y + 46, r[1]);

export const page: Page = {
  id: 'approach',
  title: 'The approach',
  summary: 'The ideas that decide how it is built.',
  short: {
    idea: 'The cost should follow what is new to see, and not the size of the world.',
    example: 'A meadow that hasn’t moved costs the same whether it has a thousand blades or a billion.',
    today: 'True for still land and sky. Untested for anything that moves.',
    change: 'measure the work, and find the limits',
    now: 'proven for things that stand still',
  },
  weak: {
    grade: 1,
    text: 'Everything that proves this approach stands still. Wind changes every blade at once, which is its worst case.',
    settle: { id: 'ap-break', label: 'four hard cases' },
  },
  parts: [
    {
      kind: 'to',
      id: 'ap-to',
      title: 'Proposed: have less to do',
      body:
        `<blockquote>Make the cost follow what is new to see, and not the size of the world.</blockquote>
<p>A meadow with a billion blades that haven’t moved should cost no more than one with a thousand. Most graphics systems work the other way: they redraw everything, sixty times a second, and get faster by drawing less well. Phylomorph tries to have less to do.</p>
<p>The measure to improve is therefore <b>how much is worked out for each new thing a person can notice</b>. A still scene should cost nothing. A small change should cost a little.</p>` +
        h3('ap-three', 'Three things kept apart') +
        fig(
          svg(
            900,
            170,
            'What a thing is, how it appears, and how much work is done now, as three separate boxes',
            box(20, 30, 260, 100, 'What a thing is', 'a billion blades of grass,|described in one line', '') +
              box(320, 30, 260, 100, 'How it appears', 'a green shimmer|on a far hillside', '') +
              box(620, 30, 260, 100, 'Work done now', 'a few steps for each|pixel that changed', '') +
              arr('M280 80H316') +
              arr('M580 80H616'),
          ),
          'Existing doesn’t mean being calculated. A thing can be fully described, in every detail, without any of it being worked out.',
        ) +
        h3('ap-stack', 'Five parts, one job each') +
        fig(
          svg(
            900,
            390,
            'Five layers from the scene language at the top to the compositor at the bottom, with how much of each exists',
            st(10, 'A scene language', 'says what is meant', 'open', ['Not in Arising', 'Writing a scene']) +
              st(86, 'A lazy evaluator', 'works out only what is asked for', 'half', [
                'Built for pixels',
                'How it runs',
              ]) +
              st(162, 'A compiler that specialises', 'does the known part early', 'half', [
                'Partly, and partly by hand',
                'How it runs',
              ]) +
              st(238, 'A handler of scale', 'gives each distance the right detail', 'half', [
                'Only for stored land',
                'Plants, Land',
              ]) +
              st(314, 'A compositor for one Eye', 'puts the picture together by direction', 'good', [
                'Built',
                'Drawing',
              ]) +
              [68, 144, 220, 296].map((y) => arr(`M280 ${y}V${y + 16}`)).join(''),
          ),
          'A green box is built, a green outline partly built, a dashed outline not built. An ordinary renderer is only the last of these.',
        ) +
        '<p>In one phrase: not a graphics engine, but <b>a compiler for experience</b>. It takes a description of what could be felt and seen, and turns it into the least work that shows it.</p>' +
        h3('ap-limits', 'The limits are what make it possible') +
        '<p>Each of these looks like something given up. Each one buys something larger.</p>' +
        table(
          ['Limit', 'What it gives', 'What it costs'],
          [
            [
              '<b>The Eye never moves</b>',
              'Hidden land is found once, and stays found until the land changes. Land can be stored finely nearby and coarsely far away',
              'No walking. A new place is a new scene',
            ],
            [
              '<b>A description only describes</b>',
              'It can be reordered, split, kept or skipped safely',
              'Anything with a memory, such as ink that answers a finger, needs a separate place',
            ],
            [
              '<b>No open-ended loops</b>',
              'Every picture is certain to finish, and can’t get stuck in a loop',
              'Grass and forests need another way to be described',
            ],
            [
              '<b>One number for each living thing</b>',
              'A whole forest saves in a few characters, and never changes by itself',
              'A different-looking tree means a different number or a written change',
            ],
            [
              '<b>Phone first</b>',
              'What works there works anywhere',
              'Methods that suit large computers are ruled out',
            ],
            [
              '<b>Quality is never lowered</b>',
              'Forces the search for work to remove',
              'Some things simply have to wait for a better idea',
            ],
            [
              '<b>Nature is a library</b>',
              `Anything can be ${link('painting', 'painted against nature')}`,
              'Consequences that physics would give for free must be described',
            ],
            ['<b>WebGPU only</b>', 'One way to draw, done well', 'Older browsers see an explanation, not a scene'],
          ],
        ) +
        h3('ap-order', 'The order to try things in') +
        ul([
          '<b>Remove it.</b> Is this work needed to make the picture?',
          '<b>Do it once.</b> Will the same answer be wanted again?',
          '<b>Do less.</b> Would a coarser answer look exactly the same here?',
          '<b>Do it faster.</b> Only now tune the code.',
        ]) +
        h3('ap-seven', 'How few ideas could it need?') +
        '<p>The aim is a core of about seven, with everything else in libraries. These are questions to test each new feature against. They aren’t a list of parts to build.</p>' +
        table(
          ['Idea', 'The question it asks'],
          [
            ['Value', 'What is known?'],
            ['Expression', 'How does one thing follow from another?'],
            ['Domain', 'Where does this apply?'],
            ['Demand', 'What is being asked, and how finely?'],
            ['Contribution', 'What does it add to the experience?'],
            ['Representation', 'What other form could give the same answer?'],
            ['Evaluation', 'What is the least work that answers it?'],
          ],
        ) +
        h3('ap-signs', 'How to tell it’s going well') +
        '<p>Hundreds of lines of careful machinery for a small gain in speed means an opportunity was missed. Finding a fact about this world that <em>deletes</em> hundreds of lines, removes work and makes scenes easier to write means something true was found. The fixed Eye was one. There are probably more.</p>' +
        h3('ap-settled', 'Settled, until something changes') +
        `<blockquote>Everything stays settled for as long as the facts it depends on stay the same.</blockquote>
<p>This is the deeper rule. The fixed Eye is its best example, because it is a fact that never changes. But what the Eye can <em>see</em> also depends on the land.</p>` +
        table(
          ['When…', 'This must be worked out again'],
          [
            ['The head turns', 'Nothing about what hides what'],
            ['A mountain dissolves', 'Whatever it was hiding'],
            ['Grass grows, or a tree sways', 'What is behind its edges'],
            ['Something solid turns clear', 'Everything behind it'],
          ],
        ) +
        '<p>Only what depended on the change is reopened. The rest stays settled.</p>',
    },
    {
      kind: 'mid',
      id: 'ap-mid',
      body:
        change({
          id: 'ap-count',
          title: 'Count the work, as well as the time',
          today: 'Progress is judged by milliseconds for one picture.',
          to: 'For turning, zooming, moving the Sun and editing, also record how much was worked out again.',
          why: 'A fast computer hides waste. A count shows that turning the head recalculated something that hadn’t changed.',
          alternatives: [
            {
              option: 'Trust the frame rate',
              why: 'It says that something is slow, and not what was done needlessly.',
            },
          ],
          step: 2,
          key: true,
        }) +
        change({
          id: 'ap-break',
          title: 'Find where the approach stops working',
          today: 'Its successes are all still things: sky, rock, haze.',
          to: 'Try the four hardest cases on purpose, and write down what each one breaks.',
          why: 'A method is understood when its limits are known. Discovering them inside a large world is expensive.',
          alternatives: [{ option: 'Assume it extends', why: 'It has held so far, on easy cases.' }],
          note: `Grass is many small moving things. Wind changes everything at once. Water shows other things in itself. A second person has a second Eye. ${link('dr-grass', 'Grass goes first')}.`,
          step: 3,
          key: true,
        }),
    },
    {
      kind: 'from',
      id: 'ap-from',
      body:
        table(
          ['Part of the approach', 'Today'],
          [
            ['The Eye never moves', '<b>Built</b> and relied on everywhere'],
            ['Hidden land skipped', '<b>Built</b> About two thirds of the mountains are never considered'],
            ['A still scene costs nothing', '<b>Built</b>'],
            ['Moving the Sun reuses the land', '<b>Built</b> for mountains and headland'],
            ['Turning reuses earlier work', '<b>None</b> Both drawing stages repeat'],
            ['Scenes written in a language', '<b>None</b>'],
            ['Moving things', '<b>None</b> The method is untested on them'],
          ],
        ) +
        '<p>Older versions show why this matters. Landfall spent weeks making its meadow cheaper without losing its look. Most blades it prepared were thrown away before reaching the screen.</p>',
    },
  ],
};
