// @ts-check
/** @template {keyof ArisingControls} K @param {K} id @returns {ArisingControls[K]} */
export function el(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing control #${id}`);
  return /** @type {ArisingControls[K]} */ (element);
}
export function instruments(canvas) {
  const root = document.body;
  const compact = () => innerWidth < 940 || innerHeight < 520;
  const panels = [
    { name: 'forms', panel: el('forms'), button: el('forms-toggle'), dismiss: el('forms-close') },
    { name: 'orient', panel: el('orient'), button: el('orient-toggle'), dismiss: el('orient-close') },
    { name: 'thoughts', panel: el('thoughts'), button: el('thoughts-toggle'), dismiss: el('thoughts-close') },
  ];
  const visibility = el('visibility');
  const still = el('still');
  const momentum = el('momentum');
  const settings = [still, momentum, el('contrast'), el('large'), visibility];
  let timer = 0,
    waking = false;
  function wake() {
    root.classList.remove('asleep');
    clearTimeout(timer);
    if (visibility.value !== 'always' && panels.every(({ panel }) => panel.hidden))
      timer = window.setTimeout(() => root.classList.add('asleep'), 4800);
  }
  function configure() {
    for (const field of settings) {
      if (field instanceof HTMLInputElement) root.classList.toggle(field.id, field.checked);
    }
    root.classList.toggle('immersive', visibility.value === 'immersive');
    momentum.disabled = still.checked;
    wake();
  }
  still.checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const field of settings) {
    const key = `arising.settings.${field.id}`;
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) {
        if (field instanceof HTMLSelectElement) field.value = saved;
        else field.checked = saved === 'true';
      }
    } catch {
      /* Storage is optional. */
    }
    field.onchange = () => {
      configure();
      try {
        localStorage.setItem(key, field instanceof HTMLSelectElement ? field.value : String(field.checked));
      } catch {
        field.title = 'Preference applies only until reload.';
      }
    };
  }
  configure();
  function set(item, visible) {
    item.panel.hidden = !visible;
    item.button.setAttribute('aria-expanded', String(visible));
    root.classList.toggle(`${item.name}-open`, visible);
    wake();
  }
  function close() {
    for (const item of panels) set(item, false);
  }
  function open(name) {
    if (compact()) close();
    set(
      panels.find((item) => item.name === name),
      true,
    );
  }
  for (const item of panels) {
    const expand = item.panel.querySelector('.expand');
    expand?.addEventListener('click', () => {
      const expanded = item.panel.classList.toggle('expanded');
      expand.setAttribute('aria-expanded', String(expanded));
      expand.setAttribute('aria-label', expanded ? 'Shrink panel' : 'Expand panel');
    });
    item.button.onclick = () => (item.panel.hidden ? open(item.name) : set(item, false));
    item.dismiss.onclick = () => {
      set(item, false);
      item.button.focus({ preventScroll: true });
    };
  }
  window.addEventListener('resize', () => {
    if (compact()) for (const item of panels.filter(({ panel }) => !panel.hidden).slice(1)) set(item, false);
  });
  window.addEventListener(
    'pointerdown',
    (event) => {
      waking = event.target === canvas && root.classList.contains('asleep');
      wake();
    },
    true,
  );
  for (const event of ['pointermove', 'wheel', 'focusin', 'pointerup']) window.addEventListener(event, wake, true);
  window.addEventListener('keydown', (event) => {
    wake();
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) close();
  });
  el('reload').onclick = () => location.reload();
  return { close, open, compact, waking: () => waking };
}
