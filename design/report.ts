// A report of one stretch of work, at /report/: what was made from the evening of 23 December 2026 to the afternoon of the
// 25th. A record: its figures are those of the day, each from the history, the benchmark reports or meta/vision-log.md.
import fs from 'node:fs';
import { fold, table, ul } from './lib.ts';
import { searchTheDesign, shell } from './shore.ts';

const PICTURES = [
  ...['before', 'now', 'autumn', 'winter', 'night', 'river', 'sea', 'person', 'breath', 'said', 'conversation', 'page'],
  ...['becoming-1', 'becoming-2', 'stone-1', 'stone-2', 'stone-3', 'stone-4'],
];
export const REPORT_IMAGES = PICTURES.map((name) => `report-${name}.jpg`);

const picture = (name: string, alt: string, caption: string) => {
  if (!PICTURES.includes(name)) throw new Error(`design/report.ts: there is no picture "${name}" in PICTURES`);
  return `<figure class="shot"><img src="report-${name}.jpg" alt="${alt}" loading="lazy"><figcaption>${caption}</figcaption></figure>`;
};
const pair = (...both: string[]) => `<div class="pair">${both.join('')}</div>`;
/** how a thing moved Arising toward the vision's ideas, or didn't */
const closer = (text: string) => `<p class="closer"><b>Closer to the ideals?</b> ${text}</p>`;

type Section = [id: string, title: string, body: string];
const sections: Section[] = [
  [
    'place',
    '1. An empty slope became a place',
    pair(
      picture('before', 'Snowy mountains over a plain green slope', 'Where it started: 23 December, 6 in the evening.'),
      picture(
        'now',
        'A flowering meadow with trees, boulders and a person, under eroded mountains',
        'The same scene now.',
      ),
    ) +
      '<p>What the older demo, Landfall, could draw was brought over and then taken further: trees, ferns, reeds, flowers, boulders, a river and a sea, and clouds with their shadows. The mountains became eroded rock with snow in the gullies, and distance turns blue.</p>' +
      pair(
        picture(
          'river',
          'A river winding past a leaning tree and flowering hills',
          'Turn round, and there is the river.',
        ),
        picture('sea', 'The sea beyond birches and a flowering bank', 'And the sea, with the birches on its bank.'),
      ) +
      closer(
        'Yes, for beauty, and for <b>saying only what matters</b>: 3,159 words describe the whole estuary, and the light, grass and water are worked out from them. But the shaders that draw it are still mostly written by hand, which <b>one tiny language</b> is meant to end.',
      ),
  ],
  [
    'time',
    '2. It has seasons, nights and weather',
    pair(
      picture('autumn', 'The meadow turned gold', 'October.'),
      picture('winter', 'The meadow and trees under snow', 'January.'),
    ) +
      picture('night', 'The meadow at night under a green aurora', 'Half past ten at night, with mist and aurora.') +
      '<p>One date, one hour and a few words of weather change everything together: leaves turn, snow settles, mist lies low, the moon has its phases and eclipses, and the stars come out.</p>' +
      closer(
        'Yes, for <b>saying only what matters</b>. You say “January”, and the snow finds the branches, the rocks and the hills by itself. Rain is missing: the scene has no word for it.',
      ),
  ],
  [
    'person',
    '3. Someone else is there',
    picture(
      'person',
      'A person crouching barefoot on the bare ground',
      'Someone in the meadow, part way through their yoga.',
    ) +
      '<p>A person stands in the meadow and moves through a little yoga. Their moves are worked out when the scene is built, so hands and feet meet the ground, and the page only plays them. Touch them, or a tree or a rock, and light runs over it. Water answers with rings.</p>' +
      closer(
        'A little, for <b>other voices</b>. There is company, but not a mind: this person doesn’t notice you or answer. It does serve <b>almost no work</b>: working out a pose took more than a millisecond a picture, and now takes 0.004.',
      ),
  ],
  [
    'breath',
    '4. It opens with a breath',
    picture(
      'breath',
      'A glowing golden drop hanging before the mountains',
      'The breath, before you wherever you turn.',
    ) +
      '<p>The scene opens with three breaths. A drop of light swells as you breathe in and lays part of a circle as you breathe out. It stays with you when you turn, and gives way as soon as you say something. The bell, the breath and the heartbeat are heard as well, in the sounds of Bell &amp; Silence.</p>' +
      closer(
        'Less than hoped, for <b>you are the still point</b>. It is the first thing at the opening that is yours and not the world’s. But without being told, a stranger sees an orange ball. The score for this idea hasn’t moved.',
      ),
  ],
  [
    'say',
    '5. You can talk to it, and what you say stays',
    picture(
      'said',
      'A birch in the meadow, and the words “we swam here” standing in the grass',
      'Two lines said to the running scene: a birch, and a memory.',
    ) +
      `<pre tabindex="0"><code>part b = paperBirch {}            // a birch stands before you
part b = b { height = 20m }       // the same birch, taller
part memory = words { text = "we swam here" }</code></pre>` +
      '<p>Two days ago nothing could be said to a running scene. Now a line makes a tree, a rock, a word or a shape of your own, and it takes a place where you can see it. It is kept on your device under its name, and you can change it or remove it.</p>' +
      picture(
        'conversation',
        'The history beside the scene, with lines typed and answers',
        'One conversation: what you said, and what the scene answered.',
      ) +
      closer(
        'The biggest step of the two days, for <b>other voices</b> and <b>one tiny language</b>. A line said live is the same line the scene’s file would hold. But it understands only its own language. “Make it rain” is refused, and no agent lives there yet to understand you.',
      ),
  ],
  [
    'become',
    '6. One thing becomes another',
    `<div class="pair">${[
      picture('stone-1', 'A boulder in the grass', 'A stone in the grass.'),
      picture('stone-2', 'The boulder stretching', 'It stretches.'),
      picture('stone-3', 'Letters coming out of the rock', 'Letters come out of it.'),
      picture('stone-4', 'The word “still” in stone', 'The same stone, a word.'),
    ].join('')}</div>` +
      pair(
        picture('becoming-1', 'The birch, starting to lose its leaves', 'A birch, as it begins to go.'),
        picture('becoming-2', 'The birch is gone, and stars hang in the day sky', 'About three seconds later: stars.'),
      ) +
      '<p>A stone bends into a word in its own rock, light and shadow. A birch lets go of its leaves, sinks into the ground with its shadow, and is stars. The river can leave its bed. Nothing cross-fades.</p>' +
      closer(
        'Yes, and the stone is the best thing here: it is <b>anything can become anything</b>, truly done, for one kind of thing. The rest still travel as drops. Hills and sky are refused. And every becoming undoes itself after a while, so nothing is ever truly changed by it.',
      ),
  ],
  [
    'speed',
    '7. It does less work',
    '<p>Three benchmarks from the same iPhone over the first night, turning the view at its middle zoom, while the scene was still growing:</p>' +
      table(
        ['Build', 'Graphics chip', 'Processor', 'One picture every'],
        [
          ['<code>6012a088</code>, 23 December, 10:19 pm', '28.0 ms', '7 ms', '50 ms'],
          ['<code>307ed21b</code>, 23 December, 11:25 pm', '17.2 ms', '6 ms', '33 ms'],
          ['<code>b9295df1</code>, 24 December, 4:37 am', '21.0 ms', '3 ms', '33 ms'],
        ],
      ) +
      '<p class="small">Read these loosely: a warm phone slows down. In the last run the same picture without its grass took anywhere from 23 to 36 ms.</p>' +
      ul([
        '<b>Work nobody could see is gone:</b> grass behind hills, leaves behind leaves, clouds behind mountains.',
        '<b>With motion reduced, a still scene draws nothing.</b> It used to draw 60 pictures a second.',
        '<b>Opening takes about 1 second on the Mac.</b> On the iPhone, when last reported on the 24th, everything stood after 4.5.',
        '<b>Nothing is faked while it loads.</b> A stored opening picture was tried, then taken out.',
      ]) +
      closer(
        'Yes, for <b>almost no work</b>, but by tens of percent. The vision asks for a hundred times less. With wind in the grass it still draws 60 pictures a second, and it builds 83 graphics programs each time it opens.',
      ),
  ],
  [
    'around',
    '8. We know what we are making',
    picture('page', 'The vision page, under a painted coast at dusk', 'The vision, on the site’s new painted coast.') +
      '<p><a href="../vision/">The vision</a> is written down as six ideas, and every review now starts from it. The site has a new look that follows the season and the hour. Older scenes and controls that weren’t earning their place are gone or frozen. Claude and Codex share one set of instructions, so either can carry on from the other. Every check runs in about 19 seconds.</p>' +
      closer(
        'Not by itself, but it changed the work. Before it, most of what was made was scenery and speed. After it came everything in parts 4, 5 and 6 that you can say, and the breath the scene opens with.',
      ),
  ],
  [
    'review',
    'The review: is it good enough?',
    '<p class="lead"><b>As a picture, nearly. As the thing the vision describes, not yet.</b></p>' +
      '<p>This is my own verdict, and I am the agent that led most of the work, so the scores are not mine. Fresh reviewers gave them, six times on 25 December, from 0 (absent) to 4 (tried hard to break it, and failed). For this page I also tried the live scene again.</p>' +
      table(
        ['Idea', '1st', '2nd', '3rd', '4th', '5th', '6th'],
        [
          ['You are the still point', '1', '1', '1', '1', '1', '1'],
          ['Other voices share it with you', '0', '1', '1', '2', '2', '2'],
          ['Anything can become anything', '1', '1', '2', '2', '2', '2'],
          ['Say only what matters', '1', '1', '1', '1', '2', '2'],
          ['One tiny language says everything', '1', '2', '2', '2', '2', '2'],
          ['Almost no work shows it', '1', '2', '2', '2', '2', '2'],
        ],
      ) +
      '<p>A 2 means it works in the cases it was built for. A 3 means it works in cases nobody prepared. <b>Nothing has reached a 3.</b></p>' +
      '<h3>What I tried today</h3>' +
      table(
        ['I said', 'What happened'],
        [
          ['<code>make it rain</code>', 'Refused. It can’t read plain words, and it said so.'],
          ['<code>weather { rain = 0.8 }</code>', 'Refused. There is no rain.'],
          ['<code>becoming { from = ground.hills; to = stars }</code>', 'Refused. Hills can’t become anything yet.'],
          ['<code>person { where = @20°/9m }</code>', 'Refused. People can’t be added while it runs.'],
          ['<code>part sun2 = sun { matter = black }</code>', 'Refused. The vision’s own black sun can’t be said.'],
          ['A stone into “still”, a birch into stars', 'Both worked, and can be followed by eye.'],
        ],
      ) +
      '<h3>What is good</h3>' +
      ul([
        'The place is beautiful in every season I looked at, and it is one place, not a set of effects.',
        'The stone becoming a word is the first moment that feels like a dream.',
        'What you say stands, lasts and can be changed, and a mistake is answered with words you can act on.',
      ]) +
      '<h3>What is not</h3>' +
      ul([
        '<b>You aren’t in it.</b> It is still a landscape you look at. The first idea has scored 1 in all six reviews, and I kept working on the others.',
        '<b>No one answers.</b> There is a language, but no voice. Someone who doesn’t know the language can do very little.',
        '<b>Nothing that happens lasts.</b> A becoming goes back, and the evening you made is gone when you return.',
        '<b>There is nothing yet to come back for tomorrow.</b> The sixth reviewer said so, and I agree.',
        '<b>I polished too long.</b> The last round changed no score: it made more kinds of things do what one kind already did.',
      ]) +
      '<h3>What went wrong on the way</h3>' +
      ul([
        'A speed-up turned mountains black on the iPhone. It was fixed the same night.',
        'The graphics chip gave out on the 24th, and the page lost its picture. It now reopens by itself, as it was.',
        'A calm evening froze the picture, because the breath pulled the wind below zero. The sixth reviewer found it, and it is fixed.',
        'I wrote that saying a line took 0.2 seconds. The next reviewer saw the picture freeze for 0.6 to 1.4. The claim is corrected, and the longest wait they saw after the fix was 0.14.',
      ]) +
      '<h3>What I would do next</h3>' +
      ul([
        '<b>Put an agent in the scene,</b> so plain words work and something answers. It would do more for the vision than anything else on the list.',
        '<b>Let what becomes stay,</b> so that changing a thing is a becoming you can follow.',
        '<b>Give you a body and a mind there,</b> until a stranger says “I am here” and not “nice landscape”.',
        '<b>Try it on the iPhone.</b> It hasn’t been benchmarked there since the morning of the 24th, and I have tried none of what came on the 25th on a real one.',
      ]) +
      '<p><b>Work is paused here.</b> One thing waits to be decided: should the hour and weather you leave still be there when you return?</p>' +
      fold(
        'Where these figures come from',
        ul([
          'The history from <code>d5a329e0</code> to <code>b83da4ea</code>: 250 commits, by several Claude agents and Codex.',
          'The scores and reviews: <code>meta/vision-log.md</code>. The speed work: <code>meta/history/2026-12-24-bardo.md</code>.',
          'The first picture is from a check a minute before the first commit. The other pictures are of the build published at <code>b83da4ea</code>.',
        ]),
      ),
  ],
];

const part = ([id, title, body]: Section) => `<section class="part"><h2 id="${id}">${title}</h2>${body}</section>`;
const STYLE =
  '.shot{margin:1.2em 0}.shot img{display:block;width:100%;height:auto;border-radius:6px}.shot figcaption{margin-top:.5em}.closer{border-left:3px solid currentColor;padding-left:14px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:18px}.pair .shot{margin:.6em 0}@media(max-width:700px){.pair{grid-template-columns:1fr;gap:0}pre{white-space:pre-wrap;font-size:13px;padding:14px}}';

/** the page, for docs/phylomorph/report/index.html */
export const report = () =>
  shell({
    title: 'Two days of work · Phylomorph',
    description:
      'What was made in Arising from 23 to 25 December 2026, how close it is to the vision, and what is open.',
    head: '<meta name="robots" content="noindex"><link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `<span class="label">The report</span><ul>${sections.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li><li><a href="../vision/">The vision</a></li></ul>`,
    main: `<article class="doc">
<div class="head"><h1>Two days of work</h1></div>
<p class="lead"><b>Arising went from a bare green slope to a living estuary you can talk to.</b> This covers 23 December 2026, 6 in the evening, to 25 December, half past one: 250 commits. Here is each thing that was made and whether it brought us closer to <a href="../vision/">the vision</a>, and then a <a href="#review">review</a> of whether it is good enough.</p>
${sections.map(part).join('\n')}
</article>`,
    style: fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') + STYLE,
    script: searchTheDesign('../design/'),
  });
