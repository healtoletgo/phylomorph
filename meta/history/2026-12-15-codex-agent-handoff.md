# Codex handoff for Phylomorph — 2026-12-15

Shawn paused Codex setup before installing the local profiles or trusting the
usage hook. He is switching back to Claude for now. Resume with activation and
verification when he returns to Codex.

## Where it stands

- `aec7707` is pushed to `main`. `AGENTS.md` describes delegation, short briefs,
  and budgets. `meta/codex/` contains the profiles, installer, and usage report.
  The profiles use Sol for builders, Luna for routine runs, Terra for visual
  reviews, and Astra for designers and reviewers. The lead handles small fixes.
- A Sol builder and Astra reviewer ran in this project. The usage report found
  measured totals for both in the local rollout files. A temporary checkout test
  verified installation, worktree logging, and preservation of existing settings.
- This session was denied write access to `.codex/`. The automatic hook has not
  been installed or trusted here. Local rollout reporting works in the meantime.

## Finish activation next time

1. Check whether `.codex/hooks.json` and `.codex/agents/` already exist. If the
   profiles are still pending, run `python3 meta/codex/workflow.py install` from a
   regular terminal in the project. If the installer reports a conflicting file,
   merge the existing settings with the project templates.
2. Start a new Codex thread in Phylomorph. In the CLI, open `/hooks`. In the
   desktop app, use **Review hooks** or **Settings > Hooks**. Shawn needs to review
   and trust Phylomorph's `PostModelRequest` hook.
3. After a short turn, run `python3 meta/codex/workflow.py report --by-agent`.
   Confirm that `.codex-usage.jsonl` now has records and that the report uses
   per-request usage. If a routine task calls for delegation, verify the named
   profile and its measured usage on that task.

Setup details are in [the Codex workflow guide](../codex/README.md).

## Landfall context

`f041639` fixed the snow going flat when zooming in. `9272301` put ground and
rocks on one shading function. The quick check passed. Grass and water shading
are later steps, and iPhone performance on the shared shader is still open.
Report a successful push and let Shawn check Pages on his own schedule.
