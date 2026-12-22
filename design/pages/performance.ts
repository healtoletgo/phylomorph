import { change, h3, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const bar = (n: string, v: number, lim: number, c = 'var(--violet)') =>
  `<div class="bar"><span>${n}</span><div><i style="width:${(v / 26) * 100}%;background:${c}"></i><s style="left:${(lim / 26) * 100}%"></s></div><b>${v}</b></div>`;

export const page: Page = {
  id: 'performance',
  title: 'Speed',
  summary: 'Sixty pictures a second, on a warm phone.',
  short: {
    idea: 'The fastest work is work not done. Quality is never lowered to gain speed.',
    example: 'Moving the Sun repaints the mountains without working out their shape again.',
    today: 'Mountains leave 7 of the 16.7 milliseconds available. The main scene is untimed.',
    change: 'time the real scene',
    now: 'room to spare, with one large unknown',
  },
  weak: {
    grade: 2,
    text: 'The main scene has never been timed on a phone, so the time left for grass and shadow is a guess.',
    settle: { id: 'pe-eye', label: 'phone timings' },
  },
  parts: [
    {
      kind: 'to',
      id: 'pe-to',
      title: 'Proposed: never do work that doesn’t show',
      body:
        `
<p>The aim is 60 pictures a second on a good phone, at full sharpness, even when the phone is warm. That leaves 16.7 milliseconds for each one.</p>` +
        h3('pe-rules', 'Where speed comes from') +
        table(
          ['Rule', 'In practice'],
          [
            [
              '<b>Don’t compute what can’t be seen</b>',
              'Hidden land is found once, and skipped until the land changes',
            ],
            ['<b>Don’t repeat what hasn’t changed</b>', 'A still scene draws nothing at all'],
            ['<b>Never make a person wait</b>', 'A drag always answers. Detail may arrive a moment later'],
            ['<b>Never lower the quality</b>', 'Making it blurrier is not a speed improvement'],
            ['<b>Judge a warm phone</b>', 'Phones slow down as they heat up, so that is the normal case'],
          ],
        ) +
        h3('pe-soft', 'When there isn’t time') +
        '<p>“Never lower the quality” applies to the finished picture. While the view is moving, the finest detail may arrive a moment late. Everything else has to match already: shape, position, colour, brightness and how much of each thing there is. At rest it always reaches full sharpness.</p>',
    },
    {
      kind: 'mid',
      id: 'pe-mid',
      body:
        change({
          id: 'pe-eye',
          title: 'Time the scene people actually use',
          today:
            'The main scene, called The Eye, has never been timed on a phone. The figures below come from the Mountains and Headland studies.',
          to: 'Turn, zoom, relight and edit are timed on a real phone before grass is added, and again after.',
          why: 'Every later decision about grass and shadow depends on how much time is left.',
          alternatives: [
            {
              option: 'Trust the desktop figures',
              why: 'Phones differ in ways that have already reversed earlier results.',
            },
          ],
          step: 2,
          key: true,
        }) +
        change({
          id: 'pe-worker',
          title: 'Reshape land without freezing the page',
          today: 'Raising a summit reads back and repacks 507,000 values on the same thread that handles touch.',
          to: 'Do that in the background.',
          why: 'A slider that sticks feels broken, however good the picture is.',
          alternatives: [
            {
              option: 'Rebuild only when the slider is released',
              why: 'Simple, but the person can’t see what they are doing.',
            },
            { option: 'Rebuild only the changed area', why: 'Better still, and worth trying after.' },
          ],
          step: 2,
        }) +
        change({
          id: 'pe-one',
          title: 'Check that two stages still beat one while turning',
          today: 'Turning repeats both stages of drawing, and stores 16 bytes for each pixel between them.',
          to: 'Measure one combined stage for turning, and keep whichever wins.',
          why: 'Storing a surface helps only if it is used again. While turning, it is not.',
          alternatives: [{ option: 'Assume it is fine', why: 'It may be. It has simply not been measured.' }],
          step: 2,
        }),
    },
    {
      kind: 'from',
      id: 'pe-now',
      body:
        '<div class="bars">' +
        bar('Headland, drawn from nothing', 24.7, 16.7, 'var(--coral)') +
        bar('Headland, with its surfaces kept', 2.25, 16.7) +
        bar('Mountains, turning, before the hidden-land table', 14.6, 16.7) +
        bar('Mountains, turning', 9.73, 16.7) +
        bar('Mountains, moving the Sun', 1.91, 16.7) +
        '</div><p class="cap">Milliseconds of graphics time for one picture, typical value, on one recent iPhone at full resolution. The upright line is the 16.7 limit.</p>' +
        ul([
          '<b>Moving the Sun is almost free,</b> because the surfaces are kept.',
          '<b>Turning the mountains leaves 7.0 ms.</b> Shadows, grass, water and thoughts must share it.',
          '<b>These are short tests.</b> Sustained speed on a warm phone is unknown.',
        ]),
    },
  ],
};
