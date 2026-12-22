import { arr, B, box, change, fig, h3, link, mid, rows, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const drop = (x: number, y: number, s: number, o = 1) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-30C16-8 22 2 22 12A22 22 0 0 1-22 12C-22 2-16-8 0-30Z" fill="var(--violet)" opacity="${o}"/>`;

const flower = (x: number, y: number) =>
  `<path d="M${x} ${y}V${y + 70}" stroke="var(--good)" stroke-width="5"/><path d="M${x} ${y + 50}q24-18 32-4q-14 14-32 10" fill="var(--good)"/>` +
  [0, 60, 120, 180, 240, 300]
    .map(
      (a) =>
        `<ellipse cx="${x}" cy="${y - 19}" rx="11" ry="19" fill="var(--violet)" transform="rotate(${a} ${x} ${y})"/>`,
    )
    .join('') +
  `<circle cx="${x}" cy="${y}" r="10" fill="#f0934f"/>`;

export const page: Page = {
  id: 'philosophy',
  title: 'The idea',
  summary: 'Why Phylomorph represents an experience, and not a place.',
  short: {
    idea: 'Phylomorph draws an experience, so a mountain, a hand and a memory all belong to one picture.',
    example: 'A memory of a camping trip sits beside the mountain, and can decide where the moonlight falls.',
    today: 'The picture works. Thoughts are still in a panel beside it.',
    change: 'bring thoughts into the picture',
    now: 'a landscape beside a notebook',
  },
  weak: {
    grade: 1,
    text: 'The founding idea has never been tried on a newcomer. They may see a pretty landscape and nothing more.',
    settle: { id: 'pl-people', label: 'watching five people use it' },
  },
  parts: [
    {
      kind: 'to',
      id: 'ph-to',
      title: 'Proposed: consciousness, not a world',
      body:
        `
<blockquote>Phylomorph is not primarily a world in which consciousness resides. It is a representation of consciousness within which worlds, bodies, thoughts and other forms arise, transform and dissolve.</blockquote>
<p>That sentence is the project’s founding statement. Look at a mountain now: you never see yourself standing in front of it. You find the mountain, your hands and your opinion of the mountain all appearing together. Phylomorph takes that literally.</p>` +
        fig(
          svg(
            900,
            300,
            'Left: an ordinary virtual world contains a viewer and has an interface on top. Right: in Phylomorph, one experience contains world, body, thoughts and controls',
            txt(20, 26, 'An ordinary virtual world', B) +
              box(20, 44, 390, 46, 'Interface', '') +
              `<rect x="20" y="104" width="390" height="176" fill="var(--bg)" stroke="currentColor"/>` +
              txt(38, 130, 'World', B) +
              box(52, 160, 120, 70, 'Mountain') +
              box(262, 160, 120, 70, 'Viewer', 'a body with a|camera', 'bad') +
              arr('M262 195H176', 'looks at', 219, 184) +
              txt(490, 26, 'Phylomorph', B) +
              `<rect x="490" y="44" width="390" height="236" rx="26" fill="var(--goodbg)" stroke="var(--good)" stroke-width="2"/>` +
              txt(512, 72, 'Experience', B) +
              box(514, 92, 160, 74, 'Mountain') +
              box(694, 92, 160, 74, 'Thought') +
              box(514, 184, 160, 74, 'Body') +
              box(694, 184, 160, 74, 'Controls', 'for changing it'),
          ),
          'Left, the viewer is one object in the world, and the interface sits on top of both. Right, nothing sits outside.',
        ) +
        h3('ph-why', 'What this makes possible') +
        table(
          ['An ordinary virtual world', 'Phylomorph'],
          [
            ['A shadow falls away from the Sun, always', 'It can fall toward the Sun, if that is how it feels'],
            [
              'A note is stored in another window',
              'A memory sits beside the mountain it is about, and can change its light',
            ],
            ['Warmth is a colour setting', 'Warmth is something present, with no place of its own'],
            ['The viewer walks to things', 'Things come forward, change and withdraw'],
            ['A tree is a tree', 'A tree can become a sentence, and the sentence a thousand birds'],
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
        h3('ph-change', 'Everything can become something else') +
        fig(
          svg(
            900,
            210,
            'A few drops gather into a thought, the thought becomes a flower, and the flower comes apart',
            drop(80, 95, 1.5) +
              mid(80, 190, 'something stirs') +
              arr('M130 95H190') +
              `<path d="M205 62h130v52h-86l-16 15v-15h-28z" fill="var(--bg)" stroke="var(--violet)" stroke-width="3"/>` +
              mid(270, 94, 'I remember this') +
              mid(270, 190, 'a thought') +
              arr('M352 95H412') +
              drop(450, 92, 1) +
              drop(478, 76, 0.5) +
              drop(430, 60, 0.35) +
              mid(455, 190, 'it comes apart') +
              arr('M505 95H565') +
              flower(620, 70) +
              mid(620, 190, 'a flower') +
              arr('M675 95H735') +
              drop(780, 100, 0.9, 0.8) +
              drop(815, 72, 0.5, 0.6) +
              drop(840, 108, 0.35, 0.45) +
              drop(800, 52, 0.25, 0.35) +
              mid(808, 190, 'and is gone'),
          ),
          'A thought comes apart and gathers into a flower. In a dream, things appear, vanish and become one another, and one picture never simply fades into the next. <a href="#transform">How that could work.</a>',
        ) +
        h3('ph-criteria', 'Eight criteria for judging any design') +
        table(
          ['Criterion', 'The test', 'So it rules out'],
          [
            ['<b>Simplicity</b>', 'Can anything be removed?', 'A new concept for each new feature'],
            [
              '<b>Elegance</b>',
              'Do different things share one mechanism?',
              'Separate systems for water, light and thought',
            ],
            ['<b>Performance</b>', 'Is any work being done that doesn’t show?', 'Making it blurrier to make it faster'],
            [
              '<b>Expressive power</b>',
              'Can old parts combine into something new?',
              'Effects that only work in one place',
            ],
            ['<b>Philosophical alignment</b>', 'Does everything appear around the Eye?', 'A free-flying camera'],
            [
              '<b>Artistic sovereignty</b>',
              'Does a painted shadow work exactly like a calculated one?',
              'Physics that can’t be overruled',
            ],
            [
              '<b>Beauty</b>',
              'Do people want to keep looking? If not, is the idea behind it wrong?',
              '“Correct” but lifeless',
            ],
            ['<b>Continuity</b>', 'Does anything jump when filmed closely?', 'Things that pop or crossfade'],
          ],
        ) +
        `<details><summary>The criteria in the project’s own words</summary>${ul(['<b>Radical simplicity.</b> Count concepts and moving parts. Remove each one we can do without.', '<b>Radical elegance.</b> Find the common operation in seemingly different phenomena.', '<b>Radical performance.</b> Eliminate unnecessary work before tuning what remains.', '<b>Radical expressive power.</b> Compose new experiences from existing operations.', '<b>Philosophical alignment.</b> Let phenomena arise relative to the observing Eye.', '<b>Artistic sovereignty.</b> Inference supplies editable defaults. An authored occurrence and an inferred one with identical values have identical semantics.', '<b>Radical beauty.</b> Judge the image, its composition, light, colour and motion alongside the timings.', '<b>Radical continuity.</b> Inspect turns, zoom, edits and transitions in motion. Preserve identity and quality throughout.'])}</details>` +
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
        h3('ph-three', 'Could three ideas be enough?') +
        '<p>A reader of this design suggested that everything here might rest on three ideas.</p>' +
        table(
          ['Idea', 'What it does'],
          [
            ['<b>Forms</b>', 'Describe what is possible'],
            ['<b>Relationships</b>', 'Say how those possibilities depend on one another'],
            ['<b>Attention</b>', 'Decides what is asked of them, here and now'],
          ],
        ) +
        `<p>Matter, ink, light, bodies, thoughts and even the line between interface and world would then be built from these, and not assumed. It is a guess worth testing, and nothing should be built on it yet. ${link('pl-to', 'The connected scenes')} will show whether anything else is needed.</p>` +
        h3('ph-fun', 'It should be fun') +
        '<p>Go into a world, poke at it, make something, talk to someone about it, change how reality works and see what happens. That pleasure is a goal in itself, and a good test of the others. If nobody plays with it, something is wrong with the ideas or with the making.</p>',
    },
    {
      kind: 'mid',
      id: 'ph-mid',
      body:
        change({
          id: 'ph-thought',
          title: 'Make a thought part of the experience',
          today: 'A thought is an entry in a panel beside the picture.',
          to: 'A thought is a phenomenon. It can have a direction and a depth, or no place at all.',
          why: 'This is where the software most clearly contradicts its founding statement. If thoughts stay outside, Phylomorph is a landscape viewer with a notebook.',
          alternatives: [
            { option: 'Keep thoughts in the panel', why: 'Simple and accessible, but it gives up the central idea.' },
            {
              option: 'Draw all text as ink straight away',
              why: 'The purest version, but typing and screen readers would stop working.',
            },
          ],
          note: 'It can start as ordinary text placed in the scene, with the panel kept as a list of all thoughts. See <a href="#th-to">how thoughts behave</a>.',
          step: 3,
          key: true,
        }) +
        change({
          id: 'ph-one',
          title: 'Settle whether the viewer is inside the world',
          today:
            'The experience guide opens with “you find yourself standing in a landscape”. The founding statement says the experiencer is not inside the world.',
          to: 'Describe the <em>feeling</em> as being there, and the <em>design</em> as a world appearing.',
          why: 'Both are useful, but builders need one rule. The second decides how zoom, depth and thoughts behave.',
          alternatives: [
            { option: 'Drop the founding statement', why: 'Leaves an attractive but ordinary virtual world.' },
            { option: 'Never say “you are there”', why: 'Loses the plainest way to describe how it feels.' },
          ],
          step: 2,
        }) +
        change({
          id: 'ph-physics',
          title: 'Treat physics as a default',
          today: 'Light and sky follow physical rules, with a few sliders.',
          to: 'Every inferred result can be replaced by hand. A shadow may fall toward the Sun.',
          why: 'A dream isn’t bound by optics. If physics is built in at the bottom, no later feature can escape it. <a href="#na-shadow">Shadows</a> are the first test.',
          alternatives: [
            { option: 'Accurate simulation', why: 'Predictable, but closes off the dreamlike half of the idea.' },
            { option: 'No physics at all', why: 'Every sunset would have to be painted by hand.' },
          ],
          step: 3,
          key: true,
        }) +
        change({
          id: 'ph-transform',
          title: 'Test transformation, not just light',
          today: 'No form can turn into another in Arising.',
          to: 'A <a href="#pl-second">small scene</a> where a mountain becomes a word, and the word a flower.',
          why: '“Arise, transform and dissolve” is the founding claim. Earlier drafts of this plan tested only how things light and shade one another.',
          alternatives: [
            {
              option: 'Leave it until the world is rich',
              why: 'Every form would be built without it, and might need rebuilding.',
            },
            {
              option: 'Use crossfades for now',
              why: 'Explicitly ruled out: a fade shows two pictures, not one thing changing.',
            },
          ],
          step: 3,
        }) +
        change({
          id: 'ph-check',
          title: 'Put a one-page checklist beside the long guide',
          today: 'The experience guide is about 11,600 words of careful reasoning.',
          to: 'Keep it, and add <a href="#oq-check">one page</a> that a design can be checked against.',
          why: 'A builder can’t hold 11,600 words in mind. Where the two disagree, settle the point and correct both.',
          alternatives: [
            { option: 'Replace the guide', why: 'Throws away the reasoning.' },
            { option: 'Leave it alone', why: 'Contradictions stay hidden in it.' },
          ],
          step: 2,
        }),
    },
    {
      kind: 'from',
      id: 'ph-now',
      body:
        fig(
          svg(
            900,
            300,
            'Today: a canvas holding sky, moon, land and sea, and separate panels holding thoughts, messages and controls',
            `<rect x="20" y="30" width="470" height="250" fill="var(--bg)" stroke="currentColor"/>` +
              txt(38, 58, 'The picture', B) +
              box(44, 76, 200, 76, 'Sky, Sun, stars') +
              box(264, 76, 200, 76, 'Moons', 'can light each other', 'good') +
              box(44, 172, 420, 76, 'Land and sea') +
              `<rect x="540" y="30" width="340" height="250" fill="var(--coralbg)" stroke="var(--coral)"/>` +
              txt(558, 58, 'Panels beside it', B) +
              box(564, 76, 140, 76, 'Thoughts', 'a list', 'bad') +
              box(718, 76, 140, 76, 'Messages', 'a list', 'bad') +
              box(564, 172, 294, 76, 'Controls', '', 'bad'),
          ),
          'The picture honours the philosophy. The panels don’t yet.',
        ) +
        table(
          ['Idea', 'Today'],
          [
            ['A fixed Eye', '<b>Built.</b> Every scene is seen from one point'],
            ['Natural beauty without literalism', '<b>Built for skies.</b> Land is still smooth and empty'],
            ['One space for everything', '<b>Not built.</b> Thoughts are outside'],
            ['Subjective depth', '<b>Not built.</b> Distance is in metres'],
            [
              'One thing becoming another',
              '<b>Not in Arising.</b> An earlier version divided and gathered ink in two dimensions',
            ],
            ['A body', '<b>Not built</b>'],
            ['More than one person', '<b>Not built</b>, and not planned yet'],
          ],
        ),
    },
  ],
};
