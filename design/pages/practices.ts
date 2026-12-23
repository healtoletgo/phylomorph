import { decision } from '../decide.ts';
import { fig, h3, link, mid, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'practices',
  title: 'Practices',
  summary: 'Stillness, breath and attention, guided by a picture.',
  short: {
    idea: 'A practice is a scene with a shape in time. The picture itself is the guide.',
    example: 'A light rests in your left palm, fades, and settles in your right. You follow it.',
    today: 'None in the current version.',
    change: 'one whole practice',
    now: 'described, and mostly not built',
  },
  parts: [
    {
      kind: 'to',
      id: 'pr-to',
      title: 'Proposed: a scene with a shape in time',
      body:
        `<p class="lead">Phylomorph’s first use is Bell &amp; Silence, a meditation app, and stillness is what it is for first. A practice is a scene with a shape in time: it begins, it asks for a little attention, and it ends.</p>
<p>Nothing here needs instructions on screen. A light settles in the left hand, stays, fades, and settles in the right. The person follows. The picture <em>is</em> the instruction.</p>` +
        h3('pr-day', 'A day and a night, in ten minutes') +
        '<p>Choose a length. The marks disappear and only Stop remains. The Sun comes up, and the view turns slowly to follow it across the land. When it sets, the Moon takes over. The practice ends as the next Sun appears. Nothing ever jumps, and either the Sun or the Moon is always in sight.</p>' +
        fig(
          svg(
            900,
            210,
            'A strip from sunrise through noon, sunset, moonrise and night to the next sunrise, with the view following the Sun and then the Moon',
            `<defs><linearGradient id="dayg"><stop offset="0" stop-color="#e9976b"/><stop offset=".12" stop-color="#8db4d8"/><stop offset=".4" stop-color="#8db4d8"/><stop offset=".52" stop-color="#e58358"/><stop offset=".62" stop-color="#2f315f"/><stop offset=".9" stop-color="#24264a"/><stop offset="1" stop-color="#e9976b"/></linearGradient></defs><rect x="20" y="16" width="860" height="140" rx="8" fill="url(#dayg)"/><path d="M20 156V128L110 96 170 120 260 84 350 126 470 104 560 130 660 90 760 124 880 98V156Z" fill="#2c3327"/><path d="M50 96Q245-32 470 98" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 6"/><path d="M520 88Q690-20 850 86" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="3 6"/><circle cx="250" cy="33" r="13" fill="#fff3d2"/><circle cx="690" cy="35" r="11" fill="#e8e6f2"/>` +
              txt(20, 184, 'sunrise') +
              mid(250, 184, 'follow the Sun') +
              mid(495, 184, 'sunset') +
              mid(690, 184, 'follow the Moon') +
              txt(880, 184, 'sunrise', 'text-anchor="end"'),
          ),
          'An earlier version did this, and it could be left running on a phone as something to sit with.',
        ) +
        h3('pr-twelve', 'Twelve small practices') +
        '<p>Each is a page of its own, and each asks something new of the system: of <a href="#transform">becoming</a>, of <a href="#body">the body</a>, or of the whole Library.</p>' +
        table(
          ['Practice', 'What the person sees', 'Asks of'],
          [
            [
              '<b>Ten breaths</b>',
              'A drop swells with each breath and leaves a dot. The tenth closes the circle',
              '<a href="#transform">Becoming</a>',
            ],
            [
              '<b>The hand, lit</b>',
              'A light moves from fingertip to fingertip',
              '<a href="#transform">Becoming</a>, <a href="#body">the body</a>',
            ],
            [
              '<b>Mudra into ring</b>',
              'Thumb meets finger. The circle they make lifts away as ink, and later returns',
              '<a href="#transform">Becoming</a>, <a href="#body">the body</a>',
            ],
            [
              '<b>Roots</b>',
              'A seated figure’s roots go a little deeper with each out-breath',
              'Becoming, the body, the Library',
            ],
            [
              '<b>Lying under the sky</b>',
              'Tonight’s real stars turn overhead. Clouds form and dissolve with the breath',
              'Becoming, the body, the Library',
            ],
            [
              '<b>Footfalls</b>',
              'A slow walker. Each step leaves a mark that soaks away',
              'Becoming, the body, the Library',
            ],
            ['<b>Tree pose</b>', 'A figure and a young tree sway in the same air', 'Becoming, the body, the Library'],
            [
              '<b>Widening circles</b>',
              'Light spreads from the chest to someone near, to strangers, to the stars',
              'Becoming, the body, the Library',
            ],
            [
              '<b>One point</b>',
              'Touch a point on the hand. Ink runs along its traditional path',
              '<a href="#transform">Becoming</a>, <a href="#body">the body</a>',
            ],
            [
              '<b>Weather in the body</b>',
              'Press where something is felt, and say it in nature’s words: warm like sun, heavy like stone, moving like air',
              'Becoming, the body, the Library',
            ],
            [
              '<b>Salute to the sun</b>',
              'A sequence of poses, one for each breath, as the Sun rises',
              'Becoming, the body, the Library',
            ],
            [
              '<b>Into the sky</b>',
              'With each out-breath a little of the figure drifts among the stars, and returns',
              'Becoming, the body, the Library',
            ],
          ],
        ) +
        h3('pr-score', 'A practice is a score') +
        `<p>Like music, it is a line of events with lengths: a bell, a silence, seven breaths, a change of light, a few words. Lengths can stretch, so that the same practice fits five minutes or forty. The author of a practice and the author of a landscape use the ${link('language', 'same language')}.</p>` +
        h3('pr-care', 'Care for the person') +
        ul([
          'The body leads. A picture follows the breath, and never tells it to hurry.',
          'Nothing scores, counts streaks or congratulates.',
          'Stop is always one touch, and stopping is never a failure.',
          'What someone feels is theirs. It isn’t saved unless they choose.',
          'A figure’s pose isn’t a promise that it is safe for everyone.',
        ]),
    },
    {
      kind: 'mid',
      id: 'pr-mid',
      body: decision('pr-first') + decision('pr-sense'),
    },
    {
      kind: 'from',
      id: 'pr-from',
      body: table(
        ['Part', 'Today'],
        [
          ['A day and a night, with a timer', '<b>Not in Arising</b> Landfall had it. Arising can already play a day'],
          ['Ten breaths', '<b>Partly</b> Built once, as a separate page'],
          ['The other eleven', '<b>None</b> Described only'],
          ['Bells and practice scores', '<b>None</b> in Phylomorph. A sister app, Bell &amp; Silence, has both'],
          ['Sound of any kind', '<b>None</b> except recordings a person attaches'],
        ],
      ),
    },
  ],
};
