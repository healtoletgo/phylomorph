// Every headless Chrome our scripts start goes through launchChrome:
// it carries a marker flag, gets its own profile under the OS temp
// dir, and always dies with the script (exit, SIGINT, SIGTERM, any process.exit, timeouts).
// At import, a sweep kills the
// marked headless Chromes left behind by a script that was itself killed hard (parent is launchd, ppid 1).
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const MARKER = '--phylomorph-shot';
const live = new Set<{ proc: ChildProcess; profile: string }>();

// cleanup is best-effort: a failure here must not stop the work, but it is said on stderr
function warn(what: string, e: unknown): void {
  process.stderr.write(`browser: ${what}: ${e}\n`);
}

function sweep(): void {
  try {
    const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,command='], { encoding: 'utf8' }).split('\n');
    for (const row of rows) {
      const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(row);
      if (m?.[2] === '1' && m[3]?.includes(MARKER) && m[3].includes('--headless')) {
        try {
          process.kill(Number(m[1]), 'SIGKILL');
        } catch (e) {
          warn(`sweep: kill ${m[1]} failed (already gone?)`, e);
        }
      }
    }
  } catch (e) {
    warn('sweep: could not list processes; stray Chrome not swept', e);
  }
}

function killAll(): void {
  for (const l of live) {
    try {
      l.proc.kill('SIGKILL');
    } catch (e) {
      warn('kill Chrome failed', e);
    }
    try {
      execFileSync('pkill', ['-9', '-f', l.profile]); // its helper processes carry the profile path too
    } catch (e) {
      // exit 1 is only: no process matched
      if ((e as { status?: number }).status !== 1) warn('pkill of helpers failed', e);
    }
    try {
      rmSync(l.profile, { recursive: true, force: true });
    } catch (e) {
      warn(`could not remove profile ${l.profile}`, e);
    }
  }
  live.clear();
}

sweep();
process.on('exit', killAll);
for (const [sig, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
] as const)
  process.on(sig, () => {
    killAll();
    process.exit(code);
  });

/** the debugging port a Chrome started with --remote-debugging-port=0 chose,
  from its profile (throws until Chrome has written it: call it in the retry loop).
 * Port 0 and not a random one: a random port in a small range collided between Chromes started at once,
 * and one script then drove another's */
export const portOf = (chrome: { profile: string }): string =>
  (readFileSync(join(chrome.profile, 'DevToolsActivePort'), 'utf8').split('\n')[0] ?? '').trim();

export function launchChrome(
  path: string,
  args: string[],
  opts: Parameters<typeof spawn>[2] = {},
): ChildProcess & { profile: string } {
  const profile = mkdtempSync(join(tmpdir(), 'phylomorph-chrome-'));
  const own = args.filter((a) => !a.startsWith('--user-data-dir='));
  const at = own.findIndex((a) => !a.startsWith('--'));
  own.splice(at < 0 ? own.length : at, 0, MARKER, `--user-data-dir=${profile}`);
  const proc = spawn(path, own, opts);
  live.add({ proc, profile });
  return Object.assign(proc, { profile }); // the profile's directory holds DevToolsActivePort when the port is 0
}
