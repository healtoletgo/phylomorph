// The site's home page and, beside it, the design document. Run by scripts/build.ts.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {home} from './home.mjs';
const at=p=>fileURLToPath(new URL(p,import.meta.url));
fs.writeFileSync(at('../docs/phylomorph/index.html'),home(at('../docs/phylomorph'),at('../docs')));
execFileSync(process.execPath,[at('build.mjs'),at('../docs/phylomorph/design'),'--site'],{stdio:'inherit'});
