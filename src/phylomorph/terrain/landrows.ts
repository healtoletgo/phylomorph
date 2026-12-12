// The Land section: the preset, the sea level and a row per step. A row is a grip, a name with a digest of its values and a switch; a tap
// opens it in place (its sliders, choices, seed, help, Change, Delete). A merge's other lands are indented rows inside it.
// Every edit clones the land, changes the clone and sends it whole (`page.setLand`), so the world diffs it like any other config.

import { toConfig } from './config.ts';
import { LANDS, presetOf } from './lands.ts';
import {
  blank,
  DEFAULT_WITH_OF,
  GROUP_NAMES,
  isCourses,
  isOp,
  isRange,
  type Land,
  landName,
  MATERIALS,
  type MaterialName,
  type Num,
  OPS,
  type OpDef,
  type Param,
  type Range,
  type Step,
  say,
  sayLands,
  setValue,
  type Value,
  valueIn,
} from './language.ts';
import { materials } from './materials.ts';
import { notice } from './notice.ts';
import { type Item, openPicker, openPresets, pickerOpen, presetRow } from './picker.ts';
import { chip, clamp, el, lit, row, sentence, slider } from './ui.ts';

type Loc = (string | number)[]; // from the root land to a land: [3, 'with', 0] is the first land of step 3's `with`
export type LandPage = {
  config: () => { land: Land; sea: number; flow: number; surge: number; visibility: number };
  setLand: (patch: { land?: Land; sea?: number; flow?: number; surge?: number; visibility?: number }) => void;
};

const SOURCES = ['source'] as const;
const STEPS = ['filter', 'merge'] as const;
/** the land at a place: [] is the root, [3, 'with', 1] the second land of step 3's `with` */
const at = (root: Land, loc: Loc): Land => {
  let list = root;
  for (let i = 0; i < loc.length; ) {
    const st = list[Number(loc[i])];
    const next = loc[i + 1] === 'with' ? st?.with?.[Number(loc[i + 2])] : undefined;
    if (!next) throw new Error(`land row: no land at ${JSON.stringify(loc)} (stopped at ${i})`);
    list = next;
    i += 3;
  }
  return list;
};
/** the step at k in the land at `loc` */
const stepAt = (root: Land, loc: Loc, k: number): Step => {
  const st = at(root, loc)[k];
  if (!st) throw new Error(`land row: no step ${k} at ${JSON.stringify(loc)}`);
  return st;
};
const op = (st: Step): OpDef => OPS[st.op];
/** the materials a step names, its own and those of the lands it holds, each once: what its summary shows */
const materialsOf = (st: Step): MaterialName[] => [
  ...new Set([...(st.material ? [st.material] : []), ...(st.with ?? []).flat().flatMap(materialsOf)]),
];
/** a material's colour as CSS: the scene's linear albedo to sRGB */
const css = (m: MaterialName): string => {
  const c = materials[m].colour.map((x) => {
    const y = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, y)) * 255);
  });
  return `rgb(${c.join(' ')})`;
};
const short = (label: string) => sentence(label.replace(/\s*\(.*$/, ''));
const nameOf = (d: OpDef) => sentence(d.name);
const decimals = (q: Num) => (String(q.step).split('.')[1] ?? '').length;
const fmt = (q: Param, v: Value) => {
  if (q.kind === 'choice') return String(v);
  if (q.kind === 'points') return `${Array.isArray(v) ? v.length : 0} ${isCourses(v) ? 'courses' : 'points'}`;
  if (q.off !== undefined && v === q.off) return 'Off';
  const f = (x: number) => String(+x.toFixed(decimals(q)));
  return isRange(v) ? `${f(v[0])}–${f(v[1])}` : typeof v === 'number' ? f(v) : String(v);
};

// ---- a step with every default filled (a new step, or the step a Change makes) ----
const DEFAULT_WITH: Land = [{ op: 'noise', type: 'gradient', scale: 313, octaves: 2, gain: 0.5 }, { op: 'gullies' }];
function fill(raw: Step): Step {
  const d = op(raw);
  const out = blank(raw.op);
  if (d.seeded || raw.seed !== undefined) out.seed = raw.seed ?? 0;
  if (raw.material !== undefined) out.material = raw.material;
  for (const q of d.params) setValue(out, q, valueIn(raw, q) ?? q.def);
  if (d.multi) out.with = (raw.with ?? [DEFAULT_WITH]).map((l) => l.map(fill));
  else if (raw.op === 'path' && raw.with)
    out.with = raw.with.map((l) => l.map(fill)); // a path's one land: the low ground it follows
  else if (d.group === 'merge') out.with = [(raw.with?.[0] ?? DEFAULT_WITH_OF[raw.op] ?? DEFAULT_WITH).map(fill)];
  return out;
}
const newStep = (id: Step['op'], seed?: number): Step =>
  fill({ ...blank(id), ...(seed === undefined ? {} : { seed }) });

const items = (groups: readonly (keyof typeof GROUP_NAMES)[]): [string, Item[]][] =>
  groups.map((g) => [
    GROUP_NAMES[g],
    Object.entries(OPS)
      .filter(([, d]) => d.group === g)
      .map(([id, d]) => ({ id, name: nameOf(d), help: d.help })),
  ]);

export function createLand(host: HTMLElement, page: LandPage, done: () => void) {
  const open = new Set<string>(); // the rows that are open, by their place
  const helped = new Set<string>(); // of those, the ones that show their help
  const body = el('div', 'landrows');
  host.append(body);
  let sea: HTMLInputElement | null = null;
  let seaWrite: (v: number) => void = () => {};
  let flow: HTMLInputElement | null = null;
  let flowWrite: (v: number) => void = () => {};
  let surge: HTMLInputElement | null = null;
  let surgeWrite: (v: number) => void = () => {};
  let vis: HTMLInputElement | null = null;
  let visWrite: (v: number) => void = () => {};
  /** the Land row's name opens the list of the presets' lands, as the Sky row's opens its weathers: picking one sets the land and sea only (the Scene row sets a whole preset) */
  const chooseLand = () => {
    const was = snap();
    const current = presetOf(was.land, was.sea);
    const landOf = (id: string) => {
      const p = LANDS.find((x) => x.name === id);
      if (!p) return null;
      const c = toConfig(p.config).config;
      return { land: c.land, sea: c.sea };
    };
    openPresets({
      title: 'Land',
      tabs: [
        ['Land list', LANDS.map((p) => ({ id: p.name, name: p.name, help: landName(landOf(p.name)?.land ?? []) }))],
      ],
      ...(current ? { current: current.name } : {}),
      preview: (id) => {
        const l = landOf(id);
        if (l) page.setLand(l);
      },
      restore: () => page.setLand(was),
      keep: (id) => {
        if (!current) undo(`Land ${id}`, was);
      },
      done: () => {
        render();
        done();
      },
    });
  };
  const preset = presetRow(chooseLand, 'Land'); // shown on the sheet's top page, not in the rows

  const land = () => page.config().land;
  /** changes a clone of the land and sends it, the rows left as they are: one way in for every edit */
  const change = (f: (root: Land) => void) => {
    const root = structuredClone(land());
    f(root);
    page.setLand({ land: root });
  };
  /** a change to the land, and the rows drawn again */
  const edit = (f: (root: Land) => void) => {
    change(f);
    render();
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
  const undo = (text: string, was: { land: Land; sea: number }) =>
    notice('question', text, {
      buttons: [
        [
          'Undo',
          () => {
            page.setLand(was);
            render();
            sync();
          },
        ],
      ],
      ms: 9000,
    });
  const snap = () => ({ land: structuredClone(land()), sea: page.config().sea });

  // ---- pickers ----
  /** a step to add to `loc`'s land, or to put in place of the one at `k` */
  const chooseStep = (loc: Loc, k?: number) => {
    const was = snap();
    const first = k === 0;
    const current = k === undefined ? undefined : at(was.land, loc)[k]?.op;
    openPicker({
      title: k === undefined ? 'Add step' : 'Change step',
      tabs: items(first ? SOURCES : STEPS),
      search: true,
      ...(current ? { current } : {}),
      preview: (id) =>
        change((root) => {
          if (!isOp(id)) throw new Error(`land row: the picker gave ${id}, which is no op`);
          const l = at(root, loc);
          const st = newStep(id, k === undefined ? undefined : l[k]?.seed);
          if (k === undefined) l.push(st);
          else l[k] = st;
        }),
      restore: () => page.setLand(was),
      keep: () => {},
      done: render,
    });
  };

  // ---- the controls of an open step: one line each, a label, the control, the value ----
  const track = (q: Num, v: Range) => {
    const pc = (x: number) => `${((x - q.min) / (q.max - q.min)) * 100}%`;
    const base = 'color-mix(in srgb, var(--fg) 25%, transparent)';
    const [a, b] = [pc(v[0]), pc(v[1])];
    return v[0] <= v[1]
      ? `linear-gradient(to right, ${base} ${a}, var(--acc) ${a} ${b}, ${base} ${b})`
      : `linear-gradient(to right, var(--acc) ${b}, ${base} ${b} ${a}, var(--acc) ${a})`; // a sector that crosses 0
  };
  const stepSlider = (st: Step, q: Num, set: (v: number | Range) => void, toggle: () => void) => {
    const r = el('div', 'srow');
    const v0 = valueIn(st, q) ?? q.def;
    const out = el('button', 'val');
    out.type = 'button';
    const rng = isRange(v0);
    out.title = rng ? 'One value instead of a range' : 'A range instead of one value';
    out.setAttribute(
      'aria-label',
      `${short(q.label)}: ${rng ? 'range, make it one value' : 'one value, make it a range'}`,
    );
    out.onclick = toggle;
    const box = el('div', rng ? 'dual' : 'one');
    if (isRange(v0)) box.style.setProperty('--trk', track(q, v0));
    const s = slider({
      label: short(q.label),
      min: q.min,
      max: q.max,
      step: q.step,
      value: isRange(v0) ? [v0[0], v0[1]] : v0,
      input: (vs) => {
        const pair: Range = [vs[0] ?? 0, vs[1] ?? 0];
        const ordered: Range = pair[0] <= pair[1] ? pair : [pair[1], pair[0]];
        const v: number | Range = rng ? (q.polar === 'sector' ? pair : ordered) : (vs[0] ?? 0);
        setValue(st, q, v);
        out.textContent = fmt(q, v);
        if (isRange(v)) box.style.setProperty('--trk', track(q, v));
        later(() => set(v));
      },
    });
    out.textContent = fmt(q, v0);
    box.append(...s.inputs);
    r.append(el('span', 'lab', short(q.label)), box, out);
    return r;
  };

  /** a choice: up to three words a segmented control, more a menu */
  const control = (loc: Loc, k: number, st: Step, q: Param, digest: () => void) => {
    if (q.kind === 'choice') {
      const now = valueIn(st, q) ?? q.def;
      const pick = (o: string) => edit((root) => setValue(stepAt(root, loc, k), q, o));
      if (q.options.length <= 3) {
        const seg = el('div', 'seg');
        seg.setAttribute('role', 'radiogroup');
        seg.setAttribute('aria-label', short(q.label));
        for (const o of q.options) {
          const b = chip(sentence(o), () => pick(o));
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', String(o === now));
          lit(b, o === now);
          seg.append(b);
        }
        return row(short(q.label), seg);
      }
      const sel = el('select', 'btn pick');
      sel.setAttribute('aria-label', short(q.label));
      for (const o of q.options) {
        const opt = el('option', '', sentence(o));
        opt.value = o;
        opt.selected = o === now;
        sel.append(opt);
      }
      sel.onchange = () => pick(sel.value);
      return row(short(q.label), sel);
    }
    // a list of places is read here, not edited (it is written in the land's text)
    if (q.kind === 'points') return row(short(q.label), el('span', 'val', fmt(q, valueIn(st, q) ?? q.def)));
    const set = (v: number | Range) => change((root) => setValue(stepAt(root, loc, k), q, v));
    const toggle = () =>
      edit((root) => {
        const s = stepAt(root, loc, k);
        const v = valueIn(s, q) ?? q.def;
        if (isRange(v)) setValue(s, q, (v[0] + v[1]) / 2);
        else {
          const w = (q.max - q.min) * 0.1;
          setValue(s, q, [Math.max(q.min, v - w), Math.min(q.max, v + w)]);
          s.seed ??= 0;
        }
      });
    return stepSlider(
      st,
      q,
      (v) => {
        set(v);
        digest();
      },
      toggle,
    );
  };

  /** a material's colour dot */
  const dot = (m: MaterialName | undefined) => {
    const d = el('i', m ? 'swatch' : 'swatch keep');
    if (m) d.style.background = css(m);
    return d;
  };

  // ---- a land: its step rows, then Add step (a land that is only one step shows no Add step until a row of it is open) ----
  const landRows = (loc: Loc, depth: number, union?: { i: number; count: number; at: Loc; k: number }): HTMLElement => {
    const box = el('div', depth ? 'land sub' : 'land');
    const list = at(land(), loc);
    for (const [k, st] of list.entries()) box.append(stepRow(loc, k, st, depth, k === 0 ? union : undefined));
    if (!depth || list.some((_, k) => open.has(`${loc.join('.')}#${k}`))) {
      const add = el('button', 'row addrow', 'Add step');
      add.type = 'button';
      add.onclick = () => chooseStep(loc);
      box.append(add);
    }
    return box;
  };

  // ---- the menu on a step's grip: Change, Delete, Help ----
  const menuOf = (anchor: HTMLElement, entries: [string, () => void][]) => {
    const m = el('div', 'menu');
    m.setAttribute('role', 'menu');
    const close = () => {
      m.remove();
      removeEventListener('pointerdown', away, true);
      removeEventListener('keydown', esc, true);
    };
    const away = (e: Event) => {
      if (!m.contains(e.target as Node)) close();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
        anchor.focus();
      }
    };
    for (const [text, run] of entries) {
      const b = el('button', 'btn', text);
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.onclick = () => {
        close();
        run();
      };
      m.append(b);
    }
    anchor.after(m);
    addEventListener('pointerdown', away, true);
    addEventListener('keydown', esc, true);
    (m.firstElementChild as HTMLElement | null)?.focus();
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
    const first = materialsOf(st)[0]; // its own material, else the first its lands hold
    if (first) wrap.style.setProperty('--mat', css(first));
    const head = el('div', 'row srowh');
    const grip = el('button', 'ico grip', '⠇');
    grip.type = 'button';
    grip.setAttribute('aria-label', 'Step menu: tap for Change, Delete, Help; drag to move');
    grip.setAttribute('aria-haspopup', 'menu');
    grip.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
    grip.dataset['at'] = id;
    const text = el('button', 'stext');
    text.type = 'button';
    text.setAttribute('aria-expanded', String(open.has(id)));
    const name = el('span', 'nm', nameOf(d));
    const dg = el('span', 'dg');
    const digest = () => {
      dg.replaceChildren();
      for (const m of materialsOf(st)) dg.append(dot(m), `${sentence(m)} `);
      const said = say(st);
      const nm = nameOf(d);
      dg.append(said.startsWith(nm) ? said.slice(nm.length).trimStart() : said); // every phrase begins with the name, which is bold beside it
      text.title = said;
    };
    digest();
    text.append(name, dg);
    text.onclick = () => {
      if (open.has(id)) open.delete(id);
      else open.add(id);
      render();
    };
    head.append(grip, text);
    const showHelp = () => {
      open.add(id);
      helped.add(id);
      render();
    };
    if (open.has(id)) {
      const qm = el('button', 'ico qm', '?');
      qm.type = 'button';
      qm.setAttribute('aria-label', `About ${nameOf(d)}`);
      qm.setAttribute('aria-pressed', String(helped.has(id)));
      qm.onclick = () => {
        if (helped.has(id)) helped.delete(id);
        else helped.add(id);
        render();
      };
      head.append(qm);
    }
    if (k > 0) {
      const sw = el('button', 'switch');
      sw.type = 'button';
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', `${nameOf(d)} on or off`);
      sw.setAttribute('aria-checked', String(!st.off));
      sw.onclick = () =>
        edit((root) => {
          const s = stepAt(root, loc, k);
          if (s.off) delete s.off;
          else s.off = true;
        });
      head.append(sw);
    }
    if (st.off) wrap.classList.add('off');
    const dragged = drag(grip, wrap, loc, k);
    // a tap on the grip (or Enter) opens the menu; a drag moves the step
    grip.onclick = () => {
      if (dragged()) return;
      const entries: [string, () => void][] = [['Change', () => chooseStep(loc, k)]];
      if (union && union.count > 1 && k === 0)
        entries.push(['Delete', () => removeLand(union.at, union.k, union.i, nameOf(d))]);
      else if (k > 0) entries.push(['Delete', () => removeStep(loc, k, nameOf(d))]);
      entries.push(['Help', showHelp]);
      menuOf(grip, entries);
    };
    head.onkeydown = (e) => {
      if (k === 0 || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      const to = clamp(k + (e.key === 'ArrowUp' ? -1 : 1), 1, at(land(), loc).length - 1);
      if (to === k) return;
      moveStep(loc, k, to);
      (body.querySelector(`.grip[data-at="${loc.join('.')}#${to}"]`) as HTMLElement | null)?.focus();
    };
    wrap.append(head);

    if (open.has(id)) {
      const more = el('div', 'sbody');
      if (helped.has(id)) {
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
      }
      if (st.with && d.multi) more.append(el('p', 'sum', sayLands(st.with)));
      for (const q of d.params) more.append(control(loc, k, st, q, digest));
      // what the step's result is made of; unset, it keeps the material of the land so far (a land that names none is soil)
      const dots = el('div', 'dots');
      const mv = el('span', 'mv', st.material ? sentence(st.material) : 'Keep');
      for (const m of [undefined, ...MATERIALS]) {
        const b = el('button', 'btn mdot');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(st.material === m));
        b.setAttribute('aria-label', m ? sentence(m) : 'Keep the material of the land so far');
        b.title = m ? sentence(m) : 'Keep the material of the land so far';
        b.append(dot(m));
        lit(b, st.material === m);
        b.onclick = () =>
          edit((root) => {
            const s = stepAt(root, loc, k);
            if (m) s.material = m;
            else delete s.material;
          });
        dots.append(b);
      }
      dots.append(mv);
      dots.setAttribute('role', 'radiogroup');
      dots.setAttribute('aria-label', 'Material');
      more.append(row('Material', dots));
      if (d.seeded || st.seed !== undefined) {
        const n = el('input', 'num');
        n.type = 'number';
        n.min = '0';
        n.step = '1';
        n.value = String(st.seed ?? 0);
        n.setAttribute('aria-label', 'seed');
        const setSeed = (v: number) =>
          later(() =>
            change((root) => {
              stepAt(root, loc, k).seed = Math.max(0, Math.floor(v) || 0);
            }),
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
      // a merge's other lands
      if (st.with && !d.multi) more.append(landRows([...loc, k, 'with', 0], depth + 1));
      if (st.with && d.multi) {
        for (const i of st.with.keys())
          more.append(landRows([...loc, k, 'with', i], depth + 1, { i, count: st.with.length, at: loc, k }));
        const add = el('button', 'row addrow', 'Add land');
        add.type = 'button';
        add.onclick = () =>
          edit((root) => {
            stepAt(root, loc, k).with?.push([newStep('cone')]);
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
      stepAt(root, loc, k).with?.splice(i, 1);
    });
    undo(`Deleted land ${name}`, was);
  };

  // ---- the grip: drag a step to another place in its own land (the source stays first) ----
  const drag = (grip: HTMLElement, wrap: HTMLElement, loc: Loc, k: number) => {
    let moved = false; // the last press was a drag, so its click is no tap
    grip.onpointerdown = (e) => {
      moved = false;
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
        if (Math.abs(dy) > 4) moved = true;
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
    return () => moved;
  };
  const moveStep = (loc: Loc, k: number, to: number) =>
    edit((root) => {
      const l = at(root, loc);
      const [s] = l.splice(k, 1);
      if (s) l.splice(to, 0, s);
    });

  // ---- the section ----
  const seaValue = el('output');
  const flowValue = el('output');
  const surgeValue = el('output');
  const visValue = el('output');
  const sync = () => {
    const c = page.config();
    preset.show(presetOf(c.land, c.sea)?.name ?? 'Custom');
    if (sea && document.activeElement !== sea) seaWrite(c.sea);
    seaValue.textContent = `${Math.round(c.sea)} m`;
    if (flow && document.activeElement !== flow) flowWrite(c.flow);
    if (surge && document.activeElement !== surge) surgeWrite(c.surge);
    if (vis && document.activeElement !== vis) visWrite(c.visibility);
    visValue.textContent = `${c.visibility.toFixed(c.visibility < 10 ? 1 : 0)} m`;
    flowValue.textContent = c.flow ? `${Math.round(c.flow)} m³/s` : 'none';
    surgeValue.textContent = c.surge ? `${Math.round(100 * c.surge)}%` : 'steady';
  };
  function render() {
    if (pickerOpen()) return;
    const top = body.closest('.page')?.scrollTop ?? 0;
    const ss = slider({
      label: 'Sea level',
      min: -500,
      max: 1500,
      step: 5,
      value: 0,
      input: ([v]) => {
        later(() => page.setLand({ sea: v ?? 0 }));
        sync();
      },
    });
    sea = ss.inputs[0] ?? null;
    seaWrite = ss.write;
    const seaRow = row('Sea level', ...ss.inputs, seaValue);
    seaRow.classList.add('slide');
    // the flow on a log scale: from 10 m3/s (a trickle) to 5000 (far more than the channel holds); the thumb's left end is none
    const fs = slider({
      label: 'Flow',
      min: 0,
      max: 100,
      step: 0.5,
      value: 0,
      to: (p) => (p <= 0 ? 0 : 10 * 500 ** (p / 100)),
      from: (v) => (v <= 0 ? 0 : (100 * Math.log(v / 10)) / Math.log(500)),
      input: ([v]) => {
        later(() => page.setLand({ flow: v ?? 0 }));
        sync();
      },
    });
    flow = fs.inputs[0] ?? null;
    flowWrite = fs.write;
    const flowRow = row('Flow', ...fs.inputs, flowValue);
    flowRow.classList.add('slide');
    const gs = slider({
      label: 'Surge',
      min: 0,
      max: 1,
      step: 0.01,
      value: 0,
      input: ([v]) => {
        later(() => page.setLand({ surge: v ?? 0 }));
        sync();
      },
    });
    surge = gs.inputs[0] ?? null;
    surgeWrite = gs.write;
    const surgeRow = row('Surge', ...gs.inputs, surgeValue);
    surgeRow.classList.add('slide');
    const vs = slider({
      label: 'Visibility',
      min: 0.2,
      max: 30,
      step: 0.2,
      value: 16,
      input: ([v]) => {
        later(() => page.setLand({ visibility: v ?? 16 }));
        sync();
      },
    });
    vis = vs.inputs[0] ?? null;
    visWrite = vs.write;
    const visRow = row('Visibility', ...vs.inputs, visValue);
    visRow.classList.add('slide');
    const water = el('section', 'psec'); // the water's own section, as every page's sections are
    water.setAttribute('aria-label', 'Water');
    water.append(el('div', 'pt', 'Water'), seaRow, flowRow, surgeRow, visRow);
    const steps = el('section', 'psec');
    steps.setAttribute('aria-label', 'Land steps');
    steps.append(landRows([], 0));
    body.replaceChildren(water, steps);
    sync();
    const sc = body.closest('.page');
    if (sc) sc.scrollTop = top;
  }
  return { render, sync, preset: preset.row };
}
