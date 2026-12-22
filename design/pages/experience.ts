import { arr, B, box, card, change, fig, fold, h3, marks, phone, rows, svg, table, txt, ul } from '../lib.ts';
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
  weak: {
    grade: 2,
    text: 'Reloading the page discards what a person made. Until that is fixed, inviting anyone in is unfair to them.',
    settle: { id: 'ux-save', label: 'automatic saving' },
  },
  parts: [
    {
      kind: 'to',
      id: 'ux-to',
      title: 'Proposed: look first, then touch anything',
      body:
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
              box(240, 15, 200, 76, 'It says so', 'one plain sentence', 'soft') +
              arr('M440 53H466') +
              box(470, 15, 200, 76, 'It recovers', 'from the saved scene', 'good') +
              arr('M670 53H696') +
              box(700, 15, 190, 76, 'Carry on', 'same view, same work', 'good'),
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
        ),
    },
    {
      kind: 'mid',
      id: 'ux-mid',
      body:
        change({
          id: 'ux-save',
          title: 'Save the work automatically',
          today: 'Only thoughts and settings are saved. A reload discards every change to the scene.',
          to: '<a href="#ar-doc">One saved scene</a> on the device, written after every change. A file can be exported.',
          why: 'Losing someone’s work is the fastest way to lose their trust. The app’s own “update available” badge currently invites a reload.',
          alternatives: [
            {
              option: 'Put the whole scene in a web link',
              why: 'Easy to share, but outgrown quickly and no room for photos. Good later, as an extra.',
            },
            {
              option: 'Accounts and a server',
              why: 'Works across devices, but it is a large cost before anyone needs it.',
            },
            { option: 'A Save button', why: 'People forget. Undo already covers mistakes.' },
          ],
          step: 1,
          key: true,
        }) +
        change({
          id: 'ux-undo',
          title: 'Undo everything',
          today:
            'Undo works for moons only. The Home key erases every change <em>and</em> the undo history, without asking.',
          to: 'Every change is one undoable step. Home only resets the view. Moving through places is <a href="#th-history">Back, not Undo</a>.',
          why: 'People experiment only when it is safe to.',
          alternatives: [
            {
              option: 'Ask “are you sure?” before big changes',
              why: 'Interrupts everyone, and people click through it.',
            },
            { option: 'Keep a separate undo for each panel', why: 'Nobody can predict what Undo will do.' },
          ],
          step: 1,
          key: true,
        }) +
        change({
          id: 'ux-gesture',
          title: 'Give each gesture one meaning',
          today:
            'A straight scroll zooms, but a slightly slanted one tilts. A drag that starts near the Sun moves the Sun.',
          to: 'Scroll and drag look. Pinch zooms. Select something before moving it.',
          why: 'Looking is the most common act, so it gets the easiest gestures and never changes anything by accident.',
          alternatives: [
            {
              option: 'Scroll always zooms, as on a map',
              why: 'Good with a mouse wheel, but it takes the easiest trackpad gesture away from looking.',
            },
            {
              option: 'Keep direct dragging of the Sun',
              why: 'Playful, but people trying to look around change the time of day.',
            },
          ],
          note: 'The cost: a mouse wheel needs a modifier key to zoom.',
          step: 2,
          key: true,
        }) +
        change({
          id: 'ux-select',
          title: 'Let a selection stay on its thing',
          today:
            'A selected point on land is a rounded compass direction. Tap a degree away and its thought isn’t found. The marker disappears when the view turns.',
          to: 'Everything selectable has a lasting identity. Its marker follows as the view turns.',
          why: 'A thought about a peak has to stay with that peak.',
          alternatives: [
            { option: 'Round more coarsely', why: 'Neighbouring things would then share thoughts.' },
            { option: 'Attach thoughts to screen positions', why: 'They come loose as soon as the view moves.' },
          ],
          step: 3,
        }) +
        change({
          id: 'ux-names',
          title: 'Use ordinary names for the three marks',
          today: 'World of Forms, Orient, Consciousness.',
          to: 'Menu, Orient, Thoughts.',
          why: '“Consciousness” opens a list of messages. By the project’s own philosophy, consciousness is the whole, not one corner.',
          alternatives: [
            {
              option: 'Keep the philosophical names',
              why: 'They carry the idea, but a newcomer can’t guess what they do.',
            },
            { option: 'Icons with no names', why: 'Quiet, but useless to newcomers and screen readers.' },
          ],
          note: 'The philosophy belongs in About.',
          step: 2,
        }) +
        change({
          id: 'ux-access',
          title: 'Make it work for more people',
          today:
            'Browser zoom is blocked. Some buttons are 32 to 38 pixels tall. A screen reader hears one label for the whole scene.',
          to: 'Allow page zoom outside the picture, use 44-pixel targets, and list what is in the scene as text.',
          why: 'These are constraints, not polish. The text list also gives every phenomenon a keyboard route.',
          alternatives: [{ option: 'Fix it at the end', why: 'Selection and naming would have to be redone.' }],
          step: 2,
        }) +
        change({
          id: 'ux-fail',
          title: 'Turn errors into recoveries',
          today:
            'Errors are shown with full technical detail. After a failed start, closing the message leaves an empty page.',
          to: 'A plain sentence first, then Reload and Copy report. Details stay one tap away.',
          why: 'The information is good. What a person can do next is missing.',
          alternatives: [
            { option: 'Hide the technical detail', why: 'Makes real faults harder to fix.' },
            { option: 'Keep going silently', why: 'A quiet failure ships a wrong result.' },
          ],
          step: 1,
        }),
    },
    {
      kind: 'from',
      id: 'ux-now',
      body:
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
