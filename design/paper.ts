import fs from 'node:fs';
import { searchTheDesign, shell } from './shore.ts';

/** The pictures of /paper/, the newest first: the file, its size, what is seen, and what it shows. */
const PICTURES: [file: string, alt: string, caption: string][] = [
  [
    'closed',
    'The meadow in broad green sheets, plain dark pines, boulders in two greys, and faceted snowy mountains.',
    '<b>12:00. Cut again after a review.</b> Every shape is closed and flat. Rocks and mountains have a lighter paper and a darker one for the side turned from the light. Each canopy is one colour. No blades of grass, no leaves.',
  ],
  [
    'closed-night',
    'The same view at night, in dark blues, with glowing lines on the rocks and an aurora above.',
    '<b>11:59. The same at night.</b> The canopies here still end in a straight line, which the picture above has mended.',
  ],
  [
    'closed-river',
    'A blue river between smooth green banks, with round clumps of reeds and flat-topped trees.',
    '<b>12:00. The river.</b> The banks are smooth, and the reeds are plain clumps.',
  ],
  [
    'pines',
    'The opening again, the pines now with points and separate boughs along their edges.',
    '<b>11:49. Sharper pines.</b> They are cut closer to their own boughs. The small holes in them are still to go.',
  ],
  [
    'day',
    'The meadow, pines, boulders, a seated person and snowy mountains, all as sheets of cut paper under a real sky.',
    '<b>11:41. The opening, by day.</b> Snow lies on the mountains in patches with rock showing between, each a paper with its own small shadow. Flowers are in the meadow. The stone keeps its glowing lines.',
  ],
  [
    'night',
    'The same view at night, the paper dark blue, with an aurora and stars above and glowing lines on the rocks.',
    '<b>11:42. The same, at ten at night.</b> The sky, the stars and the aurora are the scene’s own. The rocks glow as they do there.',
  ],
  [
    'river',
    'A blue paper river between green banks, with flat-topped trees and low hills under a cloudy sky.',
    '<b>11:42. Turned round to the river.</b> The water is a blue sheet lying under the land.',
  ],
  [
    'round',
    'Tall cypress shapes and round-topped trees leaning as a wide lens shows them, with the river to the right.',
    '<b>11:43. A wide view behind you.</b> Before this one, a tree or a rock close behind you was stretched over the whole picture. That is mended.',
  ],
  [
    'first',
    'A first version: the same scene in paper with smooth trees, and some rocks in bright magenta.',
    '<b>11:33. The very first picture.</b> Magenta marks the rocks whose colour was not yet asked for in the right way.',
  ],
  [
    'scene',
    'The scene as it is drawn without a look: detailed pines, a flowering meadow and rocky, snowy mountains.',
    '<b>What it is cut from.</b> The scene as it is, for comparison.',
  ],
];
const pictures = PICTURES.map(
  ([file, alt, caption], i) =>
    `<figure><a href="${file}.jpg"><img src="${file}.jpg" width="1400" height="900" alt="${alt}"${i > 0 ? ' loading="lazy"' : ''}></a><figcaption>${caption}</figcaption></figure>`,
);

export const paper = () =>
  shell({
    title: 'Cut paper · Phylomorph',
    description: 'The scene as sheets of cut paper under a real sky: pictures and progress.',
    head: '<link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `<span class="label">Cut paper</span><ul><li><a href="#try">Try it</a></li><li><a href="#pictures">Pictures</a></li><li><a href="#stands">Where it stands</a></li></ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li></ul>`,
    main: `<article class="doc"><div class="head"><p class="lab">Work in progress · 31 December 2026</p>
<h1>Cut paper</h1><p>The scene as sheets of coloured paper, each with a little shadow on what lies behind it, under the same real sky.</p></div>
<h2 id="try">Try it</h2>
<p><a href="../arising/?eye">Open Arising</a>, type <code>look { style = "paper" }</code> in the bar at the bottom, and press Say. The panel <b>Forms</b> has it too, under <b>Look</b>. It takes some seconds to cut the scene the first time. Then turn, and look up and down.</p>
<h2 id="pictures">Pictures, the newest first</h2>
${pictures.join('\n')}
<h2 id="stands">Where it stands</h2>
<h3>Works now</h3>
<ul><li>The land in 18 sheets, one behind another, with rock, snow, woods and water as papers laid in them.</li>
<li>Trees, rocks and the person, each cut from its own outline in the scene. The person still moves and breathes.</li>
<li>Tight shadows that fall away from the sun or the moon, on forms and near land and never on the sky.</li>
<li>Near sheets are dark and far ones pale. The meadow’s beds have their flowers’ own colours.</li>
<li>The scene’s own sky, unchanged: clouds, moon, stars and aurora.</li></ul>
<h3>What it costs</h3>
<p>On this Mac, at 1400 × 900 and turning all the time, a picture takes 2.9 ms, and the scene as it is takes 6.4 ms. Some 1.3 ms of each is there even when nothing is drawn, so the drawing itself is 1.6 ms against about 5: a little over three times less. About half of what is left is the real sky. It has not been measured on a phone.</p>
<h3>What the review found</h3>
<p>Shawn said some edges and shadows were not right, and that it needs no grass or leaves, simpler canopies, and coarse shadows in a second colour. A critic then went through the pictures and was harder on them: shadows like fog, some of them on the sky; rocks sliced by straight lines; mountains smeared into drips; holes in the trees; light rims like vinyl; and half the picture one pale green. The three newest pictures are the answer.</p>
<h3>Next</h3>
<ul><li>Bring the cost down further, and measure it on a phone.</li>
<li>The shadows between trees that stand close are still too wide, and one small spruce has a green trunk.</li>
<li>Pebbles, mist, and movement on the water are not in paper yet.</li></ul></article>`,
    style:
      fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') +
      'figure{margin:0 0 2em}figure img{display:block;width:100%;height:auto;border-radius:10px}',
    script: searchTheDesign('../design/'),
  });
export const paperPictures = PICTURES.map(([file]) => `${file}.jpg`);
