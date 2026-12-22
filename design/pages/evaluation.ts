import { arr, B, change, fig, fold, h3, link, mid, svg, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const bar = (n: string, v: number, max: number, c: string) =>
  `<div class="bar"><span>${n}</span><div><i style="width:${(v / max) * 100}%;background:var(--${c})"></i></div><b>${v.toLocaleString('en')}</b></div>`;

export const page: Page = {
  id: 'evaluation',
  title: 'How it runs',
  summary: 'Lazy, and settled early.',
  short: {
    idea: 'Work out nothing until it is asked for, and settle early whatever can’t change.',
    example: 'You move the Sun. The mountains keep their shape and only their colour is worked out again.',
    today: 'The small savings are automatic. The large ones are still made by hand.',
    change: 'let the program find the savings',
    now: 'good at small savings, untried at large ones',
  },
  weak: {
    grade: 2,
    text: 'The largest savings are still made by hand. Whether a program can find them is a hope, with two examples behind it.',
    settle: { id: 'ev-stage', label: 'an automatic split' },
  },
  parts: [
    {
      kind: 'to',
      id: 'ev-to',
      title: 'Proposed: work out less, and later',
      body:
        `<p class="lead">Two old ideas from programming languages do most of the work. Be <b>lazy</b>: work nothing out until something needs it. And <b>do the known part early</b>: when half the answer can’t change, settle that half once.</p>` +
        h3('ev-lazy', 'Lazy: a question comes first') +
        '<p>Nobody asks for “the mountain”. A pixel asks: <em>what do you look like in this direction, for an area this wide, at this moment?</em> Only the parts needed to answer are worked out. A valley behind a ridge is never asked about, so it costs nothing.</p>' +
        table(
          ['Every question carries', 'Because'],
          [
            ['<b>Where</b>: a direction', 'Turning the head only changes which questions are asked'],
            [
              '<b>How finely</b>: the width of view one pixel covers',
              'A pixel may cover one leaf or a square kilometre. Zooming asks for finer answers, and the world stays as it was',
            ],
            [
              '<b>How much it matters</b>',
              'A forest behind thick mist adds almost nothing, and can be skipped. A star is smaller than a pixel, and must never be',
            ],
            [
              '<b>Which property</b>: colour, distance, how windy',
              'A shadow needs to know only what is in the way, not its colour',
            ],
          ],
        ) +
        h3('ev-partial', 'Do the known part early') +
        '<p>Working out what a mountain looks like depends on the land, the Eye, the light and the direction. These don’t all change together. So settle them in order, slowest first, and keep what is left: a <em>smaller question</em>. Programmers call this <b>partial evaluation</b>.</p>' +
        fig(
          svg(
            900,
            300,
            'A large question shrinks at each stage as the land, then the light, then the direction become known',
            `<path d="M20 60H250V240H20Z" fill="var(--dusk)" stroke="currentColor"/><path d="M335 95H545V205H335Z" fill="var(--dusk)" stroke="currentColor"/><path d="M630 122H770V178H630Z" fill="var(--goodbg)" stroke="var(--good)"/><circle cx="855" cy="150" r="22" fill="#f0934f"/>` +
              mid(135, 110, 'The whole question', B) +
              mid(135, 138, 'land, Eye, light,') +
              mid(135, 158, 'and direction') +
              mid(135, 198, 'heights, erosion, sunlight…') +
              mid(440, 130, 'A smaller question', B) +
              mid(440, 156, '“given some light,') +
              mid(440, 176, 'what colour?”') +
              mid(700, 146, 'Smaller still', B) +
              mid(700, 167, 'a stored colour') +
              mid(855, 204, 'the pixel', B) +
              arr('M250 150H331') +
              mid(292, 46, 'the land is known') +
              `<path d="M292 54V140" stroke="currentColor" stroke-dasharray="3 5"/>` +
              arr('M545 150H626') +
              mid(588, 46, 'the light is known') +
              `<path d="M588 54V140" stroke="currentColor" stroke-dasharray="3 5"/>` +
              arr('M770 150H829') +
              mid(800, 270, 'the direction is known') +
              `<path d="M800 254V160" stroke="currentColor" stroke-dasharray="3 5"/>`,
          ),
          'Moving the Sun returns to the middle box, not the first. Turning the head with the Sun still needs only the last one.',
        ) +
        table(
          ['Knowing more lets the program…', 'For example'],
          [
            ['<b>Calculate</b> it now', 'The Sun’s position, for this date and hour'],
            ['<b>Simplify</b> it', 'Snow with a strength of zero vanishes from the formula'],
            ['<b>Leave it out</b>', 'A tree behind you needs no thought'],
            ['<b>Change what it’s made of</b>', 'A mountain becomes just the slopes that can be seen from the Eye'],
            ['<b>Stand something in for it</b>', 'A distant forest becomes a textured outline'],
            ['<b>Find a shorter route</b>', 'A search along a ray becomes one sum'],
          ],
        ) +
        '<p>The last three are the powerful ones. They don’t speed up the same work, they replace it with different work that gives the same answer.</p>' +
        h3('ev-tree', 'One tree, at every size') +
        table(
          ['How wide it looks', 'What answers the question'],
          [
            ['A tenth of a pixel', 'A little added green'],
            ['5 pixels', 'An outline'],
            ['30 pixels', 'A crown and a trunk'],
            ['150 pixels', 'The main branches'],
            ['2,000 pixels', 'Single leaves, and bark'],
            ['10,000 pixels', 'Leaf veins, moss, insects'],
          ],
        ) +
        '<p>One description gives all of these. Someone still has to design a <em>beautiful</em> distant forest: no program can invent that. But choosing the right version for the moment is the same decision for trees, stars, sand and snow, so it should be made in one place.</p>' +
        h3('ev-memory', 'Keep only what earns its keep') +
        '<p>Any answer can be kept in case it is asked again. Keeping isn’t free: it takes memory, and it can go out of date. So a result is kept only when the time it will save is more than the time it takes to make.</p>' +
        table(
          ['What can be kept', 'To use it', 'Memory'],
          [
            ['Nothing: just the formula', 'Varies', 'Almost none'],
            ['A shorter formula', 'Low', 'Very little'],
            ['An index of where to look', 'Low', 'Some'],
            ['A map of values, such as heights', 'Very low', 'Moderate'],
            ['The finished picture', 'Almost nothing', 'Large, and wrong after any change'],
          ],
        ) +
        h3('ev-jobs', 'Two kinds of author') +
        '<p>The program can’t discover every shortcut from a formula alone. So two people share the work.</p>' +
        table(
          ['Who', 'What they provide'],
          [
            ['<b>The author of a scene</b>', 'Things, and how they relate'],
            [
              '<b>The author of a library</b>',
              'What a grass or a mountain is, with hints: how far it can reach, how to find its parts quickly, what it looks like from far away and how wrong that might be',
            ],
          ],
        ) +
        '<p>The program chooses between the valid ways to answer. The scene’s author never sees the hints.</p>' +
        fold(
          'Questions this has to answer',
          ul([
            'Which inputs stay fixed for a scene, a patch, one thing, a moment, a view or a single sample?',
            'Do a check of one point and the full picture agree, within a stated tolerance?',
            'Can the program say why it kept something, what it cost to make and store, and what will make it out of date?',
          ]) +
            '<p><b>How to compare.</b> Try working directly against settled, indexed and stored versions. Turn, relight, edit the land and move a thought, each on its own. Count the time to build, first and repeat runs, the slowest cases, memory and visible error. Fewer steps alone prove little.</p>',
        ),
    },
    {
      kind: 'mid',
      id: 'ev-mid',
      body:
        change({
          id: 'ev-stage',
          title: 'Let the program find the split by itself',
          today:
            'The kernel already separates “once per change” from “once per pixel”. The bigger split, between a surface and its colour, was made by hand for two scenes.',
          to: 'The program reads which values each formula depends on, and splits it by how often those change: shape, place, light, view, pixel.',
          why: 'By hand, every new thing needs an expert to decide what to keep, and mistakes show as pictures that are out of date.',
          alternatives: [
            {
              option: 'Keep splitting by hand',
              why: 'Reliable for a few scenes, and exactly the kind of special code this design wants to avoid.',
            },
            {
              option: 'Build a clever optimiser now',
              why: 'It would be guessing. Start with the few splits already measured.',
            },
          ],
          step: 4,
          key: true,
        }) +
        change({
          id: 'ev-keep',
          title: 'Say what every kept result depends on',
          today: 'Some kept results are cleared by hand, when a programmer remembers to.',
          to: 'Each one names what it was made from, how large it is and what it saves. When any source changes, it is dropped automatically.',
          why: 'An out-of-date result is a silent fault: the picture looks fine, and is wrong.',
          alternatives: [
            { option: 'Clear everything on every change', why: 'Always right, and throws away the main saving.' },
          ],
          note: 'It also makes waste visible: a result that is never used again can be found and removed.',
          step: 3,
        }) +
        change({
          id: 'ev-ask',
          title: 'Let one thing ask another for any property',
          today: 'A pixel can ask the land for its colour. Grass can’t ask how shaded it is.',
          to: 'The same question works for height, shade, wind, wetness or colour, from anything to anything.',
          why: `It is what ${link('ar-relate', 'relationships')} need underneath.`,
          alternatives: [
            { option: 'Give each pair its own connection', why: 'Ten kinds of thing would need up to ninety.' },
          ],
          step: 4,
          key: true,
        }) +
        change({
          id: 'ev-live',
          title: 'Never let speed freeze the world',
          today: 'Settling things early makes them cheap, and also makes them fixed.',
          to: 'What a thing <em>is</em> stays separate from what has been settled about it. When a mountain begins to dissolve, its settled parts are let go.',
          why: `A stored mountain can’t ${link('mf-change', 'become a flower')}. Speed must not quietly rule out the founding idea.`,
          alternatives: [
            {
              option: 'Settle everything, and rebuild on any change',
              why: 'Fast at rest, with a pause just when something wonderful is happening.',
            },
          ],
          step: 3,
        }),
    },
    {
      kind: 'from',
      id: 'ev-from',
      body:
        '<p>Counting the steps in Arising’s own formulas shows how much each idea already saves.</p>' +
        bar('Headland colour, worked out from nothing', 1652, 1652, 'coral') +
        bar('The same, once the surface is known', 621, 1652, 'good') +
        `<p class="cap">Steps for each pixel.</p>` +
        table(
          ['In First light, the simplest scene', 'Steps'],
          [
            ['In the whole formula', '474'],
            ['Found to be useless, and dropped', '40'],
            ['Done once for each change', '86'],
            ['Left for every pixel', '176'],
            ['Extra when the view turns', '0'],
            ['Extra when the Sun moves', '79'],
          ],
        ) +
        '<p>These count operations. They aren’t timings, and some are skipped as the picture is drawn.</p>' +
        table(
          ['Idea', 'Standing'],
          [
            ['Work out only what is asked', '<b>Built</b> for pixels'],
            ['Drop useless steps, and settle constants', '<b>Built</b>'],
            ['Separate “once per change” from “per pixel”', '<b>Built</b>'],
            ['Separate the surface from its colour', '<b>Partly</b> By hand, in two scenes'],
            ['Settle by place, by light or by view automatically', '<b>None</b>'],
            ['Rebuild only the part that changed', '<b>None</b>'],
          ],
        ) +
        h3('ev-lesson', 'A lesson worth keeping') +
        '<p>In Bedrock, remembering the <em>distance</em> to the land skipped more than 99% of the searching, and made no measurable difference on the phone: 9 milliseconds before and after. Remembering the <em>colour</em> cut the same picture from 2.56 to 0.90 milliseconds on a desktop computer. Settling something early only helps if it removes the slow part. That can only be learned by measuring.</p>',
    },
  ],
};
