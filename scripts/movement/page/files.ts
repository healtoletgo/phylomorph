// Where the page reads the poses and the body from: this computer's server (show.ts), or on the website, the packs that Arising is published
// with (pack-files.ts). There it has no takes, no webcam and nothing that generates, as no recording is published.
import { type Body, readBody } from '../../../src/arising/body.ts';
import type { PackAlone } from '../opening.ts';
import { get } from './messages.ts';

/** whether this is the website's page (design/viewer.ts) */
export const published = (): boolean => document.documentElement.classList.contains('published');
const PACKS = '/arising/packs/';
export const json = async <T>(url: string): Promise<T> => (await (await get(url)).json()) as T;
export const bytes = async (url: string): Promise<ArrayBuffer> => (await get(url)).arrayBuffer();
/** a published file: it is stored gzipped, as the website's host sends it as it is */
async function unpacked(name: string): Promise<ArrayBuffer> {
  const { body } = await get(PACKS + name);
  if (!body) throw new Error(`${name} came with nothing in it. Load the page again.`);
  try {
    return await new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  } catch (cause) {
    throw new Error(`${name} came broken off, or could not be unpacked: ${cause}. Load the page again.`, { cause });
  }
}
export const bodyFile = async (): Promise<Body> =>
  readBody(await (published() ? unpacked('body.bin') : bytes('body.bin')));
/** a pack by itself, and its poses as they stand */
export async function packFile(pack: string): Promise<[told: PackAlone, stood: ArrayBuffer]> {
  if (!published()) {
    const file = `packs/${encodeURIComponent(pack)}`;
    return Promise.all([json<PackAlone>(`${file}.json`), bytes(`${file}.bin`)]);
  }
  const all = await json<{ name: string; file: string }[]>(`${PACKS}index.json`);
  const found = all.find(({ name }) => name === pack);
  if (!found) throw new Error(`there are only ${all.map(({ name }) => name).join(', ')}`);
  const [told, stood] = await Promise.all([unpacked(`${found.file}.bin`), unpacked(`${found.file}-stood.bin`)]);
  return [JSON.parse(new TextDecoder().decode(told)) as PackAlone, stood];
}
