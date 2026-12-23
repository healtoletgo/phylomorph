import { decision } from '../decide.ts';
import { arr, B, box, card, fig, fold, h3, marks, phone, rows, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const MENU: [string, string, string[]][] = [
  ['Menu', 'What is this made of?', ['Scenes', 'Everything in this one', 'Settings, help, About']],
  ['Orient', 'Where and when am I looking?', ['Direction, tilt, zoom', 'Time, season, latitude', 'Saved views']],
  ['Thoughts', 'What have I noticed?', ['Private thoughts', 'History of changes', 'Problems, in plain words']],
];

const mk = '<circle cx="112" cy="112" r="15" fill="none" stroke="#fff" stroke-width="3"/>';

export const page: Page = {
  id: 'experience',
  title: 'Using it',
  summary: 'What a person sees, touches and can rely on.',
  short: {
    idea: 'Three quiet marks and a landscape. Touch anything to change it, and nothing you do is ever lost.',
    example: 'Tap a peak, raise it, leave a note, close the browser. Next week it is all still there.',
    today: 'Looking around feels right. A reload loses your changes.',
    change: 'make it safe to touch',
    now: 'calm to look at, easy to lose work in',
  },
  parts: [
    {
      kind: 'to',
      id: 'ux-to',
      title: 'Proposed: look first, then touch anything',
      body:
        h3('want', 'The experience we want') +
        `<p>A flower is unfolding near your hand. The last light on the peaks shines through its petals. You touch it, and can see how it is made.</p>
<p>“Make the mountains open like these petals,” you say. They begin to. “Let the light in the flower fill the valley.” It does. “What was I thinking about, last time I was here?” A photograph is there beside the river, with a few words, and the valley takes on that evening’s light.</p>
<p>You look down. The same light is in the veins of your hand. You close your eyes. A bell sounds. When you open them, it is night.</p>
<p class="aside"><b>How much of that is real today?</b> The mountains, the light and private notes. The rest is what this document plans. <a href="#tour">Six studies</a> already show separate pieces of it.</p>` +
        h3('who', 'Who it is for') +
        table(
          ['Someone who wants to…', 'Can…'],
          [
            ['be somewhere quiet', 'watch a sunset, and never learn that anything can be changed'],
            ['remember', 'attach a private thought or a photograph to a mountain, and find it there later'],
            ['make something', 'reshape a mountain, add a moon, or let moonlight fall on one tree only'],
            ['understand', 'open any part, see how it is made, and change it'],
          ],
        ) +
        '<p>There is no point where a visitor “becomes” a creator. They get curious about something and follow it.</p>' +
        h3('rules', 'Four ideas that decide everything else') +
        `<div class="four">${[
          [
            'The Eye is fixed',
            'The person never walks. Turning brings the world round, and zooming changes how much of it they see. <a href="#dr-eye">Why it matters</a>',
          ],
          [
            'Everything can affect everything',
            'A shadow can change the grass. A thought can choose where light falls. <a href="#pl-scene">An example</a>',
          ],
          [
            'The artist outranks physics',
            'Real light and weather are the starting point. Any of it can be overruled. <a href="#ph-physics">Why</a>',
          ],
          ['Nothing is lost', 'Every change is saved, and can be undone. <a href="#ux-save">How</a>'],
        ]
          .map(([a, b]) => `<div><b>${a}</b><p>${b}</p></div>`)
          .join('')}</div>` +
        h3('read', 'Three ways through') +
        table(
          ['You want to…', 'Go to'],
          [
            ['<b>See it</b><br>5 minutes', '<a href="#tour">Six studies to open and play with</a>'],
            [
              '<b>Understand it</b><br>15 minutes',
              '<a href="#model">The model</a>, <a href="#transform">Becoming</a>, <a href="#runs">How one experience is calculated</a>. The purple box at the top of each page gives the short version',
            ],
            [
              '<b>Build it</b><br>as long as it takes',
              '<a href="#plan">The order of work</a>, <a href="#changes">every change</a>, <a href="#library">the library</a>, <a href="#language">the language</a>, <a href="#weak">the weak points</a>',
            ],
          ],
        ) +
        table(
          ['Tab', 'The question it answers'],
          [
            ['<a href="#model">Model</a>', 'What is this really about?'],
            ['<a href="#experience">Experience</a>', 'What is it like to use?'],
            ['<a href="#light">Nature</a>', 'What should it look like?'],
            ['<a href="#language">Language</a>', 'How is a scene written down, and how does writing become a picture?'],
            ['<a href="#runs">Architecture</a>', 'How does it work underneath?'],
            ['<a href="#runs">Implementation</a>', 'Is it fast, and does it break?'],
            ['<a href="#plan">Plan</a>', 'What happens next, and why in that order?'],
            ['<a href="#review">Review</a>', 'What could be wrong with all this?'],
          ],
        ) +
        `
<p>At rest there is only the scene and three small marks. Everything else appears when asked for, and goes when finished with. Here is one short visit.</p>
<div class="phones">${[
          phone('1. Arrive', 'The scene and three quiet marks.', marks),
          phone(
            '2. Look',
            'A drag turns the world. A pinch zooms.',
            marks +
              '<g stroke="#fff" stroke-width="3" fill="none"><circle cx="150" cy="235" r="13"/><path d="M128 235H72M84 224 71 235 84 246"/></g>',
          ),
          phone(
            '3. Tap the peak',
            'It is outlined and named.',
            marks +
              mk +
              card(40, 134, 150, 58, [
                [12, 23, 'Saddle peak', 1],
                [12, 46, 'Think'],
                [60, 46, 'Change'],
                [118, 46, '···'],
              ]),
          ),
          phone(
            '4. Change it',
            'The result is live. Undo is always there.',
            marks +
              mk +
              card(14, 240, 192, 88, [
                [12, 24, 'Height'],
                [12, 48, 'Snow line'],
                [12, 76, 'Undo', 1],
                [148, 76, 'Done', 1],
              ]) +
              '<g stroke="#8a84a0" stroke-width="4"><path d="M92 259h100M92 283h100"/></g><g fill="#4d4a8c"><circle cx="150" cy="259" r="8"/><circle cx="120" cy="283" r="8"/></g>',
          ),
          phone(
            '5. Leave a thought',
            'Private, and placed beside the peak.',
            marks +
              mk +
              card(52, 142, 150, 60, [
                [12, 24, 'We camped here'],
                [12, 46, 'Only you can see it'],
              ]),
          ),
          phone(
            '6. Come back',
            'Next week, exactly as it was left.',
            `${marks}<circle cx="142" cy="98" r="6" fill="#fff"/>`,
          ),
        ].join('')}</div><p class="cap">Sketches, not finished designs.</p>` +
        h3('ph-why', 'Why it is one experience') +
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
        h3('ux-corners', 'Three marks, three questions') +
        fig(
          svg(
            900,
            270,
            'Menu answers what is this, Orient answers where and when, Thoughts answers what have I noticed',
            MENU.map(
              ([t, q, l], i) =>
                `<rect x="${10 + i * 300}" y="10" width="280" height="250" rx="8" fill="var(--bg)" stroke="var(--violet)" stroke-width="1.5"/>` +
                `<g transform="translate(${32 + i * 300} 32)" fill="none" stroke="var(--violet)" stroke-width="3">${['<path d="M0 4h30M0 15h30M0 26h30"/>', '<circle cx="15" cy="15" r="15"/><path d="M15 5v10l7 5"/>', '<path d="M0 2h32v20H16l-8 8v-8H0z"/>'][i]}</g>` +
                txt(78 + i * 300, 54, t, `${B} style="font-size:21px"`) +
                txt(32 + i * 300, 98, q) +
                l.map((x, j) => txt(32 + i * 300, 140 + j * 32, x, B)).join(''),
            ).join(''),
          ),
          'Upper left, lower left and lower right on the screen. Each question has one home.',
        ) +
        h3('ux-gestures', 'One meaning for each gesture') +
        table(
          ['Gesture', 'Always means', 'Also by'],
          [
            ['Drag, or scroll', 'Look around', 'Arrow keys'],
            ['Pinch', 'Zoom', '+ and − keys, or Orient'],
            ['Tap', 'Select what is there', 'Tab and Enter'],
            ['Drag something selected', 'Move it', 'Its Change panel'],
            ['Tap empty space', 'Let go', 'Escape'],
          ],
        ) +
        h3('ux-actions', 'The same actions wherever they make sense') +
        '<p>Anything a person makes can be changed, undone and kept. Only what has a place can be tapped or moved. Warmth, for example, is changed from the Menu.</p>' +
        table(
          ['', 'Change', 'Undo', 'Kept', 'Select', 'Move'],
          [
            ['<b>Mountain, moon, grass</b>', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes'],
            ['<b>Warmth, haze, season</b>', 'Yes', 'Yes', 'Yes', 'From Menu', 'No place'],
            ['<b>A thought</b>', 'Yes', 'Yes', 'Yes', 'Yes', 'If placed'],
          ],
        ) +
        h3('ux-errors', 'When something goes wrong') +
        fig(
          svg(
            900,
            110,
            'A failure is reported in plain words, the picture is rebuilt from the saved scene, and the person carries on',
            box(10, 15, 200, 76, 'Something fails', 'the graphics stop') +
              arr('M210 53H236') +
              box(240, 15, 200, 76, 'It says so', 'one plain sentence', '') +
              arr('M440 53H466') +
              box(470, 15, 200, 76, 'It recovers', 'from the saved scene', '') +
              arr('M670 53H696') +
              box(700, 15, 190, 76, 'Carry on', 'same view, same work', ''),
          ),
          'If it can’t recover, it says what still works and what to do next. <a href="#re-to">More on errors.</a>',
        ) +
        h3('ux-orient', 'Finding the way in a dream') +
        '<p>In a dream nobody asks for a compass bearing. They want to find the river they heard, return to a tree they remember, or notice what has changed. Two resting marks for Orient should be compared before either is called final.</p>' +
        table(
          ['Mark', 'Shows', 'Good for'],
          [
            ['The present compass', 'Direction and time', 'Someone who wants precision'],
            [
              'A tiny curved horizon',
              'The real skyline around the Eye, with a ridge, Sun, Moon or river at its centre',
              'Someone who wants to know where they are',
            ],
          ],
        ) +
        '<p><b>The test:</b> turn away, then find a remembered place again without reading a number or opening a map. Try both marks at real phone size, over bright and dark scenes. Other ideas are a trail of what held attention, landmarks chosen by the person, or a squeezed view of what lies out of sight.</p>' +
        fold(
          'Orient when opened: a proposal',
          '<p>The mark unfolds into a narrow ribbon along the short edge of the screen. Drag along it to change one thing, such as direction, time or latitude. Drag across it to change <em>which</em> thing. It carries on with momentum, can tick under the finger, and folds away when done. Ordinary buttons do the same for anyone who doesn’t find the gesture.</p>',
        ) +
        h3('ph-fun', 'It should be fun') +
        '<p>Go into a world, poke at it, make something, talk to someone about it, change how reality works and see what happens. That pleasure is a goal in itself, and a good test of the others. If nobody plays with it, something is wrong with the ideas or with the making.</p>',
    },
    {
      kind: 'mid',
      id: 'ux-mid',
      body:
        decision('ux-save') +
        decision('ux-undo') +
        decision('ux-gesture') +
        decision('ux-select') +
        decision('ux-names') +
        decision('ux-access') +
        decision('ux-fail') +
        decision('ph-one') +
        decision('ph-check'),
    },
    {
      kind: 'from',
      id: 'ux-now',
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
        ) +
        `<div class="phones real">${[
          ['p-day', 'At rest', 'Quiet and full-screen. This is right.'],
          ['p-orient', 'Orient', 'The best panel: the scene stays visible.'],
          ['p-forms', 'World of Forms', 'Sliders and technical tools share one tall panel.'],
          ['p-thoughts', 'Consciousness', 'Startup messages fill a space meant for thoughts.'],
        ]
          .map(
            ([f, c, t]) =>
              `<figure class="ph"><img src="${f}.jpg" alt="Current phone screen: ${c}"><figcaption><b>${c}</b><br>${t}</figcaption></figure>`,
          )
          .join('')}</div>` +
        h3('ux-now-actions', 'What can be done to each thing') +
        (() => {
          const V: Record<string, [string, string]> = {
            y: ['Yes', 'good'],
            n: ['No', 'coral'],
            p: ['Partly', 'dim'],
            '-': ['–', 'dim'],
          };
          const c = (x: string) => {
            const v = V[x];
            if (!v)
              throw new Error(
                `design/pages/experience.ts: no word for the mark "${x}" in the table of what each thing can do`,
              );
            return `<b style="color:var(--${v[1]})">${v[0]}</b>`;
          };
          return table(
            ['', 'Select', 'Move', 'Change', 'Undo', 'Attach a thought', 'Kept'],
            rows([
              ['Moon', 'yyyyyn'],
              ['Sun', 'yynnyn'],
              ['Land, sea, sky', 'pnpnpn'],
              ['View', 'yyypyp'],
              ['Thought', 'ynnn-y'],
            ]).map(([n, s]) => [`<b>${n}</b>`, ...[...s].map(c)]),
          );
        })() +
        '<p>Moons get almost everything because they were built last and most carefully. They are the model for the rest.</p>' +
        h3('ux-now-good', 'What already works and must be kept') +
        ul([
          'Dragging holds the spot under the finger exactly, and carries on with natural momentum.',
          'The small compass shows direction and time even at rest. A <a href="#ux-orient">curved horizon</a> will be tried beside it.',
          'The centre of the screen stays empty.',
          'Thoughts are private.',
          'Animation respects the device’s reduced-motion setting.',
        ]),
    },
  ],
};
