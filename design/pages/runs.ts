// How it runs: the one page that explains how an experience is worked out. Merged on 2026-12-22 from The approach,
// The system, How one experience is calculated, How it runs (lazy and settled early), Drawing and Speed, which told
// the same rule seven ways (meta/design/site-rework.md, phase 5).
import { decision } from '../decide.ts';
import { arr, B, box, fig, fold, h3, link, mid, rows, svg, table, txt, ul } from '../lib.ts';
import type { Page } from '../page.ts';

const S = 'https://phylomorph.healtoletgo.com/';

// ---- Change something: what each action makes the program work out again (counted in The Eye)

const WORK = [
  'The shape of the land',
  'Which land can ever be seen',
  'What each pixel is looking at',
  'Its colour, in this light and air',
];

const DO: [string, number[], string, string, string][] = [
  ['Leave it alone', [0, 0, 0, 0], 'Nothing is drawn. The last picture is still right.', 'Nothing', 'now'],
  [
    'Move the Sun',
    [0, 0, 0, 1],
    'Only the colours are worked out again. The mountains keep their shape.',
    '2 KB',
    'now',
  ],
  [
    'Lower the snow',
    [0, 0, 0, 1],
    'Snow is a matter of colour here, so it costs the same as moving the Sun.',
    '2 KB',
    'now',
  ],
  ['Turn or zoom', [0, 0, 1, 1], 'Each pixel looks somewhere new. The land itself is untouched.', '2 KB', 'now'],
  [
    'Raise the land',
    [1, 1, 1, 1],
    'Its shape has changed, so everything after it has too. This is the dear one.',
    '3,300 KB',
    'now',
  ],
  ['Take a breath', [0, 0, 0, 1], 'Not built. If mist follows the breath, only the air should change.', '', 'then'],
  [
    'Close a flower',
    [0, 0, 2, 2],
    'Not built. Only the pixels showing the flower, and its shadow, should change.',
    '',
    'then',
  ],
];

const DO1 = DO[1];
if (!DO1) throw new Error('design/pages/runs.ts: the table of what each action costs has no second row (Move the Sun)');

/** a bar of steps for each pixel, against the largest */
const steps = (n: string, v: number, max: number, c: string) =>
  `<div class="bar"><span>${n}</span><div><i style="width:${(v / max) * 100}%;background:var(--${c})"></i></div><b>${v.toLocaleString('en')}</b></div>`;

/** a bar of milliseconds on the phone, with the 16.7 ms limit marked */
const ms = (n: string, v: number, c = 'var(--violet)') =>
  `<div class="bar"><span>${n}</span><div><i style="width:${(v / 26) * 100}%;background:${c}"></i><s style="left:${(16.7 / 26) * 100}%"></s></div><b>${v}</b></div>`;

export const page: Page = {
  id: 'runs',
  title: 'How it runs',
  summary: 'Work out only what is asked, and keep it until what it depends on changes.',
  short: {
    idea: 'The cost should follow what is new to see, and not the size of the world.',
    example: 'Move the Sun, and the mountains are recoloured but never reshaped.',
    today: 'True for still land and sky, partly arranged by hand. Untested for anything that moves.',
    change: 'let the program find the savings, and show the work',
    now: 'good at small savings, untried at large ones and at motion',
  },
  parts: [
    {
      kind: 'to',
      id: 'ap-to',
      title: 'Have less to do',
      body:
        `<blockquote>Make the cost follow what is new to see, and not the size of the world.</blockquote>
<p>A meadow with a billion blades that haven’t moved should cost no more than one with a thousand. Most graphics systems work the other way: they redraw everything, sixty times a second, and get faster by drawing less well. Phylomorph tries to have less to do.</p>
<p>The measure to improve is therefore <b>how much is worked out for each new thing a person can notice</b>. A still scene should cost nothing. A small change should cost a little. In one phrase: not a graphics engine, but <b>a compiler for experience</b>. It takes a description of what could be felt and seen, and turns it into the least work that shows it.</p>` +
        fig(
          svg(
            900,
            170,
            'What a thing is, how it appears, and how much work is done now, as three separate boxes',
            box(20, 30, 260, 100, 'What a thing is', 'a billion blades of grass,|described in one line', '') +
              box(320, 30, 260, 100, 'How it appears', 'a green shimmer|on a far hillside', '') +
              box(620, 30, 260, 100, 'Work done now', 'a few nodes for each|pixel that changed', '') +
              arr('M280 80H316') +
              arr('M580 80H616'),
          ),
          'Existing doesn’t mean being calculated. A thing can be fully described, in every detail, without any of it being worked out.',
        ) +
        h3('ca-try', 'Change something') +
        `<p>Suppose a scene says this:</p><pre>mountain   shape = alpine
           snow above 1700 m
Sun        afternoon
flower     within reach, unfolding
valley     mist follows the breath</pre><p>The mountain, the snow and the Sun exist today, set with sliders. The flower, the mist and this way of writing them don’t. Choose a change, and see what has to be done again. The first five were counted in <a href="${S}arising/?eye">The Eye</a>.</p>
<div class="calc" id="calc"><div class="does" role="group" aria-label="Change something">${DO.map(([t, , , , w], i) => `<button type="button" data-i="${i}" aria-pressed="${i === 1}"${w === 'then' ? ' class="then"' : ''}>${t}</button>`).join('')}</div>
<ol>${WORK.map((w, i) => `<li data-w="${DO1[1][i]}"><span>${w}</span> <b>${DO1[1][i] ? 'worked out again' : 'kept'}</b></li>`).join('')}</ol><p class="says" role="status">${DO1[2]} <span>Sent to the graphics chip: ${DO1[3]}.</span></p></div>
<script type="application/json" id="calc-data">${JSON.stringify(DO.map(([, w, s, b]) => [w, s, b]))}</script>
<p class="cap">Counted on a desktop computer, 21 December 2026, by asking the app what it had done after each change. These are counts of work and not timings.</p>` +
        h3('ap-settled', 'Settled, until something changes') +
        `<blockquote>Everything stays settled for as long as the facts it depends on stay the same.</blockquote>
<p>This is ${link('mo-to', 'the model’s one rule')}, and everything on this page follows from it. Each kind of change reopens only what depends on it:</p>` +
        table(
          ['When this changes', 'Redo only'],
          [
            ['The land is reshaped', 'The shape, and what can be seen of it'],
            ['The Sun moves', 'Colour, and shadows'],
            ['The view turns or zooms', 'What each pixel is looking at'],
            ['Time passes', 'Wind, waves, stars'],
            ['A thought is moved', 'Whatever depends on that thought'],
          ],
        ) +
        '<p>The fixed Eye is the rule’s best example, because it is a fact that never changes: a landscape that holds still needs the first row only once, and that is the design’s largest saving so far. But what the Eye can <em>see</em> also depends on the land.</p>' +
        table(
          ['When…', 'This must be worked out again'],
          [
            ['The head turns', 'Nothing about what hides what'],
            ['A mountain dissolves', 'Whatever it was hiding'],
            ['Grass grows, or a tree sways', 'What is behind its edges'],
            ['Something solid turns clear', 'Everything behind it'],
          ],
        ) +
        h3('ar-halves', 'What was meant, and what is seen') +
        `<p>So the design has two halves. One is a ${link('ar-doc', 'saved scene')}: an ordinary file that records what a person made. The other works out what the Eye sees. Keeping them apart means the picture can be thrown away and rebuilt at any time, and nothing is lost.</p>` +
        fig(
          svg(
            900,
            450,
            'Edits change a saved scene, which is compiled through open operations into expressions, and drawn',
            `<rect x="8" y="8" width="330" height="434" rx="8" fill="none" stroke="var(--good)" stroke-width="2"/>` +
              txt(24, 36, 'What was meant (saved)', B) +
              box(24, 56, 120, 82, 'Edit', 'one change,|one undo', 'half') +
              arr('M146 97H190') +
              box(194, 56, 128, 82, 'Saved scene', 'things and how|they relate', 'open') +
              arr('M258 140V190') +
              box(194, 194, 128, 72, 'Storage', 'this device,|or a file', 'open') +
              txt(24, 316, 'It might say:', B) +
              txt(24, 342, 'a mountain here') +
              txt(24, 366, 'warmth, everywhere') +
              txt(24, 390, 'this light reaches only that grass') +
              `<rect x="392" y="8" width="500" height="434" rx="8" fill="none" stroke="currentColor" stroke-width="1.5"/>` +
              txt(408, 36, 'What is experienced (worked out)', B) +
              arr('M324 97H406') +
              box(410, 56, 290, 82, 'Basic operations', 'to be found by experiment', 'open') +
              box(750, 56, 126, 82, 'The Eye', 'direction, zoom,|time', 'good') +
              arr('M748 97H704') +
              arr('M555 140V190') +
              box(410, 194, 290, 72, 'Expressions', 'a graph of nodes, one meaning', 'good') +
              arr('M555 268V318') +
              box(
                410,
                322,
                466,
                82,
                'How it is drawn',
                'for each pixel, worked out once and kept, or as many small|shapes: chosen by cost, never changing the meaning',
                'half',
              ),
          ),
          '<b class="k good">Green</b> is built. <b class="k half">A green outline</b> is partly built. <b class="k open">Dashed</b> is not built yet.',
        ) +
        h3('ev-lazy', 'Lazy: a query comes first') +
        `<p>Two old ideas from programming languages do most of the work. The first is to be <b>lazy</b>: work nothing out until something needs it. Nobody asks for “the mountain”. A pixel queries: <em>what do you look like in this direction, for an area this wide, at this moment?</em> Only the parts needed to answer are worked out. A valley behind a ridge is never asked about, so it costs nothing. ${link('mo-att', 'What a query carries')} is part of the model.</p>` +
        h3('ev-partial', 'Do the known part early') +
        '<p>The second is to <b>do the known part early</b>. Working out what a mountain looks like depends on the land, the Eye, the light and the direction. These don’t all change together. So settle them in order, slowest first, and keep what is left: a <em>smaller question</em>. Programmers call this <b>partial evaluation</b>.</p>' +
        fig(
          svg(
            900,
            300,
            'A large question shrinks at each stage as the land, then the light, then the direction become known',
            `<path d="M20 60H250V240H20Z" fill="var(--dusk)" stroke="currentColor"/><path d="M335 95H545V205H335Z" fill="var(--dusk)" stroke="currentColor"/><path d="M630 122H770V178H630Z" fill="var(--goodbg)" stroke="var(--good)"/><circle cx="855" cy="150" r="22" fill="#f0934f"/>` +
              mid(135, 110, 'The whole question', B) +
              mid(135, 138, 'land, Eye, light,') +
              mid(135, 158, 'and direction') +
              mid(135, 198, 'heights, erosion, sunlight…') +
              mid(440, 130, 'A smaller question', B) +
              mid(440, 156, '“given some light,') +
              mid(440, 176, 'what colour?”') +
              mid(700, 146, 'Smaller still', B) +
              mid(700, 167, 'a stored colour') +
              mid(855, 204, 'the pixel', B) +
              arr('M250 150H331') +
              mid(292, 46, 'the land is known') +
              `<path d="M292 54V140" stroke="currentColor" stroke-dasharray="3 5"/>` +
              arr('M545 150H626') +
              mid(588, 46, 'the light is known') +
              `<path d="M588 54V140" stroke="currentColor" stroke-dasharray="3 5"/>` +
              arr('M770 150H829') +
              mid(800, 270, 'the direction is known') +
              `<path d="M800 254V160" stroke="currentColor" stroke-dasharray="3 5"/>`,
          ),
          'Moving the Sun returns to the middle box, not the first. Turning the head with the Sun still needs only the last one.',
        ) +
        table(
          ['Knowing more lets the program…', 'For example'],
          [
            ['<b>Calculate</b> it now', 'The Sun’s position, for this date and hour'],
            ['<b>Simplify</b> it', 'Snow with a strength of zero vanishes from the formula'],
            ['<b>Leave it out</b>', 'A tree behind you needs no thought'],
            ['<b>Change what it’s made of</b>', 'A mountain becomes just the slopes that can be seen from the Eye'],
            ['<b>Stand something in for it</b>', 'A distant forest becomes a textured outline'],
            ['<b>Find a shorter route</b>', 'A search along a ray becomes one sum'],
          ],
        ) +
        '<p>The last three are the powerful ones. They don’t speed up the same work, they replace it with different work that gives the same answer. Put together, a sentence becomes a pixel like this:</p>' +
        fig(
          svg(
            900,
            330,
            'Writing becomes dependencies, which are reduced by what is known and by what is asked, and only the remainder is calculated',
            box(20, 30, 190, 74, 'What was written', 'forms and|relationships', '') +
              arr('M212 67H246') +
              box(250, 30, 190, 74, 'What needs what', 'followed back from|the query') +
              arr('M442 67H476') +
              box(480, 30, 190, 74, 'Settle the known', 'and drop what|makes no difference') +
              arr('M672 67H706') +
              box(710, 30, 170, 74, 'What is left', 'a small formula', 'good') +
              arr('M795 106V146') +
              box(690, 150, 190, 70, 'Asked by the Eye', 'this way, this finely') +
              arr('M688 185H654') +
              box(460, 150, 190, 70, 'Graphics chip', 'once for each pixel') +
              arr('M458 185H424') +
              box(230, 150, 190, 70, 'The picture', '', 'good') +
              box(460, 252, 190, 60, 'Kept for next time', '') +
              arr('M555 222V248') +
              arr('M652 282H785V224', 'if it still holds', 720, 302),
          ),
          'It starts from the query and works backwards. Whatever the query doesn’t need is never reached. <a href="#runtime">The function runtime</a> follows one real example through it, with the kernel running in the page.',
        ) +
        h3('dr-eye', 'Drawing from a fixed Eye') +
        '<p>For every pixel, Phylomorph asks: what is in this direction, and what does it look like? The land never has to be sent through the graphics chip as millions of triangles.</p>' +
        fig(
          svg(
            900,
            130,
            'A pixel becomes a direction, then the nearest surface, its colour, the air in between, and the final pixel',
            rows([
              ['Pixel', 'one of millions'],
              ['Direction', 'from the Eye'],
              ['What is there?', 'land, sea or sky'],
              ['Its colour', 'matter and light'],
              ['The air', 'haze between'],
            ])
              .map(
                ([a, b], i) =>
                  box(8 + i * 180, 30, 152, 72, a, b, '') + (i < 4 ? arr(`M${162 + i * 180} 66H${186 + i * 180}`) : ''),
              )
              .join(''),
          ),
          '“What is there?” is the slow step, so the design works hard to avoid repeating it.',
        ) +
        fig(
          svg(
            900,
            270,
            'From a fixed Eye, sightlines reach only the parts of the land not hidden by nearer ridges',
            '<path d="M70 235 210 218 300 150 372 214 470 196 590 96 668 188 744 172 842 60 890 100V262H70Z" fill="var(--dusk)"/><path d="M70 235 210 218 300 150M505 167 590 96M731 0" fill="none" stroke="var(--good)" stroke-width="6"/><path d="M300 150 372 214 470 196 505 167M590 96 668 188 744 172 842 60" fill="none" stroke="var(--coral)" stroke-width="4" stroke-dasharray="3 7"/>' +
              '<circle cx="70" cy="205" r="18" fill="var(--violet)"/>' +
              `<path d="M88 203 297 149M88 200 505 105M88 200 587 95" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".6"/>` +
              mid(70, 176, 'Eye', B) +
              txt(196, 146, 'seen', `${B} style="fill:var(--good)"`) +
              mid(430, 236, 'hidden, for now', B) +
              mid(735, 214, 'hidden, for now', B),
          ),
          'In the current mountains, only about a third of the land can ever be seen from the Eye. The rest is found once, and skipped for as long as the land keeps its shape.',
        ) +
        '<p>Because it is only ever seen from one place, a far mountain may never need to be solid: a skyline and a few layers of slope, each made finer when looked at closely. A leaf in the hand needs something quite different. Both are allowed. A reflection is a query too, and an author can ask a strange one: a river can reflect the stars at noon, and a pool can hold a mountain that is no longer there.</p>' +
        h3('dr-ways', 'Three ways to draw, one way to describe') +
        table(
          ['Way', 'Good for', 'Example'],
          [
            ['Work it out for each pixel', 'Large smooth things', 'Sky, haze, hills'],
            ['Work it out once and keep it', 'Things that rarely change', 'The shape of the land, a cast shadow'],
            ['Draw many small copies', 'Small moving things', 'Grass, leaves, birds'],
          ],
        ) +
        '<p>A form is described once. The system picks the cheapest way, and the choice must never show in the picture.</p>' +
        h3('ev-tree', 'One tree, at every size') +
        table(
          ['How wide it looks', 'What answers the query'],
          [
            ['A tenth of a pixel', 'A little added green'],
            ['5 pixels', 'An outline'],
            ['30 pixels', 'A crown and a trunk'],
            ['150 pixels', 'The main branches'],
            ['2,000 pixels', 'Single leaves, and bark'],
            ['10,000 pixels', 'Leaf veins, moss, insects'],
          ],
        ) +
        '<p>One description gives all of these. Someone still has to design a <em>beautiful</em> distant forest: no program can invent that. But choosing the right version for the moment is the same decision for trees, stars, sand and snow, so it should be made in one place.</p>' +
        h3('ca-small', 'The question worth weeks of work') +
        `<blockquote>Given a rich, stable world and one fixed Eye, how small can the remaining work become, as someone turns, zooms, notices something, or changes one relationship?</blockquote>
<p>Most of what is unusual about Phylomorph, as a piece of engineering, is an attempt to answer that.</p>` +
        table(
          ['Something can be…', 'So it needs'],
          [
            ['written down, and never looked at', 'Nothing at all'],
            ['seen directly', 'Its appearance, as finely as a pixel can show'],
            ['out of sight, but casting a shadow', 'Only where it blocks the light'],
            ['seen only in a reflection', 'A second query, from the water'],
            ['opened up and inspected', 'Its whole description'],
          ],
        ) +
        h3('ev-memory', 'Keep only what earns its keep') +
        '<p>Any answer can be kept in case it is asked again. Keeping isn’t free: it takes memory, and it can go out of date. So a result is kept only when the time it will save is more than the time it takes to make.</p>' +
        table(
          ['What can be kept', 'To use it', 'Memory'],
          [
            ['Nothing: just the formula', 'Varies', 'Almost none'],
            ['A shorter formula', 'Low', 'Very little'],
            ['An index of where to look', 'Low', 'Some'],
            ['A map of values, such as heights', 'Very low', 'Moderate'],
            ['The finished picture', 'Almost nothing', 'Large, and wrong after any change'],
          ],
        ) +
        h3('ev-jobs', 'Two kinds of author') +
        '<p>The program can’t discover every shortcut from a formula alone. So two people share the work.</p>' +
        table(
          ['Who', 'What they provide'],
          [
            ['<b>The author of a scene</b>', 'Things, and how they relate'],
            [
              '<b>The author of a library</b>',
              'What a grass or a mountain is, with hints: how far it can reach, how to find its parts quickly, what it looks like from far away and how wrong that might be',
            ],
          ],
        ) +
        '<p>The program chooses between the valid ways to answer. The scene’s author never sees the hints.</p>' +
        fold(
          'Questions this has to answer',
          ul([
            'Which inputs stay fixed for a scene, a patch, one thing, a moment, a view or a single sample?',
            'Do a check of one point and the full picture agree, within a stated tolerance?',
            'Can the program say why it kept something, what it cost to make and store, and what will make it out of date?',
          ]) +
            '<p><b>How to compare.</b> Try working directly against settled, indexed and stored versions. Turn, relight, edit the land and move a thought, each on its own. Count the time to build, first and repeat runs, the slowest cases, memory and visible error. Fewer nodes alone prove little.</p>',
        ) +
        h3('pe-rules', 'Speed') +
        '<p>The aim is 60 pictures a second on a good phone, at full sharpness, even when the phone is warm. That leaves 16.7 milliseconds for each one. Work is removed in this order:</p>' +
        ul([
          '<b>Remove it.</b> Is this work needed to make the picture?',
          '<b>Do it once.</b> Will the same answer be wanted again?',
          '<b>Do less.</b> Would a coarser answer look exactly the same here?',
          '<b>Do it faster.</b> Only now tune the code.',
        ]) +
        table(
          ['Rule', 'In practice'],
          [
            [
              '<b>Don’t compute what can’t be seen</b>',
              'Hidden land is found once, and skipped until the land changes',
            ],
            ['<b>Don’t repeat what hasn’t changed</b>', 'A still scene draws nothing at all'],
            ['<b>Never make a person wait</b>', 'A drag always answers. Detail may arrive a moment later'],
            ['<b>Never lower the quality</b>', 'Making it blurrier is not a speed improvement'],
            ['<b>Judge a warm phone</b>', 'Phones slow down as they heat up, so that is the normal case'],
          ],
        ) +
        '<p id="pe-soft">“Never lower the quality” applies to the finished picture. While the view is moving, the finest detail may arrive a moment late. Everything else has to match already: shape, position, colour, brightness and how much of each thing there is. At rest it always reaches full sharpness.</p>' +
        h3('ap-limits', 'The limits are what make it possible') +
        '<p>Each of these looks like something given up. Each one buys something larger.</p>' +
        table(
          ['Limit', 'What it gives', 'What it costs'],
          [
            [
              '<b>The Eye never moves</b>',
              'Hidden land is found once, and stays found until the land changes. Land can be stored finely nearby and coarsely far away',
              'No walking. A new place is a new scene',
            ],
            [
              '<b>A description only describes</b>',
              'It can be reordered, split, kept or skipped safely',
              'Anything with a memory, such as ink that answers a finger, needs a separate place',
            ],
            [
              '<b>No open-ended loops</b>',
              'Every picture is certain to finish, and can’t get stuck in a loop',
              'Grass and forests need another way to be described',
            ],
            [
              '<b>One number for each living thing</b>',
              'A whole forest saves in a few characters, and never changes by itself',
              'A different-looking tree means a different number or a written change',
            ],
            [
              '<b>Phone first</b>',
              'What works there works anywhere',
              'Methods that suit large computers are ruled out',
            ],
            [
              '<b>Quality is never lowered</b>',
              'Forces the search for work to remove',
              'Some things simply have to wait for a better idea',
            ],
            [
              '<b>Nature is a library</b>',
              `Anything can be ${link('painting', 'painted against nature')}`,
              'Consequences that physics would give for free must be described',
            ],
            ['<b>WebGPU only</b>', 'One way to draw, done well', 'Older browsers see an explanation, not a scene'],
          ],
        ) +
        h3('ap-signs', 'How to tell it’s going well') +
        '<p>Hundreds of lines of careful machinery for a small gain in speed means an opportunity was missed. Finding a fact about this world that <em>deletes</em> hundreds of lines, removes work and makes scenes easier to write means something true was found. The fixed Eye was one. There are probably more.</p>',
    },
    {
      kind: 'mid',
      id: 'ru-mid',
      body:
        decision('ap-count') +
        decision('ap-break') +
        decision('ca-show') +
        decision('ev-stage') +
        decision('ev-keep') +
        decision('ev-ask') +
        decision('ev-live') +
        decision('ar-doc') +
        decision('ar-names') +
        decision('ar-swap') +
        decision('ar-origin') +
        decision('dr-grass') +
        decision('dr-holes') +
        decision('dr-tag') +
        decision('dr-old') +
        decision('pe-eye') +
        decision('pe-worker') +
        decision('pe-one'),
    },
    {
      kind: 'from',
      id: 'ru-now',
      body:
        table(
          ['Part', 'Today'],
          [
            ['The Eye never moves', '<b>Built</b> and relied on everywhere'],
            ['Hidden land skipped', '<b>Built</b> About two thirds of the mountains are never considered'],
            ['A still scene costs nothing', '<b>Built</b>'],
            ['Follow back from the query, and drop the rest', '<b>Built</b> The kernel does it'],
            ['Settle what can be settled once for each change', '<b>Built</b> The kernel does it'],
            ['Turn what is left into a program for the graphics chip', '<b>Built</b> The kernel does it'],
            ['Moving the Sun reuses the land', '<b>Built</b> for mountains and headland'],
            ['Separate finding a surface from colouring it', '<b>Partly</b> Arranged by hand, in two scenes'],
            ['Keep a result, and know when it is out of date', '<b>Partly</b> Arranged by hand'],
            ['Work out which land can ever be seen', '<b>Partly</b> By a method written for land alone'],
            ['Turning reuses earlier work', '<b>None</b> Both drawing stages repeat'],
            ['Redo only the part of the picture that changed', '<b>None</b>'],
            ['Settle by place, by light or by view automatically', '<b>None</b>'],
            ['Scenes written in a language', '<b>None</b>'],
            ['Moving things', '<b>None</b> The method is untested on them'],
          ],
        ) +
        '<p>That difference is the honest measure of progress. The more of this table the kernel does by itself, the closer the idea is to being true.</p>' +
        h3('ru-counts', 'Work, counted') +
        '<p>Counting the nodes in Arising’s own formulas shows how much each idea already saves.</p>' +
        steps('Headland colour, worked out from nothing', 1652, 1652, 'coral') +
        steps('The same, once the surface is known', 621, 1652, 'good') +
        `<p class="cap">Nodes for each pixel.</p>` +
        table(
          ['In First light, the simplest scene', 'Nodes'],
          [
            ['In the whole formula', '474'],
            ['Found to be useless, and dropped', '40'],
            ['Done once for each change', '86'],
            ['Left for every pixel', '176'],
            ['Extra when the view turns', '0'],
            ['Extra when the Sun moves', '79'],
          ],
        ) +
        '<p>These count operations. They aren’t timings, and some are skipped as the picture is drawn.</p>' +
        h3('pe-now', 'Time, on a phone') +
        '<div class="bars">' +
        ms('Headland, drawn from nothing', 24.7, 'var(--coral)') +
        ms('Headland, with its surfaces kept', 2.25) +
        ms('Mountains, turning, before the hidden-land table', 14.6) +
        ms('Mountains, turning', 9.73) +
        ms('Mountains, moving the Sun', 1.91) +
        '</div><p class="cap">Milliseconds of graphics time for one picture, typical value, on one recent iPhone at full resolution. The upright line is the 16.7 limit.</p>' +
        ul([
          '<b>Moving the Sun is almost free,</b> because the surfaces are kept.',
          '<b>Turning the mountains leaves 7.0 ms.</b> Shadows, grass, water and thoughts must share it.',
          '<b>These are short tests.</b> Sustained speed on a warm phone is unknown, and the main scene, The Eye, has never been timed on a phone.',
        ]) +
        h3('dr-now', 'How a picture is drawn today') +
        fig(
          svg(
            900,
            130,
            'Today: find each surface and keep it, then colour every pixel from what was kept',
            box(10, 25, 270, 82, '1. Find', 'what each pixel sees,|using the hidden-land table', 'good') +
              arr('M282 66H316') +
              box(320, 25, 250, 82, 'Keep', 'surface and distance,|16 bytes a pixel') +
              arr('M572 66H606') +
              box(610, 25, 280, 82, '2. Colour', 'land, sea, sky and haze', 'good'),
          ),
          'Moving the Sun repeats only stage 2. Turning repeats both.',
        ) +
        table(
          ['Detail', 'Today'],
          [
            ['Graphics', 'WebGPU only. A browser without it sees an explanation'],
            ['Shapes drawn', 'A single triangle that covers the screen, and the colour of every pixel is calculated'],
            ['Land', '556 directions by 913 distances around the Eye'],
            ['Checking', 'The land is computed a second time in Rust, and compared'],
            ['Lens', 'Ordinary perspective, normally from 5° to a wide view. Others remain for study'],
          ],
        ) +
        h3('ar-now', 'Four programs on one good core') +
        fig(
          svg(
            900,
            350,
            'Four separate programs sit on one shared kernel; edits, notes and settings are stored separately',
            rows([
              ['Simple sky', 'First light, Two moons'],
              ['Day and night', 'real Sun, Moon, stars'],
              ['Headland', 'land and sea'],
              ['Mountains', 'two ranges, the Eye'],
            ])
              .map(([t, s], i) => box(10 + i * 222, 20, 206, 76, t, s, 'bad') + arr(`M${113 + i * 222} 98V146`))
              .join('') +
              box(
                10,
                150,
                872,
                66,
                'Shared kernel',
                'expressions, written in Rust, that also become graphics code',
                'good',
              ) +
              txt(10, 254, 'And beside them:', B) +
              rows([
                ['Moons', 'undo, not saved'],
                ['Land sliders', 'no undo, not saved'],
                ['Thoughts', 'saved'],
                ['Settings', 'saved'],
              ])
                .map(([t, s], i) => box(10 + i * 222, 268, 206, 66, t, s, i > 1 ? 'good' : 'bad'))
                .join(''),
          ),
          'Orange marks what the changes above address. Each program has its own inputs, its own lists of numbers and its own drawing code.',
        ) +
        ul([
          '<b>Good:</b> the kernel is small and clear, and its formulas mean the same thing on the processor and the graphics chip.',
          '<b>Good:</b> an edit to a moon is all or nothing, and an error names the exact field.',
          '<b>Weak:</b> adding a kind of form means editing a large function.',
        ]) +
        h3('ev-lesson', 'A lesson worth keeping') +
        '<p>In Bedrock, remembering the <em>distance</em> to the land skipped more than 99% of the searching, and made no measurable difference on the phone: 9 milliseconds before and after. Remembering the <em>colour</em> cut the same picture from 2.56 to 0.90 milliseconds on a desktop computer. Settling something early only helps if it removes the slow part. That can only be learned by measuring.</p><p>Older versions show why this matters. Landfall spent weeks making its meadow cheaper without losing its look. Most blades it prepared were thrown away before reaching the screen.</p>',
    },
  ],
};
