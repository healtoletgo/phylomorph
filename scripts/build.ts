// The build: the scene and its studies as single-file pages, and the ink core set into every design page that carries
// it.
//   node scripts/build.ts
import { execFileSync } from 'node:child_process';
import { setInk } from './ink-pages.ts';
import { buildPhylomorph } from './phylomorph.ts';

const [studies, inked] = await Promise.all([buildPhylomorph(), setInk()]);
process.stdout.write(`built ${studies.join(', ')}\n`);
// the home page and the design document, last: the home page checks that every demo it links to is there
execFileSync(process.execPath, ['design/site.mjs'], {
  cwd: new URL('..', import.meta.url),
  stdio: 'inherit',
});
if (inked.length) process.stdout.write(`set the ink core into ${inked.join(', ')}\n`);
