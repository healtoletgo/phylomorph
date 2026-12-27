# /// script
# requires-python = ">=3.12"
# dependencies = ["ezc3d==1.7.3", "numpy"]
# ///
"""C3D files, from inside a zip, as plain numbers for read.ts.

For each name on standard input, one line of JSON (name, rate, unit, labels, frames) and then its numbers as
little-endian float32 on standard output: frames x labels x 3. A marker is its place; a segment is four labels, its
origin and the tips of its three axes, one unit long. What was not seen is NaN.
"""

import json
import re
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

import ezc3d
import numpy as np


def opened(path):
    try:
        return ezc3d.c3d(str(path))
    except RuntimeError as error:
        # (Visual3D writes a group for segments even where there are none, with nothing in it, and ezc3d refuses the file for
        # that: the empty group is given a name that says nothing to it)
        if "DATA_START is not present in ROTATION" not in str(error):
            raise
        # (a group is the length of its name, its number below nought, and its name)
        data, groups = re.subn(rb"(\x08[\x80-\xff])ROTATION", rb"\1NOTHING_", path.read_bytes())
        if groups != 1:
            raise
        path.write_bytes(data)
        return ezc3d.c3d(str(path))


def read(path):
    c = opened(path)
    point = c["parameters"]["POINT"]
    labels, parts = [], []
    marks = c["data"]["points"]
    if marks.shape[1]:
        names = [n for k, v in sorted(point.items()) if k.startswith("LABELS") for n in v["value"]]
        labels += names[: marks.shape[1]]
        parts.append(np.transpose(marks[:3], (2, 1, 0)))
    if "ROTATION" in c["parameters"] and c["data"]["rotations"].shape[2]:
        turns = c["data"]["rotations"]
        for i, name in enumerate(c["parameters"]["ROTATION"]["LABELS"]["value"]):
            at = turns[:3, 3, i, :].T
            ways = [turns[:3, k, i, :].T for k in range(3)]
            labels += [f"{name}.{end}" for end in ("o", "x", "y", "z")]
            parts.append(np.stack([at, *(at + way for way in ways)], axis=1))
    if not parts:
        raise ValueError("it has neither markers nor segments")
    data = np.concatenate(parts, axis=1).astype("<f4")
    if data.shape[1] != len(labels):
        raise ValueError(f"it names {len(labels)} places and has {data.shape[1]}")
    unit = (point["UNITS"]["value"] or ["mm"])[0]
    return float(point["RATE"]["value"][0]), unit, labels, data


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Supply the zip, and the names of files in it on standard input.")
    out = sys.stdout.buffer
    with ZipFile(sys.argv[1]) as z, tempfile.TemporaryDirectory() as folder:
        for line in sys.stdin:
            name = line.rstrip("\n")
            path = Path(folder) / "one.c3d"
            path.write_bytes(z.read(name))
            try:
                rate, unit, labels, data = read(path)
            except Exception as error:  # said with its file, and the rest go on: read.ts fails the command
                head = {"name": name, "error": f"{type(error).__name__}: {error}"}
                out.write(json.dumps(head).encode() + b"\n")
                continue
            head = {"name": name, "rate": rate, "unit": unit, "labels": labels, "frames": len(data)}
            out.write(json.dumps(head).encode() + b"\n" + data.tobytes())


main()
