// Check the viewer's literal element references and derive their DOM types from the same markup.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = 'src/arising';
const html = readFileSync(`${root}/index.html`, 'utf8');
const elements = new Map<string, string>();
for (const [, tag, id] of html.matchAll(/<([a-z]+)\b[^>]*?\sid="([^"]+)"/g)) {
  if (!id || !tag) continue;
  if (elements.has(id)) throw new Error(`Duplicate Arising control #${id}`);
  elements.set(id, tag);
}
for (const file of readdirSync(root).filter((name) => name.endsWith('.js'))) {
  const source = readFileSync(`${root}/${file}`, 'utf8');
  for (const [, id] of source.matchAll(/\b(?:el|getElementById)\(['"]([\w-]+)['"]\)/g)) {
    if (id && !elements.has(id)) throw new Error(`${file} references missing Arising control #${id}`);
  }
}
if (process.argv.includes('--generate')) {
  const out = 'docs/phylomorph/arising';
  mkdirSync(out, { recursive: true });
  const members = Array.from(elements, ([id, tag]) => `  '${id}': HTMLElementTagNameMap['${tag}'];`);
  writeFileSync(`${out}/controls.d.ts`, `interface ArisingControls {\n${members.join('\n')}\n}\n`);
}
