import csv
import json
import math

from source import archive

z = archive()
# First arm raise. Stable low to stable high, manually chosen from sampled heights.
curves = []
arms = []
for take, start, end in [
    ("144_30", 1.0, 2.0),
    ("144_31", 1.0, 2.0),
    ("144_32", 0.67, 1.67),
]:
    f = json.loads(z.read("Phylomorph-movement/library/cmu/" + take + ".json"))[
        "frames"
    ]
    i = min(range(len(f)), key=lambda i: abs(f[i][0] - start))
    j = min(range(len(f)), key=lambda i: abs(f[i][0] - end))
    if not (j - i == 30):
        raise ValueError(
            f"{take}: expected 30 intervals for the first arm raise, found {j - i}"
        )

    def feature(p):
        return [p[w][axis] - p[w - 4][axis] for w in [15, 16] for axis in range(3)]

    arms.append((f[i][1], f[j][1]))
    curves.append([feature(p) for _, p in f[i : j + 1]])


def mix(a, b, u):
    return [x + (y - x) * u for x, y in zip(a, b)]


def delta(a, b):
    return [x - y for x, y in zip(a, b)]


def residual(c, i):
    return delta(c[i], mix(c[0], c[-1], i / 30))


def error(a, b):
    return (math.dist(a[:3], b[:3]) + math.dist(a[3:], b[3:])) / 2


def angular(pair, u):
    pred = []
    for w in [15, 16]:
        wrist = [0] * 3
        for n in [w - 2, w]:
            a, b = [delta(p[n][:3], p[n - 2][:3]) for p in pair]
            angle = math.acos(
                max(
                    -1,
                    min(
                        1,
                        sum(x * y for x, y in zip(a, b))
                        / (math.hypot(*a) * math.hypot(*b)),
                    ),
                )
            )
            if not (0.0001 < angle < math.pi - 0.0001):
                raise ValueError(
                    f"Cannot interpolate a direction pair at angle {angle} radians"
                )
            wrist = [
                t
                + (math.sin((1 - u) * angle) * x + math.sin(u * angle) * y)
                / math.sin(angle)
                for t, x, y in zip(wrist, a, b)
            ]
        pred.extend(wrist)
    return pred


with open("reach.csv", "w") as out:
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["take", "linear", "cosine", "observed residual", "arc"])
    for k, c in enumerate(curves):
        train = [v for v in curves if v is not c]
        costs = [0.0, 0.0, 0.0, 0.0]
        for i in range(1, 30):
            u = i / 30
            base = mix(c[0], c[-1], u)
            offset = mix(residual(train[0], i), residual(train[1], i), 0.5)
            for j, pred in enumerate(
                [
                    base,
                    mix(c[0], c[-1], (1 - math.cos(math.pi * u)) / 2),
                    [a + b for a, b in zip(base, offset)],
                    angular(arms[k], (1 - math.cos(math.pi * u)) / 2),
                ]
            ):
                costs[j] += error(c[i], pred) / 29
        w.writerow(["144_" + str(30 + k), *costs])
