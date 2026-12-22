import { arr, B, box, change, fig, h3, rows, svg, table, txt, ul } from '../lib.ts';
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
  weak: {
    grade: 2,
    text: 'A scene’s state is scattered over sliders, lists and the address, so nothing can rebuild it.',
    settle: { id: 'ar-doc', label: 'one saved scene' },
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
        change({
          id: 'ar-doc',
          title: 'Create one saved scene',
          today: 'The state of a scene is spread across sliders, moons, notes and the web address.',
          to: 'One small file with a version number. Everything visible can be rebuilt from it. It is the first, tiny version of <a href="#ln-one">the scene language</a>: things with lasting names, their values, and references between them.',
          why: 'Saving, undo, recovery and sharing all need the same thing. Built once, it gives all four.',
          alternatives: [
            { option: 'Add more to each part’s own storage', why: 'Less work now, and four versions of the truth.' },
            {
              option: 'Design the whole file format first',
              why: 'It would be shaped by guesses. Start with what exists and let it grow by version.',
            },
          ],
          note: 'This supports <a href="#ux-save">automatic saving</a>, <a href="#ux-undo">undo</a> and <a href="#re-recover">recovery</a>.',
          step: 1,
          key: true,
        }) +
        change({
          id: 'ar-relate',
          title: 'Let any phenomenon refer to another',
          today:
            'A moon can be lit by the Sun or by another moon. A loop is refused by name. Nothing else can refer to anything.',
          to: 'Grass can read shadow, a light can follow a thought, and the same check refuses loops.',
          why: 'Relationships are what separate one experience from a set of effects.',
          alternatives: [
            { option: 'Write each combination by hand', why: 'Quick for the first few, and hopeless after ten.' },
            {
              option: 'Let everything react to everything',
              why: 'Powerful, but nobody could say why a colour changed.',
            },
          ],
          note: 'The moon’s way of referring already works, so extend it instead of inventing a second one.',
          step: 3,
          key: true,
        }) +
        change({
          id: 'ar-open',
          title: 'Leave the basic operations open for now',
          today: 'An early list says a phenomenon can emit, hide, dim or transform.',
          to: 'Treat that list as examples. Build <a href="#pl-scene">two connected scenes</a>, then keep the fewest operations that explain both.',
          why: 'Emit, hide and dim suit light. They say little about a mountain becoming a face, or a sound taking on a colour.',
          alternatives: [
            { option: 'Fix the four now', why: 'A firm start, but probably the wrong four.' },
            {
              option: 'Use a list of objects, as a game does',
              why: 'Familiar. But warmth, weather and relationships are not objects.',
            },
            { option: 'Never decide', why: 'After two scenes, the evidence is as good as it will get. Decide then.' },
          ],
          step: 4,
          key: true,
        }) +
        change({
          id: 'ar-names',
          title: 'Pass values by name',
          today:
            'Values reach the Rust code as long lists. One function for the mountains takes 15 to 21 numbers in order.',
          to: 'Each value travels with its name.',
          why: 'Two swapped numbers cause no error today, just a wrong picture.',
          alternatives: [{ option: 'Add comments to the lists', why: 'Helps readers, and catches nothing.' }],
          step: 2,
        }) +
        change({
          id: 'ar-swap',
          title: 'Change scenes without reloading',
          today: 'Choosing a scene reloads the page and starts a different program.',
          to: 'One program opens different saved scenes.',
          why: 'The scenes are meant to be views of one system. A reload also discards unsaved work.',
          alternatives: [
            {
              option: 'Keep separate pages',
              why: 'Simple and isolated, and features built in one never reach the others.',
            },
          ],
          step: 2,
        }) +
        change({
          id: 'ar-origin',
          title: 'Give the Eye a place of its own in the design',
          today: 'The viewpoint is assumed to be the centre of everything.',
          to: 'The centre is a named value, even though it stays fixed.',
          why: 'A second person, or a body seen from outside, needs a second centre.',
          alternatives: [{ option: 'Leave it assumed', why: 'Nothing breaks today, but it becomes costly to undo.' }],
          step: 2,
        }),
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
