"""Install Phylomorph's Codex profiles and report recorded model usage."""

import argparse
import hashlib
import json
import os
import shlex
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parent if SOURCE.name == ".codex" else SOURCE.parents[1]
TEMPLATES = ROOT / "meta" / "codex"
COUNTS = (
    "input_tokens",
    "cached_input_tokens",
    "cache_write_input_tokens",
    "output_tokens",
    "reasoning_output_tokens",
    "total_tokens",
)
FIELDS = (
    "session_id", "thread_id", "turn_id", "agent_id", "agent_type", "model",
    "request_id", "attempt_number", "kind", "status",
)


def worktree_paths():
    worktrees = subprocess.check_output(
        ["git", "-C", str(ROOT), "worktree", "list", "--porcelain", "-z"], text=True
    )
    return [Path(field.removeprefix("worktree ")) for field in worktrees.split("\0") if field.startswith("worktree ")]


def main_checkout():
    return worktree_paths()[0]


def ledger_path():
    checkout = ROOT if SOURCE.name == ".codex" else main_checkout()
    return checkout / ".codex-usage.jsonl"


def install():
    main = main_checkout()
    target = main / ".codex"
    roles = sorted((TEMPLATES / "agents").glob("*.toml"))
    sources = [TEMPLATES / "config.toml", *roles]
    files = [(target / source.relative_to(TEMPLATES), source.read_bytes()) for source in sources]
    script = (TEMPLATES / "workflow.py").read_bytes()
    version = hashlib.sha256(script).hexdigest()[:12]
    recorder = target / f"phylomorph-usage-{version}.py"
    hook = {
        "description": "Record model token counts locally for Phylomorph.",
        "hooks": {"PostModelRequest": [{"hooks": [{
            "type": "command",
            "command": shlex.join(["python3", str(recorder), "record"]),
            "timeout": 5,
        }]}]},
    }
    files += [(recorder, script), (target / "hooks.json", (json.dumps(hook, indent=2) + "\n").encode())]
    if target.is_symlink() or (target / "agents").is_symlink():
        raise SystemExit("Use a project-local .codex directory and agents directory for installation.")
    conflicts = [
        str(path.relative_to(main)) for path, content in files
        if path.is_symlink() or (path.exists() and (not path.is_file() or path.read_bytes() != content))
    ]
    if conflicts:
        raise SystemExit("Merge the project templates with your existing files first: " + ", ".join(conflicts))
    for path, content in files:
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            with path.open("xb") as output:
                output.write(content)
    print(f"Installed the Phylomorph agent profiles and usage hook in {target}")
    print("Open a new Codex thread in this project and review the usage hook in /hooks or Settings > Hooks.")


def record():
    event = json.load(sys.stdin)
    if event.get("hook_event_name") != "PostModelRequest":
        return
    row = {key: event[key] for key in FIELDS if isinstance(event.get(key), (str, int))}
    row["utc"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    usage = event.get("token_usage") or {}
    row["tokens"] = {key: usage[key] for key in COUNTS if type(usage.get(key)) is int and usage[key] >= 0}
    # Append one compact record. Concurrent agents can write without replacing each other's usage.
    fd = os.open(ledger_path(), os.O_APPEND | os.O_CREAT | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as output:
        output.write(json.dumps(row, separators=(",", ":")) + "\n")


def report(session, by_agent):
    path = ledger_path()
    if not path.exists():
        print("No hook ledger yet. Reading Codex's local thread totals.\n")
        report_rollouts(session)
        return
    groups = defaultdict(Counter)
    seen = set()
    with path.open(encoding="utf-8") as source:
        for line in source:
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                if not line.endswith("\n"):
                    print("One incomplete record was skipped. Run the report again after active agents finish.", file=sys.stderr)
                    break
                raise
            if session and row.get("session_id") != session:
                continue
            if "request_id" in row and "attempt_number" in row:
                key = (row.get("session_id"), row.get("thread_id"), row["request_id"], row["attempt_number"])
                if key in seen:
                    continue
                seen.add(key)
            role = row.get("agent_type") or ("subagent" if row.get("agent_id") else "lead")
            agent = row.get("agent_id") or row.get("thread_id") or row.get("session_id", "-")
            label = (role, row.get("model", "unknown"), agent) if by_agent else (role, row.get("model", "unknown"))
            group = groups[label]
            group["attempts"] += 1
            if "total_tokens" not in row["tokens"]:
                group["missing"] += 1
            group.update(row["tokens"])
    if not groups:
        print("No recorded Codex requests match this session.")
        return
    fields = ("attempts", "missing", *COUNTS)
    heading = [
        "Role", "Model", *(["Agent/thread"] if by_agent else []), "Attempts", "Missing usage",
        "Input", "Cached input", "Cache writes", "Output", "Reasoning output", "Total",
    ]
    print("| " + " | ".join(heading) + " |")
    print("| " + " | ".join("---" for _ in heading) + " |")
    for label, counts in sorted(groups.items()):
        cells = [*label, *(f"{counts[field]:,}" for field in fields)]
        print("| " + " | ".join(cells) + " |")
    total = Counter()
    for counts in groups.values():
        total.update(counts)
    print(f"\n{total['total_tokens']:,} reported tokens across {total['attempts']:,} attempts.")


def report_rollouts(session):
    home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex")
    worktrees = {path.resolve() for path in worktree_paths()}
    rows = {}
    for path in sorted((home / "sessions").rglob("rollout-*.jsonl")):
        with path.open(encoding="utf-8") as source:
            try:
                first = json.loads(next(source))
            except (StopIteration, json.JSONDecodeError) as error:
                print(f"Skipping unreadable Codex rollout {path.name}: {error}", file=sys.stderr)
                continue
            meta = first.get("payload", {})
            if first.get("type") != "session_meta" or not meta.get("cwd"):
                continue
            cwd = Path(meta["cwd"]).resolve()
            if not any(cwd.is_relative_to(worktree) for worktree in worktrees):
                continue
            thread = meta.get("id")
            if not thread or (session and session not in (thread, meta.get("session_id"), meta.get("parent_thread_id"))):
                continue
            models = set()
            usage = None
            for line in source:
                if '"turn_context"' not in line and '"token_count"' not in line:
                    continue
                try:
                    event = json.loads(line)
                except json.JSONDecodeError:
                    print(f"Skipping an incomplete usage event in {path.name}.", file=sys.stderr)
                    continue
                payload = event.get("payload", {})
                if event.get("type") == "turn_context" and payload.get("model"):
                    models.add(payload["model"])
                if event.get("type") == "event_msg" and payload.get("type") == "token_count":
                    total = (payload.get("info") or {}).get("total_token_usage")
                    if isinstance(total, dict) and type(total.get("total_tokens")) is int:
                        usage = total
            if usage is not None:
                rows[thread] = (meta, models, usage)
    if not rows:
        print("No local Codex thread totals found for this project and session.")
        return
    print("| Thread | Role | Agent | Models in thread | Input | Cached input | Output | Total |")
    print("| --- | --- | --- | --- | --- | --- | --- | --- |")
    for thread, (meta, models, usage) in rows.items():
        labels = [thread, meta.get("agent_role") or "lead", meta.get("agent_path") or "-", ", ".join(sorted(models)) or "-"]
        counts = [usage.get(field) for field in ("input_tokens", "cached_input_tokens", "output_tokens", "total_tokens")]
        print("| " + " | ".join([*labels, *(f"{n:,}" if type(n) is int else "-" for n in counts)]) + " |")
    print("\nThese are cumulative thread snapshots. The hook ledger records individual model attempts.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("install", "record", "report"))
    parser.add_argument("--session", help="Only report this session ID")
    parser.add_argument("--by-agent", action="store_true", help="Report each agent or lead thread separately")
    parser.add_argument("--rollouts", action="store_true", help="Read local Codex thread totals instead of the hook ledger")
    args = parser.parse_args()
    if args.command == "install":
        try:
            install()
        except PermissionError as error:
            parser.exit(1, f"{error}\nInstallation needs write access to the main checkout's .codex directory.\n")
    elif args.command == "record":
        record()
    elif args.rollouts:
        report_rollouts(args.session)
    else:
        report(args.session, args.by_agent)
