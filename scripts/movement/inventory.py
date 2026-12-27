import collections
import csv
import itertools
import json
import math
import struct
from pathlib import Path

from source import archive, yoga

z = archive()


def read(n):
    return z.read("Phylomorph-movement/" + n).decode()


def oy(n):
    return yoga(z, n)


catalog = oy("catalog")
reg = set(oy("rig-bones"))
print("source rig", len(reg))


def write(name, rows):
    with open(name + ".csv", "x", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def group(k):
    return k.split(".")[0].split("-")[0].rstrip("0123456789")


rows = []
names = collections.defaultdict(set)
for item in catalog:
    n = item["id"]
    j = oy("poses/" + n)
    q = j["bones"]
    c = j["floor"]["contacts"]
    if not (
        j["pose"] == n
        and j["format"] == "yoga-pose/1"
        and j["rig"] == "makehuman-default"
    ):
        raise ValueError(
            f"{n}: expected yoga-pose/1 for the matching MakeHuman default pose"
        )
    for s in [n, item["name"], item.get("sanskrit", ""), *item.get("altNames", [])]:
        if s:
            names[s.casefold().strip()].add(n)
    props = " ".join(p["type"] for p in j.get("props", []))
    types = {group(k) for k in c}
    support = (
        "prop"
        if props
        else "none"
        if not c
        else "feet only"
        if types <= {"toe", "foot"}
        else "hands only"
        if types <= {"finger", "hand"}
        else "hands and feet"
        if types <= {"toe", "foot", "finger", "hand"}
        else "other"
    )
    if not (all(len(a) == 4 and all(math.isfinite(u) for u in a) for a in q.values())):
        raise ValueError(f"{n}: expected finite four-component rotations")
    rows.append(
        {
            "id": n,
            "name": item["name"],
            "sanskrit": item.get("sanskrit", ""),
            "category": item["category"],
            "geometry": props,
            "contacts": " ".join(c),
            "screen": support,
            "bones": len(q),
            "unknown": " ".join(sorted(set(q) - reg)),
            "axes": len(j.get("restAxes", {})),
            "max_norm_error": max(abs(math.hypot(*a) - 1) for a in q.values()),
            "root_z": j["root"]["head"][2],
        }
    )
write("poses", rows)
for k in ["screen", "bones", "axes", "unknown", "geometry"]:
    print(k, collections.Counter(row[k] for row in rows).most_common(12))
print("max error", max(row["max_norm_error"] for row in rows))
print("ambiguous", [(s, ns) for s, ns in names.items() if len(ns) > 1][:6])
print([u["id"] for u in rows if u["screen"] == "feet only"][:65])
for o in oy("characters/index"):
    b = z.read("Phylomorph-movement/library/open-yoga/characters/" + o["file"])
    if not (b[:4] == b"glTF"):
        raise ValueError(f"{o['file']}: expected a binary glTF file")
    g = json.loads(b[20 : 20 + struct.unpack_from("<I", b, 12)[0]])
    joints = {g["nodes"][i]["name"] for i in g["skins"][0]["joints"]}
    print(o["id"], len(joints), len(joints & reg))
takes = []
for n in sorted(z.namelist()):
    if "/cmu/" in n and n.endswith(".json") and "index" not in n:
        j = json.loads(z.read(n))
        f = j["frames"]
        if not all(a[0] < b[0] for a, b in itertools.pairwise(f)):
            raise ValueError(f"{n}: timestamps must increase")
        if not (
            all(len(p) == 33 and sum(t is not None for t in p) == 14 for _, p in f)
        ):
            raise ValueError(f"{n}: expected 14 populated joints in 33 slots per frame")
        takes.append(
            {
                "take": Path(n).stem,
                "frames": len(f),
                "seconds": f[-1][0] - f[0][0],
                "source": j["source"],
                "source_sha256": j["sha256"],
            }
        )
write("takes", takes)
print("frames", sum(t["frames"] for t in takes))
print(
    "video",
    collections.Counter(
        i["rights"] for i in csv.DictReader(read("research/videos.csv").splitlines())
    ),
)
