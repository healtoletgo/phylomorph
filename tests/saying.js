// What the tests of lines said to the scene share. They are a few files, so that they run at once.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createReader } from '../src/arising/reader.js';
import { createSaying } from '../src/arising/saying.js';

// A line said to the running scene (src/arising/saying.js), on the estuary itself.
const read = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
export const files = [read('arising/bellstone-estuary.form'), read('language/prelude.form')];
// (read here and not in a worker; it keeps nothing of who asks, so one is enough)
const asked = createReader(...files);
/** a page whose weather is `now`, and on its way to `coming` */
export async function page(more = {}, before = { next: 1, parts: [] }) {
  const now = { cumulus: 0.28, windSpeed: 7, windFrom: 81.5, windGust: 0.75, visibility: 300, aurora: 0.45, mist: 0 };
  const on = { sent: null, coming: {}, now: { ...now, ...more } };
  on.kept = before;
  const motion = { coming: () => on.coming };
  const play = {
    can: (leaf) => !leaf.heart,
    begin(leaf) {
      on.played = leaf;
      if (leaf.change) on.coming = on.sent = leaf.change;
      return leaf.bell ? 'It is hidden.' : '';
    },
  };
  // (how the page tells where there is room, and what a layer that can't draw something does)
  const room = {
    ready: () => true,
    highAt: ({ x, z }) => Math.hypot(x, z) / 15,
    find: ({ height }) => ({ x: 0, z: -12, height: height ?? 0.8 }),
    seen: ({ x }) => ({ wet: false, hidden: null, inside: null, cut: false, off: x > 20 ? [100, -3] : null }),
  };
  const show = (added) => {
    if (added.words.some(({ text }) => text === 'no')) return Promise.reject(new Error('It is too long.'));
    on.added = added;
    return Promise.resolve();
  };
  const kept = {
    read: () => on.kept,
    write(next) {
      on.kept = next;
      return '';
    },
  };
  const later =
    (name) =>
    async (...of) =>
      structuredClone(asked[name](...of));
  const reader = { line: later('line'), named: later('named'), added: later('added'), own: later('own') };
  const say = await createSaying({
    ...{ reader, current: () => on.now, room, kept, show, motion, play },
  });
  return { on, say };
}
export const wrong = (say, line, says) =>
  assert.rejects(
    () => say(line),
    (error) => says.test(error.message) && error.line === 1 && error.col > 0 && error.help.length > 0,
    line,
  );
