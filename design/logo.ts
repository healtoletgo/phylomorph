import fs from 'node:fs';

const D = new URL('../docs/phylomorph/img/', import.meta.url);
const read = (f: string) =>
  fs
    .readFileSync(new URL(f, D), 'utf8')
    .replace(/<style>[\s\S]*?<\/style>/, '')
    .replace(/ xmlns="[^"]+"/, '')
    .replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true"')
    .trim();
// the header is always dark, so its copy always wears the dark colours
export const logo = (k: string) =>
  `<span class="logo pm-${k}">${read('mark.svg')}${read('wordmark.svg').replaceAll('phylomorph-y', `pm-y-${k}`)}</span>`;
export const STYLE = `.logo .leafL,.logo .letters{fill:var(--pmL)}.logo .leafR{fill:var(--pmR)}.logo .ink{fill:#bd7f00}.logo .y0{stop-color:var(--pmL)}.logo .y1{stop-color:#bd7f00}.pm-o{--pmL:light-dark(#3a7d12,#f5f1e6);--pmR:light-dark(#5f9e1f,#b6c98e)}.pm-s{--pmL:var(--brand);--pmR:var(--brandLeaf)}.pm-h{--pmL:#f5f1e6;--pmR:#b6c98e}
`;
