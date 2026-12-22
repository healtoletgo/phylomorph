import { arr, B, box, change, fig, fold, h3, mid, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const dot = (x: number, y: number, r: number, c = 'var(--violet)') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;

export const page: Page = {
  id: 'light',
  title: 'Light and sky',
  summary: 'One light for everything, true to the hour and open to the artist.',
  short: {
    idea: 'One Sun, one sky and one air light everything, and an artist can overrule any of it.',
    example: 'At dusk the snow turns pink, the valley turns blue, and one tree stays in moonlight.',
    today: 'Skies are the strongest part of the project. Mountains don’t yet cast shadows.',
    change: 'shadows first',
    now: 'beautiful skies, no shadows',
  },
  weak: {
    grade: 3,
    text: 'Land without cast shadows looks flat at midday, whatever the sky does.',
    settle: { id: 'na-shadow', label: 'mountains that cast shadows' },
  },
  parts: [
    {
      kind: 'to',
      id: 'li-to',
      title: 'Proposed: one light for everything',
      body:
        `
<p>One Sun, one sky and one air light everything in view. When light changes, the mountain, the grass and a hand change together.</p>` +
        fig(
          svg(
            900,
            240,
            'Light leaves the Sun, may be blocked, meets a surface, passes through air and reaches the Eye',
            dot(60, 60, 34, '#f0934f') +
              mid(60, 120, 'Sun, Moon') +
              arr('M100 60H176') +
              box(180, 24, 150, 72, 'Is it blocked?', 'cast shadow', 'open') +
              arr('M332 60H406') +
              box(410, 24, 170, 72, 'Meets a surface', 'colour, thickness', 'good') +
              arr('M582 60H656') +
              box(660, 24, 110, 72, 'Air', 'haze, distance', 'good') +
              arr('M772 60H826') +
              dot(860, 60, 28) +
              mid(860, 66, 'Eye', 'style="fill:var(--bg);font-size:14px"') +
              box(180, 150, 150, 64, 'Sky light', 'from all around', 'good') +
              arr('M332 182 470 100') +
              box(410, 150, 170, 64, 'A light by hand', 'reaches only one thing', 'open') +
              arr('M495 148V100') +
              txt(660, 176, 'Solid: built.', B) +
              txt(660, 198, 'Dashed: still to build.'),
          ),
          'A surface’s brightness is its colour, times the light that reaches it.',
        ) +
        h3('li-day', 'A day, as it should look') +
        table(
          ['Time', 'Sky', 'Land'],
          [
            [
              '<b>Noon</b>',
              'Deep blue above, paler at the horizon',
              'Clean, saturated colour. Shadows are blue-green, never grey',
            ],
            [
              '<b>Sunset</b>',
              'A gold band low down, pink cloud above',
              'A warm rim on every edge, a cool side behind, and long shadows',
            ],
            ['<b>Twilight</b>', 'Blue light from all around', 'Still lit, with no visible source'],
            [
              '<b>Night</b>',
              'Near black between the stars',
              'Always readable. Moonlight is clearly brighter than starlight, and small lit places keep their colour',
            ],
          ],
        ) +
        '<p>Night follows cinema more than physics: a real moonless field would be black on a screen.</p>' +
        h3('li-real', 'True positions, chosen appearance') +
        '<p>The Sun and Moon stand where they really are for a date, time and latitude. How large or bright they look is an artistic choice. A second moon can be added, and it catches the same sunset.</p>' +
        h3('li-inner', 'A light of its own') +
        '<p>Even in the dark, experience is lit. A thought may shine, and warmth may brighten what it touches. How this inner light should look is <a href="#oq-list">still open</a>.</p>' +
        h3('li-far', 'Other skies') +
        `<p>Choosing another place on Earth changes which stars rise. In principle the same control goes further: to another planet, or another star, where familiar constellations come apart. Turning the head never recalculates a galaxy. Only moving far enough to change it does.</p>
<p>The app should say which sky is shown: the true one, an approximation or an invented one.</p>` +
        h3('li-tests', 'Hard cases for later') +
        fold(
          'Sky and weather tests',
          ul([
            'A ridge and a moon that look the same size hide the same part of the Sun, yet their shadows on nearby land differ.',
            'Partial, ring-shaped and total eclipses, with a tiny, an equal and a giant moon.',
            'Stars that appear at the right moment as the sky dims, while glare, corona, air and stars can each be changed alone.',
            'Black space beyond the air, a low moon seen through coloured haze, and an aurora that glows along a path.',
            'Rain and snow drawn as single drops nearby and as a veil far away, without being counted twice.',
            'Moving to another star keeps every star’s identity, and shifts its position and brightness correctly. Turning the head rebuilds nothing.',
          ]),
        ),
    },
    {
      kind: 'mid',
      id: 'li-mid',
      body:
        change({
          id: 'na-shadow',
          title: 'Let mountains cast shadows',
          today:
            'Nothing on land casts a shadow. A slope facing away is darker, but the valley behind it is fully lit.',
          to: 'Any part of the land can answer one question: how shadowed is it here?',
          why: 'Shadow gives land its shape and scale. It is also the first link in the connected scene.',
          alternatives: [
            {
              option: 'Trace extra rays for each pixel',
              why: 'Exact, but dearest while turning, when the phone has least time to spare.',
            },
            {
              option: 'Work out from the light’s side what it can see',
              why: 'Turning stays free. It makes physics the rule and painting the exception.',
            },
            {
              option: 'Paint shadows by hand',
              why: 'Closest to a painter, but a stroke on the picture can’t tell the grass anything.',
            },
          ],
          note: 'Two ways of answering it will be built and compared: working out what the light can see, and painting by hand. A painted shadow is painted on the land, so it stays put as the view turns.',
          step: 3,
          key: true,
        }) +
        change({
          id: 'li-clouds',
          title: 'Add clouds that share the wind',
          today: 'There are no clouds or weather.',
          to: 'Clouds in two layers, moved by the same wind as the grass, casting soft shadows.',
          why: 'Clouds do more for a sky than any other addition, and an earlier version already drew them.',
          alternatives: [
            { option: 'Paint fixed clouds', why: 'Beautiful in one light, wrong in every other.' },
            { option: 'Simulate them in full', why: 'Far too costly for a phone.' },
          ],
          step: 5,
        }) +
        change({
          id: 'li-any',
          title: 'Let light reach only what you choose',
          today: 'The Sun lights everything. One moon can already be lit by another.',
          to: 'A light can be limited to one mountain, one hand or one patch of grass.',
          why: 'This separates a painting from a simulation. It is also the simplest test that <a href="#ph-physics">the artist outranks physics</a>.',
          alternatives: [
            {
              option: 'Use many small lamps',
              why: 'Physically consistent, but light still spills where it isn’t wanted.',
            },
          ],
          step: 3,
        }),
    },
    {
      kind: 'from',
      id: 'li-now',
      body:
        `<div class="shots">${[
          ['dusk-s', 'Mountains pink at dusk', 'Dusk on the mountains'],
          ['night', 'Stars and the Milky Way', 'Midnight'],
          ['moons', 'A thin lit moon', 'A moon with its own light'],
        ]
          .map(([f, a, c]) => `<figure><img src="${f}.jpg" alt="${a}"><figcaption>${c}</figcaption></figure>`)
          .join('')}</div>` +
        table(
          ['Part', 'Today'],
          [
            ['Sky colour through the day', '<b>Built.</b> Calculated from the way air scatters light'],
            ['Sun and Moon positions', '<b>Built,</b> for any date, time and latitude'],
            ['Stars and Milky Way', '<b>Built,</b> as a generated sky and not yet the true star map'],
            ['Distance haze', '<b>Built</b>'],
            ['Light on land', '<b>Partly.</b> Sun and sky light, with no cast shadows'],
            ['Clouds, rain, aurora', '<b>None.</b> Earlier versions had clouds, rain and snow'],
          ],
        ),
    },
  ],
};
