// The build's date and commit at the foot of the page, the date a link to the commit on GitHub (as Landfall's
// footer), and a reload button that lights when a newer build is published: built.txt, a few bytes, is asked
// every 5 s while the page is visible and at once on coming back to it.
declare const BUILD_SHA: string;
declare const BUILD_TIME_: string;
/** the build's stamp; every file the page loads carries it (?v=), so a page never mixes builds or gets an old one */
export const BUILD_TIME: string = BUILD_TIME_;
declare const BUILD_DIRTY: boolean;

const REPO = 'https://github.com/healtoletgo/phylomorph';

/** "Dec 17 6:40pm", as Landfall's stamp (src/landfall/ui/math.ts) */
const stamp = (iso: string): string => {
  const d = new Date(iso);
  const h = d.getHours();
  return `${d.toLocaleString('en-US', { month: 'short' })} ${d.getDate()} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
};

/** `note` takes a quiet failure (offline, say), once until the check works again */
export function wireVersion(note: (text: string) => void): void {
  const built = document.getElementById('built') as HTMLAnchorElement;
  const reload = document.getElementById('reload') as HTMLButtonElement;
  built.textContent = `${stamp(BUILD_TIME)} · ${BUILD_SHA.slice(0, 7)}${BUILD_DIRTY ? ' + edits' : ''}`;
  built.href = `${REPO}/commit/${BUILD_SHA}`;
  built.title = `the commit this build is from: ${BUILD_SHA.slice(0, 7)}${BUILD_DIRTY ? ', with edits since' : ''}`;
  let latest = BUILD_TIME;
  // a new address, so the browser's cached page (GitHub Pages: 10 minutes) is not used
  reload.onclick = () => {
    location.href = `${location.pathname}?v=${encodeURIComponent(latest)}${location.hash}`;
  };
  let failing = false;
  const check = async (): Promise<void> => {
    if (document.hidden) return;
    try {
      const res = await fetch(`built.txt?${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`built.txt: HTTP ${res.status}`);
      const t = (await res.text()).trim();
      if (!/^\d{4}-/.test(t)) throw new Error(`built.txt is not a build stamp: ${t.slice(0, 40)}`);
      failing = false;
      latest = t;
      const newer = t !== BUILD_TIME;
      reload.classList.toggle('newer', newer);
      reload.title = newer ? 'New version: reload' : 'Reload';
      reload.setAttribute('aria-label', reload.title);
    } catch (e) {
      if (!failing) note(`note: whether a new version is out could not be checked: ${e}`);
      failing = true;
    }
  };
  const tick = (): void => {
    check().catch((e) => note(`checking for a new version failed: ${e}`));
  };
  setInterval(tick, 5000);
  document.addEventListener('visibilitychange', tick);
  tick();
}
