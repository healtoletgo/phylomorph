// The site's first page: Arising, every demo in one strip, and the way into the design document.
import fs from 'node:fs';
import { shell } from './shore.ts';

// newest first; every one of these must open and run
type Demo = [href: string, img: string, name: string, line: string];
type Row = [group: string, when: string, demos: Demo[]];
const DEMOS: Row[] = [
  [
    'Arising',
    'now',
    [
      ['arising/?eye', 'eye', 'The Eye', 'Look around a mountain valley'],
      ['arising/', 'day', 'Day and night', 'Drag time from noon to stars'],
      ['arising/?headland', 'headland', 'The Headland', 'A coast against the setting Sun'],
      ['arising/?pair', 'pair', 'A pair of moons', 'Two moons over one day'],
      ['arising/?moons', 'two-moons', 'Two moons', 'Add, move and light a moon'],
      ['arising/?mountains', 'mountains', 'Mountains', 'The land by itself'],
      ['arising/?first', 'first-light', 'First light', 'A single sunrise'],
    ],
  ],
  [
    'Whole worlds',
    '13 to 18 December',
    [
      ['bedrock/', 'bedrock', 'Bedrock', 'A meadow you can look across'],
      ['landfall/', 'landfall', 'Landfall', 'Pines, flowers, a river, weather'],
      ['landfall-first/', 'landfall-first', 'Landfall, the first', 'The same coast, a day earlier'],
      ['coastal/', 'coastal', 'Coastal world', 'The map all the later ones follow'],
    ],
  ],
  [
    'Water',
    '11 to 12 December',
    [
      ['water2/', 'rivers', 'Rivers and coasts', 'Lay a river, add an eddy'],
      ['water/', 'water', 'Water lab', 'One pool, one figure, any wave'],
      ['water-pool/', 'pool', 'Pool', 'Ripples that bounce off the walls'],
    ],
  ],
  [
    'Mountains and sky',
    '6 to 13 December',
    [
      ['terrain/', 'terrain', 'Terrain', 'Mountains, weather and real stars'],
      ['terrain-first/', 'terrain-first', 'Terrain, the first', 'A ring of bare mountains'],
      ['mountains.html', 'massif', 'Peaks', 'Steep stone, drawn by ink'],
      ['land.html', 'land', 'Land', 'Clouds over a painted range'],
    ],
  ],
  [
    'Ink, plants and the body',
    '3 to 7 December',
    [
      ['scene.html', 'evening', 'Evening, one breath', 'A person, a branch and an ensō'],
      ['looks.html', 'looks', 'One ink', 'Put any look on any thing'],
      ['ink.html', 'ink', 'Ink', 'Drops that join, neck and part'],
      ['plant.html', 'plant', 'Plants', 'Sunlight through a leaf'],
      ['body.html', 'body', 'The body', 'A figure that breathes'],
      ['board.html', 'light-board', 'Light board', 'One light from eight sides'],
      ['ink/ink-and-light.html', 'ink-and-light', 'Ink and light', 'Where the ink began'],
      ['vegetation/study.html', 'vegetation', 'Vegetation', 'A menu that grows and flowers'],
      ['landscape/foreground.html', 'foregrounds', 'Foregrounds', 'What stands close to the eye'],
      ['human-form/explorer.html', 'human-form', 'Human form', 'Pose a body, see its bones'],
      ['explorers/ten-breaths.html', 'ten-breaths', 'Ten breaths', 'Draw a circle by breathing'],
    ],
  ],
];

// the document's tabs, and the question each one answers
const TABS: [id: string, title: string, question: string][] = [
  ['tour', 'Tour', 'Which demos should I try first?'],
  ['philosophy', 'Philosophy', 'What is this really about?'],
  ['experience', 'Experience', 'What is it like to use?'],
  ['light', 'Nature', 'What should it look like?'],
  ['language', 'Language', 'How is a scene written down?'],
  ['approach', 'Architecture', 'How does it work underneath?'],
  ['performance', 'Implementation', 'Is it fast, and does it break?'],
  ['plan', 'Plan', 'What happens next?'],
  ['review', 'Review', 'What could be wrong with it?'],
];

// pages kept for their history
const NOTES: [href: string, title: string, when: string][] = [
  ['matter.html', 'Matter and form in full', 'the first design, 5 December'],
  ['kernel.html', 'One ink, every look', 'what the ink could do'],
  ['landfall/notes/', 'How Landfall was built', 'notes and pictures'],
  ['landfall-review.html', 'Landfall reviewed', '13 December'],
  ['water.html', 'Water, researched', 'rivers, eddies and waves'],
  ['ink/guide.html', 'The guide to ink', 'early December'],
  ['ink/world.html', 'The world in ink', 'early December'],
  ['ink/natural-world.html', 'The natural world in ink', 'early December'],
  ['ink/human-form.html', 'The human form in ink', 'early December'],
  ['vegetation/assessment.html', 'Vegetation assessed', 'early December'],
  ['https://healtoletgo.com/working.html', 'How the work is done', 'at Heal to Let Go'],
];

const card = ([href, img, name, line]: Demo) =>
  `<li><a href="${href}"><img src="img/demos/${img}.jpg" alt="" width="600" height="400" loading="lazy"><b>${name}</b><span>${line}</span></a></li>`;
const count = DEMOS.flatMap((g) => g[2]).length;

/** checks that every local page and picture exists under `docs` (the site's root), then returns the page */
export function home(docs: string, beside: string) {
  const missing: string[] = [];
  for (const [, , l] of DEMOS)
    for (const [, img] of l) if (!fs.existsSync(`${docs}/img/demos/${img}.jpg`)) missing.push(`img/demos/${img}.jpg`);
  for (const href of [...DEMOS.flatMap((g) => g[2]).map((d) => d[0]), ...NOTES.map((n) => n[0])]) {
    if (href.startsWith('https:')) continue;
    const f = (href.split('?')[0] ?? '').replace(/\/$/, '/index.html');
    // Arising and Bedrock are built after this page
    if (/^(arising|bedrock)\//.test(f)) continue;
    if (!fs.existsSync(`${docs}/${f}`) && !fs.existsSync(`${beside}/${f}`)) missing.push(f);
  }
  if (missing.length) throw new Error(`home page: these are linked but do not exist: ${missing.join(', ')}`);
  return shell({
    title: 'Phylomorph',
    description:
      'What is the language of dreams? Phylomorph is a library for building places where a mountain, your hand and a thought can answer each other. Open the newest version, every earlier one, and the complete design.',
    head: '<meta property="og:title" content="Phylomorph"><meta property="og:image" content="https://phylomorph.healtoletgo.com/img/dusk.jpg"><link rel="icon" href="img/mark.svg" type="image/svg+xml">',
    home: ['./', 'Phylomorph, home'],
    nav: `<span class="label">This page</span><ul><li><a href="#start">The language of dreams</a></li><li><a href="#demos">Every version</a></li><li><a href="#design">The design</a></li><li><a href="#notes">Older notes</a></li></ul>
<span class="label">Go</span><ul><li><a href="arising/?eye">Open Arising</a></li><li><a href="design/">Read the design</a></li><li><a href="https://github.com/healtoletgo/phylomorph">Source</a></li><li><a href="https://healtoletgo.com/">Heal to Let Go</a></li></ul>`,
    main: `<section class="intro" id="start"><h1>What is the language of dreams?</h1>
<p class="lead">In a dream, a mountain can become a face, and a sentence a landscape. Phylomorph is a library for building places like that: describe things and how they relate, and it draws a living scene around one fixed point of view, working out only what that view needs.</p>
<p>Its first use will be in <a href="https://bell.healtoletgo.com/">Bell &amp; Silence</a>, a meditation app, giving its practices living landscapes. Today there are mountains, seas, skies and private notes.</p>
<p class="go"><a href="arising/?eye">Open Arising</a> <a href="design/">Read the design</a></p></section>
<section id="demos" aria-labelledby="d"><div class="bar"><h2 id="d">Every version still runs</h2><p>${count} demos, newest first</p><span class="move" hidden><button type="button" data-by="-1" aria-label="Newer demos">←</button><button type="button" data-by="1" aria-label="Older demos">→</button></span></div>
<div class="strip" tabindex="0" role="group" aria-label="Demos, scroll sideways">${DEMOS.map(([t, when, l]) => `<section><h3>${t} <span>${when}</span></h3><ul>${l.map(card).join('')}</ul></section>`).join('')}</div></section>
<section class="door" id="design" aria-labelledby="dz"><h2 id="dz"><a href="design/">What if a mountain, your hand and a thought could become each other?</a></h2>
<p>The design says what comes next, and how. Each part answers one question.</p>
<ul>${TABS.map(([id, t, q]) => `<li><a href="design/#${id}"><b>${t}</b><span>${q}</span></a></li>`).join('')}</ul></section>
<section class="notes" id="notes" aria-labelledby="nz"><h2 id="nz">Older notes and studies</h2><ul>${NOTES.map(([h, t, s]) => `<li><a href="${h}">${t}</a> <span>${s}</span></li>`).join('')}</ul></section>`,
    style: fs.readFileSync(new URL('home.css', import.meta.url), 'utf8'),
    script: `{const f=document.getElementById('find');f.placeholder='Search the design';f.addEventListener('keydown',e=>{const q=f.value.trim();if(e.key==='Enter'&&q)location.href='design/?q='+encodeURIComponent(q)})}
{const s=document.querySelector('.strip'),m=document.querySelector('.move'),[a,b]=m.children;
const show=()=>{m.hidden=s.scrollWidth<=s.clientWidth+1;a.disabled=s.scrollLeft<2;b.disabled=s.scrollLeft>s.scrollWidth-s.clientWidth-2};
m.addEventListener('click',e=>{const k=e.target.closest('button');if(k)s.scrollBy({left:k.dataset.by*s.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})});
s.addEventListener('scroll',show,{passive:true});addEventListener('resize',show);show()}`,
  });
}
