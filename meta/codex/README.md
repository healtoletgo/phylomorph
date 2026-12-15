# Codex agents for Phylomorph

`AGENTS.md` tells the lead when to delegate. The profiles here set the models,
effort, and responsibilities for builders, runners, critics, designers, and
reviewers. The project default for other subagents is Sol at medium effort. The
lead can use the model selected in the app or CLI.

## Set up this checkout

Run `python3 meta/codex/workflow.py install` from a macOS or Linux terminal with
write access to the main checkout's `.codex` directory. It copies the project
settings and roles there and generates the hook definition for a versioned copy
of the recorder. Existing files with different contents require a manual merge.
The tracked sources stay here so a new checkout can install them again.

Open a new Codex thread in this project. In the CLI, open `/hooks` and review and
trust the `PostModelRequest` hook. In the desktop app, use **Review hooks** in
the composer or **Settings > Hooks**. The role briefs also work through the
built-in agents and explicit model settings when custom profiles are unavailable.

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
