import { arr, box, change, fig, h3, link, svg, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'library',
  title: 'Using it as a library',
  summary: 'How another app shows a Phylomorph scene.',
  short: {
    idea: 'Phylomorph draws a living scene inside somebody else’s app, and leaves the app in charge.',
    example: 'Bell &amp; Silence rings a bell. In the scene, a wave of light crosses the valley.',
    today: 'Arising is a web page. No other app can use it yet.',
    change: 'come apart from the page',
    now: 'a page, not yet a library',
  },
  weak: {
    grade: 2,
    text: 'A library is proved by the apps that use it, and none does.',
    settle: { id: 'pr-first', label: 'one whole practice in Bell &amp; Silence' },
  },
  parts: [
    {
      kind: 'to',
      id: 'lb-to',
      title: 'Proposed: a library, with an app in charge',
      body:
        `<p class="lead">Phylomorph is a library. Another program uses it to show a living scene, and stays in charge of everything else.</p>` +
        h3('lb-first', 'The first program to use it') +
        `<p><a href="https://bell.healtoletgo.com/">Bell &amp; Silence</a> is a meditation app. It already plays practices as scores, with bells, breath and words. What it shows is a drawn sky and small pictures of the breath: a pond, a blossom, a wave. Phylomorph will give it a whole place, worth looking at for forty minutes.</p>` +
        fig(
          svg(
            900,
            250,
            'Bell and Silence supplies time, breath, bells and words. Phylomorph returns a picture and reports what was touched and what went wrong',
            box(
              20,
              40,
              300,
              170,
              'Bell &amp; Silence',
              'keeps the time|plays the bells|owns Start, Pause and Stop|saves the person’s settings',
              'soft',
            ) +
              box(
                580,
                40,
                300,
                170,
                'Phylomorph',
                'the scene and its language|works out what is needed|draws it',
                'good',
              ) +
              arr('M322 92H576', 'time, breath, bells, words', 449, 80) +
              arr('M576 158H324', 'what was touched, what went wrong', 449, 184),
          ),
          'The app never has to know how a mountain is drawn. The scene never has to know what a meditation is.',
        ) +
        h3('lb-who', 'Who does what') +
        table(
          ['Who', 'Provides', 'Never has to'],
          [
            [
              '<b>The app</b>',
              'Time, signals such as breath, a space on the screen, its own controls',
              'Learn about graphics',
            ],
            ['<b>The author of a scene</b>', 'Forms, and how they relate', 'Learn a programming language'],
            [
              '<b>The author of a library of forms</b>',
              `What a flower or a mountain is, and ${link('ev-jobs', 'hints for drawing it cheaply')}`,
              'Write a separate control for each form',
            ],
            ['<b>Phylomorph</b>', 'The language, the evaluation, the picture', 'Decide what the app does next'],
          ],
        ) +
        h3('lb-author', 'What it takes to write a form') +
        ul([
          '<b>Say what it is</b>, with values that have names: height, opening, colour.',
          '<b>Say what it needs</b>: light, wind, ground, or nothing.',
          '<b>Say how it looks</b> from close, from far and in between.',
          '<b>Say how it answers</b> when it is noticed, or leave that to a sensible default.',
          'Naming, saving, undo, selecting and explaining then come free.',
        ]) +
        h3('lb-where', 'Where it should run') +
        table(
          ['Place', 'How', 'Standing'],
          [
            ['The web', 'Rust as WebAssembly, drawing with WebGPU', '<b>Built</b>'],
            [
              'iPhone',
              'The same, inside the app’s web view. Going fully native is a later experiment',
              '<b>Partly</b> In a browser only',
            ],
            ['Desktop', 'The same, with a pointer and keyboard', '<b>Partly</b> In a browser only'],
          ],
        ) +
        '<p>A mountain, a flower or a thought must never depend on a web page, a browser’s clock or a browser’s storage. The web version may still use everything the web offers.</p>',
    },
    {
      kind: 'mid',
      id: 'lb-mid',
      body:
        change({
          id: 'lb-input',
          title: 'Give the library one small door',
          today: 'Arising reads its sliders and its clock directly. Nothing outside can tell it that a bell has rung.',
          to: 'A short list of named signals that an app can send: the time, the breath, a bell, some words. A scene uses them like any other value.',
          why: 'A breath that comes from an app and a breath that comes from a slider should be the same thing to a flower.',
          alternatives: [
            {
              option: 'Let the app reach in and change things',
              why: 'Quick, and every later change to either would break the other.',
            },
            {
              option: 'Teach Phylomorph about meditation',
              why: 'It would then be an app, and of use to one program only.',
            },
          ],
          step: 2,
          key: true,
        }) +
        change({
          id: 'lb-page',
          title: 'Separate the library from its page',
          today: 'Arising <em>is</em> a web page. Its drawing, menus, notes and controls know about one another.',
          to: 'The scene goes in a rectangle that an app provides. Arising becomes the first app to use it, with its three marks and its notes.',
          why: 'Only one can be shown at a time today, and only full screen.',
          alternatives: [
            {
              option: 'Embed the whole page in the app',
              why: 'Works in a day, and brings menus, notes and a clock that the app doesn’t want.',
            },
            { option: 'Write a second renderer for apps', why: 'Two of everything, for ever.' },
          ],
          note: 'The test: two scenes in one page, each in its own rectangle, with none of Arising’s controls.',
          step: 3,
          key: true,
        }) +
        change({
          id: 'lb-host',
          title: 'Let a failure stay inside the picture',
          today: 'A graphics fault asks the person to reload the page.',
          to: 'The library reports the fault, keeps the last picture and tries again. The app decides what to say.',
          why: 'In a meditation, the bell must still ring when the landscape fails.',
          alternatives: [
            {
              option: 'Let the library show its own messages',
              why: 'Right for Arising. In someone else’s app they would be a stranger’s voice.',
            },
          ],
          note: `${link('re-recover', 'Recovery')} does the rest.`,
          step: 1,
        }),
    },
    {
      kind: 'from',
      id: 'lb-from',
      body: `${table(
        ['Part', 'Today'],
        [
          ['A kernel with no knowledge of the page', '<b>Built</b>'],
          ['Signals from outside', '<b>None</b>'],
          ['More than one scene in a page', '<b>None</b>'],
          ['A scene in part of the screen', '<b>None</b>'],
          ['Use by another app', '<b>None</b>'],
        ],
      )}<p>Nothing here holds up work on beauty. But a library that no app has used is only a hope.</p>`,
    },
  ],
};
