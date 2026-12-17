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
const STILL = 2000; // ms without a step before the timer's beats are kept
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
  /** the page's own timer's last beat with no step since STILL ms (ISO): the page lived, and no frame came */
  alive?: string;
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

/** What the beats say of how a visit stopped: the page alive with no frames, or nothing at all. */
function ending(t: Trail): string {
  const secs = t.alive ? (Date.parse(t.alive) - Date.parse(t.stepAt)) / 1000 : 0;
  return secs > 0
    ? `the page itself ran on for ${secs.toFixed(0)} s after it without a frame: ` +
        'the GPU or the browser stopped giving them'
    : 'nothing of the page ran in the seconds after it: that step never returned, or the browser closed the tab';
}

/**
 * The abandoned Terrain demo kept pictures of its lands here (8 to 9 December 2026) and nothing has read them since.
 * They fill the site's whole share of storage, and then no trail, theme or width can be kept: they go.
 */
function clearOldPictures(): void {
  try {
    const old = Object.keys(localStorage).filter((k) => k.startsWith('mtn-tpl'));
    for (const k of old) localStorage.removeItem(k);
    if (old.length) note(`removed ${old.length} old Terrain preview pictures that were filling this site's storage`);
  } catch (e) {
    note(`the old Terrain preview pictures could not be looked for or removed: ${String(e)}`);
  }
}

/** Reads the last visit's trail (and says, loudly, if it ended while open), then starts this visit's. */
export function startTrail(build: string): void {
  clearOldPictures();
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
        `${before.gpu || 'GPU bytes not kept'}; ${ending(before)}; build ${before.build}. Copy the report to send it.`,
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
    if (trail.open) step('the page shown again: waiting for its first frame');
    else write();
  });
  setInterval(() => {
    if (!trail?.open || Date.now() - Date.parse(trail.stepAt) < STILL) return;
    trail.alive = new Date().toISOString();
    write();
  }, 1000);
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
  delete trail.alive; // the page is stepping again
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
