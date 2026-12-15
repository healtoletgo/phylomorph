// The sheet's shell (ported from Terrain's, rewritten for this tree):
// the two layouts (a right-hand column, a bottom sheet with detents), the top page and
// the detail pages that slide over it, Messages, About (theme, version, licence),
// the copied report and the settings button with its badge. A page brings its own rows
// (`top`, `presets`) and its own About text; the shell knows no row of any page.

import { type Message, messages, note, onMessage, problem } from '../log.ts';
import mark from './mark.svg';
import { stamp } from './math.ts';
import { onCopy } from './notice.ts';
import { CHOICES, type Choice, choiceOf, setTheme } from './theme.ts';
import { chip, clamp, copyButton, DONE_ICON, el, lit, row } from './ui.ts';
import word from './word.svg';

export type ShellPage = {
  /** what the page has to say: errors (something failed) and notes (something was changed or done instead) */
  built: string; // ISO time of this build
  /** the copied report: the build, the device, the scene and its messages */
  report: () => string;
};
export type ShellOptions = {
  page: ShellPage;
  /** where the drawer's width is kept in the browser */
  widthKey: string;
  /** a detail page slides in (its name) */
  onDrill?: (name: string) => void;
  /** a detail page slid away (back) */
  onUp?: () => void;
  /** the sheet has opened and its rows have read again */
  onOpen?: () => void;
};
export type AboutText = {
  /** the paragraphs under the name */
  intro: HTMLElement[];
  /** the licence paragraphs */
  licence: HTMLElement[];
  /** a page's own block at the end (Terrain's Debug) */
  debug?: HTMLElement;
};

const DETENTS = [0.5, 0.88]; // the phone sheet's heights, as a share of the window
/** a build's time, short: Dec 10 4:23am */
const when = (iso: string) => stamp(new Date(iso).getTime());

/** a titled block of the About page */
export const block = (name: string, ...content: HTMLElement[]) => {
  const s = el('section', 'ablock');
  s.append(el('h3', '', name), ...content);
  return s;
};
export const link = (text: string, href: string) => {
  const a = el('a', 'alink', text);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
};
export const para = (...parts: (string | HTMLElement)[]) => {
  const p = el('p', 'apara');
  p.append(...parts);
  return p;
};

/** how many errors the log holds */
const errors = () => messages.filter((m) => m.lv === 'err').length;
/** a message's time of day, small */
const span = (m: Message) => m.at.slice(11, 19);

/**
 * Is a GitHub Pages run for a commit newer than this build queued or running? Unauthenticated: 60 requests an
 * hour per IP, so about once a minute, conditional (a 304 costs nothing), stretched by what the headers say is
 * left, and stopped until the reset when none is. Nothing is asked while the tab is hidden.
 */
function deployWatch(built: string, isNewer: () => boolean, set: (deploying: boolean) => void) {
  const RUNS = 'https://api.github.com/repos/healtoletgo/phylomorph/actions/workflows/pages.yml/runs?per_page=1';
  let etag = '';
  let nextDeploy = 0; // performance.now() before which no request is made
  // only the published page has a deploy to watch: a local copy (the smoke, a dev server) never asks GitHub
  const published = location.hostname.endsWith('github.io');
  if (!published) note(`deploy status: not watched here (${location.hostname || 'a file'} is not the published page)`);
  return async (force = false) => {
    if (!published || document.hidden || isNewer() || (!force && performance.now() < nextDeploy)) return;
    nextDeploy = performance.now() + 60000;
    try {
      const res = await fetch(RUNS, {
        headers: etag ? { 'If-None-Match': etag } : {},
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      const left = Number(res.headers.get('X-RateLimit-Remaining'));
      const reset = Number(res.headers.get('X-RateLimit-Reset')) * 1000 - Date.now();
      if (res.headers.get('X-RateLimit-Remaining') !== null && Number.isFinite(left) && reset > 0) {
        // spread what is left over the time to the reset, never faster than once a minute
        nextDeploy = performance.now() + (left <= 2 ? reset + 1000 : Math.max(60000, reset / (left - 1)));
        if (left <= 2)
          note(
            `deploy status: GitHub's request limit is used up; not asking again for ${Math.ceil(reset / 60000)} min`,
          );
      }
      if (res.status === 304) return;
      if (!res.ok) throw new Error(`GitHub runs: ${res.status}`);
      etag = res.headers.get('ETag') ?? '';
      const run = (await res.json()).workflow_runs?.[0];
      set(!!run && run.status !== 'completed' && Date.parse(run.created_at) > Date.parse(built));
    } catch (e) {
      note(`whether a new version is deploying could not be checked: ${e}`);
    }
  };
}

// biome-ignore lint/complexity/noExcessiveLinesPerFunction: backlog 4: split the shell by panel
export function createShell(o: ShellOptions) {
  const { page } = o;
  const sheet = el('div', 'glass');
  sheet.id = 'sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-label', 'settings');
  // the grab handle is the sheet's own (it drags the sheet); everything else, header too,
  // belongs to a page and slides with it
  const grab = el('div', 'grab');
  const copies: HTMLButtonElement[] = [];
  const closes: HTMLButtonElement[] = [];
  /**
   * a page's header: what leads it (the brand, or back and a title), then copy the report and close, as on every page
   */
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
  // two pages that slide, each whole: the top (the page's rows, messages, about) and one detail
  const back = el('button', 'ico back dot', '‹');
  back.type = 'button';
  back.setAttribute('aria-label', 'back');
  const title = el('h2', '', '');
  // on the top page, the mark and the name: they go home
  const brand = el('a', 'brand');
  brand.href = '../../index.html';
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
    o.onDrill?.(name);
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
    o.onUp?.();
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

  /**
   * what each row shows is read again when a part it reads has changed (`null`: whenever the sheet is told, or opens)
   */
  const refreshers: { parts: readonly string[] | null; run: () => void }[] = [];
  const refresher = (parts: readonly string[] | null, run: () => void) => refreshers.push({ parts, run });
  const refreshAll = () => {
    for (const r of refreshers) r.run();
  };
  /** a detail page's content: one section, its name in the header */
  const pane = (name: string) => {
    const s = el('section', 'psec');
    s.setAttribute('aria-label', name);
    return s;
  };
  // the page's rows: a button that opens a list, and an arrow to its details
  const presets = pane('Scene, sky and land');
  top.append(presets);

  let newer = false; // a new version is out (checkNewer)
  let deploying = false; // a Pages run for a newer commit is queued or running (checkDeploy)
  let seenErrors = 0; // how many errors the Messages page has shown: past that, the button's dot is red
  const copyBtn = el('button', 'btn', 'Copy report');
  copyBtn.type = 'button';

  // ---- the button, the badge ----
  const button = el('button', 'btn glass dot');
  button.id = 'sheetbtn';
  button.type = 'button';
  button.setAttribute('aria-label', 'settings');
  button.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" ' +
    'cy="17" r="2"/></svg>';
  // the button's one dot: red for unseen errors, else gold for a new version, else a spinner while deploying
  function showBadge() {
    const fresh = errors() > seenErrors;
    // the button and the back arrow carry the same dot: what each leads to (the top page:
    // Messages, the reload) wants a look
    for (const d of [button, back]) {
      d.classList.toggle('bad', fresh);
      d.classList.toggle('newer', newer && !fresh);
      d.classList.toggle('deploying', deploying && !newer && !fresh);
    }
    button.title = fresh
      ? 'new errors: see Messages'
      : newer
        ? 'a new version: reload in the sheet'
        : deploying
          ? 'a new version is deploying'
          : 'settings';
  }

  // ---- open, closed, the detents ----
  const phone = matchMedia('(max-width: 699px)');
  let isOpen = false;
  let frac = DETENTS[0] ?? 0.5;
  const px = () => Math.round(innerHeight * frac);
  // ---- the drawer's width: dragged at its left edge, kept in the browser ----
  const MIN_WIDTH = 360;
  const widest = () => Math.max(MIN_WIDTH, Math.round(innerWidth * 0.6));
  let width = MIN_WIDTH;
  try {
    const stored = localStorage.getItem(o.widthKey);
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
      localStorage.setItem(o.widthKey, String(width));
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
  let checkNewer = async () => {};
  let checkDeploy = async (_force = false) => {};
  const open = () => {
    isOpen = true;
    refreshAll();
    o.onOpen?.();
    apply();
    checkNewer().catch((e) => problem('checking for a new version', e));
    checkDeploy(true).catch((e) => problem('checking for a deploy', e));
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

  /** after the page's rows: Messages and About (one row each), the report, the button */
  function finish(words: AboutText) {
    // ---- Messages: a summary, and a page of them ----
    const msgs = pane('Messages');
    const msgSum = el('span', 'built');
    const RECENT = 10 * 60e3; // an error this recent is the summary, over any later note
    /** one message: its time small, the text, a repeat's count at the end */
    const msgEl = (e: Message) => {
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
    const msgCount = el('span', 'count');
    const fillMessages = () => {
      const log = messages;
      const err = log.findLast((e) => e.lv === 'err');
      const lead = err && Date.now() - Date.parse(err.at) < RECENT ? err : log.at(-1);
      msgSum.textContent = lead ? lead.msg : 'None';
      msgSum.classList.toggle('bad', lead?.lv === 'err');
      msgCount.textContent = log.length ? (log.length > 99 ? '99+' : String(log.length)) : '';
      msgCount.classList.toggle(
        'bad',
        log.some((e) => e.lv === 'err'),
      );
      msgs.replaceChildren(...(log.length ? log.slice().reverse().map(msgEl) : [el('p', 'msg', 'Nothing to say.')]));
      if (body.classList.contains('deep') && title.textContent === 'Messages') seenErrors = errors();
      showBadge();
    };
    const msgRow = more('Messages', msgs, row('Messages', msgSum));
    msgRow.classList.add('msgrow');
    const msgMore = msgRow.querySelector<HTMLButtonElement>('.ico.more');
    msgMore?.append(msgCount); // the count sits on the arrow, as a badge on its corner
    msgMore?.addEventListener('click', () => {
      seenErrors = errors();
      fillMessages();
    });
    // the whole row opens the page, not only its arrow
    msgRow.addEventListener('click', (e) => {
      if (!msgMore?.contains(e.target as Node)) msgMore?.click();
    });
    presets.append(msgRow);

    // ---- About: one row (when this build was made, the reload, an arrow into the page) and the page ----
    const about = pane('About');
    top.append(about);
    // reload: an icon where the other rows have their arrow; gold when a new version is out.
    // One function makes it; the row and the page each hold one, checkNewer lights both
    const reloads: HTMLButtonElement[] = [];
    const makeReload = () => {
      const b = el('button', 'ico reload');
      b.type = 'button';
      b.setAttribute('aria-label', 'reload');
      b.title = 'Reload';
      b.innerHTML =
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" ' +
        'stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 ' +
        '4v4.5h-4.5"/></svg>';
      b.onclick = () => location.reload();
      reloads.push(b);
      return b;
    };
    const aboutPage = el('div', 'about');
    const aboutBrand = el('a', 'aboutbrand');
    aboutBrand.href = '../../index.html';
    aboutBrand.setAttribute('aria-label', 'Phylomorph home');
    aboutBrand.innerHTML = mark + word;
    const REPO = 'https://github.com/healtoletgo/phylomorph';
    const commit = __COMMIT__
      ? link(__COMMIT__.slice(0, 7), `${REPO}/commit/${__COMMIT__}`)
      : el('span', 'built', 'unknown');
    // the build's date is a link to its commit on GitHub, wherever it shows (Shawn);
    // a click on it opens the commit, not the row's page
    const builtLink = (): HTMLElement => {
      if (!__COMMIT__) return el('span', 'built', when(page.built));
      const a = link(when(page.built), `${REPO}/commit/${__COMMIT__}`);
      a.classList.add('built');
      a.title = `the commit this build is from: ${__COMMIT__.slice(0, 7)}${__DIRTY__ ? ', with edits since' : ''}`;
      a.addEventListener('click', (e) => e.stopPropagation());
      return a;
    };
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
      block('Phylomorph', ...words.intro),
      block('Theme', themeRow),
      block(
        'Version',
        row('Built', builtLink(), makeReload()),
        row('Commit', commit, ...(__DIRTY__ ? [el('span', 'built', 'and edits since')] : [])),
      ),
      block('Licence', ...words.licence),
      ...(words.debug ? [words.debug] : []),
    );
    about.append(more('About', aboutPage, row('About', builtLink(), makeReload())));
    const report = el('textarea', 'report');
    report.readOnly = true;
    report.hidden = true;
    report.setAttribute('aria-label', 'report');
    /** copies the report (the one builder, page.report); `head`, a notice's words, goes first as "notice: ..." */
    const copyReport = async (copy: HTMLButtonElement, head = '') => {
      const text = page.report();
      try {
        await navigator.clipboard.writeText(head ? `notice: ${head}\n${text}` : text);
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
    onCopy(copyReport); // the toast's copy is the same report, its lines first

    aboutPage.append(report);
    checkNewer = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`built.txt?${Date.now()}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        }); // the build's stamp, a few bytes
        if (!res.ok) throw new Error(`built.txt: ${res.status}`);
        const t = (await res.text()).trim();
        if (!/^\d{4}-/.test(t)) throw new Error(`built.txt is not a build stamp: ${t.slice(0, 40)}`);
        if (t !== page.built) newer = true;
      } catch (e) {
        note(`whether a new version is out could not be checked: ${e}`); // offline, say: noted once, tried again later
      }
      paintDeploy();
    };
    const paintDeploy = () => {
      const spin = deploying && !newer;
      for (const r of reloads) {
        r.classList.toggle('newer', newer);
        r.classList.toggle('deploying', spin);
        r.title = newer ? 'New version: reload' : spin ? 'A new version is deploying' : 'Reload';
        r.setAttribute('aria-label', newer ? 'new version: reload' : spin ? 'a new version is deploying' : 'reload');
      }
      showBadge();
    };
    checkDeploy = deployWatch(
      page.built,
      () => newer,
      (d) => {
        deploying = d;
        paintDeploy();
      },
    );
    onMessage(fillMessages);
    fillMessages();
    showBadge();
    document.body.append(sheet, button);
    apply();
    // the build's stamp every 5 s, the deploy's state about every minute; both only while the tab is visible,
    // and at once on coming back to the page (often when a phone would notice)
    const tick = (force = false) => {
      checkNewer().catch((e) => problem('checking for a new version', e));
      checkDeploy(force).catch((e) => problem('checking for a deploy', e));
    };
    setInterval(tick, 5000);
    document.addEventListener('visibilitychange', () => tick(true));
    tick();
  }

  return {
    top,
    presets,
    pane,
    more,
    refresher,
    refreshAll,
    drill,
    up,
    shut,
    open,
    copyBtn,
    finish,
    /** the config or the world changed: the rows read it again */
    refresh(changed: readonly string[]) {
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
