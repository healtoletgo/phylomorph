import { arr, B, box, change, fig, h3, rows, svg, table, txt } from '../lib.ts';
import type { Page } from '../page.ts';

const pic = (f: string, a: string, c: string) =>
  `<figure class="pic"><img src="${f}.jpg" alt="${a}"><figcaption>${c}</figcaption></figure>`;

export const page: Page = {
  id: 'body',
  title: 'The body',
  summary: 'The part of experience that is always closest.',
  short: {
    idea: 'The body is the part of experience that is always there, so it belongs in the scene.',
    example: 'You breathe out, and the light over the land softens with you.',
    today: 'A detailed body exists as a separate study. It isn’t yet beautiful.',
    change: 'start with a breath, then one hand',
    now: 'a finished study, not yet connected',
  },
  weak: {
    grade: 3,
    text: 'The body was made separately, with its own lamp and its own way of drawing. It may not survive the move.',
    settle: { id: 'bo-one', label: 'drawing it by the common rules' },
  },
  parts: [
    {
      kind: 'to',
      id: 'bo-to',
      title: 'Proposed: the body at the centre',
      body:
        `
<p>In real experience the body is always there: hands at the edge of sight, breath, warmth, the weight of sitting. Phylomorph should have it too, as one more thing that appears.</p>` +
        h3('bo-near', 'What is closest gets the most care') +
        fig(
          svg(
            900,
            150,
            'Closeness to experience, from hands to the sky',
            rows([
              ['Hands', 'seen all day'],
              ['Face', 'seen in mirrors'],
              ['Body', 'mostly felt'],
              ['Nearby world', 'plants, ground'],
              ['Sky', 'never reached'],
            ])
              .map(([a, b], i) => box(6 + i * 180, 60 - i * 8, 168, 56 + i * 8, a, b, i < 3 ? 'soft' : ''))
              .join('') +
              arr('M20 138H880') +
              txt(20, 30, 'Closest to experience', B) +
              txt(880, 20, 'Furthest', `${B} text-anchor="end"`),
          ),
          'A wrong finger is felt at once. A wrong star rarely is. Effort follows that order.',
        ) +
        h3('bo-style', 'Accurate underneath, simple on the surface') +
        '<p>Joints bend only as far as real ones do. The skin stays plain. A face needs restraint: too much detail makes it a particular person, and the viewer starts judging instead of being.</p>' +
        h3('bo-uses', 'What a body makes possible') +
        table(
          ['Use', 'What the person experiences'],
          [
            ['Breath', 'The chest rises, and the land can swell with it'],
            ['A body scan', 'Warmth moves slowly through a transparent body'],
            ['A posture or hand position', 'A figure to follow, seen from any side'],
            ['Where it hurts, or tingles', 'A light placed on the body. A felt sense may sit outside the skin'],
            ['Traditional maps', 'Acupuncture points, meridians and chakras, shown as traditions and never as anatomy'],
            ['Letting go', 'The body dissolves into <a href="#mf-change">ink</a>'],
          ],
        ) +
        h3('bo-maps', 'Many maps, one body') +
        '<p>Bones, meridians and an ache can be laid over the same figure. They aren’t the same kind of truth, and the picture must never blur them.</p>' +
        table(
          ['Map', 'What it claims', 'Example'],
          [
            ['Anatomy', 'This structure is there', 'Bones, muscles, nerves'],
            ['Measurement', 'This is happening now', 'Pulse, breath, balance'],
            ['Tradition', 'This is how a practice sees it', 'Meridians, chakras'],
            ['Experience', 'This is what the person feels', 'Tightness, warmth, nothing at all'],
            ['Attention', 'This is where you are invited to look', 'A light resting in the palm'],
          ],
        ) +
        '<p>One map leads at a time, and any others stay quiet behind it. New maps can be added without changing the body.</p>' +
        h3('bo-place', 'Every place has an address') +
        '<p>A mark on the wrist stays on the wrist when the arm turns, when the body is drawn differently, and on a taller person. An address can be a point, a path, an area, something deep inside, or a space <em>around</em> the body.</p>' +
        h3('bo-sense', 'Describing a feeling without naming it') +
        table(
          ['A feeling can have', 'From', 'To'],
          [
            ['Size', 'A pinpoint', 'The whole body'],
            ['Edge', 'Sharp', 'Impossible to find'],
            ['Texture', 'Smooth', 'Grainy, buzzing, threadlike'],
            ['Movement', 'Still', 'Spreading, drifting, drawing in'],
            ['Rhythm', 'Steady', 'Pulsing, fluttering'],
            ['Certainty', 'Clear', '“Somewhere around here”'],
          ],
        ) +
        '<p>The person’s own report is always right. The software doesn’t decide that dark means pain or bright means well, and a feeling may lie outside the skin or be an absence.</p>' +
        h3('bo-age', 'A whole life') +
        '<p>One control could carry a body from old age back through childhood to the newborn, and on to conception: a single drop. A plant already grows from a seed. A person is a form that grows too, and both begin as something very like ink.</p>' +
        h3('bo-hand', 'One beautiful hand') +
        '<p>Look down. A hand rests on a knee, its fingers slightly curved. Late sunlight comes between them, and the fingertips are warm and faintly clear. A flower grows beside it, in the same light.</p><p>A whole beautiful body is a very large task. One hand is difficult enough, says a great deal, and is the part of us we see most. The studies so far are good anatomy without much feeling, and a grey figure in an empty space can’t say warmth, weight or ease.</p>',
    },
    {
      kind: 'mid',
      id: 'bo-mid',
      body:
        change({
          id: 'bo-first',
          title: 'Start with breath, then one hand',
          today: 'There is no body.',
          to: 'First a breath that can move the light or the land. Then <a href="#bo-hand">one beautiful hand</a>, beside a flower, in the same Sun. Then a whole body.',
          why: 'Breath is one number that rises and falls. It tests a felt, placeless phenomenon at almost no cost.',
          alternatives: [
            {
              option: 'Begin with a full body',
              why: 'Very large, and it would arrive before the ideas it depends on.',
            },
            {
              option: 'Leave the body out',
              why: 'The founding statement names bodies. Without one, this is a landscape.',
            },
          ],
          step: 5,
          key: true,
        }) +
        change({
          id: 'bo-one',
          title: 'Draw the body by the same rules as everything else',
          today: 'The body study has its own renderer and a fixed lamp.',
          to: 'The scene’s Sun lights the body, and the body casts a shadow on the grass.',
          why: 'A body lit differently from its surroundings looks pasted in.',
          alternatives: [
            {
              option: 'Keep the study’s renderer',
              why: 'Looks good alone, but can’t share light or shadow with the land.',
            },
          ],
          step: 5,
        }) +
        change({
          id: 'bo-private',
          title: 'Keep body tracking on the device',
          today: 'Nothing is tracked.',
          to: 'If a camera ever drives the hands, its pictures never leave the device. It is off until asked for.',
          why: 'A camera in a private space needs the strictest rule available.',
          alternatives: [{ option: 'Send video to a service', why: 'More accurate, but not acceptable here.' }],
          step: 5,
        }),
    },
    {
      kind: 'from',
      id: 'bo-now',
      body:
        pic('i-body', 'A seated grey figure with crossed legs', 'The Human Form Explorer, a separate study.') +
        table(
          ['The study has', 'Amount'],
          [
            ['Bones', '180, under 105 names, fitted inside one body'],
            ['Acupuncture points', '361 standard points, at 670 places'],
            ['Chakras', '35, at 45 places, each naming its tradition'],
            ['Styles', 'Silhouette, contour, soft form, wash, luminous, transparent'],
          ],
        ) +
        '<p>The bones and points come from open sources that require credit and sharing under the same licence, so any page that shows them must carry that credit. Recorded human motion has been used only to check that movement looks natural. Its licence doesn’t allow it to be published.</p><p><b>Arising has no body.</b></p>',
    },
  ],
};
