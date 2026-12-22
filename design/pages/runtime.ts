import { arr, box, fig, h3, link, svg, table, ul } from '../lib.ts';
import type { Page } from '../page.ts';

// Every fact here is from the code. The graph and compiling: crates/arising/src/expr.rs (push folds fixed
// numbers, compile drops, sorts and gives slots); each picture: scalar.rs (update); the chip's program:
// lower.rs; the Sun's glow: day.rs solar(). The numbers for the glow were measured by compiling the
// trimmed example below through the kernel (17 steps kept, 1 dropped, 2 on the processor, 8 on the chip).
// Agreement: src/arising/field-test.js (max8Bit <= 1).
const ol = (a: string[]) => `<ol>${a.map((x) => `<li>${x}</li>`).join('')}</ol>`;

const pre = (t: string, c: string) =>
  `<figure><pre tabindex="0"><code>${t.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</code></pre><figcaption>${c}</figcaption></figure>`;

const GLOWOUT =
  '<table><tbody><tr><th>Whole-picture steps redone</th><td>…</td></tr><tr><th>Sent to the graphics chip</th><td>slot 0: …<br>slot 1: …<br>slot 2: …</td></tr><tr><th>Pixel steps</th><td>…</td></tr><tr><th>Compiling kept</th><td>…</td></tr></tbody></table>';

const live = (kind: string, inner: string, first = '<p>Starting the kernel…</p>') =>
  `<div class="live" data-example="${kind}"><p class="live-head"><b>Try it.</b> This runs the real kernel, here in the page.</p>${inner}<div class="live-out" role="status">${first}</div></div>`;

const slider = (k: string, label: string, min: number, max: number, v: number) =>
  `<label class="live-slider"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" value="${v}"><output></output></label>`;

const pic = (k: string, cap: string, w = 240, h = 150) =>
  `<figure><canvas data-k="${k}" width="${w}" height="${h}"></canvas><figcaption>${cap}</figcaption></figure>`;

const st = (n: string, b: string) => `<g data-step="${n}">${b}</g>`;

const KEYS =
  'Green: worked out once for the whole picture, on the processor. Violet: worked out for every pixel, on the graphics chip.';

export const page: Page = {
  id: 'runtime',
  title: 'The function runtime',
  summary: 'How the kernel actually runs: an expression, compiled, worked out on demand.',
  short: {
    idea: 'A scene is one graph of small calculations. It is compiled once, worked out only where something changed, and gives the same answer on the processor and the graphics chip.',
    example:
      'Move the hour. The Sun and the sky are worked out again, 2,160 bytes go to the chip, and the mountains are left alone.',
    today: 'Built and checked, by hand. Only programmers can write a graph.',
    now: 'the most finished part',
  },
  weak: {
    grade: 3,
    text: 'The processor and the chip are checked to agree only when someone runs the benchmark, on the devices they have. A new operation could disagree on a phone, and nothing would say so.',
    settle: { id: 're-checks', label: 'what gets checked' },
  },
  parts: [
    {
      kind: 'to',
      id: 'rt-to',
      title: 'Proposed: write it once, work out only what is needed',
      body:
        `<p class="lead">A scene is a recipe of small calculations. The runtime is the machine that cooks it: it throws away what isn’t needed, does the parts that are the same everywhere once, and leaves only the rest to be done for each pixel.</p>
<p>This page follows one real example through that machine, step by step, with the numbers it produced. It is the working half of ${link('language', 'Writing a scene')} and ${link('evaluation', 'How it runs')}.</p>` +
        h3('rt-short', 'The whole thing in five steps') +
        fig(
          svg(
            900,
            180,
            'Write, build, compile, then for each picture the processor updates and the graphics chip draws',
            box(10, 40, 160, 90, '1. Write', 'a scene|Rust today,|the language later') +
              arr('M170 85H188') +
              box(192, 40, 160, 90, '2. Build', 'a recipe of|small steps,|a graph') +
              arr('M352 85H370') +
              box(374, 40, 160, 90, '3. Compile', 'trim it and|sort it,|once') +
              arr('M534 85H552') +
              box(556, 40, 160, 90, '4. Each picture', 'the processor|redoes what|changed', 'good') +
              arr('M716 85H734') +
              box(738, 40, 152, 90, '5. Draw', 'the graphics|chip colours|every pixel', 'half'),
          ),
          'Steps 1 to 3 happen once, when the scene is made. Steps 4 and 5 happen for every picture, up to sixty times a second.',
        ) +
        ol([
          '<b>Write.</b> Someone describes the scene: “a golden glow around the Sun, stronger when the Sun is high”.',
          '<b>Build.</b> That description becomes a <em>graph</em>: small steps such as “multiply”, “mix two colours” or “the angle between two directions”, joined by arrows that say which step uses which answer.',
          '<b>Compile.</b> Once, the graph is trimmed and sorted: steps nobody uses are thrown away, and each remaining step is marked as either the same for the whole picture, or different for every pixel.',
          '<b>Each picture.</b> The computer’s main processor redoes only the whole-picture steps whose inputs changed, such as the Sun’s height when the hour moves, and sends the answers to the graphics chip.',
          '<b>Draw.</b> The graphics chip runs the per-pixel steps for every pixel at once, using those answers.',
        ]) +
        h3('rt-words', 'Six words this page uses') +
        table(
          ['Word', 'Means', 'In the example'],
          [
            ['<b>Step</b>', 'One small calculation', '“the angle between this pixel’s direction and the Sun”'],
            [
              '<b>Graph</b>',
              'All the steps of a scene, with arrows from each answer to the steps that use it',
              'the Sun’s glow is 17 steps',
            ],
            [
              '<b>Input</b>',
              'A value that comes from outside the scene, and can change between pictures',
              'where the Sun is; where the Eye looks',
            ],
            [
              '<b>Whole-picture step</b>',
              'A step whose answer is the same for every pixel. Done once a picture, by the processor',
              'the Sun’s height',
            ],
            [
              '<b>Pixel step</b>',
              'A step whose answer differs from pixel to pixel. Done for every pixel, by the graphics chip',
              'how far this pixel is from the Sun',
            ],
            [
              '<b>Slot</b>',
              'A numbered place where the processor leaves an answer for the graphics chip to read',
              'slot 2 holds 0.8',
            ],
          ],
        ) +
        '<p>The <b>processor</b> is the computer’s main chip, which runs everything else. The <b>graphics chip</b> does the same small job for millions of pixels at once. Everything here is about giving each of them the right work.</p>' +
        h3('rt-lang', 'Where the language comes in') +
        `<p>The ${link('language', 'scene language')} is how an author will write a scene. The runtime is what works the scene out. They meet in the graph: every line of the language turns into a handful of steps, and the runtime never sees the language itself, only the graph.</p>` +
        fig(
          svg(
            900,
            250,
            'A line of the scene language, or Rust code today, becomes the same graph, which the runtime works out',
            box(20, 30, 290, 70, 'The scene language', 'part glow = halo { … }|planned, not built yet', 'open') +
              box(20, 150, 290, 70, 'Rust code', 'a.mix(sky, gold, …)|what programmers write today') +
              arr('M310 65 376 110') +
              arr('M310 185 376 140') +
              box(380, 90, 190, 70, 'The graph', 'the same, whichever|way it was written') +
              arr('M570 125H616') +
              box(620, 90, 260, 70, 'The runtime', 'compiles it once,|works it out each picture', 'good'),
          ),
          'The language isn’t built yet. Today programmers build the same graphs by calling the steps directly in Rust. The runtime can’t tell the difference, so it can be finished first, and the language put on top.',
        ) +
        table(
          ['The language has…', 'It becomes, in the graph', 'For example'],
          [
            ['A fixed value', 'a step that always gives the same answer', '<code>30cm</code>, <code>gold</code>'],
            ['A value from outside', 'an input', '<code>sun</code>, the hour, a breath'],
            ['A function', 'a few steps joined together', '<code>1 - 0.5 * shade.depth</code> is two steps'],
            [
              'An object',
              'a group of steps, built by one function',
              'a <code>halo</code> is the 10 steps of the glow below',
            ],
            [
              'A name used elsewhere',
              'an arrow',
              '<code>shade.depth</code> in the meadow is an arrow from the shade’s steps',
            ],
          ],
        ) +
        h3('rt-meadow', 'One line of the language, as a graph') +
        `<p>The ${link('ln-sketch', 'language page')} has the line <code>height = 30cm * (1 - 0.5 * shade.depth)</code>: grass is up to half as tall where the shade is deep. It becomes four steps:</p>` +
        fig(
          svg(
            900,
            170,
            'shade.depth, times 0.5, one minus that, times 30 cm, gives the grass height',
            box(10, 50, 170, 64, 'shade.depth', 'differs from|place to place', 'half') +
              arr('M180 82H216') +
              box(220, 50, 130, 64, '× 0.5', '', 'half') +
              arr('M350 82H386') +
              box(390, 50, 140, 64, '1 − that', '', 'half') +
              arr('M530 82H566') +
              box(570, 50, 140, 64, '× 30 cm', '', 'half') +
              arr('M710 82H746') +
              box(750, 50, 140, 64, 'grass height', 'in this place', 'half'),
          ),
          'All four are pixel steps: each reads the shade’s depth, which differs from place to place, so each must be done again for every place seen.',
        ) +
        '<p>Now suppose the author writes <code>shade.depth</code> as a fixed <code>0</code>. The steps are worked out the moment they are built: <code>0.5 × 0 = 0</code>, <code>1 − 0 = 1</code>, <code>30cm × 1 = 30cm</code>. The whole line becomes the single fixed value <code>30cm</code>, and nothing is left to do for any picture or any pixel.</p>' +
        live(
          'meadow',
          `<div class="pics">${pic('cpu', 'The grass height across a meadow, worked out by the processor. Brighter is taller.', 480, 60)}</div><label class="live-check"><input type="checkbox" data-k="fixed"> Make <code>shade.depth</code> the fixed number 0</label><pre class="live-code" data-k="code"></pre>`,
        ) +
        h3('rt-glow', 'The example: the Sun’s glow') +
        '<p>The rest of this page follows one real piece of the sky in Arising: the golden glow around the Sun. In the language it might one day be written like this:</p>' +
        pre(
          'part glow = halo { around = sun   colour = gold   strength = 0.35 * sun.height }',
          '<b>A sketch</b>, in the spelling of the language page. Not running code.',
        ) +
        '<p>Today it is written in Rust. This is the glow, trimmed from <code>solar()</code> in <code>crates/arising/src/day.rs</code>. Each line builds one or two steps; nothing is worked out yet.</p>' +
        pre(
          `let sun    = a.input3(0, "sun direction");     // where the Sun is
let centre = a.input3(1, "where the Eye looks");
let ray    = a.norm(a.minus(centre, a.pixel())); // this pixel's direction
let angle  = a.acos(a.dot(ray, sun));          // angle to the Sun
let glow   = a.exp(a.mul(a.f(-4.), angle));    // 1 at the Sun, then fading
let strength = a.mul(a.f(1.6), a.y(sun));     // more when the Sun is high
let clouds = a.input(2, "cloud cover");        // written, never used
let colour = a.mix(sky_blue, gold, a.mul(glow, strength));`,
          'Trimmed from the real sky, which works out each pixel’s direction from three more inputs, and blends the glow into the air. This is exactly the graph the boxes below run.',
        ) +
        fig(
          svg(
            900,
            440,
            'The graph of the Sun’s glow. Inputs at the top, the colour at the bottom, cloud cover unused',
            st('sun', box(20, 20, 190, 56, 'sun direction', '(0, 0.5, 0.87)', 'good')) +
              st('centre', box(240, 20, 170, 56, 'where the Eye looks', '(120, 75, 120)', 'good')) +
              box(440, 20, 170, 56, 'this pixel', 'its position', 'half') +
              st('clouds', box(690, 20, 190, 56, 'cloud cover', 'nothing uses it', 'open')) +
              st('height', box(20, 130, 190, 56, 'the Sun’s height', '0.5', 'good')) +
              st('strength', box(20, 240, 190, 56, '× 1.6', '= 0.8', 'good')) +
              st('ray', box(340, 130, 200, 56, 'which way it looks', 'from the Eye', 'half')) +
              st('angle', box(340, 240, 200, 56, 'angle to the Sun', 'different everywhere', 'half')) +
              st('glow', box(600, 240, 170, 56, 'glow', 'e to the −4 × angle', 'half')) +
              st('colour', box(560, 355, 320, 56, 'the colour', 'mix blue and gold by glow × 0.8', 'half')) +
              arr('M115 76V126') +
              arr('M115 186V236') +
              arr('M325 76 420 126') +
              arr('M525 76 460 126') +
              arr('M440 186V236') +
              arr('M200 76 360 236') +
              arr('M540 268H596') +
              arr('M685 296V351') +
              arr('M210 280 556 380'),
          ),
          `${KEYS} Dashed: thrown away when compiled. Move a slider below, and the steps it redoes light up.`,
        ) +
        live(
          'glow',
          `<div class="pics">${pic('cpu', 'Worked out by the processor, pixel by pixel')}${pic('gpu', 'Drawn by the graphics chip')}</div>${slider('el', 'The Sun’s height', -15, 30, 20)}${slider('look', 'Look left or right', -60, 60, 0)}${slider('clouds', 'Cloud cover', 0, 100, 0)}`,
          GLOWOUT,
        ) +
        h3('rt-kinds', 'Three kinds of value') +
        '<p>Every step gives back one of three kinds of value, and every step says which kinds it takes. Rust checks this while the scene is being written, before anything runs.</p>' +
        table(
          ['Kind', 'What it holds', 'In the glow'],
          [
            ['<b>A number</b>', 'one number', 'the Sun’s height, 0.5; the strength, 0.8; −4'],
            ['<b>A vector</b>', 'three numbers', 'the Sun’s direction (0, 0.5, 0.87); gold (1, 0.85, 0.55)'],
            ['<b>Yes or no</b>', 'true or false', 'is the Sun above the horizon? (in the real sky)'],
          ],
        ) +
        '<p>A mistake of kind is caught at once. Writing <code>a.mix(sky_blue, gold, sun)</code> asks to mix by a <em>direction</em> where an <em>amount</em> is needed, and Rust refuses: <code>expected F, found V</code> (a number was expected, a vector was given). The language will need the same check, and say it in words an author understands.</p>' +
        h3('rt-compile', 'Compiling: four jobs, done once') +
        '<p>When the graph is finished it is compiled once. The kernel does four jobs, and none needs a person.</p>' +
        table(
          ['Job', 'What it does', 'In the glow'],
          [
            [
              '<b>1. Work out fixed parts at once</b>',
              'A step whose inputs are all fixed is replaced by its answer as soon as it is built',
              'the meadow line above, when the shade is 0',
            ],
            [
              '<b>2. Throw away what nobody uses</b>',
              'Follow the arrows back from the final colour. Every step not reached is dropped',
              'cloud cover: 18 steps built, 17 kept',
            ],
            [
              '<b>3. Sort the rest</b>',
              'A step that reads the pixel, or reads a step that does, is a pixel step. Every other step is a whole-picture step',
              '2 whole-picture steps, 8 pixel steps (the other 7 are inputs and fixed values)',
            ],
            [
              '<b>4. Write the chip’s program</b>',
              'The pixel steps are written out in WGSL, the language graphics chips run. Each answer the chip needs from the processor gets a slot',
              '3 slots: the Sun, where the Eye looks, and 0.8',
            ],
          ],
        ) +
        fig(
          svg(
            900,
            300,
            'The processor leaves three answers in three slots; the chip’s program reads them for every pixel',
            box(20, 30, 300, 60, 'sun direction', '(0, 0.5, 0.87)', 'good') +
              box(20, 120, 300, 60, 'where the Eye looks', '(120, 75, 120)', 'good') +
              box(20, 210, 300, 60, 'the Sun’s height × 1.6', '0.5 × 1.6 = 0.8', 'good') +
              box(600, 30, 280, 240, 'the chip’s program', 'runs for every pixel,|reading slots 0, 1 and 2', 'half') +
              arr('M320 60H596', 'slot 0', 458, 50) +
              arr('M320 150H596', 'slot 1', 458, 140) +
              arr('M320 240H596', 'slot 2', 458, 230),
          ),
          'The border between the two halves. Only three small answers cross it, whatever the size of the screen.',
        ) +
        '<p>This is the chip’s program that the kernel wrote for the glow. Only the comments are ours, and the numbering is the kernel’s:</p>' +
        pre(
          `let n0  = bindings[0].xyz;          // slot 0: the Sun's direction
let n1  = bindings[1].xyz;          // slot 1: where the Eye looks
let n3  = n1 - sample_point;        // from this pixel to the centre
let n4  = safe_normalize(n3);       // which way this pixel looks
let n7  = bindings[2].x;            // slot 2: 0.8, worked out by the processor
let n11 = dot(n4, n0);
let n12 = acos(clamp(n11, -1.0, 1.0)); // the angle to the Sun
let n14 = -4.0f * n12;
let n15 = exp(n14);                 // the glow
let n16 = n15 * n7;
let n17 = mix(vec3f(0.1f, 0.2f, 0.55f), vec3f(1.0f, 0.85f, 0.55f), n16);
return n17;                         // this pixel's colour`,
          'Eight pixel steps, one line each. Cloud cover isn’t here at all. The Sun’s height isn’t worked out here either: it arrives finished, in slot 2.',
        ) +
        h3('rt-picture', 'Each new picture') +
        '<p>For every picture, the page gathers its inputs (where the Eye looks, the screen’s size, the date, the hour and the place) and hands them to the kernel. The kernel remembers every answer from the last picture, and redoes a whole-picture step only if something it reads has changed. It sends a slot only if its numbers changed. Measured on the glow:</p>' +
        fig(
          svg(
            900,
            170,
            'Four kinds of new picture, and the work each causes',
            box(10, 30, 200, 110, 'Nothing changes', 'worked out: 0|sent: nothing') +
              box(230, 30, 200, 110, 'The view turns', 'worked out: 0|sent: slot 1|(where the Eye looks)', 'good') +
              box(450, 30, 200, 110, 'The Sun moves', 'worked out: 2|sent: slots 0 and 2|0.8 becomes 0.64', 'good') +
              box(670, 30, 220, 110, 'The clouds change', 'worked out: 0|sent: nothing|nothing uses them'),
          ),
          'Turning the view changes only an input the chip reads, so the processor has nothing to redo. Moving the Sun redoes the two steps that read it.',
        ) +
        '<p>The graphics chip still colours every pixel of each new picture. That part is fast, because it was sorted to be. Changing a value never changes the chip’s program: the kernel’s own test checks that the program is unchanged after its inputs change. Only a new graph, such as a second moon added to the sky, needs a new program, and that is built in the background while the old picture stays up.</p>' +
        '<p>The same counts, for the whole of Arising’s mountain scene:</p>' +
        table(
          ['When…', 'Sent to the graphics chip'],
          [
            ['nothing changes', '<b>0 bytes</b>'],
            ['the hour or the snow line moves', '<b>2,160 bytes</b> of slots'],
            ['the Eye turns or zooms', '<b>2,352 bytes</b>: the slots, and the land’s distances worked out again'],
            ['the land is raised', '<b>3.3 million bytes</b>: its picture of heights is made again, in about 16 ms'],
          ],
        ) +
        h3('rt-skip', 'Three ways work is skipped') +
        table(
          ['Skipped…', 'How', 'Example'],
          [
            ['<b>Never built</b>', 'Dropped while compiling, because nothing uses it', 'cloud cover in the glow'],
            [
              '<b>Not redone</b>',
              'Kept from the last picture, because nothing it reads changed',
              'the Sun’s height, while the view turns',
            ],
            [
              '<b>Not done for this pixel</b>',
              'A test around a group of pixel steps. Where the test fails, the whole group is skipped',
              'at night, the glow',
            ],
          ],
        ) +
        '<p>The last one, in the real sky. <code>h</code> is the Sun’s height. If the Sun is more than about 11° below the horizon, every pixel skips the whole glow, and keeps the plain air:</p>' +
        pre(
          `a.when(a.less(a.f(-0.2), h), air, || {
    // ...the glow: the angle, the core, the halo, and their colours...
})`,
          'From <code>solar()</code> in <code>day.rs</code>. On the chip it becomes an <code>if</code>. The processor skips it in the same way when it works out a pixel.',
        ) +
        live(
          'night',
          `<div class="pics">${pic('cpu', 'The glow, with the night test around it')}</div>${slider('el', 'The Sun’s height', -30, 30, 10)}`,
        ) +
        h3('rt-who', 'Who does what') +
        fig(
          svg(
            900,
            250,
            'The page asks, Rust compiles and does the whole-picture steps, the graphics chip does the pixel steps',
            box(20, 80, 250, 100, 'The page', 'JavaScript: the menus,|the touches, the clock;|gathers the inputs') +
              arr('M270 130H330', 'inputs', 300, 118) +
              box(
                334,
                80,
                230,
                100,
                'The kernel',
                'Rust, run in the browser|as WebAssembly: the graph,|whole-picture steps',
                'good',
              ) +
              arr('M564 130H624', 'slots', 594, 118) +
              box(628, 80, 252, 100, 'The graphics chip', 'WGSL, written by|the kernel:|the pixel steps', 'half'),
          ),
          'Only the inputs and the slots cross between them. The page never learns how a pixel is coloured, and the kernel never learns what a menu is.',
        ) +
        '<p>The kernel can also work out a single pixel by itself, without the chip. It does that to turn a touch on the screen into a direction in the world, and to check the chip’s work.</p>' +
        h3('rt-agree', 'Checking the processor and the chip agree') +
        '<p>The chip’s program and the processor’s steps come from one graph, so they should give the same colours. A test makes sure:</p>' +
        fig(
          svg(
            900,
            230,
            'The chip draws, 32 points are read back, Rust works out the same 32 points, and each colour must match within one step in 255',
            box(20, 20, 300, 70, 'The graphics chip', 'draws a test picture', 'half') +
              box(20, 140, 300, 70, 'The kernel, in Rust', 'works out the same 32 points', 'good') +
              arr('M320 55 556 100', '32 points read back', 440, 60) +
              arr('M320 175 556 135') +
              box(560, 80, 320, 80, 'Compare', 'every colour within|1 step in 255', 'bad'),
          ),
          'Colours are stored as steps from 0 to 255. One step is the smallest difference a picture can hold.',
        ) +
        live(
          'agree',
          `<div class="pics">${pic('cpu', 'The processor')}${pic('gpu', 'The graphics chip')}</div>${slider('el', 'The Sun’s height', -15, 30, 12)}<p><button type="button" data-k="compare">Compare every pixel</button></p>`,
        ) +
        '<p>A second check moves a brush across a strip of 256 points, and compares them at three moments. The test runs from a scene’s benchmark, on whatever device the page is open on. It is not part of the check that runs on every change.</p>',
    },
    {
      kind: 'mid',
      id: 'rt-mid',
      title: 'What is still open',
      body:
        '<p>The machine above is built, and checks itself when asked. Four things about it are open. None blocks the work that is done.</p>' +
        ul([
          '<b>The agreement is checked by hand.</b> It runs when someone opens the benchmark, on the devices they have. A new step could disagree on a phone, and nothing would say so until then.',
          `<b>A larger split is still made by hand.</b> The kernel sorts whole-picture from pixel steps by itself. But finding a surface once and colouring it many times, as the land does when its heights are baked into a picture, was arranged by hand for two scenes. Whether a program can find that split is ${link('ev-stage', 'still a hope')}.`,
          '<b>A new graph needs a new program.</b> It is built in the background, so nothing freezes, but how long that takes on a warm phone hasn’t been measured.',
          '<b>Only three kinds of value.</b> There are no lists, and no pictures as values. The land’s picture of heights is read through one special step.',
        ]),
    },
    {
      kind: 'from',
      id: 'rt-from',
      body:
        '<p>The runtime is the most finished part of Arising.</p>' +
        table(
          ['Part', 'Today'],
          [
            ['Building a graph, compiling it, writing the chip’s program', '<b>Built</b>'],
            ['Sorting whole-picture from pixel steps', '<b>Built</b> By itself'],
            ['Redoing and sending only what changed', '<b>Built</b> A still picture sends nothing'],
            ['The processor and the chip agreeing', '<b>Built</b> Within one step in 255, checked by hand'],
            ['Separating a surface from its colour', '<b>Partly</b> By hand, for two scenes'],
            ['Writing a scene in the language', '<b>None</b> Programmers build graphs in Rust'],
          ],
        ) +
        `<p>Nobody but a programmer can write a graph yet. ${link('language', 'Writing a scene')} is where that changes.</p>`,
    },
  ],
};
