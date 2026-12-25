// Whether every agent that opens this project is really given the same instructions, skills and roles.
//   npm run agents [-- --link]
// There is one copy of each text, kept where Claude Code reads it, and links from where Codex looks. --link makes the
// links that are missing on this machine; it never replaces a file that is there. Then Codex itself is asked what it
// would be given here (codex debug prompt-input: no model is called), since a link that looks right may not be followed
// and a long file may be cut short. Prints what is wrong and what to do; exits 1 if anything is.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
const home = homedir();
const args = process.argv.slice(2);
if (args.length > 1 || (args[0] !== undefined && args[0] !== '--link')) {
  process.stderr.write(
    `agents: cannot read "${args.join(' ')}". Write instead: npm run agents, or npm run agents -- --link\n`,
  );
  process.exit(1);
}
const wrong: string[] = [];
const text = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');

// ---- one copy, and links to it
const RULES = join(home, '.claude/CLAUDE.md');
const skills = readdirSync(join(home, '.claude/skills')).filter((name) =>
  existsSync(join(home, '.claude/skills', name, 'SKILL.md')),
);
const links: [from: string, to: string][] = [
  [join(home, '.codex/AGENTS.md'), RULES],
  ...skills.map((name): [string, string] => [join(home, '.agents/skills', name), join(home, '.claude/skills', name)]),
];
for (const [from, to] of links) {
  const there = lstatSync(from, { throwIfNoEntry: false });
  if (!there && args[0] === '--link') {
    mkdirSync(dirname(from), { recursive: true });
    symlinkSync(to, from);
    process.stdout.write(`linked ${from} to ${to}\n`);
  } else if (!there) wrong.push(`${from} is missing. Run npm run agents -- --link`);
  else if (!existsSync(from) || realpathSync(from) !== realpathSync(to))
    wrong.push(
      `${from} is not a link to ${to}, so the two will drift. Look at what it holds, move it away, then --link`,
    );
}
for (const [folder, names] of [
  [join(home, '.codex/agents'), ['orin', 'riven', 'lyra']],
  [join(root, '.codex/agents'), ['builder', 'runner', 'critic']],
] as const)
  for (const name of names) {
    const file = join(folder, `${name}.toml`);
    if (text(join(home, `.claude/agents/${name}.md`)) === '')
      wrong.push(`~/.claude/agents/${name}.md is missing or empty`);
    if (!text(file).includes(`~/.claude/agents/${name}.md`)) wrong.push(`${file} does not point at ${name}.md`);
  }

// ---- this project's own
const own = text(join(root, 'AGENTS.md'));
if (!text(join(root, 'CLAUDE.md')).startsWith('@AGENTS.md\n'))
  wrong.push('CLAUDE.md must begin with the line @AGENTS.md');
const words = text(join(root, 'meta/now.md')).split(/\s+/).filter(Boolean).length;
if (words === 0) wrong.push('meta/now.md is missing or empty: whoever comes next has no note');
if (words > 700) wrong.push(`meta/now.md has ${words} words. Take out what is settled: 700 at most`);

// ---- what Codex is given
const asked = spawnSync('codex', ['debug', 'prompt-input', 'hello'], { cwd: root, encoding: 'utf8' });
if (asked.error) wrong.push(`Codex could not be asked what it sees: ${asked.error.message}`);
else if (asked.status !== 0)
  wrong.push(`Codex could not say what it sees (exit ${asked.status}): ${asked.stderr.trim()}`);
else {
  const given = (JSON.parse(asked.stdout) as { content?: { text?: string }[] }[])
    .flatMap((message) => message.content ?? [])
    .map((part) => part.text ?? '')
    .join('\n');
  for (const [name, whole] of [
    ["Shawn's own rules (~/.claude/CLAUDE.md)", text(RULES)],
    ['AGENTS.md', own],
  ] as const)
    if (whole === '' || !given.includes(whole.trim())) wrong.push(`Codex is not given the whole of ${name}`);
  const here = readdirSync(join(root, '.claude/skills'));
  for (const name of [...skills, ...here])
    if (!given.includes(`- ${name}: `)) wrong.push(`Codex does not list the skill ${name}`);
  const size = Buffer.byteLength(text(RULES)) + Buffer.byteLength(own);
  process.stdout.write(
    `Codex is given ${(size / 1024).toFixed(1)} of 32 KB of instructions, ` +
      `and ${skills.length + here.length} of our skills\n`,
  );
}

for (const one of wrong) process.stderr.write(`agents: ${one}\n`);
if (wrong.length > 0) process.exit(1);
process.stdout.write('Codex is given what Claude Code reads: the same instructions, skills, reviewers and helpers\n');
