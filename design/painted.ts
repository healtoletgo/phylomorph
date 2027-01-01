import fs from 'node:fs';
import { searchTheDesign, shell } from './shore.ts';

/** The pictures of /painted/, the newest first: the file, its size, what is seen, and what it shows. */
const PICTURES: [file: string, alt: string, caption: string][] = [
  [
    'bank',
    'By day: a closer look at the river, with one small rock standing out of it near the grassy bank, and the far trees and a boulder mirrored.',
    '<b>1 January, 09:58. Rocks stand in the water.</b> Two boulders seemed to lie on the river. They are on its bed: the painting had asked only where the ground hides a rock, and never the water. Now one small rock stands out, as in Realistic, dark and cool at its foot.',
  ],
  [
    'meadow',
    'By day: the hill across the river has broken passages of rose, lavender and straw over its green, and there is lavender behind the birches.',
    '<b>1 January, 09:56. The flowers are back, as colour.</b> The hills have long broken passages of rose, lavender and straw, and near by there are a few single dabs. They lie where the scene’s own flowers grow. The land’s colours were already kept for the water of Realistic to mirror. The painting now reads that same picture, so nothing is worked out twice, and the two looks agree.',
  ],
  [
    'water',
    'By day: a blue river with broken strokes, in which the trees, the hills and the rocks can be made out upside down; its near bank is a smooth line with grass over it.',
    '<b>1 January, 09:51. The water shows what stands round it.</b> It was a sheet of turquoise. Now it takes its colours from the sky, the hills, the trees and the rocks, broken into strokes that lie along it. One can tell an upside-down tree and not trace it. The sawtooth of the near bank is gone: the water’s edge was looked for in steps, and is now worked out where it is. Grass stands over it, and here and there the bank is bare.',
  ],
  [
    'masses',
    'By day: birches whose white trunks go up through ragged masses of leaves, and a broad tree of rounded clumps, with sky between them.',
    '<b>1 January, 09:39. Masses of leaves.</b> A crown was one smooth solid with strokes combed down it. Now it is up to sixteen masses, each of them what a few neighbouring boughs bear, one before another. Sky shows where no bough goes. Trunks and limbs go up between the masses behind and those in front. Each mass is laid in short flat dabs, warm in the light over cool, deep shade.',
  ],
  [
    'masses-cedars',
    'By day: a near cedar in tiers of hanging dabs, with spruces and birches beyond it under pale violet mountains.',
    '<b>The same, the other way.</b> How far a tree’s own shoots hang says how its dabs fall, how fine they are and how much sky comes through. So cedars and birches look different from broad trees, and nothing in the painting knows their names.',
  ],
  [
    'birches',
    'By day: a birch of three white trunks marked with black, each trunk holding up its own green volume, one before another.',
    '<b>1 January, 09:14. A volume for each trunk, and the birch’s black marks.</b> A tree with several trunks had one crown wrapped round all of them. Now each trunk bears its own, and they stand one in another, the nearer before the farther. The marks are in the same places as in Realistic, as both looks read the same picture of the bark. Other barks are too dark for theirs to show.',
  ],
  [
    'volumes',
    'By day: spruces whose painted crowns lean, bulge and narrow as the real ones do, over the meadow with its seated person.',
    '<b>1 January, 08:35. Each crown has its own tree’s shape.</b> Until now a crown was one width for each height, evened and rounded off, so every tree was a smooth cone or bell. Now it is the volume that the tree’s own boughs fill, wrapped until the gaps close and then smoothed. The light on it comes from that volume too. The brush is as it was.',
  ],
  [
    'volumes-river',
    'By the river: two umbrella pines with flat spreading crowns, and a broad oak that leans out over the water.',
    '<b>The same, by the river.</b> The pines spread flat and the oak leans out over the water, as they do in Realistic.',
  ],
  [
    'mountains',
    'By day: a mountain was just touched, and honey-coloured light runs out from the place over the snow of the peaks round it.',
    '<b>1 January, 07:07. Mountains and water answer a touch.</b> The ring of light now runs over the hills and mountains, and over the river. Snow is nearly as bright as a screen can be, so there the light was a honey colour. Since 07:27 it is white there, for Painted has no ring of its own any more: one ring lights both looks, by how far off each thing is. From here on this is the Painted look.',
  ],
  [
    'behind',
    'By day: two long rocks lie behind the curve of the green hill that the person sits on, and a tuft of grass grows on the hill before them.',
    '<b>1 January, 06:50. The hill is before the rock.</b> A rock was painted whole, with the part that is under the ground too, so it lay on top of the hill. Now each rock is cut off where the ground first comes before it, seen from where one sits. A tuft of grass whose place was hidden grows on the hill instead.',
  ],
  [
    'touched',
    'At night: a rock that was just touched is lit white from the place, and the light runs over the grass round it.',
    '<b>06:52. What is touched answers.</b> The ring of light that runs out from a touch goes over paper too: round a tree, over a rock, and along the meadow.',
  ],
  [
    'directions',
    'Evening: olive trees whose strokes sweep up and round them, mountains brushed downhill, and a calm meadow with long low strokes.',
    '<b>1 January, 06:19. Each material has its own way of being brushed.</b> Until now every stroke went up to the right, on everything, like a filter over the whole picture. Now strokes go up the trees and a little round them, down the mountainsides as each really falls, and along the meadow as its rises go. On rocks they are short, broad and crossing. The trees’ strokes are fainter, over broad folds of light, and the greens are less yellow. Nothing in the scene has moved.',
  ],
  [
    'directions-day',
    'The same view by day, in softer greens, with cream and lilac mountains.',
    '<b>06:19. By day.</b>',
  ],
  [
    'directions-side',
    'Cedars, birches and flat-topped trees on golden hills in low sun, with long strokes along the ground.',
    '<b>06:19. Turned to the birches and cedars, in the low evening sun.</b>',
  ],
  [
    'directions-night',
    'The same land by moonlight in blue and grey, with glowing lines on the rocks.',
    '<b>06:18. At night.</b>',
  ],
  [
    'strokes',
    'Evening: olive trees with broad diagonal folds of light, rocks in clear planes, and mountains with cream slopes and violet shaded faces.',
    '<b>22:25. Broader strokes, with a direction.</b> The last version was a little blurry: trees like felt, mountains like cloud. So the brush now lays fewer, broader dabs, each of one tone, with its bristles just showing. On a tree they go up and round the crown. Mountains have lit slopes and shaded faces again. Rocks have distinct planes, and those in shade have tones of their own. Nothing was added to the scene.',
  ],
  ['strokes-day', 'The same view by day, in fresh greens, with cream and lilac mountains.', '<b>22:23. By day.</b>'],
  [
    'strokes-side',
    'Birches, cedars and flat-topped trees along the river, each in broad strokes of two or three greens.',
    '<b>22:25. Turned to the birches, the cedars and the river.</b>',
  ],
  [
    'strokes-night',
    'The same land by moonlight in blue and grey, with glowing lines on the rocks.',
    '<b>22:25. At night.</b>',
  ],
  [
    'painterly',
    'Evening: olive trees lit from the left in broad strokes, rocks whose planes run softly into each other, and rugged mountains in cream and violet washes.',
    '<b>21:52. Light, by the brush.</b> The same forms in the same places, painted another way. The light on a crown now comes from its own round shape, with a few broad swellings, where the last version had a curved patch drawn on. The mountains have their rugged ridges back, and are broad washes with no pieces in them. A rock’s planes run softly into one another. One brush goes over all of it.',
  ],
  ['painterly-day', 'The same view by day, in fresh greens, with violet and cream mountains.', '<b>21:53. By day.</b>'],
  [
    'painterly-side',
    'Birches, cedars and flat-topped trees along the river, each brushed from light to dark.',
    '<b>21:50. Turned to the birches, the cedars and the river.</b>',
  ],
  [
    'painterly-night',
    'The same land by moonlight in blue and grey, with glowing lines on the rocks.',
    '<b>21:52. At night.</b>',
  ],
  [
    'soft',
    'Evening: smooth-sided olive trees with curved patches of light, pale layered mountains, and rocks with soft shadows under them.',
    '<b>21:22. An illustrated landscape.</b> Shawn saw that the straight-sided pieces had become the style itself: folded trees, and rocks from a low-poly game. So outlines are smooth again. A crown has two or three curved patches of light, mountains grow paler and plainer with distance, and light is honey and shade violet. A soft shadow lies under every form, and a few tufts of grass stand by the rocks.',
  ],
  ['soft-day', 'The same view by day, in fresh greens under a paler blue sky.', '<b>21:23. By day.</b>'],
  [
    'soft-side',
    'Birches, cedars and flat-topped trees along the river, each crown in two or three greens.',
    '<b>21:23. Turned to the birches, the cedars and the river.</b>',
  ],
  [
    'soft-night',
    'The same land by moonlight in blue and grey, with glowing lines on the rocks.',
    '<b>21:24. At night.</b>',
  ],
  [
    'painted',
    'Evening: olive trees, boulders and mountains made of a few flat pieces of painted paper, with the paper’s rough grain showing.',
    '<b>20:50. Painted paper, in flat pieces.</b> Shawn found the last version too smooth, like computer graphics, and gave a picture to aim for. Every tree, rock and mountain is now a few flat pieces with straight sides, each one colour. All of it is on rough, brushed paper.',
  ],
  [
    'painted-day',
    'The same view by day, with fresh greens, white snow and pale violet shade on the mountains.',
    '<b>20:50. By day.</b>',
  ],
  [
    'painted-side',
    'Cedars whose pieces wind up round them, birches on a hill, and the river.',
    '<b>20:50. Turned to the birches and cedars.</b>',
  ],
  [
    'painted-night',
    'The same pieces by moonlight, with glowing lines on the rocks and an aurora above.',
    '<b>20:50. At night.</b>',
  ],
  [
    'cast',
    'Pines, rocks and a seated person on a meadow, each laying a soft plain shadow on the grass to its left.',
    '<b>18:55. Shadows on the ground.</b> Trees, rocks and the person lay shadows on the land, away from the real sun. They are whole shapes, with no gaps between leaves.',
  ],
  [
    'cast-evening',
    'The same view in the evening, with long shadows across the meadow and warm light between them.',
    '<b>18:56. In the evening,</b> when they are long.',
  ],
  [
    'cast-side',
    'Cedars and birches on green hills, their shadows on the slopes behind them and by the river.',
    '<b>18:56. Turned to the birches and cedars.</b>',
  ],
  ['cast-night', 'The same view by moonlight, with faint shadows on the ground.', '<b>18:56. By moonlight.</b>'],
  [
    'smooth',
    'Rounded pines, trunks and boulders, a seated person and rolling meadow, each going smoothly from light to dark.',
    '<b>18:33. Shaded by its shape.</b> The light on each paper goes smoothly from sun to shade, by the form’s own shape, with more contrast. The person is shaded too. The shadows along the edges are about a third as strong.',
  ],
  [
    'smooth-evening',
    'The same view in warm evening light from the left, with deep shade on the right of every tree and rock.',
    '<b>18:34. The same, at twenty past six in the evening.</b>',
  ],
  [
    'smooth-river',
    'Rounded hills above the river, and trees whose crowns are light on top and dark below.',
    '<b>18:34. The hills by the river.</b>',
  ],
  [
    'smooth-night',
    'The same rounded shapes by moonlight, with glowing lines on the rocks and an aurora above.',
    '<b>18:34. At night.</b>',
  ],
  [
    'shaded',
    'Pines, trunks, boulders, meadow and mountains, each cut from a lighter paper and a darker one, with the light from the right.',
    '<b>16:01. Light and shade, by the real sun.</b> Hills, crowns, trunks, rocks and mountains are each two papers: one where the sun meets them and one where it does not. Crowns have fuller outlines.',
  ],
  [
    'shaded-evening',
    'The same view in the evening: the light is warm and comes from the left, so the shade is on the other side of every tree and rock.',
    '<b>16:01. The same, at twenty past six in the evening.</b> The sun has gone round, and so has the shade.',
  ],
  [
    'shaded-river',
    'Hills with a shaded flank above the river, and round trees with a light side and a dark side.',
    '<b>16:02. The hills by the river.</b>',
  ],
  [
    'shaded-night',
    'The same shapes at night, lit from the left by the moon, with glowing lines on the rocks.',
    '<b>16:02. At night,</b> by the light of the moon.',
  ],
  [
    'rough',
    'Pines of different greens with plain crowns and trunks, pale blue hills behind the meadow, and mountains paler still.',
    '<b>15:53. Trees with their own shape, and air between the hills.</b> Each crown is the outline of that tree’s rough volume. Neighbours are different greens. The hills turn blue with distance.',
  ],
  [
    'rough-side',
    'Birches with several white trunks, leaning cedars, and trees by the river whose limbs fork under flat crowns.',
    '<b>15:53. Trunks and limbs.</b> Each trunk under a crown is a paper of its own, with its largest limbs. Those that stand behind are darker.',
  ],
  [
    'rough-river',
    'The river, with forked trees on its far bank and blue-green hills behind.',
    '<b>15:53. The river.</b>',
  ],
  [
    'rough-night',
    'The same shapes at night in dark blues and greys, with glowing lines on the rocks and an aurora above.',
    '<b>15:53. At night.</b> The thicker air first turned the far snow amber. That is mended in the air itself, for every look.',
  ],
  [
    'plain',
    'Broad green sheets, plain cone-shaped pines, grey boulders, a seated person and white mountains, with faint shadows.',
    '<b>15:39. Much less in it.</b> Every tree is one crown and one trunk. No grass, flowers, reeds, ferns or shrubs. All shadows are faint.',
  ],
  [
    'plain-river',
    'A blue river between smooth banks, a few boulders, and trees with plain round crowns.',
    '<b>15:39. The river.</b> The reeds are gone, and the water is one sheet with no strips of bank across it.',
  ],
  [
    'plain-side',
    'Cone-shaped cedars and round birches with white trunks on green hills, under a wide blue sky.',
    '<b>15:39. Turned to the birches and cedars.</b>',
  ],
  [
    'plain-night',
    'The same plain shapes in dark blue at night, with glowing lines on the rocks and an aurora above.',
    '<b>15:39. At night.</b>',
  ],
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

export const painted = () =>
  shell({
    title: 'Painted · Phylomorph',
    description: 'The scene as a painting under a real sky: pictures and progress.',
    head: '<link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `<span class="label">Painted</span><ul><li><a href="#try">Try it</a></li><li><a href="#pictures">Pictures</a></li><li><a href="#stands">Where it stands</a></li><li><a href="#hacks">Shortcuts</a></li></ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li></ul>`,
    main: `<article class="doc"><div class="head"><p class="lab">Work in progress · 1 January 2027</p>
<h1>The Painted look</h1><p>The scene as a brush would paint it, its strokes going the way each material does, under the same real sky. It began as cut paper on 31 December, and was called that in the older pictures here. Ink, Outline and Glow are gone: a scene is Realistic or Painted.</p></div>
<h2 id="try">Try it</h2>
<p><a href="../arising/?eye">Open Arising</a>, type <code>look { style = "painted" }</code> in the bar at the bottom, and press Say. The menu has it too, at the top, under <b>Look</b>. It takes some seconds to paint the scene the first time. Then turn, and look up and down.</p>
<h2 id="pictures">Pictures, the newest first</h2>
${pictures.join('\n')}
<h2 id="stands">Where it stands</h2>
<h3>Works now</h3>
<ul><li>The near land in five sheets, one behind another, brushed in the land’s own colours, its flowers among them, with water laid in them.</li>
<li>Each tree’s crown as masses of leaves that its own boughs bear, with sky between them, lit by the scene’s own sun or moon. A birch’s trunks have their black marks. Its trunks and largest limbs are shapes of their own too, and the wind sways them a little.</li>
<li>Hills and mountains as broad washes under their own rugged ridges, lit by how the land really lies there. The farther they are, the paler and plainer.</li>
<li>The ground hides the foot of a rock, by the curve of a hill before it and by the earth it is sunk in.</li>
<li>The light that runs out from a touch, over the mountains and the water too.</li>
<li>Rocks in a few planes, each a little warmer or cooler than the next, which run softly into one another.</li>
<li>A soft shadow close under each rock, tree and person, besides the ones that the sun casts.</li>
<li>Honey light and violet shade over all of it.</li>
<li>One brush over all of it, with a direction for each material: up the trees, down the mountainsides, along the meadow, and crossing on rocks. Few dabs, each of one tone, fainter far off.</li>
<li>The person, who still moves and breathes, shaded in a few values.</li>
<li>Shadows on the ground. The painting asks the scene’s own map of where its light reaches, which is made again only when the light or what stands there changes. Mountains take none.</li>
<li>Hills that turn blue with distance. This is the scene’s own air, not something the painting adds: the weather now says one can see 60 km, where it said 300. The detailed scene is hazier too.</li>
<li>The scene’s own sky: clouds, moon, stars and aurora.</li></ul>
<h3>What it costs</h3>
<p>On this Mac, at 1400 × 900 and looking over the river, a picture takes 3.0 to 3.2 ms, where Realistic takes 4.4. Before the trees were masses of leaves it took 2.2. The dabs on the crowns are about 0.6 of that, and the water, with all that it shows, about 0.1. Other work was running on the Mac meanwhile. It has not been measured on a phone.</p>
<p>It is cheap because there is little in it: a pixel asks only which way its form faces there, and how the brush went. The mountains have no geometry of their own at all. The strokes are one small tile, painted once.</p>
<h3 id="hacks">Shortcuts, and what should replace them</h3>
<p><b>The idea of Phylomorph is that a look asks the scene questions, and only what is asked gets worked out. The painting does not work that way yet.</b> While it draws, it is close: no grass, leaf, reed or flower is worked out for any picture. Opening the page is not: the whole detailed scene is built first, and the painting then sets nearly all of it aside.</p>
<ul><li><b>Everything is built first.</b> Opening made 854,042 pieces of plants, twigs and leaves among them. The painting then asks 92 trees for their rough shapes again, which takes about a third of a second in the background. The grass, the bark and every other program of the detailed scene are made too, and they stay in memory.</li>
<li><b>Which trees to ask is read from the detailed scene’s table,</b> so that has to be built before the painting can ask anything.</li>
<li><b>What to leave out is a rule written by hand.</b> The painting keeps the plants that have a trunk and drops the rest. Asked “what of you shows at this size?”, a reed should answer “nothing” by itself.</li>
<li><b>Layers are known by name.</b> A list in the drawing code says which of them the painting replaces. A new kind of form would have to be added to it.</li>
<li><b>Rocks and the person use full detail.</b> Each rock is drawn once from its detailed shape, and its pieces are cut from that picture. The strokes are laid on the person’s full shape, which is drawn twice in every picture.</li>
<li><b>The tufts of grass are the painting’s own.</b> Nothing in the scene says that they are there. They ought to be asked of the scene’s own grass.</li>
<li><b>Some of the distance is paint.</b> The scene’s own air pales the mountains, and the painting pales them further and takes their colours nearer to one violet.</li>
<li><b>How many masses a crown has is a fixed number:</b> sixteen for each trunk of a tree that looks large, and seven for a small one. Which boughs go together is the tree’s own.</li>
<li><b>The pale strokes on the water are not its clouds.</b> The sky’s colour there is the scene’s, and where a pale stroke lies is chance.</li>
<li><b>The two looks mirror the land in two ways.</b> Realistic keeps five layers for every place on the water and a picture of each tree, since its ripples turn each line of sight. The painting has one small picture of every direction.</li>
<li><b>How light a mass is, is partly chance,</b> so that one stands out from the next.</li>
<li><b>A crown’s strokes are the painter’s choice.</b> Where each lies is the tree’s own chance. That they go up it is chosen too, where a mountain’s follow the land’s real fall.</li>
<li><b>Mountain light is made bolder than it is.</b> How the land lies is asked of the scene, and then taken to lean more than it does. By day its light is turned to honey, more than the sun’s own colour is.</li>
<li><b>The land’s distances and tints are fixed numbers</b> that suit this one scene.</li></ul>
<p>Three parts already work as they should. <b>Each tree is asked for its own rough shape:</b> its form is told that nothing smaller than about a fifteenth of its height is worth making, and the painting takes the outline of what comes back. This was a guess until now. The land is asked only how high it is at certain points. The sky is drawn only where nothing hides it.</p>
<p><b>What would make it right:</b> a look says how fine it needs things, and each form answers at that size with its outline, its colour and where it stands. Trees do this now, when the painting asks them. The page does not yet ask that way when it opens. If it did, opening as a painting need never make a leaf. That part is a proposal, and it is not built.</p>
<h3>What the review found</h3>
<p>Shawn said some edges and shadows were not right, and that it needs no grass or leaves, simpler canopies, and coarse shadows in a second colour. A critic then went through the pictures and was harder on them: shadows like fog, some of them on the sky; rocks sliced by straight lines; mountains smeared into drips; holes in the trees; light rims like vinyl; and half the picture one pale green. The pictures of 12:00 were the first answer. Shawn then asked for less again: single crowns, no grass at all, no flowers, and faint shadows.</p>
<h3>Next</h3>
<ul><li>Ask the scene only for what the painting needs, in place of the shortcuts above.</li>
<li>Measure it on a phone.</li>
<li>Mist, and movement on the water, are not painted yet.</li></ul></article>`,
    style:
      fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') +
      'figure{margin:0 0 2em}figure img{display:block;width:100%;height:auto;border-radius:10px}',
    script: searchTheDesign('../design/'),
  });
export const paintedPictures = PICTURES.map(([file]) => `${file}.jpg`);
/** The page's address until 1 January 2027, which leads to this one, to the same place on it. */
export const paperMoved = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Painted · Phylomorph</title>
<script>location.replace('../painted/' + location.hash);</script>
<p>This page is now <a href="../painted/">the Painted look</a>.</p></html>`;
