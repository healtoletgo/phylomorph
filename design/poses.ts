// Poses and packs, at /poses/ (Shawn, 2026-12-31): Core's twelve poses with the body going by its links, and a proposal of how every other
// pose of the movement library would hang from them. The packs are in movement/packs.ts; `node design/movement/propose.ts` checks them and
// writes movement/packs-graph.json, which this shows.
//
// Language check. Words: none is new. Pack, pose, link, move and `requires` are the movement library's (meta/design/movement-library.md).
// The proposal's own file is a list to read, and not a pack's format: no pack is written from it before Shawn has been through it.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';
import { bodyDrawn, packsAlone } from '../scripts/movement/opening.ts';
import { body } from '../scripts/movement/rig.ts';
import type { CoreAlone } from './movement/poses-page.ts';
import type { Graph } from './movement/propose.ts';
import { searchTheDesign, shell } from './shore.ts';

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const graph = JSON.parse(fs.readFileSync(here('movement/packs-graph.json'), 'utf8')) as Graph;

/** Core as the page has it: of the ways only Kimodo's routes, as what was recorded of people is not published */
function coreAlone(): CoreAlone {
  const core = packsAlone(body).find(({ name }) => name === 'Core');
  const pack = core?.told.packs[0];
  if (!core || !pack) throw new Error('There is no pack Core for the page /poses/ to show.');
  const names = (graph.packs[0]?.poses ?? []).map((i) => graph.poses[i]?.name);
  if (names.join() !== pack.poses.join())
    throw new Error('packs-graph.json has other poses in Core than the library. Run node design/movement/propose.ts.');
  return {
    poses: core.told.poses.map((pose) => ({ ...pose, takes: {} })),
    rules: core.told.rules,
    links: core.told.links,
    pack: {
      ...pack,
      links: pack.links.map(({ from, to, ways }) => {
        const made = ways.filter((way) => 'model' in way);
        if (!made.length)
          throw new Error(`Core has no way of Kimodo's from ${from} to ${to}, so /poses/ cannot show it.`);
        return { from, to, ways: made };
      }),
    },
  };
}
/** the files that the page asks for; it unpacks them itself, as the host sends a body file as it is */
export function posesFiles(): [name: string, bytes: Uint8Array][] {
  return [
    ['body.bin.gz', gzipSync(bodyDrawn(here('../scripts/phylomorph-body/body.bin')))],
    ['core.json.gz', gzipSync(JSON.stringify(coreAlone()))],
    [
      'poses.js',
      buildSync({
        entryPoints: [here('movement/poses-page.ts')],
        ...{ bundle: true, minify: true, write: false, format: 'esm', target: 'es2022' },
      }).outputFiles[0]?.contents as Uint8Array,
    ],
  ];
}

const others = graph.packs.slice(1);
const nameOf = (i: number): string => graph.poses[i]?.name ?? '';
const moves = others.reduce((sum, { links }) => sum + 2 * links.length, 0);
const hours = Math.round(others.reduce((sum, { minutes }) => sum + minutes, 0) / 6) / 10;
const row = ({ name, says, poses: own, joins, links, kilobytes }: Graph['packs'][number]): string =>
  `<tr><td><b>${name}</b><br>${says}<details><summary>Its poses</summary>${own.map(nameOf).join(' · ')}</details></td><td>${joins.map(nameOf).join(' · ') || 'nothing: it is the first'}</td><td>${own.length}</td><td>${links.length}</td><td>${kilobytes} KB</td></tr>`;

export const poses = (): string =>
  shell({
    title: 'Poses and packs · Phylomorph',
    description:
      'Core’s twelve poses and the links between them, to press and watch, and a proposal for every other pose of the movement library in packs that hang from Core.',
    head: '<link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `<span class="label">Poses and packs</span><ul><li><a href="#core-poses">Core</a></li><li><a href="#every-pose">Every pose</a></li><li><a href="#one-pack">One pack</a></li><li><a href="#breakdown">The breakdown</a></li><li><a href="#to-decide">To decide</a></li></ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="../movement/">Human movement</a></li><li><a href="../arising/?eye">Open Arising</a></li></ul>`,
    main: `<article class="doc wide"><div class="head"><p class="lab">Proposal · 31 December 2026</p>
<h1>Poses and packs</h1><p>The body goes from pose to pose only by links, and each link is a move made for those two poses. Core is built. The other ${others.length} packs are a proposal.</p></div>
<h2 id="core-poses">Core</h2>
<p>${graph.packs[0]?.poses.length} poses and ${graph.packs[0]?.links.length} links. Press a pose and the body goes there, by way of others where no link leads straight to it. Drag the body to turn it.</p>
<div class="walk"><div class="stand loading" id="stand"><canvas id="stage" aria-label="The body, going from pose to pose"></canvas><div class="room" id="room"></div><p aria-live="polite"><b id="route">Standing at ease</b><span id="length">The body is loading.</span></p></div>
<div class="core" id="core"></div></div>
<label class="by-itself"><input type="checkbox" id="by-itself"> Go on by itself</label>
<p class="cap">Each line goes both ways, but for the dashed one: from Child the body goes straight to Downward-facing dog, and comes back by Table.</p>
<h2 id="every-pose">Every pose</h2>
<p>All ${graph.poses.length} poses, each in one pack. Core stands in the middle. A line shows which of its poses a pack hangs from. Two packs hang from another pack. Press a pack, or one of Core’s poses.</p>
<label class="find-pose">Find a pose<input id="find-pose" list="pose-names" autocomplete="off" placeholder="Warrior II"></label><datalist id="pose-names"></datalist><p id="found" aria-live="polite"></p>
<div class="map" id="map"></div>
<h2 id="one-pack">One pack: <span id="pack-name"></span></h2>
<p id="pack-says" aria-live="polite"></p>
<div class="tree" id="tree"></div>
<p class="cap">Ringed poses at the left belong to another pack. A dashed line is an extra link, so that the body need not go back the way it came. Every link here goes both ways.</p>
<h2 id="breakdown">The breakdown</h2>
<p>No pose is more than three moves from Core. Between any two of the ${graph.poses.length} poses the body makes ${graph.moves.usual} moves on average, and ${graph.moves.most} at most. The links need ${moves} new moves in place of the ${(graph.poses.length * (graph.poses.length - 1)).toLocaleString('en')} that every pose to every other would take. Kimodo would make them in about ${hours} hours.</p>
<div class="scroll"><table class="packs"><thead><tr><th>Pack</th><th>Hangs from</th><th>Poses</th><th>Links</th><th>Download</th></tr></thead><tbody>${graph.packs.map(row).join('')}</tbody></table></div>
<p class="cap">Downloads are estimates, from what Core’s poses and moves take. The body itself is 0.6 MB, once.</p>
<h2 id="to-decide">To decide</h2>
<ul><li><b>What comes next.</b> I would build Seated stretches first. It hangs mostly from Staff, and sitting is where the old moves went most wrong.</li>
<li><b>Tai chi and strikes.</b> The library has recordings of people doing these. Their rhythm is the point, so I would learn those moves from the recordings and not from Kimodo.</li>
<li><b>Hard poses.</b> Deep hips, Arm balances and Upside down ask for moves Kimodo may not know. I would try three links of each before making the pack.</li>
<li><b>Left and right.</b> A pose on its other side would use the same moves mirrored, with nothing more to download. Core has no other sides yet.</li></ul>
<p class="cap">Movement data: <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>, and the yoga poses <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, after Open Yoga Poses, © Steve Ryan and contributors. <a href="https://github.com/healtoletgo/phylomorph/blob/main/scripts/movement/library/LICENSES.md">Every source and its terms</a>. Core’s moves were learned from NVIDIA’s Kimodo.</p></article><ul id="messages" aria-live="assertive"></ul><script type="application/json" id="graph">${JSON.stringify(graph).replaceAll('<', '\\u003c')}</script><script type="module" src="poses.js"></script>`,
    style:
      fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') +
      fs.readFileSync(new URL('movement/poses.css', import.meta.url), 'utf8'),
    script: searchTheDesign('../design/'),
  });
