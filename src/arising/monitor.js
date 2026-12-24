// The monitor belongs to the page. A frame or a GPU timestamp may never come back.
import { createPressure, formatNumbers, loadPercent, mountRing } from './pressure.js';

export function monitor(button, panel, readout) {
  const ring = mountRing(button);
  const pressure = createPressure({
    clock: () => performance.now() / 1000,
    request: (callback) => {
      const id = requestAnimationFrame(callback);
      return () => cancelAnimationFrame(id);
    },
    paint: ring.paint,
    visible: () => !document.hidden,
  });
  let stage = '';
  let startup = null;
  let since = performance.now();
  let flight = 0;
  let timer = 0;
  const sampled = [0, 0];

  function refresh() {
    const now = performance.now();
    const waiting = stage || (flight && now - since >= 1000 ? 'Waiting for frame' : '');
    const seconds = (now - since) / 1000;
    // Old timings cannot say how much work is happening during a wait.
    for (const [i, at] of sampled.entries()) {
      if (at && now - at >= 1000) {
        if (stage || flight || sampled[1 - i] > now - 1000) pressure.clear(i);
        sampled[i] = 0;
      }
    }
    const label = waiting && seconds >= 1 ? `${Math.floor(seconds)}s` : '';
    if (startup && label && !startup.childElementCount) {
      const progress = `${stage}… ${Math.floor(seconds)} s`;
      if (startup.textContent !== progress) startup.textContent = progress;
    }
    if (label !== (button.dataset.wait ?? '')) {
      if (label) button.dataset.wait = label;
      else delete button.dataset.wait;
    }
    if (!panel.hidden) {
      const text = formatNumbers(pressure.snapshot(), stage && !startup ? null : flight);
      const detail = waiting ? `\n${waiting} · ${seconds.toFixed(1)} s` : '';
      if (readout.textContent !== text + detail) readout.textContent = text + detail;
    }
    const active =
      !document.hidden && (stage || flight || sampled.some(Boolean) || (!panel.hidden && pressure.pending));
    if (active && !timer) timer = window.setInterval(refresh, 250);
    if (!active && timer) {
      clearInterval(timer);
      timer = 0;
    }
  }
  new MutationObserver(refresh).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pressure.suspend();
    else pressure.resume();
    refresh();
  });
  return {
    pressure,
    stage(name, line = null) {
      startup = line;
      stage = name;
      since = performance.now();
      refresh();
    },
    frames(count) {
      if (!stage && (!flight || count < flight)) since = performance.now();
      flight = count;
      if (!timer || button.dataset.wait) refresh();
    },
    sample(side, ms) {
      sampled[side] = performance.now();
      pressure.measure(side, loadPercent(ms));
      if (!timer) refresh();
    },
  };
}
