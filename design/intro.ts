// The introduction, the site's home page (design/home.ts renders it): one essay that says what Phylomorph is,
// follows one scene from the person to the machine, and sets out the model. The canon for the document's words.
//   node design/intro.ts <folder>      writes <folder>/index.html and the pictures it uses
import fs from 'node:fs';
import { LINES, TESTS } from './counts.ts';
import { arr, B, fig, mid, svg, table, txt } from './lib.ts';
import { shell } from './shore.ts';

const ring = (r: number, o: number) =>
  `<path d="M${450 - r} 440A${r} ${r} 0 0 1 ${450 + r} 440" fill="none" stroke="currentColor" stroke-width="1.3" opacity="${o}"/>`;

const concept = svg(
  900,
  480,
  'The Eye at the centre, with thoughts and breath closest, body and grass further out, mountains beyond, and the Sun and stars at infinity',
  `<path d="M30 440A420 420 0 0 1 870 440Z" fill="var(--dusk)"/>` +
    ring(420, 0.5) +
    ring(300, 0.5) +
    ring(180, 0.5) +
    `<circle cx="450" cy="428" r="34" fill="var(--violet)"/>` +
    mid(450, 434, 'The Eye', `${B} style="fill:var(--bg);font-size:14px"`) +
    `<path d="M322 318h96v40h-62l-14 13v-13h-20z" fill="var(--bg)" stroke="currentColor" stroke-width="1.5"/>` +
    mid(370, 344, 'a thought') +
    `<path d="M494 352q14-18 28 0t28 0 28 0" fill="none" stroke="var(--violet)" stroke-width="4"/>` +
    mid(536, 334, 'a breath') +
    `<path d="M212 392q-10-30-22-40M216 392q0-34 4-50M221 392q8-26 24-38" fill="none" stroke="var(--good)" stroke-width="5" stroke-linecap="round"/>` +
    mid(218, 418, 'grass') +
    `<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"><path d="M668 412v-32q0-9 7-9t7 9v-22q0-8 7-8t7 8v24q0-8 7-8t7 8v22q0 22-20 22t-22-14z"/></g>` +
    mid(690, 336, 'a hand') +
    `<path d="M250 268 310 178 338 214 366 170 424 268Z" fill="var(--violet)" opacity=".55"/><path d="M310 178 338 214 366 170 424 268H330Z" fill="var(--violet)" opacity=".5"/>` +
    mid(336, 292, 'a mountain') +
    `<circle cx="585" cy="128" r="38" fill="#f0934f"/>` +
    mid(585, 190, 'the Sun') +
    [
      [410, 64],
      [455, 44],
      [430, 96],
      [486, 78],
      [508, 50],
    ]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.5" fill="currentColor"/>`)
      .join('') +
    mid(452, 122, 'stars') +
    txt(642, 466, 'near') +
    arr('M680 461H824') +
    txt(832, 466, 'infinite'),
);

const here = (p: string) => new URL(p, import.meta.url).pathname;
/** the pictures the essay shows, from design/img/ */
export const IMAGES = ['dusk.jpg', 'eye.jpg', 'head.jpg', 'night.jpg'];

const sections: [id: string, title: string][] = [
  ['question', 'The question'],
  ['eye', 'One fact that does three jobs'],
  ['scene', 'One scene, all the way down'],
  ['model', 'What it is made of'],
  ['runs', 'How it runs'],
  ['becoming', 'When a mountain becomes a word'],
  ['today', 'What exists today'],
  ['bet', 'The bet, and how we will know'],
  ['judge', 'How to judge it'],
  ['rest', 'Where the rest lives'],
  ['check', 'Language check'],
];

const h2 = (id: string) => `<h2 id="${id}">${sections.find((s) => s[0] === id)?.[1]}</h2>`;

/** the essay as an article, and its contents for the navigation. img: where its pictures are; doc: the design */
export const essay = (img: string, doc: string) => {
  const main = `<article class="doc">
<div class="head"><h1>Phylomorph</h1></div>
<p class="aside"><b>22 December 2026.</b> The first page of the design: one essay in place of the overview, and one model in place of six lists. The rest of the design now follows the same shape.</p>
<div class="hero"><img src="${img}dusk.jpg" alt="Snowy mountains turned pink by a low Sun, over a dark meadow, drawn live by Arising"></div>
<p class="lead">A library for building places like dreams. Describe things and how they relate, and it draws them around one fixed point of view, working out only what that view needs.</p>

${h2('question')}
<p>In a dream a mountain can become a face, and a sentence a landscape. Something enormously far away can feel close. Mountains, bodies, memories and words all belong to one experience. What would it take to describe that, and to build with it?</p>
<p>Phylomorph is the attempt. Its first use is <a href="https://bell.healtoletgo.com/">Bell &amp; Silence</a>, a meditation app that plays practices with bells, breath and words, and will give them living landscapes. Arising, begun on 19 December 2026, is the current version: the laboratory where the library is worked out.</p>

${h2('eye')}
<p>Everything is seen from one point, the Eye, and the Eye never moves. Turning brings the world round. Zooming changes how much of it you see. Nobody walks.</p>
${fig(concept, 'Everything appears around one still point. Thoughts are close and stars are infinitely far, and they share one space.')}
<p>That one limit buys three things.</p>
<p><b>The idea becomes literal.</b> Look at a mountain now: you never see yourself standing in front of it. You find the mountain, your hands and your opinion of the mountain appearing together. With one fixed Eye there is nothing outside the picture, so a thought and a peak are in one space, at different felt distances. Phylomorph is not a world that consciousness lives in, but a picture of consciousness, in which worlds, bodies and thoughts arise, change and dissolve.</p>
<p><b>A world can be described far more richly than it is calculated.</b> What can be seen from one point is found once, and stays found until the land changes. In Arising’s mountains, two thirds of the land is never considered at all.</p>
<p><b>Things can turn into one another.</b> From a fixed point, how a thing looks in every direction is all there is to see of it: it has no hidden back. So a mountain can become a word by changing how it appears, without anything having to happen to its rock.</p>
<p>Few ideas serve the meaning, the speed and the beauty at once. This one does, and it is the reason to think Phylomorph is one problem and not five.</p>

${h2('scene')}
<p>The rest of this page follows one small scene.</p>
<p>A summit stands to the north-east at dusk. Its shadow falls toward the Sun, because whoever made the scene wanted it to. The grass around you is half as tall where that shade is deep. Beside the summit is a thought, <i>we camped here</i>, and moonlight falls on the campsite in the meadow, and nowhere else.</p>
<p>Written down, it is six lines:</p>
<pre>let ridge = mountain { where = @NE/4km..9km  height = 900m..1200m }
part summit = ridge.peak { height = 1150m }
part shade = shadow { of = summit  toward = sun }
part meadow = grass { where = @*/2m..300m
                      height = 30cm * (1 - 0.5 * shade.depth) }
part memory = thought { about = summit  site = @N/40m  text = "we camped here" }
part glow = moonlight { reaches = memory.site }</pre>
<p class="cap">A sketch. The spelling is not settled, and the scene does not run yet.</p>
<p>Each line after the first says one relationship. The shade reads the summit and the Sun. The meadow reads the shade. The moonlight reads where the memory is. Move the summit, and its shadow moves, and the grass follows; nothing else had to be written for that to happen. A list of settings could say how tall the summit is, but not that the grass is shorter wherever its shadow falls. That is why a scene is a piece of writing, and why the picture, the controls and the text are three views of the same writing.</p>
<p>Today the summit, the Sun, its shadows, the grass and private notes exist. Grass that grows shorter in shadow, and moonlight that follows a thought, do not.</p>

${h2('model')}
<p>Phylomorph is one small model, seen by three readers: the person in the scene, the author who writes it, and the machine that works it out. Each reader sees the one before, written down.</p>
${table(
  ['The person meets', 'The author writes', 'The machine runs'],
  [
    [
      '<b>A form</b>: anything that can appear. A mountain, a word, a warmth, a button',
      '<b>An object</b>: named values, which a copy can vary. <code>oak { height = 14m }</code>',
      'A group of <b>nodes</b>. A node’s value is its answer',
    ],
    [
      '<b>A relationship</b>: one form depending on another',
      '<b>An expression</b> that names another form’s value. <code>shade.depth</code>',
      'An <b>edge</b>, from the node it reads to the node that reads it',
    ],
    [
      '<b>Attention</b>: what is being looked at, now, and how closely',
      'Nothing. An author never writes it',
      'The <b>query</b> each pixel makes: which direction, how wide, at what moment, for which value',
    ],
  ],
)}
<p>Underneath all three is one rule: <b>an answer stays settled until something it depends on changes.</b> An answer is a node’s value, and it depends on the nodes it has edges from. The fixed Eye is the rule’s best example, because the Eye never changes.</p>
<h3>Everything else is made from these</h3>
${table(
  ['Word', 'What it comes down to'],
  [
    ['Appearance', 'What a form gives when attention queries it, from the Eye'],
    ['Input', 'A node that reads nothing, whose value comes from outside: the Eye, the time, a breath, a bell'],
    ['Function', 'A named expression with parameters'],
    ['Kind', 'An object that others copy. Changing the kind changes every copy; changing a copy changes only that one'],
    ['Place', 'A value. Widen its numbers and a point becomes a line, an area, then a volume'],
    ['Field', 'An expression of place: a value everywhere on the land or in the sky'],
    ['Change over time', 'An expression of the time. A mountain growing taller needs nothing new'],
    [
      'Transition',
      'A relationship between two forms’ appearances, with a progress from 0 to 1. It is what becoming needs, when no values lead from one form to the other',
    ],
    ['Saved scene', 'The writing itself. Saving, undo, recovery and sharing all rest on it'],
    ['Edit', 'A change to an input, or to the writing, and so to the graph. Undo removes it'],
  ],
)}
<h3>What it retires</h3>
<ul>
<li><b>Phenomenon.</b> The document defines it almost exactly as it defines form. One word: form.</li>
<li><b>The approach’s seven ideas and the system’s six.</b> Each maps onto a row above: expression is an expression, domain is a place, demand is attention, contribution is appearance, field is an expression of place, phenomenon is form; representation and evaluation are how the machine chooses to answer.</li>
<li><b>Step, in the runtime.</b> A calculation in the graph is a node, as the kernel’s own code already calls it, so that <i>step</i> only means a stage of the plan.</li>
<li><b>Five parts, one job each.</b> They are the three readers and the rule, drawn as boxes.</li>
</ul>
<p><b>Still open:</b> the basic operations, the few functions every relationship should be made from. They are chosen after two connected scenes, from what those scenes actually needed.</p>

${h2('runs')}
<p>Follow the scene into the machine. Each line of writing becomes a handful of nodes. The graph is compiled once: nodes nobody reads are dropped, parts whose inputs are all fixed are worked out on the spot, and the rest are sorted by how often their inputs change. The shape of the land changes rarely, the light more often, the view constantly, and the pixel every time.</p>
<p>So the meadow line, <code>30cm * (1 - 0.5 * shade.depth)</code>, is four nodes, all redone for each place seen, because the shade differs from place to place. Write the shade as a fixed 0, and the whole line collapses to <code>30cm</code> before anything is drawn.</p>
${table(
  ['When', 'What is worked out again', 'Sent to the graphics chip'],
  [
    ['Nothing changes', 'Nothing', '0 bytes'],
    ['The Sun or the snow line moves', 'Colour. The mountains keep their shape', '2,160 bytes'],
    ['The view turns or zooms', 'What each pixel is looking at', '2,352 bytes'],
    ['The land is raised', 'The shape, and what can be seen of it', '3.3 million bytes, in about 16 ms'],
  ],
)}
<p class="cap">Counted in Arising’s mountain scene, 21 December 2026. These are counts of work, not timings.</p>
<p>On one recent iPhone, turning the mountains takes 9.73 of the 16.7 milliseconds a picture can have, and moving the Sun takes 1.91. That leaves about 7 for shadow, grass, water and thoughts. The main scene does not fit yet: with trees, clouds and water, but without its blades of grass, a turn took about 24 when last timed on a phone.</p>
<p>The measure of the approach is that cost follows what is new to see, and not the size of the world. The kernel already makes the small split by itself, between what is the same for the whole picture and what differs per pixel. The large one, finding a surface once and colouring it many times, is arranged by hand for two scenes. Whether a program can find it is still a hope.</p>

${h2('becoming')}
<p>The second example. You are looking at the summit, and it becomes the word <i>camped</i>, which stays in front of you when you turn away.</p>
<pre>part becoming = transition { from = summit  to = memory.words
                             progress = 0..1 over 8s  manner = scatter }</pre>
<p>The transition works on the live appearance of both forms, asked for again in every picture, so turning, zooming or a sunset halfway through is safe: the part that is still mountain turns pink. Each piece has a place in the world and a place on the display, and slides from one to the other. It is one thing changing, never two pictures fading. It can be stopped, saved, run backwards or left halfway, and nothing has to be conserved: a sentence can become a thousand birds. At the end the summit is gone, and so is its shadow.</p>
<p>Arising has only a first, small form of this: a few things give themselves up as drops, gather as another, and go home. A summit becoming a word that stays has not been built. Whether that looks like a dream or like a special effect is unknown, and only building it will say.</p>

${h2('today')}
<div class="shots">
<figure><img src="${img}eye.jpg" alt="A mountain valley seen from the Eye by day"><figcaption>The Eye, by day</figcaption></figure>
<figure><img src="${img}head.jpg" alt="A headland and sea against a low Sun"><figcaption>The Headland</figcaption></figure>
<figure><img src="${img}night.jpg" alt="Stars and the Milky Way at midnight"><figcaption>Day and night, at midnight</figcaption></figure>
</div>
${table(
  ['Works well', 'Partly there', 'Not there yet'],
  [
    [
      'Skies, sunsets, stars and moons<br>Mountains, sea and changing daylight<br>Looking around by touch<br>Private notes with photos or audio<br>Cast shadows, grass, trees, a river, clouds',
      'Editing: a few sliders<br>Saving: notes and settings only<br>Other people’s bodies, but none of your own<br>Sound: a bell<br>A few things becoming others',
      'Undo<br>Thoughts inside the scene<br>Anything becoming anything else<br>Use by another app',
    ],
  ],
)}
<p>Arising is ${LINES} lines, with ${TESTS} tests, which run in a few seconds. It is the fifth foundation in a month. Earlier ones, Landfall above all, had meadows, trees, water and weather; each still runs, and each taught something that this one keeps.</p>

${h2('bet')}
<p>The parts that are proven, the sky, the mountains and the quiet screen, are the parts other projects have too. What makes Phylomorph different is what has the least evidence: forms that answer each other, forms that become each other, one way of describing grass from arm’s length to the horizon, and a newcomer seeing more than a pretty landscape.</p>
<p>So the next test is this page’s scene, built for real and then attacked: move the thought and the moonlight follows; turn the shadow toward the Sun and the grass answers with no special case; zoom from the mountain to one blade with no jump; undo everything back to the first picture; reload in the middle and lose nothing; write a loop and be refused in plain words. Then the summit becoming a word, under the same kind of attack. Then five people who have never seen it, with nothing explained.</p>
${table(
  ['If this happens', 'Then'],
  [
    [
      'Grass, shadow or a thought has to be described differently from everything else',
      'One language is not enough. Accept two, and connect them',
    ],
    [
      'Becoming shares no operations with the scene about light',
      'Light and transformation are two systems. Say so, and keep both small',
    ],
    [
      'Turning with shadow and grass takes more than 16.7 ms on a phone',
      'Rethink how the picture is made before adding more',
    ],
    ['Newcomers don’t find that they can touch anything', 'The screen is too quiet'],
    [
      'Newcomers see a pretty landscape and nothing more',
      'The idea isn’t reaching them. Bring thoughts into the scene sooner',
    ],
  ],
)}

${h2('judge')}
<p><b>A proposal.</b> One ordered list, used everywhere, in place of the eight criteria, the order for when goals conflict and the plan’s judging table. When two conflict, the earlier wins:</p>
${table(
  ['', 'The test'],
  [
    ['Simplicity', 'Can anything be removed? Count the ideas and the moving parts'],
    ['Normalcy', 'Would a newcomer guess the word, the gesture, the control?'],
    ['Elegance', 'Do different things share one mechanism?'],
    [
      'Expressiveness',
      'The fewest ideas with the most power: how much can be said, per idea? Old parts combine into what nobody planned, as when a mountain borrows a flower’s way of opening',
    ],
    ['Beauty', 'Do people want to keep looking, and keep playing?'],
    ['Performance', 'Is any work being done that doesn’t show?'],
  ],
)}
<p>And six things that are never traded for any of them: the fixed Eye; continuity, so nothing pops or crossfades; the artist over physics, so a painted shadow works exactly like a calculated one; accessibility; privacy; and errors that say what happened.</p>

${h2('rest')}
<p>The design document’s layout, in which every page has one job. Its 32 pages moved into it, and nothing was dropped.</p>
${table(
  ['Section', 'What it holds'],
  [
    ['Tour', 'The demos to open first, and every earlier version'],
    ['Guide', 'One visit, from the person’s side: looking, touching, thoughts, making, practices'],
    ['Model', 'The model above, each word defined once, and the language'],
    ['Library', 'Light, land, water, plants, views and the body, each on one page in the same form'],
    ['Internals', 'How it runs, with the live kernel, and errors and checks'],
    ['Status', 'One table of what is built, partly built and not built, generated from data'],
    [
      'Decisions',
      'Every change with its alternatives, the order of work, weak points, open questions, findings and sources',
    ],
  ],
)}
<p>It is all at <a href="${doc}">the design document</a>.</p>

${h2('check')}
<div class="aside">
<p><b>Words.</b> <i>Query</i>, the ordinary word for a question asked of a store of answers, names what attention makes. <i>Node</i> replaces <i>step</i> in the runtime, as the kernel’s code already says, so <i>step</i> keeps one meaning. <i>Phenomenon</i> is retired in favour of <i>form</i>.</p>
<p><b>Kinds.</b> Form, relationship and attention, met by the person; object and expression, written by the author; node, edge and query, run by the machine. Every form can be named, copied, varied, referred to, selected and undone; attention cannot be written, by design.</p>
<p><b>Kernel.</b> Object and expression over the existing graph of nodes. Input, function and edit are derived. Nothing grows.</p>
<p><b>Second paths.</b> Six lists of core ideas become one; three lists of criteria become one.</p>
<p><b>Holes.</b> The basic operations stay open by choice. The runtime has no lists or pictures as values yet, which grass will need.</p>
</div>
</article>`;
  const contents = `<span class="label">This page</span><ul>${sections.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>`;
  return { main, contents };
};

// The essay alone, for the Claude artifact.
const DOC = 'https://phylomorph.healtoletgo.com/design/';
const { main, contents } = essay('', DOC);
const nav = `${contents}
<span class="label">Go</span><ul><li><a href="${DOC}">The design document</a></li><li><a href="https://phylomorph.healtoletgo.com/arising/?eye">Open Arising</a></li></ul>`;

const direct = process.argv[1] === new URL(import.meta.url).pathname;
const out = process.argv[2];
if (direct && !out) {
  process.stderr.write('usage: node design/intro.ts <folder>\n');
  process.exit(1);
}
if (direct && out) {
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(
    `${out}/index.html`,
    shell({
      title: 'Phylomorph, a draft introduction',
      description: 'A draft of the first page of the Phylomorph design.',
      head: '<meta name="claude:search" content="A draft essay introducing Phylomorph, a library for drawing dreamlike places around one fixed point of view. It follows one small scene from what a person sees to how the program works it out, and proposes one model of forms, relationships and attention.">',
      home: ['#question', 'Phylomorph'],
      nav,
      main: `<section class="page on">${main}</section>`,
      style: fs.readFileSync(here('style.css'), 'utf8'),
      script: '',
    }),
  );
  for (const f of IMAGES) fs.copyFileSync(here(`img/${f}`), `${out}/${f}`);
  process.stdout.write(`${out}/index.html\n`);
}
