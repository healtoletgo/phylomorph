// The Living Shore in the browser: the hour (Dawn, Dusk), Top, Contents on narrow screens,
// and navigation ink chosen for the water under each line. shore.ts fills in the ocean table below.
declare const OCEAN_JSON: Record<string, [string, string]>;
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
  const navEl = nav;
  const coastEl = coast;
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
      `The browser would not say which hour you chose last time, so this follows your system: ${root.dataset['modeError']}`,
    );

  // ---- the hour
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const dusk = () => (root.dataset['mode'] ? root.dataset['mode'] === 'dark' : dark.matches);
  const hour = document.querySelector<HTMLButtonElement>('.hour');
  const showHour = () => {
    hour?.setAttribute('aria-pressed', String(dusk()));
    ink();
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
    nav.classList.toggle('open', open);
    opener.setAttribute('aria-expanded', String(open));
    if (open) nav.querySelector<HTMLElement>('a[aria-current], a, input')?.focus();
    else opener.focus({ preventScroll: true });
    ink();
  };
  opener.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => {
    if (narrow.matches && (e.target as Element).closest('a')) setOpen(false);
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false);
  });
  narrow.addEventListener('change', () => {
    if (!narrow.matches) nav.classList.remove('open');
    ink();
  });

  // ---- ink on water: the ocean's colour is known (shore.ts OCEAN), so each line takes the ink that reads
  // best over the water behind its top and bottom; it changes only when the other is clearly better.
  const OCEAN: Record<string, [string, string]> = OCEAN_JSON;
  const stops = Object.entries(OCEAN).map(([at, c]) => [Number(at), c] as const);
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const rgb = (hex: string) =>
    [1, 3, 5].map((i) => lin(Number.parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
  const lum = ([r, g, b]: number[]) => 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const LIGHT = lum(rgb('#FFFDF4')),
    DARK = lum(rgb('#152B3C'));
  const waterAt = (y: number, which: 0 | 1) => {
    let i = 0;
    while (i < stops.length - 1 && (stops[i + 1]?.[0] ?? 0) < y) i++;
    const a = stops[i],
      b = stops[Math.min(i + 1, stops.length - 1)];
    if (!a || !b) throw new Error('shore: OCEAN has no stops');
    const t = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
    const p = rgb(a[1][which]),
      q = rgb(b[1][which]);
    return lum(p.map((v, k) => v + ((q[k] ?? 0) - v) * t));
  };
  let queued = false;
  function ink() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const lines = navEl.querySelectorAll<HTMLElement>('a, button, .label, input, p');
      if (narrow.matches) {
        // the drawer is deep water from top to bottom
        for (const l of lines) if (!l.classList.replace('dk', 'lt')) l.classList.add('lt');
        return;
      }
      const top = coastEl.getBoundingClientRect().top,
        inkHour = dusk() ? 1 : 0;
      const rects = [...lines].map((l) => l.getBoundingClientRect());
      lines.forEach((l, i) => {
        const r = rects[i];
        if (!r || r.height === 0) return;
        const bg = [waterAt(r.top - top, inkHour), waterAt(r.bottom - top, inkHour)];
        const light = Math.min(...bg.map((b) => ratio(LIGHT, b))),
          darkInk = Math.min(...bg.map((b) => ratio(DARK, b)));
        const was = l.classList.contains('dk') ? 'dk' : l.classList.contains('lt') ? 'lt' : '';
        const want = was === 'dk' ? (light > darkInk * 1.15 ? 'lt' : 'dk') : darkInk > light * 1.15 ? 'dk' : 'lt';
        if (want !== was) {
          l.classList.remove('dk', 'lt');
          l.classList.add(want);
        }
      });
    });
  }
  // the canvas beyond the page: sky above the middle of the page, grass below (an over-drag shows what is there)
  const low = () =>
    document.documentElement.classList.toggle('low', scrollY > document.documentElement.scrollHeight / 2);
  addEventListener('scroll', low, { passive: true });
  low();
  addEventListener('scroll', ink, { passive: true });
  addEventListener('resize', ink);
  new ResizeObserver(ink).observe(nav);
  showHour();
}
