// The vision, at /vision/: what Phylomorph is for and the shape every version should come closer to. Written for two
// readers, its author and a language model about to work on it. meta/principles.md says how to decide; this says what
// is being made. The sketches show the kind of language wanted: their spelling is not decided.
import fs from 'node:fs';
import { arr, box, fig, svg, table, txt, ul } from './lib.ts';
import { searchTheDesign, shell } from './shore.ts';

const shape = svg(
  900,
  372,
  'You, a script and a language model all speak one language to one scene. The scene is worked out, as it is asked for, into the field you experience. Where your attention goes, and what went wrong, come back to the speakers.',
  box(10, 40, 210, 70, 'You', 'look, touch, speak') +
    box(10, 136, 210, 70, 'A script', 'acts as time passes') +
    box(10, 232, 210, 70, 'A language model', 'a voice in the mind') +
    arr('M220 75 344 140') +
    arr('M220 171H344') +
    arr('M220 267 344 202') +
    txt(236, 60, 'one language', 'style="font-size:14px"') +
    box(350, 116, 200, 110, 'The scene', 'a world, a mind,|and attention', 'good') +
    arr('M550 171H680', 'worked out only', 615, 140) +
    txt(615, 158, 'as it’s asked for', 'text-anchor="middle" style="font-size:14px"') +
    box(686, 116, 204, 110, 'The field', 'what you see, hear|and feel around you') +
    arr('M788 226V340H115V308', 'what is here, where your attention went, and what didn’t work', 452, 330),
);

const sections: [id: string, title: string, body: string][] = [
  [
    'field',
    '1. One field around a still eye',
    '<p>A moment of experience is a composition. Some of it comes from the world: mountains, water, light, sound. Some comes from the mind: images, words, voices, a bell, a pulse in the hand. <b>Attention</b> decides what is in focus and how it is framed. The scene describes all three, so the world is only one part of a scene.</p>' +
      ul([
        '<b>The eye never moves.</b> You turn, and you zoom. The picture is the inside of a sphere, and nothing has to be a 3D mesh. Shadows, reflections, haze and what hides what still have to be right.',
        '<b>Nature comes first,</b> because we are made for it and it keeps us in the immediate. When nature is convincing, a river running uphill or a black sun that still gives light feels like a dream and not a mistake.',
        '<b>A thought is anything that arises:</b> a sentence, a face, a sound, a warning. Three settings tell one from another. <i>Where it belongs:</i> to the world, like a memory on a mountain that leaves as you turn away; to your body, like your hands; or to your gaze, wherever you look. <i>How strongly it draws you:</i> from a glimmer at the edge to words in the centre. <i>How it ends:</i> by itself, when you dismiss it, or when whatever put it there stops.',
        '<b>Attention is shared.</b> The mind can draw it, by placing a thought or by turning and zooming the view. You can always turn away. It may draw you, but never hold you.',
        '<b>Controls belong to the scene too.</b> Some are objects in the world, like a menu made of leaves. Some are ordinary HTML, like a drawer, because that is better for reading and typing. One scene has a compass and another has nothing at all.',
      ]),
  ],
  [
    'language',
    '2. One language, all the way down',
    `<p>You take archetypes from a library, place them, and change only what you care about. The rest works itself out the way things normally do.</p>
<pre tabindex="0"><code>scene {
  seed = 7
  part river = river { from = @NE/4km  to = @SW/300m }
  part rough = turbulence { in = river  at = @N/60m }
  part flowers = wildflowers { where = @W/5m..40m }
  part sun = sun { colour = black }  // and it still gives light
  part memory = thought { about = river  text = "we swam here" }
}</code></pre>
<p>The birch in the library is written in that same language. So a language model can open one up, change it, or make a kind of thing that never existed, and the kernel doesn’t change:</p>
<pre tabindex="0"><code>let ghostBirch = birch { leaves = none  glow = 0.4 * breath }</code></pre>` +
      ul([
        '<b>Tiny and regular.</b> A few general forms that combine freely, and no special cases.',
        '<b>Written mostly by language models.</b> It must be easy for one to understand and to write. People need not write it, but it should read well enough to be reflected back to them.',
        '<b>Behaviour is said in it too:</b> what a thing does when touched, and what changes with the breath, the wind or the hour.',
        '<b>A seed controls everything.</b> The same seed gives the same scene.',
        '<b>The kernel is as small as possible.</b> At the bottom, a few primitives may be written in whatever is fastest. Each says what it depends on, because the compiler can’t see inside it.',
      ]) +
      '<p class="small">The sketches show the kind of language wanted. Their exact words are not decided.</p>',
  ],
  [
    'conversation',
    '3. One conversation',
    '<p>You, a script and a language model all act on the same scene, in the same language. The model is one of the voices in your head: the subconscious, the conscience, something you are channelling, a hallucination. It is also the engine of the dream, because a scene is another form of expression, like words. The language lets it do anything. Its prompt sets the limits.</p>' +
      ul([
        '<b>It is aware.</b> It is told what is here, what is in view, what you did and where your attention went. Staying with a thought or turning away from it is already an answer.',
        '<b>It speaks in changes.</b> It says what is different, and never describes the whole world again to make it rain.',
        '<b>The model is the user of the language, so errors go to the model.</b> An error says what is wrong, what was expected and what to write instead, and the model corrects itself on its next turn. What worked, but not as meant, is reported too: the flowers are behind the hill.',
        '<b>Your experience carries on meanwhile.</b> If the model can’t do something, it tells you plainly. If the model itself can’t be reached, the library tells you. Nothing fails silently.',
        '<b>A change may take a moment.</b> It can be compiled before it appears. The picture never stutters while it is.',
      ]) +
      `<pre tabindex="0"><code>model: part brook = brook { from = @E/200m }
library: there is no "brook". The nearest is "creek".
Write: part brook = creek { from = @E/200m }</code></pre>`,
  ],
  [
    'work',
    '4. Almost no work',
    '<p>It should be fluid and unbelievably beautiful, as photorealistic or as dreamlike as you like, while using almost no processor, memory or network. The way there is to avoid work, and never to lower the quality.</p>' +
      ul([
        '<b>The scene and the picture are separate.</b> The scene is a set of functions. The picture asks them questions, and nothing is worked out until something visible needs the answer.',
        '<b>Each thing is worked out only as often as what it depends on changes.</b> A mountain’s shape once, its light when the sun moves, the grass when the wind blows.',
        '<b>What is already known is folded in ahead of time.</b> The place, the seed and the still eye are known, so most of each function is gone before anything is drawn.',
        '<b>Caching is the last resort.</b>',
        '<b>When nothing changes, nothing runs.</b>',
      ]),
  ],
  [
    'together',
    'Why this is one idea',
    `<p>Each part makes the others possible. The still eye makes the picture simple enough to work out on demand. A tiny, regular language lets the compiler see through everything and remove the work. The same regularity lets a language model write it correctly, and lets an error say exactly what is wrong. One shared scene is what lets you, a script and a model answer each other.</p>
<p>A special case damages all of it at once: one more thing for the model to learn, for the compiler to be blind to, and for the kernel to carry.</p>`,
  ],
  [
    'closer',
    'Is this version closer?',
    '<p>Ask these of every version. It is closer when at least one answer gets better and none gets worse.</p>' +
      table(
        ['Question', 'How to find out'],
        [
          [
            '<b>Can a model say it?</b>',
            'Give a model the language and a wish in plain words. Count the words it writes, and the turns it needs to get it right from the errors alone.',
          ],
          [
            '<b>Can it make something new?</b>',
            'Ask for a thing the library doesn’t have. It should appear without any change to the kernel.',
          ],
          [
            '<b>Does it look right without details?</b>',
            'Place a few archetypes and say nothing else. Look at it on a phone, still and moving.',
          ],
          [
            '<b>Is any work wasted?</b>',
            'Hold everything still: the work should fall to nothing. Then change one thing: only what depends on it should be worked out again.',
          ],
          [
            '<b>Did the kernel shrink?</b>',
            'Count its forms and primitives. If it grew, say why nothing smaller would do.',
          ],
          [
            '<b>Does it feel like a mind?</b>',
            'World, thoughts and attention should read as one experience, and not as a landscape with captions.',
          ],
        ],
      ) +
      '<h3 id="astray">Signs of going astray</h3>' +
      ul([
        'Making the picture better in a way the language can’t say.',
        'Teaching the kernel about one kind of thing, such as a birch.',
        'Adding a cache, or lowering the quality, to hide work that needn’t be done.',
        'A feature that works for one kind of thing only.',
        'A setting that is accepted and then ignored.',
      ]),
  ],
  [
    'open',
    'What is still open',
    '<p>These are for experiments to answer. Don’t settle them by assumption.</p>' +
      ul([
        'What thoughts look like over the world. Quotes laid over a simple scene, as in Bell &amp; Silence, were all right. This should be much better.',
        'How strongly the mind may pull at your attention, and when.',
        'Which controls are objects in the world and which are HTML, and which scenes have a compass or a messages panel.',
        'What a whole minute of this is like.',
        'Whether to keep growing Arising, the current version, or start again from what it taught.',
      ]),
  ],
  [
    'today',
    'Where it stands, 24 December 2026',
    `<p><a href="../arising/?eye">Arising</a> shows that the picture is possible: a living landscape around a still eye, in a browser, on a phone. Its sky and light are already worked out on demand. Of 5,379 calculations, 2,646 are never needed and only 9 are repeated for the wind.</p>
<p>The rest of the vision is not there yet. Most plants, water, clouds and rocks are shaders written by hand, which the compiler can’t see through. The scene is compiled before the page opens, so neither a person nor a model can change it in the language while it runs. No language model has used the language in a running scene, and some settings are accepted and ignored.</p>`,
  ],
  [
    'added',
    'What Claude added',
    '<p>This page was drawn out of a long conversation between Phylomorph’s author and Claude. Most of it is the author’s. These parts are Claude’s suggestions, to keep or strike:</p>' +
      ul([
        'Body and gaze as two separate places for a thought to belong.',
        '“It may draw you, but never hold you”, and attention as an answer the model hears.',
        'Telling the model about things that worked but not as meant, and the library speaking when the model can’t.',
        'Each primitive saying what it depends on.',
        'The questions and warning signs under “Is this version closer?”.',
      ]),
  ],
];

/** room under a sample before a list, and on a phone the samples wrap, so no line is cut off */
const CODE =
  'pre+ul{margin-top:1em}ul+pre{margin-top:1.2em}@media(max-width:760px){pre{white-space:pre-wrap;font-size:13px;padding:14px}}';

/** the page, for docs/phylomorph/vision/index.html */
export const vision = () =>
  shell({
    title: 'The vision · Phylomorph',
    description:
      'What Phylomorph is for: one tiny language in which a person, a script or a language model describes a moment of subjective experience, drawn beautifully for almost no work.',
    head: '<meta property="og:title" content="Phylomorph: the vision"><meta property="og:image" content="https://phylomorph.healtoletgo.com/img/dusk.jpg"><link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    nav: `<span class="label">The vision</span><ul>${sections.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li><li><a href="../design/">Read the design</a></li></ul>`,
    main: `<article class="doc">
<div class="head"><h1>The vision</h1></div>
<p class="lead">Phylomorph is a library for making interfaces that feel like being someone: a point of view in which a world, thoughts and sensations arise. A person, a script or a language model describes it in one tiny language, and it is drawn beautifully for almost no work.</p>
<p>It comes down to four ideas that depend on each other: <a href="#field">one field</a>, <a href="#language">one language</a>, <a href="#conversation">one conversation</a>, and <a href="#work">almost no work</a>.</p>
${fig(shape, 'Everyone speaks to one scene. The scene becomes what you experience, and what happens there comes back to whoever is speaking.')}
${sections.map(([id, t, body]) => `<section class="part"><h2 id="${id}">${t}</h2>${body}</section>`).join('\n')}
</article>`,
    style: fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') + CODE,
    script: searchTheDesign('../design/'),
  });
