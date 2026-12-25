# Codex agents for Phylomorph

Codex and Claude Code are given the same instructions, skills and reviewers. There is one copy of each text, and links
from where Codex looks:

| What | The one copy | Where Codex finds it |
|---|---|---|
| Shawn's own rules, for every project | `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md`, a link |
| This project's instructions | `AGENTS.md` | the same file; `CLAUDE.md` includes it |
| Shawn's own skills | `~/.claude/skills/` | `~/.agents/skills/`, a link for each |
| This project's skills | `.claude/skills/` | `.agents/skills`, a link |
| Orin, Riven and Lyra | `~/.claude/agents/*.md` | `~/.codex/agents/*.toml`, which say to read them |
| Builder, runner and critic | `~/.claude/agents/*.md` | `meta/codex/agents/*.toml`, which say to read them and add the model |
| Designer and reviewer, which only Codex has | `meta/codex/agents/` | `.codex/agents`, a link |
| Where the work stands | `meta/now.md`, with `npm run now` | the same |

`npm run agents` asks Codex what it is given and says what is missing. `npm run agents -- --link` makes the links on a new
machine. The full check runs it too.

## Which model takes which role

Orin, Riven and Lyra use the lead's model. The others are set in their own files here.

| Role | Model | Effort | For |
|---|---|---|---|
| builder | GPT-6.2 Sol | medium | a scoped change, from a brief |
| runner | GPT-6 Luna | high | bounded mechanical work |
| critic | GPT-6.1 Terra | medium | pictures |
| designer, reviewer | GPT-6.3 Astra | high | decisions about structure, and reviews that matter |

When a named role is not available, use the built-in helper with the same model and effort. A fix takes about six tool
calls and 40 words back, a prototype about 15 and 80. Ask for what was found so far when the limit is reached.

## Record usage (optional)

`python3 meta/codex/workflow.py install`, from a terminal in the main checkout, adds a hook that counts tokens. Codex skips
it until Shawn trusts it: `/hooks` in the CLI, or **Settings > Hooks** in the app.

## Read actual usage

The hook uses the installed recorder in the main checkout. Builders on older
branches can write usage without running scripts from their worktrees. Each model
attempt appends a row to the gitignored `.codex-usage.jsonl`. Rows contain
the model, role and request identifiers, status, and token counts reported by
Codex. Prompt text, replies, tool output, and error messages stay out of it.

- `python3 meta/codex/workflow.py report` totals the recorded usage by role and model.
- `python3 meta/codex/workflow.py report --by-agent` breaks out individual agents and lead threads.
- `python3 meta/codex/workflow.py report --rollouts` shows cumulative totals from
  Codex's local thread records, including each recorded agent's role and model.
  This is the default until the hook has written its first row. It reads usage
  events only for this repository's current checkouts.
- Add `--session SESSION_ID` to narrow a report to one session and its agents.

Cached input and reasoning output are breakdowns. Use the reported **Total**
column for the count and **Missing usage** to spot attempts with no reported
total. Hooks can record the requests their client exposes after setup. The local
rollout format can vary between Codex versions, and the report keeps its cumulative
counts separate from the hook totals. `meta/tokens.md` holds human-readable task
summaries and the older Claude ledger.

See the [Codex agent configuration docs](https://learn.chatgpt.com/docs/agent-configuration/subagents)
and [hook docs](https://learn.chatgpt.com/docs/hooks#premodelrequest-and-postmodelrequest).
