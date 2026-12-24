// The five principles as the site shows them, read from the one page they are written on (meta/principles.md).
import fs from 'node:fs';

const file = 'meta/principles.md';
const text = fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
export const PRINCIPLES = [...text.matchAll(/^\d\. \*\*(\w+)\.\*\* ([\s\S]*?)(?=\n\d\. |\n\n)/gm)].map(
  ([, name = '', said = '']) => [name, said.replace(/\s+/g, ' ')] as const,
);
if (PRINCIPLES.length !== 5)
  throw new Error(
    `${file}: found ${PRINCIPLES.length} principles, not five. Write instead: each on its own line as "1. **Name.** What it says."`,
  );
