import { h3, link, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'review',
  title: 'Findings',
  summary: 'The strongest arguments against this design, and the answers.',
  short: {
    idea: 'The idea is strong and mostly untested. The largest risks are lost work, and claims nobody has tried on a newcomer.',
    example: 'The founding statement promises that things transform, and the first plan never tested it.',
    today: 'Twelve objections are answered here. Three can only be settled by building.',
    now: 'what was checked, and what wasn’t',
  },
  weak: {
    grade: 2,
    text: 'This review was made by the same hands that shaped the design. It will have missed what they can’t see.',
    settle: { id: 'pl-people', label: 'people from outside' },
  },
  parts: [
    {
      kind: 'to',
      id: 'rv-to',
      title: 'What a hard look at this design found',
      body:
        `
<p>This review argued against the design as strongly as it could, including against its own earlier advice. The most serious points come first.</p>` +
        table(
          ['Objection', 'Verdict', 'What was done'],
          [
            [
              '<b>People can lose their work</b>',
              'True, and the most urgent fault. Seen in the browser',
              'It is <a href="#pl-steps">step 1</a>',
            ],
            [
              '<b>The plan never tested the founding claim</b>',
              'True. It tested light, and the claim is about transformation',
              'A <a href="#pl-second">second scene</a> was added',
            ],
            [
              '<b>Nobody outside the project has used it</b>',
              'True. Every claim about newcomers is a guess',
              '<a href="#pl-people">Watch five people</a> after step 1',
            ],
            [
              '<b>“One description for everything” may be impossible</b>',
              'Unknown. Grass is where it is most likely to fail',
              '<a href="#dr-grass">Test it on one patch</a>, and accept the answer',
            ],
            [
              '<b>Relationships were called unproven when one already works</b>',
              'True. Moons already refer to each other safely',
              '<a href="#ar-relate">Extend that</a>, and don’t replace it',
            ],
            [
              '<b>Performance was praised without evidence</b>',
              'True. The main scene has never been timed on a phone',
              'The rating was removed. <a href="#pe-eye">Timing</a> comes before grass',
            ],
            [
              '<b>“Leave the operations open” could go on for ever</b>',
              'True',
              'A <a href="#ar-open">deadline</a>: decide after two scenes',
            ],
            [
              '<b>“You can make anything” is false today</b>',
              'True. A person can add a moon',
              '<a href="#mk-forms">A library of kinds</a>, then new ones',
            ],
            [
              '<b>Private notes are less private than they seem</b>',
              'Partly true. They stay on the device, but unprotected',
              '<a href="#th-private">Say so, and make copies easy</a>',
            ],
            [
              '<b>The vision promises much more than exists</b>',
              'True: sound, a body, companions, other people',
              'Every page now says what is built',
            ],
            [
              '<b>It keeps being restarted</b>',
              'True. Five foundations in a month',
              '<a href="#hi-restart">Mend this one in place</a>',
            ],
            [
              '<b>Ink was becoming a law of nature</b>',
              'True. It was said to be conserved, and dreams conserve nothing',
              'That rule is gone. Ink is now <a href="#mf-ink">one manner of change</a> among several',
            ],
            [
              '<b>The language is vague where it is hardest</b>',
              'True. “Half as tall in the shade” has at least six meanings',
              '<a href="#ln-context">They are listed</a>, with defaults to test',
            ],
            [
              '<b>A thought was given one place</b>',
              'True. It has a subject, a remembered place and a place on screen',
              '<a href="#th-where">Five separate meanings</a>',
            ],
            [
              '<b>“Every property works on everything” promises too much</b>',
              'True',
              '<a href="#mf-props">Wherever it has what it needs</a>',
            ],
            [
              '<b>The fixed Eye doesn’t settle everything once</b>',
              'True. A mountain that dissolves uncovers what it hid',
              '<a href="#ap-settled">Settled until something changes</a>',
            ],
            [
              '<b>Saving first and the language later means building twice</b>',
              'Likely',
              'The saved scene is now <a href="#ln-one">the language’s first version</a>',
            ],
            [
              '<b>Two of its own statements disagree</b>',
              'True. Is the viewer standing in the world, or not?',
              '<a href="#ph-one">A rule for each use</a>',
            ],
          ],
        ) +
        h3('rv-strong', 'What survived') +
        ul([
          '<b>The fixed Eye.</b> It makes the philosophy concrete and the drawing fast. Very few ideas do both.',
          '<b>The kernel.</b> Small, exact, and checked against a second calculation.',
          '<b>The quiet screen.</b> Three marks and a landscape.',
          '<b>Physics as a starting point.</b> The pink snow already shows that it can work.',
          '<b>The skies.</b> They are beautiful now.',
        ]) +
        h3('rv-second', 'What a later reading changed') +
        '<p>An outside critic then read the whole document and argued that it explained the parts and hid the excitement. That was right.</p>' +
        table(
          ['It said', 'Answer'],
          [
            [
              'Say what this is, and why anyone would want it, on the first page',
              `<b>Yes</b> ${link('overview', 'The overview')} was rewritten`,
            ],
            ['Drop matter as a foundation', `<b>Yes</b> ${link('forms', 'Forms and appearances')} replaced it`],
            [
              'Show how one experience is calculated',
              `<b>Yes</b> ${link('calculated', 'A page of its own')}, with counts from the running app`,
            ],
            [
              'Put one extraordinary plant before a meadow',
              `<b>Partly</b> ${link('pa-flower', 'The plant comes first')}. The patch of grass stays, because a single plant can’t show whether huge numbers work`,
            ],
            ['Begin the body with one hand', `<b>Yes</b> ${link('bo-first', 'After breath')}`],
            [
              'Bring the companion forward',
              `<b>Partly</b> ${link('th-comp', 'Into one small scene')}, once undo works there`,
            ],
            [
              'Four weeks: the machine, the plant, the answering world, a meditation',
              `<b>Yes</b> ${link('pl-weeks', 'As time limits, and not promises')}. Saving still comes first`,
            ],
            [
              'Seven founding concepts: form, situated form, appearance, relationship, transformation, experience, demand',
              `<b>No</b> Three do the work, and ${link('mf-few', 'the rest can be made from them')}`,
            ],
          ],
        ),
    },
    {
      kind: 'mid',
      id: 'rv-mid',
      title: 'What would prove it wrong',
      body: table(
        ['If this happens…', 'Then…'],
        [
          [
            'Grass, shadow or thought needs a special path in the first scene',
            'If only the <em>drawing</em> is special, nothing is wrong. If it has to be <em>described</em> differently, one language is not enough: accept two, and connect them',
          ],
          [
            'The second scene shares no operations with the first',
            'Light and transformation are two systems. Say so, and keep both small',
          ],
          [
            'Turning with shadow and grass takes over 16.7 ms on a phone',
            'Reconsider how the picture is made before adding more',
          ],
          ['New visitors don’t find that they can touch anything', 'The three marks are too quiet'],
          [
            'Visitors see a pretty landscape and nothing more',
            'The philosophy isn’t reaching them. Bring <a href="#ph-thought">thoughts into the scene</a> sooner',
          ],
        ],
      ),
    },
    {
      kind: 'from',
      id: 'rv-now',
      body: ul([
        'The code, tests and design notes were read, and the largest claims were checked in a browser.',
        'Two independent reviews were made, one of the technology and one of the experience. Outside critics then challenged the results three times.',
        'Phone timings come from earlier runs on one iPhone.',
        '<b>Not tested:</b> screen readers, a physical trackpad, other phones, long sessions, or anyone new to the project.',
        'Pictures marked as earlier versions show work that isn’t in Arising. The six phone screens under Experience are sketches.',
      ]),
    },
  ],
};
