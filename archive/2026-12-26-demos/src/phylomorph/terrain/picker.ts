// The picker: one half-height sheet with tabs, for choosing a preset (for the land or the sky) or a step (to add or to replace one); the step list, being long, has a search.
// A preset list (`openPresets`): a tap on a row switches to it and closes the picker. A step list (`openPicker`): a tap previews it live (the message bar
// asks Keep or Cancel), and a mouse resting on a row previews it too.
import { type Handle, notice, withdraw } from './notice.ts';
import { el, row } from './ui.ts';

export type Item = { id: string; name: string; help: string };
export type Pick = {
  title: string;
  tabs: [string, Item[]][];
  /** a search box above the list: for long lists only */
  search?: boolean;
  current?: string | undefined;
  /** shows the item in the world (the picker's owner puts the world back on cancel) */
  preview: (id: string) => void;
  /** the world as it was before the picker opened */
  restore: () => void;
  /** the item stays: called after it was previewed */
  keep: (id: string) => void;
  /** the picker has gone (kept or not) */
  done?: () => void;
};

const SLIDE = 240; // ms: the picker slides up from the bottom edge as it opens, and back down as it closes (index.html .picker)
let shut: (() => void) | null = null;
export const pickerOpen = () => shut !== null;

/** a step list: a tap previews the item, and Keep or Cancel settles it */
export const openPicker = (p: Pick): void => show(p, false);
/** a preset list: a tap switches to the item and closes the picker */
export const openPresets = (p: Pick): void => show(p, true);

function show(p: Pick, instant: boolean): void {
  shut?.();
  const root = el('div', 'glass picker');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', p.title);
  const head = el('div', 'dhead');
  const x = el('button', 'ico', '×');
  x.type = 'button';
  x.setAttribute('aria-label', 'close');
  head.append(el('h2', '', p.title), x);
  const search = el('input', 'search');
  search.type = 'search';
  search.placeholder = 'Search';
  search.setAttribute('aria-label', 'search');
  const tabs = el('div', 'tabs');
  const list = el('div', 'plist');
  root.append(head, ...(p.search ? [search] : []), tabs, list);

  const start = p.tabs.findIndex(([, items]) => items.some((i) => i.id === p.current));
  let tab = Math.max(0, start);
  let query = '';
  let seen: Item | null = null; // the item on show in the world
  let timer = 0;
  let asking: Handle | null = null; // the line that asks Keep or Cancel

  const preview = (it: Item) => {
    if (seen?.id === it.id) return;
    seen = it;
    p.preview(it.id);
    for (const b of list.children) b.classList.toggle('hi', (b as HTMLElement).dataset['id'] === it.id);
    const prior = asking;
    asking = notice('question', `Previewing ${it.name}`, {
      buttons: [
        ['Keep', () => end(true)],
        ['Cancel', () => end(false)],
      ],
    });
    if (prior) withdraw(prior);
  };
  const end = (keep: boolean) => {
    clearTimeout(timer);
    shut = null;
    // it slides back down, then goes; inert at once, so a tap during the slide reaches what is behind it
    root.inert = true;
    root.classList.add('going');
    setTimeout(() => root.remove(), SLIDE);
    removeEventListener('keydown', key, true);
    if (asking) withdraw(asking);
    if (keep && seen) p.keep(seen.id);
    else if (seen) p.restore();
    p.done?.();
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // the picker closes first; the sheet stays
      end(false);
    }
  };
  addEventListener('keydown', key, true);
  shut = () => end(false);
  x.onclick = () => end(false);

  const fill = () => {
    list.replaceChildren();
    const q = query.trim().toLowerCase();
    const items = (p.tabs[tab]?.[1] ?? []).filter((i) => !q || `${i.name} ${i.help}`.toLowerCase().includes(q));
    for (const it of items) {
      const b = el('button', 'item');
      b.type = 'button';
      b.dataset['id'] = it.id;
      if (it.id === p.current) b.classList.add('cur');
      if (it.id === seen?.id) b.classList.add('hi');
      b.append(el('span', 'nm', it.name), el('span', 'one', it.help));
      b.onclick = () => {
        clearTimeout(timer);
        if (!instant) return preview(it);
        if (it.id !== p.current) {
          p.preview(it.id);
          seen = it;
        }
        end(true);
      };
      b.onpointerenter = (e) => {
        if (e.pointerType !== 'mouse' || instant) return;
        clearTimeout(timer);
        timer = window.setTimeout(() => preview(it), 140);
      };
      list.append(b);
    }
    if (!items.length) list.append(el('div', 'none', 'Nothing matches'));
  };
  const drawTabs = () => {
    tabs.replaceChildren();
    p.tabs.forEach(([name], i) => {
      const b = el('button', 'btn chip', name);
      b.type = 'button';
      b.classList.toggle('on', i === tab);
      b.onclick = () => {
        tab = i;
        drawTabs();
        fill();
      };
      tabs.append(b);
    });
    tabs.hidden = p.tabs.length < 2;
  };
  search.oninput = () => {
    query = search.value;
    fill();
  };
  drawTabs();
  fill();
  document.body.append(root);
  if (p.search) search.focus({ preventScroll: true });
  list.querySelector('.cur')?.scrollIntoView({ block: 'nearest' });
}

/** the preset row, for the land and the sky alike: a label, the current preset's name (or Custom) as a button that opens the picker */
export function presetRow(open: () => void, label = 'Preset') {
  const btn = el('button', 'btn name');
  btn.type = 'button';
  btn.onclick = open;
  return {
    row: row(label, btn),
    show: (name: string) => {
      btn.textContent = name;
    },
  };
}
