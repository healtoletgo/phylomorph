import { B, change, fig, h3, link, mid, svg, table, txt, ul } from '../lib.ts';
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
  weak: {
    grade: 3,
    text: 'Views are being judged one at a time, so a change can spoil the fifteen that nobody opened.',
    settle: { id: 'vw-set', label: 'a fixed set of views' },
  },
  parts: [
    {
      kind: 'to',
      id: 'vw-to',
      title: 'Proposed: a ring of pictures worth staying with',
      body:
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
      body:
        change({
          id: 'vw-set',
          title: 'Judge every change from the same views',
          today: 'Each scene is judged from whichever direction it was opened in.',
          to: 'A fixed set of views, at noon, dusk and night, looked at side by side before and after a change.',
          why: 'A change that improves one view often spoils its neighbour. Only a fixed set shows that.',
          alternatives: [
            { option: 'Judge the best view', why: 'Flattering, and it hides the other fifteen.' },
            {
              option: 'Compare pictures by number alone',
              why: 'Catches changes, and can’t say whether they are good.',
            },
          ],
          step: 2,
          key: true,
        }) +
        change({
          id: 'vw-contact',
          title: 'Make neighbours leave marks on one another',
          today: 'Land, sea and sky meet at clean lines.',
          to: 'Wet stone at the water’s edge, bare earth round roots, darker ground beneath trees.',
          why: 'A few convincing contacts do more than detail everywhere.',
          alternatives: [{ option: 'Add more objects', why: 'More things that ignore each other.' }],
          note: `It uses the same links as ${link('la-ground', 'ground that depends on the land')}.`,
          step: 5,
        }),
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
