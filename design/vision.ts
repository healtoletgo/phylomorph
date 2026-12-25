// The vision, at /vision/: what Phylomorph is for and the shape every version should come closer to. The core is six
// ideas and a word to whoever builds it; keep it short, and put detail in the sections after it. Written for two
// readers, its author and a coding agent about to work on it. meta/principles.md says how to decide; this says what
// is being made. The sketches use today's language where it has the word; what they add is named under them.
//
// Language check. Words: new in the sketches, and named under them, are thought, about, glow, breath, black and
// randomSeed. Becoming is the running language's word, for what the design document calls a transition. A score is what
// is written and a process is one being played, so there is no script (processes.md). It is a random seed, never a
// number or a bare seed (Shawn, 2026-12-25). "Field" stays an expression of place, "form" anything that can appear,
// "view" where you face, "the model" the design's concepts, and the AI is an agent. The rows under "To choose" wait on
// Shawn.
import fs from 'node:fs';
import { arr, box, fig, svg, table, txt, ul } from './lib.ts';
import { WORDS } from './meta.ts';
import { searchTheDesign, shell } from './shore.ts';

const shape = svg(
  900,
  372,
  'You, a score being played, and an agent all speak one language to one scene. The scene is worked out, as it is asked for, into what you experience. Where your attention goes, and what went wrong, come back to the speakers.',
  box(10, 40, 210, 70, 'You', 'look, touch, speak') +
    box(10, 136, 210, 70, 'A process', 'a score being played') +
    box(10, 232, 210, 70, 'An agent', 'a voice in the mind') +
    arr('M220 75 344 140') +
    arr('M220 171H344') +
    arr('M220 267 344 202') +
    txt(236, 60, 'one language', 'style="font-size:14px"') +
    box(350, 116, 200, 110, 'The scene', 'forms of world and mind,|and how they relate', 'good') +
    arr('M550 171H680', 'worked out only', 615, 140) +
    txt(615, 158, 'as it’s asked for', 'text-anchor="middle" style="font-size:14px"') +
    box(686, 116, 204, 110, 'The experience', 'what you see, hear|and feel around you') +
    arr('M788 226V340H115V308', 'what is here, where your attention went, and what didn’t work', 452, 330),
);

/** a word's meaning from the design's own list (meta.ts), so a definition is written once */
const meaning = (term: string) => {
  const w = WORDS.find((x) => x.term === term);
  if (!w)
    throw new Error(`design/vision.ts: the glossary takes "${term}" from WORDS in design/meta.ts, and it isn't there`);
  return w.meaning;
};
const words = (rows: string[][]) => table(['Word', 'What it means here', 'Alternatives'], rows);

type Section = [id: string, title: string, body: string];

/** the vision itself, short enough to read in a minute; everything after it is detail (Shawn, 2026-12-25) */
const core: Section[] = [
  [
    'ideas',
    'Six ideas, each taken as far as it will go',
    `<p><b><a href="#experience">1. You are the still point.</a></b> Everything appears around one Eye that never moves. You turn and look closer, but never travel. Mountains, your hands, a voice, a memory and a menu all arise in one space. It is a mind with a world in it.</p>
<p><b><a href="#conversation">2. Other voices share it with you.</a></b> Agents live here too, as parts of your mind or as beings that speak through you. They notice what you attend to, and can answer with a word, a storm or a whole new world. You always have the last word. What you make together can last, and you can come back to it.</p>
<p><b><a href="#becoming">3. Anything can become anything.</a></b> Everything that appears is a form, and forms arise, transform and dissolve. The sun can become a sentence. A thought can take root and flower. Nothing just fades out while something else fades in: one thing truly becomes the other.</p>
<p><b><a href="#rest">4. Say only what matters, and the rest works itself out.</a></b> Ask for a birch by the river and you get a breathtaking one: its lean, its roots in the bank, the light through its leaves. Whatever you say holds absolutely, and everything else settles around it, the way nature would. So make the river run uphill, or the sun black and still shining. Because the rest is right, it feels like a dream and not a mistake.</p>
<p><b><a href="#language">5. One tiny language says everything.</a></b> How things look, how they relate, what they do and what happens over time. A handful of building blocks combine without limit and without a single special case. The birch is written in it too, so you can open it, change it, or make something nobody has ever seen. <b>The least said, for the most experienced.</b></p>
<p><b><a href="#work">6. Almost no work shows it.</a></b> Opening, turning and touching are instant, while the processor, graphics chip, memory and network sit nearly idle. Work is done once, ahead of time, or never. When nothing changes, nothing runs. Beauty is never lowered to save work. <b>The least done, for the most beauty.</b></p>
<p><b><a href="#together">They are one idea.</a></b> The still Eye and the tiny language are what make the work avoidable, and the language is what lets an agent dream with you. One special case weakens all six.</p>`,
  ],
  [
    'free',
    'To whoever builds it',
    '<p><b>The six ideas are fixed. How you reach them is wide open, so go nuts.</b> The constraints are there to make you free. Be radical: aim for a hundred times less work, not ten percent.</p>' +
      '<p><b>You have unfair advantages. Exploit them ruthlessly:</b></p>' +
      ul([
        '<b>The Eye never moves.</b> Nearly every graphics engine is built for a camera that does.',
        '<b>Chance is fixed.</b> One random seed decides it all, so it can be known ahead.',
        '<b>An edit can take a moment.</b> Seconds of compiling can buy instant everything after.',
        '<b>The language hides nothing.</b> The compiler can see through all of it.',
        '<b>You stand on the shoulders of giants.</b> Centuries of ideas, from every field people have ever cared about, are within your reach. Mathematics, painting, compilers, biology, the science of perception, stage magic. Go and look. The connection nobody has made yet may be the one.',
      ]) +
      '<p><b>Try things that probably won’t work.</b> Try them small and fast, measure honestly, keep what’s astonishing, and say what failed. A failed wild idea is worth more here than a safe, ordinary one.</p>' +
      '<p><b>A version is closer when more can be experienced, with less said, less built and less done.</b></p>' +
      '<p class="small">That is the whole vision, written above all for the coding agents that build it. The rest of the page is its detail: each idea in full, how to test a version, what is still open, and where it stands today.</p>',
  ],
];

const detail: Section[] = [
  [
    'experience',
    '1. You are the still point',
    `<p>Phylomorph is a library for making interfaces that feel like being someone: a point of view in which a world, thoughts and sensations arise. If you are the still point, a mountain and a memory have the same standing. Both are simply present to you.</p>
<p>So a moment of experience is a composition. Some of it comes from the world: mountains, water, light, sound. Some comes from the mind: images, words, voices, a bell, a pulse in the hand. <b>Attention</b> decides what is in focus and how it is framed. A scene describes what may arise from both and what may draw your attention, so the world is only one part of a scene.</p>
<p><b>The Eye never moves.</b> You turn, and you zoom. The picture is the inside of a sphere, and nothing has to be a 3D mesh. Shadows, reflections, haze and what hides what still have to be right.</p>
<p><b>A thought is a form that comes to mind:</b> a sentence, a face, a sound, a warning. Three settings tell one from another:</p>` +
      table(
        ['Setting', 'What it can be'],
        [
          [
            '<b>Where it belongs</b>',
            'To the world, like a memory on a mountain that leaves as you turn away. To your body, like your hands. Or to your view, wherever you turn.',
          ],
          ['<b>How strongly it draws you</b>', 'From a glimmer at the edge to words in the centre.'],
          ['<b>How it ends</b>', 'By itself, when you dismiss it, or when whatever put it there stops.'],
        ],
      ) +
      '<p><b>Controls belong to the scene too.</b> Some are forms in the world, like a menu made of leaves. Some are ordinary HTML, like a drawer, because that is better for reading and typing. One scene has Orient, the instrument for turning and choosing the hour, and another has nothing at all.</p>',
  ],
  [
    'conversation',
    '2. Other voices share it with you',
    `<p>You are not alone in here. An agent is an AI that acts inside the experience, as one of the voices in your head. It may be your subconscious, your conscience or a hallucination. Or it may be an entity you are channelling: a spiritual, mystical, alien or supernatural being that is not you, and speaks through you.</p>
<p>It is also the engine of the dream. A scene is another way of saying something, like words, so an agent can answer you with either. The language lets it do anything. Its prompt sets the limits.</p>
<p><b>It notices.</b> It is told what is here, what is in view, what you did and where your attention went. Staying with a thought or turning away from it is already an answer. It is also told what worked but not as meant: the flowers are behind the hill.</p>
<p><b>It answers with changes.</b> It says what is different, and never describes the whole world again to make it rain. A change may take a moment, because it is <a href="#work">compiled</a> before it appears, but the picture never stutters while it is.</p>
<p><b>You share control of attention, and you have the last word.</b> You turn, zoom, select and dismiss. The agent works behind the scenes: it places thoughts, makes them stronger or fainter, and turns or zooms the view to frame something. Either can act at any time. When both do, you win: the moment you move, its movement stops.</p>
<h3 id="agents">Conversations, agents and scenes</h3>
<p>You, a process and an agent all act on the same scene, in the same language. Everything you say and do there is one conversation, in the ordinary sense too. The scene, its state and what changes in it are part of it, and everyone present shares it.</p>
<p>Conversations and scenes are not tied to each other. You may go to your favourite estuary every day, and have many conversations there. One conversation may also move from scene to scene without ending. Past conversations are kept and new ones begun, as in a chatbot.</p>
<p>There can be several agents, and one can start others to work on something by themselves. That makes Phylomorph in effect a new kind of agent harness, though we don’t call it that.</p>
<h3 id="coming-back">What lasts, and coming back to it</h3>
<p>Some changes last and some pass, probably depending on the kind of thing. A mountain turned blue probably stays blue. A sun turned black probably stays black, and is there when you come back, unless you said “until tomorrow morning”.</p>
<p>So when you change the estuary, do you still have the old one? Sometimes yes, and sometimes no. This is a direction, and not worked out yet:</p>` +
      ul([
        '<b>You can save the scene you have now as a new one.</b> “I love this. I want to come back here.” This is the more common act, and the critical one: you keep that one, and go on changing things.',
        '<b>The latest version is always there.</b> You don’t have to do anything to come back to it.',
        '<b>You can look back through the changes,</b> see what each one was before, and probably return to any earlier version. It is a lasting kind of undo.',
        '<b>Some uses won’t want this.</b> One may be a simple meditation in a fixed scene, without all this power. Another may be an immersive world where you can do whatever you want.',
      ]) +
      `<h3 id="talking">Where the conversation appears</h3>
<p>Usually it appears <b>in the experience itself</b>: words and other thoughts come and go before you. How they are laid out and what they look like is still an open experiment.</p>
<p>It can also be read <b>in a panel</b>, as an ordinary conversation: a list of what has happened. What Arising calls the Consciousness button is really the button for this. The list is made to be useful, and is not a log of dated events. It shows what is interesting, and leaves out the rest unless you look for it. You can go into an entry, to see the thought or the thing it is about.</p>
<p>A process that is still running is an entry too. In the estuary, someone is doing yoga. That should be a score, already being played when the scene opens, and so an entry in the conversation.</p>
<p>The finer points of the list:</p>` +
      ul([
        'Each entry is drawn as what it is, and not only as text: with colour, font, layout, an icon or a small vector drawing, and a little picture where that is cheap enough.',
        'The same thing happening again and again is one entry.',
        'A running process has no date, because it is still going on, so it stands at the end. It may be on the screen as well, as recent entries may.',
        'Dates stay in the background. They are seldom what you want to know.',
      ]),
  ],
  [
    'becoming',
    '3. Anything can become anything',
    `<p>In a dream a thing can turn into another, and nobody is surprised. So everything that appears can become something else: bodies and their parts, plants, land, water and air, the sun, moon and stars, words, and the controls themselves. A thought is a form just as a mountain is, so a mountain becoming a word is no special case.</p>
<p><b>One thing becomes the other.</b> You can follow it all the way through. Two finished pictures never fade into each other.</p>
<p><b>It can cross from the world into the mind.</b> The sun, as far away as anything can be, becomes a sentence right in front of you, and can keep its direction and its size. It doesn’t fly at you. Only what it is, and how near it feels, have changed. And a thought can go the other way, and stand in the meadow as a flower.</p>
<p><b>How it happens is where the beauty is.</b> It may scatter and gather, flow and part like mercury, bend its outline, or grow out of the old thing. Or nothing moves, and the ridge had been handwriting all along. Ink is one of these ways, and one look a thing can have. Things aren’t made of it.</p>` +
      ul([
        '<b>Nothing has to add up.</b> A sentence can become a thousand birds.',
        '<b>Most change is simpler.</b> A mountain that grows, or an oak that ages, is the same form with different values, and needs nothing special.',
        '<b>It costs nothing until it happens.</b> A mountain isn’t built out of pieces in case it may one day be a word.',
      ]) +
      '<p>The design document <a href="../design/#transform">works this out further</a>, and suggests four more rules. The two ends are exact: a mountain at the start, and at the end a word sharp enough to read. It can be stopped, saved, played backwards or left halfway for good. Both ends stay alive, so if the sun sets halfway, the part that is still mountain turns pink. And what has become something else is gone from where it was, with its shadow and its reflection.</p>',
  ],
  [
    'rest',
    '4. Say only what matters, and the rest works itself out',
    `<p>You say what you need, and the details are worked out around it. This goes deeper than nature being the default. Nature is where the details usually come from. What you said is what they must fit.</p>
<p><b>What you say always holds.</b> It is a constraint, and nothing overrides it, even where nature would disagree.</p>
<p><b>What you don’t say is never blank or arbitrary.</b> It follows from what is around it, as nature would have it. You take archetypes from a library, place them and change only what you care about. The archetype, the place, the neighbours and the light settle everything else.</p>
<p><b>So an ordinary scene and an impossible one are made the same way.</b> They differ only in what you chose to say:</p>` +
      table(
        ['You say', 'What is worked out around it'],
        [
          [
            'A birch by the river',
            'It leans out to the light over the water. Its roots hold the bank. The grass is shorter in its shade, and the water carries its reflection.',
          ],
          [
            'The river runs uphill',
            'It does. It still keeps to its bed, breaks white over the rocks and shines under the sky, and the birch still leans over it.',
          ],
          [
            'The sun is black',
            'It is, and it still gives light. The shadows fall away from it, and the evening still turns gold.',
          ],
        ],
      ) +
      `<p><b>Nature comes first</b> in filling things in, because we are made for it and it keeps us in the immediate. The strange feels like a dream only when the nature around it is convincing.</p>
<p><b>What was worked out is still yours.</b> You can change any detail, replace it, leave it out, or freeze it so that it stays as it is. Then it is simply one more thing you said, and the rest settles around that too.</p>
<p>And if two things you said can’t both hold, you are told. One of them is never quietly dropped.</p>`,
  ],
  [
    'language',
    '5. One tiny language says everything',
    `<p>If you need to say only what matters, a scene is a few lines. Some of them might be:</p>
<pre tabindex="0"><code>randomSeed = 7
part river = river { course = course([@NE/4km, @N/60m, @SW/300m]) }
part rough = whitewater { from = @N/60m; to = @N/52m; width = 1m }
part meadow = grass { where = disc(@W/20m, 15m); flowers = [poppy, cornflower] }
part sun = sun { matter = black }  // and it still gives light
part memory = thought { about = river; text = "we swam here" }</code></pre>
<p><b>It is the same language all the way down.</b> The birch in the library is a few lines of it. So an agent can open one up, change it, or make a kind of thing that never existed, and the kernel doesn’t change:</p>
<pre tabindex="0"><code>let ghostBirch = paperBirch { height = 30m; crownWidth = 9m; crownBase = 8m; glow = 0.4 * breath }</code></pre>
<p><b>It is tiny and regular.</b> Two building blocks, expression and object, combine freely, with no special cases. At the bottom, a few primitives may be written in whatever is fastest. Each says what it depends on, because the compiler can’t see inside it. All of that is the kernel, and it is as small as possible.</p>
<p><b>It says what things do as well as what they are:</b> what happens when one is touched, and what changes with the breath, the wind or the hour. A <i>score</i> says what happens over time, and a <i>process</i> is a score being played.</p>
<p><b>It is written mostly by agents,</b> so it must be easy for one to understand and to write. An advanced user can write it too. The text may have some numbers in it, because people have a better way to read a scene: its structure, below.</p>
<p><b>One random seed controls everything.</b> The same random seed gives the same scene.</p>` +
      '<p class="small">The sketches use today’s language where it has the words. A matter for the sun, the name <code>black</code>, <code>thought</code>, <code>glow</code>, <code>breath</code> and one random seed for the whole scene are not in it yet, and their spelling is not decided.</p>' +
      `<h3 id="structure">You can see what a scene is made of</h3>
<p>The language is for writing a scene, and the structure is for seeing into one. The picture shows how a scene looks. Its structure shows what it is made of: every form, the parts inside it, and how the forms relate, like the object breakdown in a graphics program. You open it from the menu, in a panel beside the picture.</p>` +
      ul([
        '<b>Each lights up the other.</b> Select a river in the panel and the river lights up in the world. Select it in the world and it lights up in the panel. If the panel is closed, it is at that form when you open it.',
        '<b>You explore by going in.</b> From the scene to a meadow, to the poppies in it. A meadow is one form, and not a million blades.',
        '<b>You can follow relationships.</b> From a thought to the river it is about, from the grass to the shade that shortens it, or from a birch to the archetype it was copied from.',
        '<b>You edit in place.</b> A form’s own values are there to change, and the picture follows. Before you change an archetype, you see what else will change. This replaces a menu of unrelated sliders and lists.',
        '<b>It is worked out from the scene.</b> The picture, the structure and the text show one description, so a new kind of form appears in the panel without anyone building controls for it.',
      ]) +
      `<h3 id="errors">Errors go up the stack</h3>
<p>You, an agent and the panel all speak the language, so any of them can get it wrong. There is one rule for every error, and the agent is not a special case. All the software here runs in a stack of calls, on the main thread or on a worker thread. An error goes up that stack. Each piece of software it reaches can do one of three things:</p>` +
      ul([
        '<b>Add to it.</b> Whatever is higher up knows more about what was being attempted, so it wraps the error with that context.',
        '<b>Try again,</b> having changed something, so that the error no longer matters.',
        '<b>Let it go on up.</b>',
      ]) +
      '<p>What nobody puts right reaches the top, and at the top is you. The code that draws, the structure panel, the code that manages attention and an agent are all software on that stack. So who sees an error first depends only on who asked:</p>' +
      table(
        ['Who asked', 'Who gets the error'],
        [
          ['You write a line in the language, as an advanced user might', 'You do, as in any program'],
          ['You make a change in the structure panel that the panel should have prevented, but didn’t', 'You do'],
          [
            'An agent writes a line',
            'The agent does, because it is on the stack below you. It tries again, or the error goes on up to you with what it was trying to do',
          ],
        ],
      ) +
      `<p>An error says what is wrong, what was expected and what to write instead, in words that serve a person and an agent equally. Nothing is dropped on the way: an error that was put right is still kept in the conversation, for anyone who looks. Meanwhile the last good picture stays.</p>
<pre tabindex="0"><code>part stream = creek { from = @E/200m }

There is no "creek". The nearest is "river".
Write: part stream = river { course = course([@E/200m, @S/90m]); width = 1m }</code></pre>
<p class="small">That is the answer wanted. Today’s is: “creek” is not defined here. Did you mean “crest”?</p>`,
  ],
  [
    'work',
    '6. Almost no work shows it',
    '<p>Everything above leads here. The Eye is still, the random seed is fixed and the language hides nothing, so nearly all the work can be known ahead. It should be fluid and unbelievably beautiful, as photorealistic or as dreamlike as you like, while the machine has next to nothing to do. The way there is to avoid work, and never to lower the quality.</p>' +
      '<p>Most of the work is done once, when the scene is edited. The result is kept as a <b>compiled scene</b>, beside the scene itself, and everything after that uses it:</p>' +
      table(
        ['When', 'What happens', 'How long it takes'],
        [
          [
            '<b>An edit,</b> by you or an agent',
            'The change is compiled: whatever can be worked out ahead of time is worked out now, and kept.',
            'Quick enough to feel interactive. You are changing a world, and magic takes a moment. Seconds are fine, and a big change may take longer.',
          ],
          [
            '<b>Opening a scene</b>',
            'The compiled scene is loaded. The language isn’t read and worked out again.',
            'Instant',
          ],
          [
            '<b>Being in it:</b> turning, touching, things moving',
            'Only what couldn’t be known ahead is worked out: where you face, the hour, the wind, your breath, a touch.',
            'Instant, with next to nothing for the processor and graphics chip to do',
          ],
        ],
      ) +
      '<p>These hold however it is built, as firmly as the six ideas:</p>' +
      ul([
        '<b>The scene and the picture are separate.</b> The scene says what is there. It doesn’t have to match anything a 3D engine would hold.',
        '<b>The compiled scene is made from the scene, never edited itself.</b> It can always be made again.',
        '<b>When nothing changes, nothing runs.</b>',
        '<b>Caching while the scene runs is the last resort.</b>',
        '<b>A person, a process and an agent can all read and change the scene.</b>',
        '<b>The same random seed gives the same result.</b>',
        '<b>Errors go up the stack.</b>',
      ]) +
      '<h3 id="tools">Tools, not instructions</h3>' +
      '<p>A few seconds of compiling at every edit is a gift, and this page doesn’t say how to spend it. Where it names a technique, that is an example. These are tools within reach. Use them, combine them, or find something better: finding the technique is your part of the work, so don’t wait to be told how.</p>' +
      ul([
        '<b>Work out early what is already known.</b> The place, the random seed and the fixed Eye are known, so most of each function can be gone before the scene is opened.',
        '<b>Work out late what may never be needed,</b> only when something visible asks, and only as often as what it depends on changes.',
        '<b>Compile only what an edit affects,</b> while the scene you are in carries on.',
        '<b>Compile to something smaller, and not to finished results.</b> Keep the simplified functions that make the leaves, and not all the leaves. This needs plants written in the language, so that the compiler can see inside them.',
        '<b>Draw everything with a few general graphics programs,</b> so that a new scene or an edit seldom has to wait for the browser to build one. That is the small kernel again.',
      ]) +
      '<p>Some of these pull against each other. A program made for one scene draws faster, and a general one opens faster. Finding what gives both is the interesting part.</p>' +
      '<h3 id="looking">Places to start looking</h3>' +
      '<p>Read the research, including from fields that seem unrelated. This is not a list to follow: partial evaluation and program specialisation; incremental computation; how databases plan queries; compilers that search for the cheapest equal program; simplifying a shape’s formula for each part of the screen; light fields and other ways to draw from pictures; what the eye fails to notice; and the demoscene, which fits whole worlds into a few kilobytes.</p>' +
      '<p><b>Don’t do the usual thing because it is usual.</b> An Eye that never moves should change nearly everything. But what people touch and read is familiar by default, and unusual only where that is better.</p>',
  ],
  [
    'together',
    'Why they are one idea',
    `<p>Each part makes the others possible. The fixed Eye means that much of the work can be done ahead of time, and the rest on demand. A tiny, regular language lets the compiler see through everything and remove the work. The same regularity lets an agent write it correctly, and lets an error say exactly what is wrong. One shared scene is what lets you, a process and an agent answer each other.</p>
<p>A special case damages all of it at once: one more thing for the agent to learn, for the compiler to be blind to, and for the kernel to carry.</p>`,
  ],
];

/** how to test it, what is open, where it stands, its words, and what is Claude's */
const beside: Section[] = [
  [
    'closer',
    'Is this version closer?',
    '<p>A version is closer when more can be experienced, with less said, less built and less done. These questions find out. A version worth keeping makes at least one answer better and none worse. An experiment may make any of them worse while you find out.</p>' +
      table(
        ['Question', 'How to find out'],
        [
          [
            '<b>Can an agent say it?</b>',
            'Give one the language and a wish in plain words. Count the words it writes, and the tries it needs to get it right from the errors alone.',
          ],
          [
            '<b>Can it make something new?</b>',
            'Ask for a thing the library doesn’t have. It should appear without any change to the kernel.',
          ],
          [
            '<b>Can you see what it is made of?</b>',
            'Pick anything in the picture. Its place in the structure, its values and its relationships should be there to follow and change. Then go the other way.',
          ],
          [
            '<b>Does it look right without details?</b>',
            'Place a few archetypes and say nothing else. Look at it on a phone, still and moving.',
          ],
          [
            '<b>Is it instant?</b>',
            'Open a scene, turn, touch something, play a score. None of them should make you wait. Then time an edit: it should feel interactive.',
          ],
          [
            '<b>Is any work wasted?</b>',
            'Hold everything still: the work should fall to nothing. Then change one thing: only what depends on it should be worked out again.',
          ],
          [
            '<b>Did the kernel shrink?</b>',
            'Count its building blocks and primitives. If it grew, say why nothing smaller would do.',
          ],
          [
            '<b>Can anything become anything?</b>',
            'Pick two forms that nobody has paired before, and have one become the other. It should need no code for that pair, and you should be able to follow it all the way.',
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
        'How far the agent may go in moving your attention, and when.',
        'Which controls are forms in the world and which are HTML, and which scenes have Orient or the conversation panel. And whether an HTML control can become something else.',
        'What a whole minute of this is like.',
        'Whether one thing becoming another looks like a dream or like a special effect, and how something is held halfway between the world and your view.',
        'What is interesting enough for the conversation to show, whether that needs an ordinary filter, and how each sort of entry is drawn.',
        'How opening can be instant when some results take longer to download than to work out, and the browser has to build the graphics chip’s programs itself. Sent whole, the leaves alone were over 18 MB. Two of the <a href="#tools">tools</a> are ideas for this, not yet tried: compiling to something smaller, and a few general graphics programs.',
        'Which kinds of change pass by themselves, and which last.',
        'How saving, undo and the history of changes fit together. One idea: the history is what the conversations changed, seen from the scene’s side, so there is no second log. Going back is one more change, so nothing is lost by it. And perhaps the app’s maker sets what a person may change.',
        'How several agents share your attention.',
        '<b>Other people, some day.</b> Not something to build now. An agent is in a sense part of you, but another person is another consciousness. Each has their own subjective reality, with one main person whose point of view it is, and they can communicate. You might visit someone’s world: its forms are there for you to see, but from your own point of view, and perhaps drawn quite differently. Changing it in ways they can’t see is probably too confusing to be worth it. One idea for how: a visit is a living copy of their scene, with your differences on top, and without their thoughts unless they share them. Until then, don’t build in the assumption that there is only ever one Eye.',
        'How the structure is best drawn: a tree with links across it, a graph, or both.',
        'Where earlier pages say otherwise, and nobody has chosen yet. They say the view never moves uninvited, the centre is kept clear, an agent is a companion whose words are always marked as its own, and it sees only what it is given. They also turn down a Save button, since work is saved by itself.',
        'Whether to keep growing Arising, the current version, or start again from what it taught.',
      ]),
  ],
  [
    'today',
    'Where it stands, 25 December 2026',
    `<p><a href="../arising/?eye">Arising</a> shows that the picture is possible: a living landscape around a fixed Eye, in a browser, on a phone. Its sky and light are already worked out on demand. Of 5,379 calculations, 2,646 are never needed and only 9 are repeated for the wind.</p>
<p>One thing can already become another, a little. The Sun, the Moon or a person can give themselves up as drops, which gather as stars, flowers or someone else. Drops can also grow among the flowers or from words, and gather as a ring, words or stars, but those flowers and words lose nothing. It happens only in seven set pairs, and each goes home again. A mountain, a tree or a river can’t do it yet.</p>
<p>The rest of the vision is not there yet. Most plants, water, clouds and rocks are shaders written by hand, which the compiler can’t see through. Only part of the scene is compiled ahead of time, and only by a developer’s build, so neither a person nor an agent can change it in the language while it runs. Each opening still builds the graphics chip’s programs, and works out the land’s heights, the rocks and every leaf. No agent has used the language in a running scene, and some settings are accepted and ignored. The conversation is mostly a log of dated events, nearly all plain text. Repeated messages are counted together and running processes stand at the end, but every selection and turn is listed. The person doing yoga goes round a list of poses of their own, and not a score, so nothing shows it as going on. The menu is mostly sliders chosen by hand. The scene can be read there as text, but not explored form by form. A tree must grow in one of four ways built into the program, so a really new one can’t be written yet.</p>`,
  ],
  [
    'words',
    'The words',
    '<p>Every word this page leans on, for review. Each should have one meaning everywhere: in the language, the code, the controls and these pages.</p>' +
      '<h3 id="words-choose">To choose</h3><p>Earlier pages disagree about these, or they are new. The word this page uses comes first.</p>' +
      words([
        [
          '<b>Archetype</b>',
          'A thing in the library that others copy and change, such as a birch.',
          '<b>Kind</b>, in the design document. <b>Prototype</b>, the programmer’s word. <i>Suggested: archetype, the word in the principles.</i>',
        ],
        [
          '<b>Primitive</b>',
          'One of the few operations at the bottom that the language can’t open up.',
          '<b>Basic operation</b>, in the design document. <i>Suggested: primitive, the ordinary word, also in the principles.</i>',
        ],
        [
          '<b>Agent</b>',
          'An AI that acts inside Phylomorph: it reads the scene, speaks the language and takes part in a conversation.',
          '<b>Language model</b>, the technology it runs on today, and easily confused with the language here. <b>Companion</b>, in earlier pages: someone beside you, whose words are marked as its own. <b>Voice</b>, <b>being</b> or <b>entity</b>, for how one appears to you. <i>Suggested: agent for what acts, voice for how it appears, and coding agent for one that builds Phylomorph.</i>',
        ],
        [
          '<b>Becoming</b>',
          'One form turning into another. A form whose own values change is only changing.',
          '<b>Transition</b>, in the design document, which also covers appearing and vanishing. <b>Morph</b>. <i>Suggested: becoming, already the running language’s word.</i>',
        ],
        [
          '<b>Experience</b>',
          'Everything that is present to you at one moment: world, thoughts, sound, touch.',
          '<b>Field</b> or <b>visual field</b>: but a field is already a value that varies over a place, such as mist. <b>Composition</b>. <i>Suggested: experience.</i>',
        ],
        [
          '<b>Scene</b>',
          'What is written: the forms, how they relate, and their state now. You can go back to it, and changes that last are still there.',
          '<b>World</b>, which is what the running language calls it. <b>Place</b>, the natural word for one you go back to, but already a value in the language, such as a point. <i>Suggested: scene for the whole, and world for one part of it.</i>',
        ],
        [
          '<b>Version</b>',
          'A scene as it was at one moment in its history.',
          '<b>Revision</b>, <b>checkpoint</b>. For one you save as a new scene: <b>variant</b> or <b>copy</b>. <i>Suggested: version for a moment in the history, and simply a new scene for one you save. Later changes to the first don’t reach it, unlike a copy of an archetype.</i> Elsewhere on this page a version is one of Phylomorph itself.',
        ],
        [
          '<b>World</b> and <b>mind</b>',
          'The two sources of what arises: what seems to be out there, and what seems to come from within.',
          '<b>Outer</b> and <b>inner</b>. <i>Suggested: keep both. Neither has a definition yet.</i>',
        ],
        [
          '<b>Attention</b>',
          'What is in focus and how it is framed. You and the agent both control it, and you have the last word.',
          'The design document uses it for the questions each pixel asks as well, which it also calls <b>queries</b>. <i>Suggested: attention for the person, query for the machine.</i>',
        ],
        [
          '<b>Of the world, body or view</b>',
          'Where a thought belongs, and so what it moves with.',
          'For view: <b>gaze</b>, <b>head-up</b>, <b>in mind</b>. <i>Suggested: view, already the word for where you face.</i>',
        ],
        [
          '<b>Draws</b> and <b>ends</b>',
          'How strongly a thought pulls at attention, and what makes it go.',
          'No settled words. <b>Strength</b>, <b>prominence</b> or <b>pull</b>; <b>ending</b>, <b>release</b> or <b>dismissal</b>. <i>Suggested: pull and ending.</i>',
        ],
        [
          '<b>The language</b>',
          'The one language everything here is written in.',
          '<b>Form</b>, the name of the one that runs today, but a form is anything that can appear. <b>Scene language</b>, in the design document, for one not built yet. <i>Suggested: call it the language, and retire Form as its name.</i>',
        ],
        [
          '<b>Building block</b>',
          'One of the two things everything in the language is made from: an expression or an object.',
          'The design document also uses it for the operations at the bottom. <i>Suggested: building block for these two, primitive for those.</i>',
        ],
        [
          '<b>Kernel</b>',
          'The building blocks, the primitives, and the small program that works them out.',
          '<b>Core</b>, <b>engine</b>, <b>evaluator</b>. The design document means only the program. <i>Suggested: kernel, with this wider meaning, since it is what must stay small.</i>',
        ],
        [
          '<b>Library</b>',
          'Two things: Phylomorph as a whole, and the archetypes that come with it.',
          'For the archetypes: <b>catalog</b> or <b>prelude</b>, both used in the code. <i>Suggested: library for Phylomorph, catalog for the archetypes.</i>',
        ],
        [
          '<b>Picture</b>',
          'What is drawn on the screen.',
          '<b>Appearance</b>, which the design document uses for how one form looks from the Eye. <b>Render</b>. <i>Suggested: picture for the whole, appearance for one form.</i>',
        ],
        [
          '<b>Control</b>',
          'Something you use to act: a menu, a drawer, a button.',
          '<b>Instrument</b>, <b>interface</b>. This page also says you and the agent share control of attention, the ordinary sense. <i>Suggested: keep both.</i>',
        ],
        [
          '<b>Orient</b>',
          'The control for turning, and for choosing the time and place.',
          '<b>Orientation</b>, <b>compass</b>. <i>Suggested: Orient, as the design document proposes.</i>',
        ],
        [
          '<b>Structure</b>',
          'What a scene is made of: its forms, their parts and their relationships.',
          '<b>Scene graph</b>, the graphics programmer’s word, but the design document’s graph is the calculations. <b>The World of Forms</b>, the experience page’s name for the whole menu. <b>Forms</b>, <b>outline</b>. <i>Suggested: structure for the idea, and Forms on the menu.</i>',
        ],
        [
          '<b>Conversation</b>',
          'What you, processes and an agent say and do, in the experience and in the panel that lists it. The scene, its state and its changes are part of it.',
          '<b>Consciousness</b>, what Arising calls the button and its panel. <b>Messages</b>, the list inside it. <b>Thoughts</b>, proposed for the button. <b>History</b>. <i>Suggested: conversation. Consciousness is the whole, and a thought is one thing in it. Earlier pages also use conversation for one exchange about one thing.</i>',
        ],
      ]) +
      '<h3 id="words-settled">Settled</h3><p>These already have one meaning in the project. They can still be changed.</p>' +
      words([
        [
          '<b>The Eye</b>',
          'The fixed point that everything is seen from. It never moves.',
          'Camera, observer, experiencer. <b>The still point</b> is a way of saying what it is like, and not a second name',
        ],
        ['<b>View</b>', 'Where you face, how wide you see, and the lens.', 'Gaze, camera'],
        ['<b>Form</b>', meaning('Form'), 'Thing, phenomenon, manifestation'],
        [
          '<b>Thought</b>',
          'A form that comes to mind: words, a picture, a sound, a touch.',
          'Message, annotation, overlay',
        ],
        [
          '<b>Random seed</b>',
          'What fixes every chance detail. The same random seed always gives the same result.',
          'Number, too vague: ruled out on 25 December, though the running language still says it. A bare seed is one that grows',
        ],
        ['<b>Relationship</b>', meaning('Relationship'), 'Link, dependency'],
        ['<b>Object</b>', meaning('Object'), 'Record'],
        ['<b>Expression</b>', meaning('Expression'), 'Formula'],
        [
          '<b>Score</b>',
          'What is written to happen over time: a list of parts, played in order.',
          'Script, ruled out on 24 December. Practice, for one a person does. Timeline',
        ],
        ['<b>Process</b>', 'A score being played, until it ends or is stopped.', 'Performance, playback'],
        [
          '<b>Compile</b>',
          'To work out ahead of time whatever in a scene is already known, and leave out what is never needed.',
          'Build, prepare',
        ],
        ['<b>Compiled scene</b>', 'What compiling a scene makes, and what opening it loads.', 'Build, bake'],
      ]),
  ],
  [
    'added',
    'What Claude added',
    '<p>This page was drawn out of a long conversation between Phylomorph’s author and Claude. Most of it is the author’s. The six ideas and the words to whoever builds it were drafted by Claude over several rounds, and the author approved them as a whole and chose their order. These parts are Claude’s suggestions, to keep or strike:</p>' +
      ul([
        'Body and view as two separate places for a thought to belong.',
        'Attention as an answer the agent hears.',
        '“One conversation” meaning the one that everyone present shares.',
        'That a scene’s history is its conversations seen from its side, that going back is one more change, that a saved scene stands alone, and that the app’s maker sets what a person may change.',
        'How a visit to someone else’s world might work.',
        'That experiments may make an answer worse, and that what people touch and read is familiar by default.',
        'The figure of a hundred times less work. It is in the approved text, but Claude chose the number.',
        'For one thing becoming another: the line between changing and becoming, most of the ways it may happen, and four further rules, all from the design document, and the question that tests it.',
        'The <a href="#tools">tools</a> beyond compiling and laziness, and the places to start looking.',
        'The structure panel worked out from the scene, so that new forms need no new controls.',
        'That you are told when two things you said can’t both hold, and the examples of what is worked out around the birch, the river and the black sun.',
        'Telling the agent about things that worked but not as meant.',
        'Each primitive saying what it depends on.',
        'The questions and warning signs under “Is this version closer?”.',
      ]),
  ],
];

const part = ([id, title, body]: Section) => `<section class="part"><h2 id="${id}">${title}</h2>${body}</section>`;
const toc = (label: string, list: Section[]) =>
  `<span class="label">${label}</span><ul>${list.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>`;

/** room under a sample before a list, and on a phone the samples wrap, so no line is cut off */
const CODE =
  'pre+ul{margin-top:1em}ul+pre{margin-top:1.2em}@media(max-width:760px){pre{white-space:pre-wrap;font-size:13px;padding:14px}}';

/** the page, for docs/phylomorph/vision/index.html */
export const vision = () =>
  shell({
    title: 'The vision · Phylomorph',
    description:
      'Phylomorph makes experiences that feel like being someone, in a dream. Six ideas, each taken as far as it will go.',
    head: '<meta property="og:title" content="Phylomorph: the vision"><meta property="og:image" content="https://phylomorph.healtoletgo.com/img/dusk.jpg"><link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    nav: `${toc('The vision', core)}${toc('In detail', detail)}${toc('Beside it', beside)}
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li><li><a href="../design/">Read the design</a></li></ul>`,
    main: `<article class="doc">
<div class="head"><h1>The vision</h1></div>
<p class="lead"><b>Phylomorph makes experiences that feel like being someone, in a dream.</b> You or an agent describe one in a few lines, and it appears around you: astonishingly beautiful, alive and immediate.</p>
${core.map(part).join('\n')}
${fig(shape, 'Everyone speaks to one scene. The scene becomes what you experience, and what happens there comes back to whoever is speaking.')}
${[...detail, ...beside].map(part).join('\n')}
</article>`,
    style: fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') + CODE,
    script: searchTheDesign('../design/'),
  });
