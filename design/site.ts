// The site's home page and, beside it, the vision and the design document. Run by scripts/build.ts.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FORMS_IMAGES, forms } from './forms.ts';
import { home } from './home.ts';
import { IMAGES } from './intro.ts';
import { movement } from './movement.ts';
import { REPORT_IMAGES, report } from './report.ts';
import { vision } from './vision.ts';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
fs.mkdirSync(at('../docs/phylomorph/img/intro'), { recursive: true });
for (const f of IMAGES) fs.copyFileSync(at(`img/${f}`), at(`../docs/phylomorph/img/intro/${f}`));
fs.writeFileSync(at('../docs/phylomorph/index.html'), home(at('../docs/phylomorph'), at('../docs')));
fs.mkdirSync(at('../docs/phylomorph/vision'), { recursive: true });
fs.writeFileSync(at('../docs/phylomorph/vision/index.html'), vision());
fs.mkdirSync(at('../docs/phylomorph/movement'), { recursive: true });
for (const f of ['chair.png', 'turn.png']) fs.copyFileSync(at(`movement/${f}`), at(`../docs/phylomorph/movement/${f}`));
fs.writeFileSync(at('../docs/phylomorph/movement/index.html'), movement());
fs.mkdirSync(at('../docs/phylomorph/report'), { recursive: true });
for (const f of REPORT_IMAGES) fs.copyFileSync(at(`img/${f}`), at(`../docs/phylomorph/report/${f}`));
fs.writeFileSync(at('../docs/phylomorph/report/index.html'), report());
fs.mkdirSync(at('../docs/phylomorph/forms'), { recursive: true });
for (const f of FORMS_IMAGES) fs.copyFileSync(at(`img/${f}`), at(`../docs/phylomorph/forms/${f}`));
fs.writeFileSync(at('../docs/phylomorph/forms/index.html'), forms());
execFileSync(process.execPath, [at('build.ts'), at('../docs/phylomorph/design'), '--site'], { stdio: 'inherit' });
