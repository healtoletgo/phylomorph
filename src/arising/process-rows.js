// @ts-check
// The end of Messages: a row for each process going on, the newest last, with what controls it. They are how things are now, and
// not entries of the log (meta/design/processes.md, In Messages).

/** @typedef {import('./processes.js').Process} Process */

/** A control that has its label elsewhere, again in a row: moving either moves both. @param {HTMLInputElement | HTMLSelectElement} own */
function mirrored(own) {
  const label = document.createElement('label');
  const input = /** @type {typeof own} */ (own.cloneNode(true));
  input.removeAttribute('id');
  // (one that is not in the page is in its label)
  const named = own.labels?.[0] ?? own.closest('label');
  const [words, shown] = [named?.firstChild?.textContent?.trim(), document.createElement('output')];
  if (!words) throw new Error(`The control "${own.id}" has no label, so a row cannot name it.`);
  const follow = () => {
    input.value = own.value;
    shown.value = named?.querySelector('output')?.value ?? '';
  };
  follow();
  input.oninput = () => {
    own.value = input.value;
    own.dispatchEvent(new Event('input', { bubbles: true }));
  };
  own.addEventListener('input', follow);
  label.append(words, input, shown);
  return { label, end: () => own.removeEventListener('input', follow) };
}

/** @param {HTMLElement} host where they stand @param {ReturnType<typeof import('./processes.js').createProcesses>} processes */
export function createRows(host, processes) {
  const list = document.createElement('ul');
  list.className = 'process-rows';
  list.setAttribute('aria-label', 'Going on now');
  list.hidden = true;
  host.tabIndex = -1; // (focus comes here when the last row goes)
  host.append(list);
  /** @type {Map<Process, ReturnType<typeof made>>} */
  const rows = new Map();
  /** @param {string} text */
  function set(/** @type {HTMLElement} */ node, text) {
    if (node.textContent !== text) node.textContent = text;
  }
  /** @param {string} does @param {() => void} run */
  function button(does, run) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = does;
    b.onclick = () => {
      run();
      update();
    };
    return b;
  }
  function made(/** @type {Process} */ one) {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = one.name;
    const how = document.createElement('span');
    const hold = button('Pause', () => (one.time.paused() ? processes.resume(one) : processes.pause(one)));
    const stop = button('Stop', () => void processes.stop(one));
    stop.setAttribute('aria-label', `Stop ${one.name}`);
    const controls = (one.playing.controls ?? []).map(mirrored);
    const words = document.createElement('p');
    words.append(name, how);
    row.append(words, hold, stop, ...controls.map(({ label }) => label));
    list.append(row);
    return {
      row,
      tell() {
        const paused = one.time.paused();
        const now = one.stopped ? 'ending' : [processes.progress(one), paused && 'paused'].filter(Boolean).join(' · ');
        set(how, now && ` · ${now}`);
        set(hold, paused ? 'Resume' : 'Pause');
        hold.setAttribute('aria-label', `${paused ? 'Resume' : 'Pause'} ${one.name}`);
        // (one that is ending has nothing left to press; its button keeps its place, for whoever is on it)
        for (const b of [hold, stop]) b.setAttribute('aria-disabled', String(one.stopped));
      },
      end() {
        const had = row.contains(document.activeElement);
        const next = /** @type {HTMLElement|null} */ (row.nextElementSibling ?? row.previousElementSibling);
        for (const control of controls) control.end();
        row.remove();
        if (had) (next?.querySelector('button') ?? host).focus({ preventScroll: true });
      },
    };
  }
  /** Show how each is now. Asked again and again. */
  function update() {
    const going = processes.going();
    for (const [one, row] of rows)
      if (!going.includes(one)) {
        rows.delete(one);
        row.end();
      }
    const begun = going.filter((one) => !rows.has(one));
    for (const one of begun) rows.set(one, made(one));
    for (const row of rows.values()) row.tell();
    list.hidden = rows.size === 0;
    // (the newest is in view)
    if (begun.length) list.scrollTop = list.scrollHeight;
  }
  return { update };
}
