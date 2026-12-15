// The trail: what the page was doing, kept in localStorage as it goes,
// so a visit that hangs for good (the whole tab frozen: no drawer, no
// report; Shawn, 2026-12-14 and 2026-12-15, desktop and phone) says on the next load where it stopped.
// A frozen page can report nothing itself,
// so each step is written before it runs. A visit ends cleanly when the page is hidden (closed, switched away from,
// put in the background):
// only a live page can run that handler, so a trail found open on the next load means the page stopped while it was
// being looked at
// (a hang, or the browser killing the tab, for example out of memory).

import { gpuSummary } from './gpumem.ts';
import { note } from './log.ts';
import { notice } from './ui/notice.ts';

const KEY = 'landfall.trail';
const GAPS = 12; // the frame intervals kept: frames slowing before a hang say something

interface Trail {
  build: string;
  opened: string; // when the visit began (ISO)
  step: string; // the last step begun
  stepAt: string; // when (ISO)
  frame: number; // frames drawn so far
  gaps: number[]; // the last frames' intervals, ms
  gpu: string; // the bytes held on the GPU, by owner, as the frame began
  view: string; // the camera and canvas, as the loop last said
  open: boolean; // false once the page was hidden: the visit ended cleanly
}

let trail: Trail | null = null;
let broken = false; // localStorage refused once: said, and the trail stops (the page goes on)

function write(): void {
  if (!trail || broken) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(trail));
  } catch (e) {
    broken = true;
    note(
      'the trail (what the page was doing, kept so a hang can be read on the next load) is off: localStorage ' +
        `refused it: ${String(e)}`,
    );
  }
}

/** Reads the last visit's trail (and says, loudly, if it ended while open), then starts this visit's. */
export function startTrail(build: string): void {
  let before: Trail | null = null;
  try {
    const s = localStorage.getItem(KEY);
    before = s ? (JSON.parse(s) as Trail) : null;
  } catch (e) {
    note(`the last visit's trail could not be read (${String(e)}); a hang in it, if any, is not reported`);
  }
  if (before?.open) {
    const secs = (Date.parse(before.stepAt) - Date.parse(before.opened)) / 1000;
    notice(
      'error',
      'The last visit stopped while open (a hang, or the browser killed the tab). Its last step was ' +
        `"${before.step}", begun ${before.stepAt} (${secs.toFixed(0)} s after it opened, frame ${before.frame}); ` +
        `the frames before it took ${before.gaps.map((g) => g.toFixed(0)).join(', ')} ms; ${before.view}; ` +
        `${before.gpu || 'GPU bytes not kept'}; build ${before.build}. Copy the report to send it.`,
    );
  }
  const now = new Date().toISOString();
  trail = {
    build,
    opened: now,
    step: 'loading',
    stepAt: now,
    frame: 0,
    gaps: [],
    gpu: '',
    view: '',
    open: document.visibilityState === 'visible',
  };
  write();
  document.addEventListener('visibilitychange', () => {
    if (!trail) return;
    trail.open = document.visibilityState === 'visible';
    write();
  });
  addEventListener('pagehide', () => {
    if (!trail) return;
    trail.open = false;
    write();
  });
}

/** A step begins: written before it runs, so a hang inside it is named. */
export function step(what: string): void {
  if (!trail) return;
  trail.step = what;
  trail.stepAt = new Date().toISOString();
  write();
}

/** A frame begins: its interval and the view, then its first step. */
export function frame(gap: number | null, view: string): void {
  if (!trail) return;
  trail.frame++;
  if (gap !== null) {
    trail.gaps.push(gap);
    if (trail.gaps.length > GAPS) trail.gaps.shift();
  }
  trail.view = view;
  trail.gpu = gpuSummary();
  step(`frame ${trail.frame}: the loop's own work (fit, aim, selection)`);
}
