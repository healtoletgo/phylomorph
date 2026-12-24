// @ts-check
// A layer's shader is the shared WGSL (the light, the land, the wind: 80 KB) and its own. A browser works through all of
// it for each pipeline it builds, used or not (Safari 0.3 s or more), so only what its entry points reach is sent.

/** the name a declaration gives */
const NAMED = /\b(?:fn|struct|alias|const|override|var\s*(?:<[^>]*>)?)\s+([A-Za-z_]\w*)/;
const ENTRY = /@(?:vertex|fragment|compute)\b/;

/** The code's own declarations, in order, without its comments. @param {string} code */
function declarations(code) {
  const bare = code.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  const found = [];
  let from = 0;
  let depth = 0;
  for (const { 0: mark, index } of bare.matchAll(/[{};]/g)) {
    if (mark === '{') depth++;
    else if (mark === '}') depth--;
    if (depth > 0) continue;
    found.push(bare.slice(from, index + 1).trim());
    from = index + 1;
  }
  const rest = bare.slice(from).trim();
  if (depth !== 0 || rest) throw new Error(`The WGSL ends inside a declaration: ${(rest || bare).slice(-120)}`);
  return found.filter((text) => text !== ';');
}

/** The WGSL with only what its entry points reach. @param {string} code */
export function used(code) {
  const all = declarations(code);
  /** @type {Map<string, number>} */
  const places = new Map();
  /** @type {number[]} */
  const waiting = [];
  for (const [i, text] of all.entries()) {
    const name = NAMED.exec(text)?.[1];
    if (name) places.set(name, i);
    // (what has no name is said to the whole module: enable, requires, diagnostic, const_assert)
    if (!name || ENTRY.test(text)) waiting.push(i);
  }
  const kept = new Set(waiting);
  for (let i = waiting.pop(); i !== undefined; i = waiting.pop())
    for (const [word] of (all[i] ?? '').matchAll(/[A-Za-z_]\w*/g)) {
      const at = places.get(word);
      if (at === undefined || kept.has(at)) continue;
      kept.add(at);
      waiting.push(at);
    }
  return all.filter((_, i) => kept.has(i)).join('\n');
}
