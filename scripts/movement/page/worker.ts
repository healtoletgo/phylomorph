// Chooses which way the body goes, apart from the page: to try several takes up to a second, and the page goes on drawing.
import { readBody } from '../../../src/arising/body.ts';
import { type Entry, type Links, type Poses, traveller } from '../library.ts';
import type { Rules } from '../route.ts';
import { stoodFrom } from '../stood.ts';
import type { Asked, Told } from './choosing.ts';
import { get, words } from './messages.ts';

async function choosing(): Promise<ReturnType<typeof traveller>['choose']> {
  const [body, rules, links, poses, stood] = await Promise.all([
    get('body.bin').then(async (is) => readBody(await is.arrayBuffer())),
    get('rules.json').then(async (is) => (await is.json()) as Rules),
    get('links.json').then(async (is) => (await is.json()) as Links),
    get('poses.json').then(async (is) => ((await is.json()) as Poses).poses as Entry[]),
    get('stood.bin').then((is) => is.arrayBuffer()),
  ]);
  return traveller(body, rules, poses, links, stoodFrom(body, poses, stood)).choose;
}
const tell = (told: Told): void => postMessage(told);
const ready = choosing();
ready.catch((error: unknown) => tell({ broken: words(error) }));
addEventListener('message', async ({ data }: MessageEvent<Asked>) => {
  try {
    const choose = await ready;
    tell({ id: data.id, choice: choose(data.start, data.entry, data.mirrored) });
  } catch (error) {
    // (one that is broken has said so already, and the page has given up its questions)
    tell({ id: data.id, error: words(error) });
  }
});
