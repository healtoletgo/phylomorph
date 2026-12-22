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

  // the canvas beyond the page: sky above the middle of the page, grass below (an over-drag shows what is there)
  const low = () =>
    document.documentElement.classList.toggle('low', scrollY > document.documentElement.scrollHeight / 2);
  addEventListener('scroll', low, { passive: true });
  low();
  showHour();
}
