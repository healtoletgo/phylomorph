// What a breathing says on the page: when to breathe in and out, and which breath it is; and its button among the page's
// own controls.
const SAID = { coming: '', in: 'Breathe in', out: 'Breathe out', closed: 'Rest', gathering: '', home: '' };

/** `leaves`: each leaf the scene's seeds begin with, and its seed. `begin` starts a breathing from a seed. `tell` is
 * called again and again, for as long as the page is. */
export function createWords({ breathing, leaves, begin }) {
  const words = document.createElement('p');
  words.className = 'breathing-words';
  words.setAttribute('role', 'status');
  document.body.append(words);
  const button = document.getElementById('breathe');
  const written = ({ leaf, seed }) =>
    leaf.breathing
      ? [{ of: leaf.breathing, seed }]
      : (leaf.leaves ?? []).flatMap((inner) => written({ leaf: inner, seed }));
  const [first] = leaves.flatMap(written);
  button.hidden = !first;
  button.onclick = () => {
    if (breathing.stage()) breathing.letGo();
    else begin(first.of, first.seed);
  };
  let told = '';
  return {
    tell() {
      const stage = breathing.stage();
      const line = stage ? SAID[stage.doing] : '';
      const next = ['in', 'out'].includes(stage?.doing) ? `${line} · ${stage.breath + 1} of ${stage.count}` : line;
      button.textContent = stage ? 'Stop breathing' : 'Breathe';
      if (next !== told) {
        told = next;
        words.textContent = next;
      }
    },
  };
}
