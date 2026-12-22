import { decision } from '../decide.ts';
import { arr, B, box, fig, h3, rows, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'architecture',
  title: 'The system',
  summary: 'How a saved description becomes an experience.',
  short: {
    idea: 'Save what a person meant. Work out what is seen from that, whenever it is needed.',
    example: 'The file says “this shadow falls toward the Sun”. The pixels are worked out fresh each time.',
    today: 'The part that draws is sound. The part that saves doesn’t exist.',
    change: 'one saved scene, and links between things',
    now: 'four programs on one good core',
  },
  parts: [
    {
      kind: 'to',
      id: 'ar-to',
      title: 'Proposed: save what was meant, then work out what is seen',
      body:
        `
<p>The design has two halves. One is a saved scene: an ordinary file that records what a person made. The other works out what the Eye sees. Keeping them apart means the picture can be thrown away and rebuilt at any time, and nothing is lost.</p>` +
        fig(
          svg(
            900,
            450,
            'Proposed architecture: edits change a saved scene, which is compiled through open operations into expressions, and drawn',
            `<rect x="8" y="8" width="330" height="434" rx="8" fill="none" stroke="var(--good)" stroke-width="2"/>` +
              txt(24, 36, 'What was meant (saved)', B) +
              box(24, 56, 120, 82, 'Edit', 'one change,|one undo', 'half') +
              arr('M146 97H190') +
              box(194, 56, 128, 82, 'Saved scene', 'things and how|they relate', 'open') +
              arr('M258 140V190') +
              box(194, 194, 128, 72, 'Storage', 'this device,|or a file', 'open') +
              txt(24, 316, 'It might say:', B) +
              txt(24, 342, 'a mountain here') +
              txt(24, 366, 'warmth, everywhere') +
              txt(24, 390, 'this light reaches only that grass') +
              `<rect x="392" y="8" width="500" height="434" rx="8" fill="none" stroke="currentColor" stroke-width="1.5"/>` +
              txt(408, 36, 'What is experienced (worked out)', B) +
              arr('M324 97H406') +
              box(410, 56, 290, 82, 'Basic operations', 'to be found by experiment', 'open') +
              box(750, 56, 126, 82, 'The Eye', 'direction, zoom,|time', 'good') +
              arr('M748 97H704') +
              arr('M555 140V190') +
              box(410, 194, 290, 72, 'Expressions', 'small formulas with one meaning', 'good') +
              arr('M555 268V318') +
              box(
                410,
                322,
                466,
                82,
                'How it is drawn',
                'for each pixel, worked out once and kept, or as many small|shapes: chosen by cost, never changing the meaning',
                'half',
              ),
          ),
          '<b class="k good">Green</b> is built. <b class="k half">A green outline</b> is partly built. <b class="k open">Dashed</b> is not built yet.',
        ) +
        h3('ar-ideas', 'The six ideas it rests on') +
        table(
          ['Idea', 'Meaning', 'Standing'],
          [
            [
              '<b>Expression</b>',
              'A small formula over named inputs: a number, a direction or a yes/no',
              'In use. Inputs are still numbered, not named',
            ],
            ['<b>Field</b>', 'A formula with a value everywhere on a surface or in the sky', 'In use'],
            ['<b>Edit</b>', 'The only way to change the saved scene. The code calls it a patch', 'In use, for moons'],
            ['<b>Relationship</b>', 'One thing reading another', 'In use, for one case: a moon lit by another moon'],
            [
              '<b>Phenomenon</b>',
              'Anything a person makes, with a lasting identity. A place and a shape are optional',
              'Unproven',
            ],
            ['<b>Contribution</b>', 'What a phenomenon does to the picture', 'Unproven'],
          ],
        ) +
        '<p><b>The rule for adding a seventh:</b> no new basic idea until at least two really different phenomena need it.</p>' +
        h3('ar-clocks', 'Do each piece of work as rarely as possible') +
        table(
          ['When this changes', 'Redo only'],
          [
            ['The land is reshaped', 'The shape, and what can be seen of it'],
            ['The Sun moves', 'Colour, and shadows'],
            ['The view turns or zooms', 'What each pixel is looking at'],
            ['Time passes', 'Wind, waves, stars'],
            ['A thought is moved', 'Whatever depends on that thought'],
          ],
        ) +
        '<p>Everything stays settled <a href="#ap-settled">until something it depends on changes</a>. Because the Eye never moves, a landscape that holds still needs the first row only once. <a href="#dr-eye">That is the design’s largest saving so far.</a></p>',
    },
    {
      kind: 'mid',
      id: 'ar-mid',
      body:
        decision('ar-doc') +
        decision('ar-relate') +
        decision('ar-open') +
        decision('ar-names') +
        decision('ar-swap') +
        decision('ar-origin'),
    },
    {
      kind: 'from',
      id: 'ar-now',
      body:
        fig(
          svg(
            900,
            350,
            'Four separate programs sit on one shared kernel; edits, notes and settings are stored separately',
            rows([
              ['Simple sky', 'First light, Two moons'],
              ['Day and night', 'real Sun, Moon, stars'],
              ['Headland', 'land and sea'],
              ['Mountains', 'two ranges, the Eye'],
            ])
              .map(([t, s], i) => box(10 + i * 222, 20, 206, 76, t, s, 'bad') + arr(`M${113 + i * 222} 98V146`))
              .join('') +
              box(
                10,
                150,
                872,
                66,
                'Shared kernel',
                'expressions, written in Rust, that also become graphics code',
                'good',
              ) +
              txt(10, 254, 'And beside them:', B) +
              rows([
                ['Moons', 'undo, not saved'],
                ['Land sliders', 'no undo, not saved'],
                ['Thoughts', 'saved'],
                ['Settings', 'saved'],
              ])
                .map(([t, s], i) => box(10 + i * 222, 268, 206, 66, t, s, i > 1 ? 'good' : 'bad'))
                .join(''),
          ),
          'Orange marks what the changes above address. Each program has its own inputs, its own lists of numbers and its own drawing code.',
        ) +
        ul([
          '<b>Good:</b> the kernel is small and clear, and its formulas mean the same thing on the processor and the graphics chip.',
          '<b>Good:</b> an edit to a moon is all or nothing, and an error names the exact field.',
          '<b>Weak:</b> adding a kind of phenomenon means editing a large function.',
        ]),
    },
  ],
};
