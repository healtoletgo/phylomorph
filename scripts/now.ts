// Where the work stands, for whoever opens this project next: Claude, Codex or anyone else.
//   npm run now
// First meta/now.md, the note the last agent left. Then what is true this minute, because an agent can stop in the
// middle of its work without writing anything: what Shawn last said to any agent here, from the session logs Claude
// Code and Codex keep on this machine, and what git says. Reads only. Prints to this terminal and writes no file, so
// that nothing Shawn said can be committed by mistake. Exits 1, with the reason, when the note or git can't be read; a
// log that can't be read is named and the rest goes on.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DAYS = 3;
const SAID = 10; // of Shawn's messages
const LOOK = 5000; // ms given to the other worktrees
const LONG = 900; // characters of each, and of an agent's last words
const NOTE = 'meta/now.md';

// (inside Codex's sandbox, Apple's own git, which only finds the real one, takes 2 s a call: go to the real one)
const GIT =
  ['/Library/Developer/CommandLineTools/usr/bin/git', '/Applications/Xcode.app/Contents/Developer/usr/bin/git'].find(
    (path) => existsSync(path),
  ) ?? 'git';
const git = (...args: string[]): string => execFileSync(GIT, args, { encoding: 'utf8' }).trimEnd();
const root = git('rev-parse', '--show-toplevel');
// (a worktree's logs are kept apart, so everything of this project is looked for by the main checkout's path)
const main = git('worktree', 'list', '--porcelain').split('\n')[0]?.replace('worktree ', '') ?? root;
const say = (text = ''): void => void process.stdout.write(`${text}\n`);
const short = (text: string): string => {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > LONG ? `${one.slice(0, LONG)} […]` : one;
};
const ago = (ms: number): string => {
  const minutes = Math.round((Date.now() - ms) / 60000);
  if (minutes < 90) return `${minutes} min ago`;
  return minutes < 48 * 60 ? `${Math.round(minutes / 60)} h ago` : `${Math.round(minutes / 1440)} days ago`;
};

// ---- the note
// (always the main checkout's copy: a worktree's is as old as its branch)
if (!existsSync(join(main, NOTE))) {
  process.stderr.write(`now: there is no ${NOTE} in ${main}. Write one: AGENTS.md, "Taking over and handing over"\n`);
  process.exit(1);
}
say(readFileSync(join(main, NOTE), 'utf8').trimEnd());

// ---- who leads
say('\n# Who leads\n');
try {
  say(execFileSync(process.execPath, [join(main, 'scripts/lead.ts')], { encoding: 'utf8' }).trimEnd());
} catch (error) {
  say(`(NOT KNOWN: npm run lead failed: ${String(error)})`);
}

// ---- what was said
type Said = { at: number; to: string; text: string };
type Session = { who: string; file: string; shawn: Said[]; last?: Said };
type Row = {
  type?: string;
  timestamp?: string;
  isSidechain?: boolean;
  origin?: { kind?: string };
  message?: { content?: string | Block[] };
  attachment?: { type?: string; prompt?: string | Block[]; origin?: { kind?: string } };
  payload?: {
    type?: string;
    role?: string;
    id?: string;
    cwd?: string;
    originator?: string;
    parent_thread_id?: string;
    content?: Block[];
  };
};
type Block = { type?: string; text?: string };
const words = (content: string | Block[] | undefined): string =>
  typeof content === 'string' ? content : (content ?? []).map((block) => block.text ?? '').join('\n');
const recentIn = (folder: string, deep: boolean): string[] => {
  if (!existsSync(folder)) {
    say(`(no logs in ${folder})`);
    return [];
  }
  return readdirSync(folder, { recursive: deep, encoding: 'utf8' })
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => join(folder, name))
    .filter((path) => statSync(path).mtimeMs > Date.now() - DAYS * 86400000);
};
/** a log's rows, but only the lines `wanted` takes: a log can be 200 MB, nearly all of it what the tools returned */
const rows = (file: string, wanted: RegExp): Row[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((line, i, all) => {
      if (line === '' || (i > 0 && !wanted.test(line))) return [];
      try {
        return [JSON.parse(line) as Row];
      } catch (error) {
        // (a log being written may end in half a line)
        if (i < all.length - 1) say(`(line ${i + 1} of ${file} could not be read: ${String(error)})`);
        return [];
      }
    });

/** the first part of a session's id, to tell two of one program apart */
const idOf = (file: string): string => file.replace(/^.*\/(rollout-[\dT-]*-(?=\w{8}-))?/, '').slice(0, 8);
/** what `read` makes of a log; one that can't be read is named, and the others go on */
const orNamed = (file: string, read: (file: string) => Session | undefined): Session[] => {
  try {
    return [read(file)].filter((one) => one !== undefined);
  } catch (error) {
    say(`(NOT COMPLETE: ${file} could not be read: ${String(error)})`);
    return [];
  }
};
const claude = (file: string): Session => {
  const who = `Claude ${idOf(file)}`;
  const session: Session = { who, file, shawn: [] };
  for (const row of rows(file, /"kind":"human"|"type":"text"/)) {
    if (row.isSidechain) continue;
    const at = Date.parse(row.timestamp ?? '');
    const queued = row.attachment?.type === 'queued_command' && row.attachment.origin?.kind === 'human';
    const text = queued ? words(row.attachment?.prompt) : words(row.message?.content);
    if (text.trim() === '') continue;
    if (queued || (row.type === 'user' && row.origin?.kind === 'human')) session.shawn.push({ at, to: who, text });
    else if (row.type === 'assistant') session.last = { at, to: 'Shawn', text };
  }
  return session;
};
const codex = (file: string): Session | undefined => {
  const all = rows(file, /"type":"message"/);
  const meta = all[0]?.payload;
  // (codex exec is one agent asking another, and a thread with a parent is a helper: Shawn is in neither)
  if (!meta?.cwd?.startsWith(main) || meta.originator === 'codex_exec' || meta.parent_thread_id) return undefined;
  const who = `Codex ${meta.id?.slice(0, 36) ?? ''}`;
  const session: Session = { who, file, shawn: [] };
  for (const row of all) {
    if (row.payload?.type !== 'message') continue;
    const at = Date.parse(row.timestamp ?? '');
    const text = words(row.payload.content);
    if (row.payload.role === 'user' && !/^\s*(<|# AGENTS\.md)/.test(text)) session.shawn.push({ at, to: who, text });
    else if (row.payload.role === 'assistant' && text.trim() !== '') session.last = { at, to: 'Shawn', text };
  }
  return session;
};

const logs = join(homedir(), '.claude/projects');
const mine = main.replace(/[^a-zA-Z0-9]/g, '-');
const folders = existsSync(logs) ? readdirSync(logs).filter((name) => name.startsWith(mine)) : [];
if (folders.length === 0) say(`\n(no Claude Code logs of this project in ${logs})`);
const sessions = [
  ...folders.flatMap((name) => recentIn(join(logs, name), false)).flatMap((file) => orNamed(file, claude)),
  ...recentIn(join(homedir(), '.codex/sessions'), true).flatMap((file) => orNamed(file, codex)),
].filter((session) => session.shawn.length > 0);
const said = sessions
  .flatMap((session) => session.shawn)
  .sort((a, b) => a.at - b.at)
  .slice(-SAID);
say('\n# What Shawn last said here, to any agent (newest last)\n');
say('His last words to the agent you replace are your request. Words to an agent still at work are its own.\n');
if (said.length === 0) say(`Nothing in the last ${DAYS} days.`);
for (const one of said) say(`- ${ago(one.at)}, to ${one.to}: ${short(one.text)}`);
say('\n# The last thing each session said (a claim: check it against git)\n');
for (const { who, file, last } of sessions.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0)).slice(0, 3))
  if (last) say(`- ${who}, ${ago(last.at)}: ${short(last.text)}\n  The whole session: ${file}`);

// ---- git
const wrote = git('-C', main, 'log', '-1', '--format=%H %ct', '--', NOTE).split(' ');
const changed = git('status', '--short').split('\n').filter(Boolean);
say('\n# What git says this minute\n');
if (git('-C', main, 'status', '--short', '--', NOTE) !== '') say(`${NOTE} has changes that are not committed.`);
if (wrote[0]) {
  const since = git('-C', main, 'log', '--format=- %h %s (%an, %ar)', `${wrote[0]}..HEAD`).split('\n').filter(Boolean);
  say(`The note was committed ${ago(Number(wrote[1]) * 1000)}; ${since.length} commits since.`);
  if (since.length > 0) say(`The note may be out of date. Believe these over it:\n${since.slice(0, 15).join('\n')}`);
} else say('The note has never been committed.');
const branch = git('branch', '--show-current');
const follows = branch && git('for-each-ref', '--format=%(upstream:short)', `refs/heads/${branch}`);
const ahead = git('rev-list', '--count', `${follows || 'origin/main'}..HEAD`);
say(
  `Branch ${branch || '(none)'}, ${ahead} commits not on ${follows || 'origin/main, and it follows no other'}, ` +
    `${changed.length} files changed or new:`,
);
say(changed.slice(0, 25).join('\n'));
if (changed.length > 25) say(`… and ${changed.length - 25} more: git status`);

// (last, because there can be dozens and each takes a few calls)
const trees = git('worktree', 'list', '--porcelain')
  .split('\n\n')
  .map((entry) => /^worktree (.*)/.exec(entry)?.[1])
  .filter((path): path is string => path !== undefined && path !== root && existsSync(path));
const began = Date.now();
const open: string[] = [];
let looked = 0;
for (const path of trees) {
  if (Date.now() - began > LOOK) break;
  looked++;
  const recent = Number(git('-C', path, 'log', '-1', '--format=%ct')) * 1000 > Date.now() - DAYS * 86400000;
  if (!recent) continue;
  const files = git('-C', path, 'status', '--short', '--untracked-files=no').split('\n').filter(Boolean);
  const unmerged = Number(git('-C', path, 'rev-list', '--count', 'main..HEAD'));
  if (files.length > 0 || unmerged > 0)
    open.push(
      `- ${path.replace(`${main}/`, '')} (${git('-C', path, 'branch', '--show-current')}): ` +
        `${files.length} files changed, ${unmerged} commits not on main`,
    );
}
say(`\nOther worktrees with work of the last ${DAYS} days that isn't on main. Look before you touch the same files:`);
say(open.length > 0 ? open.join('\n') : '- none');
if (looked < trees.length)
  say(`(NOT COMPLETE: ${trees.length - looked} of ${trees.length} were not looked at. git worktree list)`);
