// The address reader: the page's address (its #c=... hash) to the config it starts from, and the notes it owes the person.
// Pure (no page, no log), so a test can feed it every odd or old address.

import { type Config, toConfig, type View } from './config.ts';

/** the config of an address's hash, or `fallback` (a raw config) when the hash holds none or none that can be read; `notes` say why */
export function readAddress(
  hash: string,
  fallback: unknown,
): { config: Config; view: Pick<View, 'yaw' | 'pitch'> & { zoom?: number | 'life' }; notes: string[] } {
  const early: string[] = [];
  const m = /^#c=(.*)$/.exec(hash);
  let c: Record<string, unknown> | null = null;
  if (m?.[1]) {
    try {
      c = JSON.parse(decodeURIComponent(m[1]));
    } catch (e) {
      early.push(`the address's config could not be read, so the page starts from the default: ${e}`);
    }
  }
  if (c && (c['base'] || c['steps'])) {
    early.push(
      'the address holds a config in the earlier language, which this page cannot read: it starts from the default',
    );
    c = null;
  }
  const r = toConfig(c ?? fallback);
  return { ...r, notes: [...early, ...r.notes] };
}
