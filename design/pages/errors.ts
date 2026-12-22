import { change, fold, h3, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'errors',
  title: 'Errors and checks',
  summary: 'What happens when something goes wrong, and how faults are caught.',
  short: {
    idea: 'Every failure is shown in plain words, and the work survives it.',
    example: 'A phone takes back its graphics memory. The page says so, and rebuilds the same scene.',
    today: 'Faults are reported very well. Recovery is mostly “reload the page”.',
    change: 'recover, not just report',
    now: 'excellent reports, weak recovery',
  },
  weak: {
    grade: 2,
    text: 'Faults are explained well, and then the person is told to reload, which loses their work.',
    settle: { id: 're-recover', label: 'rebuilding from the saved scene' },
  },
  parts: [
    {
      kind: 'to',
      id: 're-to',
      title: 'Proposed: every failure is seen, understood and recovered from',
      body:
        `
<p>A loud error costs a minute. A quiet one produces a wrong picture that nobody questions. So nothing is hidden, and nothing stops the person from carrying on.</p>` +
        table(
          ['An error always…', 'Example'],
          [
            ['Says what happened, in ordinary words', '“This photo is too large to keep. The limit is 900 KB.”'],
            ['Says what still works', '“The previous river is still showing.”'],
            ['Offers something to do', 'Try again, Undo, or Copy report'],
            ['Keeps the full detail one tap away', 'The original message, where it came from, and the device'],
          ],
        ) +
        h3('re-kinds', 'Two kinds of failure') +
        table(
          ['', 'Expected', 'Unexpected'],
          [
            ['Example', 'Two lights that light each other', 'The graphics device disappears'],
            ['Where it shows', 'Beside the control that caused it', 'A message over the scene'],
            ['Tone', 'What to do instead', 'What happened, and what was saved'],
          ],
        ) +
        h3('re-checks', 'What gets checked') +
        ul([
          'Every value from outside is checked once, at the door: type, size, range and unit.',
          'The checks run in seconds, so they run every time.',
          'Pictures are compared as numbers and looked at by eye. Each misses things the other catches.',
        ]) +
        h3('re-why', 'Asking why') +
        '<p>Why is this one blade dark? Point at it, and follow the answer back: the blade, the shadow on it, the peak that casts the shadow, and the change that turned it toward the Sun. Alter that change, and see what was worked out again.</p>' +
        ul([
          'It goes as deep as a person wants. A visitor gets a sentence, an author the line, and a developer the cost.',
          'Selecting a line of the scene lights up what it affects.',
          'If a line is right but nothing shows, it says why: hidden, out of view, or out of season. That is different from a setting that isn’t supported.',
          'A circle of things that depend on one another is reported by naming each one.',
          'While something is broken, the last good scene stays, marked as old.',
        ]) +
        fold(
          'Measurements and credits',
          '<p>A small graph of drawing time can be turned on. It separates the processor, the graphics chip, attention and any companion, and marks whatever can’t be measured. It is off by default.</p><p>About shows the scene’s title, maker and version, the app’s version, licences, and credit for every borrowed asset. Copied reports leave out private content.</p>',
        ) +
        h3('re-ask', 'Questions it must be able to answer') +
        ul([
          'Why is this flower open?',
          'What contributes to how it looks?',
          'Which of that was worked out, and which did someone choose?',
          'What would change if I removed this link?',
          'Why did that take so long?',
          'What stops the link I want from working?',
        ]) +
        '<p>If almost anything can affect anything else, a scene can become impossible to follow, even with no circles in it. Being able to explain a picture may matter as much as being able to draw it.</p>',
    },
    {
      kind: 'mid',
      id: 're-mid',
      body:
        change({
          id: 're-recover',
          title: 'Rebuild after a graphics failure',
          today: 'The page advises a reload, and a reload discards the work.',
          to: 'Rebuild the picture from the saved scene, with the same view.',
          why: 'Phones take graphics memory away from pages in the background, so this will happen in ordinary use.',
          alternatives: [
            {
              option: 'Save, then reload the page',
              why: 'A reasonable first step, once <a href="#ar-doc">the saved scene</a> exists.',
            },
          ],
          step: 1,
          key: true,
        }) +
        change({
          id: 're-stall',
          title: 'Say when drawing has stopped',
          today: 'If drawing stalls, the view freezes and nothing explains why.',
          to: 'After one second, name what is stuck and offer to restart it.',
          why: 'A frozen page can’t report itself. Something outside the drawing has to notice.',
          alternatives: [
            {
              option: 'Rely on the browser’s own warning',
              why: 'It arrives late, and blames the page in general terms.',
            },
          ],
          step: 1,
        }) +
        change({
          id: 're-panic',
          title: 'Make crashes in the Rust code readable',
          today: 'A crash there has no handler, so it probably appears as a cryptic code. This has not been tested.',
          to: 'Its own message, with the file and line.',
          why: 'A few lines of work, for every future fault.',
          alternatives: [{ option: 'Wait until one happens', why: 'The report that matters most is the first one.' }],
          step: 1,
        }) +
        change({
          id: 're-scene',
          title: 'Say when a scene isn’t found',
          today: 'An unknown scene name in the address opens Day and night without comment.',
          to: '“There is no scene called X. Showing Day and night.”',
          why: 'A silent substitution looks like a wrong link or a broken scene.',
          alternatives: [{ option: 'Show an error page', why: 'More than this needs.' }],
          step: 1,
        }),
    },
    {
      kind: 'from',
      id: 're-now',
      body: table(
        ['Part', 'Today'],
        [
          [
            'Older versions',
            '<b>Strong.</b> All of them run. Several are kept as their last working build, because changes made for later versions had quietly broken them',
          ],
          [
            'Reporting',
            '<b>Strong.</b> Errors carry their cause and location, and problems in graphics code show line numbers',
          ],
          ['Bad edits to moons', '<b>Strong.</b> Refused as a whole, with the exact field named'],
          ['Recovery', '<b>Weak.</b> Most failures end in “reload”'],
          ['Failed start', '<b>Weak.</b> Closing the message leaves an empty page'],
          ['Tests', '27 for the viewer and 20 for the kernel, in about 4 seconds, before every update'],
          ['Size', 'About 11,350 lines: 4,900 of Rust and 6,450 of JavaScript'],
        ],
      ),
    },
  ],
};
