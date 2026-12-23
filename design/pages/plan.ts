import { decision } from '../decide.ts';
import { arr, box, fig, h3, link, rows, svg, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const F = (id: string) => (f: string) => `<a href="#${id}">${f}</a>`;

export const page: Page = {
  id: 'plan',
  title: 'Order of work',
  summary: 'Five steps, each with a way to know it is done.',
  short: {
    idea: 'Make it safe, connect a few things, learn from that, and only then build a big world.',
    example: 'Before planting a forest, make one flower that belongs to its valley.',
    today: 'The foundation is ready. None of the five steps has begun.',
    change: 'connect before growing',
    now: 'seven studies, none joined',
  },
  parts: [
    {
      kind: 'to',
      id: 'pl-to',
      title: 'Proposed: protect, connect, then grow',
      body:
        `
<p>Make it safe first. Then learn from two small scenes what the design needs. Only then build a large world on it.</p>` +
        fig(
          svg(
            900,
            120,
            'Five steps in order',
            rows([
              ['1. Protect', 'nothing gets lost', 'good'],
              ['2. Clear', 'remove what is|in the way', ''],
              ['3. Connect', 'two small scenes', 'open'],
              ['4. Extract', 'keep what both|scenes used', ''],
              ['5. Grow', 'a whole world', ''],
            ])
              .map(
                ([t, b, c], i) =>
                  box(6 + i * 180, 18, 154, 84, t, b, c) + (i < 4 ? arr(`M${162 + i * 180} 60H${184 + i * 180}`) : ''),
              )
              .join(''),
          ),
          'Each step has a way to know that it is finished.',
        ) +
        h3('pl-steps', 'The steps') +
        table(
          ['Step', 'What is done', 'Finished when'],
          [
            [
              '<b>1. Protect</b>',
              `${F('ar-doc')('One saved scene')}, in ${F('ln-one')('a tiny first version of the language')}, ${F('ux-save')('saving')}, ${F('ux-undo')('undo')}, safe Home, notes safe across two tabs, ${F('re-recover')('recovery')}`,
              'Reload, crash or two tabs: nothing is lost',
            ],
            [
              '<b>2. Clear</b>',
              `${F('dr-holes')('Two kernel gaps')}, ${F('dr-old')('old drawing methods')}, ${F('ar-names')('named values')}, ${F('ux-gesture')('one meaning per gesture')}, ${F('pe-eye')('phone timings')}, ${F('ca-show')('a way to show the work')}, ${F('lb-input')('signals from an app')}`,
              'The main scene is timed on a phone, and nothing unused remains',
            ],
            [
              '<b>3. Connect</b>',
              `${F('pl-scene')('A scene about light')}, then ${F('pl-second')('a scene about change')} and ${F('pl-dusk')('a visit at dusk')}. With ${F('pa-flower')('one extraordinary plant')} and ${F('th-comp')('a companion')}`,
              'All three survive every attempt to break them',
            ],
            [
              '<b>4. Extract</b>',
              `Settle ${F('ar-open')('the basic operations')} and ${F('ln-core')('the language’s final form')}. Discard the scenes’ other code`,
              'Fewer operations than relationships',
            ],
            [
              '<b>5. Grow</b>',
              `Meadow, forest, ${F('wa-river')('river')}, ${F('li-clouds')('clouds')}, ${F('bo-first')('a hand and a body')}, ${F('mk-forms')('new kinds of thing')}`,
              'Each addition needs no new basic operation, or shows why it does',
            ],
          ],
        ) +
        h3('pl-scene', 'The first scene: light') +
        fig(
          svg(
            900,
            390,
            'The mountain casts a shadow, the shadow changes the grass, a thought belongs to the grass, and moonlight reaches only that grass',
            box(10, 24, 190, 84, 'Mountain', 'already built', 'good') +
              box(360, 24, 190, 84, 'Shadow', 'can be changed by hand', 'open') +
              box(360, 250, 190, 84, 'Flower and grass', 'one plant, then a patch', 'open') +
              box(10, 250, 190, 84, 'Thought', 'belongs to some grass', 'open') +
              box(700, 137, 190, 84, 'Moonlight', 'reaches one place only', 'open') +
              arr('M202 66H356', '1. casts', 279, 56) +
              arr('M455 110V246', '2. changes', 466, 184, 'start') +
              arr('M202 292H356', '3. belongs to', 279, 282) +
              arr('M795 223V292H554', '4. lights only this', 675, 282) +
              arr('M105 336V372H850V225', 'chooses where the light falls', 480, 364),
          ),
          'Relationships are added in numbered order, one at a time, so a failure has an obvious cause.',
        ) +
        '<p>Its purpose: to find the smallest set of general operations that can express these relationships, while keeping artistic control, continuity, beauty and speed.</p>' +
        table(
          ['Try to break it', 'What must happen'],
          [
            ['Move the thought to other grass', 'The moonlight follows, and the old patch returns to what it was'],
            ['Turn the shadow toward the Sun', 'The grass answers, with no special case'],
            ['Remove the moonlight', 'Only the moonlight goes'],
            ['Zoom from the mountain to one blade', 'No jump in shape, colour or brightness'],
            ['Undo everything', 'Back to exactly the first picture'],
            ['Reload in the middle', 'The same scene, view and undo history'],
            ['Make two things depend on each other in a loop', 'Refused, in plain words'],
          ],
        ) +
        h3('pl-second', 'The second scene: change') +
        fig(
          svg(
            900,
            130,
            'A mountain becomes a word on the display, the word becomes a flower in the grass, and the flower vanishes',
            rows([
              ['A mountain', 'far, held by the world'],
              ['A word', 'close, held by the view'],
              ['A flower', 'rooted in the grass'],
              ['Nothing', 'the meadow as it was'],
            ])
              .map(
                ([a, b], i) =>
                  box(8 + i * 226, 30, 190, 74, a, b, '') + (i < 3 ? arr(`M${200 + i * 226} 67H${230 + i * 226}`) : ''),
              )
              .join(''),
          ),
          'The first scene is all about light. This one tests <a href="#transform">becoming</a>: from the world to the display, back to the world, and away.',
        ) +
        table(
          ['Try to break it', 'What must happen'],
          [
            ['Stop it halfway, and save', 'It reloads halfway'],
            ['Run it backwards', 'It retraces the same path exactly'],
            [
              'Turn or zoom while it changes',
              'No jump and no smear. The mountain’s part turns with the land, and the word’s part stays in front',
            ],
            ['Let the Sun set while it changes', 'What is still mountain turns pink'],
            ['Start with the mountain behind a tree', 'It passes in front without a flicker'],
            [
              'Look at the land at the end',
              'The mountain is gone, and so is its shadow. What stood behind it is there',
            ],
            ['Read the word at the end', 'Perfectly sharp, with nothing left over'],
            ['Select it halfway', 'It is selectable, with the same identity throughout'],
            [
              'Watch it one frame at a time',
              'One form, whole at every stage, and never two finished pictures fading. Nothing has to be conserved',
            ],
          ],
        ) +
        h3('pl-tests', 'How the results will be judged') +
        table(
          ['Criterion', 'The question to ask'],
          [
            ['Simplicity', 'Did we end with fewer ideas than relationships?'],
            ['Elegance', 'Do two different relationships share an operation?'],
            ['Performance', 'Does moving the thought redo only what depends on it?'],
            ['Expressive power', 'Can a fifth relationship be added with nothing new?'],
            ['Alignment', 'Is the thought part of the scene?'],
            ['Sovereignty', 'Do a painted and a calculated shadow of equal value give the same grass?'],
            ['Beauty', 'Do people want to keep looking?'],
            ['Continuity', 'Filmed closely, does anything jump?'],
          ],
        ) +
        '<p>One more is for the person: did they want to keep playing? The site’s introduction proposes one ordered list in place of these eight.</p>' +
        h3('ph-criteria', 'Eight criteria for judging any design') +
        table(
          ['Criterion', 'The test', 'So it rules out'],
          [
            ['<b>Simplicity</b>', 'Can anything be removed?', 'A new concept for each new feature'],
            [
              '<b>Elegance</b>',
              'Do different things share one mechanism?',
              'Separate systems for water, light and thought',
            ],
            ['<b>Performance</b>', 'Is any work being done that doesn’t show?', 'Making it blurrier to make it faster'],
            [
              '<b>Expressive power</b>',
              'Can old parts combine into something new?',
              'Effects that only work in one place',
            ],
            ['<b>Philosophical alignment</b>', 'Does everything appear around the Eye?', 'A free-flying camera'],
            [
              '<b>Artistic sovereignty</b>',
              'Does a painted shadow work exactly like a calculated one?',
              'Physics that can’t be overruled',
            ],
            [
              '<b>Beauty</b>',
              'Do people want to keep looking? If not, is the idea behind it wrong?',
              '“Correct” but lifeless',
            ],
            ['<b>Continuity</b>', 'Does anything jump when filmed closely?', 'Things that pop or crossfade'],
          ],
        ) +
        `<details><summary>The criteria in the project’s own words</summary>${ul(['<b>Radical simplicity.</b> Count concepts and moving parts. Remove each one we can do without.', '<b>Radical elegance.</b> Find the common operation in seemingly different phenomena.', '<b>Radical performance.</b> Eliminate unnecessary work before tuning what remains.', '<b>Radical expressive power.</b> Compose new experiences from existing operations.', '<b>Philosophical alignment.</b> Let phenomena arise relative to the observing Eye.', '<b>Artistic sovereignty.</b> Inference supplies editable defaults. An authored occurrence and an inferred one with identical values have identical semantics.', '<b>Radical beauty.</b> Judge the image, its composition, light, colour and motion alongside the timings.', '<b>Radical continuity.</b> Inspect turns, zoom, edits and transitions in motion. Preserve identity and quality throughout.'])}</details>` +
        h3('pl-studies', 'The larger tests that follow') +
        '<p>These were set out before this plan. Each asks one question of the approach, and each now has a place in the steps.</p>' +
        table(
          ['Study', 'Its question', 'Standing'],
          [
            ['The Invisible Mountain', 'How much of the land can be left out?', '<b>Built</b> About two thirds'],
            [
              'The Unchanging World',
              'Can the program find what didn’t change by itself?',
              `<b>None</b> ${link('ev-stage', 'Step 4')}`,
            ],
            [
              'The Painted World',
              'Can unrelated effects be added with no new machinery?',
              `<b>Partly</b> Snow and a band. ${link('pn-library-first', 'Step 5')}`,
            ],
            [
              'The Living Meadow',
              'Does it survive huge numbers of small things?',
              `<b>None</b> ${link('pa-patch', 'One patch in step 3')}`,
            ],
            ['The Forest', 'Does it survive things made of things made of things?', '<b>None</b> Step 5'],
            ['The River', 'Does it survive things that shape each other?', `<b>None</b> ${link('wa-river', 'Step 5')}`],
          ],
        ) +
        h3('pl-dusk', 'A third test: dusk, and a bird') +
        '<p>The two scenes test the machinery. This one tests the experience, with a scripted companion, one photo and one bell.</p>' +
        table(
          ['Step', 'What must happen'],
          [
            [
              'Attach a photo to a mountain pass',
              'A bell sounds when the pass first appears at dusk. The photo returns only if the visitor stays',
            ],
            ['Enlarge the photo', 'The ridge stays in view beside it, with no rearranging'],
            ['Say “put snow down to here”, and draw the line', 'A preview, then one accepted change with a name on it'],
            ['Follow a bird while a reply is loading', 'The photo gives way, and the view stays with the hand'],
            ['Come back to the pass', 'The photo and the snow line are both there. Undo the snow, and the photo stays'],
            ['Ask who can see each thing', 'The answer is clear, and right'],
          ],
        ) +
        '<p>Watch for missed taps, covered subjects, unwanted turns of the view, and whether a newcomer knows what stayed private. If people keep undoing the framing, automate less before polishing the movement.</p>',
    },
    {
      kind: 'mid',
      id: 'pl-mid',
      body: decision('pl-early') + decision('pl-twoscenes') + decision('pl-people'),
    },
    {
      kind: 'from',
      id: 'pl-now',
      body: `${table(
        ['Study', 'What it settled'],
        [
          ['First light', 'A sky from one description'],
          ['Two moons', 'Editing, undo and one moon lighting another'],
          ['Day and night', 'True Sun, Moon and stars over any day'],
          ['The Headland', 'Keeping surfaces makes moving the Sun cheap'],
          ['Mountains', 'Rich land, and paint that follows it'],
          ['The Invisible Mountain', 'Only a third of the land can ever be seen'],
          ['The Eye', 'Ordinary perspective, and movement that feels natural'],
        ],
      )}<p>None of the five steps has begun. The foundation they need is in place.</p>`,
    },
  ],
};
