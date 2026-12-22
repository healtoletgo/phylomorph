import { change, fig, h3, link, mid, svg, table, txt, ul } from '../lib.ts';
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
  weak: {
    grade: 2,
    text: 'Practices are the project’s oldest purpose, and none exists in the current version. The landscape may have taken its place.',
    settle: { id: 'pr-first', label: 'one whole practice' },
  },
  parts: [
    {
      kind: 'to',
      id: 'pr-to',
      title: 'Proposed: a scene with a shape in time',
      body:
        `<p class="lead">Phylomorph grew out of a meditation app, and stillness is still its first use. A practice is a scene with a shape in time: it begins, it asks for a little attention, and it ends.</p>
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
        '<p>Each is a page of its own, and each asks something new of the system.</p>' +
        table(
          ['Practice', 'What the person sees', 'Brings together'],
          [
            [
              '<b>Ten breaths</b>',
              'A drop swells with each breath and leaves a dot. The tenth closes the circle',
              'Ink',
            ],
            ['<b>The hand, lit</b>', 'A light moves from fingertip to fingertip', 'Ink, body'],
            [
              '<b>Mudra into ring</b>',
              'Thumb meets finger. The circle they make lifts away as ink, and later returns',
              'Ink, body',
            ],
            ['<b>Roots</b>', 'A seated figure’s roots go a little deeper with each out-breath', 'All'],
            [
              '<b>Lying under the sky</b>',
              'Tonight’s real stars turn overhead. Clouds form and dissolve with the breath',
              'All',
            ],
            ['<b>Footfalls</b>', 'A slow walker. Each step leaves a mark that soaks away', 'All'],
            ['<b>Tree pose</b>', 'A figure and a young tree sway in the same air', 'All'],
            [
              '<b>Widening circles</b>',
              'Light spreads from the chest to someone near, to strangers, to the stars',
              'All',
            ],
            ['<b>One point</b>', 'Touch a point on the hand. Ink runs along its traditional path', 'Ink, body'],
            [
              '<b>Weather in the body</b>',
              'Press where something is felt, and say it in nature’s words: warm like sun, heavy like stone, moving like air',
              'All',
            ],
            ['<b>Salute to the sun</b>', 'A sequence of poses, one for each breath, as the Sun rises', 'All'],
            [
              '<b>Into the sky</b>',
              'With each out-breath a little of the figure drifts among the stars, and returns',
              'All',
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
      body:
        change({
          id: 'pr-first',
          title: 'Make one whole practice, in Bell &amp; Silence',
          today:
            'Arising has no practice, no timer and no sound. Bell &amp; Silence has all three, with a drawn sky and small pictures of the breath, and no land.',
          to: 'One real practice from the app, start to finish, with a Phylomorph landscape. The app keeps the time, the bells and Stop.',
          why: 'It is useful the day it exists, and tests what a landscape demo doesn’t: running for forty minutes on a warm phone, slow change, a locked screen and leaving a person alone.',
          alternatives: [
            { option: 'Build a timer and bells into Arising', why: 'A second meditation app, and a worse one.' },
            {
              option: 'Build all twelve small practices',
              why: 'Each needs something that doesn’t exist yet. Let them come as those arrive.',
            },
          ],
          step: 5,
          key: true,
        }) +
        change({
          id: 'pr-sense',
          title: 'Let people mark what they feel',
          today: 'There is no way to say where something is felt.',
          to: 'Press a place on the body, or beside it, and give it a size, an edge and a texture. No name is asked for.',
          why: 'It joins body, thought and light in one act, which few other features do.',
          alternatives: [
            { option: 'A list of symptoms to pick from', why: 'Turns a feeling into a form to fill in.' },
            { option: 'Colours with fixed meanings', why: 'Dark isn’t always distress, and bright isn’t always well.' },
          ],
          note: `How a feeling can be described is under ${link('bo-sense', 'The body')}.`,
          step: 5,
        }),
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
