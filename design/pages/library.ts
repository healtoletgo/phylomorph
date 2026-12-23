import { decision } from '../decide.ts';
import { arr, box, decisions, fig, h3, lead, link, svg, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'library',
  title: 'Using it in an app',
  summary: 'How another app shows a Phylomorph scene.',
  body: [
    lead(
      'Phylomorph draws a living scene inside somebody else’s app, and leaves the app in charge.',
      'Bell &amp; Silence rings a bell. In the scene, a wave of light crosses the valley.',
    ),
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
            '',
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
      '<p>These are the rows of the form card that opens every page of the <a href="#painting">Library</a>.</p>' +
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
    decisions('lb-mid', decision('lb-input') + decision('lb-page') + decision('lb-host')),
  ].join(''),
};

/** What the Status page says under this page's rows (design/pages.ts collects it). */
export const note: string =
  '<p>Nothing here holds up work on beauty. But a library that no app has used is only a hope.</p>';
