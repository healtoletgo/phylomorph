// The Living Shore in the browser: the hour (Dawn, Dusk) and the season, Top, Contents on narrow screens,
// and the search field.

import { type Change, type Frame, turner } from './shore-turn.ts';

/** the paintings' frame, put here when the site is built (shore.ts) */
declare const FRAME: Frame;
{
  const root = document.documentElement;
  const nav = document.querySelector<HTMLElement>('.sea-nav');
  const coast = document.querySelector<HTMLElement>('.shore');
  const noteEl = document.getElementById('note');
  const opener = document.querySelector<HTMLButtonElement>('.open-nav');
  if (!nav || !coast || !noteEl || !opener)
    throw new Error(
      'shore: the page lacks .sea-nav, .shore, .open-nav or #note; render it through shell() in design/shore.ts',
    );

  /** the one place this page tells a person something went wrong or was done instead */
  const note = (text: string) => {
    noteEl.textContent = text;
    noteEl.hidden = false;
    setTimeout(() => {
      noteEl.hidden = true;
    }, 7000);
  };
  (window as unknown as { shoreNote: typeof note }).shoreNote = note;
  if (root.dataset['modeError'])
    note(
      `The browser would not say which hour and season you chose last time, so this shows summer at your system's hour: ${root.dataset['modeError']}`,
    );

  // ---- the hour and the season: each button shows the state it is in, and says what a press changes it to
  type Look = { season: string; dusk: boolean };
  const SEASONS = ['spring', 'summer', 'fall', 'winter'];
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const look = (): Look => ({
    season: root.dataset['season'] ?? 'summer',
    dusk: root.dataset['mode'] ? root.dataset['mode'] === 'dark' : dark.matches,
  });
  const after = (name: string) => SEASONS[(SEASONS.indexOf(name) + 1) % SEASONS.length] as string;
  const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const hour = document.querySelector<HTMLButtonElement>('.hour');
  const season = document.querySelector<HTMLButtonElement>('.season');
  const art = document.querySelector<HTMLElement>('.banner')?.dataset['art'];
  if (!hour || !season || art === undefined)
    throw new Error('shore: the banner lacks .hour, .season or its data-art; render it through shell()');
  const say = (button: HTMLButtonElement, now: string, next: string) => {
    button.dataset['now'] = now;
    button.setAttribute('aria-label', `${now}. Change to ${next}`);
    button.title = `${now}. Change to ${next}`;
  };
  const showLook = () => {
    const now = look();
    say(hour, now.dusk ? 'Dusk' : 'Dawn', now.dusk ? 'dawn' : 'dusk');
    say(season, capital(now.season), after(now.season));
  };
  const picturePlace = document.querySelector<HTMLElement>('.art');
  if (!picturePlace) throw new Error('shore: the banner lacks .art; render it through shell()');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const inland = matchMedia('(max-width: 899px)');
  const painting = async (at: Look) => {
    const picture = new Image();
    picture.src = `${art}${at.season}-${at.dusk ? 'dusk' : 'dawn'}${inland.matches ? '-inland' : ''}.webp`;
    await picture.decode();
    return picture;
  };
  /** what is in the air as each season comes */
  const AIR: Record<string, Change['falling']> = {
    summer: ['petals'],
    fall: ['leaves'],
    winter: ['leaves', 'snow'],
    spring: [],
  };
  let turn: ReturnType<typeof turner> | null = null;
  let cannot = false;
  /** draws the change in the painting's place. Where the browser can't, it says so once, and the painting changes at once */
  const show = (was: Look, is: Look, from: HTMLImageElement, to: HTMLImageElement, seconds: number) => {
    if (cannot) return;
    try {
      turn ??= turner(picturePlace, FRAME);
      const kind = was.dusk === is.dusk ? 'season' : is.dusk ? 'dusk' : 'dawn';
      const falling = was.season === is.season ? [] : (AIR[is.season] ?? []);
      turn(from, to, { kind, falling, inland: inland.matches, seconds }, () =>
        picturePlace.classList.remove('changing'),
      );
      picturePlace.classList.add('changing');
    } catch (e) {
      cannot = true;
      picturePlace.classList.remove('changing');
      note(`The painting changes at once here, without its animation: ${(e as Error).message}`);
    }
  };
  /** changes the page once the new painting is ready to show, so the sky is never empty; the newest press wins */
  let asked: Look | null = null;
  let settled = 0;
  const change = async (part: Partial<Look>) => {
    const to = { ...(asked ?? look()), ...part };
    asked = to;
    let pictures: [HTMLImageElement, HTMLImageElement] | null = null;
    try {
      pictures = await Promise.all([painting(look()), painting(to)]);
    } catch (e) {
      note(`The painting of ${to.season} would not load, so its place may be empty: ${(e as Error).message}`);
    }
    if (asked !== to) return; // pressed again meanwhile: that press carries this one with it
    asked = null;
    const from = look();
    if (pictures && !reduced.matches) {
      const seconds = from.dusk === to.dusk ? 3 : 3.4;
      root.style.setProperty('--turn', `${seconds}s`);
      root.classList.add('turning');
      clearTimeout(settled);
      settled = window.setTimeout(() => root.classList.remove('turning'), seconds * 1000 + 100);
      if (scrollY < picturePlace.clientHeight) show(from, to, ...pictures, seconds);
    }
    const kept: [string, string][] = [];
    if (from.dusk !== to.dusk) kept.push(['mode', to.dusk ? 'dark' : 'light']);
    if (from.season !== to.season) kept.push(['season', to.season]);
    for (const [name, value] of kept) root.dataset[name] = value;
    try {
      for (const [name, value] of kept) localStorage.setItem(`phylomorph-${name}`, value);
    } catch (e) {
      note(`This changed for this visit only; the browser refused to remember it: ${(e as Error).message}`);
    }
  };
  hour.addEventListener('click', () => void change({ dusk: !(asked ?? look()).dusk }));
  season.addEventListener('click', () => void change({ season: after((asked ?? look()).season) }));
  dark.addEventListener('change', showLook);
  new MutationObserver(showLook).observe(root, { attributes: true, attributeFilter: ['data-mode', 'data-season'] });
  showLook();

  // ---- Top: back up to the sky
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelector('.to-top')?.addEventListener('click', () => {
    scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
    document.querySelector<HTMLElement>('.brand')?.focus({ preventScroll: true });
  });

  // ---- Search: an icon in the corner that opens into a field; "/" anywhere goes up to it
  const box = document.querySelector<HTMLElement>('.search');
  const field = document.querySelector<HTMLInputElement>('#find');
  const searchButton = document.querySelector<HTMLButtonElement>('.search-open');
  const hitList = document.getElementById('hits');
  if (!box || !field || !searchButton || !hitList)
    throw new Error(
      'shore: the banner lacks its search (.search, #find, .search-open, #hits); render it through shell()',
    );
  const openSearch = () => {
    box.classList.add('open');
    searchButton.setAttribute('aria-expanded', 'true');
    field.focus({ preventScroll: true });
  };
  const closeSearch = () => {
    box.classList.remove('open');
    searchButton.setAttribute('aria-expanded', 'false');
    hitList.hidden = true;
  };
  (window as unknown as { shoreSearch: typeof openSearch }).shoreSearch = openSearch;
  searchButton.addEventListener('click', () =>
    box.classList.contains('open') && !field.value ? closeSearch() : openSearch(),
  );
  field.addEventListener('blur', () =>
    setTimeout(() => {
      if (!field.value && !box.contains(document.activeElement) && !hitList.contains(document.activeElement))
        closeSearch();
    }, 150),
  );
  addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [contenteditable]'))
      return;
    e.preventDefault();
    scrollTo({ top: 0, behavior: still.matches ? 'auto' : 'smooth' });
    openSearch();
  });

  // ---- Contents, on narrow screens: the same water, drawn in from the left
  const narrow = matchMedia('(max-width: 899px)');
  const setOpen = (open: boolean) => {
    nav.classList.add('slide');
    nav.classList.toggle('open', open);
    opener.setAttribute('aria-expanded', String(open));
    if (open) nav.querySelector<HTMLElement>('a[aria-current], a, input')?.focus();
    else opener.focus({ preventScroll: true });
  };
  nav.addEventListener('transitionend', (e) => {
    if (e.target === nav && e.propertyName === 'translate') nav.classList.remove('slide');
  });
  opener.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => {
    if (narrow.matches && (e.target as Element).closest('a')) setOpen(false);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
  });
  narrow.addEventListener('change', () => {
    if (!narrow.matches) nav.classList.remove('open');
  });

  // ---- where you are, at the top of the page (shore.css, .band)
  // each heading is put in a box with what it heads, so that it leaves with it
  const boxed = (heading: 'H2' | 'H3', name: string, stops: RegExp) => {
    for (const h of document.querySelectorAll<HTMLElement>(`.doc ${heading}`)) {
      if (!h.parentElement?.matches('.doc, .doc > section, .sec')) continue; // (not in a card, a list or a figure)
      const part = document.createElement('div');
      part.className = name;
      h.before(part);
      part.append(h);
      for (let next = part.nextSibling; next && !stops.test(next.nodeName); next = part.nextSibling) part.append(next);
    }
  };
  boxed('H2', 'sec', /^H2$/);
  boxed('H3', 'sub', /^H[23]$/);
  const heights = new ResizeObserver((all) => {
    for (const { target } of all) {
      const h = target as HTMLElement;
      h.parentElement?.style.setProperty(
        '--h2',
        getComputedStyle(h).position === 'sticky' ? `${h.offsetHeight}px` : '0px',
      );
    }
  });
  for (const h of document.querySelectorAll('.sec > h2')) heights.observe(h);

  /** scrolls to a heading's own place, below what stays at the top (a heading that is stuck says it is there already) */
  const go = (el: Element) => {
    const part = boxOf(el);
    // the headings above are measured now: a page only just shown has not told --h2 yet
    // (a heading in a figure or a list keeps both the section's and the subsection's above it)
    const over = [part.closest('.sec')?.querySelector<HTMLElement>(':scope > h2')];
    if (!part.matches('.sub')) over.push(part.closest('.sub')?.querySelector<HTMLElement>(':scope > h3'));
    const stuck = over
      .filter((h) => h && h !== el && getComputedStyle(h).position === 'sticky')
      .reduce((sum, h) => sum + (h?.offsetHeight ?? 0), 0);
    const above = Number.parseFloat(getComputedStyle(part).getPropertyValue('--band')) + stuck;
    scrollTo({ top: part.getBoundingClientRect().top + scrollY - above, behavior: still.matches ? 'auto' : 'smooth' });
  };
  (window as unknown as { shoreGo: typeof go }).shoreGo = go;
  // the design document shows one page at a time and goes to its own headings (page.js)
  if (!document.querySelector('.page[data-t]')) {
    const there = () => {
      const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el) go(el);
    };
    addEventListener('hashchange', there);
    addEventListener('load', there);
    document.addEventListener('click', (e) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
      if (a && a.hash === location.hash) {
        e.preventDefault();
        there();
      }
    });
  }

  const band = document.querySelector<HTMLElement>('.band');
  const words = band?.querySelector('span');
  if (!band || !words) throw new Error('shore: the page lacks .band; render it through shell() in design/shore.ts');
  let title: HTMLElement | null = null;
  const settle = () => {
    const h1 = document.querySelector<HTMLElement>('.page.on h1') ?? document.querySelector<HTMLElement>('.land h1');
    if (title && title !== h1) title.style.opacity = '';
    title = h1;
    if (!h1) return;
    const css = getComputedStyle(h1);
    const [at, tall] = [h1.getBoundingClientRect(), band.firstElementChild?.clientHeight ?? 0];
    const size = Number.parseFloat(css.fontSize);
    const line = Number.parseFloat(css.lineHeight);
    const long = at.height > line * 1.5; // on more than one line, which the band has no room for
    const small = Math.min(15 / size, (tall - 4) / line);
    const rest = (tall - line * small) / 2;
    // it begins to shrink where it would leave the top, and is in the band before what follows gets there
    const run = Math.max(1, at.height + Number.parseFloat(css.marginBottom) + rest - tall);
    let done = Math.min(1, Math.max(0, (rest - at.top) / run));
    // a long title is not shrunk: it leaves with the page, and is in the band, on one line, once it has gone
    if ((still.matches || long) && done < 1) done = 0;
    band.classList.toggle('on', done === 1);
    h1.style.opacity = done ? '0' : '';
    words.style.visibility = done ? 'visible' : '';
    if (!done) return;
    if (words.textContent !== h1.textContent) words.textContent = h1.textContent;
    words.style.width = long ? 'max-content' : `${at.width}px`;
    words.style.font = css.font;
    words.style.transform = `translateY(${rest}px) scale(${1 - done * (1 - small)})`;
  };
  let settling = false;
  const settleSoon = () => {
    if (settling) return;
    settling = true;
    requestAnimationFrame(() => {
      settling = false;
      settle();
    });
  };
  addEventListener('scroll', settleSoon, { passive: true });
  addEventListener('hashchange', settleSoon);
  new ResizeObserver(settleSoon).observe(document.querySelector('.land') as HTMLElement);

  // ---- one rule under the headings kept at the top, below the lowest of them (shore.css says how each is drawn)
  const rules = () => {
    let last: Element = band;
    for (const h of document.querySelectorAll<HTMLElement>('.sec>h2:first-child, .sub>h3:first-child')) {
      const style = h.offsetParent ? getComputedStyle(h) : null;
      const top = h.getBoundingClientRect().top;
      const held = style?.position === 'sticky' && top <= Number.parseFloat(style.top) + 1 && top > -h.offsetHeight;
      h.classList.toggle('stuck', held);
      h.classList.remove('above');
      if (!held) continue;
      last.classList.add('above');
      last = h;
    }
    if (last === band) band.classList.remove('above');
  };

  // ---- the current place in the contents: the last heading that has reached the top, or the last of all at the end
  /** what a heading heads: its own section or subsection, or only itself where it has neither */
  const boxOf = (el: Element) =>
    el.parentElement?.matches('.sec, .sub') && el.parentElement.firstElementChild === el ? el.parentElement : el;
  let current: HTMLAnchorElement | undefined;
  const spy = () => {
    rules();
    const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')].filter(
      (a) => a.offsetParent && !a.matches('.label, .back-all, [data-t], [aria-current="page"]'),
    );
    const places = links.flatMap((a) => {
      const el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
      return el && (el.closest('.sec, .sub, section') || el.tagName === 'H2') ? [{ a, box: boxOf(el) }] : [];
    });
    const line = (band.firstElementChild?.clientHeight ?? 0) + 90;
    const end = scrollY + innerHeight >= root.scrollHeight - 2 && scrollY > 0;
    const at = end
      ? places.at(-1)?.a
      : places.filter(({ box: el }) => el.getBoundingClientRect().top <= line).at(-1)?.a;
    if (at === current && at?.hasAttribute('aria-current')) return;
    for (const { a } of places) if (a !== at) a.removeAttribute('aria-current');
    at?.setAttribute('aria-current', 'location');
    current = at;
    // brought into sight in the contents, unless someone is using them
    if (!at || nav.matches(':hover, :focus-within')) return;
    const [link, pane] = [at.getBoundingClientRect(), nav.getBoundingClientRect()];
    if (link.top < pane.top + 10) nav.scrollTop -= pane.top + 60 - link.top;
    else if (link.bottom > pane.bottom - 10) nav.scrollTop += link.bottom - pane.bottom + 60;
  };
  (window as unknown as { shoreSpy: typeof spy }).shoreSpy = spy;
  let looking = false;
  const spySoon = () => {
    if (looking) return;
    looking = true;
    requestAnimationFrame(() => {
      looking = false;
      spy();
    });
  };
  addEventListener('scroll', spySoon, { passive: true });
  addEventListener('resize', spySoon);
  spySoon();

  // the canvas beyond the page: sky above the middle of the page, paper below (an over-drag shows what is there)
  const low = () => root.classList.toggle('low', scrollY > root.scrollHeight / 2);
  addEventListener('scroll', low, { passive: true });
  low();
}
