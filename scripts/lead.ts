// Who leads the work here, Claude or Codex, and how one hands it to the other. One leads at a time.
//   npm run lead              who leads, how much of each one's usage is gone, and what to do about it
//   npm run lead -- codex     Claude gives Codex the lead: wakes it in its tmux window, or opens one
//   npm run lead -- claude    Codex gives it back, or Claude takes it back on Shawn's word
//   npm run lead -- wait      Claude waits, run in the background: ends when it has the lead and its usage is back
// Two more are run by programs: `hook` by Claude Code (~/.claude/settings.json), which tells Claude when its usage runs
// low and hands over if it is cut off; and `watch`, which keeps the tmux tabs true while Codex leads, for
// Codex's sandbox
// can't reach tmux.
//
// The one record is .lead.json in the main checkout (ignored by git). Claude's usage is what
// ~/.claude/statusline.py last
// wrote; Codex's is in its own session logs. A failure goes to stderr and exit 1; one that nobody would see
// there (a hook,
// the watcher) is written in the record, which every command shows, and in tmux's message line.
import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const MAIN = resolve(import.meta.dirname, '..');
// (another record and usage can be named, to try it all with a pretend limit)
const RECORD = process.env['LEAD_RECORD'] ?? join(MAIN, '.lead.json');
const USAGE = process.env['LEAD_USAGE'] ?? join(homedir(), '.claude/usage.json');
const TOLD = join(tmpdir(), `lead-told-${RECORD.replace(/\W/g, '-')}`);
/** touched each time the hook runs, so that one which has stopped running is noticed */
const HEARD = `${TOLD}-heard`;
/** how much of a window may be gone before Claude is told to hand over, and told again */
const LOW = { five_hour: [85, 93], seven_day: [95, 98] } as const;
const SPENT = 98; // Codex can't take the lead with this much gone

type Name = 'Claude' | 'Codex';
type Lead = {
  lead: Name;
  /** when it took the lead, ms */
  since: number;
  /** Claude's tmux pane, its tab's name, and the tab's own colours while they are changed */
  claude: { pane: string; name: string; colours?: [string, string] };
  codex?: { pane: string; thread: string };
  /** when Claude's usage is back, ms; none when it isn't short of it */
  resetsAt?: number;
  /** Shawn said not to wake Codex: Claude works alone until this is taken out of the record */
  alone?: boolean;
  /** what went wrong while Codex led, until the lead is taken again */
  error?: string;
};
type Window = { used_percentage: number; resets_at: number };

const say = (text: string): void => void process.stdout.write(`${text}\n`);
const run = (program: string, ...args: string[]): string =>
  execFileSync(program, args, { encoding: 'utf8', cwd: MAIN, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
const tmux = (...args: string[]): string => run('tmux', ...args);
const clock = (ms: number): string =>
  new Date(ms).toLocaleString('en-US', {
    ...(ms - Date.now() > 20 * 3600000 && { weekday: 'short' }),
    ...{ hour: 'numeric', minute: '2-digit' },
  });
const read = (): Lead => {
  if (!existsSync(RECORD))
    throw new Error(`nobody is recorded as leading (${RECORD}). Claude writes it: npm run lead -- claude`);
  return JSON.parse(readFileSync(RECORD, 'utf8')) as Lead;
};
const write = (lead: Lead): void => {
  // (whole or not at all: others read it at any time)
  writeFileSync(`${RECORD}.new`, `${JSON.stringify(lead, null, 2)}\n`);
  renameSync(`${RECORD}.new`, RECORD);
};

// ---- usage
/** Claude's windows that have not run out of time, as the status line last had them */
function usage(): [keyof typeof LOW, Window][] {
  if (!existsSync(USAGE)) return [];
  const all = JSON.parse(readFileSync(USAGE, 'utf8')) as Partial<Record<keyof typeof LOW, Window>>;
  return (Object.keys(LOW) as (keyof typeof LOW)[]).flatMap((name) => {
    const one = all[name];
    return one && one.resets_at * 1000 > Date.now() ? [[name, one] as [typeof name, Window]] : [];
  });
}
const called = { five_hour: '5-hour', seven_day: 'weekly' };
/** when usage is back: the last of the windows that are low, or nothing when none is */
const backAt = (least = 0): number | undefined => {
  const low = usage().filter(([name, one]) => one.used_percentage >= (least || LOW[name][0]));
  return low.length > 0 ? Math.max(...low.map(([, one]) => one.resets_at * 1000)) : undefined;
};

// ---- Codex
type Row = { type?: string; payload?: Record<string, unknown> };
const logsOf = (days: number): string[] => {
  const folder = join(homedir(), '.codex/sessions');
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => join(folder, name))
    .filter((path) => statSync(path).mtimeMs > Date.now() - days * 86400000)
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
};
/** the last rows of a log, newest first; its first line when `head` */
function rowsOf(path: string, head = false): Row[] {
  const size = statSync(path).size;
  const part = Buffer.alloc(Math.min(size, 400000));
  const file = openSync(path, 'r');
  readSync(file, part, 0, part.length, head ? 0 : size - part.length);
  const lines = part.toString('utf8').split('\n');
  // (the first line of a part, and the last of a log being written, may be cut)
  const wanted = head ? lines.slice(0, 1) : lines.reverse();
  return wanted.flatMap((line, i) => {
    try {
      return line === '' ? [] : [JSON.parse(line) as Row];
    } catch (error) {
      const edge = i === 0 || i === wanted.length - 1;
      if (!edge) process.stderr.write(`lead: a line of ${path} was not read: ${String(error)}\n`);
      return [];
    }
  });
}
/** when Codex may go on, ms, if this row says that its usage ran out; its words are "… or try again at 1:01 PM." */
function limited({ payload }: Row): number | undefined {
  const error = payload?.['error'] as { message?: string; codex_error_info?: string } | null | undefined;
  if (error?.codex_error_info !== 'usage_limit_exceeded') return undefined;
  const ended = Number(payload?.['completed_at']) * 1000;
  const said = /try again at (.+?)\.?$/.exec(error.message ?? '')?.[1] ?? '';
  const at = Date.parse(/^[\d:]+ [AP]M$/.test(said) ? `${new Date(ended).toDateString()} ${said}` : said);
  // (an hour before it ended is tomorrow's; words that can't be read: its window is five hours at most)
  if (Number.isNaN(at)) return ended + 5 * 3600000;
  return at < ended ? at + 86400000 : at;
}
/** how much of its usage Codex has left, as it last heard */
function codexSpent(): { used: number; resetsAt: number } | undefined {
  for (const path of logsOf(7).slice(0, 5))
    for (const row of rowsOf(path)) {
      const { payload } = row;
      const back = limited(row);
      if (back !== undefined) return back > Date.now() ? { used: 100, resetsAt: back } : undefined;
      const limits = payload?.['rate_limits'] as
        | Record<string, { used_percent: number; resets_at: number }>
        | undefined;
      const windows = [limits?.['primary'], limits?.['secondary']].filter(
        (one) => one && one.resets_at * 1000 > Date.now(),
      );
      const [most] = windows.sort((a, b) => (b?.used_percent ?? 0) - (a?.used_percent ?? 0));
      if (most) return { used: most.used_percent, resetsAt: most.resets_at * 1000 };
      if (limits) return undefined;
    }
  return undefined;
}
const isOpen = (pane: string | undefined): boolean =>
  pane !== undefined && tmux('list-panes', '-a', '-F', '#{pane_id}').split('\n').includes(pane);
/** the last thing Codex's log says of its work: that it began, ended or was stopped */
function lastOf(thread: string): Row | undefined {
  const log = logsOf(2).find((path) => path.includes(thread));
  return log ? rowsOf(log).find(({ payload }) => /^(task_|turn_aborted)/.test(String(payload?.['type']))) : undefined;
}
/** whether Codex is at work on something this minute, by its own log */
const works = (thread: string): boolean => lastOf(thread)?.payload?.['type'] === 'task_started';
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** Whether something comes true within so many seconds. */
async function until(is: () => boolean, seconds: number): Promise<boolean> {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) if (is()) return true;
  return is();
}
/** Give Codex something to do, in the window it has or in a new one. */
async function wake(lead: Lead, words: string): Promise<{ pane: string; thread: string }> {
  if (lead.codex && isOpen(lead.codex.pane)) {
    run('codex', 'queue', '--thread', lead.codex.thread, '--message', words);
    // (that it was queued doesn't say that it was read)
    if (await until(() => works((lead.codex as { thread: string }).thread), 20)) return lead.codex;
    throw new Error(`Codex was sent the work and began nothing in 20 s. Look at its tmux pane, ${lead.codex.pane}`);
  }
  const known = new Set(logsOf(1));
  const pane = tmux('new-window', '-d', '-P', '-F', '#{pane_id}', '-n', 'Codex', '-c', MAIN, 'codex', words);
  for (let tries = 0; tries < 40; tries++) {
    await sleep(500);
    if (!isOpen(pane)) throw new Error('Codex closed as soon as it was opened. Run codex by hand to see why');
    for (const path of logsOf(1)) {
      if (known.has(path)) continue;
      const meta = rowsOf(path, true)[0]?.payload;
      if (meta?.['cwd'] === MAIN && meta['originator'] === 'codex-tui' && !meta['parent_thread_id'])
        return { pane, thread: String(meta['id']) };
    }
  }
  const seen = tmux('capture-pane', '-p', '-t', pane).trim().slice(-300);
  tmux('kill-pane', '-t', pane);
  throw new Error(`Codex opened and began no session in 20 s, so its window was closed. It last showed: ${seen}`);
}

// ---- the tabs
const REST = 'fg=#8a8a8a,bg=#262626';
const CODEX: [string, string] = ['fg=#ffd0a8,bg=#7a3300', 'fg=#1a1a1a,bg=#ff8c2b,bold'];
const styles = ['window-status-style', 'window-status-current-style'] as const;
function tab(pane: string, name: string, colours: [string, string]): void {
  tmux('rename-window', '-t', pane, name);
  for (const [i, style] of styles.entries()) tmux('set-window-option', '-t', pane, style, colours[i] as string);
}
/** Make the tabs say who leads. Claude's keeps its own colours, and is grey while it rests. */
function tabs(lead: Lead): void {
  const { claude, codex } = lead;
  const rests = lead.lead === 'Codex' || (lead.resetsAt ?? 0) > Date.now();
  if (isOpen(claude.pane)) {
    if (rests) {
      claude.colours ??= styles.map((style) => tmux('show-options', '-wqv', '-t', claude.pane, style)) as [
        string,
        string,
      ];
      const back = lead.resetsAt ? ` · back ${clock(lead.resetsAt)}` : '';
      tab(claude.pane, `☾ ${claude.name}${back}`, [REST, `${REST},bold`]);
    } else {
      tab(claude.pane, `▶ ${claude.name}`, claude.colours ?? ['default', 'default']);
      if (!claude.colours) for (const style of styles) tmux('set-window-option', '-u', '-t', claude.pane, style);
    }
  }
  if (codex && isOpen(codex.pane)) {
    if (lead.lead === 'Codex') tab(codex.pane, `▶ Codex · ${works(codex.thread) ? 'working' : 'waiting'}`, CODEX);
    else tab(codex.pane, '☾ Codex', [REST, `${REST},bold`]);
  }
}
/** Tell a person who is looking at tmux, in its message line, till a key is pressed. */
const tell = (words: string): void => {
  for (const client of tmux('list-clients', '-F', '#{client_name}').split('\n').filter(Boolean))
    tmux('display-message', '-c', client, '-d', '0', words);
};

/** Tell the person at this Mac, wherever they look. */
function notify(words: string): void {
  tell(words);
  const script =
    'on run argv\ndisplay notification (item 1 of argv) with title "Phylomorph" sound name "Glass"\nend run';
  run('osascript', '-e', script, words);
}

// ---- handing over
const codexWords = (why: string, back: number | undefined, name: string): string => {
  const record = process.env['LEAD_RECORD'];
  if (record) {
    const lead = `LEAD_RECORD=${record} LEAD_USAGE=${USAGE} node scripts/lead.ts`;
    return (
      'This is a trial of handing the lead over on Phylomorph. Change no file and publish nothing. ' +
      `Run "${lead}", then "sleep 5", then "${lead} claude", and stop.`
    );
  }
  return [
    `${name} (Claude) has handed you the lead on Phylomorph. ${why}`,
    `Begin with "npm run now": it has the note ${name} left, what Shawn last said, and what git says.`,
    'Your task is what "Next" in meta/now.md says Shawn asked for; nothing here widens it.',
    'Work as AGENTS.md says, in this checkout, one step at a time, each checked and published.',
    'Keep meta/now.md true.',
    back ? `Claude's usage resets at ${clock(back)}.` : '',
    'After each step run "npm run lead". When it says Claude can come back, or when nothing Shawn asked for is left,',
    'commit, make meta/now.md true, run "npm run lead -- claude", and stop there.',
  ]
    .filter(Boolean)
    .join(' ');
};
async function toCodex(lead: Lead, why: string, least: number): Promise<Lead> {
  if (lead.alone)
    throw new Error(`Shawn said not to wake Codex. When he says otherwise, take "alone" out of ${RECORD}`);
  const spent = codexSpent();
  if (spent && spent.used >= SPENT)
    throw new Error(
      `Codex has used ${Math.round(spent.used)}% of its own allowance, which resets ${clock(spent.resetsAt)}`,
    );
  const resetsAt = backAt(least);
  const next: Lead = { ...lead, lead: 'Codex', since: Date.now() };
  delete next.error;
  delete next.resetsAt;
  if (resetsAt) next.resetsAt = resetsAt;
  // (the record first, so that Codex never works while it says Claude leads)
  write(next);
  try {
    next.codex = await wake(lead, codexWords(why, resetsAt, lead.claude.name));
    write(next);
    tabs(next);
  } catch (error) {
    write({ ...lead, since: Date.now() });
    throw error;
  }
  spawn(process.execPath, [import.meta.filename, 'watch', String(next.since)], {
    detached: true,
    stdio: 'ignore',
  }).unref();
  return next;
}
/** While Codex leads: keep the tabs true, and notice if it goes away. */
async function watch(since: number): Promise<void> {
  let shown = '';
  let idle = 0;
  for (;;) {
    const lead = read();
    if (lead.lead === 'Codex' && lead.since !== since) return; // (a later hand-over has a watcher of its own)
    if (lead.lead === 'Codex' && lead.codex && !isOpen(lead.codex.pane) && !lead.error) {
      const error = `Codex's window closed at ${clock(Date.now())} before it gave the lead back. Nobody is at work.`;
      write({ ...lead, error });
      notify(error);
    }
    // (a pause between two turns is short; one of a minute is a stop)
    idle = lead.lead === 'Codex' && lead.codex && !lead.error && !works(lead.codex.thread) ? idle + 1 : 0;
    if (idle > 20 && lead.codex) {
      const why = (lastOf(lead.codex.thread)?.payload?.['error'] as { message?: string } | null)?.message;
      const error = `Codex stopped before it gave the lead back. ${why ?? 'It ended its turn and gave no error.'}`;
      write({ ...lead, error });
      notify(error);
    }
    const rests = (lead.resetsAt ?? 0) > Date.now();
    const now = [lead.lead, rests, lead.codex && lead.lead === 'Codex' && works(lead.codex.thread)].join();
    if (now !== shown) tabs(lead);
    shown = now;
    if (!rests && (lead.lead === 'Claude' || lead.error)) {
      // (Claude Code goes on by itself after a limit, but not always: a person may have to say so)
      tell(`${lead.claude.name}'s usage has reset. If it doesn't go on by itself, tell it to.`);
      return;
    }
    await sleep(3000);
  }
}
async function toClaude(): Promise<string> {
  const inClaude = process.env['CLAUDECODE'] === '1' && process.env['TMUX_PANE'];
  if (!existsSync(RECORD) && !inClaude) throw new Error('only Claude can take the lead when nobody has it');
  const was = existsSync(RECORD) ? read() : undefined;
  const pane = inClaude || (was?.claude.pane as string);
  // (a tab that already says who leads keeps the name it had)
  const name = inClaude
    ? tmux('display-message', '-p', '-t', pane, '#W').replace(/^[▶☾] | · .*$/g, '')
    : was?.claude.name;
  const claude = { ...(was?.claude.pane === pane && was.claude), pane, name: name ?? 'Claude' };
  const next: Lead = { ...was, lead: 'Claude', since: Date.now(), claude };
  delete next.error;
  if (inClaude) delete next.resetsAt; // (it is here, so it has usage)
  if (inClaude) {
    const words =
      `${claude.name} (Claude) has the lead again. You were stopped for it. Say in one line what is unfinished, ` +
      'and change nothing more.';
    const codex = was?.lead === 'Codex' && was.codex && isOpen(was.codex.pane) ? was.codex : undefined;
    if (codex && works(codex.thread)) {
      tmux('send-keys', '-t', codex.pane, 'Escape'); // (what a person presses to stop it)
      if (!(await until(() => !works(codex.thread), 20)))
        throw new Error(
          'Codex was asked to stop and is still at work, so it keeps the lead. Change nothing; try again',
        );
      run('codex', 'queue', '--thread', codex.thread, '--message', words);
    }
    tabs(next);
  }
  write(next);
  const rests = next.resetsAt && next.resetsAt > Date.now() ? ` It rests until ${clock(next.resetsAt)}.` : '';
  return `${claude.name} (Claude) leads.${rests}`;
}
function report(): string {
  const lines = usage().map(
    ([name, one]) =>
      `Claude's ${called[name]} usage: ${Math.round(one.used_percentage)}%, resets ${clock(one.resets_at * 1000)}`,
  );
  if (lines.length === 0) lines.push("Claude's usage isn't known: its status line has written nothing current");
  const spent = codexSpent();
  if (!spent) lines.push("Codex's usage isn't known: its logs of the last week don't say");
  else lines.push(`Codex's usage: ${Math.round(spent.used)}%, resets ${clock(spent.resetsAt)}`);
  if (!existsSync(RECORD)) return ['Nobody is recorded as leading.', ...lines].join('\n');
  const lead = read();
  const who = lead.lead === 'Claude' ? `${lead.claude.name} (Claude)` : 'Codex';
  lines.unshift(`${who} leads, since ${clock(lead.since)}.`);
  const heard = existsSync(HEARD) ? statSync(HEARD).mtimeMs : 0;
  if (lead.lead === 'Claude' && Date.now() - heard > 1800000)
    lines.push(`NOT WATCHED: the hook that warns Claude ${heard ? `last ran ${clock(heard)}` : 'has never run'}`);
  if (lead.alone) lines.push('Codex is not to be woken: Shawn said so.');
  if (lead.error) lines.push(`WRONG: ${lead.error}`);
  else if (lead.lead === 'Codex')
    lines.push(
      (lead.resetsAt ?? 0) > Date.now()
        ? `Claude can come back at ${clock(lead.resetsAt as number)}. Codex goes on until then.`
        : 'Claude can come back now. Codex: finish this step, commit, true up meta/now.md, then npm run lead -- claude',
    );
  return lines.join('\n');
}

// ---- what Claude Code runs
/** Told once for each thing worth telling. */
function once(what: string): boolean {
  if (existsSync(TOLD) && readFileSync(TOLD, 'utf8') === what) return false;
  writeFileSync(TOLD, what);
  return true;
}
async function hook(): Promise<void> {
  const given = JSON.parse(readFileSync(0, 'utf8')) as Record<string, string | undefined>;
  writeFileSync(HEARD, '');
  // (only the Claude that leads: not its helpers, and not another Claude at work beside it)
  if (given['agent_id'] || !existsSync(RECORD)) return;
  const lead = read();
  if (process.env['TMUX_PANE'] !== lead.claude.pane) return;
  if (given['hook_event_name'] === 'StopFailure') {
    // (a passing 429 is the same kind of error; only a plan's limit is worth handing over for)
    if (lead.lead !== 'Claude') return;
    const words = given['last_assistant_message'] ?? '(no words)';
    if (!/hit your .*limit/i.test(words))
      return tell(`${lead.claude.name} stopped: ${words}. That isn't its plan's limit, so Codex was not woken.`);
    await toCodex(
      lead,
      'It was cut off in the middle of its work by its usage limit, so the note may be behind: files not committed ' +
        'are its unfinished step, and yours to look at, finish and publish.',
      90,
    );
    return;
  }
  const context = (words: string): void =>
    say(JSON.stringify({ hookSpecificOutput: { hookEventName: given['hook_event_name'], additionalContext: words } }));
  if (lead.lead === 'Codex') {
    if (once(`codex ${lead.since} ${Math.floor(Date.now() / 600000)}`))
      context(
        `Codex has the lead since ${clock(lead.since)}, and may be changing files here. Change nothing. Run ` +
          '"npm run lead -- wait" in the background and end your turn, unless Shawn asks you to take the lead back: ' +
          '"npm run lead -- claude".',
      );
    return;
  }
  if (lead.alone) return;
  for (const [name, one] of usage()) {
    const passed = LOW[name].filter((least) => one.used_percentage >= least).at(-1);
    if (passed && once(`low ${name} ${one.resets_at} ${passed}`))
      context(
        `${Math.round(one.used_percentage)}% of Claude's ${called[name]} usage is gone; it is back ` +
          `${clock(one.resets_at * 1000)}. Hand over to Codex, as AGENTS.md says: ` +
          'finish the step you are on, commit it, make meta/now.md true, tell Shawn, then npm run lead -- codex.',
      );
  }
}

const [command = '', argument] = process.argv.slice(2);
/** where a failure is shown when nobody reads this program's own words */
const unseen = command === 'watch' || command === 'hook';
try {
  if (command === '') say(report());
  else if (command === 'claude') say(await toClaude());
  else if (command === 'codex') {
    const lead = read();
    if (lead.lead === 'Codex') throw new Error('Codex has the lead already');
    if (run('git', 'status', '--short', '--untracked-files=no') !== '')
      throw new Error(
        'there are changes that are not committed. Commit them, with a true meta/now.md, and hand over then',
      );
    const { codex, resetsAt } = await toCodex(lead, 'Its usage is nearly gone.', 0);
    say(`Codex leads, in tmux pane ${codex?.pane}.${resetsAt ? ` Claude's usage resets at ${clock(resetsAt)}.` : ''}`);
    say('Now run "npm run lead -- wait" in the background, and end your turn.');
  } else if (command === 'wait') {
    for (;;) {
      const lead = read();
      const rests = (lead.resetsAt ?? 0) > Date.now();
      // (told at once, though Claude rests: it may have enough left to tell Shawn, or to go on)
      if (lead.error)
        throw new Error(
          `${lead.error} Nobody is at work. Tell Shawn now; when you have usage, take the lead: npm run lead -- claude`,
        );
      if (!rests && lead.lead === 'Claude') break;
      await sleep(3000);
    }
    say(
      'You have the lead again, and your usage is back. Run npm run now, check what Codex did against git, and go on.',
    );
  } else if (command === 'watch') await watch(Number(argument));
  else if (command === 'hook') await hook();
  else
    throw new Error(`there is no "${command}". Write npm run lead, with nothing after it or -- codex, claude or wait`);
} catch (error) {
  const words = `lead: ${error instanceof Error ? error.message : String(error)}`;
  process.stderr.write(`${words}\n`);
  if (unseen) {
    if (existsSync(RECORD)) write({ ...read(), error: `${command}, ${clock(Date.now())}: ${words}` });
    tell(words);
  }
  process.exit(1);
}
