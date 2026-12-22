// The reference pictures: the look being aimed at, each placed at the end of the section it explains (by its heading's id).
import fs from 'node:fs';
import { problem } from './page.ts';

/** a JPEG's size, from its own header, so that the page holds its place before the picture arrives */
const size = (f: string): [number, number] => {
  const b = fs.readFileSync(new URL(`img/${f}.jpg`, import.meta.url));
  for (let i = 2; i < b.length; ) {
    if (b[i] !== 0xff) break;
    const m = b.readUInt8(i + 1);
    if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`design/img/${f}.jpg: no size found in its header, so it may not be a JPEG`);
};
const img = (f: string, alt: string) => {
  const [w, h] = size(f);
  return `<img src="${f}.jpg" alt="${alt}" width="${w}" height="${h}" loading="lazy">`;
};
const ref = (f: string, alt: string, cap: string, mark = 'Reference') =>
  `<figure class="ref${size(f)[0] / size(f)[1] < 2 ? ' std' : ''}"><div>${img(f, alt)}</div><figcaption><b>${mark}.</b> ${cap}</figcaption></figure>`;
const wide = (f: string, alt: string, cap: string) =>
  `<figure class="ref"><div class="scroll" tabindex="0" role="group" aria-label="Reference picture, scroll sideways">${img(f, alt)}</div><figcaption><b>Reference.</b> ${cap}</figcaption></figure>`;
const pair = (...a: string[]) => `<div class="refs">${a.join('')}</div>`;
const COAST: [string, string, string, string][] = [
  ['000', 'N', 'Framed saddle', 'Two pine trunks frame a gap in the mountains'],
  ['022', 'NNE', 'Single summit', 'One grey peak above a flowering meadow'],
  ['045', 'NE', 'Layered mountains', 'A long range behind a dark band of firs'],
  ['067', 'ENE', 'Boulder and mountain', 'A large lichened boulder on a grassy rise'],
  ['090', 'E', 'Rolling grass hills', 'Bare green hills under an empty sky'],
  ['112', 'ESE', 'Wooded hillside', 'Three oaks on a steep slope'],
  ['135', 'SE', 'River valley', 'A river winding between wooded hills'],
  ['157', 'SSE', 'Rocky stream', 'White water breaking round boulders'],
  ['180', 'S', 'Reflective bend', 'Two trees mirrored in still water'],
  ['202', 'SSW', 'Solitary tree', 'A broad oak above a river'],
  ['225', 'SW', 'River mouth', 'A river curving out to the sea'],
  ['247', 'WSW', 'Sweeping coast', 'A grassy edge falling to the sea'],
  ['270', 'W', 'Open ocean', 'Nothing but sea beyond the grass'],
  ['292', 'WNW', 'Rocky headland', 'Pale cliffs above the water'],
  ['315', 'NW', 'Coastal hill', 'Trees along the top of a grassy hill'],
  ['337', 'NNW', 'Woodland refuge', 'Shade under two great pines'],
];
export const REFS = {
  'li-day':
    ref(
      'r-noon',
      'A green valley with a river at noon under a deep blue sky with feathered cloud',
      'Noon. The shadows are green and blue, and the far hills take on the colour of the air.',
    ) +
    ref(
      'r-sunset',
      'The same valley at sunset, gold low in the sky and pink on the clouds',
      'Sunset, in the same place. Only the light has changed, and it has changed everything.',
    ) +
    ref(
      'r-night',
      'The same valley at night, dark blue, lit by a full Moon',
      'Night. It is dark and can still be read. The river and the edges of the hills carry the moonlight.',
    ),
  'la-depth': pair(
    ref(
      'r-045',
      'A meadow with boulders, then firs, then wooded slopes, then a grey range',
      'Near stones, a band of firs, wooded slopes, bare rock. Each layer is paler and simpler than the one before it.',
    ),
    ref(
      'r-hills',
      'Smooth green hills in front of blue-grey mountains and a strip of sea',
      'Even with no detail at all, overlapping shapes and paler colour are enough to say <em>far</em>.',
    ),
  ),
  'la-scale': pair(
    ref(
      'r-mountains',
      'A smooth grey mountain range',
      'The large shapes: one main peak, lesser ones to each side, and ridges that flow.',
    ),
    ref(
      'r-mountains-detail',
      'A similar range with fine gullies and sharp ridges',
      'A similar range with wear and rock added. The first shape is still easy to see beneath it.',
    ),
  ),
  'wa-layers': pair(
    ref(
      'r-157',
      'A rocky stream with white water behind boulders',
      'Flow and shape. The water parts round each stone, breaks behind it and smooths out again.',
    ),
    ref(
      'r-180',
      'A still river bend reflecting two trees, with stones showing through the near water',
      'Light. Trees are mirrored far out, and the stones of the river bed show through close by.',
    ),
  ),
  'pa-scale': `<div class="tall">${ref('r-meadow', 'Grassy hills with distances marked, from 1 metre to 5,000 metres', 'One meadow, with distances marked. Blades stand apart up to about 5 m. By 10 m they have become a texture. From 50 m the shape of the hill does the work, and by 5,000 m only a colour is left.')}</div>`,
  'pa-number': ref(
    'r-202',
    'A broad oak standing alone above a river',
    'A tree with a life behind it: a leaning trunk, gaps in the crown, roots that grip the slope and shade on the grass beneath.',
  ),
  'pa-reach': ref(
    'r-067',
    'A lichened boulder and flowers close by, with a small mountain far behind',
    'The mountain is far larger, and the stone holds the eye. It has lichen, a crack, and flowers grown up against it.',
  ),
  'pn-dream': pair(
    ref(
      'r-000',
      'Two pine trunks framing a gap in the mountains, with flowers and stones below',
      'Natural, and composed. The trunks frame the gap, and the light picks out the ground between them.',
    ),
    ref(
      'r-willow',
      'Daisies and willow leaves against a pale gold sunrise, softly painted',
      'Looser, and nearer to a dream. The far trees are hardly there, and the daisies close by are complete.',
    ),
  ),
  'vw-coast': `<div class="coast scroll" tabindex="0" role="group" aria-label="The sixteen reference views, in order. Scroll sideways">${COAST.map(([f, d, n, a]) => `<figure>${img(`r-${f}`, a)}<figcaption><b>${d}</b> ${n}</figcaption></figure>`).join('')}</div><p class="cap"><b>Reference.</b> The look being aimed at in each direction, clockwise from north. Scroll sideways to turn.</p>`,
  'vw-contrast': pair(
    ref('r-337', 'Deep shade beneath two great pines, with a bright meadow beyond', 'Enclosed, upright, near.'),
    ref(
      'r-270',
      'A flat blue sea beyond a line of grass',
      'Open, level, far. Turned to straight after the pines, it feels enormous.',
    ),
  ),
  'vw-from':
    `<h3 id="vw-close">How close it has come</h3><p>The same two directions, as they should look and as Landfall draws them.</p>` +
    pair(
      ref('r-022', 'A sharp grey summit over firs and a flowering meadow', 'North-north-east.'),
      ref(
        'l-022',
        'Landfall’s view: a fir and blue flowers in a meadow, with mist over dim mountains',
        'A living meadow with its own weather. The mountain that should rule this view is lost in mist.',
        'Landfall',
      ),
    ) +
    pair(
      ref('r-292', 'Pale fractured cliffs above a blue sea', 'West-north-west.'),
      ref(
        'l-292',
        'Landfall’s view: a meadow of flowers falling to the sea, with a rounded headland in mist',
        'More flowers than the reference. The cliff is one smooth shape, where it should be broken rock.',
        'Landfall',
      ),
    ) +
    `<p class="cap">Landfall was drawn at 10 in the morning on 21 June. The <a href="https://phylomorph.healtoletgo.com/coastal/">coastal demo</a> sets references beside its own drawing too.</p>`,
  'mk-look': wide(
    'r-select',
    'A grid of golden selections: a point, a line, a region, a volume and a tree, each plain, with handles, being edited, with a soft edge, and hidden behind something',
    'Five things to select, and five states each can be in. The far right column shows the dotted form for whatever is hidden. The labels are from an early sketch.',
  ),
  'bo-uses': ref(
    'r-moods',
    'Three figures before a low Sun and mountains: seated, stretching and standing in moving air',
    'A body with a place around it. Posture and light say more here than any detail of the figure.',
  ),
  'bo-maps': wide(
    'r-maps',
    'Ten standing figures: silhouette, contour, soft form, bones, muscles, nerves, organs, meridians, chakras and sensation',
    'One body, ten ways to show it. The first three are looks. The next four are anatomy, then come two traditions and, last, what a person feels.',
  ),
  'pl-scene': ref(
    'r-022',
    'A sharp grey summit over firs, boulders and a flowering meadow',
    'The nearest reference for this scene: a mountain and the ground at your feet, plainly in the same air and light. The scene itself needs only one plant and one patch of grass.',
  ),
  'pl-dusk': ref(
    'r-sunset',
    'A valley at sunset, with a river, one tree and far mountains',
    'The hour this visit takes place.',
  ),
};
/** puts each reference at the end of its section; a heading that is gone is a problem to fix in REFS above */
export const place = (pages: { html: string }[]) => {
  for (const [id, x] of Object.entries(REFS)) {
    const p = pages.find((candidate) => candidate.html.includes(` id="${id}"`));
    if (p === undefined) {
      problem(
        `reference pictures: no heading has the id "${id}"`,
        'a key of REFS that is the id of a heading in some page (design/pages/*.ts), or remove it',
        'design/refs.ts',
      );
      continue;
    }
    const h = p.html,
      i = h.indexOf(` id="${id}"`) + 1,
      ends = ['<h3', '<article', '<details', '</section>'].map((tag) => h.indexOf(tag, i)).filter((at) => at > 0);
    const j = Math.min(...ends);
    p.html = h.slice(0, j) + x + h.slice(j);
  }
};
