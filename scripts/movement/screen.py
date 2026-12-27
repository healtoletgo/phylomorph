import json
import math
import subprocess
from pathlib import Path

from source import archive, inv, mul, yoga

bundle = archive()
r = json.loads(
    subprocess.check_output(
        [
            "node",
            "--input-type=module",
            "-e",
            "import {body} from './rig.mjs'; process.stdout.write(JSON.stringify(body.h))",
        ],
        cwd=Path(__file__).resolve().parent,
    )
)


def transfer(name):
    j = yoga(bundle, "poses/" + name)
    if name in r["poses"]:
        raise ValueError(f"Already in body: {name}")
    g = []
    local = []
    for i, n in enumerate(r["bones"]):
        p = r["parents"][i]
        parent = g[p] if p >= 0 else [0, 0, 0, 1]
        if n in j["bones"]:
            w, x, y, z = j["bones"][n]
            q = [x, z, -y, w]
            if p < 0:
                angle = math.atan2(q[1], w)
                yaw = [0, -math.sin(angle), 0, math.cos(angle)]
            world = mul(yaw, q)
        else:
            world = parent
        g.append(world)
        local.append(mul(inv(parent), world))
    return [0, j["root"]["head"][2], 0], [
        round(t * 32767) for i in r["moving"] for t in local[i]
    ]


ids = [
    "chair",
    "mountain",
    "goddess",
    "warrior-i",
    "warrior-ii",
    "standing-back-bend",
    "standing-side-bend",
    "upward-salute",
    "reverse-warrior",
    "revolved-chair",
    "high-lunge",
    "tadasana-namaskar",
    "standing-hinge",
    "garland",
    "bound-side-angle",
]
print(json.dumps({k: transfer(k) for k in ids}))
