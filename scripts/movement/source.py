"""Exact study inputs. No network access or paths into a user's home folder."""

import json
import sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile


def archive():
    if len(sys.argv) < 2:
        raise SystemExit(
            "Supply the path to Phylomorph-agent-handoff.zip (27 December 2026)."
        )
    path = Path(sys.argv[1])
    expected = "0b39b02947dd2ac7974fec55f14d28268c43422168385dd2e74df93725d1f071"
    with path.open("rb") as f:
        digest = sha256()
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(chunk)
    if digest.hexdigest() != expected:
        raise ValueError(
            f"{path}: expected the original movement study ZIP ({expected}), found {digest.hexdigest()}"
        )
    return ZipFile(path)


def yoga(z, name):
    return json.loads(z.read(f"Phylomorph-movement/library/open-yoga/{name}.json"))


def mul(a, b):
    x, y, z, w = a
    i, j, k, l = b
    return [
        w * i + x * l + y * k - z * j,
        w * j + y * l + z * i - x * k,
        w * k + z * l + x * j - y * i,
        w * l - x * i - y * j - z * k,
    ]


def inv(q):
    return [-q[0], -q[1], -q[2], q[3]]
