import { arr, B, box, change, code, fig, h3, link, mid, rows, svg, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const codeText = (t: string, c: string) =>
  `<figure><pre tabindex="0"><code>${t.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</code></pre><figcaption>${c}</figcaption></figure>`;

export const page: Page = {
  id: 'language',
  title: 'Writing a scene',
  summary: 'One small language under everything.',
  short: {
    idea: 'A scene is a short piece of writing. The picture, the controls and the text are three views of it.',
    example:
      'One line says the grass is shorter where the mountain’s shadow falls. Move the mountain, and it stays true.',
    today: 'Four partial languages exist, and none can mention what is in the others.',
    change: 'one language, and it is what gets saved',
    now: 'four partial languages, none joined',
  },
  weak: {
    grade: 1,
    text: 'A line such as “half as tall in the shade” has at least six possible meanings, and the language doesn’t yet say which. This is its hardest problem, and no version has solved it.',
    settle: { id: 'dr-grass', label: 'one patch of grass' },
  },
  parts: [
    {
      kind: 'to',
      id: 'ln-to',
      title: 'Proposed: one small language under everything',
      body:
        `<p class="lead">Every scene should be a short piece of writing. The picture, the sliders and the text are three views of that one piece of writing, and changing any of them changes the others.</p>
<p>Why a language, and not a list of settings? Because a list can say how tall a mountain is, but not that the grass is shorter wherever the mountain’s shadow falls. Languages are made for saying how things relate, and in Phylomorph the relationships are the point.</p>` +
        fig(
          svg(
            900,
            250,
            'The saved scene in the middle. A person edits it by hand, as text, or by asking. The picture is worked out from it',
            box(20, 20, 230, 56, 'Touch and sliders') +
              box(20, 97, 230, 56, 'Text') +
              box(20, 174, 230, 56, 'A companion', 'later', 'open') +
              box(345, 76, 220, 98, 'The saved scene', 'one description,|written in one language', 'soft') +
              box(660, 76, 220, 98, 'The picture', 'worked out|when it’s needed', 'good') +
              arr('M250 48 341 108') +
              arr('M250 125H341') +
              arr('M250 202 341 142') +
              arr('M565 125H656'),
          ),
          'Every way of making a change writes the same thing, so nothing can be done in one place and be invisible in another.',
        ) +
        h3('ln-sketch', 'What it could look like') +
        codeText(
          `let ridge = mountain { where = @NE/4km..9km   height = 900m..1200m }

part summit = ridge.peak { height = 1150m }
part shade  = shadow     { of = summit        toward = sun }
part meadow = grass      { where = @*/2m..300m
                           height = 30cm * (1 - 0.5 * shade.depth) }
part memory = thought    { about = summit     site = @N/40m
                           text = "we camped here" }
part glow   = moonlight  { reaches = memory.site }`,
          '<b>A sketch, not running code.</b> The final spelling is undecided. This is the example from the first page of this document, written down.',
        ) +
        table(
          ['The line about…', 'Says'],
          [
            [
              'the ridge',
              'Mountains stand to the north-east, 4 to 9 kilometres out. Their heights may be anything between 900 and 1,200 metres',
            ],
            [
              'the shade',
              'The summit casts a shadow, and it falls <em>toward</em> the Sun. Physics wouldn’t do that. The author did',
            ],
            [
              'the meadow',
              'Grass grows all round the Eye, and is up to half as tall where the shade is deep. If the summit moves, the grass follows',
            ],
            [
              'the memory',
              'A thought about the summit remembers a campsite in the meadow. <a href="#th-where">Where its words appear</a> is a separate matter',
            ],
            [
              'the glow',
              'Moonlight reaches the campsite, and nowhere else. Moving the words on screen doesn’t move it',
            ],
          ],
        ) +
        h3('ln-small', 'Three building blocks') +
        '<p>The language should fit on a page. Everything above is made from three things.</p>' +
        table(
          ['Block', 'What it is', 'Example'],
          [
            ['<b>Value</b>', 'A piece of information, with its unit', '<code>30cm</code>, a colour, a place'],
            ['<b>Function</b>', 'A rule that turns values into a value', '“steeper than 25°”, “twice as tall”'],
            [
              '<b>Object</b>',
              'Named values that belong together. A copy can change some of them and keep the rest',
              '<code>oak { height = 14m }</code>: an oak in every way, but 14 metres tall',
            ],
          ],
        ) +
        '<p>A mountain, a river and a halo are not part of the language. They are objects in a <b>library</b>, written in it. That is what lets someone add a new flower without changing the program.</p>' +
        h3('ln-space', 'A place can be a point, a line or a cloud') +
        fig(
          svg(
            900,
            210,
            'The same notation names a point, a line, a surface and a volume by widening one number at a time',
            `<g fill="var(--violet)" stroke="var(--violet)"><circle cx="110" cy="80" r="7"/><path d="M335 118V44" stroke-width="6" stroke-linecap="round"/><path d="M510 118V44L600 30V104Z" opacity=".6"/><path d="M730 118V52L790 36 846 52V118L790 136Z" opacity=".35"/><path d="M730 52 790 68 846 52M790 68V136" fill="none" stroke-width="2"/></g>` +
              rows([
                ['110', 'A point', '@NE/50m/4m'],
                ['335', 'A line', '@NE/50m/4m..8m'],
                ['555', 'A surface', '@NE/40m..60m/4m..8m'],
                ['790', 'A volume', '@NE..E/40m..60m/4m..8m'],
              ])
                .map(
                  ([x, a, b]) => mid(x, 168, a, B) + mid(x, 192, b, 'style="font:14px ui-monospace,Menlo,monospace"'),
                )
                .join(''),
          ),
          'A place is written as direction, distance and height from the Eye. Widening a number turns a point into a line, then a surface, then a volume, and all four are the same kind of value.',
        ) +
        `<p>So “where” can be one spot, a riverbank, a valley’s mist, or every gentle slope at once. Edges can be soft. Height can be left out, and then the thing simply rests on the ground.</p>
<p>Real distances are always written. A mountain 9 km away says 9 km, even though the program stores far things more coarsely.</p>` +
        h3('ln-range', 'A range is a freedom, not a dice roll') +
        `<p><code>10m..15m</code> means “any height in here is fine”. Which one a particular tree gets comes from that tree’s own ${link('pa-number', 'number')}, so it is always the same tree. An author can close the range to a single value, or drag its ends apart.</p>` +
        h3('ln-table', 'The test: can everything be used everywhere?') +
        '<p>A good language has no odd gaps, where something works for one kind of value and mysteriously not for another. This table is how a proposal is checked. The right-hand column shows what Landfall’s language, the last one that ran, got wrong.</p>' +
        table(
          ['Value', 'Should be possible', 'Gap found in Landfall'],
          [
            ['Number', 'Name it, calculate with it, vary it from place to place', 'Most settings took one fixed value'],
            [
              'Place',
              'Name it, join two, cut one from another, soften its edge',
              'A tree’s place and grass’s place were two different kinds of thing',
            ],
            ['Colour and matter', 'Name it, mix it, paint it', 'Colours couldn’t be mixed'],
            [
              'Something that varies over space',
              'Add, multiply, limit, and give to anything',
              'Could only be added together',
            ],
            [
              'Time, date, weather, the Eye',
              'Refer to it by name like anything else',
              'Couldn’t be mentioned at all. Weather was a fixed number in the program',
            ],
            ['A list of things', 'Pick from it, or make one thing for each', 'Lists couldn’t be worked with'],
          ],
        ) +
        h3('ln-rules', 'Rules it has to keep') +
        ul([
          '<b>One way to say each thing.</b> Two ways to place a river means two sets of faults.',
          '<b>One meaning for each word.</b> Landfall’s “where” meant a spot for a tree, and something else for grass.',
          '<b>Nothing happens behind your back.</b> A line only works out a value. It can’t secretly change another line, so the order of lines doesn’t matter.',
          '<b>No circles.</b> If the river depends on the land, the finished land can’t depend on the river. The way out is to name the stages: first the land, then the course, then the carved bed.',
          '<b>Accepted means drawn.</b> If a line is allowed, it shows in the picture. If it can’t, it is refused, and the message names the line.',
          '<b>A generated thing can be kept.</b> Point at one of a thousand pines and say “this one”. It becomes a line of its own, and stays where it was.',
        ]) +
        h3('ln-context', 'The hard question: where, and when?') +
        '<p>Look again at one line of the example.</p>' +
        code('height = 30cm * (1 - 0.5 * shade.depth)', 'Half as tall, where the shade is deep.') +
        '<p>It reads easily, and hides a real problem. A shadow is deeper in some places than others, and it moves. So <em>which</em> shade does a blade of grass read?</p>' +
        table(
          ['It could mean the shade…', 'What that would look like'],
          [
            ['At the blade’s root', 'Each blade has one height. The likeliest meaning'],
            ['All along the blade', 'The tip and the root disagree about how tall the blade is'],
            ['In the middle of the meadow', 'Every blade is the same height, and the shadow’s shape is lost'],
            [
              'Over everything one distant pixel covers',
              'Right for a far hillside, and only if it is the average of the blades',
            ],
            ['Right now', 'Grass springs up and down as the Sun moves'],
            ['Over the time it grew', 'Grass is short where shade is <em>usually</em> deep'],
          ],
        ) +
        '<p>The author shouldn’t have to choose from this list each time. The aim is for the short line to be enough, because the setting supplies the rest:</p>' +
        table(
          ['Question', 'A likely default'],
          [
            ['<b>Where?</b>', 'At the place of the thing being described: here, the blade’s root'],
            [
              '<b>How finely?</b>',
              'As finely as the question asked. The meaning is fixed first, and averaging comes after',
            ],
            ['<b>When?</b>', 'Now, unless the line says otherwise'],
            ['<b>Whose?</b>', 'The value belongs to one lasting thing, and stays with it as the view changes'],
          ],
        ) +
        `<p>These are proposals. ${link('dr-grass', 'One patch of grass')} is where they will be tested, and it is the most important language work in this plan.</p>` +
        h3('ln-inside', 'Things inside things') +
        '<p>A rock belongs inside a hill, moss belongs to the rock, and a flower grows in the moss. Each can be placed relative to its parent, or by direction and distance from the Eye. A thing can also refer beyond its parent, as in “the nearest point on this river to that tree”.</p>' +
        table(
          ['When things move, a thing can…', 'Example: move the hill, then divert the river'],
          [
            ['<b>Follow its parent</b>', 'The rock goes with the hill'],
            ['<b>Track something else</b>', 'The flower keeps to the nearest bank'],
            ['<b>Stay put</b>', 'A frozen rock stays exactly where it was'],
          ],
        ) +
        '<p>Owning a thing, placing it and depending on it are three different links, and one family tree can’t hold them all. “Nearest” also needs care: nearest by what measure, what happens in a tie, and what if there is no river?</p>' +
        h3('ln-choose', 'Looking isn’t choosing') +
        `<p>A description can leave room. “Flowers wherever the ground is gentle, inside the clearing but off the path” has many answers, and the picture shows one of them, the same one each time. Seeing it doesn’t settle it.</p>
<p>Choosing does. “Keep this flower beside the stone, and vary the rest” fixes one, and leaves the others free. If no place fits, the author is told, and nothing is quietly moved. Whether a chosen thing keeps following its rule is ${link('oq-list', 'an open question')}.</p>` +
        h3('ln-apart', 'A language that isn’t only for Phylomorph') +
        `<p>The Eye, the screen and ways of drawing belong to Phylomorph, and not to the language. A sister project, Dharma Tiles, makes terrain for 3D printing and could use the same one. “A cliff, an outcrop on it, grass above” should make sense to both: one draws it, the other works out what can be printed.</p>
<p>A second use isn’t required. It is a good check, though. A description that can be understood without being drawn is a description of the thing, and not of a picture.</p>` +
        h3('ln-cross', 'Can one idea be used where nobody expected it?') +
        '<p>“A flower that opens at sunrise” is easy if a flower already has an <em>opening</em>. “A mountain whose ridges open like petals” is the real question. Can the flower’s way of opening be lent to a mountain, or must someone write a special mountain? <b>Nobody knows yet.</b></p>' +
        table(
          ['Operation', 'Where it’s expected', 'Where it isn’t'],
          [
            ['Open', 'A flower', 'A mountain range'],
            ['Breathe', 'A body', 'A valley'],
            ['Reflect', 'Water', 'A remembered thought'],
            ['Shine on', 'The Sun', 'A sentence'],
            ['Gather', 'Drops of ink', 'Stars'],
            ['Dissolve', 'Mist', 'A menu'],
            ['Grow', 'A tree', 'A conversation'],
            ['Scatter', 'Seeds', 'Words'],
          ],
        ) +
        `<p>Some will be easy, and some will find a real weakness. Finding out is the aim, and not making every pair work at any cost. The first to try is <em>open</em>, because ${link('pa-flower', 'the first plant')} will need it anyway.</p>`,
    },
    {
      kind: 'mid',
      id: 'ln-mid',
      body:
        change({
          id: 'ln-one',
          title: 'Make the saved scene and the language the same thing',
          today:
            'Land, water, plants, moons and notes have each been described in their own way, in different versions. None of them can mention another.',
          to: `The first ${link('ar-doc', 'saved scene')} is already a tiny version of the language. It has things with lasting names, their values, and references between them, which is enough for today’s scenes. Each experiment adds only what it needs.`,
          why: 'A river can’t affect the grass if the two are written in different languages. And if saving, undo and editing are built on a temporary format, all three must be rebuilt when the language arrives.',
          alternatives: [
            {
              option: 'A plain data file now, a language later',
              why: 'An earlier version of this plan said so. It is quicker to start, and risks doing the work twice.',
            },
            {
              option: 'Settle the whole language first',
              why: 'It would be shaped by guesses. How it is spelled can wait until <a href="#ch-4">step 4</a>.',
            },
            {
              option: 'A visual editor with no text',
              why: 'Friendly at first. It can’t be read, compared, sent to someone, or written by a companion.',
            },
          ],
          note: 'Painting pulls against describing: a stroke is quick, a description lasts. The aim is that every stroke becomes a named line that can be edited afterwards.',
          step: 1,
          key: true,
        }) +
        change({
          id: 'ln-core',
          title: 'Keep Landfall’s small core, and leave its catalogue behind',
          today:
            'Landfall had a working language: values, functions, and objects that can be copied and varied. Around it grew a long list of special forms.',
          to: 'Reuse the core. Bring each library piece over only when a scene needs it.',
          why: 'The core is the part that worked. The catalogue is where the exceptions lived: an oak’s shape, for example, was about 180 lines of ordinary program code, out of an author’s reach.',
          alternatives: [
            {
              option: 'Take the full 2026 design, Form Language 0.2',
              why: 'It is the best thinking available, and describes a whole coast. No part of it has ever run.',
            },
            {
              option: 'Use an ordinary programming language',
              why: 'Everything would be possible, including things that can’t be drawn, undone or checked.',
            },
          ],
          step: 4,
        }) +
        change({
          id: 'ln-fields',
          title: 'Let any value be used anywhere',
          today:
            'In Landfall some settings could vary over the land and most couldn’t, and time and weather couldn’t be mentioned.',
          to: 'Every setting takes either a single value or one that varies from place to place. Time, weather and the Eye have names.',
          why: '“Shorter in the shade”, “redder in October” and “darker toward the horizon” are the same sentence with different words. They should need no new features.',
          alternatives: [
            {
              option: 'Add each combination when someone asks',
              why: 'It feels faster, and is how the gaps in the table above came about.',
            },
          ],
          step: 4,
          key: true,
        }) +
        change({
          id: 'ln-bridge',
          title: 'Turn descriptions into the formulas that already work',
          today:
            'Arising works out its pictures from small formulas, written by programmers in Rust. The scene can’t reach them.',
          to: `A description becomes the same kind of ${link('ar-ideas', 'expression')}, checked and run by the same kernel.`,
          why: 'The kernel is the best-tested part of Arising. A second one would drift away from it.',
          alternatives: [
            {
              option: 'Give the language its own way of drawing',
              why: 'Two results for one description, sooner or later.',
            },
            {
              option: 'Ask authors to write the formulas',
              why: 'Possible for a few people. A mountain takes hundreds.',
            },
          ],
          step: 4,
        }) +
        change({
          id: 'ln-check',
          title: 'Refuse what can’t be drawn, and say which line',
          today: 'Landfall accepted some settings and ignored them. The author saw no change and no message.',
          to: 'Every accepted line has an effect. Every refused line gets a plain message, and the last good picture stays on screen.',
          why: 'Silence is the worst answer a language can give, because the author blames themselves.',
          alternatives: [{ option: 'Ignore what isn’t understood', why: 'Forgiving, and impossible to learn from.' }],
          step: 4,
        }),
    },
    {
      kind: 'from',
      id: 'ln-from',
      body:
        table(
          ['Language', 'What it proved', 'Where it stopped'],
          [
            [
              '<b>Landfall’s language</b><br>ran, now frozen',
              'A whole coast could be written in about 450 lines and drawn live. The text could be read, changed and written back',
              'It knew land well, water partly, and thoughts not at all',
            ],
            [
              '<b>Form Language 0.2</b><br>design only',
              'The same coast in 250 lines, with places, ranges and ownership thought through',
              'Nothing was built, so its claims are untested',
            ],
            [
              '<b>Arising’s formulas</b><br>running now',
              'About 35 operations give the same answer on the processor and the graphics chip',
              'Written by programmers. An author can’t see them',
            ],
            [
              '<b>Arising’s edits</b><br>running now, for moons',
              'A change is checked as a whole, refused by name, and can be undone',
              'Moons only',
            ],
          ],
        ) +
        codeText(
          'part nearTop = pin { where = @E.02/520m/52m; radius = 170m }',
          'A real line from Landfall’s coast: a hilltop just south of east, 520 metres away and 52 metres up, shaping the land for 170 metres around it.',
        ) +
        `<p>These four were made in different weeks for different reasons. Each solves a part, and none can talk to the others. The first small version comes in ${link('ch-1', 'step 1')}, as the saved scene. The two connected scenes extend it, and its final form is settled in ${link('ch-4', 'step 4')}. It gets its own review before any of it is built.</p>`,
    },
  ],
};
