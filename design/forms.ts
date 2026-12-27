// Form, shape, matter, at /forms/: a proposal for a far smaller kernel, its pieces, every form and property compared, and the
// plan (Shawn, 2026-12-26), changed after a review of the code that day (meta/history/2026-12-26-lean-and-loud/). The new
// kernel is not built until he says so. What it says of today was tried in the evaluator or read in the drawing code on 26
// December 2026. The drawings are in forms-art.ts.
//
// Language check. Words: none is new to the running language. Form, matter, touched, becoming, score and population are its
// own; a property is its `input`. Glow, lines, halo and the ways of making a shape are plain descriptions, not yet names, and
// go to Orin before any is built. Kernel: a form reduces to a shape and a matter, each an expression of place and time.
import fs from 'node:fs';
import {
  bare,
  border,
  cards,
  DRAWN,
  drawn,
  gate,
  gathered,
  looking,
  MIXER,
  mixer,
  often,
  SIGNS,
  shrink,
  spot,
  tangle,
} from './forms-art.ts';
import { fold, table, ul } from './lib.ts';
import { searchTheDesign, shell } from './shore.ts';

export const FORMS_IMAGES = ['forms-scene.jpg'];

type Section = [id: string, title: string, body: string];
// ---- the scene, with its forms named
const NAMED: [x: number, y: number, name: string][] = [
  [250, 205, 'plant'],
  [636, 640, 'person'],
  [836, 775, 'rock'],
  [765, 440, 'words'],
  [1130, 130, 'mountains'],
  [1225, 440, 'hills'],
  [770, 120, 'clouds'],
  [1330, 170, 'sky'],
  [1180, 740, 'grass'],
  [1190, 610, 'flowers'],
  [875, 575, 'drop of light'],
];
const scene = `<figure class="scene"><svg viewBox="0 0 1400 800" role="img" aria-label="Arising’s opening view, with eleven of its forms named: ${NAMED.map(([, , n]) => n).join(', ')}"><image href="forms-scene.jpg" width="1400" height="800"/>${NAMED.map(
  ([x, y, name]) => {
    const w = name.length * 13 + 30;
    return `<rect x="${x - w / 2}" y="${y - 21}" width="${w}" height="34" rx="17" fill="#17131f" fill-opacity=".82"/><text x="${x}" y="${y + 4}" text-anchor="middle" fill="#fff" style="font-size:24px">${name}</text>`;
  },
).join(
  '',
)}</svg><figcaption>Eleven of the forms in Arising’s opening view. The river, the sea and the sun are behind you. The ground is under everything.</figcaption></figure>`;

// ---- the table of tables: a letter for each form, in order
const FORMS = [
  ...['Rock', 'Plant', 'Person', 'Words', 'Ground', 'Mountains', 'River, sea'],
  ...['Grass', 'Flowers', 'Sun, moon, stars', 'Sky', 'Clouds', 'Sound'],
];
const MARKS = {
  y: ['●', 'today'],
  p: ['◐', 'partly today'],
  c: ['○', 'could'],
  n: ['–', 'makes little sense'],
} as const;
const PROPERTIES: [group: string, rows: [name: string, marks: string][]][] = [
  [
    'Where and how big',
    [
      ['A place', 'yyyynppyycncc'],
      ['A height in the air', 'cccpnccncynyc'],
      ['A size', 'yyppnypyycncn'],
      ['A way it faces', 'ccycnnncccnpn'],
    ],
  ],
  [
    'Shape',
    [
      ['A shape said in the language', 'pyppyypcpcncc'],
      ['A random seed you can set', 'cyccccccccncc'],
      ['Other forms inside it', 'ccccpycpncccn'],
      ['Being one of many', 'yyccnpcyypnpp'],
    ],
  ],
  [
    'Matter',
    [
      ['Colour', 'yyyyycyyycpcn'],
      ['Roughness', 'yccyccycccnnn'],
      ['Light shining through', 'cyccccyyycncn'],
      ['Matter on top, such as snow', 'ypccpcccccnnn'],
      ['Glow', 'yypccccccppcn'],
      ['Glowing lines', 'yppccccnccccn'],
      ['A halo', 'ycpccccccpncn'],
    ],
  ],
  [
    'Nature',
    [
      ['Seasons and snow', 'yycyyycyypccn'],
      ['Moving in the wind', 'nyccnnpyynnyc'],
      ['Growing', 'cycccccyynncn'],
    ],
  ],
  [
    'What can happen to it',
    [
      ['Answer a touch', 'yyyycyyyycccn'],
      ['Become something else', 'yyypypypyyccc'],
      ['Be attended to', 'yyyycyyyyyccc'],
      ['Change during a score', 'cppccccppppyc'],
      ['Be added while it runs', 'yycycccyycccc'],
      ['Make its own sound', 'ccpcncccncccy'],
      ['Be drawn in its own style', 'ccccccccccccn'],
    ],
  ],
];
const mark = (letter: string, form: string, property: string) => {
  const it = MARKS[letter as keyof typeof MARKS];
  if (!it) throw new Error(`design/forms.ts: "${property}" has the mark "${letter}". Use y, p, c or n`);
  return `<td class="m-${letter}" title="${form}: ${property}, ${it[1]}"><span aria-hidden="true">${it[0]}</span><span class="say">${it[1]}</span></td>`;
};
const counts = { y: 0, p: 0, c: 0, n: 0 };
const matrix = () => {
  const body = PROPERTIES.map(
    ([group, rows]) =>
      `<tr class="group"><th colspan="${FORMS.length + 1}" scope="colgroup"><span>${group}</span></th></tr>${rows
        .map(([name, marks]) => {
          if (marks.length !== FORMS.length)
            throw new Error(
              `design/forms.ts: "${name}" has ${marks.length} marks. Write ${FORMS.length}, one for each form`,
            );
          for (const m of marks) counts[m as keyof typeof counts]++;
          return `<tr><th scope="row">${name}</th>${[...marks].map((m, i) => mark(m, FORMS[i] as string, name)).join('')}</tr>`;
        })
        .join('')}`,
  ).join('');
  return `<div class="scroll grid" tabindex="0" role="region" aria-label="Which form has which property"><table><thead><tr><td></td>${FORMS.map((f) => `<th scope="col"><span>${f}</span></th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>
<p class="key">${Object.entries(MARKS)
    .map(([k, [sign, words]]) => `<span class="m-${k}"><b>${sign}</b> ${words}</span>`)
    .join('')}</p>`;
};
const theMatrix = matrix();
const all = counts.y + counts.p + counts.c + counts.n;

const verdict = (word: 'Do it' | 'Try it' | 'Later') =>
  `<span class="v v-${word === 'Do it' ? 'do' : word === 'Try it' ? 'try' : 'later'}">${word}</span>`;

/** the comparison in full, folded under the drawings */
const inFull: Section[] = [
  [
    'today',
    'The forms there are today',
    '<p>The names are the language’s own. Seven kinds of plant are written in the library, and the kernel knows none of them by name. That is the state to aim for everywhere.</p>' +
      table(
        ['Form', 'Where it is', 'Where its shape comes from', 'What it still has to itself'],
        [
          ['<b>Rock</b>', 'A spot on the ground', 'Its random seed, inside the kernel', 'Its own lichen and damp foot'],
          [
            '<b>Round thing</b>, such as a mushroom',
            'A spot on the ground',
            'A radius at each height, said in the language',
            'Nothing: it is drawn as a rock is',
          ],
          [
            '<b>A group</b>, such as three stones',
            'A spot on the ground',
            'The forms inside it',
            'It can’t be touched itself, or repeated',
          ],
          [
            '<b>Plant</b>: pine, broadleaf, white cedar, paper birch, fern, shrub, reed',
            'A spot on the ground',
            'Strands and shoots, said in the language',
            'Bark and leaf pictures, autumn, leaf fall, sway',
          ],
          [
            '<b>Person</b>',
            'A spot on the ground',
            'One body, bent into a pose',
            'Pose, age, skin and clothes, bones and meridians',
          ],
          ['<b>Words</b>', 'A spot on the ground, or hung before you', 'Letters', 'Text. They always turn to face you'],
          [
            '<b>Seed</b>',
            'A spot on the ground',
            'One fixed stone, inside the kernel',
            'Glowing cracks, a halo, a stem of leaves to choose from',
          ],
          [
            '<b>Ground</b>',
            'Everywhere',
            'One height for each place, said in the language',
            'Rock where steep, snow where high',
          ],
          [
            '<b>Range</b> and its <b>pins</b> (mountains, hills, summits)',
            'A stretch of the horizon',
            'Masses scattered, carved and joined, said in the language',
            'Nothing of its own: it is part of the ground',
          ],
          [
            '<b>Coast</b>, <b>river</b>, <b>ocean</b>, <b>whitewater</b>',
            'Along a line, or at a level',
            'A course, a width, a depth',
            'Waves, reflections, foam',
          ],
          [
            '<b>Grass</b> and its <b>flowers</b>',
            'Wherever a rule says so',
            'A height, a tuft, a count of petals',
            'Drawn by the hundred thousand',
          ],
          [
            '<b>Population</b>',
            'Wherever a rule says so',
            'Another form, many times',
            'Takes rocks, plants, flowers and grasses',
          ],
          [
            '<b>Sun</b>, <b>moon</b>, <b>stars</b>',
            'Worked out from the date, hour and latitude',
            'Inside the kernel',
            'They have no properties at all',
          ],
          [
            '<b>Sky</b> and <b>weather</b>',
            'Every direction',
            'A few numbers: cloud, wind, mist, aurora',
            'Clouds, mist and aurora are only amounts',
          ],
          [
            '<b>Circle</b>, a drop of light, footprints, the ring of a bell',
            'Before you, or over the land',
            'Inside the kernel, each by its own code',
            'Only the circle has a name',
          ],
        ],
      ),
  ],
  [
    'could',
    'What else could be a form?',
    '<p>Casting the net wide. Each passes the test above.</p>' +
      table(
        ['It could be a form', 'What it opens', 'The price'],
        [
          [
            '<b>One cloud</b>',
            'Touch it. Let it become a whale. Give it your worry and watch it go.',
            'Clouds are one drifting layer. One that stays itself needs a place of its own in it.',
          ],
          [
            '<b>Mist</b>, <b>aurora</b>, a <b>rainbow</b>',
            'Mist that comes out of a mouth, an aurora with a colour and an edge.',
            'Mist with a place must meet the mist that is everywhere without a line between them.',
          ],
          ['<b>Rain</b> and <b>snowfall</b>', 'There is no word for rain at all today.', 'Rain wants wet matter too.'],
          [
            '<b>Fire</b>, smoke, a spark',
            'A form that is nothing but glow and movement.',
            'A new shape: one with no surface.',
          ],
          [
            '<b>A sound</b>',
            'A bell in the valley, a voice behind you, a birch that hums. It would have a place, a loudness and an ending.',
            'Sound here has no direction yet. It has no matter either, so half the properties mean nothing for it.',
          ],
          [
            '<b>A thought</b>',
            'A sentence that comes, pulls at you, and goes when seen.',
            'It needs words for how strongly it pulls and how it ends.',
          ],
          [
            '<b>A sensation</b>: warmth, weight, an ache',
            'Half of what is present to you is felt and not seen.',
            'Nothing here can show one yet. It may need glow, breath and sound together.',
          ],
          [
            '<b>A part of a body</b>: a hand, the heart, one meridian',
            'Attend to a hand. Let the heart open like a flower.',
            'Parts need names you can reach, such as the left hand of someone.',
          ],
          [
            '<b>A part of anything</b>: one branch, one petal, the third letter',
            'The leaf you touch is the leaf that falls.',
            'Plants are written once and shared by many. A branch of its own means keeping that one apart.',
          ],
          [
            '<b>A shadow</b>',
            'A shadow that stays when its owner leaves.',
            'Shadows are worked out from light. One that disobeys has to be said, and everything else must still hold.',
          ],
          [
            '<b>An image</b>, or a face you remember',
            'A photograph that hangs in the pines, or a face the mist forms.',
            'An image is flat and has its own light. It has to take shape here, and not be pasted on.',
          ],
          ['<b>An animal</b>', 'A heron, a moth, a deer that looks up.', 'A body with joints that isn’t human.'],
          [
            '<b>A made thing</b>: a hut, a lamp, a door, a boat',
            'Flat walls and straight edges, which nothing here has.',
            'A new way of making shapes: blocks, cut and joined.',
          ],
          [
            '<b>A control</b>: a button, a dial, the menu',
            'Controls that grow, glow and become like all the rest. A menu’s leaves already do.',
            'It must stay readable and quick to reach, however odd it looks.',
          ],
          [
            '<b>An agent’s presence</b>',
            'The voice that speaks through you could be a light, a bird, or the weather.',
            'It is still open how it should look, or whether it should.',
          ],
        ],
      ),
  ],
  [
    'not',
    'What shouldn’t be a form',
    '<p>Each of these was tempting. Calling it a form would cost more than it gives.</p>' +
      table(
        ['Not a form', 'What it is', 'What would go wrong'],
        [
          [
            '<b>The Eye</b>',
            'Where everything appears from',
            'If it could be touched, moved or become something, there would have to be another Eye to see it. The whole design rests on it never moving, and so does the speed.',
          ],
          [
            '<b>A view</b>, <b>attention</b>',
            'Which way you face, and what you rest on',
            'You would have to attend to your attention. It would also make two of something shared by you and an agent.',
          ],
          [
            '<b>Colour</b>, <b>size</b>, <b>place</b>',
            'Properties',
            'A colour with a place and a size is already a thing of that colour. There would be two ways to say it.',
          ],
          [
            '<b>Matter</b>',
            'A bundle of properties that forms share',
            'Gold isn’t anywhere until something is gold. As a plain value, one matter can be given to a hundred forms.',
          ],
          [
            '<b>Time</b>, <b>date</b>, <b>season</b>',
            'What everything is worked out from',
            'You never see autumn, only what it does. As a form, it would be one thing beside the leaves and not the reason they turn.',
          ],
          [
            '<b>Wind</b>, <b>gravity</b>, <b>daylight</b>',
            'Causes: a value at each place',
            'The same. You see the grass bend and never the wind. A gust you want to <i>see</i> is a form, made of leaves or dust.',
          ],
          [
            '<b>A score</b>, <b>silence</b>, <b>becoming</b>, <b>walking</b>',
            'What happens',
            'They have a length and an order, where forms have a place and a matter. Merged, every property would need two meanings.',
          ],
          [
            '<b>Weather</b>, <b>moment</b>, <b>growth</b>, <b>body</b>',
            'Handfuls of values under one name',
            'They are written as forms today, and nothing answers to them. Nobody can point at “moment”. See the merges below.',
          ],
          ['<b>Random seed</b>, <b>name</b>', 'How the language tells one from another', 'They never appear.'],
        ],
      ) +
      '<p><b>One to argue about: light.</b> A shaft of light through the pines passes every test. So: daylight is a cause, and light with a shape is a form.</p>',
  ],
  [
    'merge',
    'Forms that could be merged',
    `<p>Merging happens in the kernel. <b>The words stay.</b> When the pine, birch and fern were merged into <code>plant</code>, you could still say <code>pine</code>. What went was seven builders that only knew one tree each.</p>
<p>${verdict('Do it')} is clearly worth it. ${verdict('Try it')} needs a small test first. ${verdict('Later')} is right in principle, and hard.</p>` +
      table(
        ['Merge', 'Into', 'What you gain', 'What it costs', ''],
        [
          [
            '<b>Seed</b>',
            'A rock that glows and answers a touch',
            'One kind fewer. Any form could open a menu already, so the seed had nothing left but its looks. The word no longer collides with the random seed.',
            'Its cracks run a little differently, and it no longer glows steadily while its menu is open.',
            '<b>Done, 27 December</b>',
          ],
          [
            '<b>Weather, moment, growth, body</b>',
            'Values of the sky, the day and the people',
            'Four forms fewer. Anything that gives a value already changes it, so they are only a second way to say it.',
            '“Clear” and “Dawn” are handy to say. They can stay in the library as names for a handful of values.',
            verdict('Do it'),
          ],
          [
            '<b>River, ocean, whitewater</b>',
            'Water, with an edge, a level and a flow',
            'Lakes, pools and waterfalls for nothing. One matter for all of it.',
            'The river and the sea move differently, and where they meet must not show.',
            verdict('Try it'),
          ],
          [
            '<b>Coast</b>',
            'A line that the ground is given',
            'It isn’t a thing beside the land and the sea. It is where they meet.',
            'Little. Its matter is ignored today anyway.',
            verdict('Do it'),
          ],
          [
            '<b>Range, pin, valley</b>',
            'Shapes the ground is made of, as strands make a plant',
            'Dunes, canyons and craters without new code. Any number of ranges.',
            'Its natural tools (scatter, carve, join) are still inside the kernel. They would stay as basic operations for now.',
            verdict('Try it'),
          ],
          [
            '<b>Flower</b>',
            'A small plant',
            'A flower you can stand beside, touch or grow to the size of a tree. Today one alone is refused.',
            'The meadow’s flowers are quick because they are so simple. The words can merge while a field of them is still drawn its own way.',
            verdict('Try it'),
          ],
          [
            '<b>Grass</b> and <b>population</b>',
            'Many of one form, wherever a rule says',
            'A meadow of anything: mushrooms, candles, hands. A forest and a lawn would be one idea.',
            'Speed. A blade is a few numbers and a tree is thousands. The kernel has to notice that a form is simple, and not be told.',
            verdict('Later'),
          ],
          [
            '<b>Sun, moon, stars</b>',
            'Round forms that glow, very far off',
            'A black sun, a square moon, a star that lands in the grass. They would gain every property at once, where they have none now.',
            'The daylight comes from the sun. If it moves or goes dark, should the day follow? The vision says a sun can be black and still shine, so both must be sayable.',
            verdict('Try it'),
          ],
          [
            '<b>Clouds, mist, aurora</b>',
            'Air, with a thickness at each place and a matter',
            'Fog that glows. Smoke. Breath you can see.',
            'Each is quick because it cheats in its own way. One general way may be too slow for a phone.',
            verdict('Later'),
          ],
          [
            '<b>Circle, footprints, drops, the bell’s ring</b>',
            'Light with a shape, laid in the air or on a surface',
            'Four pieces of code become one. Any shape could be drawn in light.',
            'They are tuned by eye, and each must look as good after.',
            verdict('Try it'),
          ],
          [
            '<b>Menu</b>',
            'A plant whose leaves have words and answer a touch',
            'Any plant could be a menu. The menu becomes something you write and not something you are given.',
            'Names have to stay readable at any size, so its leaves turn to you, as no other leaf does.',
            '<b>Done for what a touch opens, 27 December.</b> A plant that stands can’t have words on its leaves yet.',
          ],
          [
            '<b>Rock, round thing, words, person, plant</b>',
            'One kind: a shape and a matter, standing somewhere',
            'The last names leave the kernel. Every property then works on all of them, because there is only one place to put it.',
            'Five drawing programs that are each good at one job. They can stay, as some of the seven ways of making a shape.',
            verdict('Later'),
          ],
        ],
      ),
  ],
  [
    'apart',
    'Forms to keep apart',
    '<p>Here a merge is possible, and would do harm.</p>' +
      table(
        ['Keep apart', 'Why', 'What they can still share'],
        [
          [
            '<b>The ground</b> and <b>what stands on it</b>',
            'Every form that stands asks the ground how high it is. If the ground were one of them, it would have to ask itself. It has no outline and is never out of sight.',
            'Matter, glow, lines, touch, becoming. All of it but the place.',
          ],
          [
            '<b>The forest</b> and <b>its trees</b>',
            'Both are forms: you can attend to the forest, or to one tree. The rule that spreads the trees is how the forest’s shape is made.',
            'Everything.',
          ],
          [
            '<b>Growing</b> and <b>posing</b>',
            'A plant is written from its root up. A body is one shape that bends at its joints. One way of doing both would be bad at each.',
            'Everything but how the shape is made. A person with bark for skin should be one line.',
          ],
          [
            '<b>What appears</b> and <b>what happens</b>',
            'A form has a place, and a score has a length. “How wide is a silence?” has no answer.',
            'Each can hold the other: a form is touched and a score begins, and a score makes a form appear.',
          ],
          [
            '<b>Words</b> and <b>pictures of words</b>',
            'Words have to stay text, so that they can be read aloud, found and translated. As mere shapes, that is lost.',
            'Letters can be made of any matter and stand anywhere.',
          ],
          [
            '<b>Sound</b> and <b>what is seen</b>',
            'Loudness isn’t size and pitch isn’t colour. To force them together is poetry in a scene and confusion in a language.',
            'A place, a beginning, an ending, being attended to, being one of many.',
          ],
          [
            '<b>The sun</b> and <b>daylight</b>',
            'One is seen and the other is a cause. If they were one, a sun behind a cloud or turned into a word would put out the day.',
            'By default the light comes from the sun. You can say otherwise.',
          ],
          [
            '<b>Sky</b> and <b>ground</b>',
            'The sky is a direction with no distance, and the ground is a place with one. Joined, one of them has to pretend.',
            'Matter, glow and lines, each asked in its own terms.',
          ],
          [
            '<b>Strand</b> and <b>shoot</b>',
            'A strand is a line with a thickness, and a shoot is a picture of many leaves. The picture is what makes a forest possible.',
            'Matter, and when they start to grow.',
          ],
          [
            '<b>Someone</b> and <b>you</b>',
            'The person in the meadow is seen. You are who sees. If they were one, you would be looking at yourself from outside.',
            'The same body, the day you look down and see your hands.',
          ],
        ],
      ),
  ],
  [
    'shared',
    'Properties shared today',
    table(
      ['Property', 'Who has it', 'Where it stops'],
      [
        [
          '<b>Place</b> (<code>where</code>)',
          'All that stands',
          'Always on the ground. A place in the air is refused.',
        ],
        [
          '<b>Matter</b>',
          'All that stands, the land, the water, the grass',
          'Only its colour is used by everything. Roughness, light through it and layers each work on a few, and some forms accept them and draw nothing.',
        ],
        [
          '<b>Touch</b> (<code>touched</code>)',
          'All that stands',
          'You can’t touch the ground, the river, a cloud or the moon.',
        ],
        [
          '<b>Becoming</b>',
          'Nearly everything with a place, and the sun, moon, stars and flowers',
          'Grass, a whole range and the sky can’t. Nothing can become words that already stand in the scene.',
        ],
        [
          '<b>Seasons</b>',
          'Plants, grass, flowers, rocks, words, ground',
          'It all follows from the date, with nothing to say. This is the one that is shared best. People go without snow on their shoulders.',
        ],
        ['<b>Growing</b> (<code>grown</code>)', 'Plants, grass, flowers', 'One amount for all of them together.'],
        [
          '<b>Many</b> (<code>population</code>)',
          'Rocks and plants',
          'Not people, words or anything that answers a touch.',
        ],
        [
          '<b>Attention</b>',
          'People, sun, moon, stars, flowers, views',
          'Not rocks, trees or words. It is a list of names in the kernel.',
        ],
      ],
    ),
  ],
  [
    'share',
    'Properties that could be shared',
    '<p>In order of how much each would open up.</p>' +
      table(
        ['Property', 'Shared, it gives you', 'Consequences', ''],
        [
          [
            '<b>Changing over time</b>',
            'A rock that warms from grey to gold over ten breaths. Any property, of any form, in any score. Today 17 values can, and nearly all are of the whole world.',
            'Whatever changes can’t be worked out ahead of time, and that is where the speed comes from. The compiler would have to see which few values change.',
            verdict('Do it'),
          ],
          [
            '<b>Glow</b>',
            'Any matter can give off light. Fireflies, embers, the moon, a lit window.',
            'A little work for each pixel, and none where nothing glows. By day it hardly shows. The sun is already as bright as the screen goes.',
            verdict('Do it'),
          ],
          [
            '<b>Lines and patterns</b>',
            'Cracks, veins, contours, meridians, constellations: one idea. They differ only in where the lines come from: a pattern, or a path you draw.',
            'Each form must say where on itself a spot is, or lines slide over the skin when it moves. From far away they must melt into a plain glow, or they will flicker. Light can run along a path, but a crack has no direction.',
            verdict('Do it'),
          ],
          [
            '<b>Halo</b>',
            'A soft light in the air round anything that glows. Since 27 December every rock that glows has it. Still separate: meridians, chakras, breath and becoming.',
            'Likely one more pass over the whole picture. It has to be measured on the iPhone. Too much of it and everything looks like a dream sequence in a film.',
            verdict('Try it'),
          ],
          [
            '<b>Layers</b>',
            'Moss on a boulder’s top, frost on words, gold leaf on a branch.',
            'The land can only have rock and snow, in that order. “Above a height” has to mean above the ground for a rock, and above the sea for a mountain.',
            verdict('Do it'),
          ],
          [
            '<b>Touch</b>, for all',
            'Touch the river and it rings. Touch the moon and it is night.',
            'Dragging turns your head, so a touch on the ground has to stay clearly different. And if everything can be touched, how do you see what will answer?',
            verdict('Do it'),
          ],
          [
            '<b>Attention</b>, for all',
            'Rest on a stone, a sound, a single leaf.',
            'Little. It needs a place or a direction, and all but a few have one.',
            verdict('Do it'),
          ],
          [
            '<b>A height in the air</b>',
            'Floating rocks, a lotus at eye level, words in the sky.',
            'Its shadow must fall in the right place, and grass has to grow beneath it. Physics isn’t broken by accident, only when you say so.',
            verdict('Do it'),
          ],
          [
            '<b>Facing</b> and <b>tilt</b>',
            'Fallen trees, a leaning stone, words you read from the side.',
            'Little. Words that face you would then be a choice and not a rule.',
            verdict('Do it'),
          ],
          [
            '<b>Growing</b>, for each',
            'One birch that rises while the rest stand. Words that write themselves. Mountains that arise.',
            'Growing means something different for each: up from a root, letter by letter, out of the ground. Each needs its own good way.',
            verdict('Try it'),
          ],
          [
            '<b>Its own sound</b>',
            'The river heard when you face it. A bell in any stone.',
            'It needs sounds with a direction. A hundred trees must be one wind, not a hundred.',
            verdict('Try it'),
          ],
          [
            '<b>Many</b>, for all',
            'A field of candles. A crowd. A sky of words.',
            'People are heavy to draw, and a crowd in one pose looks wrong. Each of the many has to differ by its own random seed.',
            verdict('Try it'),
          ],
          [
            '<b>Holding other forms</b>',
            'A bird on a branch, a flower in a hand, a lamp in a tree.',
            'What is held must move with its holder: the wind, a pose, a becoming. A group of stones already holds others. A rock, plant, person or words refuses what is written inside it.',
            verdict('Try it'),
          ],
          [
            '<b>Wind</b>, for all',
            'Hair, cloth, hanging words.',
            'Only for what bends. A property such as “stiff” would say it, with rock at one end and grass at the other.',
            verdict('Try it'),
          ],
          [
            '<b>Light through</b>, for all',
            'Amber, ice, glass, an ear against the sun.',
            'Leaves are easy, being thin. In a thick stone, light bends and scatters, and that is costly to do well.',
            verdict('Later'),
          ],
          [
            '<b>Its own style</b>',
            'One ink tree in a real meadow. A memory in outline.',
            'A style is laid over the finished picture today. Where two styles meet, edges and shadows belong to neither.',
            verdict('Later'),
          ],
        ],
      ) +
      '<h3 id="new">Properties nothing has yet</h3><p>Wider still. None has a name in the language.</p>' +
      table(
        ['Property', 'For', 'Worth it?'],
        [
          [
            '<b>Wet</b>',
            'Stones after rain, a river bank, skin',
            'Yes, with rain. The rocks already darken at the water.',
          ],
          [
            '<b>Metal, mirror</b>',
            'A bronze bell, a still pool in the air',
            'Yes. Water reflects already, by a way only water has.',
          ],
          ['<b>Softness of its edge</b>', 'Clouds, ghosts, thoughts, distance', 'Yes, but see “fading” below.'],
          [
            '<b>Weight</b>, how it settles',
            'A leaf, a feather, a falling word',
            'Perhaps. How it moves matters more than what it weighs.',
          ],
          [
            '<b>Breathing with you</b>',
            'Anything',
            'Not as a property. Any value should be able to follow the breath, which is better.',
          ],
          [
            '<b>How strongly it pulls at you</b>',
            'Thoughts, sounds, whatever is alive',
            'Yes. The vision asks for it, and it has no settled word.',
          ],
          ['<b>How it ends</b>', 'Thoughts, sounds, visitors', 'Yes, for the same reason.'],
          [
            '<b>Whether it belongs to the world, your body or your view</b>',
            'All forms',
            'Yes. It decides what a form moves with when you turn.',
          ],
          ['<b>Whose it is</b>', 'What an agent said, or you did', 'Yes, but in the history and not in the form.'],
          [
            '<b>What it is about</b>',
            'A thought about the river, a bell that is a reminder',
            'Yes. It ties a form to another, or to plain words that an agent can read.',
          ],
          [
            '<b>How near it feels</b>',
            'A memory, a star, a voice',
            'Yes, apart from how far away it is. The vision asks for it.',
          ],
        ],
      ),
  ],
  [
    'unshared',
    'Properties not to share',
    table(
      ['Don’t', 'Because'],
      [
        [
          '<b>Give the ground a place or a size</b>',
          'It is what places are measured on. “Move the ground” would really mean moving everything else.',
        ],
        [
          '<b>Give the sky a height or a roughness</b>',
          'It is a direction. There is no surface, so any answer would be made up.',
        ],
        [
          '<b>Give everything a pose, an age, petals or a text</b>',
          'These are how one kind of shape is made. They belong with the shape and not with form in general. A property that nine in ten forms ignore is clutter, and a trap: you say it, and nothing happens.',
        ],
        [
          '<b>Give a sound a colour or a matter</b>',
          'If you want a coloured sound, make a form that sounds. Then you can see it, touch it and hear it.',
        ],
        [
          '<b>Fading</b>, as see-through as you like',
          'It is the easy way out of every becoming: one thing fades while another fades in. The vision rules it out. Things part, move and gather.',
        ],
        [
          '<b>Say what is worked out</b>: shadows, reflections, the blue of distance',
          'If each form set its own, they would soon disagree, and the light would stop making sense. They should be sayable only as an exception: “this one casts no shadow”.',
        ],
        [
          '<b>Let the season or the light change a shape</b>',
          'A birch is the same birch in snow. If time could redraw it, you couldn’t come back to it.',
        ],
        [
          '<b>Set detail or quality by hand</b>',
          'How finely a thing is drawn follows from how near it looks. Said by hand, it is wrong as soon as you zoom.',
        ],
      ],
    ),
  ],
  [
    'found',
    'Found along the way',
    '<p>Making the table meant trying the pairings, and some failed silently: the language accepted what you wrote, and then nothing happened. <b>Since 26 December each of these is refused instead,</b> at the line it is written on, with what to do. Making them work is what the new kernel is for.</p>' +
      ul([
        'A <b>range</b> or a <b>coast</b> took a matter and ignored it.',
        'A <b>rock</b> took layers, such as snow over stone, and drew only the stone.',
        'A <b>form written inside a rock, plant, person or words</b> disappeared.',
        'A <b>second ground</b> was accepted and never mentioned again.',
        'A <b>person’s</b> skin and clothes took roughness, layers and light through them, and only the colour was drawn.',
        'The <b>roughness</b> of a flower, a plant, a pebble or the ground wasn’t used.',
      ]) +
      '<p>Two more, which aren’t silent. A rock’s random seed can’t be set yet. And “layers” means two things in the language: matter on top of matter, and what shows within a body.</p>' +
      fold(
        'How this was checked',
        ul([
          'Placing, touching, repeating, attending, becoming and changing in a score were tried by adding a line to the estuary and reading it with the language itself, on 26 December 2026. That shows what is accepted, not how it looks.',
          'Matter, seasons and wind were read in the drawing code.',
          'What <i>could</i> be shared, and what it would cost, is judgment. Nothing on cost was measured.',
        ]),
      ),
  ],
];

const full = (id: string) => {
  const it = inFull.find(([x]) => x === id);
  if (!it) throw new Error(`design/forms.ts: inFull has no "${id}"`);
  return it[2];
};
const chips = (list: string[]) => `<ul class="chips">${list.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const wide = (drawing: string, caption: string) =>
  `<figure class="wide"><div class="scroll" tabindex="0">${drawing}</div><figcaption>${caption}</figcaption></figure>`;

/** bars, each a name, a number and how long it is, 0 to 1 */
const bars = (rows: [name: string, value: string, share: number, cls?: string][]) =>
  `<div class="bars">${rows.map(([name, value, share, cls = '']) => `<div><span>${name}</span><span class="track"><i class="${cls}" style="width:${(share * 100).toFixed(1)}%"></i></span><b>${value}</b></div>`).join('')}</div>`;
/** what Arising is written in, on 26 December 2026: lines, from wc and npm run vision */
const WRITTEN: [string, number][] = [
  ['Viewer', 21163],
  ['Rust: expressions, land, sky and light', 6047],
  ['Graphics programs, by hand', 5395],
  ['The language’s own code', 4526],
  ['The scene and its library', 1613],
  ['Tools that build the scene', 1594],
];
const lines = WRITTEN.reduce((n, [, v]) => n + v, 0);
const thousands = (n: number) => n.toLocaleString('en-US');

/** how widely each property is shared, from the table itself */
const spread = (rows: [name: string, marks: string][]) =>
  `<div class="spread">${rows
    .map(([name, marks]) => ({ name, n: (k: string) => [...marks].filter((m) => m === k).length, of: marks.length }))
    .sort((a, b) => b.n('y') + b.n('p') / 2 - a.n('y') - a.n('p') / 2)
    .map(
      ({ name, n, of }) =>
        `<div><span>${name}</span><span class="track" role="img" aria-label="${n('y')} today, ${n('p')} partly, ${n('c')} could, ${n('n')} make little sense">${(['y', 'p', 'c', 'n'] as const).map((k) => `<i class="s-${k}" style="width:${(100 * n(k)) / of}%"></i>`).join('')}</span></div>`,
    )
    .join('')}</div>`;
const byProperty = PROPERTIES.flatMap(([, rows]) => rows);
const byForm = FORMS.map((f, i): [string, string] => [f, byProperty.map(([, marks]) => marks[i]).join('')]);
const spreadKey =
  '<p class="key"><span><i class="s-y"></i> today</span><span><i class="s-p"></i> partly</span><span><i class="s-c"></i> could</span><span><i class="s-n"></i> makes little sense</span></p>';
const linked = [
  'Colour',
  'Roughness',
  'Light shining through',
  'Glow',
  'Glowing lines',
  'Matter on top, such as snow',
  'Seasons and snow',
  'Answer a touch',
  'Become something else',
  'Change during a score',
];
/** (a drawing's words have less room) */
const SHORT: Record<string, string> = {
  'Light shining through': 'Light through',
  'Matter on top, such as snow': 'Matter on top',
  'Become something else': 'Become others',
  'Change during a score': 'Change in a score',
};
const links = linked.map((name): [string, string] => {
  const it = byProperty.find(([n]) => n === name);
  if (!it) throw new Error(`design/forms.ts: no property "${name}" in the table`);
  return [SHORT[name] ?? name, it[1]];
});

const unlike = (a: string, b: string, title: string, text: string) =>
  `<div class="card"><div class="night duo">${a}<span>≠</span>${b}</div><p><b>${title}</b><br>${text}</p></div>`;

const FIVE = ['rock', 'trunk', 'person', 'mountain', 'moon'];
const ON: [matter: string, where: string, name: string][] = [
  ['gold', 'lines', 'Gold, along lines'],
  ['snow', 'high', 'Snow, above a height'],
  ['moss', 'patches', 'Moss, in patches'],
  ['glass', 'all', 'Glass, everywhere'],
  ['ember', 'steep', 'Ember, where it is steep'],
];
const everyOnEvery = `<div class="scroll" tabindex="0"><div class="weave"><span></span>${['Rock', 'Birch', 'Person', 'Mountain', 'Moon', 'Word'].map((n) => `<b>${n}</b>`).join('')}${ON.map(
  ([matter, where, name]) =>
    `<b class="row">${name}</b>${[...FIVE, 'letter'].map((s) => `<div class="night">${drawn(s, matter, where)}</div>`).join('')}`,
).join('')}</div></div>`;

type Part = [title: string, sections: Section[]];
const parts: Part[] = [
  [
    'The proposal',
    [
      [
        'idea',
        'The idea',
        `<div class="night hero" role="img" aria-label="Glowing gold lines on a rock, a birch, a person, a mountain and the moon">${FIVE.map((s) => drawn(s, 'gold', 'lines', 'breath')).join('')}</div>
<p><b>One matter, said once: gold, along lines, with the breath.</b> It works on a rock, a birch, a person, a mountain and the moon, because it was never written for any of them.</p>
<div class="sum"><div class="card"><div class="night">${bare('mountain')}</div><p><b>A shape</b></p></div><span>+</span><div class="card"><div class="night">${drawn('swatch', 'gold', 'lines')}</div><p><b>A matter</b></p></div><span>=</span><div class="card"><div class="night">${drawn('mountain', 'gold', 'lines')}</div><p><b>A form</b></p></div></div>
<p>Today those lines exist twice: in the cracks of the glowing stone, and as the meridians of a person. Each is its own code. Nothing else can have them.</p>
<p><b>The proposal is to grow one small kernel from the best part of today’s, prove it on the hardest cases, then move every form over and delete the old code as it goes.</b> It should end up simpler, far more expressive, and at least as beautiful. Making it faster is work of its own.</p>
<p class="small">Status, 26 December 2026: reviewed against the code, and the plan is changed. The first two steps are done. The trial passed, and the meadow is a population now, as its trees and flowers are. There is no separate new kernel: today’s code is being unified in place, one family at a time. The words <i>glow</i>, <i>lines</i> and <i>halo</i> are descriptions, not settled names. The opinions are Claude’s.</p>`,
      ],
      [
        'review',
        'What the review found',
        `<p>Three reviewers read the code against this page on 26 December 2026. <b>The direction is right. The first plan wasn’t ready.</b></p>
${table(
  ['This page said', 'The review found'],
  [
    ['Arising is about 40,300 lines', 'That leaves out older code it shares. With it, about 45,000 to 48,000.'],
    ['It could end under 12,000', 'Not with today’s features. About 32,000, added up part by part (an estimate).'],
    ['The kernel could be under 3,000', 'More like 4,000 to 4,500.'],
    [
      'A tiny new kernel, built beside today’s',
      'The start of one is already there: the Rust code that turns expressions into graphics programs. A fresh one would be a sixth way to say a computation.',
    ],
    [
      'Everything is drawn in the same four steps',
      'True of solid forms. Clouds, mist, halos, becoming and far leaves don’t fit yet.',
    ],
    [
      'Moving the forms makes it faster',
      'Not by itself. Rocks and people cost next to nothing. Speed needs work of its own.',
    ],
  ],
)}
<h3>Where the time goes</h3>${bars(
          [
            ['Blades and flowers', 3.6],
            ['Probably land, sky and light', 2.1],
            ['Trees and other plants', 0.9],
            ['Grass in the ground', 0.8],
            ['Clouds', 0.75],
            ['Rocks, water and people', 0.4],
          ].map(([name, ms]) => [String(name), `${ms} ms`, Number(ms) / 3.6, Number(ms) > 2 ? 'warn' : '']),
        )}<p class="small">Of 8.55 ms for one picture while turning, on this Mac at the iPhone’s size. Older runs on the iPhone have the same leaders. There is no recent one.</p>
<h3>What was failing without a word</h3>${ul([
          'What you had added to a scene could be written over if the saved list was damaged. <b>Mended.</b>',
          'The language took 27 kinds of statement that never reached the picture. <b>Those that were tried are now refused</b>, at the line, with what to write.',
          'One message could take another, unrelated one away. <b>Mended.</b>',
          'Sound can stop, or a person stand still all visit, with little or nothing said. <b>Still to do.</b>',
          'A second river can’t be drawn. The build now says so plainly. <b>Drawing it needs the new kernel.</b>',
        ])}`,
      ],
      [
        'make',
        'Make one',
        `<p>Four questions, and most answers go with most others. The sky has no steep part, so there the language should refuse and say why. (This sketch draws it anyway. The real ones would be drawn as Arising is.)</p>${mixer}`,
      ],
      [
        'why',
        'Why change course?',
        `<p><b>Because every pairing is made by hand.</b> Each line below is a form that has a property today.</p>${tangle(FORMS, links)}
<p><b>And because it is big for what it says.</b> Arising is about ${thousands(Math.round(lines / 100) * 100)} lines, and the scene and its library are ${thousands(WRITTEN[4]?.[1] ?? 0)} of them. Older code that it shares adds some 4,300 to 7,700 more.</p>
${bars(WRITTEN.map(([name, n]) => [name, thousands(n), n / 21163, name.startsWith('The scene') ? 'good' : '']))}
<p><b>Merging forms one at a time inside today’s code isn’t shrinking it.</b> When the plants moved into the language, seven builders went. But the evaluator, the part that works the language out, grew from 3,580 lines to about 4,440 over the same four steps. The gain was generality, not size.</p>`,
      ],
    ],
  ],
  [
    'The pieces',
    [
      [
        'form',
        'Form',
        `<p><b>A form is anything that can appear:</b> a mountain, a word, a warmth, a button. If you can attend to it, if it can arise and dissolve, and if you can say “the same one, but different”, it is a form.</p>
<div class="three-ways"><div><h3>A form</h3><p>is present to you.</p>${chips(['a birch', 'the moon', 'the word “here”', 'a bell’s sound', 'a forest'])}</div><div><h3>A property</h3><p>answers a question about a form.</p>${chips(['how tall', 'what colour', 'how loud', 'of what matter'])}</div><div><h3>A happening</h3><p>is what forms do over time.</p>${chips(['ringing the bell', 'a silence', 'a score', 'a becoming'])}</div></div>
<p>“Red” is nothing you can point at until something is red. And a silence has a length but no width. The language writes all three in the same way, so they can be named, copied and passed alike. (There, a property is written as an <code>input</code>.)</p>${scene}`,
      ],
      [
        'shape',
        'Shape',
        `<p><b>A shape says where a form is, and how it is bent.</b> It knows nothing about colour or light. A handful of ways to make one seem to be enough:</p>
${cards([
  [bare('mountain'), 'A surface that lies', 'Land, a river, the sea: one height at each place.'],
  [bare('trunk'), 'Strands and leaves', 'Whatever grows from a root.'],
  [bare('person'), 'A body with joints', 'One shape, bent into a pose.'],
  [bare('rock'), 'A rounded thing', 'Stones, mushrooms, the moon.'],
  [bare('letter'), 'Letters', 'Words you can still read.'],
  [bare('sky'), 'The dome of the sky', 'A direction with no distance.'],
  [bare('cloud'), 'Air you can see', 'Mist and cloud: no surface at all. The hardest one.'],
])}
<p><b>Each has to answer one question: where on yourself is this spot?</b> A trunk answers with how far up and how far round. A person answers with the place on the skin at rest, so that a line stays on the arm when the arm moves. A mountain answers in metres, and the sky with a direction.</p>
<h3 id="border">Where does shape end?</h3>${border}`,
      ],
      [
        'matter',
        'Matter',
        `<p><b>Matter is what a form seems to be made of: how it answers light.</b> There is no physics beneath it, no weight and no chemistry. It doesn’t bring back matter as a substance beneath everything. It doesn’t know what it is on. It is only asked: at this spot, at this moment, what are you like?</p>
<div class="chart"><ul class="chips big"><li class="has">Colour</li><li class="has">Roughness</li><li class="has">Light shining through</li><li class="has">Other matter on top</li><li>Glow</li></ul><p class="small">Filled: in the language today, though most forms use only a part of it. Outlined: proposed. A halo is glow seen through the air, so it belongs to the drawing and not to the matter.</p></div>
<p>Any matter, on any form:</p>${everyOnEvery}
<p class="small">Thirty forms from six shapes and five matters. A seventh shape would add five more at once.</p>`,
      ],
      [
        'where',
        'Where on it',
        `<p><b>Any part of a matter can depend on the spot.</b> Then cracks, veins, contours, snow lines and meridians are one idea. Some spots are found on the form, as a meridian is, and move with it. Others are found in the world, as a snow line is, and stay level when the form bends.</p>
<p><i>Where</i> and <i>when</i> are questions here, not new words in the language.</p>
${cards(
  (['all', 'lines', 'high', 'steep', 'patches', 'path'] as const).map((w): [string, string, string] => [
    drawn('rock', 'gold', w),
    DRAWN.wheres[w]?.name.replace(/^./, (c) => c.toUpperCase()) ?? '',
    {
      all: 'Gold leaf',
      lines: 'Cracks, veins, a web',
      high: 'Snow, frost, a tide mark',
      steep: 'Bare rock, worn edges',
      patches: 'Moss, lichen, freckles',
      path: 'A meridian, a river of light',
    }[w],
  ]),
  'six',
)}
<p>A path has a direction, so light can run along it. A crack has none, so it can only pulse.</p>`,
      ],
      [
        'when',
        'When',
        `<p><b>And any part of it can depend on the moment:</b> the season, the hour, the breath, a touch, a score. Today a score can change 17 values, and no colour, size or place of any one form.</p>
<div class="sides"><figure>${often}<figcaption>Each mark is one time that something is worked out. A picture of the idea, not a measurement.</figcaption></figure><div><p><b>This is also where the speed comes from.</b> The kernel can see what every value depends on. So it can work each out only when its answer could have changed, with nobody deciding by hand what to keep.</p><p>A hill is worked out when you write it. Its shadow moves with the hour. Only what the wind and the breath touch is worked out all the time.</p><p>You never move from your place, so far more can be known ahead here than in a game.</p></div></div>`,
      ],
      [
        'drawing',
        'How they become a picture',
        `<p><b>A form never draws itself.</b> For each point of the picture where there is a surface, the same four steps are taken.</p>${wide(looking, 'Shape, matter and light meet at one spot, and nowhere else.')}${spot}
<p><b>The review found that this holds for solid forms only.</b> Air has many spots along one line, and clouds have their own light. A halo has no spot at all. Becoming takes its colours from the finished picture. Far leaves and blades are lit by the piece. There is also a fifth step, the exposure of the whole picture, done today inside some 15 programs.</p>
<p>Today each kind of form has its own version of all four steps. That is why a rock can’t take the snow you lay on it, and why a person uses only the colour of their matter.</p>`,
      ],
    ],
  ],
  [
    'The forms',
    [
      [
        'gathered',
        'What could be merged',
        `<p><b>Today’s forms, gathered by how their shape is made.</b> The words all stay: you still say “pine” and “rock”. Only the kernel stops needing to know them.</p>${wide(gathered, 'The menu becomes a plant whose leaves have words. Weather becomes values of the sky. The circle, footprints, drops and the bell’s ring aren’t placed yet.')}
<p><b>Later</b>, in the tables, means after the trial.</p>${fold('Twelve merges, with what each gains and costs', full('merge'))}${fold('Every form there is today', full('today'))}`,
      ],
      [
        'apart',
        'What should stay apart',
        `<p>Merging these is possible, and would do harm.</p><div class="cards three-up">${[
          unlike(
            bare('mountain'),
            bare('rock'),
            'The ground, and what stands on it',
            'What stands asks the ground how high it is. The ground can’t ask itself.',
          ),
          unlike(
            bare('trunk'),
            bare('person'),
            'Growing, and posing',
            'One is written from the root up. The other bends at its joints.',
          ),
          unlike(
            SIGNS.sun,
            SIGNS.daylight,
            'The sun, and daylight',
            'A sun that becomes a word shouldn’t put out the day, unless you say so.',
          ),
          unlike(
            bare('rock'),
            SIGNS.score,
            'What appears, and what happens',
            '“How wide is a silence?” has no answer.',
          ),
          unlike(
            SIGNS.sound,
            bare('moon'),
            'What is heard, and what is seen',
            'Loudness isn’t size. But both have a place, a beginning and an end.',
          ),
          unlike(bare('person'), SIGNS.eye, 'Someone, and you', 'They are seen. You are who sees.'),
        ].join('')}</div>${fold('All of them, and what each pair can still share', full('apart'))}`,
      ],
      [
        'more',
        'What else could be a form',
        `${chips(['one cloud', 'mist', 'a rainbow', 'rain', 'fire', 'a sound', 'a thought', 'an ache', 'a hand', 'one branch', 'a shadow', 'a remembered face', 'a heron', 'a lamp', 'a button', 'an agent’s presence'])}
${fold('What each opens, and its price', full('could'))}
<h3 id="not">And what shouldn’t be</h3>${chips(['the Eye', 'a view', 'attention', 'colour', 'size', 'matter', 'time', 'wind', 'daylight', 'a score', 'weather', 'a random seed'].map((x) => `<s>${x}</s>`))}
<p>You never see wind, only grass bending. Causes, properties and happenings are all sayable. They just aren’t things you could point at.</p>${fold('Why not, one by one', full('not'))}`,
      ],
    ],
  ],
  [
    'The properties',
    [
      [
        'spread',
        'How widely each is shared',
        `<p><b>Of ${all} pairings of a form with a property, ${counts.y} work today,</b> ${counts.p} work partly, ${counts.c} could, and only ${counts.n} make little sense.</p>${spreadKey}
<div class="sides"><div><h3>Each property, over all forms</h3>${spread(byProperty)}</div><div><h3>Each form, over all properties</h3>${spread(byForm)}<p>Plant, flowers and rock are nearest to complete. Sound and the sky are nearest to empty. <b>No property is shared by every form, not even colour.</b></p></div></div>`,
      ],
      [
        'table',
        'Every form, every property',
        `<p>Read a row to see how widely a property is shared. Read a column to see how complete a form is.</p>${theMatrix}`,
      ],
      [
        'sharing',
        'What to share, and what not to',
        `<div class="three-ways"><div><h3>${verdict('Do it')}</h3><p>Clearly worth it.</p>${chips(['changing over time', 'glow', 'lines and patterns', 'matter on top', 'touch', 'attention', 'a height in the air', 'facing and tilt'])}</div><div><h3>${verdict('Try it')}</h3><p>A small test first.</p>${chips(['halo', 'growing, for each', 'its own sound', 'being one of many', 'holding other forms', 'wind'])}</div><div><h3>${verdict('Later')}</h3><p>Right, and hard.</p>${chips(['light shining through', 'its own style'])}</div></div>
${fold('What each gives you, and its consequences', full('share'))}${fold('What is shared today, and where it stops', full('shared'))}
<h3 id="unshared">Not to share</h3>${chips(['a place for the ground', 'a surface for the sky', 'a pose for everything', 'a colour for a sound', 'fading', 'shadows set by hand', 'quality set by hand'].map((x) => `<s>${x}</s>`))}
<p>A property that nine in ten forms ignore is a trap: you say it, and nothing happens.</p>${fold('Why not, one by one', full('unshared'))}`,
      ],
    ],
  ],
  [
    'The plan',
    [
      [
        'plan',
        'Six steps',
        `<p>Changed after the review. The first two make things simpler today, and need no new kernel.</p><ol class="road"><li><b>Clear the ground</b><p>Mend what fails without a word. Refuse what isn’t drawn. Take out dead code.</p><p class="done">Live. The older demos are kept as they were last built, and Arising shares no code with them.</p></li>
<li><b>Make one list of forms</b><p>Every form says where it is. Touch, attention and becoming all use that.</p><p class="done">Live. The river, a hill or one birch can say what a touch of it does, and attention can rest on any of them. The scene’s own meadow, the coast and white water can’t be touched yet.</p></li>
<li><b>Set the bar</b><p>A benchmark on the iPhone, and still views to hold it to. The forms that nothing times yet get timed.</p><p class="done">Done when any change can be held against it.</p></li>
<li><b>Try to break the idea</b><p>One birch in the wind, from near to far. It passed on this Mac and on the iPhone: what plants, rocks and people are of is now said in the language.</p><p class="done">Done when it is as beautiful and as fast, with less code, or we know why it can’t be.</p></li>
<li><b>Move the forms over</b><p>One family at a time, the slowest first. Each move deletes the old way in the same change.</p><p class="done">Done when nothing is drawn by the old code.</p></li>
<li><b>Delete the rest</b><p>And everything that only it needed.</p><p class="done">Done when there is one of everything.</p></li></ol>`,
      ],
      [
        'trial',
        'The trial decides',
        `<p><b>One birch first, because it is hard:</b> a great many leaves, moving, lit from behind, from close by to far away. The first trial put gold on five shapes, which was the easy case.</p>${cards(
          [
            [
              drawn('trunk', 'snow', 'high'),
              '1. One birch in the wind',
              'From near to far, its matter said in the language.',
            ],
            [
              `<div class="mini">${['trunk', 'rock', 'person'].map((s) => drawn(s, 'gold', 'lines')).join('')}</div>`,
              '2. Gold lines on it',
              'Then the same few words on a rock and a person.',
            ],
            [drawn('cloud', 'gold', 'lines'), '3. Mist', 'No surface to put a matter on. Does the idea still hold?'],
          ],
          'three-up',
        )}${wide(gate, 'The limits are set before starting: as fast on the iPhone, the same in the still views, right in motion, and less code. If a second try misses them, stop and keep today’s way.')}`,
      ],
      [
        'order',
        'The order of moving',
        `<p>The slowest first, so that each move can pay in speed as well as in code. Water waits, because it reflects everything.</p>${cards(
          [
            [SIGNS.sun, '1. Light', 'shared by every form'],
            [SIGNS.meadow, '2. Meadow and plants', 'grass, trees and ferns'],
            [bare('mountain'), '3. Land', 'with a second river’s bed'],
            [bare('sky'), '4. Sky and air', 'sun, moon, stars, clouds'],
            [SIGNS.wave, '5. Water', 'river and sea as one'],
            [bare('rock'), 'Rocks', 'when convenient'],
            [bare('person'), 'People', 'when convenient'],
          ],
          'moves',
        )}
<div class="sides"><figure>${shrink}<figcaption>How the lines of code might go, in thousands. A sketch from the review’s estimates, not a forecast.</figcaption></figure><div><h3>What to aim for</h3>${bars(
          [
            ['All of Arising today, shared code included', '45,000 to 48,000', 1, 'warn'],
            ['All of it, after', 'about 32,000', 32 / 46.5, 'good'],
            ['The kernel, evaluator included, after', '4,000 to 4,500', 4.25 / 46.5, 'good'],
          ],
        )}${bars([
          ['Names the evaluator knows today', 'at least 20', 1, 'warn'],
          ['After', '0', 0, 'good'],
        ])}<p class="small">The sizes are the review’s estimates, with every feature kept. The first plan’s 12,000 would mean having fewer features, and what the aim should be is still open. No names at all is an ambition.</p></div></div>`,
      ],
      [
        'risks',
        'What could go wrong',
        `<div class="cards two risks">${(
          [
            [
              'Beauty is in the detail',
              'Bark, water and clouds hold numbers that were hard to find. They are carried over exactly, into the library. So some code will move, and not vanish.',
            ],
            [
              'What works for everything can be slow',
              'Grass and leaves are quick because they are special. They may keep their own way of making a shape, but never their own matter.',
            ],
            [
              'Much of the picture moves',
              'The wind is nearly always blowing. Doing only what changed helps less there.',
            ],
            [
              'The largest part has no step',
              'Gestures, conversation, scores and sound are about 13,000 lines, and drawing forms another way doesn’t shrink them. One list of forms is a start.',
            ],
            [
              'Two systems at once',
              'Each move has to delete the old way at once, or we end with more than we began with.',
            ],
          ] as [string, string][]
        )
          .map(([t, x]) => `<div class="card"><p><b>${t}</b><br>${x}</p></div>`)
          .join('')}</div>
<p><b>What this isn’t:</b> a rewrite in one go, or one way of drawing forced on every shape.</p>
<h3 id="open">Three questions it can’t settle</h3>${ul([
          '<b>If the sun turns black, does the day go dark?</b> The vision says no. Should you be able to say yes?',
          '<b>If everything answers a touch, how do you know what to touch?</b> A glow would be one answer, and a stone in the grass already does it.',
          '<b>Is a feeling a form with a place in the body, or something that colours all the rest?</b> It may be both.',
        ])}`,
      ],
      ['found', 'Found along the way', full('found')],
    ],
  ],
];

const part = ([id, title, body]: Section, opens: string) =>
  `<section class="part">${opens && `<p class="of">${opens}</p>`}<h2 id="${id}">${title}</h2>${body}</section>`;
const STYLE = `
.doc details>summary{cursor:pointer;font-weight:600;padding:9px 0;min-height:44px}.doc details{border-top:1px solid var(--hair)}.doc details+details{border-top:0;box-shadow:inset 0 1px var(--hair)}
.doc .of{font:600 15px/1.4 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--ink2);margin:0 0 .4em}
.night{background:radial-gradient(120% 130% at 50% 0,#28345a,#141a2c);border-radius:9px;padding:8px}.night svg{display:block;width:100%;height:auto}
.hero{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:1.5%;padding:26px 22px;margin:0 0 1.2em}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:20px 18px;margin:1.4em 0}.cards.two{grid-template-columns:repeat(2,minmax(0,1fr))}.cards.three-up{grid-template-columns:repeat(3,minmax(0,1fr))}.cards.four{grid-template-columns:repeat(4,minmax(0,1fr))}.cards.six{grid-template-columns:repeat(6,minmax(0,1fr))}.cards.moves{grid-template-columns:repeat(7,minmax(0,1fr));gap:12px}
.card p{margin:.6em 0 0;font-size:16px;line-height:1.4}.two .night svg{max-width:190px;margin:auto}.risks .card{border-left:3px solid var(--warn);padding-left:16px}.risks p{margin:0}
.night.duo{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px;color:#fff;font:700 26px var(--sans)}
.mini{display:grid;grid-template-columns:repeat(3,1fr)}
.sum{display:grid;grid-template-columns:1fr auto 1fr auto 1fr;gap:14px;align-items:center;max-width:620px;margin:1.4em 0;text-align:center}.sum>span{font:700 30px var(--sans);padding-bottom:30px}.sum p{max-width:none}
.sides{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 40px;margin:1.4em 0}.sides figure{margin:0}.sides h3{margin-top:0}
.three-ways{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 28px;margin:1.4em 0}.three-ways>div{border-top:3px solid var(--good);padding-top:12px}.three-ways h3{margin:0 0 .3em}
.doc .chips{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px;margin:0 0 1.2em}.chips li{margin:0;padding:3px 13px;border:1.5px solid var(--hair);border-radius:20px;font:16px/1.5 var(--sans)}.chips s{opacity:.75}.chips.big li{font-size:18px;padding:7px 18px;border:2px dashed var(--good)}.chips.big .has{border-style:solid;background:color-mix(in srgb,var(--good) 20%,var(--bg))}
.bars,.spread{display:grid;gap:9px;margin:1em 0 1.4em;font:15px/1.3 var(--sans)}.bars>div{display:grid;grid-template-columns:minmax(0,13em) 1fr 6.5em;gap:12px;align-items:center}.spread>div{display:grid;grid-template-columns:minmax(0,12em) 1fr;gap:12px;align-items:center}
.sides .bars>div{grid-template-columns:1fr auto;gap:4px 12px}.sides .bars .track{grid-area:2/1/3/3}
.track{display:flex;height:17px;border-radius:4px;overflow:hidden;background:color-mix(in srgb,var(--ink2) 12%,var(--bg))}.track i{display:block;height:100%;background:var(--ink2)}.track i.good{background:var(--good)}.track i.warn{background:var(--warn)}
.track .s-y,.key .s-y{background:var(--good)}.track .s-p,.key .s-p{background:color-mix(in srgb,var(--good) 50%,var(--bg))}.track .s-c,.key .s-c{background:color-mix(in srgb,var(--ink2) 26%,var(--bg))}.track .s-n,.key .s-n{background:repeating-linear-gradient(45deg,var(--ink2) 0 1px,var(--bg) 1px 5px)}
.key i{display:inline-block;width:20px;height:13px;border-radius:3px;margin-right:5px;border:1px solid var(--hair)}
.weave{display:grid;grid-template-columns:8.5em repeat(6,minmax(82px,1fr));gap:9px;align-items:center;font:600 15px/1.3 var(--sans);text-align:center;min-width:690px}.weave .row{text-align:left}
.doc .road{margin-top:44px;list-style:none;counter-reset:s;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:52px 18px}.road li{counter-increment:s;margin:0;max-width:none;border-top:4px solid var(--good);padding-top:14px}.road li::before{content:counter(s);display:grid;place-items:center;width:38px;height:38px;border-radius:50%;background:var(--good);color:var(--bg);font:700 19px var(--sans);margin:-34px 0 12px}.road p{font-size:16px;line-height:1.45;margin:.5em 0}.road .done{color:var(--ink2);font-style:italic}
.mixer{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:12px 28px;align-items:start;margin:1.2em 0}.mixer .night{padding:26px}.mixer fieldset{border:0;padding:0;margin:0 0 14px;display:flex;flex-wrap:wrap;gap:7px}.mixer legend{font:700 15px var(--sans);margin-bottom:6px;padding:0}.mixer label{position:relative;cursor:pointer}.mixer input{position:absolute;opacity:0;inset:0}.mixer label span{display:block;padding:7px 14px;border:1.5px solid var(--hair);border-radius:20px;font:16px/1.4 var(--sans)}.mixer input:checked+span{background:var(--good);border-color:var(--good);color:var(--bg);font-weight:600}.mixer input:focus-visible+span{outline:3px solid var(--link);outline-offset:2px}.mixer .said{grid-column:1/-1;border:0;padding:0;margin:0;font-size:1.25em;max-width:none}
.when-touch{opacity:.1;transition:opacity .5s}svg:hover>.when-touch,.night:active .when-touch{opacity:1}
@media(prefers-reduced-motion:no-preference){.when-breath{animation:breath 9s ease-in-out infinite}.when-score{animation:little 14s linear infinite}}
@keyframes breath{0%,100%{opacity:.35}45%{opacity:1}}@keyframes little{0%{opacity:0}85%,100%{opacity:1}}
.wide svg.inset{min-width:640px}.narrow{max-width:460px}
@media(max-width:700px){.cards,.cards.three-up,.cards.four,.cards.six,.cards.moves{grid-template-columns:repeat(2,minmax(0,1fr))}.cards.two.risks,.sides,.three-ways,.doc .road,.mixer{grid-template-columns:minmax(0,1fr)}.doc .road{gap:44px;margin-top:30px}.hero{padding:16px 8px}.bars>div{grid-template-columns:minmax(0,8em) 1fr 5.6em}.spread>div{grid-template-columns:minmax(0,9.5em) 1fr}.sum{gap:7px}.sum>span{font-size:22px}}
.scene{margin:1.4em 0}.scene svg{display:block;width:100%;height:auto;border-radius:6px}
.say{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.grid{position:relative}.grid table{border-collapse:separate;border-spacing:0;width:auto;font-size:15px}
.grid td,.grid tbody th{border:0;border-bottom:1px solid var(--hair);padding:5px 4px}
.grid td{text-align:center;min-width:34px;position:relative}
.grid tbody th{position:sticky;left:0;z-index:1;background:var(--bg);text-align:left;font-weight:400;min-width:170px;padding-right:12px}
.grid .group th{font-weight:700;padding-top:18px}.grid .group th span{position:sticky;left:0}
.grid thead th{height:140px;vertical-align:bottom;padding:0 4px 8px;border:0;font-weight:600}
.grid thead th span{writing-mode:vertical-rl;transform:rotate(180deg);white-space:nowrap}
.grid thead td{border:0;position:sticky;left:0;background:var(--bg);z-index:2}
.m-y,.m-p{color:var(--good)}.m-y{font-size:1.15em}.m-c{color:var(--ink2)}.m-n{color:var(--ink2);opacity:.6}
.grid .m-y{background:color-mix(in srgb,var(--good) 16%,var(--bg))}
.key{display:flex;flex-wrap:wrap;gap:6px 22px}.key .m-y{font-size:1em}
.v{white-space:nowrap;font-weight:700;padding:1px 8px;border-radius:4px;border:1.5px solid currentColor}
.v-do{color:var(--good)}.v-later{font-weight:400;border-style:dashed}
@media(max-width:700px){.grid tbody th{min-width:128px;max-width:128px;font-size:14px}}`;

/** the page, for docs/phylomorph/forms/index.html */
export const forms = () =>
  shell({
    title: 'Form, shape, matter · Phylomorph',
    description:
      'Every form in Arising and every property it can have: what is shared, what could be, and what shouldn’t.',
    head: '<link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `${parts.map(([title, list]) => `<span class="label">${title}</span><ul>${list.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>`).join('')}
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li><li><a href="../vision/">The vision</a></li></ul>`,
    main: `<article class="doc">
<div class="head"><h1>Form, shape, matter</h1></div>
<p class="lead"><b>A person has glowing lines and a mountain can’t. The moon can’t be touched, and a rock can. Why?</b> Because each was made by its own code. This page proposes one way for all of them: a form you can see is a shape and a matter, and a property works on every form where it means something. (A sound or a warmth is a form too, and still needs its own answer.)</p>
${parts.map(([title, list]) => list.map((s, i) => part(s, i ? '' : title)).join('\n')).join('\n')}
</article>`,
    style: fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') + STYLE,
    script: `${searchTheDesign('../design/')}\n${MIXER}`,
  });
