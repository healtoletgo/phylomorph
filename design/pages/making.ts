import { arr, box, change, fig, fold, h3, link, mid, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const NARROW: [string, number][] = [
  ['landscape', 150],
  ['hillside', 130],
  ['grove', 110],
  ['tree', 92],
  ['branch', 76],
  ['leaf', 62],
];

const tree = (x: number, y: number, s = 1, c = 'var(--good)') =>
  `<path d="M${x} ${y}v${-26 * s}" stroke="currentColor" stroke-width="${4 * s}"/><path d="M${x} ${y - 78 * s}q${26 * s} ${28 * s} ${15 * s} ${54 * s}h${-30 * s}q${-11 * s} ${-26 * s} ${15 * s} ${-54 * s}z" fill="${c}"/>`;

export const page: Page = {
  id: 'making',
  title: 'Making things',
  summary: 'How a person changes the world and builds their own.',
  short: {
    idea: 'Point at something and change it. The scene itself is the preview.',
    example: 'Draw a line down a valley. Water follows it, and the banks turn green.',
    today: 'You can add moons and adjust a few sliders.',
    change: 'offer more to make than moons',
    now: 'one kind of thing to make',
  },
  weak: {
    grade: 3,
    text: '“You can make anything” is a promise. Today a person can add a moon.',
    settle: { id: 'mk-forms', label: 'a small library of kinds' },
  },
  parts: [
    {
      kind: 'to',
      id: 'mk-to',
      title: 'Proposed: change anything, starting from what you see',
      body:
        `
<p>Making begins with pointing. Select something, change it, and see the result in place. Nobody has to learn a structure first.</p>` +
        h3('mk-select', 'Point at any scale') +
        fig(
          svg(
            900,
            130,
            'Selection can narrow from a landscape to a leaf',
            NARROW.reduce(
              (a, [t, w], i) => {
                const x = a.x;
                a.s +=
                  `<rect x="${x}" y="${65 - w / 3}" width="${w}" height="${w / 1.5}" rx="6" fill="var(--dusk)" stroke="var(--violet)"/>` +
                  mid(x + w / 2, 70, t) +
                  (i < 5 ? arr(`M${x + w + 3} 65H${x + w + 29}`) : '');
                a.x += w + 32;
                return a;
              },
              { x: 8, s: '' },
            ).s,
          ),
          'Tapping again narrows the selection, and a wider one is always a tap away. A person can also mark a point, a path, an area or a volume of empty space.',
        ) +
        h3('mk-form', 'A kind, and one of its kind') +
        fig(
          svg(
            900,
            230,
            'One definition of an oak gives three trees; one of them has its own height',
            box(20, 60, 210, 100, 'The kind: Oak', 'leaf shape, bark,|how it branches', 'soft') +
              [0, 1, 2].map((i) => arr(`M232 ${95 + i * 10} ${386 + i * 180} ${i ? 70 : 120}`)).join('') +
              tree(420, 190, 1.1) +
              tree(600, 190, 1.1) +
              tree(780, 190, 1.5) +
              mid(420, 216, 'this oak') +
              mid(600, 216, 'that oak') +
              mid(780, 216, 'made taller by hand'),
          ),
          'Changing the kind changes all three. Changing one tree changes only that tree. The screen always says which of the two is happening.',
        ) +
        h3('mk-relate', 'Say how things belong together') +
        '<p>“Put these flowers along the river.” “Keep the path clear.” If the river moves, the flowers follow. The relationship is kept, so it can be seen, changed or removed later. <a href="#ar-relate">How this works underneath.</a></p>' +
        h3('mk-brush', 'Paint it on') +
        '<p>A brush holds a soft-edged region and a value. What it is applied to decides its effect:</p>' +
        table(
          ['Brush applied to…', 'Gives'],
          [
            ['the wind', 'a gust or a sheltered place, felt by grass, water and smoke'],
            ['the water’s surface', 'a calm patch, while the grass beside it still blows'],
            ['the grass', 'longer or thicker grass'],
            ['the ground', 'snow, sand or bare rock'],
            ['light', 'a pool of light with no visible source'],
          ],
        ) +
        h3('mk-preview', 'The scene is the preview') +
        ul([
          'A change is shown for real, marked as not yet kept.',
          'If something fails, the last working version stays on screen.',
          'For those who want it, the text behind any part can be opened and edited. Text and controls are two views of one thing.',
        ]) +
        h3('mk-journeys', 'Three visits') +
        table(
          ['Visit', 'What happens'],
          [
            [
              '<b>Watching a sunset</b>',
              'They look around for half an hour, change nothing, and leave. That is a complete visit',
            ],
            [
              '<b>Remembering a place</b>',
              'They attach a photo to a mountain pass. Months later they look at the pass, and the photo is there',
            ],
            [
              '<b>Making a river</b>',
              'They draw a line down a valley. Water follows the low ground, the banks turn green, and they drag one bend wider',
            ],
          ],
        ) +
        h3('mk-look', 'What a selection looks like') +
        fig(
          svg(
            900,
            210,
            'A selected area is ringed by posts and a band of light, solid where visible and dotted where hidden behind a tree',
            `<path d="M20 150Q450 92 880 150V200H20Z" fill="var(--goodbg)"/><g fill="none" stroke="#c98a12" stroke-width="4"><path d="M250 158Q430 200 640 158"/><path d="M640 158Q560 126 470 124M390 125Q310 130 250 158"/><path d="M470 124H390" stroke-dasharray="2 8" stroke-linecap="round"/></g><g stroke="#c98a12" stroke-width="4" stroke-linecap="round"><path d="M250 158V128M340 174V142M445 179V146M550 173V141M640 158V128M560 131V108M320 131V108"/></g><circle cx="430" cy="66" r="42" fill="var(--good)" opacity=".75"/><path d="M430 150V96" stroke="currentColor" stroke-width="9"/>` +
              arr('M690 92 600 118') +
              txt(696, 96, 'solid where you see it') +
              arr('M200 74 398 118') +
              txt(196, 68, 'dotted where it’s hidden', 'text-anchor="end"'),
          ),
          'An area gets a low fence of golden light that follows the ground. Its real colours are never tinted.',
        ) +
        table(
          ['Selected', 'Shown as'],
          [
            ['A place', 'A point of light on a slender post'],
            ['A path or river', 'A band of light along it'],
            ['A meadow or forest', 'A fence of light around its edge. Single trees aren’t outlined'],
            ['A cloud, or a stretch of air', 'A light cage around it'],
            ['A tree or mountain', 'A thin outline of what can be seen'],
          ],
        ) +
        '<p>If its edge is gradual, so is the light. Standing <em>inside</em> a selected forest, you see the fence around you through the trees. Handles are shaped by what they do: an arrow moves, an arc turns, a ruler sets a height.</p>' +
        h3('mk-answers', 'A world that answers') +
        ul([
          '<b>Touch something and it responds in itself.</b> It glows, grows, loosens, or sends a wave of light over the land.',
          '<b>Say so, and it changes.</b> “Make it night.” “Take that mountain away.”',
          '<b>Things come and go as living things do.</b> A new tree grows. A removed one folds and sinks away.',
          '<b>The world can be described.</b> What is in view, what was touched and what hour it is can be put into plain words. A companion needs this, and so does anyone who can’t see the picture.',
        ]) +
        '<p>There should be a few answers that work on everything, from a flower to the Sun, and never a list of special cases.</p>' +
        h3('mk-edge', 'Changing a boundary') +
        '<p>Once selected, an area can be reshaped in place: move a point, drag an edge, bend a curve, turn it, or change its height or how softly it ends. Turning the view or zooming never alters the selection. A short pulse of light says “selected”, and a still outline says the same for anyone who prefers less motion.</p>' +
        fold(
          'How to test it',
          '<p>Edit the edge of a clearing while standing inside it. Turn past a tree that hides part of the edge, then return with a wider view.</p>',
        ) +
        h3('mk-process', 'Painting an idea') +
        '<p>A brush can carry more than a colour. It can carry shelter, wear or age, and the land decides what that means where it falls.</p>' +
        table(
          ['One stroke of…', 'On this', 'Might give'],
          [
            ['Wear', 'A steep face', 'Bare rock'],
            ['Wear', 'A hill', 'A rounder top'],
            ['Wear', 'A riverbank', 'An undercut edge'],
            ['Mountains', 'A line on the horizon', 'One long ridge, or several related peaks'],
          ],
        ) +
        '<p>These are artistic answers, and no erosion is being simulated. A brush can also be opened up. Take “ancient riverbank”, remove the reeds, change the stones, and keep it as a brush of your own. Where strokes overlap, the author decides whether they blend or one replaces the other.</p>' +
        h3('mk-notice', 'Being noticed') +
        '<p>When you notice one flower in a meadow, it doesn’t get an orange outline. It becomes more itself: clearer, more particular, a little apart from the rest. Selecting should begin there, and only become an instrument when precision is needed.</p>' +
        table(
          ['The person…', 'The thing…', 'It shows'],
          [
            [
              '<b>notices</b> it',
              'catches the light, or stirs',
              'Almost nothing. Just enough to say <em>yes, this</em>',
            ],
            [
              '<b>looks closer</b>, so it is in focus',
              'reveals itself: its veins, its neighbours, the thoughts that belong to it',
              'More of what it is',
            ],
            [
              '<b>selects</b> it, to change it',
              'stands still for exact work',
              'Edges, handles and measurements, as below',
            ],
          ],
        ) +
        `<p>How a thing answers can be written like any other relationship. Noticing is one more value a scene can use:</p><pre>when a flower is noticed     light its veins
when a river is noticed      send a pulse of light upstream</pre><p>Anything that says nothing about it gets a dependable default.</p>`,
    },
    {
      kind: 'mid',
      id: 'mk-mid',
      body:
        change({
          id: 'mk-forms',
          title: 'Let people make new kinds of thing',
          today:
            'Moon is the only thing that can be added, up to eight. New kinds must be written in Rust by a programmer.',
          to: 'First, a small library of kinds to vary. Later, new kinds described inside the saved scene.',
          why: '“Make something” is one of the four promises, and today it means adding a moon.',
          alternatives: [
            {
              option: 'Let people write new kinds straight away',
              why: 'The <a href="#ar-open">basic operations</a> aren’t settled, so those would break.',
            },
            {
              option: 'Let a language model write the code',
              why: 'Possible later. It needs the same safe, checkable descriptions.',
            },
          ],
          step: 5,
          key: true,
        }) +
        change({
          id: 'mk-scope',
          title: 'Show whether a change affects one or all',
          today: 'Not needed yet, since there is only one kind.',
          to: 'Say “this oak” or “all 40 oaks” beside every control.',
          why: 'It is the most common expensive mistake in design tools.',
          alternatives: [
            { option: 'Always change one', why: 'Safe, but tedious for a forest.' },
            { option: 'Ask each time', why: 'Interrupts every small change.' },
          ],
          step: 5,
        }) +
        change({
          id: 'mk-share',
          title: 'Share a scene as a file first, and a link later',
          today: 'The address can hold a scene and view, but none of the changes.',
          to: 'Export a file. Offer a short link once saved scenes are small.',
          why: 'A link is the friendliest way to share, but it is only as good as the saved scene behind it.',
          alternatives: [{ option: 'A public gallery', why: 'Needs accounts and moderation.' }],
          note: 'Private thoughts are never included unless chosen one by one. If a light in the scene depends on a private thought, the person is asked: remove the light, or give it a place of its own. Even a place can give something away, so previews, history and small pictures are checked too.',
          step: 5,
        }) +
        change({
          id: 'mk-fence',
          title: 'Show a selection as light on the thing itself',
          today: 'A selection is a small marker that disappears when the view turns.',
          to: 'The outline and fence described above, held in place on the land.',
          why: 'People need to see <em>what</em> they are about to change, and where it stops.',
          alternatives: [
            { option: 'Tint what is selected', why: 'Clear, but it hides the very colours being changed.' },
            { option: 'Draw a box around it', why: 'Familiar from other tools. A forest isn’t a box.' },
          ],
          note: `It needs a ${link('ux-select', 'selection that stays on its thing')} first.`,
          step: 3,
        }) +
        change({
          id: 'mk-answer',
          title: 'Let things answer a touch',
          today: 'Touching something selects it. Nothing in the world responds.',
          to: 'Three answers, glow, sway and a spreading ring of light, that work on anything.',
          why: 'A world that answers is the quickest way for a newcomer to learn that it can be touched.',
          alternatives: [
            { option: 'Teach with an introduction', why: 'People skip them, and the first minute should be quiet.' },
          ],
          step: 5,
        }),
    },
    {
      kind: 'from',
      id: 'mk-now',
      body:
        `<div class="split"><div>` +
        table(
          ['Can be changed', 'How'],
          [
            ['Moons', 'Add, remove, move, recolour, relight, undo'],
            ['Sun, time, date, place on Earth', 'Drag, or the Orient panel'],
            ['One summit', 'Height slider'],
            ['Snow', 'Height and colour sliders'],
            ['A band of light on the land', 'On or off, and attached to the snow line or a height'],
            ['Haze', 'Slider'],
          ],
        ) +
        `<p>The pink snow and glowing band matter more than they look. They show that an <em>authored</em> value and a <em>natural</em> one can be used in the same way.</p></div><figure><img src="i-paint.jpg" alt="Mountains with bright pink snow and an orange band of light, above a panel of sliders"><figcaption>Pink snow and a luminous band, from the Mountains study.</figcaption></figure></div>`,
    },
  ],
};
