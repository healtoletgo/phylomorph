// @ts-check
import { message } from './messages.js';
import { monitor } from './monitor.js';
/** @template {keyof ArisingControls} K @param {K} id @returns {ArisingControls[K]} */
export function el(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing control #${id}`);
  return /** @type {ArisingControls[K]} */ (element);
}
export function instruments(canvas) {
  const root = document.body;
  const docked = matchMedia('(orientation: landscape) and (min-width: 940px) and (min-height: 520px)');
  const compact = () => !docked.matches;
  const panels = [
    { name: 'forms', panel: el('forms'), button: el('forms-toggle'), dismiss: el('forms-close') },
    { name: 'orient', panel: el('orient'), button: el('orient-toggle'), dismiss: null },
    { name: 'thoughts', panel: el('thoughts'), button: el('thoughts-toggle'), dismiss: el('thoughts-close') },
  ];
  /** where one writes: it opens where the orientation's bar does, while the focus is in it, and is the foot of the messages
   * while they are open. They open by their own button, and never because one writes */
  const line = /** @type {HTMLFormElement} */ (document.getElementById('say'));
  const written = /** @type {HTMLTextAreaElement} */ (line.querySelector('textarea'));
  const visibility = el('visibility');
  const still = el('still');
  const momentum = el('momentum');
  const settings = [still, momentum, el('contrast'), el('large'), visibility];
  let timer = 0,
    waking = false;
  const saying = () => root.classList.contains('say-open');
  function wake() {
    root.classList.remove('asleep');
    clearTimeout(timer);
    if (visibility.value !== 'always' && !saying() && panels.every(({ panel }) => panel.hidden))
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
    } catch (error) {
      message(`Could not read the saved setting "${field.id}". ${String(error)}. Using its default.`);
    }
    field.onchange = () => {
      configure();
      try {
        localStorage.setItem(key, field instanceof HTMLSelectElement ? field.value : String(field.checked));
      } catch (error) {
        field.title = 'Preference applies only until reload.';
        message(`Could not save the setting "${field.id}". ${String(error)}. ${field.title}`);
      }
    };
  }
  configure();
  function set(item, visible) {
    item.panel.hidden = !visible;
    item.button.setAttribute('aria-expanded', String(visible));
    root.classList.toggle(`${item.name}-open`, visible);
    if (visible && item.name === 'thoughts') item.button.classList.remove('problem');
    wake();
  }
  function close() {
    for (const item of panels) set(item, false);
    written.blur();
  }
  function open(name) {
    // (writing goes on when the messages open over it; the orientation has the same place as both)
    if (name !== 'thoughts' && (compact() || name === 'orient')) written.blur();
    const one = ['orient', 'thoughts'];
    for (const item of panels) if (compact() || (one.includes(name) && one.includes(item.name))) set(item, false);
    set(
      panels.find((item) => item.name === name),
      true,
    );
  }
  function write() {
    // (under the orientation's bar the field is hidden, and what is hidden takes no focus)
    for (const item of panels) if (item.name === 'orient') set(item, false);
    written.getBoundingClientRect();
    written.focus({ preventScroll: true });
  }
  el('scrim').onclick = close;
  line.addEventListener('focusin', () => {
    for (const item of panels) if (item.name !== 'thoughts' && (compact() || item.name === 'orient')) set(item, false);
    root.classList.add('say-open');
    wake();
  });
  line.addEventListener('focusout', () => {
    root.classList.remove('say-open');
    wake();
  });
  // (what stands on the sheet, and its own button, would move from under the press if the sheet went at once)
  const stays = (/** @type {Event} */ event) =>
    event.target instanceof Element && event.target.closest('#say, #thoughts, .instrument') !== null;
  window.addEventListener('pointerdown', (event) => void (saying() && !stays(event) && written.blur()), true);
  window.addEventListener(
    'mousedown',
    (event) => {
      if (!saying() || !(event.target instanceof Element) || event.target === written) return;
      if (event.target.closest('#say, #thoughts-close, .instrument')) event.preventDefault();
    },
    true,
  );
  for (const item of panels) {
    item.button.onclick = () => {
      if (!item.panel.hidden) return set(item, false);
      open(item.name);
      if (!saying()) item.dismiss?.focus({ preventScroll: true });
    };
    if (item.dismiss)
      item.dismiss.onclick = () => {
        set(item, false);
        if (!saying()) item.button.focus({ preventScroll: true });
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
    if (document.querySelector('dialog[open]')) return;
    const active = panels.find(({ panel }) => panel.contains(document.activeElement));
    if (event.key === 'Escape') {
      close();
      active?.button.focus({ preventScroll: true });
    }
    if (event.key !== 'Tab' || !compact() || !active || active.name !== 'forms') return;
    const items = Array.from(active.panel.querySelectorAll('button,summary,input,select,textarea,a[href]')).filter(
      (node) =>
        node instanceof HTMLElement && node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length,
    );
    const first = items[0],
      last = items.at(-1);
    if (document.activeElement === (event.shiftKey ? first : last)) {
      const target = event.shiftKey ? last : first;
      if (target instanceof HTMLElement) {
        event.preventDefault();
        target.focus();
      }
    }
  });
  watchBuild();
  const performanceMonitor = monitor(el('thoughts-toggle'), el('thoughts'), el('diagnostics'));
  return {
    close,
    open,
    write,
    compact,
    waking: () => waking,
    monitor: performanceMonitor,
  };
}

function watchBuild() {
  const reload = el('reload');
  const menu = el('forms-toggle');
  const current = el('build').textContent;
  let checking = false,
    available = '';
  reload.onclick = () => {
    if (!available) return location.reload();
    const url = new URL(location.href);
    url.searchParams.set('build', available);
    location.replace(url);
  };
  async function check() {
    if (document.hidden || checking) return;
    checking = true;
    try {
      const response = await fetch(`built.txt?${Date.now()}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`built.txt returned HTTP ${response.status}`);
      const id = (await response.text()).trim();
      if (!/^[0-9a-f]{8,40}$/.test(id)) throw new Error('Invalid Arising build ID');
      if (id === current || id === available) return;
      available = id;
      reload.classList.add('newer');
      menu.classList.add('newer');
      menu.title = 'New version available';
      menu.setAttribute('aria-label', 'World of Forms, new version available');
      reload.title = `Reload to update to ${id}`;
      reload.setAttribute('aria-label', reload.title);
      message(`Arising ${id} is available. Reload from the menu to update.`);
    } catch (error) {
      message(`Could not check for updates. ${String(error)}. Will retry.`);
    } finally {
      checking = false;
    }
  }
  setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
  void check();
}
