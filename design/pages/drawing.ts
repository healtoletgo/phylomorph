import { arr, B, box, change, fig, h3, mid, rows, svg, table, txt } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'drawing',
  title: 'Drawing',
  summary: 'How each picture is made.',
  short: {
    idea: 'For each pixel, ask what lies in that direction and what it looks like. Do the slow part once.',
    example: 'You turn your head, and the hidden far side of a ridge is never even considered.',
    today: 'It works, and is fast enough on a phone for mountains alone.',
    change: 'let grass test the method',
    now: 'fast for land, untried for grass',
  },
  weak: {
    grade: 2,
    text: 'Turning the head repeats both stages of drawing. The commonest act is also the dearest.',
    settle: { id: 'pe-one', label: 'comparing one stage with two' },
  },
  parts: [
    {
      kind: 'to',
      id: 'dr-to',
      title: 'Proposed: ask one question for each pixel',
      body:
        `
<p>For every pixel, Phylomorph asks: what is in this direction, and what does it look like? The land never has to be sent through the graphics chip as millions of triangles.</p>` +
        fig(
          svg(
            900,
            130,
            'A pixel becomes a direction, then the nearest surface, its colour, the air in between, and the final pixel',
            rows([
              ['Pixel', 'one of millions'],
              ['Direction', 'from the Eye'],
              ['What is there?', 'land, sea or sky'],
              ['Its colour', 'matter and light'],
              ['The air', 'haze between'],
            ])
              .map(
                ([a, b], i) =>
                  box(8 + i * 180, 30, 152, 72, a, b, i === 2 ? 'soft' : '') +
                  (i < 4 ? arr(`M${162 + i * 180} 66H${186 + i * 180}`) : ''),
              )
              .join(''),
          ),
          '“What is there?” is the slow step, so the design works hard to avoid repeating it.',
        ) +
        h3('dr-eye', 'What a fixed Eye makes possible') +
        fig(
          svg(
            900,
            270,
            'From a fixed Eye, sightlines reach only the parts of the land not hidden by nearer ridges',
            '<path d="M70 235 210 218 300 150 372 214 470 196 590 96 668 188 744 172 842 60 890 100V262H70Z" fill="var(--dusk)"/><path d="M70 235 210 218 300 150M470 131"  fill="none"/><path d="M70 235 210 218 300 150M505 167 590 96M731 0" fill="none" stroke="var(--good)" stroke-width="6"/><path d="M300 150 372 214 470 196 505 167M590 96 668 188 744 172 842 60" fill="none" stroke="var(--coral)" stroke-width="4" stroke-dasharray="3 7"/>' +
              '<circle cx="70" cy="205" r="18" fill="var(--violet)"/>' +
              `<path d="M88 203 297 149M88 200 505 105M88 200 587 95" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".6"/>` +
              mid(70, 176, 'Eye', B) +
              txt(196, 146, 'seen', `${B} style="fill:var(--good)"`) +
              mid(430, 236, 'hidden, for now', B) +
              mid(735, 214, 'hidden, for now', B),
          ),
          'In the current mountains, only about a third of the land can ever be seen from the Eye. The rest is found once, and skipped for as long as the land keeps its shape.',
        ) +
        h3('dr-ways', 'Three ways to draw, one way to describe') +
        table(
          ['Way', 'Good for', 'Example'],
          [
            ['Work it out for each pixel', 'Large smooth things', 'Sky, haze, hills'],
            ['Work it out once and keep it', 'Things that rarely change', 'The shape of the land, a cast shadow'],
            ['Draw many small copies', 'Small moving things', 'Grass, leaves, birds'],
          ],
        ) +
        '<p>A phenomenon is described once. The system picks the cheapest way, and the choice must never show in the picture.</p>',
    },
    {
      kind: 'mid',
      id: 'dr-mid',
      body:
        change({
          id: 'dr-grass',
          title: 'Let grass decide how far one language can go',
          today:
            'Expressions describe skies and surfaces. They have no loops or lists, so they can’t yet describe a field of blades.',
          to: 'Describe grass in the same way as everything else, and find out how it must be drawn.',
          why: 'If grass needs its own language, the central idea of one description is wrong. Better to learn that from one patch.',
          alternatives: [
            {
              option: 'Grow the expressions into a full programming language',
              why: 'Handles everything, and becomes a project of its own.',
            },
            {
              option: 'Split now: formulas for appearance, hand-written code for shapes',
              why: 'Practical, but gives up before trying.',
            },
          ],
          note: 'See <a href="#pa-patch">one patch of grass</a>.',
          step: 3,
          key: true,
        }) +
        change({
          id: 'dr-holes',
          title: 'Fix two gaps in the kernel',
          today: 'A condition can’t sit inside another. A picture can use only one stored image.',
          to: 'Allow both.',
          why: 'At night the mountains recalculate the Milky Way for every sky pixel, because the one stored image is already used.',
          alternatives: [
            { option: 'Work around them each time', why: 'Already happening, and it costs time on every frame.' },
          ],
          step: 2,
        }) +
        change({
          id: 'dr-tag',
          title: 'Give the renderer a private label for each thing',
          today: 'A pixel can say only “land”, “sea” or “sky”.',
          to: 'It carries a small number that answers “what did I tap?”',
          why: 'Tapping a tree in front of a mountain has to find the tree.',
          alternatives: [
            { option: 'Work out each tap separately', why: 'Fine for land, unreliable for overlapping leaves.' },
            {
              option: 'Make the label part of the design',
              why: 'Then everything must be an object. Keep it a private detail.',
            },
          ],
          step: 3,
        }) +
        change({
          id: 'dr-old',
          title: 'Delete drawing methods nobody uses',
          today: 'Older cameras and comparison modes remain, and some speed tests measure programs no one opens.',
          to: 'One everyday camera, ordinary perspective, and tests that time it.',
          why: 'Every extra path is another place for faults to hide.',
          alternatives: [
            { option: 'Keep them for comparison', why: 'Earlier versions stay available through saved tags.' },
          ],
          step: 2,
        }),
    },
    {
      kind: 'from',
      id: 'dr-now',
      body:
        fig(
          svg(
            900,
            130,
            'Today: find each surface and keep it, then colour every pixel from what was kept',
            box(10, 25, 270, 82, '1. Find', 'what each pixel sees,|using the hidden-land table', 'good') +
              arr('M282 66H316') +
              box(320, 25, 250, 82, 'Keep', 'surface and distance,|16 bytes a pixel') +
              arr('M572 66H606') +
              box(610, 25, 280, 82, '2. Colour', 'land, sea, sky and haze', 'good'),
          ),
          'Moving the Sun repeats only stage 2. Turning repeats both.',
        ) +
        table(
          ['Detail', 'Today'],
          [
            ['Graphics', 'WebGPU only. A browser without it sees an explanation'],
            ['Shapes drawn', 'A single triangle that covers the screen, and the colour of every pixel is calculated'],
            ['Land', '556 directions by 913 distances around the Eye'],
            ['Checking', 'The land is computed a second time in Rust, and compared'],
            ['Lens', 'Ordinary perspective, normally from 5° to a wide view. Others remain for study'],
          ],
        ),
    },
  ],
};
