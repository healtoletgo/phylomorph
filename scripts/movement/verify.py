import hashlib
import json
import math
import sys
from pathlib import Path

from source import archive, inv, mul


def frame(line):
    v = list(map(float, line.split()))
    if len(v) != 3 + 3 * len(bones) or not all(math.isfinite(t) for t in v):
        raise ValueError("Wrong channel count or nonfinite frame")
    p = {None: v[:3]}
    q = {None: [0, 0, 0, 1]}
    for i, (n, parent) in enumerate(bones):
        a = mul(mul(q[parent], offset[n] + [0]), inv(q[parent]))
        p[n] = [x + y for x, y in zip(p[parent], a)]
        r = q[parent]
        for axis in range(3):
            t = math.radians(v[3 + 3 * i + axis]) / 2
            turn = [0, 0, 0, math.cos(t)]
            turn[2 - axis] = math.sin(t)
            r = mul(r, turn)
        q[n] = r
    return p


z = archive()
j = json.loads(z.read("Phylomorph-movement/library/cmu/144_30.json"))
if len(sys.argv) != 3:
    raise SystemExit("Supply the ZIP then the path to 144_30.bvh")
b = Path(sys.argv[2]).read_bytes()
if hashlib.sha256(b).hexdigest() != j["sha256"]:
    raise ValueError(
        f"{sys.argv[2]}: expected 144_30.bvh matching the source digest in the study ZIP"
    )
head, motion = b.decode().split("MOTION")
bones = []
stack = [None]
offset = {}
for line in head.splitlines():
    a = line.split()
    if not a:
        continue
    if a[0] in ["ROOT", "JOINT"]:
        n = a[1]
        bones.append((n, stack[-1]))
    elif a[0] == "End":
        n = "end"
    elif a[0] == "{":
        stack.append(n)
    elif a[0] == "}":
        stack.pop()
    elif a[0] == "OFFSET":
        offset[n] = list(map(float, a[1:]))
    elif a[0] == "CHANNELS" and a[2:] != (
        ["Xposition", "Yposition", "Zposition"] if len(bones) == 1 else []
    ) + ["Zrotation", "Yrotation", "Xrotation"]:
        raise ValueError(line)
a, t, *lines = motion.strip().splitlines()
if int(a.split()[-1]) != len(lines):
    raise ValueError(a)
dt = float(t.split()[-1])
mapping = {
    slot + i: s + n
    for slot, n in zip(
        [11, 13, 15, 23, 25, 27, 31],
        ["Arm", "ForeArm", "Hand", "UpLeg", "Leg", "Foot", "ToeBase"],
    )
    for i, s in enumerate(["Left", "Right"])
}
first = frame(lines[1])
unit = math.dist(first["LeftLeg"], first["LeftFoot"])
errors = []
for t, points in j["frames"]:
    p = frame(lines[1 + round(t / dt)])
    for slot, n in mapping.items():
        x, y, z = p[n]
        errors.append(math.dist([x / unit, -z / unit, y / unit], points[slot][:3]))
print(
    "joints",
    len(bones),
    "rows",
    len(lines),
    "comparisons",
    len(errors),
    "worst error in shin lengths",
    max(errors),
)
if max(errors) > 0.00001:
    raise ValueError("Check basis, time or hierarchy")
