import { decision } from '../decide.ts';
import { arr, box, fig, h3, svg, table } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'painting',
  title: 'Painting nature',
  summary: 'Evoking nature instead of simulating it.',
  short: {
    idea: 'Nature is a vocabulary to paint with. What usually belongs somewhere appears by itself, and an artist can change any of it.',
    example: 'The Moon has a violet halo every night, because someone wanted one.',
    today: 'One glowing band and pink snow work this way.',
    change: 'one rule for the placed and the calculated',
    now: 'a sky, some snow and one glowing band',
  },
  parts: [
    {
      kind: 'to',
      id: 'pn-to',
      title: 'Proposed: evoke nature, don’t simulate it',
      body:
        `<blockquote>A painter doesn’t simulate the ocean. A painter understands the ocean well enough to evoke it.</blockquote>
<p class="aside">This page is the Library’s idea. Each page after it describes one form of nature in the same order: what it is, how it is written, how it appears at each distance, what it depends on and what it shapes. The lines of scene language are sketches, as in the introduction: the spelling is not settled, and none of them runs yet.</p>
<p>There are two ways to make a convincing river. One calculates how water behaves and hopes that beauty comes out. The other knows what rivers <em>look like</em>: smooth where they run deep, folded behind a rock, white where they fall. Then it places those things where they belong. Phylomorph does the second.</p>` +
        table(
          ['Approach', 'The question it asks', 'Its place here'],
          [
            ['Simulation', 'Given these laws, what happens?', 'A tool, for when it is truly the simplest'],
            [
              'Knowledge of nature',
              'Given this place, what would usually be here?',
              'The default. A rock in a stream gets its wake without anyone asking',
            ],
            ['The artist', 'What should this feel like?', 'The last word, always'],
          ],
        ) +
        h3('pn-cause', 'A thing, apart from its cause') +
        '<p>In nature, a halo around the Moon needs ice high in the air. In Phylomorph the halo is a thing in itself: a ring of light with a size, a width and a colour. Ice is one reason for it to appear. “Because I want one” is another, and it works exactly as well.</p>' +
        fig(
          svg(
            900,
            250,
            'Three origins, a rule of nature, the artist and a companion, lead to one halo, which leads to the picture',
            box(20, 16, 270, 60, 'Nature’s usual rule', 'high thin cloud near the Moon') +
              box(20, 95, 270, 60, 'The artist', '“violet, every night”') +
              box(20, 174, 270, 60, 'A companion', 'suggests one, later', 'open') +
              box(385, 75, 200, 100, 'A halo', 'size, width,|colour, strength', '') +
              box(680, 75, 200, 100, 'The picture', 'can’t tell where|it came from', '') +
              arr('M290 46 381 105') +
              arr('M290 125H381') +
              arr('M290 204 381 146') +
              arr('M585 125H676'),
          ),
          'What draws the halo never asks why it exists.',
        ) +
        h3('pn-eclipse', 'An eclipse, taken apart') +
        '<p>An eclipse isn’t one effect. It is six ordinary ones that nature happens to bring together, and each can be used alone.</p>' +
        table(
          ['Ingredient', 'As nature has it', 'As a dream might'],
          [
            ['The Moon covers the Sun', 'They line up', 'They line up every evening'],
            ['The corona', 'Pearl white, only when the Sun is covered', 'A violet crown on a full moon'],
            ['The sky darkens', 'To deep blue', 'It stays bright turquoise'],
            ['Stars appear', 'As the sky dims', 'They shine at noon'],
            ['A glow round the horizon', 'Orange, on every side', 'Green'],
            ['The land dims', 'With the Sun', 'It never notices'],
          ],
        ) +
        h3('pn-library', 'A vocabulary of nature') +
        table(
          ['Where', 'Some of the words'],
          [
            ['Sky', 'Halo, corona, twilight band, aurora, shafts of light, rainbow, falling stars, the Milky Way'],
            ['Air', 'Valley mist, haze, cloud, rain, snow, snow blown off a ridge'],
            ['Land', 'Glow on the last peak, cool light from the valley, frost, wet stone, moss on the shaded side'],
            ['Water', 'Wake, eddy, foam at the edge, glitter, a still pool. <a href="#water">More under Water</a>'],
            ['Living things', 'Undergrowth where the canopy opens, seed heads, a scatter of birds'],
          ],
        ) +
        '<p>None of these is a separate program. Each is a small arrangement of the same few operations: a ring, a gradient, a drift, a glow.</p>' +
        h3('pn-over', 'Overruling what nature suggests') +
        '<p>A generated wake is a suggestion. An artist can accept it or do any of these.</p>' +
        table(
          ['Choice', 'What happens'],
          [
            ['Leave it', 'It follows the rock, wherever the rock goes'],
            ['Adjust it', 'Make it wider. It still follows the rock'],
            ['Hide it', 'This rock has no wake'],
            ['Replace it', 'Something else trails from the rock: light, or petals'],
            ['Place one by hand', 'A wake with no rock at all'],
            ['Freeze it', 'Keep exactly this one, whatever changes'],
          ],
        ) +
        h3('pn-lights', 'Three things light can do, kept separate') +
        '<p>What a light <b>looks like</b>, what it <b>shines on</b> and what <b>reflects</b> it usually agree, and start out agreeing. But each can be changed alone: a huge moon that lights nothing, warm light under a blue sky, a lake that reflects a different night.</p>' +
        h3('pn-dream', 'Dreamlike naturalism') +
        '<p>That is the name for the look being aimed at. Things have real scale, depth and irregularity, and light passes through what is thin. Then ordinary rules can be set aside whenever the artist likes.</p><p>The two help each other. A flower convincing enough to touch is far stranger when it turns out to hold a night sky. Realism isn’t the measure, though: sometimes one brushstroke persuades more than a thousand exact calculations.</p>',
    },
    {
      kind: 'mid',
      id: 'pn-mid',
      body: decision('pn-alike') + decision('pn-library-first') + decision('ph-physics'),
    },
    {
      kind: 'from',
      id: 'pn-from',
      body:
        table(
          ['Idea', 'Today'],
          [
            [
              'A thing that ignores its natural cause',
              '<b>Built</b> once: a luminous band on the mountains, on or off, at a height or tied to the snow line',
            ],
            ['Natural defaults', '<b>Partly</b> Sun, sky, haze and snow'],
            ['Hide or replace a generated thing', '<b>None</b>'],
            ['Light kept separate from what it shines on', '<b>Partly</b> For moons only'],
          ],
        ) +
        h3('pn-risks', 'How this could go wrong') +
        table(
          ['Risk', 'The guard against it'],
          [
            ['Twenty good wakes make one bad river', 'Say how two effects combine, for each kind of effect'],
            [
              'Painted things look flat when zoomed or moved',
              'A mist has a real place and depth, however cheaply it is drawn',
            ],
            ['Rules for “what belongs here” multiply for ever', 'Add a rule only when two scenes want it'],
            ['Avoiding physics becomes its own dogma', 'Use the calculation when it is simpler. The Sun’s path is one'],
          ],
        ),
    },
  ],
};
