// The sheet: a top page (Sky and Land as rows that open their lists, with an arrow to their details; Messages; About) and a detail page.
// Desktop: a closable column on the right. Phone: a bottom sheet with closed, half and full detents, the scene framed above it.
import { type Config, toConfig } from './config.ts';
import { createLand } from './landrows.ts';
import { LANDS, presetOf } from './lands.ts';
import { type Land, landName } from './language.ts';
import mark from './mark.svg';
import { stamp } from './math.ts';
import { notice, onCopy } from './notice.ts';
import { openPresets, presetRow } from './picker.ts';
import { type Entry, note, onProblem, problems, span } from './problems.ts';
import type { Part } from './renderer.ts';
import { DEFAULT_MOON_MAGNIFICATION, DEFAULT_SUN_MAGNIFICATION } from './sky/celestial.ts';
import type { SkyConfig } from './skystate.ts';
import {
  CELESTIAL_DEFAULT,
  CELESTIAL_PRESETS,
  DEFAULT_WEATHER,
  INFINITY,
  LAST_FINITE_KM,
  type Visibility,
  WEATHER_PRESETS,
} from './skystate.ts';
import { resolveStacks } from './sourcemap.ts';
import { CHOICES, type Choice, choiceOf, setTheme } from './theme.ts';
import { chip, clamp, copyButton, DONE_ICON, el, lit, slider as makeSlider, row } from './ui.ts';
import { dayNumber, isoOf } from './when.ts';
import word from './word.svg';

export type Page = {
  config: () => Config;
  /** everything a preset can change, as a config (to go back to) */
  scene: () => Record<string, unknown>;
  /** sets the parts of a config it holds (land, sea, sky, when, view), leaves the rest */
  setScene: (raw: Record<string, unknown>) => void;
  setSky: (sky: NonNullable<SkyConfig>) => void;
  setLand: (patch: {
    land?: Land;
    sea?: number;
    seed?: number;
    flow?: number;
    surge?: number;
    visibility?: number;
  }) => void;
  /** what the page has to say: errors (something failed) and notes (something was changed or done instead) */
  messages: () => { log: Entry[]; previous: Entry[] };
  /** the place and day of the sky */
  setWhen: (patch: { lat?: number; date?: string }) => void;
  /** the moon's age on a date, at the hour and latitude now (0 new, 0.5 full) */
  moonAgeOn: (date: string) => number;
  go: (label: string) => void;
  places: () => string[]; // the labels the world has: centre, peak, lake 1.., above
  built: string; // ISO time of this build
  report: () => unknown;
  /** runs the bench: a fixed tour on this device, its numbers into Messages */
  bench: () => Promise<void>;
};

const DETENTS = [0.5, 0.88]; // the phone sheet's heights, as a share of the window
/** a build's time, short: Dec 10 4:23am */
const when = (iso: string) => stamp(new Date(iso).getTime());

type W = {
  cloudCover: number;
  precipitation: number;
  precipitationType: string;
  windSpeed: number;
  visibility: Visibility;
  thunder: number;
};
type Cel = { bortle: number; meteors: number; aurora: number } & Record<string, unknown>;
const PRESETS = WEATHER_PRESETS;

/** the weather's five values, from a preset's name or an object (a preset gives the ones it states) */
const weatherOf = (w: unknown): W => {
  // no weather named is Clear
  const p = (typeof w === 'string' ? PRESETS[w] : w) ?? PRESETS[DEFAULT_WEATHER];
  return {
    cloudCover: p.cloudCover ?? 0,
    precipitation: p.precipitation ?? 0,
    precipitationType: p.precipitationType ?? 'rain',
    windSpeed: p.windSpeed ?? 0,
    visibility: p.visibility ?? INFINITY,
    thunder: p.thunder ?? 0,
  };
};
const celestial = (c: unknown): Cel => {
  const p = (typeof c === 'string' ? CELESTIAL_PRESETS[c] : c) ?? CELESTIAL_DEFAULT;
  return {
    ...p,
    bortle: p.bortle ?? CELESTIAL_DEFAULT.bortle,
    meteors: p.meteors ?? CELESTIAL_DEFAULT.meteors,
    aurora: p.aurora ?? CELESTIAL_DEFAULT.aurora,
  };
};
/** the preset whose five values these are, if any */
const matching = (w: W): string | undefined =>
  Object.keys(PRESETS).find((id) => {
    const p = weatherOf(id);
    return (['cloudCover', 'precipitation', 'precipitationType', 'windSpeed', 'visibility'] as const).every(
      (k) => p[k] === w[k] || (k === 'precipitationType' && !p.precipitation && !w.precipitation),
    );
  });

// logarithmic sliders (a position 0..100): precipitation 0 then 0.1 to 100 mm/h; visibility 5 m to 300 km by position 99, and infinity at 100 (the slider's own value for it is Infinity, which the config writes as the word)
const mmOf = (pos: number) => (pos <= 0 ? 0 : 0.1 * 1000 ** ((pos - 1) / 99));
const posOfMm = (mm: number) => (mm < 0.05 ? 0 : 1 + (99 * Math.log10(Math.min(mm, 100) / 0.1)) / 3);
const FIRST_KM = 0.005;
const kmOf = (pos: number) => (pos >= 100 ? Infinity : FIRST_KM * (LAST_FINITE_KM / FIRST_KM) ** (pos / 99));
const posOfKm = (km: number) =>
  km === Infinity
    ? 100
    : (99 * Math.log10(clamp(km, FIRST_KM, LAST_FINITE_KM) / FIRST_KM)) / Math.log10(LAST_FINITE_KM / FIRST_KM);
const showKm = (km: number) =>
  km === Infinity ? '∞' : km < 1 ? `${Math.round(km * 1000)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
const MAGNIFY_MAX = 20;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function createSheet(page: Page) {
  const sheet = el('div', 'glass');
  sheet.id = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'settings');
  // the grab handle is the sheet's own (it drags the sheet); everything else, header too, belongs to a page and slides with it
  const grab = el('div', 'grab');
  const copies: HTMLButtonElement[] = [];
  const closes: HTMLButtonElement[] = [];
  /** a page's header: what leads it (the brand, or back and a title), then copy the report and close, as on every page */
  const header = (...lead: HTMLElement[]) => {
    const h = el('div', 'dhead');
    // copy the report (the build, the device, the config and its messages) to the clipboard
    const copy = copyButton('ico push');
    const close = el('button', 'ico', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'close');
    copies.push(copy);
    closes.push(close);
    h.append(...lead, copy, close);
    return h;
  };
  // two pages that slide, each whole: the top (the presets, messages, about) and one detail (Sky, Land, Messages or About)
  const back = el('button', 'ico back dot', '‹');
  back.type = 'button';
  back.setAttribute('aria-label', 'back');
  const title = el('h2', '', '');
  // on the top page, the mark and the name: they go home
  const brand = el('a', 'brand');
  brand.href = '../index.html';
  brand.setAttribute('aria-label', 'Phylomorph home');
  brand.innerHTML = mark + word;
  const body = el('div', 'dbody');
  const topPage = el('div', 'page top');
  const detailPage = el('div', 'page detail');
  const top = el('div', 'pscroll'); // the top page's content
  const detail = el('div', 'pscroll'); // the detail page's content
  topPage.append(header(brand), top);
  detailPage.append(header(back, title), detail);
  detailPage.inert = true;
  body.append(topPage, detailPage);
  sheet.append(grab, body);
  let deep: { name: string; from: HTMLElement } | null = null;
  /** slides to a detail page: `content` is what it shows, `from` the button that opened it */
  const drill = (name: string, content: HTMLElement, from: HTMLElement) => {
    deep = { name, from };
    detail.replaceChildren(content);
    detail.scrollTop = 0;
    title.textContent = name;
    body.classList.add('deep');
    topPage.inert = true;
    detailPage.inert = false;
    if (name === 'Land') renderLand();
    back.focus({ preventScroll: true });
  };
  const up = () => {
    if (!deep) return;
    const from = deep.from;
    deep = null; // the title stays as it slides away
    body.classList.remove('deep');
    topPage.inert = false;
    detailPage.inert = true;
    from.focus({ preventScroll: true });
  };
  back.onclick = up;
  /** the arrow at the end of a top-page row: opens its detail */
  const more = (name: string, content: HTMLElement, r: HTMLElement) => {
    const b = el('button', 'ico more', '›');
    b.type = 'button';
    b.setAttribute('aria-label', `${name} details`);
    b.onclick = () => drill(name, content, b);
    r.querySelector('.ctl')?.append(b);
    return r;
  };

  /** what each row shows is read again when a part it reads has changed (`null`: whenever the sheet is told, or opens) */
  const refreshers: { parts: readonly Part[] | null; run: () => void }[] = [];
  const refresher = (parts: readonly Part[] | null, run: () => void) => refreshers.push({ parts, run });
  const refreshAll = () => {
    for (const r of refreshers) r.run();
  };
  /** a detail page's content: one section, its name in the header */
  const pane = (name: string) => {
    const s = el('section', 'psec');
    s.setAttribute('aria-label', name);
    return s;
  };
  const presets = pane('Scene, sky and land'); // a row each: its current choice as a button that opens the list, and an arrow to its details
  top.append(presets);

  // ---- Scene: the presets, each a whole or partial config ----
  const sceneRow = presetRow(() => {
    const was = page.scene();
    const c = page.config();
    const current = presetOf(c.land, c.sea);
    openPresets({
      title: 'Scene',
      tabs: [
        [
          'Scene list',
          LANDS.map((p) => ({ id: p.name, name: p.name, help: landName(toConfig(p.config).config.land) })),
        ],
      ],
      ...(current ? { current: current.name } : {}),
      preview: (id) => {
        const p = LANDS.find((x) => x.name === id);
        if (p) page.setScene(p.config);
      },
      restore: () => page.setScene(was),
      keep: (id) => {
        if (!current) undoNotice(`Scene ${id}`, was);
      },
      done: refreshAll,
    });
  }, 'Scene');
  presets.append(sceneRow.row);
  refresher(['land', 'sea'], () => {
    const c = page.config();
    sceneRow.show(presetOf(c.land, c.sea)?.name ?? 'Custom');
  });
  const undoNotice = (text: string, was: Record<string, unknown>) =>
    notice('question', text, {
      buttons: [
        [
          'Undo',
          () => {
            page.setScene(was);
            refreshAll();
          },
        ],
      ],
      ms: 9000,
    });

  // ---- Place ----
  const placeName = (l: string, lakes: string[]) =>
    l.startsWith('lake') ? (lakes.length > 1 ? `Lake ${l.slice(5)}` : 'Lake') : l[0]?.toUpperCase() + l.slice(1);
  const placeNow = () => {
    const here = page.config().place;
    return typeof here === 'string' ? here : here.distance === 0 ? 'centre' : '';
  };
  const placeRow = presetRow(() => {
    const labels = page.places();
    const lakes = labels.filter((l) => l.startsWith('lake'));
    const was = placeNow();
    openPresets({
      title: 'Place',
      tabs: [['Places', labels.map((l) => ({ id: l, name: placeName(l, lakes), help: '' }))]],
      current: was,
      preview: (l) => page.go(l),
      restore: () => {},
      keep: () => {},
      done: refreshAll,
    });
  }, 'Change place'); // a debug function (Shawn, 2026-12-10): the eye is at the centre; the row sits in About's Debug block
  refresher(['land', 'sea', 'place'], () => {
    const labels = page.places();
    const now = placeNow();
    placeRow.show(
      now
        ? placeName(
            now,
            labels.filter((l) => l.startsWith('lake')),
          )
        : 'Custom',
    );
  });

  // ---- Sky ----
  const sky = pane('Sky');
  const cfg = () => (page.config().sky ?? {}) as NonNullable<SkyConfig> & { rays?: number; contrails?: number };
  const setWeather = (o: Partial<W>) => page.setSky({ ...cfg(), weather: { ...weatherOf(cfg().weather), ...o } });
  const setCel = (o: Partial<Cel>) => {
    const { label: _l, id: _i, milkyWay: _m, ...rest } = celestial(cfg().celestial) as Cel & Record<string, unknown>;
    page.setSky({ ...cfg(), celestial: { ...rest, ...o } });
  };
  const describe = (id: string) => {
    const p = weatherOf(id);
    return `${pct(p.cloudCover)} cloud${p.precipitation ? `, ${p.precipitationType}` : ''}${p.thunder > 0.5 ? ', thunder' : ''}`;
  };
  const preset = presetRow(() => {
    const was = cfg().weather;
    openPresets({
      title: 'Preset',
      tabs: [
        ['Preset list', Object.keys(PRESETS).map((id) => ({ id, name: PRESETS[id].label ?? id, help: describe(id) }))],
      ],
      current: matching(weatherOf(was)),
      preview: (id) => page.setSky({ ...cfg(), weather: id }),
      restore: () => page.setSky({ ...cfg(), weather: was }),
      keep: () => {},
      done: refreshAll,
    });
  }, 'Sky');
  presets.append(more('Sky', sky, preset.row));
  refresher(['sky'], () => {
    const hit = matching(weatherOf(cfg().weather));
    preset.show(hit ? (PRESETS[hit].label ?? hit) : 'Custom');
  });
  const slider = (
    label: string,
    lo: number,
    hi: number,
    step: number,
    get: () => number,
    set: (v: number) => void,
    show: (v: number) => string,
    to?: (p: number) => number,
    from?: (v: number) => number,
  ) => {
    const out = el('output');
    const s = makeSlider({
      label,
      min: lo,
      max: hi,
      step,
      value: 0,
      input: ([v]) => {
        out.textContent = show(v ?? 0);
        set(v ?? 0);
      },
      ...(to ? { to } : {}),
      ...(from ? { from } : {}),
    });
    const r = row(label, ...s.inputs, out);
    r.classList.add('slide');
    refresher(['sky', 'time'], () => {
      s.write(get());
      out.textContent = show(get());
    });
    sky.append(r);
    return r;
  };
  const mm = (x: number) => `${x < 1 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : Math.round(x)} mm/h`;
  slider(
    'Cloud cover',
    0,
    1,
    0.01,
    () => weatherOf(cfg().weather).cloudCover,
    (v) => setWeather({ cloudCover: v }),
    pct,
  );
  const pr = slider(
    'Precipitation',
    0,
    100,
    1,
    () => weatherOf(cfg().weather).precipitation,
    (v) => setWeather({ precipitation: v }),
    (v) => (v ? mm(v) : 'off'),
    (p) => +mmOf(p).toPrecision(2),
    posOfMm,
  );
  const kinds = ['rain', 'snow'].map(
    (k) => [k, chip(k === 'rain' ? 'Rain' : 'Snow', () => setWeather({ precipitationType: k }))] as const,
  );
  const kindRow = el('div', 'kinds');
  kindRow.append(...kinds.map(([, b]) => b));
  pr.querySelector('.ctl')?.append(kindRow);
  refresher(['sky'], () => {
    for (const [k, b] of kinds) lit(b, weatherOf(cfg().weather).precipitationType === k);
  });
  slider(
    'Wind',
    0,
    30,
    0.5,
    () => weatherOf(cfg().weather).windSpeed,
    (v) => setWeather({ windSpeed: v }),
    (v) => (v ? `${v.toFixed(v % 1 ? 1 : 0)} m/s` : 'off'),
  );
  slider(
    'Visibility',
    0,
    100,
    1,
    () => {
      const v = weatherOf(cfg().weather).visibility;
      return v === INFINITY ? Infinity : v;
    },
    (v) => setWeather({ visibility: v === Infinity ? INFINITY : v }),
    showKm,
    (p) => +kmOf(p).toPrecision(2),
    posOfKm,
  );
  slider(
    'Thunder',
    0,
    1,
    0.01,
    () => weatherOf(cfg().weather).thunder,
    (v) => setWeather({ thunder: v }),
    (v) => (v ? pct(v) : 'off'),
  );
  // the moon's age: its value a small picture of the phase, drawn as it moves
  const moonPic = el('canvas', 'moonpic');
  const phaseName = (a: number) =>
    [
      'New moon',
      'Waxing crescent',
      'First quarter',
      'Waxing gibbous',
      'Full moon',
      'Waning gibbous',
      'Last quarter',
      'Waning crescent',
    ][Math.round(a * 8) % 8] ?? '';
  // dragging the phase moves the date to the day, within half a lunar month of where the drag began, whose phase is nearest
  let moonFrom: number | null = null;
  const HALF_MONTH = 15;
  const off = (a: number, b: number) => Math.abs(((a - b + 1.5) % 1) - 0.5); // the distance round the cycle: new moon is both ends
  const dragMoon = (v: number) => {
    const now = dayNumber(page.config().date);
    if (now === null) return;
    moonFrom ??= now;
    let best = moonFrom;
    for (let d = moonFrom - HALF_MONTH; d <= moonFrom + HALF_MONTH; d++)
      if (off(page.moonAgeOn(isoOf(d)), v) < off(page.moonAgeOn(isoOf(best)), v)) best = d;
    if (best !== now) page.setWhen({ date: isoOf(best) });
  };
  const moonRow = slider(
    'Moon',
    0,
    1,
    0.005,
    () => page.moonAgeOn(page.config().date), // always the date's phase
    (v) => dragMoon(v),
    (v) => {
      drawMoon(moonPic, v);
      moonPic.title = phaseName(v);
      moonPic.setAttribute('aria-label', phaseName(v));
      return phaseName(v);
    },
  );
  moonRow.querySelector('output')?.replaceWith(moonPic);
  for (const i of moonRow.querySelectorAll('input')) {
    i.addEventListener('change', () => {
      moonFrom = null; // released: the date stays, and the next drag measures from it
    });
    // an arrow steps one day of phase: the date's own step
    i.addEventListener('keydown', (e) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      const now = dayNumber(page.config().date);
      if (by === undefined || now === null) return;
      e.preventDefault();
      page.setWhen({ date: isoOf(now + by) });
    });
  }
  // how many times its true size each is drawn: 1 to 20, a log track
  const sizeOf = (pos: number) => +(MAGNIFY_MAX ** (pos / 100)).toPrecision(2);
  const posOfSize = (x: number) => (100 * Math.log(clamp(x, 1, MAGNIFY_MAX))) / Math.log(MAGNIFY_MAX);
  for (const [label, k, dflt] of [
    ['Sun size', 'sun', DEFAULT_SUN_MAGNIFICATION],
    ['Moon size', 'moon', DEFAULT_MOON_MAGNIFICATION],
  ] as const)
    slider(
      label,
      0,
      100,
      1,
      () => cfg().magnification?.[k] ?? dflt,
      (v) => page.setSky({ ...cfg(), magnification: { ...cfg().magnification, [k]: v } }),
      (v) => (v <= 1 ? 'Realistic' : v >= MAGNIFY_MAX ? 'Magnified' : `${+v.toPrecision(2)}×`),
      sizeOf,
      posOfSize,
    );
  slider(
    'Latitude',
    -90,
    90,
    1,
    () => page.config().lat,
    (v) => page.setWhen({ lat: v }),
    (v) => (Math.round(v) ? `${Math.abs(Math.round(v))}° ${v > 0 ? 'N' : 'S'}` : '0°'),
  );
  // the date: its day as a button that opens the platform's date picker
  const dateBtn = el('button', 'btn chip');
  dateBtn.type = 'button';
  const dateIn = el('input');
  dateIn.type = 'date';
  dateIn.className = 'dateIn';
  dateIn.setAttribute('aria-label', 'date');
  dateIn.onchange = () => {
    if (dayNumber(dateIn.value) !== null) page.setWhen({ date: dateIn.value });
  };
  dateBtn.onclick = () => {
    try {
      dateIn.showPicker();
    } catch (e) {
      note(`no date picker from the browser, so the date field is opened instead: ${e}`);
      dateIn.focus();
      dateIn.click();
    }
  };
  const dateRow = row('Date', dateBtn, dateIn);
  refresher(['time'], () => {
    dateBtn.textContent = page.config().date;
    if (/^\d{4}-/.test(page.config().date)) dateIn.value = page.config().date;
  });
  sky.append(dateRow);
  slider(
    'Light pollution',
    1,
    9,
    1,
    () => celestial(cfg().celestial).bortle,
    (v) => setCel({ bortle: v }),
    (v) => String(Math.round(v)),
  );
  slider(
    'Aurora',
    0,
    1,
    0.01,
    () => celestial(cfg().celestial).aurora,
    (v) => setCel({ aurora: v }),
    (v) => (v ? pct(v) : 'off'),
  );
  slider(
    'Meteors',
    0,
    60000,
    6, // the config keeps them per hour (a shower's rate); shown per minute, in tenths
    () => celestial(cfg().celestial).meteors,
    (v) => setCel({ meteors: v }),
    (v) => (v ? `${v < 600 ? (v / 60).toFixed(1) : Math.round(v / 60)}/min` : 'off'),
  );
  slider(
    'Sunbeams',
    0,
    1,
    0.01,
    () => cfg().rays ?? 0,
    (v) => page.setSky({ ...cfg(), rays: v }),
    (v) => (v ? pct(v) : 'off'),
  );
  slider(
    'Contrails',
    0,
    1,
    0.01,
    () => Number(cfg().contrails ?? 0),
    (v) => page.setSky({ ...cfg(), contrails: v }),
    (v) => (v ? pct(v) : 'off'),
  );

  // ---- Land ----
  const land = pane('Land');
  const editor = createLand(land, page, () => refreshAll()); // the Land row's name opens the list of lands, as the Sky row's opens its weathers
  more('Land', land, editor.preset);
  presets.append(editor.preset);

  // ---- Seed: one number for the whole land; type one, or the dice for a new one ----
  const seedIn = el('input', 'seed');
  seedIn.type = 'number';
  seedIn.min = '0';
  seedIn.step = '1';
  seedIn.inputMode = 'numeric';
  seedIn.setAttribute('aria-label', 'seed');
  seedIn.onchange = () => page.setLand({ seed: Math.max(0, Math.floor(Number(seedIn.value)) || 0) });
  const dice = el('button', 'ico');
  dice.type = 'button';
  dice.setAttribute('aria-label', 'a new seed');
  dice.title = 'A new seed';
  dice.innerHTML =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="15" cy="9" r="1.3" fill="currentColor"/><circle cx="9" cy="15" r="1.3" fill="currentColor"/></svg>';
  dice.onclick = () => {
    page.setLand({ seed: 1 + Math.floor(Math.random() * 99999) });
    refreshAll();
  };
  presets.append(row('Seed', seedIn, dice));
  refresher(['seed'], () => {
    if (document.activeElement !== seedIn) seedIn.value = String(page.config().seed);
  });

  // ---- Messages: a summary, and a page of them ----
  const msgs = pane('Messages');
  const msgSum = el('span', 'built');
  let newer = false; // a new version is out (checkNewer)
  let seenErrors = 0; // how many errors the Messages page has shown: past that, the button's dot is red
  const RECENT = 10 * 60e3; // an error this recent is the summary, over any later note
  /** one message: its time small, the text, a repeat's count at the end */
  const msgEl = (e: Entry) => {
    // its time small above it, a repeat's count a badge at the right of that line, then the words
    const p = el('div', e.lv === 'err' ? 'msg bad' : 'msg');
    const line = el('div', 'mh');
    line.append(el('span', 'at', span(e)));
    if (e.n > 1) {
      const n = el('span', 'n', e.n > 999 ? '999+' : String(e.n));
      n.title = `said ${e.n} times`;
      line.append(n);
    }
    p.append(line, el('div', 'mt', e.msg));
    return p;
  };
  /** the line between this session and the last: a hairline either side of its name */
  const sessionBreak = () => {
    const d = el('div', 'msgbreak');
    d.setAttribute('role', 'separator');
    d.append(el('span', '', 'Previous session'));
    return d;
  };
  const pastOf = (rows: HTMLElement[]) => {
    const d = el('div', 'msgs past');
    d.append(...rows);
    return d;
  };
  const msgCount = el('span', 'count');
  const fillMessages = () => {
    const { log, previous } = page.messages();
    const err = log.findLast((e) => e.lv === 'err');
    const lead = err && Date.now() - err.last < RECENT ? err : log.at(-1);
    msgSum.textContent = lead ? lead.msg : 'None';
    msgSum.classList.toggle('bad', lead?.lv === 'err');
    msgCount.textContent = log.length ? (log.length > 99 ? '99+' : String(log.length)) : '';
    msgCount.classList.toggle(
      'bad',
      log.some((e) => e.lv === 'err'),
    );
    const newest = (l: Entry[]) => l.slice().reverse().map(msgEl);
    msgs.replaceChildren(
      ...(log.length ? newest(log) : [el('p', 'msg', 'Nothing to say.')]),
      ...(previous.length ? [sessionBreak(), pastOf(newest(previous))] : []),
    );
    if (body.classList.contains('deep') && title.textContent === 'Messages') seenErrors = problems.length;
    showBadge();
  };
  const msgRow = more('Messages', msgs, row('Messages', msgSum));
  msgRow.classList.add('msgrow');
  const msgMore = msgRow.querySelector<HTMLButtonElement>('.ico.more');
  msgMore?.append(msgCount); // the count sits on the arrow, as a badge on its corner
  msgMore?.addEventListener('click', () => {
    seenErrors = problems.length;
    fillMessages();
  });
  // the whole row opens the page, not only its arrow
  msgRow.addEventListener('click', (e) => {
    if (!msgMore?.contains(e.target as Node)) msgMore?.click();
  });
  presets.append(msgRow);
  refresher(['land', 'place'], fillMessages); // a new world brings the renderer's notes; the log itself calls fillMessages as problems come
  refresher(['land', 'sea'], editor.sync);
  const renderLand = editor.render;

  // ---- About: one row (when this build was made, the reload, an arrow into the page) and the page ----
  const about = pane('About');
  top.append(about);
  // reload: an icon where the other rows have their arrow; gold when a new version is out. One function makes it; the row and the page each hold one, checkNewer lights both
  const reloads: HTMLButtonElement[] = [];
  const makeReload = () => {
    const b = el('button', 'ico reload');
    b.type = 'button';
    b.setAttribute('aria-label', 'reload');
    b.title = 'Reload';
    b.innerHTML =
      '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.5h-4.5"/></svg>';
    b.onclick = () => location.reload();
    reloads.push(b);
    return b;
  };
  const aboutPage = el('div', 'about');
  const aboutBrand = el('a', 'aboutbrand');
  aboutBrand.href = '../index.html';
  aboutBrand.setAttribute('aria-label', 'Phylomorph home');
  aboutBrand.innerHTML = mark + word;
  /** a titled block of the About page */
  const block = (name: string, ...content: HTMLElement[]) => {
    const s = el('section', 'ablock');
    s.append(el('h3', '', name), ...content);
    return s;
  };
  const link = (text: string, href: string) => {
    const a = el('a', 'alink', text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  };
  const para = (...parts: (string | HTMLElement)[]) => {
    const p = el('p', 'apara');
    p.append(...parts);
    return p;
  };
  const REPO = 'https://github.com/healtoletgo/phylomorph';
  const commit = __COMMIT__
    ? link(__COMMIT__.slice(0, 7), `${REPO}/commit/${__COMMIT__}`)
    : el('span', 'built', 'unknown');
  const benchBtn = el('button', 'btn', 'Run bench');
  benchBtn.type = 'button';
  benchBtn.onclick = () => {
    benchBtn.disabled = true;
    shut(); // the sheet frames the scene on a phone: closed, the bench sees the whole view
    void page.bench().finally(() => {
      benchBtn.disabled = false;
    });
  };
  const copyBtn = el('button', 'btn', 'Copy report');
  copyBtn.type = 'button';
  const debugBlock = block(
    'Debug',
    placeRow.row,
    para(
      'Moves the eye to another place in this land: a peak, a lake, or Above. The page itself is always seen from the centre.',
    ),
    row('Bench', benchBtn),
    para(
      "Tours six views on this device, about a minute: each pass's GPU ms, the frame time and the bakes. One message per view in Messages; leave the page alone while it runs.",
    ),
    row('Report', copyBtn),
    para('Copies the build, the device, the config and its messages to the clipboard.'),
  );
  debugBlock.classList.add('adebug');
  const themeButtons = CHOICES.map((c) => [c, chip(c[0]?.toUpperCase() + c.slice(1), () => pick(c))] as const);
  const pick = (c: Choice) => {
    setTheme(c);
    for (const [k, b] of themeButtons) lit(b, k === c);
  };
  for (const [k, b] of themeButtons) lit(b, k === choiceOf());
  const themeKinds = el('div', 'kinds');
  themeKinds.append(...themeButtons.map(([, b]) => b));
  const themeRow = row('', themeKinds);
  aboutPage.append(
    aboutBrand,
    block(
      'Phylomorph',
      para(
        'Phylomorph is a representation of consciousness, within which worlds, bodies, thoughts and other forms arise, transform and dissolve.',
      ),
      para('This page is its landscape.'),
    ),
    block('Theme', themeRow),
    block(
      'Version',
      row('Built', el('span', 'built', when(page.built)), makeReload()),
      row('Commit', commit, ...(__DIRTY__ ? [el('span', 'built', 'and edits since')] : [])),
    ),
    block(
      'Licence',
      para('Phylomorph is offered under the ', link('Peer Production License', `${REPO}/blob/main/LICENSE`), '.'),
      // each third party its own paragraph, its licence linked where the party keeps it
      para(
        'The sky is built on ',
        link('atmosphere', 'https://github.com/takustaqu/atmosphere'),
        ' by Harada Moses Kiyohide, ',
        link('MIT', 'https://github.com/takustaqu/atmosphere/blob/main/LICENSE'),
        '.',
      ),
      para(
        'The grass blades follow ',
        link('Quick_Grass', 'https://github.com/simondevyoutube/Quick_Grass'),
        ' by SimonDev, ',
        link('MIT', 'https://github.com/simondevyoutube/Quick_Grass/blob/main/LICENSE'),
        '.',
      ),
      para(
        'The stars are from the ',
        link('HYG database', 'https://github.com/astronexus/HYG-Database'),
        ' (Hipparcos, Yale Bright Star and Gliese catalogues, compiled by David Nash), ',
        link('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'),
        '.',
      ),
      para(
        'The moon\u2019s face is from the ',
        link('CGI Moon Kit', 'https://svs.gsfc.nasa.gov/4720/'),
        ' of NASA\u2019s Scientific Visualization Studio, made from the Lunar Reconnaissance Orbiter Camera\u2019s mosaic; NASA imagery is public domain.',
      ),
    ),
    debugBlock,
  );
  about.append(more('About', aboutPage, row('About', el('span', 'built', when(page.built)), makeReload())));
  const report = el('textarea', 'report');
  report.readOnly = true;
  report.hidden = true;
  report.setAttribute('aria-label', 'report');
  /** copies the report (the one builder, page.report); `head`, a notice's words, goes first as "notice: ..." */
  const copyReport = async (copy: HTMLButtonElement, head = '') => {
    let text = JSON.stringify(page.report(), null, 1);
    try {
      text = await resolveStacks(text);
      if (head) text = `notice: ${head}\n${text}`;
      await navigator.clipboard.writeText(text);
      const was = copy.innerHTML; // an icon button shows a tick, a text button the word Copied
      copy.innerHTML = copy.classList.contains('btn') ? 'Copied' : DONE_ICON;
      copy.setAttribute('aria-label', 'copied');
      setTimeout(() => {
        copy.innerHTML = was;
        copy.setAttribute('aria-label', 'copy report');
      }, 1800);
    } catch (e) {
      note(`the clipboard refused the report, so it is shown to copy by hand: ${e}`);
      report.value = text; // no clipboard: the text itself, to copy by hand
      report.hidden = false;
      report.scrollIntoView({ block: 'nearest' });
      report.select();
    }
  };
  for (const c of [...copies, copyBtn]) c.onclick = () => void copyReport(c);
  onCopy(copyReport); // every notice's copy button runs this same function

  aboutPage.append(report);
  const checkNewer = async () => {
    if (document.hidden) return;
    try {
      const res = await fetch(`built.txt?${Date.now()}`, { cache: 'no-store' }); // the build's stamp, a few bytes
      if (!res.ok) throw new Error(`built.txt: ${res.status}`);
      const t = (await res.text()).trim();
      if (!/^\d{4}-/.test(t)) throw new Error(`built.txt is not a build stamp: ${t.slice(0, 40)}`);
      if (t !== page.built) newer = true;
    } catch (e) {
      note(`whether a new version is out could not be checked: ${e}`); // offline, say: noted once, tried again later
    }
    for (const r of reloads) {
      r.classList.toggle('newer', newer);
      r.title = newer ? 'New version: reload' : 'Reload';
      r.setAttribute('aria-label', newer ? 'new version: reload' : 'reload');
    }
    showBadge();
  };

  // ---- the button, the badge ----
  const button = el('button', 'btn glass dot');
  button.id = 'sheetbtn';
  button.type = 'button';
  button.setAttribute('aria-label', 'settings');
  button.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  // the button's one dot: red for errors not yet seen in Messages, else gold for a new version
  function showBadge() {
    const fresh = problems.length > seenErrors;
    // the button and the back arrow carry the same dot: what each leads to (the top page: Messages, the reload) wants a look
    for (const d of [button, back]) {
      d.classList.toggle('bad', fresh);
      d.classList.toggle('newer', newer && !fresh);
    }
    button.title = fresh ? 'new errors: see Messages' : newer ? 'a new version: reload in the sheet' : 'settings';
  }
  onProblem(fillMessages);
  showBadge();
  document.body.append(sheet, button);

  // ---- open, closed, the detents ----
  const phone = matchMedia('(max-width: 699px)');
  let isOpen = false;
  let frac = DETENTS[0] ?? 0.5;
  const px = () => Math.round(innerHeight * frac);
  // ---- the drawer's width: dragged at its left edge, kept in the browser ----
  const MIN_WIDTH = 360;
  const WIDTH_KEY = 'terrain.sheetWidth';
  const widest = () => Math.max(MIN_WIDTH, Math.round(innerWidth * 0.6));
  let width = MIN_WIDTH;
  try {
    const stored = localStorage.getItem(WIDTH_KEY);
    if (stored !== null) {
      const n = Number(stored);
      if (Number.isFinite(n)) width = n;
      else note(`the stored drawer width "${stored}" is not a number, so the default width is used`);
    }
  } catch (e) {
    note(`the drawer width could not be read from the browser's storage, so the default is used: ${e}`);
  }
  const saveWidth = () => {
    try {
      localStorage.setItem(WIDTH_KEY, String(width));
    } catch (e) {
      note(`the drawer width could not be kept in the browser's storage: ${e}`);
    }
  };
  const apply = () => {
    document.body.classList.toggle('sheet-open', isOpen);
    const s = document.documentElement.style;
    const w = clamp(width, MIN_WIDTH, widest());
    s.setProperty('--col', !phone.matches && isOpen ? `${w}px` : '0px');
    sheet.style.width = phone.matches ? '' : `${w}px`;
    s.setProperty('--inset', phone.matches && isOpen ? `${px()}px` : '0px');
    sheet.style.height = phone.matches ? `${px()}px` : '';
  };
  /** the one way the width changes (the drag, the arrow keys and the pictures use it) */
  const setWidth = (w: number, keep = true) => {
    width = clamp(Math.round(w), MIN_WIDTH, widest());
    apply();
    if (keep) saveWidth();
  };
  const edge = el('div', 'edge');
  edge.tabIndex = 0;
  edge.setAttribute('role', 'separator');
  edge.setAttribute('aria-orientation', 'vertical');
  edge.setAttribute('aria-label', 'drawer width');
  edge.title = 'drag to widen';
  edge.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    edge.setPointerCapture(e.pointerId);
    edge.classList.add('dragging');
  });
  edge.addEventListener('pointermove', (e) => {
    if (edge.hasPointerCapture(e.pointerId)) setWidth(innerWidth - e.clientX, false);
  });
  const endDrag = (e: PointerEvent) => {
    if (!edge.hasPointerCapture(e.pointerId)) return;
    edge.releasePointerCapture(e.pointerId);
    edge.classList.remove('dragging');
    saveWidth();
  };
  edge.addEventListener('pointerup', endDrag);
  edge.addEventListener('pointercancel', endDrag);
  edge.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowLeft' ? 16 : e.key === 'ArrowRight' ? -16 : 0;
    if (!d) return;
    e.preventDefault();
    setWidth(width + d);
  });
  sheet.append(edge);
  addEventListener('resize', () => isOpen && apply());
  (window as unknown as { setSheetWidth: typeof setWidth }).setSheetWidth = setWidth;
  const open = () => {
    isOpen = true;
    refreshAll();
    renderLand();
    apply();
    void checkNewer();
    // it opens at the top page, wherever it was left: back at once, with no slide
    if (deep) {
      body.classList.add('instant');
      up();
      void body.offsetWidth; // the jump is laid out before the slide comes back
      body.classList.remove('instant');
    }
    closes[0]?.focus({ preventScroll: true });
  };
  const shut = () => {
    const inside = sheet.contains(document.activeElement);
    isOpen = false;
    apply();
    if (inside) button.focus({ preventScroll: true });
  };
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen || e.defaultPrevented) return;
    if (deep) up();
    else shut();
  });
  button.onclick = open;
  for (const c of closes) c.onclick = shut;
  phone.onchange = apply;
  addEventListener('resize', apply);
  let g: { y: number; h: number } | null = null;
  grab.addEventListener('pointerdown', (e) => {
    grab.setPointerCapture(e.pointerId);
    g = { y: e.clientY, h: px() };
    sheet.classList.add('drag');
  });
  grab.addEventListener('pointermove', (e) => {
    if (!g) return;
    frac = clamp((g.h - (e.clientY - g.y)) / innerHeight, 0.05, 0.92);
    apply();
  });
  const release = () => {
    if (!g) return;
    g = null;
    sheet.classList.remove('drag');
    const all = [0, ...DETENTS];
    const near = all.reduce((a, b) => (Math.abs(b - frac) < Math.abs(a - frac) ? b : a));
    if (near === 0) {
      frac = DETENTS[0] ?? 0.5;
      shut();
    } else {
      frac = near;
      apply();
    }
  };
  grab.addEventListener('pointerup', release);
  grab.addEventListener('pointercancel', release);
  apply();
  setInterval(checkNewer, 120000);
  document.addEventListener('visibilitychange', () => void checkNewer()); // back to the page: often when a phone would notice
  void checkNewer();

  return {
    /** the config or the world changed: the rows read it again */
    refresh(changed: readonly Part[]) {
      if (!isOpen) return;
      for (const r of refreshers) if (!r.parts || r.parts.some((p) => changed.includes(p))) r.run();
    },
    /** the phone sheet at a detent (0 closed, 1 half, 2 full) */
    detent(n: number) {
      if (n === 0) return shut();
      frac = DETENTS[n - 1] ?? 0.5;
      open();
    },
  };
}

/** a small black and white picture of the moon at `age` (0 new, 0.5 full): the near face of a sphere lit from the side the age puts the sun */
function drawMoon(cv: HTMLCanvasElement, age: number) {
  const dpr = window.devicePixelRatio || 1;
  const n = Math.round(22 * dpr);
  if (cv.width !== n) {
    cv.width = n;
    cv.height = n;
  }
  const c = cv.getContext('2d');
  if (!c) return;
  const img = c.createImageData(n, n);
  const e = 2 * Math.PI * age;
  const sx = Math.sin(e); // the sun's direction seen from here: behind the moon when new, behind us when full, to the right as it waxes
  const sz = -Math.cos(e);
  const r = n / 2 - 1;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x + 0.5 - n / 2) / r;
      const v = (y + 0.5 - n / 2) / r;
      const d = u * u + v * v;
      const edge = Math.min(1, Math.max(0, (1 - Math.sqrt(d)) * r)); // a soft rim, a pixel wide
      if (edge <= 0) continue;
      const light = Math.min(1, Math.max(0, (u * sx + Math.sqrt(Math.max(0, 1 - d)) * sz) * r * 0.6 + 0.5));
      const g = Math.round(40 + 215 * light);
      const i = (y * n + x) * 4;
      img.data[i] = g;
      img.data[i + 1] = g;
      img.data[i + 2] = g;
      img.data[i + 3] = Math.round(255 * edge);
    }
  c.putImageData(img, 0, 0);
}
