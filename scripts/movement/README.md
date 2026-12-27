# Human movement

[Read the illustrated study](https://phylomorph.healtoletgo.com/movement/) · [Report source](../../design/movement/study.html) · [Measurements](results/)

These are offline experiments. The site build needs only the report and two Eye pictures. None of these tools runs in the viewer. The reference measurements use Phylomorph at `afde87a1` on 27 December 2026. Changes to the current rig or solver may change them.

## Try the grounding study

From the repository root, with Node 22.18 or newer, run

```sh
node scripts/movement/probe.mjs
```

No download is needed. The probe reads the project's body and [15 converted frames](results/rows.json), sets each on both soles in memory and runs the existing solver at three ages on flat ground and an 8% cross slope. It prints CSV for the native standing control and 90 pose trials. It never edits a scene. A pass is the collision check alone. Check floating supports, skin heights and the largest change of knee or elbow angle separately. The two foot columns sample skin within 14 cm of each ankle. The study shows why even these measurements can miss a pair of hands coming apart.

The pose rows use the body file's root position in metres and its packed parent-relative rotations in moving-bone order. The two-sole assumption is a stress test. Do not promote these rows to the live catalogue without checking their actual supports and appearance.

## Reproduce the source analysis

Python 3.10+ with the standard library and Node suffice. The remaining scripts are for the **original research inputs**. They check the exact 27 December study archive by SHA-256. The archive, third-party recordings and personal video stay outside the repository. The ZIP is needed only for these source comparisons. Keep the inputs local. No script fetches them.

From the repository root, choose the local paths and work in a fresh output directory. Inventory and reach refuse to overwrite an earlier CSV.

```sh
tools="$PWD/scripts/movement"
bundle="$HOME/Downloads/Phylomorph-agent-handoff.zip"
take="$HOME/Downloads/144_30.bvh"
cd "$(mktemp -d)"
python3 "$tools/inventory.py" "$bundle"
python3 "$tools/screen.py" "$bundle" > rows.json
python3 "$tools/reach.py" "$bundle"
python3 "$tools/verify.py" "$bundle" "$take"
```

- **inventory.py** reads the 291 pose files, checks the first skin of each source GLB, counts video rights notes and writes poses.csv and takes.csv. The contact groups describe names, not load.
- **screen.py** converts the 15 selected source poses to the current rig. Compare the parsed JSON with results/rows.json. The trial omits rest-axis corrections. It removes the original heading for a still pose only.
- **reach.py** writes reach.csv. Each of three takes by one person is predicted from the other two. Distances are in shin lengths. The comparison is exploratory.
- **verify.py** additionally needs the [pinned CMU take](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/data/144/144_30.bvh). It checks the digest, reads that specific BVH hierarchy and compares positions with 1,240 sparse frames. It is intentionally limited to this fixture.

## Sources and credit

[Open Yoga Poses](https://github.com/syntithenai/open-yoga-poses/tree/36b699fb4c7b05d707094539077a7270bc07f11e), © Steve Ryan and Open Yoga Poses contributors. The catalogue extract, converted pose samples and derived pose measurements here are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changes include selection, coordinate conversion, mapping to the Phylomorph rig, packing and grounding. See [upstream attribution](https://github.com/syntithenai/open-yoga-poses/blob/36b699fb4c7b05d707094539077a7270bc07f11e/ATTRIBUTION.md).

The motion data used in this project was obtained from [mocap.cs.cmu.edu](https://mocap.cs.cmu.edu/). The database was created with funding from NSF EIA-0196217. BVH conversion by Bruce Hahne. The inventory links to the exact source files. Only measurements and source references are included.
