"""Moves made between two poses by NVIDIA's Kimodo, on this computer: kimodo.ts gives it the poses and reads what it makes.

    kimodo.py FOLDER < request.json > made.json
    kimodo.py FOLDER OUT < requests.json

The second makes many, a few at a time, and puts what it made for each in OUT, under its id. It leaves out those that are there, so that
it goes on from where it was stopped.

FOLDER has `src` (Kimodo's own code), and `weights`. Nothing is asked of the network, and no words are given to the model: its text
encoder is another model, and an empty prompt is a row of noughts to it (kimodo_model.py, `_generate`).
"""
import json
import os
import sys
import time

os.environ["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"  # (one step of laying out what is asked has no graphics version)
os.environ["HF_HUB_OFFLINE"] = "1"
folder = os.path.abspath(sys.argv[1])
sys.path.insert(0, os.path.join(folder, "src"))
os.environ["CHECKPOINT_DIR"] = os.path.join(folder, "weights")
# (what Kimodo prints is for a person; only the answer goes to stdout)
answer, sys.stdout = sys.stdout, sys.stderr

import torch  # noqa: E402
from kimodo.constraints import FullBodyConstraintSet  # noqa: E402
from kimodo.model.load_model import load_model  # noqa: E402

MODEL = "Kimodo-SOMA-RP-v1.2"
STEPS = 100
AT_ONCE = 6  # of many
HOLD = 2  # frames at each end that are the pose, so that it begins and ends still


class NoWords(torch.nn.Module):
    def forward(self, texts):
        if any(text.strip() for text in texts):
            raise ValueError("Only an empty prompt can be given, as the text encoder is not here.")
        return torch.zeros(len(texts), 1, 4096), [0] * len(texts)


asked = json.load(sys.stdin)
device = "mps" if torch.backends.mps.is_available() else "cpu"
print(f"kimodo: on {device}", file=sys.stderr)
model, name = load_model(MODEL, device="cpu", text_encoder=NoWords(), return_resolved_name=True)
if name != MODEL.lower():
    raise RuntimeError(f"{MODEL} was asked for, and {name} was loaded.")
for module in model.modules():
    for key, buffer in list(module._buffers.items()):
        if buffer is not None and buffer.dtype == torch.float64:  # (the graphics chip has no 64-bit numbers)
            module._buffers[key] = buffer.float()
model.to(device)
model.device = device



def ask_of(one):
    """its first pose and its last, which are where joints are: it is told nothing of how they turn"""
    frames = one["frames"]
    ends = torch.tensor([one["start"]] * HOLD + [one["end"]] * HOLD, device=device, dtype=torch.float32)
    at = torch.tensor([*range(HOLD), *range(frames - HOLD, frames)], device=device)
    turns = torch.eye(3, device=device).expand(len(at), ends.shape[1], 3, 3)
    return FullBodyConstraintSet(model.skeleton, at, ends, turns)


def many(folder_out):
    jobs = [one for one in asked["jobs"] if not os.path.exists(os.path.join(folder_out, one["id"] + ".json"))]
    each = [(one, seed) for one in jobs for seed in one["seeds"]]
    kept = {}
    for start in range(0, len(each), AT_ONCE):
        began = time.time()
        some = each[start : start + AT_ONCE]
        torch.manual_seed(1000 + start)  # (they are drawn together, so a seed only tells those of one id apart)
        out = model(
            [""] * len(some),
            [one["frames"] for one, _ in some],
            STEPS,
            constraint_lst=[[ask_of(one)] for one, _ in some],
            cfg_weight=[0.0, 2.0],
            progress_bar=lambda x: x,
            return_numpy=True,
        )
        for k, (one, seed) in enumerate(some):
            n = one["frames"]
            joints, rotations = out["posed_joints"][k][:n], out["global_rot_mats"][k][:n]
            if joints.shape != (n, 77, 3) or not (abs(joints).max() < 100):
                raise RuntimeError(f"Kimodo made numbers that are no body's for {one['id']}, {joints.shape}.")
            got = kept.setdefault(one["id"], [])
            got.append({"seed": seed, "joints": joints.round(5).tolist(), "turns": rotations.round(5).tolist()})
            if len(got) == len(one["seeds"]):
                path = os.path.join(folder_out, one["id"] + ".json")
                with open(path + ".part", "w") as file:
                    json.dump(got, file)
                os.rename(path + ".part", path)
                del kept[one["id"]]
        print(f"kimodo: {start + len(some)} of {len(each)}, {time.time() - began:.0f} s", file=sys.stderr, flush=True)


if len(sys.argv) > 2:
    many(sys.argv[2])
    sys.exit()

frames = asked["frames"]
ask = ask_of(asked)
made = []
for seed in asked["seeds"]:
    torch.manual_seed(seed)
    out = model(
        "", frames, STEPS, constraint_lst=[ask], cfg_weight=[0.0, 2.0], progress_bar=lambda x: x, return_numpy=True
    )
    joints, rotations = (out[key].reshape(frames, 77, *shape) for key, shape in (("posed_joints", (3,)), ("global_rot_mats", (3, 3))))
    if not (abs(joints).max() < 100):
        raise RuntimeError(f"Kimodo made numbers that are no body's, with seed {seed}.")
    made.append({"seed": seed, "joints": joints.round(5).tolist(), "turns": rotations.round(5).tolist()})
json.dump(made, answer)
