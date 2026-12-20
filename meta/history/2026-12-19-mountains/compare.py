#!/usr/bin/env python3
"""Compare the 20 Build 5 owner maps and the available matched colors."""
import argparse
import base64
from functools import lru_cache
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

KINDS = {"skyline": 0, "shore": 2}
OWNERS = ("sky", "terrain", "sea")
PAIRS = ("log_vs_reference", "physical_vs_log", "physical_vs_reference")
LEVELS = np.arange(256) / 255.0
LINEAR_RGB = np.where(LEVELS <= 0.04045, LEVELS / 12.92, ((LEVELS + 0.055) / 1.055) ** 2.4)


def read_bytes(encoded, shape):
    return np.frombuffer(base64.b64decode(encoded, validate=True), np.uint8).reshape(shape)


def read_mask(path, colors):
    rgb = np.asarray(Image.open(path).convert("RGB"))
    owner = np.full(rgb.shape[:2], 255, dtype=np.uint8)
    for index, name in enumerate(OWNERS):
        owner[np.all(rgb == colors[name], axis=2)] = index
    if np.any(owner == 255):
        raise ValueError(f"Unexpected owner color in {path}")
    return owner


def crossings(owner, background, direction):
    before, after = (background, 1) if direction == 1 else (1, background)
    return (owner[:-1] == before) & (owner[1:] == after)


def match_column(reference, candidate, radius):
    """Find the most ordered pairs, then minimize displacement among ties."""
    @lru_cache(maxsize=None)
    def align(i, j):
        if i == len(reference) or j == len(candidate):
            return (0, 0, ())
        options = [align(i + 1, j), align(i, j + 1)]
        distance = abs(candidate[j] - reference[i])
        if distance <= radius:
            count, cost, pairs = align(i + 1, j + 1)
            options.append((count + 1, cost + distance, ((i, j),) + pairs))
        return min(options, key=lambda answer: (-answer[0], answer[1]))

    return align(0, 0)[2]


def edge_offsets(reference, candidate, background, radius):
    offsets, missing, extra = [], [], []
    for direction in (1, -1):
        edges_ref = crossings(reference, background, direction)
        edges_out = crossings(candidate, background, direction)
        for x in range(reference.shape[1]):
            rows_ref = np.flatnonzero(edges_ref[:, x]).tolist()
            rows_out = np.flatnonzero(edges_out[:, x]).tolist()
            if len(rows_ref) == len(rows_out) == 1 and abs(rows_ref[0] - rows_out[0]) <= radius:
                pairs = ((0, 0),)
            elif rows_ref and rows_out:
                pairs = match_column(rows_ref, rows_out, radius)
            else:
                pairs = ()
            matched_ref, matched_out = set(), set()
            for i, j in pairs:
                y_ref, y_out = rows_ref[i] + 1, rows_out[j] + 1
                offsets.append((direction * (y_ref - y_out), x, y_ref, y_out))
                matched_ref.add(i)
                matched_out.add(j)
            missing.extend((x, y + 1) for i, y in enumerate(rows_ref) if i not in matched_ref)
            extra.extend((x, y + 1) for j, y in enumerate(rows_out) if j not in matched_out)
    return offsets, missing, extra


def edge_summary(offsets, missing, extra):
    signed = np.array([item[0] for item in offsets])
    worst = max(offsets, key=lambda item: abs(item[0]), default=None)
    return {
        "matched": len(offsets),
        "missing_reference": len(missing),
        "extra_candidate": len(extra),
        "unmatched_total": len(missing) + len(extra),
        "mean_signed_px": float(signed.mean()) if signed.size else None,
        "median_signed_px": float(np.median(signed)) if signed.size else None,
        "p95_abs_px": float(np.percentile(abs(signed), 95, method="higher")) if signed.size else None,
        "worst_matched": (
            dict(zip(("signed_px", "x", "reference_y", "candidate_y", "fixture"), worst))
            if worst is not None else None
        ),
        "first_missing_xy": missing[0] if missing else None,
        "first_extra_xy": extra[0] if extra else None,
    }


def color_error(reference, candidate, owner_ref, owner_out):
    same_owner = owner_ref == owner_out
    diff = abs(LINEAR_RGB[reference] - LINEAR_RGB[candidate])
    return {
        name: diff[same_owner if index == 3 else same_owner & (owner_ref == index)]
        for index, name in enumerate((*OWNERS, "all"))
    }


def color_summary(samples):
    return {
        name: {
            "pixels": len(errors),
            "mean_abs_rgb_linear": errors.mean(axis=0).tolist() if errors.size else None,
            "p95_abs_channel_linear": float(np.percentile(errors, 95)) if errors.size else None,
        }
        for name, errors in samples.items()
    }


def add_montage_tile(sheet, index, name, reference, candidate, owners, mismatch):
    palette = np.array([[0, 0, 0], [185, 105, 60], [65, 125, 215]], dtype=np.uint8)
    classes = palette[owners]
    classes[mismatch] = [255, 0, 220]
    x, y = (index % 4) * 360, (index // 4) * 94
    ImageDraw.Draw(sheet).text((x + 2, y + 1), name, fill="white")
    for column, picture in enumerate((reference, candidate, classes)):
        thumb = Image.fromarray(picture).resize((120, 75), Image.Resampling.BILINEAR)
        sheet.paste(thumb, (x + column * 120, y + 16))


def compare(args):
    data = json.loads((args.reference / "reference.json").read_text())
    frames = json.loads(args.views.read_text())
    if len(data["fixtures"]) != 20 or len(frames) != 20:
        raise ValueError("Expected 20 views in fixture order")
    shape = data["height"], data["width"]
    output = {
        "method": {
            "match_radius_px": args.radius,
            "edge_crossings": "Vertical pixel transitions between terrain and sky or sea, matched in each column and direction",
            "signed_error": "Positive when candidate terrain extends farther than its comparator",
            "material_error": "Absolute linearized sRGB error on common-owner pixels, log vs reference",
            "p95_edge": "95th percentile of matched absolute displacement, rounded up to an observed value",
        },
        "overall": {},
        "views": [],
    }
    suite_edges = {pair: {kind: ([], [], []) for kind in KINDS} for pair in PAIRS}
    suite_colors = {name: [] for name in (*OWNERS, "all")}
    sheet = Image.new("RGB", (1440, 470)) if args.montage else None
    for index, (fixture, frame) in enumerate(zip(data["fixtures"], frames)):
        ref_owner = read_mask(args.reference / fixture["maskFile"], data["owners"])
        ref_color = np.asarray(Image.open(args.reference / fixture["colorFile"]).convert("RGB"))
        if ref_owner.shape != shape or ref_color.shape != (*shape, 3):
            raise ValueError(f"Wrong fixture dimensions in {fixture['name']}")
        log_owner = read_bytes(frame["owners"], shape)
        physical = read_bytes(frame["physical"], shape)
        log_color = read_bytes(frame["rgba"], (*shape, 4))[:, :, :3]
        if np.any(log_owner > 2) or np.any(physical > 2):
            raise ValueError(f"Wrong candidate owner IDs in {fixture['name']}")
        result = {"index": index, "name": fixture["name"]}
        for pair, (reference, candidate) in zip(PAIRS, (
            (ref_owner, log_owner), (log_owner, physical), (ref_owner, physical),
        )):
            result[pair] = {"different_owner_pixels": int(np.count_nonzero(reference != candidate))}
            result[pair]["edges"] = {}
            for kind, background in KINDS.items():
                values = edge_offsets(reference, candidate, background, args.radius)
                result[pair]["edges"][kind] = edge_summary(*values)
                for aggregate, samples in zip(suite_edges[pair][kind], values):
                    aggregate.extend((*sample, fixture["name"]) for sample in samples)
        color = color_error(ref_color, log_color, ref_owner, log_owner)
        for name, samples in color.items():
            suite_colors[name].append(samples)
        result["log_vs_reference"]["linear_rgb"] = color_summary(color)
        output["views"].append(result)
        if sheet:
            add_montage_tile(sheet, index, fixture["name"], ref_color, log_color, ref_owner, ref_owner != log_owner)

    for pair, all_kinds in suite_edges.items():
        output["overall"][pair] = {
            "different_owner_pixels": sum(view[pair]["different_owner_pixels"] for view in output["views"]),
            "edges": {},
        }
        for kind, values in all_kinds.items():
            summary = edge_summary(*values)
            for field in ("missing_reference", "extra_candidate", "unmatched_total"):
                worst = max(output["views"], key=lambda view: view[pair]["edges"][kind][field])
                count = worst[pair]["edges"][kind][field]
                summary[f"worst_{field}"] = {"fixture": worst["name"], "count": count} if count else None
            output["overall"][pair]["edges"][kind] = summary
    output["overall"]["log_vs_reference"]["linear_rgb"] = color_summary({
        name: np.concatenate(samples) for name, samples in suite_colors.items()
    })
    if sheet:
        sheet.save(args.montage)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference", type=Path, default=Path("/tmp/ref5"))
    parser.add_argument("--views", type=Path, default=Path("/tmp/views5.json"))
    parser.add_argument("--radius", type=int, default=8)
    parser.add_argument("--montage", type=Path)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.radius < 0:
        parser.error("--radius must be nonnegative")
    report = json.dumps(compare(args), indent=2) + "\n"
    if args.out:
        args.out.write_text(report)
    else:
        print(report, end="")
