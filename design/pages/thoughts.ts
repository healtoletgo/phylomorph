import { arr, B, box, change, fig, fold, h3, link, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

export const page: Page = {
  id: 'thoughts',
  title: 'Thoughts and attention',
  summary: 'How memories, words and sounds share the space.',
  short: {
    idea: 'A thought appears beside what it is about, stays private, and never grabs your attention.',
    example: 'You turn toward the pass, and the photo you took there is waiting beside it.',
    today: 'Notes, photos and audio work, as a list.',
    change: 'protect private things first',
    now: 'working notes, in the wrong place',
  },
  weak: {
    grade: 2,
    text: 'People may write intimate things here, and nothing protects the notes on a shared device.',
    settle: { id: 'th-private', label: 'plain warnings, and easy copies' },
  },
  parts: [
    {
      kind: 'to',
      id: 'th-to',
      title: 'Proposed: thoughts arise in the scene',
      body:
        `
<p>A thought is a form, like a mountain or a flower: a thing, with an appearance. It can be anything that comes to mind: a few words, a photograph, a video, a recorded voice, a bell, a pulse in the hand, a movement of light. It can be about something, or about nothing in particular.</p>` +
        fig(
          svg(
            900,
            250,
            'A thought has content, may be about something, and has a chosen audience',
            box(330, 85, 240, 84, 'A thought', '', 'soft') +
              box(10, 20, 230, 84, 'What it is', 'words, photo, video,|sound, touch, light') +
              arr('M240 70 326 108') +
              box(10, 146, 230, 84, 'What it is about', 'a thing, a place,|a moment, or nothing') +
              arr('M240 180 326 146') +
              arr('M570 127H646') +
              box(650, 85, 240, 84, 'Who receives it', 'only you, unless|you choose otherwise', 'good'),
          ),
          'Privacy is the starting point. Sharing is always a deliberate act.',
        ) +
        h3('th-size', 'A thought keeps a comfortable size') +
        '<p>A photo of a distant mountain appears at reading size beside the mountain. The mountain itself can be framed only by turning or zooming, which moves everything else too. So thoughts fit around the world, and the world rarely moves for a thought.</p>' +
        h3('th-attention', 'Rules for attention') +
        table(
          ['Rule', 'In practice'],
          [
            ['<b>The person’s hand always wins</b>', 'Any automatic movement stops the moment they touch the screen'],
            ['<b>The view never moves uninvited</b>', 'A late reply can’t turn them back to a mountain they left'],
            ['<b>One voice at a time</b>', 'Two sounds wait for each other'],
            [
              '<b>Everything can be ignored</b>',
              'Dismissing a thought removes it from view, and it stays in the history',
            ],
            ['<b>Things stay where they were put</b>', 'New arrivals fit around what is already there'],
            ['<b>Silence is a good answer</b>', 'Having something to say is not a reason to say it'],
          ],
        ) +
        h3('th-history', 'History, Back and Undo') +
        table(
          ['', 'What it does', 'Example'],
          [
            ['<b>Back</b>', 'Retraces where you have been', 'From a photo back to the mountain'],
            ['<b>Undo</b>', 'Reverses a change to the scene', 'Removes the snow you added'],
            ['<b>History</b>', 'Shows what happened, and who did it', '“Snow line lowered, by you, 6:40 pm”'],
          ],
        ) +
        h3('th-companion', 'An optional companion') +
        '<p>A person may invite an intelligent companion. It can be shown the same things: <em>that tree, the mountain behind it</em>. It can answer, or propose a change that appears as a preview.</p>' +
        ul([
          'Everything works without one, and solitude is a complete experience.',
          'It sees only what it is given.',
          'Its words and changes are always marked as its own.',
          'Its changes are ordinary changes: visible, editable, undoable.',
        ]) +
        h3('th-who', 'Who is it for?') +
        table(
          ['A thought can go to', 'What that means'],
          [
            ['Yourself', 'Private. The default'],
            ['A companion you have invited', 'It sees this thought, and only this one'],
            ['Another person', 'You chose to share it'],
            ['The world', 'It becomes part of the scene, for anyone who opens it'],
          ],
        ) +
        '<p>These have very different consequences, so the choice is always visible before anything is sent.</p>' +
        h3('th-seq', 'A thought can be a sequence') +
        `<p>A bell. A silence. The words “feel the air entering your body”. Then light moving gently through the trees. An author arranges these as one thought, and a ${link('practices', 'practice')} is made of them. An answer can be wordless as well: asked where the river begins, a companion might simply light up its source.</p>` +
        h3('th-where', 'Where is a thought?') +
        '<p>“We camped here” has more than one place, and mixing them up causes trouble.</p>' +
        fig(
          svg(
            900,
            300,
            'A thought about a mountain is shown beside the peak, while the campsite it remembers is in the meadow and stays lit',
            `<rect width="900" height="300" rx="8" fill="var(--dusk)"/><path d="M60 200 230 60 300 120 350 90 480 200Z" fill="var(--violet)" opacity=".6"/><path d="M0 200Q450 160 900 206V300H0Z" fill="var(--goodbg)"/><ellipse cx="400" cy="250" rx="70" ry="16" fill="#f3d58a" opacity=".85"/><path d="M380 250 400 222 420 250Z" fill="var(--coral)"/>` +
              box(560, 36, 190, 58, 'We camped here', '') +
              arr('M556 66H242', 'about the mountain', 420, 52) +
              arr('M640 96 474 240') +
              txt(588, 166, 'remembers this spot') +
              txt(478, 276, 'the campsite: moonlight falls here', B),
          ),
          'If the words move to make room for a keyboard, the moonlight stays at the campsite.',
        ) +
        table(
          ['A thought can have', 'In this example'],
          [
            ['A <b>subject</b>: what it is about', 'The mountain'],
            ['A <b>remembered place</b>', 'The campsite in the meadow'],
            ['A <b>place on screen</b>', 'Beside the peak, wherever there is room'],
            ['A <b>felt distance</b>', 'Close to awareness, though the mountain is far'],
            ['A <b>person it comes from</b>', 'Whoever wrote it'],
          ],
        ) +
        '<p>All five are optional, and each is changed on purpose. Moving the campsite moves the light. Tidying the screen doesn’t.</p>' +
        h3('th-offer', 'Offering a thought') +
        '<p>A pulse in the hand can be a whole thought. So can a photo, a video, a bell or a change of light, and one thought can combine several. From a phone, a person can type, speak, record or attach something. What they had selected appears as a small reference that can be removed.</p>' +
        table(
          ['Action', 'What it does'],
          [
            ['<b>Dismiss</b>', 'Ends the showing, on every channel. The thought stays in the history'],
            ['<b>Stop</b>', 'Ends sound and vibration that are still going'],
            ['<b>Keep</b>', 'Holds it available, even when folded away'],
          ],
        ) +
        '<p>How long a thought lasts says nothing about how much it matters. A brief bell can matter more than a note that stays all day. If a device can’t vibrate or make sound, the thought finds another way to arrive.</p>' +
        h3('th-recall', 'Remembering by association') +
        '<p>Look at the mountain pass again, and what belongs to it can come back: a photo, an earlier conversation, an unfinished change. One memory can lead to another, and there is always a way back. A quiet sign that something is there may be enough.</p>' +
        fold(
          'How to test it',
          '<p>Visit at dusk, attach a photo and move the snow line. Come back a week later, facing another way. Both should be found through the pass, without searching a timeline. Nobody else should ever see the association.</p>',
        ) +
        h3('th-states', 'Selected, in focus, and given attention') +
        table(
          ['', 'What it means', 'Example'],
          [
            ['<b>Selected</b>', 'What a change will apply to', 'The mountain'],
            ['<b>In focus</b>', 'What the person is engaged with now', 'Its photograph'],
            [
              '<b>Attention</b>',
              'How much space and emphasis each thing gets',
              'The photo is large, and a note is folded',
            ],
          ],
        ) +
        '<p>Turn to follow a bird, and the photo steps back. The mountain is still selected and the unfinished change survives. If something finishes loading meanwhile, it doesn’t pull the view back.</p>' +
        h3('th-events', 'One history of what happened') +
        `<p>You selected the pass. The world recalled a photo. You drew a boundary. The companion proposed snow. You accepted. The slope changed.</p>
<p>Each entry says who acted, why, on what, and who could see it. A preview and an accepted change are separate entries, and a whole drag counts as one.</p>` +
        fold(
          'What history keeps, and what it doesn’t',
          ul([
            'Small movements, hovering and retries are left out, unless someone turns on diagnostics.',
            'An entry about something that has gone still says what it was.',
            'Permission is checked before anything is fetched or shown. Selecting something never permits sending it anywhere.',
            'History can be exported or deleted, and deleting a photo deletes its small previews. If a shared copy remains elsewhere, that is explained.',
            'It is a personal record, and doesn’t claim to be tamper-proof.',
          ]),
        ) +
        h3('th-layout', 'Later: fitting everything together') +
        '<p>The first rule is simple: beside the subject, over the emptiest part of the view. This is where it could go next, as an experiment.</p>' +
        fold(
          'The fuller design',
          ul([
            'Hands, tools, words, media and controls share one layout, which leaves room for the keyboard and panels.',
            'Related thoughts sit near their subject. Unrelated ones stay at a quiet edge. The centre is kept clear, unless someone asks for something there.',
            'Things keep their earlier places when they can. A thin line or a matching glow shows what a thought is about when nearness isn’t enough.',
            'Selecting two peaks may offer a view that holds both. If they don’t fit, keep the active one and show which way the other lies.',
            'Touch cancels anything automatic, and automatic framing can be turned off. No reply that is still loading ever holds up a gesture.',
          ]) +
            '<p>An earlier sketch set limits to start from: 12 candidate views, 4 visible thoughts and 6 positions each, or 288 attempts in all, in under 2 milliseconds for 95 of every 100 pictures. It should record why a position won. None of this has been measured.</p>',
        ) +
        h3('th-talk', 'What talking to it could be like') +
        `<p>Someone has selected a flower.</p><div class="say"><p><b>Make this enormous.</b> The flower rises into the sky.</p><p><b>No, keep the flower small. Make me feel small.</b> The plants around it tower overhead.</p><p><b>Fill the meadow with them, no two alike, and close them when the Sun sets.</b> Two lasting relationships are added.</p><p><b>Why is that one still open?</b> It brightens, and so does a reflection on the water.</p><p><b>Ah. Let moonlight keep all the white ones open.</b></p></div>
<p>Nobody had to learn a programming language. But the companion needed a precise description that it could read, change and explain, and that is why ${link('language', 'the language')} matters so much.</p>
<p>Words also lead back into the picture. When it says “<u>these flowers</u> are answering <u>reflected light</u>”, touching either phrase shows what is meant. Sometimes the best reply is only to show it.</p>`,
    },
    {
      kind: 'mid',
      id: 'th-mid',
      body:
        '<p>The largest change, <a href="#ph-thought">making a thought part of the experience</a>, is argued under Philosophy. These follow from it.</p>' +
        change({
          id: 'th-private',
          title: 'Protect private notes properly',
          today: 'Notes sit unprotected in the browser’s storage. Clearing browser data deletes them.',
          to: 'Say so plainly, ask the browser to keep them, and make exporting a copy easy.',
          why: 'People may write intimate things here. They should know exactly where those are.',
          alternatives: [
            {
              option: 'Encrypt with a password',
              why: 'Real protection, but a forgotten password loses everything. Worth offering later.',
            },
            { option: 'Store them on a server', why: 'Survives a lost device, but someone else then holds them.' },
          ],
          step: 1,
          key: true,
        }) +
        change({
          id: 'th-rules',
          title: 'Begin with a few fixed rules for attention',
          today: 'The experience guide calls for a manager that weighs many possible layouts.',
          to: 'The six rules above, and one placement rule: beside the subject, over the emptiest part of the view.',
          why: 'There are not yet enough things competing for attention to need a manager.',
          alternatives: [
            { option: 'Build the full manager now', why: 'A large system tuned to imagined situations.' },
            { option: 'Let authors place everything by hand', why: 'Breaks on a different screen shape.' },
          ],
          step: 3,
        }) +
        change({
          id: 'th-comp',
          title: 'Try the companion early, in one small scene',
          today: 'No companion exists. The earlier plan left it until everything else was safe.',
          to: 'A real one, inside the connected scenes only, with a short list of permitted edits. Each is previewed, marked as its own and undoable. It sees nothing private.',
          why: 'The language is meant for talking to an intelligence as much as for people. Only trying it shows what it needs to be told, which words are unclear, and whether it is any fun.',
          alternatives: [
            {
              option: 'Leave it until last',
              why: 'Safe, and the language would be settled without its most demanding user.',
            },
            {
              option: 'Let it change anything from the start',
              why: 'A companion that edits needs exactly the same safety as a person, and that is only being built.',
            },
            {
              option: 'Use a scripted one only',
              why: 'Good for testing gestures. It can’t surprise anyone, so it can’t show what the language is missing.',
            },
          ],
          step: 3,
        }),
    },
    {
      kind: 'from',
      id: 'th-now',
      body: table(
        ['Part', 'Today'],
        [
          ['Words, photos and audio', '<b>Work.</b> Attachments up to 900 KB, kept on this device'],
          [
            'Attached to something',
            '<b>Partly.</b> To a direction, a time, a moon or the Sun. A note about land uses a rounded compass direction, so it can be missed',
          ],
          ['In the scene', '<b>No.</b> They are a list in a panel'],
          ['History', '<b>Partly.</b> The last 36 events, mixed in with messages'],
          ['Two browser tabs', '<b>Unsafe.</b> One tab overwrites the other’s notes'],
          ['Companion, or other people', '<b>None</b>'],
        ],
      ),
    },
  ],
};
