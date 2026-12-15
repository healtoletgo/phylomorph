// The build: the scene and its studies as single-file pages, and the ink core set into every design page that carries
// it.
//   node scripts/build.ts
import { setInk } from './ink-pages.ts';
import { buildPhylomorph } from './phylomorph.ts';

const [studies, inked] = await Promise.all([buildPhylomorph(), setInk()]);
process.stdout.write(`built ${studies.join(', ')}\n`);
if (inked.length) process.stdout.write(`set the ink core into ${inked.join(', ')}\n`);
