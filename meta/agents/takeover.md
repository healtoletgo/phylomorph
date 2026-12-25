# Can a newcomer take over?

Run this whenever `AGENTS.md`, `meta/now.md` or the skills change in more than wording. It opens Codex with nothing but
what it is given at the start, read-only. It uses Shawn's Codex allowance, about two minutes of it, and sends OpenAI what
Codex reads here.

```
codex exec -s read-only -o /abs/answer.md - < meta/agents/takeover.txt
```

Judge the answer against what you know to be true. A wrong answer, or a right one that took digging, is a fault in what it
was given: mend that, not the quiz.

## Results

| Date | Before or after | What happened |
|---|---|---|
| 2026-12-25 | Before the instructions were shared | Every answer right, but from “forensic work”: Shawn's last request and the files another agent had taken were found inside a 186 MB Claude log. Stale Landfall directions contradicted the rest. The global rules and our skills weren't given to it at all. |
| 2026-12-25 | After, first try | The rules, skills and every helper were there from the start: how to commit and how errors are treated took no commands at all. But `npm run now` took minutes in Codex's sandbox, where Apple's stand-in for `git` takes 2 s a call; the note named no task under way; and two rules about checks disagreed. All three were mended the same day, and `npm run now` takes 2.6 s there. |

## What others do, and what was taken from it

Looked up on 2026-12-25.

| What was found | What was done here |
|---|---|
| Nearly everyone who runs two agents in one repository ends with [one instruction file](https://dev.to/thedevtimeline/two-agent-clis-one-repo-sharing-context-between-claude-code-and-codex-without-stepping-on-each-1k13): two copies drift within a week. | `AGENTS.md` is the one copy, and `CLAUDE.md` includes it. An include, not a link, because Claude Code won't edit through a link. |
| One careful setup keeps [paired copies and audits them](https://stafforini.com/notes/how-i-keep-claude-code-and-codex-in-sync/), and checks that the links are really in use. | No pairs. The check was taken: `npm run agents` asks Codex what it is given. |
| Codex reads [at most 32 KB of instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md), the person's own included, and [follows links to skills](https://learn.chatgpt.com/docs/build-skills). | About 20 KB used. The skills are links. |
| [A handoff works](https://github.com/adrrr/persistent-handoff) when it is always one file, short, read at every start, rewritten at milestones and cleared of what is settled. | `meta/now.md`, with those rules. |
| An agent that hits its limit writes nothing, so [some tools rebuild the handoff](https://github.com/mkarvan/handoff) from the session's log. | `npm run now` reads the logs and git each time. It writes no file: this repository is public. |
| Two agents in one folder overwrite each other. | A worktree each, and “At work” in the note. Claude reaches Codex with `codex queue`, tried the same day: it was read and answered. |
| [A study of such files](https://arxiv.org/abs/2602.11988) found that agents follow the instructions in them, but that overviews of a repository don't help them succeed, and cost over 20% more. | The rules stay; the long map of frozen code moved to `meta/map.md`, read only when needed. |
| Codex runs a hook at the start of a session only after the person has [approved that exact hook](https://learn.chatgpt.com/docs/hooks). | No hook. `AGENTS.md`, which is always given, says to run `npm run now` first. |
