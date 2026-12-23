import { decision } from '../decide.ts';
import { arr, B, fig, h3, mid, rows, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const V = [
  'Framed saddle',
  'Single summit',
  'Layered mountains',
  'Boulder and mountain',
  'Rolling grass hills',
  'Wooded hillside',
  'River valley',
  'Rocky stream',
  'Reflective bend',
  'Solitary tree',
  'River mouth',
  'Sweeping coast',
  'Open ocean',
  'Rocky headland',
  'Coastal hill',
  'Woodland refuge',
];

const wheel = V.map((n, i) => {
  const a = (i * Math.PI) / 8 - Math.PI / 2,
    x = 450 + 178 * Math.cos(a),
    y = 236 + 178 * Math.sin(a),
    lx = 450 + 200 * Math.cos(a),
    ly = 241 + (i % 8 === 0 ? 204 : 200) * Math.sin(a),
    an = Math.abs(Math.cos(a)) < 0.05 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
  const c = i < 4 ? 'var(--violet)' : i < 10 ? 'var(--good)' : i < 13 ? '#4f8fc0' : 'var(--coral)';
  return (
    `<path d="M450 236 ${x.toFixed(0)} ${y.toFixed(0)}" stroke="currentColor" opacity=".18"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="8" fill="${c}"/>` +
    txt(lx.toFixed(0), ly.toFixed(0), n, `text-anchor="${an}"`)
  );
}).join('');

export const page: Page = {
  id: 'views',
  title: 'Places and views',
  summary: 'A world composed from where the Eye stands.',
  short: {
    idea: 'A world is a ring of pictures around the Eye, and each one should be worth staying with.',
    example: 'You turn from open sea, past a dark headland, and woods close around you.',
    today: 'The mountains exist. The rest of the coast doesn’t.',
    change: 'the same views, every time',
    now: 'one part of a planned coast',
  },
  parts: [
    {
      kind: 'to',
      id: 'vw-to',
      title: 'Proposed: a ring of pictures worth staying with',
      body:
        table(
          ['The&nbsp;form', ''],
          [
            [
              'What&nbsp;it&nbsp;is',
              'The ring of pictures around the Eye: what is seen in each direction, and the order a visit meets them in.',
            ],
            [
              'How&nbsp;it&nbsp;is&nbsp;written',
              '<pre>part saddle = view { toward = @NE  holds = ridge, meadow }</pre>',
            ],
            [
              'At&nbsp;each&nbsp;distance',
              'Something at every distance, from grass at your feet to far ranges at 50 km, with felt distance running from awareness to infinity.',
            ],
            ['It&nbsp;depends&nbsp;on', 'Every form in that direction.'],
            ['It&nbsp;shapes', 'Where a visit starts, the saved views, and which picture comes next when you turn.'],
          ],
        ) +
        `<p class="lead">Because the Eye never moves, a world is really a ring of pictures. Turn a little, and there should be another one worth staying with.</p>
<p>So a place is composed from where the Eye stands. A map that looks beautiful from above can be dull from inside, and the reverse is common too.</p>` +
        h3('vw-coast', 'One coast, sixteen views') +
        fig(
          svg(
            900,
            475,
            'A compass wheel of sixteen named views around the Eye, mountains to the north-east, hills and river to the south, sea to the west and woodland to the north-west',
            `<circle cx="450" cy="236" r="178" fill="var(--dusk)"/>` +
              wheel +
              `<circle cx="450" cy="236" r="34" fill="var(--violet)"/>` +
              mid(450, 241, 'The Eye', `${B} style="fill:var(--bg);font-size:14px"`),
          ),
          'North is up. Violet is mountains, green is hills and river, blue is open water, orange is the headland and woods. They are one continuous landscape, and all sixteen share the same river, hills and sea.',
        ) +
        '<p>This coast was worked out in detail, with its distances and heights, and is the reference place for Phylomorph. Four close views go with it: the woodland floor, grass and small stones, water around rocks, and the headland’s rock face.</p>' +
        h3('vw-contrast', 'What makes the next view different') +
        table(
          ['From', 'To'],
          [
            ['Enclosed by trunks and leaves', 'Open to the horizon'],
            ['Something near enough to touch', 'Something enormous and far'],
            ['Upright: firs, a summit', 'Level: the sea'],
            ['Still water', 'Running water'],
            ['One clear subject', 'Many things of equal weight'],
            ['Looking up into branches', 'Looking down at stones'],
            ['Full of detail', 'Almost empty'],
          ],
        ) +
        '<p>Emptiness is a feature. A bare hill or a plain sea is a rest between fuller views.</p>' +
        h3('vw-depth', 'Something at every distance') +
        table(
          ['Distance', 'What belongs there'],
          [
            ['0 to 5 m', 'Grass, earth, small stones'],
            ['5 to 25 m', 'Single trees and boulders'],
            ['25 to 100 m', 'Riverbanks and groves'],
            ['100 to 500 m', 'Bends in the river, larger hills'],
            ['500 m to 2 km', 'Wooded slopes, headlands'],
            ['2 to 10 km', 'Foothills and mountains'],
            ['10 to 50 km', 'Far ranges, and the sea’s horizon'],
          ],
        ) +
        h3('ph-depth', 'One space, from awareness to infinity') +
        '<p>Distance in Phylomorph is how far away something <em>feels</em>. It runs from immediate awareness to infinity. Size is separate, so the Sun could become a sentence without flying toward the viewer.</p>' +
        fig(
          svg(
            900,
            150,
            'A line of subjective depth from 0, awareness, to 1, infinity',
            arr('M40 80H870') +
              rows([
                [70, 'thought'],
                [200, 'breath'],
                [330, 'hand'],
                [460, 'grass'],
                [620, 'mountain'],
                [790, 'Sun, stars'],
              ])
                .map(
                  ([x, t], i) => `<circle cx="${x}" cy="80" r="9" fill="var(--violet)"/>${mid(x, i % 2 ? 112 : 56, t)}`,
                )
                .join('') +
              txt(40, 142, '0: immediate awareness', B) +
              txt(870, 142, '1: infinity', `${B} text-anchor="end"`),
          ),
          'The scale is a proposal. How metres map onto it is still open.',
        ) +
        h3('ph-disc', 'The world seen from outside') +
        '<p>An early way to picture this: a small round world, floating in its own sky. In the middle stands one person, life size, with a tree, a stream and a few ferns within reach. Moving outward in <em>every</em> direction things shrink and grow simpler, until at the rim, about 75 metres away, whole mountain ranges stand two or three metres tall. From the centre it all looks vast.</p>' +
        fig(
          svg(
            900,
            230,
            'A flat round world seen from the side: a person and tree full size at the centre, hills and mountains shrinking toward both edges',
            `<ellipse cx="450" cy="168" rx="410" ry="42" fill="var(--dusk)" stroke="currentColor"/><g fill="var(--violet)"><path d="M60 158 82 142 100 152 122 138 146 160Z" opacity=".5"/><path d="M754 160 780 140 802 152 822 142 842 158Z" opacity=".5"/><path d="M170 166Q210 140 256 168Z" opacity=".6"/><path d="M640 168Q690 138 734 166Z" opacity=".6"/></g><g fill="var(--good)"><circle cx="310" cy="158" r="7"/><circle cx="322" cy="162" r="6"/><circle cx="592" cy="160" r="7"/><circle cx="516" cy="92" r="34"/></g><path d="M516 166V104" stroke="currentColor" stroke-width="6"/><circle cx="450" cy="112" r="8" fill="currentColor"/><path d="M450 122V146M450 146 441 170M450 146 459 170M439 142 450 126 461 142" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="700" cy="44" r="16" fill="#f0934f"/><circle cx="190" cy="48" r="10" fill="currentColor" opacity=".45"/>` +
              mid(450, 222, 'full size and full detail') +
              txt(40, 222, 'small and simple') +
              txt(860, 222, 'small and simple', 'text-anchor="end"'),
          ),
          'Detail depends on distance from the person, and never on where someone else might be looking from.',
        ) +
        `<p>Scenes are written in real metres. This picture says how the program should spend its effort: most of it close to you.</p>
<p>The Eye is meant as the left eye, by tradition the receiving one.</p>` +
        h3('vw-dream', 'What makes a dream believable') +
        '<p>Five impossible peaks are fine. What breaks the spell is a stream that ignores its stones, or stepping from sun into a grove and finding the ground unchanged.</p>' +
        ul([
          '<b>Let the eye travel.</b> Shelter close by and somewhere to go in the distance.',
          '<b>One clear subject in each view.</b> In a tiny copy of the picture, it should still be findable.',
          '<b>Neighbours leave marks on each other.</b> A stone is wet at its foot. Roots interrupt the flowers.',
          '<b>Things gather and thin out.</b> Flowers come in drifts, trees in groups. Nothing is evenly sprinkled.',
          '<b>One edge stays sharp.</b> When everything is soft, nothing is far away.',
          '<b>Views follow one another.</b> At night, turning from the sea to the woods closes the dark around you. That order is composed too.',
        ]) +
        h3('vw-rich', 'Richness that costs almost nothing') +
        '<p>Beauty isn’t the amount of detail. The shape of an outline, warm against cool, empty space, small differences between repeated things and one slow movement cost very little and do most of the work.</p>',
    },
    {
      kind: 'mid',
      id: 'vw-mid',
      body: decision('vw-set') + decision('vw-contact'),
    },
    {
      kind: 'from',
      id: 'vw-from',
      body:
        table(
          ['Part', 'Today'],
          [
            ['The sixteen-view coast', '<b>Not in Arising</b> Landfall drew most of it'],
            ['Its mountains', '<b>Built</b> Their shapes were carried into Arising'],
            ['Saved views to return to', '<b>Partly</b> A scene and view can be chosen. A person can’t save their own'],
            ['A fixed set for judging', '<b>None</b>'],
          ],
        ) +
        `<p>The coast can still be explored in its earlier, plainer form at <a href="https://phylomorph.healtoletgo.com/coastal/">phylomorph.healtoletgo.com/coastal</a>.</p>`,
    },
  ],
};
