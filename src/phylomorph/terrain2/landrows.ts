// The Land section: the preset, the sea level and a row per step. A row is a grip, a name with a digest of its values and a switch; a tap
// opens it in place (its sliders, choices, seed, help, Change, Delete). A merge's other lands are indented rows inside it.
// Every edit clones the land, changes the clone and sends it whole (`page.setLand`), so the world diffs it like any other config.

import { GROUP_NAMES, isRange, landName, OPS, type Op, type Param } from '../terrain/language.js';
import { TEMPLATES } from '../terrain/templates.js';
import { toConfig } from './config.ts';
import { clear, say } from './message.ts';
import { type Item, openPicker, pickerOpen } from './picker.ts';
import { chip, clamp, el, lit, row, sentence } from './ui.ts';

type Step = { op: string; seed?: number; off?: boolean; with?: Step[]; lands?: Step[][]; [k: string]: unknown };
type Loc = (string | number)[]; // from the root land to a land: [3, 'with'] or [3, 'lands', 1]
export type LandPage = {
  config: () => { land: unknown; sea: number };
  setLand: (patch: { land?: unknown; sea?: number }) => void;
};

const SOURCES = ['source'];
const STEPS = ['filter', 'merge'];
const at = (root: Step[], loc: Loc): Step[] =>
  loc.reduce<unknown>((cur, t) => (cur as Record<string | number, unknown>)[t], root) as Step[];
const op = (st: Step): Op => OPS[st.op] as Op;
const short = (label: string) => sentence(label.replace(/\s*\(.*$/, ''));
const nameOf = (d: Op) => sentence(d.name);
const decimals = (q: Param) => (String(q.step ?? 1).split('.')[1] ?? '').length;
const fmt = (q: Param, v: unknown) => {
  const f = (x: number) => String(+x.toFixed(decimals(q)));
  return isRange(v)
    ? `${f((v as number[])[0] ?? 0)}–${f((v as number[])[1] ?? 0)}`
    : typeof v === 'number'
      ? f(v)
      : String(v);
};

// ---- a step with every default filled (a new step, or the step a Change makes) ----
const DEFAULT_WITH: Step[] = [{ op: 'noise', type: 'gradient', scale: 313, octaves: 2, gain: 0.5 }, { op: 'gullies' }];
function fill(raw: Step): Step {
  const d = op(raw);
  const out: Step = { op: raw.op };
  if (d.seeded || raw.seed !== undefined) out.seed = raw.seed ?? 0;
  for (const q of d.params) out[q.n] = raw[q.n] ?? q.def;
  if (d.multi) out.lands = (raw.lands ?? [DEFAULT_WITH]).map((l) => l.map(fill));
  else if (d.group === 'merge')
    out.with = (raw.with ?? (d.defaultWith as Step[] | undefined) ?? DEFAULT_WITH).map(fill);
  return out;
}
const newStep = (id: string, seed?: number): Step => fill({ op: id, ...(seed === undefined ? {} : { seed }) });

const items = (groups: string[]): [string, Item[]][] =>
  groups.map((g) => [
    GROUP_NAMES[g] ?? g,
    Object.values(OPS)
      .filter((d) => d.group === g)
      .map((d) => ({ id: d.op, name: nameOf(d), help: d.help })),
  ]);

const presets = TEMPLATES.map((t) => {
  const c = toConfig(t.config as never).config;
  return { name: t.name, land: c.land as Step[], sea: c.sea };
});
const key = (land: unknown, sea: number) => JSON.stringify({ land, sea });
const presetKeys = presets.map((p) => key(p.land, p.sea));

export function createLand(host: HTMLElement, page: LandPage) {
  const open = new Set<string>(); // the rows that are open, by their place
  const body = el('div', 'landrows');
  host.append(body);
  let sea: HTMLInputElement | null = null;
  const presetBtn = el('button', 'btn name');
  presetBtn.type = 'button';

  const land = () => page.config().land as Step[];
  /** changes a clone of the land and sends it: one way in for every edit */
  const edit = (f: (root: Step[]) => void, then = true) => {
    const root = structuredClone(land());
    f(root);
    page.setLand({ land: root });
    if (then) render();
  };
  /** a slider drag: at most one world per frame */
  let pending: (() => void) | null = null;
  const later = (f: () => void) => {
    if (!pending)
      requestAnimationFrame(() => {
        const g = pending;
        pending = null;
        g?.();
      });
    pending = f;
  };
  const undo = (text: string, was: { land: unknown; sea: number }) =>
    say(
      text,
      [
        [
          'Undo',
          () => {
            page.setLand(was);
            clear();
            render();
            sync();
          },
        ],
      ],
      9000,
    );
  const snap = () => ({ land: structuredClone(land()), sea: page.config().sea });

  // ---- pickers ----
  const choosePreset = () => {
    const was = snap();
    const custom = !presetKeys.includes(key(was.land, was.sea));
    openPicker({
      title: 'Preset',
      tabs: [['Preset list', presets.map((p) => ({ id: p.name, name: p.name, help: landName(p.land) }))]],
      current: presets[presetKeys.indexOf(key(was.land, was.sea))]?.name,
      preview: (id) => {
        const p = presets.find((x) => x.name === id);
        if (p) page.setLand({ land: structuredClone(p.land), sea: p.sea });
      },
      restore: () => page.setLand(was),
      keep: (id) => {
        if (custom) undo(`Preset ${id}`, was);
      },
      done: () => {
        render();
        sync();
      },
    });
  };
  /** a step to add to `loc`'s land, or to put in place of the one at `k` */
  const chooseStep = (loc: Loc, k?: number) => {
    const was = snap();
    const first = k === 0;
    const current = k === undefined ? undefined : at(was.land as Step[], loc)[k]?.op;
    openPicker({
      title: k === undefined ? 'Add step' : 'Change step',
      tabs: items(first ? SOURCES : STEPS),
      ...(current ? { current } : {}),
      preview: (id) =>
        edit((root) => {
          const l = at(root, loc);
          const st = newStep(id, k === undefined ? undefined : l[k]?.seed);
          if (k === undefined) l.push(st);
          else l[k] = st;
        }, false),
      restore: () => page.setLand(was),
      keep: () => {},
      done: render,
    });
  };

  // ---- the controls of an open step ----
  const slider = (st: Step, q: Param, set: (v: unknown) => void, toggle: () => void) => {
    const r = el('div', 'srow');
    const v0 = st[q.n] ?? q.def;
    const out = el('button', 'val');
    out.type = 'button';
    const rng = isRange(v0);
    out.title = rng ? 'One value instead of a range' : 'A range instead of one value';
    out.setAttribute(
      'aria-label',
      `${short(q.label)}: ${rng ? 'range, make it one value' : 'one value, make it a range'}`,
    );
    out.onclick = toggle;
    const mk = () => {
      const i = el('input');
      i.type = 'range';
      i.min = String(q.min);
      i.max = String(q.max);
      i.step = String(q.step);
      i.setAttribute('aria-label', short(q.label));
      return i;
    };
    const p = (x: number) => `${((x - (q.min ?? 0)) / ((q.max ?? 1) - (q.min ?? 0))) * 100}%`;
    const box = el('div', rng ? 'dual' : 'one');
    const ins = rng ? [mk(), mk()] : [mk()];
    const read = (): unknown => {
      const v = ins.map((i) => Number(i.value));
      return rng ? (q.polar === 'sector' ? v : v.sort((a, b) => a - b)) : v[0];
    };
    const paint = () => {
      const v = st[q.n] ?? q.def;
      out.textContent = fmt(q, v);
      for (const i of ins) i.style.setProperty('--p', p(Number(i.value)));
    };
    ins.forEach((i, n) => {
      i.value = String(rng ? (v0 as number[])[n] : v0);
      i.oninput = () => {
        const v = read();
        st[q.n] = v;
        paint();
        later(() => set(v));
      };
    });
    box.append(...ins);
    r.append(el('span', 'lab', short(q.label)), out, box);
    paint();
    return r;
  };

  const control = (loc: Loc, k: number, st: Step, q: Param, digest: () => void) => {
    if (q.options) {
      const r = row(
        short(q.label),
        ...q.options.map((o) => {
          const b = chip(sentence(o), () => {
            edit((root) => {
              (at(root, loc)[k] as Step)[q.n] = o;
            });
          });
          lit(b, (st[q.n] ?? q.def) === o);
          return b;
        }),
      );
      r.classList.add('wrap');
      return r;
    }
    const set = (v: unknown) =>
      edit((root) => {
        (at(root, loc)[k] as Step)[q.n] = v;
      }, false);
    const toggle = () =>
      edit((root) => {
        const s = at(root, loc)[k] as Step;
        const v = s[q.n] ?? q.def;
        if (isRange(v)) s[q.n] = (v as number[]).reduce((a, b) => a + b, 0) / 2;
        else {
          const w = ((q.max ?? 1) - (q.min ?? 0)) * 0.1;
          const m = v as number;
          s[q.n] = [Math.max(q.min ?? m, m - w), Math.min(q.max ?? m, m + w)];
          s.seed ??= 0;
        }
      });
    return slider(
      st,
      q,
      (v) => {
        set(v);
        digest();
      },
      toggle,
    );
  };

  // ---- a land: its step rows, then Add step ----
  const landRows = (loc: Loc, depth: number, union?: { i: number; count: number; at: Loc; k: number }): HTMLElement => {
    const box = el('div', depth ? 'land sub' : 'land');
    const list = at(land(), loc);
    for (const [k, st] of list.entries()) box.append(stepRow(loc, k, st, depth, k === 0 ? union : undefined));
    const add = el('button', 'row addrow', 'Add step');
    add.type = 'button';
    add.onclick = () => chooseStep(loc);
    box.append(add);
    return box;
  };

  const stepRow = (
    loc: Loc,
    k: number,
    shared: Step,
    depth: number,
    union?: { i: number; count: number; at: Loc; k: number },
  ) => {
    const st: Step = { ...shared }; // this row's own view of the values, which the slider moves while it is dragged
    const d = op(st);
    const id = `${loc.join('.')}#${k}`;
    const wrap = el('div', 'step');
    wrap.dataset['k'] = String(k);
    const head = el('div', 'row srowh');
    const grip = el('button', 'ico grip', '⠇');
    grip.type = 'button';
    grip.setAttribute('aria-label', 'Move step');
    grip.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
    grip.dataset['at'] = id;
    grip.disabled = k === 0;
    const text = el('button', 'stext');
    text.type = 'button';
    text.setAttribute('aria-expanded', String(open.has(id)));
    const name = el('span', 'nm', nameOf(d));
    const dg = el('span', 'dg');
    const digest = () => {
      const bits = d.params.slice(0, 4).map((q) => `${short(q.label)} ${fmt(q, st[q.n] ?? q.def)}`);
      dg.textContent = d.multi ? `${st.lands?.length ?? 0} lands, ${st['how']}` : bits.join(' · ');
    };
    digest();
    text.append(name, dg);
    text.onclick = () => {
      if (open.has(id)) open.delete(id);
      else open.add(id);
      render();
    };
    head.append(grip, text);
    if (k > 0) {
      const sw = el('button', 'switch');
      sw.type = 'button';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', `${nameOf(d)} on or off`);
      sw.setAttribute('aria-checked', String(!st.off));
      sw.onclick = () =>
        edit((root) => {
          const s = at(root, loc)[k] as Step;
          if (s.off) delete s.off;
          else s.off = true;
        });
      head.append(sw);
    }
    if (st.off) wrap.classList.add('off');
    drag(grip, wrap, loc, k);
    grip.onkeydown = (e) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const to = clamp(k + (e.key === 'ArrowUp' ? -1 : 1), 1, at(land(), loc).length - 1);
      if (to === k) return;
      moveStep(loc, k, to);
      (body.querySelector(`.grip[data-at="${loc.join('.')}#${to}"]`) as HTMLElement | null)?.focus();
    };
    wrap.append(head);

    if (open.has(id)) {
      const more = el('div', 'sbody');
      for (const q of d.params) more.append(control(loc, k, st, q, digest));
      if (d.seeded || st.seed !== undefined) {
        const n = el('input', 'num');
        n.type = 'number';
        n.min = '0';
        n.step = '1';
        n.value = String(st.seed ?? 0);
        n.setAttribute('aria-label', 'seed');
        const setSeed = (v: number) =>
          later(() =>
            edit((root) => {
              (at(root, loc)[k] as Step).seed = Math.max(0, Math.floor(v) || 0);
            }, false),
          );
        n.oninput = () => setSeed(Number(n.value));
        more.append(
          row(
            'Seed',
            n,
            chip('Shuffle', () => {
              const v = Math.floor(Math.random() * 1000);
              n.value = String(v);
              setSeed(v);
            }),
          ),
        );
      }
      const help = el('p', 'help', d.help);
      if (d.by && d.by !== 'ours') {
        help.append(' ');
        if (d.link) {
          const a = el('a', '', d.by);
          a.href = d.link;
          a.target = '_blank';
          a.rel = 'noopener';
          help.append(a);
        } else help.append(`(${d.by})`);
      }
      more.append(help);
      const acts = row(
        '',
        chip('Change', () => chooseStep(loc, k)),
      );
      acts.classList.add('acts');
      if (union && union.count > 1 && k === 0) {
        acts
          .querySelector('.ctl')
          ?.append(chip('Delete land', () => removeLand(union.at, union.k, union.i, nameOf(d))));
      } else if (k > 0) acts.querySelector('.ctl')?.append(chip('Delete', () => removeStep(loc, k, nameOf(d))));
      more.append(acts);
      // a merge's other lands
      if (st.with) more.append(landRows([...loc, k, 'with'], depth + 1));
      if (st.lands) {
        for (const i of st.lands.keys())
          more.append(landRows([...loc, k, 'lands', i], depth + 1, { i, count: st.lands.length, at: loc, k }));
        const add = el('button', 'row addrow', 'Add land');
        add.type = 'button';
        add.onclick = () =>
          edit((root) => {
            ((at(root, loc)[k] as Step).lands as Step[][]).push([newStep('cone')]);
          });
        more.append(add);
      }
      wrap.append(more);
    }
    return wrap;
  };

  const removeStep = (loc: Loc, k: number, name: string) => {
    const was = snap();
    edit((root) => {
      at(root, loc).splice(k, 1);
    });
    undo(`Deleted ${name}`, was);
  };
  const removeLand = (loc: Loc, k: number, i: number, name: string) => {
    const was = snap();
    edit((root) => {
      ((at(root, loc)[k] as Step).lands as Step[][]).splice(i, 1);
    });
    undo(`Deleted land ${name}`, was);
  };

  // ---- the grip: drag a step to another place in its own land (the source stays first) ----
  const drag = (grip: HTMLElement, wrap: HTMLElement, loc: Loc, k: number) => {
    grip.onpointerdown = (e) => {
      if (e.button || k === 0) return;
      e.preventDefault();
      const sibs = [...(wrap.parentElement?.children ?? [])].filter((c) =>
        c.classList.contains('step'),
      ) as HTMLElement[];
      const rects = sibs.map((c) => c.getBoundingClientRect());
      const y0 = e.clientY;
      let to = k;
      wrap.classList.add('lift');
      const move = (m: PointerEvent) => {
        const dy = m.clientY - y0;
        const mid = (rects[k]?.top ?? 0) + (rects[k]?.height ?? 0) / 2 + dy;
        to = clamp(
          sibs.reduce(
            (n, _, j) => n + (j !== k && j > 0 && (rects[j]?.top ?? 0) + (rects[j]?.height ?? 0) / 2 < mid ? 1 : 0),
            0,
          ) + 1,
          1,
          sibs.length - 1,
        );
        wrap.style.transform = `translateY(${dy}px)`;
      };
      const up = (u: PointerEvent) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        wrap.classList.remove('lift');
        wrap.style.transform = '';
        if (u.type === 'pointerup' && to !== k) moveStep(loc, k, to);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    };
  };
  const moveStep = (loc: Loc, k: number, to: number) =>
    edit((root) => {
      const l = at(root, loc);
      const [s] = l.splice(k, 1);
      if (s) l.splice(to, 0, s);
    });

  // ---- the section ----
  const seaValue = el('output');
  const sync = () => {
    const c = page.config();
    const here = presetKeys.indexOf(key(c.land, c.sea));
    presetBtn.textContent = presets[here]?.name ?? 'Custom';
    if (sea && document.activeElement !== sea) sea.value = String(c.sea);
    seaValue.textContent = `${Math.round(c.sea)} m`;
    sea?.style.setProperty('--p', `${((c.sea + 500) / 2000) * 100}%`);
  };
  function render() {
    if (pickerOpen()) return;
    const top = body.parentElement?.closest('.dbody')?.scrollTop ?? 0;
    sea = el('input');
    sea.type = 'range';
    sea.min = '-500';
    sea.max = '1500';
    sea.step = '5';
    sea.setAttribute('aria-label', 'Sea level');
    sea.oninput = () => {
      const v = Number(sea?.value);
      later(() => page.setLand({ sea: v }));
      sync();
    };
    presetBtn.onclick = choosePreset;
    const seaRow = row('Sea level', sea, seaValue);
    seaRow.classList.add('slide');
    body.replaceChildren(row('Preset', presetBtn), seaRow, landRows([], 0));
    sync();
    const sc = body.parentElement?.closest('.dbody');
    if (sc) sc.scrollTop = top;
  }
  w()['__land'] = { render, edit, choosePreset, chooseStep, moveStep, open, snap };
  return { render, sync };
}
const w = () => window as unknown as Record<string, unknown>;
