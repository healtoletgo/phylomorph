import fs from 'node:fs';
import { searchTheDesign, shell } from './shore.ts';

export const movement = () => {
  const study = fs.readFileSync(new URL('movement/study.html', import.meta.url), 'utf8');
  const contents = [...study.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)]
    .map(([, id, title]) => `<li><a href="#${id}">${title}</a></li>`)
    .join('');
  return shell({
    title: 'Human movement · Phylomorph',
    description:
      'How a recorded movement or a yoga pose can reach the person in Arising. Experiments, measurements and offline tools.',
    head: '<link rel="icon" href="../img/mark.svg" type="image/svg+xml">',
    home: ['../', 'Phylomorph, home'],
    art: '../img/shore/',
    landscape: 'low',
    nav: `<span class="label">Human movement</span><ul>${contents}</ul>
<span class="label">Go</span><ul><li><a href="../">Home</a></li><li><a href="viewer/">The movement viewer</a></li><li><a href="../poses/">Poses and packs</a></li><li><a href="../arising/?eye">Open Arising</a></li></ul>`,
    main: `<article class="doc"><div class="head"><p class="lab">Research · 27 December 2026</p>
<h1>Human movement</h1></div>${study}</article>`,
    style:
      fs.readFileSync(new URL('style.css', import.meta.url), 'utf8') +
      'figure img{display:block;width:100%;height:auto;aspect-ratio:1200/850}.measurements{overflow-x:auto}td,code{overflow-wrap:anywhere}th{min-width:5em}',
    script: searchTheDesign('../design/'),
  });
};
