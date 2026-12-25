// The Living Shore in the browser: the hour (Dawn, Dusk), Top, Contents on narrow screens,
// and the search field.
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

  // ---- the hour
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const dusk = () => (root.dataset['mode'] ? root.dataset['mode'] === 'dark' : dark.matches);
  const hour = document.querySelector<HTMLButtonElement>('.hour');
  const showHour = () => {
    hour?.setAttribute('aria-label', dusk() ? 'Dusk' : 'Dawn');
  };
  hour?.addEventListener('click', () => {
    const mode = dusk() ? 'light' : 'dark';
    root.dataset['mode'] = mode;
    try {
      localStorage.setItem('phylomorph-mode', mode);
    } catch (e) {
      note(`The hour changed for this visit only; the browser refused to remember it: ${(e as Error).message}`);
    }
  });
  dark.addEventListener('change', showHour);
  new MutationObserver(showHour).observe(root, { attributes: true, attributeFilter: ['data-mode'] });

  // ---- the season: each press moves to the next, spring, summer, fall, winter, and round again
  const SEASONS = ['spring', 'summer', 'fall', 'winter'];
  const seasonEl = document.querySelector<HTMLButtonElement>('.season');
  const showSeason = () => {
    const s = root.dataset['season'] ?? 'summer';
    seasonEl?.setAttribute('aria-label', s.charAt(0).toUpperCase() + s.slice(1));
  };
  seasonEl?.addEventListener('click', () => {
    const at = SEASONS.indexOf(root.dataset['season'] ?? 'summer');
    const next = SEASONS[(at + 1) % SEASONS.length] as string;
    root.dataset['season'] = next;
    try {
      localStorage.setItem('phylomorph-season', next);
    } catch (e) {
      note(`The season changed for this visit only; the browser refused to remember it: ${(e as Error).message}`);
    }
  });
  new MutationObserver(showSeason).observe(root, { attributes: true, attributeFilter: ['data-season'] });
  showSeason();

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

  // ---- Contents, on narrow screens: the same ocean, drawn in from the left
  const narrow = matchMedia('(max-width: 760px)');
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

  // ---- the glass fits its words, and eases to a new width when they change (another part opens)
  const fit = () => {
    if (narrow.matches) {
      nav.style.width = '';
      return;
    }
    const was = nav.getBoundingClientRect().width;
    nav.style.transition = 'none';
    nav.style.width = '';
    const want = nav.getBoundingClientRect().width;
    nav.style.width = `${was}px`;
    void nav.offsetWidth; // commit the old width, so the change below animates
    nav.style.transition = '';
    nav.style.width = `${want}px`;
  };
  new MutationObserver(fit).observe(nav, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class', 'hidden'],
  });
  addEventListener('resize', fit);
  narrow.addEventListener('change', fit);
  fit();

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
    const part =
      el.parentElement?.matches('.sec, .sub') && el.parentElement.firstElementChild === el ? el.parentElement : el;
    // the heading above is measured now: a page only just shown has not told --h2 yet
    const over = part.closest('.sec')?.querySelector<HTMLElement>(':scope > h2');
    const stuck = over && over !== el && getComputedStyle(over).position === 'sticky' ? over.offsetHeight : 0;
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
    // small enough for the band, on as many lines as the title has
    const small = Math.min(17 / Number.parseFloat(css.fontSize), (tall - 4) / at.height);
    const rest = (tall - at.height * small) / 2;
    // it begins to shrink where it would leave the top, and is in the band before what follows gets there
    const run = Math.max(1, at.height + Number.parseFloat(css.marginBottom) + rest - tall);
    let done = Math.min(1, Math.max(0, (rest - at.top) / run));
    if (still.matches && done < 1) done = 0;
    band.classList.toggle('on', done === 1);
    h1.style.opacity = done ? '0' : '';
    words.style.visibility = done ? 'visible' : '';
    if (!done) return;
    if (words.textContent !== h1.textContent) words.textContent = h1.textContent;
    words.style.width = `${at.width}px`;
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

  // the canvas beyond the page: sky above the middle of the page, grass below (an over-drag shows what is there)
  const low = () =>
    document.documentElement.classList.toggle('low', scrollY > document.documentElement.scrollHeight / 2);
  addEventListener('scroll', low, { passive: true });
  low();
  showHour();
}
