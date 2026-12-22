// The site's home page and, beside it, the design document. Run by scripts/build.ts.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { home } from './home.ts';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
fs.writeFileSync(at('../docs/phylomorph/index.html'), home(at('../docs/phylomorph'), at('../docs')));
execFileSync(process.execPath, [at('build.ts'), at('../docs/phylomorph/design'), '--site'], { stdio: 'inherit' });
