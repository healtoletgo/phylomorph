import { decision } from '../decide.ts';
import { arr, B, box, code, fig, fold, h3, link, mid, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const hill = 'M20 190 90 90 122 128 150 104 232 190Z';

const tree = (x: number) =>
  `<path d="M${x} 206V150" stroke="currentColor" stroke-width="7"/><circle cx="${x}" cy="134" r="27" fill="var(--good)"/>`;

const frame = (x: number, t: string, s: string, inner: string) =>
  `<g transform="translate(${x} 0)"><rect x="4" y="34" width="280" height="190" rx="8" fill="var(--dusk)"/><path d="M4 190Q144 176 284 192V216Q284 224 276 224H12Q4 224 4 216Z" fill="var(--goodbg)"/>${inner}` +
  txt(4, 22, t, B) +
  txt(4, 250, s) +
  '</g>';

const bits = [
  [118, 150, 9],
  [150, 128, 8],
  [96, 166, 8],
  [178, 112, 7],
  [140, 172, 8],
  [204, 96, 6],
  [168, 150, 7],
  [226, 84, 5],
  [190, 132, 6],
  [214, 112, 5],
  [126, 126, 7],
];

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
  id: 'transform',
  title: 'Becoming',
  summary: 'How one thing turns into another, as in a dream.',
  short: {
    idea: 'A thing can appear, vanish or become another. What changes is how it looks, not what it is made of.',
    example: 'The mountain you are looking at becomes a word that stays in front of you when you turn away.',
    today: 'Nothing can become anything else.',
    change: 'one operation that is still missing',
    now: 'nothing becomes anything yet',
  },
  parts: [
    {
      kind: 'to',
      id: 'tr-to',
      title: 'Proposed: transform what is seen',
      body:
        `<p class="lead">In a dream, the mountain you are looking at can turn into a word. Nothing flew toward you, and nobody carved the word out of rock. What you <em>saw</em> as a mountain, you now see as a word.</p>
<p>So a transformation works on how things <b>appear</b>. That makes it a different kind of operation from everything else in this document, which describes what things are.</p>` +
        fig(
          svg(
            900,
            262,
            'A mountain behind a tree comes apart into pieces of its colour, which gather into the word home, in front of the tree',
            frame(
              0,
              '1. A mountain',
              'far away, behind a tree',
              `<path d="${hill}" fill="var(--violet)"/>${tree(200)}`,
            ) +
              frame(
                306,
                '2. In between',
                'some of it already in front',
                `<path d="M20 190 72 116 84 150 60 190Z" fill="var(--violet)"/>${tree(200)}${bits.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--violet)"/>`).join('')}`,
              ) +
              frame(
                612,
                '3. A word',
                'close, and in front of everything',
                tree(200) +
                  `<text x="206" y="112" text-anchor="middle" style="font:700 46px Alegreya,Georgia,serif;fill:var(--violet)">home</text>`,
              ),
          ),
          'A sketch. The word keeps the mountain’s colours. The mountain leaves the land, and the word belongs to the display in front of the eye.',
        ) +
        h3('tr-three', 'A form, a new form, and a transition') +
        '<p>A thought is a form, just as a mountain is. It is a thing, and it has an appearance. So a mountain becoming a word is no special case: one form gives way to another, and what is seen is a <b>visual morph between their two appearances</b>.</p>' +
        fig(
          svg(
            900,
            150,
            'A transition joins one form to another. Each form is still described and drawn by itself',
            box(10, 34, 230, 84, 'A form', 'the mountain, still alive|to light and weather', '') +
              arr('M244 76H326') +
              box(330, 34, 240, 84, 'A transition', 'how far along it is,|and in what manner', 'open') +
              arr('M574 76H656') +
              box(660, 34, 230, 84, 'A new form', 'the word, already complete|in itself', ''),
          ),
          'The transition owns neither form. It decides, for each direction, which of the two is seen there, and how. When it ends, only the new form is left.',
        ) +
        table(
          ['Something can…', 'Which is'],
          [
            ['<b>Appear</b>', 'A transition from nothing'],
            ['<b>Vanish</b>', 'A transition to nothing'],
            ['<b>Become</b> something else', 'A transition between two forms'],
          ],
        ) +
        h3('tr-change', 'Changing isn’t becoming') +
        '<p>Dreams do both, and they need different machinery.</p>' +
        table(
          ['', 'It changes', 'It becomes'],
          [
            ['Example', 'A mountain grows taller. An oak ages', 'A mountain is a word'],
            ['What happens', 'The same thing, with different values', 'One thing gives way to another'],
            ['The land around it', 'Follows: its shadow lengthens', 'Must be told what to do'],
            ['Needs', 'Nothing new. A height can already vary with time', 'A transition'],
          ],
        ) +
        '<p>When a thing can simply change, let it. A transition is for when no set of values leads from one to the other.</p>' +
        h3('tr-appear', 'What exactly is being transformed?') +
        '<p>Not the mountain’s rock, and not quite the pixels on the screen either. The view may turn or zoom halfway through, and yesterday’s pixels would then be wrong. It is something in between: <b>the appearance of the mountain from the Eye</b>, worked out fresh for each picture.</p>' +
        table(
          ['Transform…', 'What goes wrong'],
          [
            [
              'The solid shape',
              'A mountain and a word have no matching shape. And most of the work would be on parts nobody can see',
            ],
            [
              'A snapshot of the screen',
              'It looks right until the view turns, zooms or the light changes. Then it is a flat photograph',
            ],
            [
              '<b>The live appearance</b>',
              'Untested. It should stay right through a turn, a zoom or a sunset, because it is asked for again each time',
            ],
          ],
        ) +
        h3('tr-eye', 'Why the fixed Eye makes this possible') +
        `<p>If you could walk around the mountain, its appearance would never be enough: a step to the left would show a side that wasn’t there. Here nobody can. From a fixed Eye, <em>how a thing looks in every direction</em> is everything there is to see of it.</p>
<p>So a mountain can be handled as a patch of appearance, with no hidden back to worry about. It has a colour and a distance in each direction. That is already ${link('mo-att', 'the query every pixel makes')}, so a transition is one more way of answering it.</p>` +
        h3('tr-display', 'From the world to the display') +
        '<p>There is one real difficulty. A mountain is held by the <b>world</b>: turn your head, and it slides away. A thought is held by the <b>view</b>: turn, and it stays in front of you. Halfway between, which is it?</p>' +
        fig(
          svg(
            900,
            236,
            'When the view turns right, a mountain slides left, a word stays still, and pieces in between move part of the way',
            `<rect x="4" y="34" width="420" height="160" rx="8" fill="var(--dusk)"/><rect x="476" y="34" width="420" height="160" rx="8" fill="var(--dusk)"/>` +
              txt(4, 22, 'Before turning', B) +
              txt(476, 22, 'After turning right', B) +
              `<path d="M200 176 250 96 300 176Z" fill="var(--violet)"/><circle cx="292" cy="96" r="13" fill="#f0934f"/><text x="350" y="82" text-anchor="middle" style="font:700 30px Alegreya,Georgia,serif;fill:currentColor">home</text>` +
              `<path d="M522 176 572 96 622 176Z" fill="var(--violet)"/><circle cx="689" cy="96" r="13" fill="#f0934f"/><text x="822" y="82" text-anchor="middle" style="font:700 30px Alegreya,Georgia,serif;fill:currentColor">home</text>` +
              mid(572, 216, 'moved all the way') +
              mid(704, 216, 'part of the way') +
              mid(836, 216, 'not at all'),
          ),
          'Each piece has two places, one in the world and one on the display. As it changes over, it listens less to the first and more to the second.',
        ) +
        '<p>Both places are worked out again for every picture, so turning or zooming in the middle is safe. The transition itself never turns the view.</p>' +
        h3('tr-front', 'Nearer, without travelling') +
        `<p>The mountain began behind a tree, and the word ends in front of it. It is tempting to say the mountain flew forward. It didn’t: what changed is how <em>near</em> it feels. ${link('ph-depth', 'Felt distance')} belongs to the appearance, and it can change while the direction and the size stay the same.</p>` +
        table(
          ['An author can let it…', 'And it looks like'],
          [
            ['Come forward piece by piece', 'Parts of it slip in front of the tree, one after another'],
            ['Come forward first, then change', 'The mountain is suddenly close, and then it is a word'],
            ['Change first, then come forward', 'Words stand among the hills, then draw near'],
            ['Never come forward', 'The word is out there, as large as a mountain'],
          ],
        ) +
        h3('tr-world', 'What the world does meanwhile') +
        '<p><b>The mountain is gone from the land.</b> It has become the word, so it isn’t in two places. What was behind it is seen, and everything that came from it goes with it.</p>' +
        table(
          ['What about…', 'What happens'],
          [
            ['The mountain', 'It is gone. Undo, or a transition back, returns it'],
            ['Its shadow and reflection', 'They go as it goes, because it was casting them'],
            ['A selection', 'It stays on the one thing that is changing: “mountain, becoming a word”'],
            [
              'A thought that was about the mountain',
              'Proposed: it is kept, and is found again if the mountain returns',
            ],
          ],
        ) +
        '<p>To have a mountain <em>and</em> a word, add the word. That is a second form appearing, and nothing has become anything.</p>' +
        h3('mf-rules', 'What every transition keeps') +
        ul([
          '<b>One thing, changing.</b> It can be followed through every stage. Two finished pictures never crossfade.',
          '<b>The ends are exact.</b> At the start it is precisely the mountain. At the end it is precisely the word, sharp enough to read, with nothing left over.',
          '<b>It can be held.</b> It can be stopped, saved, played backwards or left halfway for good.',
          '<b>Nothing is conserved.</b> A sentence can become a thousand birds.',
          '<b>Both ends stay alive.</b> If the Sun sets halfway through, the part that is still mountain turns pink.',
        ]) +
        h3('tr-manner', 'The manner of it') +
        '<p>How it happens is the artist’s choice, and is where the beauty is. These are starting points.</p>' +
        table(
          ['Manner', 'What is seen'],
          [
            [
              '<b>Scatter and gather</b>',
              'It comes apart into pieces of its own colour, which settle into the new form',
            ],
            ['<b>Flow</b>', 'It runs together like ink or mercury, necks and parts'],
            ['<b>Redraw</b>', 'Its outline bends into the new outline'],
            ['<b>Grow</b>', 'The new form grows out of the old, by its own rules. An arm lengthens into a branch'],
            ['<b>Notice</b>', 'Nothing moves. The ridge line had been handwriting all along'],
          ],
        ) +
        '<p>The last may be the most dreamlike. Some correspondence between the two is always needed, even a loose one: colour to colour, edge to edge, or simply left to left.</p>' +
        h3('mf-change', 'What this could look like') +
        `<figure class="pic"><img src="i-divide.jpg" alt="A seated figure at dusk partly dissolved into drops, which stream across the sky and gather into a ring"><figcaption>A figure comes apart, and its colours gather into a ring of light. An earlier version drew this live, with both ends flat. Arising can’t do it yet.</figcaption></figure>` +
        table(
          ['Someone sees', 'What kind it is'],
          [
            ['A mountain becomes a word on the display', 'From the world to the view. The hardest case'],
            ['The Sun becomes a sentence', 'It keeps its direction and its size. Only form and nearness change'],
            ['A person becomes a tree', 'Both in the world, by growing: skin turns to bark along the way'],
            ['A thought sinks into the meadow, and a flower stands there', 'From the view back to the world'],
          ],
        ) +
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
        h3('tr-write', 'Written down') +
        code(
          `part becoming = transition { from     = summit
                             to       = memory.words
                             progress = 0..1 over 8s
                             manner   = scatter }`,
          'A sketch, like the others. A transition is described as an ordinary thing, so it can be named, saved, selected and undone.',
        ) +
        fold(
          'How it would be worked out',
          ul([
            'For a pixel, the transition asks which piece of which form is seen in that direction. It then asks that form for its colour there, through the same query any pixel makes.',
            'Where pieces are small and many, it is cheaper to go the other way: place each piece, and draw it. That is <a href="#dr-ways">the third way to draw</a>.',
            'While the light holds still, each form’s appearance is <a href="#ap-settled">already settled</a>. Only progress changes, so a transition should cost little more than its two ends.',
            'Whatever the mountain hid has to be worked out as it is uncovered.',
            'What is kept while it runs: how each piece of one form is matched to the other. That matching depends on the two forms and not on the view, or pieces would jump when the view turns.',
          ]),
        ),
    },
    {
      kind: 'mid',
      id: 'tr-mid',
      body: decision('tr-live') + decision('tr-hold') + decision('mf-memory') + decision('ph-transform'),
    },
    {
      kind: 'from',
      id: 'tr-from',
      body:
        table(
          ['Part', 'Today'],
          [
            ['A thing changing its own values', '<b>Built</b> for the Sun, moons, snow and one summit'],
            ['Dividing and gathering', '<b>Not in Arising</b> Earlier versions did it with flat ink'],
            ['One thing becoming another', '<b>None</b>'],
            ['Something held by the view', '<b>Partly</b> Only panels, which aren’t part of the scene'],
            ['Felt distance, apart from real distance', '<b>None</b>'],
          ],
        ) +
        '<p>Whether this looks like a dream or like a special effect is unknown. It has not been tried with a fixed Eye.</p>' +
        h3('mf-ink', 'Where ink fits now') +
        `<p>Ink was the first answer to this question. In the early studies everything was made of drops, so anything could become anything by moving them. It gave beautiful transitions, and went too far: mountains, faces and words all had to be made of ink, just in case they might change.</p>
<p>The question has outgrown it. What matters now is the changing world of a dream, and ink remains as two smaller things: <b>one manner of transition</b>, and <b>one look</b> a thing can have.</p>` +
        table(
          ['Kept from the ink studies', 'Let go'],
          [
            ['Pieces that join, neck and part', 'The idea that everything is made of ink'],
            ['No crossfades', 'A fixed amount of ink'],
            ['Movement always has a cause', 'Shortest, uncrossed paths as a rule. They are a calm starting style'],
          ],
        ) +
        fold(
          'The small vocabulary of ink',
          '<p>Ink was also a way to speak without words. These verbs still suit small signs, such as a mark that waits or two devices that have joined.</p>' +
            table(
              ['To say…', 'The verbs'],
              [
                [
                  'Something is here, or gone',
                  '<b>Lay</b> a drop · <b>confirm</b> a faint one · <b>soak</b> away · <b>grey</b>, when it couldn’t be',
                ],
                ['Many are one, one is many', '<b>Gather</b> · <b>divide</b> · <b>settle</b> into a new form'],
                ['I am attending', '<b>Turn</b>, as a ring turns · <b>lean</b> toward where the answer will come from'],
                [
                  'I am alive, and with you',
                  '<b>Swell</b>, like breath · <b>entrain</b>, when two rhythms fall into step',
                ],
                [
                  'Something is happening',
                  '<b>Warm</b> · <b>bloom</b> · <b>send</b> light · <b>receive</b> it · <b>glint</b>, when a light is shared',
                ],
              ],
            ),
        ),
    },
  ],
};
