// What each pose is called: a name of its own, that no other has, and its synonyms. Names given by hand are in names.ts.
import type { Entry } from './library.ts';
import { NAMES } from './names.ts';
import type { VariantAt } from './variants.ts';

/** Name every entry, and say of each variant what it is one of. What nobody has named is called by its description, or if it is a
 * variant by its pose's name and its number. */
export function nameAll(entries: readonly Entry[], variants: readonly (VariantAt | undefined)[]): void {
  const named = given(entries);
  const taken = new Map<string, Entry>();
  const take = (entry: Entry, name: string): void => {
    const same = taken.get(name.toLowerCase());
    if (same)
      throw new Error(`Two poses would be called "${name}": ${where(same)} and ${where(entry)}. Change names.ts.`);
    taken.set(name.toLowerCase(), entry);
    entry.name = name;
  };
  const without: number[] = [];
  entries.forEach((entry, i) => {
    const mine = named.get(entry);
    entry.synonyms = mine?.synonyms ?? entry.synonyms;
    const name = mine?.name ?? (entry.page ? entry.name : undefined);
    // (what others drew twice under one name has it once)
    if (name === undefined || (entry.page && taken.has(name.toLowerCase()))) without.push(i);
    else take(entry, name);
  });
  for (const i of without) {
    if (variants[i]) continue;
    const entry = entries[i] as Entry;
    let [name, n] = [entry.description, 1];
    while (taken.has(name.toLowerCase())) name = `${entry.description} (${++n})`;
    take(entry, name);
  }
  const unnamed = new Set(without);
  const counts = new Map<number, number>();
  entries.forEach((entry, i) => {
    const variant = variants[i];
    if (!variant) {
      delete entry.variantOf;
      return;
    }
    const lead = (entries[variant.of] as Entry).name;
    const n = (counts.get(variant.of) ?? 0) + 1;
    counts.set(variant.of, n);
    if (unnamed.has(i)) take(entry, `${lead}, variant ${n}`);
    entry.variantOf = { pose: lead, otherSide: variant.otherSide };
  });
}
const where = ({ takes, page }: Entry): string =>
  page ?? Object.entries(takes ?? {})[0]?.join(' at ') ?? 'one of no take';

/** The names given by hand, each with the entry that has its moment. */
function given(entries: readonly Entry[]): Map<Entry, { name: string; synonyms: string[] }> {
  const at = new Map<string, Entry>();
  for (const entry of entries)
    for (const [take, times] of Object.entries(entry.takes ?? {}))
      for (const time of times) at.set(`${take} ${time}`, entry);
  const out = new Map<Entry, { name: string; synonyms: string[] }>();
  const wrong: string[] = [];
  for (const [take, time, name, ...synonyms] of NAMES) {
    const entry = at.get(`${take} ${time}`);
    const had = entry && out.get(entry);
    if (!entry) wrong.push(`"${name}": no pose has ${take} at ${time} s`);
    else if (had) wrong.push(`"${name}" and "${had.name}" are one pose now`);
    else out.set(entry, { name, synonyms });
  }
  if (wrong.length) throw new Error(`Names in names.ts that do not fit the poses:\n  ${wrong.join('\n  ')}`);
  return out;
}
