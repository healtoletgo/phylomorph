// Forms and properties, at /forms/: every form Arising has and every property a form can have, compared to find what is
// shared, what could be, and what should stay apart (Shawn, 2026-12-26). An exploration, and no plan: nothing here is built
// until he picks it. What it says of today was tried in the evaluator or read in the drawing code on 26 December 2026.
//
// Language check. Words: none is new to the running language. Form, matter, layer, touched, becoming, score and
// population are its own. Glow, lines and halo are plain descriptions, not yet names; they go to Orin before any is
// built. "Property" is the ordinary word for a named value of a form (an input, in the language). Holes: the table's own
// blanks. Second paths: the merges list them.
import fs from 'node:fs';
import { B, fold, mid, svg, table, txt, ul } from './lib.ts';
import { searchTheDesign, shell } from './shore.ts';

export const FORMS_IMAGES = ['forms-scene.jpg'];

type Section = [id: string, title: string, body: string];
const figure = (inside: string, caption: string) =>
  `<figure class="wide"><div class="scroll" tabindex="0">${inside}</div><figcaption>${caption}</figcaption></figure>`;

// ---- the scene, with its forms named
const NAMED: [x: number, y: number, name: string][] = [
  [250, 205, 'plant'],
  [636, 640, 'person'],
  [836, 775, 'rock'],
  [765, 440, 'words'],
  [968, 715, 'seed'],
  [1130, 130, 'mountains'],
  [1225, 440, 'hills'],
  [770, 120, 'clouds'],
  [1330, 170, 'sky'],
  [1180, 740, 'grass'],
  [1190, 610, 'flowers'],
  [875, 575, 'drop of light'],
];
const scene = `<figure class="scene"><svg viewBox="0 0 1400 800" role="img" aria-label="Arising’s opening view, with twelve of its forms named: ${NAMED.map(([, , n]) => n).join(', ')}"><image href="forms-scene.jpg" width="1400" height="800"/>${NAMED.map(
  ([x, y, name]) => {
    const w = name.length * 13 + 30;
    return `<rect x="${x - w / 2}" y="${y - 21}" width="${w}" height="34" rx="17" fill="#17131f" fill-opacity=".82"/><text x="${x}" y="${y + 4}" text-anchor="middle" fill="#fff" style="font-size:24px">${name}</text>`;
  },
).join(
  '',
)}</svg><figcaption>Twelve of the forms in Arising’s opening view. The river, the sea and the sun are behind you. The ground is under everything.</figcaption></figure>`;

// ---- the table of tables: a letter for each form, in order
const FORMS = [
  ...['Rock', 'Plant', 'Person', 'Words', 'Ground', 'Mountains', 'River, sea'],
  ...['Grass', 'Flowers', 'Sun, moon, stars', 'Sky', 'Clouds', 'Seed', 'Sound'],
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
      ['A place', 'yyyynppypcncyc'],
      ['A height in the air', 'cccpnccncynycc'],
      ['A size', 'yyppnypyycnccn'],
      ['A way it faces', 'ccycnnncccnpcn'],
    ],
  ],
  [
    'Shape',
    [
      ['A shape said in the language', 'pyppyypcpcnccc'],
      ['A random seed you can set', 'cyccccccccnccc'],
      ['Other forms inside it', 'ccccpycpnccccn'],
      ['Being one of many', 'yyccnpcyypnpcp'],
    ],
  ],
  [
    'Matter',
    [
      ['Colour', 'yyyyycyyycpccn'],
      ['Roughness', 'yccyccycccnncn'],
      ['Light shining through', 'cyccnnyyynnccn'],
      ['Matter on top, such as snow', 'ccccpccccnnncn'],
      ['Glow', 'ccpccccccppcpn'],
      ['Glowing lines', 'ccpccccnccccpn'],
      ['A halo', 'ccpccccccpncpn'],
    ],
  ],
  [
    'Nature',
    [
      ['Seasons and snow', 'yycyyycyypcccn'],
      ['Moving in the wind', 'nyccnnpyynnypc'],
      ['Growing', 'cycccccyynnccn'],
    ],
  ],
  [
    'What can happen to it',
    [
      ['Answer a touch', 'yyyyccccccccyn'],
      ['Become something else', 'yyypypycyycccc'],
      ['Be attended to', 'ccycccccyycccc'],
      ['Change during a score', 'cppccccppppycc'],
      ['Be added while it runs', 'yycycccccccccc'],
      ['Make its own sound', 'ccpcncccnccccy'],
      ['Be drawn in its own style', 'cccccccccccccn'],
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

// ---- the drawing of where it leads
const step = (x: number, title: string, lines: string[]) =>
  `<rect x="${x}" y="70" width="210" height="150" rx="8" fill="var(--bg)" stroke="currentColor" stroke-width="1.5"/>${mid(x + 105, 100, title, `${B} style="font-size:18px"`)}${lines.map((l, i) => mid(x + 105, 128 + i * 21, l, 'style="font-size:15px"')).join('')}`;
const answers = figure(
  svg(
    920,
    300,
    'Every form answers four questions: what shape, what matter, where on it, and when. Any answer works with any other.',
    txt(20, 36, 'Every form answers the same four questions', `${B} style="font-size:19px"`) +
      step(20, 'What shape?', ['grown, scattered,', 'posed, carved,', 'lettered, or a', 'whole sky']) +
      step(243, 'Of what?', ['colour, roughness,', 'light through it,', 'glow']) +
      step(466, 'Where on it?', ['everywhere, along', 'lines, above a height,', 'where it is steep,', 'in patches']) +
      step(689, 'When?', ['always, by season,', 'with the breath,', 'at a touch,', 'in a score']) +
      txt(
        20,
        262,
        'Gold · along lines · with the breath — on a rock, a birch, your arm, a mountain or the moon.',
        'style="font-size:17px"',
      ),
  ),
  'Nothing here belongs to one kind of form. A rock and a mountain differ only in the first answer.',
);

const verdict = (word: 'Do it' | 'Try it' | 'Later') =>
  `<span class="v v-${word === 'Do it' ? 'do' : word === 'Try it' ? 'try' : 'later'}">${word}</span>`;

const sections: Section[] = [
  [
    'short',
    'In short',
    ul([
      '<b>Most of the walls between forms are accidents.</b> They are there because each form was drawn by its own code, and not because the pairing makes no sense.',
      `<b>Of ${all} pairings of a form with a property, ${counts.y} work today,</b> ${counts.p} work partly, ${counts.c} could, and only ${counts.n} make little sense.`,
      '<b>Merge what the kernel knows, and keep the words people say.</b> “Pine” and “rock” should stay easy to say. The kernel shouldn’t need to know either.',
      '<b>The biggest gap isn’t a form. It is time.</b> A score can change 17 values, such as the hour, the wind or a pose. It can’t change the colour, size or place of any one form.',
      '<b>A few things must stay apart:</b> the ground and what stands on it, what appears and what happens, the Eye and everything it sees.',
    ]) +
      '<p class="small">This is an exploration to choose from. The opinions are Claude’s, and nothing here is being built until it is picked.</p>',
  ],
  [
    'what',
    'What is a form?',
    `<p><b>A form is anything that can appear:</b> a mountain, a word, a warmth, a button. That is already the settled meaning. Three questions make it a test:</p>
<ol><li><b>Can you attend to it?</b> You can rest your attention on a star, a sound or an ache.</li><li><b>Can it arise, change and dissolve?</b></li><li><b>Can you say “the same one, but different”?</b> The same birch, taller. The same bell, further off.</li></ol>
<p>A <b>property</b> answers a question about a form: how tall, what colour, how loud. Alone, it is nothing you can point at. “Red” needs something to be red. (In the language a property is written as an <code>input</code>.)</p>
<p>And some things <b>happen</b>: a score, a silence, a becoming. The language writes them as it writes forms, and they can be named, copied and passed the same way. The difference is their part in it: a form is present to you, and what happens is what forms do over time. A bell’s sound is a form. Ringing it is something that happens.</p>
${scene}`,
  ],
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
          ['<b>Population</b>', 'Wherever a rule says so', 'Another form, many times', 'Takes rocks and plants only'],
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
            'Controls that grow, glow and become like all the rest. The seed’s menu already does.',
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
            'One kind fewer. Any form can open a menu already, so the seed has nothing left but its looks. The word stops colliding with the random seed.',
            'Rocks must learn to glow first. Its outline may change a little.',
            verdict('Do it'),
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
            verdict('Try it'),
          ],
          [
            '<b>Rock, round thing, words, person, plant</b>',
            'One kind: a shape and a matter, standing somewhere',
            'The last names leave the kernel. Every property then works on all of them, because there is only one place to put it.',
            'Five drawing programs that are each good at one job. They can stay, as five ways of making a shape.',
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
    'table',
    'Every form, every property',
    `<p>Read a row to see how widely a property is shared. Read a column to see how complete a form is.</p>${theMatrix}
<p><b>What the picture says.</b> Rock, plant and person are nearest to complete. Sun, sky and clouds are nearest to empty. No row is full, not even colour. Being touched is shared by everything that stands and by nothing else.</p>`,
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
          'Grass, a whole range, the sky and the seed can’t. Nothing can become words that already stand in the scene.',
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
            'A soft light in the air round anything that glows. One in place of the five separate ones: seed, meridians, chakras, breath and becoming.',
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
            'What is held must move with its holder: the wind, a pose, a becoming. A group of stones already holds others. A rock, plant, person, words or seed drops what is written inside it, without a word.',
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
    'leads',
    'Where it leads',
    `<p>Laid side by side, the forms differ in one thing: <b>how their shape is made</b>. All the rest can be the same for all of them.</p>${answers}
<p>For that, every shape has to answer one question: <b>where on yourself is this spot?</b> A person answers with a place on the skin at rest, a trunk with how far up and how far round, a mountain with metres, the sky with a direction. Then a matter written once works everywhere.</p>
<p><b>How composable can it get?</b> Nearly all the way. What is left over are the dashes in the table, and they are true of the world and not of the code.</p>
<h3 id="order">An order that would work</h3>
<ol><li><b>Glow, lines and layers</b> become part of matter, for all that stands and the land. The seed becomes a rock.</li>
<li><b>Any value can change over time.</b> A score can then light the stone it could only describe.</li>
<li><b>Touch and attention for everything.</b> Two lists of names leave the kernel.</li>
<li><b>Sun, moon, stars and clouds</b> become forms with a matter.</li>
<li><b>Meridians</b> become lines along a path, and so does anything else you want to draw in light.</li></ol>
<h3 id="open">Three questions this can’t settle</h3>${ul([
      '<b>If the sun turns black, does the day go dark?</b> The vision says no. Should you be able to say yes?',
      '<b>If everything answers a touch, how do you know what to touch?</b> A glow would be one answer, and a stone in the grass already does it.',
      '<b>Is a feeling a form with a place in the body, or something that colours all the rest?</b> It may be both.',
    ])}`,
  ],
  [
    'found',
    'Found along the way',
    '<p>Making the table meant trying the pairings, and some failed silently. <b>In each case the language accepts what you write, and then nothing happens.</b> That breaks the rule that no error is hidden. Each should be made to work, or be refused with what to write instead.</p>' +
      ul([
        'A <b>range</b> or a <b>coast</b> takes a matter and ignores it.',
        'A <b>rock</b> takes layers, such as snow over stone, and draws only the stone.',
        'A <b>form written inside a rock, plant, person, words or seed</b> disappears.',
        'A <b>second ground</b> is accepted and never mentioned again.',
        'A <b>person’s</b> skin and clothes take roughness, layers and light through them, and only the colour is drawn.',
        'The <b>roughness</b> of a flower, a plant, a pebble or the ground isn’t used.',
      ]) +
      '<p>Two more, which aren’t silent. A rock’s random seed can’t be set, though the library’s own notes say it can. And “layers” means two things in the language: matter on top of matter, and what shows within a body.</p>' +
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

const part = ([id, title, body]: Section) => `<section class="part"><h2 id="${id}">${title}</h2>${body}</section>`;
const STYLE = `
.scene{margin:1.4em 0}.scene svg{display:block;width:100%;height:auto;border-radius:6px}
.wide svg{min-width:680px}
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
    title: 'Forms and properties · Phylomorph',
    description:
      'Every form in Arising and every property it can have: what is shared, what could be, and what shouldn’t.',
    head: '<link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `<span class="label">Forms and properties</span><ul>${sections.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../arising/?eye">Open Arising</a></li><li><a href="../vision/">The vision</a></li></ul>`,
    main: `<article class="doc">
<div class="head"><h1>Forms and properties</h1></div>
<p class="lead"><b>A rock can be touched and the moon can’t. A person has glowing lines and a mountain doesn’t. Why?</b> This page lays every form in Arising beside every property, to find what is shared, what could be, and what is better left apart.</p>
${sections.map(part).join('\n')}
</article>`,
    style: fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') + STYLE,
    script: searchTheDesign('../design/'),
  });
