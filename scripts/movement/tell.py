# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy==2.3.5", "scikit-learn==1.8.0"]
# ///
"""Can a classifier tell our moves from people's? For tell.ts, which gives the moves as numbers on standard input.

It is asked only about people it has not learned from. Half right is no better than a coin: it cannot tell.
"""

import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

os.environ["OMP_NUM_THREADS"] = "1"  # (many small trials side by side, one core each)

import numpy as np  # noqa: E402
from sklearn.ensemble import HistGradientBoostingClassifier  # noqa: E402
from sklearn.model_selection import GroupKFold, cross_val_predict  # noqa: E402

FOLDS = 5
CORES = int(sys.argv[1])  # (from at-once.ts)
QUICK = sys.argv[2:] == ["quick"]
# a person with fewer moves than this is learned from, and not counted: one move is right or wrong, and says little
COUNTED = 10
SHUFFLES = 8


def right(job):
    """how likely each is what it is, by a classifier that has not seen its group: past a half it was told rightly"""
    x, y, groups, folds = job
    model = HistGradientBoostingClassifier(max_iter=120, max_leaf_nodes=12, learning_rate=0.08, random_state=1)
    ours = cross_val_predict(model, x, y, groups=groups, cv=GroupKFold(folds), method="predict_proba")[:, 1]
    return np.where(y == 1, ours, 1 - ours)


def by_person(hits, people):
    """% right, every person counting the same"""
    names, many = np.unique(people, return_counts=True)
    return np.array([100 * hits[people == one].mean() for one in names[many >= COUNTED]])


def main():
    rows = json.load(sys.stdin)
    signs = list(rows[0]["theirs"]) if rows else []

    def table(some):
        return np.array([[np.nan if row[s] is None else row[s] for s in signs] for row in some], dtype=float)

    theirs = table([row["theirs"] for row in rows])
    people = np.array([row["person"] for row in rows])
    sources = np.array([row["source"] for row in rows])
    takes = np.array([row["take"] for row in rows])
    counted = int((np.unique(people, return_counts=True)[1] >= COUNTED).sum())
    if counted < FOLDS:
        raise SystemExit(f"{FOLDS} people with {COUNTED} moves or more are needed, and there are {counted}. Read more takes.")
    twice, both = np.concatenate([people, people]), np.concatenate([sources, sources])
    y = np.repeat([0, 1], len(rows))
    rng = np.random.default_rng(1)
    beside = {way: np.concatenate([theirs, table([row["made"][way] for row in rows])]) for way in rows[0]["made"]}
    first = next(iter(beside))
    kinds = list(dict.fromkeys(s.split(":")[0] for s in signs))

    def of(test):
        return [i for i, s in enumerate(signs) if test(s.split(":")[0])]

    jobs = {("way", way): (x, y, twice, FOLDS) for way, x in beside.items()}
    # (a recording trembles a little even when it is smoothed, and that is no fault of ours)
    jobs["not smooth"] = (beside[first][:, of(lambda kind: kind != "smoothness")], y, twice, FOLDS)
    for kind in kinds:
        jobs["kind", kind] = (beside[first][:, of(lambda one, kind=kind: one == kind)], y, twice, FOLDS)
    # a check of the test itself: people's moves, half of them called ours at random
    for k in range(0 if QUICK else SHUFFLES):
        jobs["check", k] = (theirs, rng.permutation(len(rows)) % 2, people, FOLDS)
    # the yardstick: how well one person is told from another, by takes that were not learned from
    for source in [] if QUICK else np.unique(sources):
        own = [p for p in np.unique(people[sources == source]) if (people == p).sum() >= 40]
        for a, one in enumerate(own):
            for other in own[a + 1 :]:
                mine, yours = np.flatnonzero(people == one), np.flatnonzero(people == other)
                n = min(len(mine), len(yours))
                some = np.concatenate([rng.choice(mine, n, replace=False), rng.choice(yours, n, replace=False)])
                if min(len(np.unique(takes[mine])), len(np.unique(takes[yours]))) >= 3:
                    jobs["pair", one, other] = (theirs[some], np.repeat([0, 1], n), takes[some], 3)
    with ProcessPoolExecutor(CORES) as pool:
        sure = dict(zip(jobs, pool.map(right, jobs.values(), chunksize=2)))
    hits = {job: each > 0.5 for job, each in sure.items()}

    print(f"told from the person's, % right ({len(rows)} moves, {counted} people counted; 50 is a coin):")
    for way in beside:
        hit = hits["way", way]
        each = by_person(hit, twice)
        low, high = np.percentile([rng.choice(each, len(each)).mean() for _ in range(2000)], [2.5, 97.5])
        parts = ((s, by_person(hit[both == s], twice[both == s])) for s in np.unique(sources))
        said = ", ".join(f"{s} {part.mean():.0f}" for s, part in parts if len(part))
        print(f"  {way:<22} {each.mean():.0f} ({low:.0f} to {high:.0f}); {said}")
    print(f"  {'ours, smoothness aside':<22} {by_person(hits['not smooth'], twice).mean():.0f}")
    pairs = [100 * hit.mean() for name, hit in hits.items() if name[0] == "pair"]
    if pairs:
        print(f"  one person from another {np.mean(pairs):.0f} ({len(pairs)} pairs)")
    # (near 100 % right says little of whether it was harder; how sure it was does)
    each = by_person(1 + np.log2(np.clip(sure["way", first], 1e-3, 1)), twice) / 100
    low, high = np.percentile([rng.choice(each, len(each)).mean() for _ in range(2000)], [2.5, 97.5])
    print(f"  how sure it is of {first}: {each.mean():.3f} ({low:.3f} to {high:.3f}; 1 is certain, 0 cannot tell)")
    if not QUICK:
        check = np.mean([by_person(hits["check", k], people).mean() for k in range(SHUFFLES)])
        print(f"  the test itself: people's moves, half called ours at random {check:.0f} (it should be 50)")
    alone = sorted(((by_person(hits["kind", kind], twice).mean(), kind) for kind in kinds), reverse=True)
    print(f"  what tells of {first}, each alone: " + ", ".join(f"{kind} {v:.0f}" for v, kind in alone))
    # which way ours are off: where the middles are furthest apart, for how much people differ
    gaps = []
    for i, s in enumerate(signs):
        a, b = theirs[:, i], beside[first][len(rows) :, i]
        if np.isfinite(a).sum() < COUNTED or np.isfinite(b).sum() < COUNTED:
            continue
        wide = np.nanpercentile(a, 75) - np.nanpercentile(a, 25)
        if wide > 1e-9:
            gaps.append(((np.nanmedian(b) - np.nanmedian(a)) / wide, s, np.nanmedian(a), np.nanmedian(b)))
    gaps.sort(key=lambda gap: -abs(gap[0]))
    for _, s, a, b in gaps[:12]:
        print(f"    {s}: theirs {a:.3g}, ours {b:.3g}")


if __name__ == "__main__":
    main()
