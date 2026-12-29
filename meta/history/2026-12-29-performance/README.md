# Handoff: performance, 29 December 2026

`meta/now.md` is the live note and wins where they differ. The plan is [`free.md`](../../design/free.md). Main is `d6ea7651`, live, and its full check passed.

## What went live on the 29th

| Commit | What | Measured on the Mac | On a phone |
|---|---|---|---|
| `4461f480` | Water moves by itself in a kept picture | sea after 1 s 8.8 of 255 from the real one, still water 22.1; river 9.6 against 11.1 | not yet |
| `67128c32` | Graphics programs hold less code: 844,000 → 647,000 words with every call written out | they build no faster here | not yet |
| `d8e2312a` | Programs are built side by side, the sky first | all built after 3.1 s, was 4.6, each build slowed to a tenth of a guess at the A14's | not yet |
| `512764c3` | What a turn uncovers is made coarse, then sharp, the half one faces first | all round after 0.9 s, was 1.6 | not yet |

Mudra's four merges (`1e9de338`, `98fe317a`, `2aa2ee41`, `d6ea7651`) are in as well; nothing of its branch waits.

The Galaxy's last report is of build `7ac611c2`, from before all of these: 84 s to open, 48 until all that shows was there, every direction not there after 8 s.

## What the next Galaxy report decides

- **"Opened: …"**: against 20.2, 48.2 and 84.0 s. Its slowest programs were water 14.3 s, bark 11.9, halos 11.8, sky 11.2, the plants' light 10.2.
- **"making the picture took"**: 693 ms, where drawn whole it was 287. Clearly less: keep the parts, and try branch `window` (grass given out by part: 24 ms against 26 on the Mac, but 6 more
  programs at the opening, and some noise in the order of drawing by day). No better: take the parts out.
- **"Every direction …"**: whether gaps are still seen. **"ms a screen"**: 10.05, now with water on it.

Once the moving water is accepted on the iPhone (`?eye&apart`), `SLOW` in `src/arising/mountains.js` changes so that it keeps pictures too. It draws a screen in about 18 ms whole and 1.1 kept.

## If there is no report yet

These need no choice, in the plan's order:

- **Smaller programs still.** The most repeated now: `air_evaluate` (6 times in the plants' light), the kernel's `lattice_hash` (48 in the sky, `crates/arising/src/lower.rs`), `noiseAt` in the bark, `step_` and `lump` in the clouds.
- **The longest programs first** in the queue (`builds.js`); it is first come, first served.
- Then patches that are kept and used again, and clouds, a person's shade, mist and the river's mirrored land in kept pictures.

## Found out, so as not to find it out again

- What a program holds with every call written out puts the A14's slowest nearly in order. The Mac's build times don't follow it, and leaving out unused functions gains nothing.
- The first pixel tests had views named river and sea with no water in them. In `pix.js` they are right.
- `runtime.turned()` beside a page that draws for itself makes no pictures: use `?eye&apart` and `runtime.apart()`.
- A step whose cost is not known is cut in 16 bands: a new name for old work is dear until `likeOf` (`turning.js`) says what it is like.
- `quick` has a limit of 10 s and fails when something else uses the cores. Look at `ps` before blaming a change; never bypass it.

## Known faults

- Sea in kept pictures a little choppier than the real one. Foam, light on the bed, touches and what is mirrored stand still until the next picture.
- A faint line in the clouds where the picture and what fills its edge meet. A live person shows through nearer soft leaves; their shade follows late.
- At the opening: "The person … stands where a rock is".

## The tools here

Build first, one at a time. `T=meta/history/2026-12-29-performance`, outputs to a folder of your own as `$O`.

| Files | What they do |
|---|---|
| `pix.js`, `cmp.py` | six views with the clock held, then two results compared pixel by pixel (up to 4 pixels differ by themselves). `halo.js`: the glowing stones, by night, four ways |
| `slow.js` (`--pre`), `slowrun.js`, `line.mjs` | the opening's timeline, each build slowed by the code it holds |
| `pre.js` (`--pre`), `run.js`, `two.mjs` | what code each program holds and how long it builds alone; two results side by side |
| `round.js`, `edge.js` | with `?eye&apart`: when every direction is there, and pictures of what a turn uncovers |
| `push.sh` | waits until the Mac is quiet, pushes, and tries again only if the check ran out of time. It writes to a temporary folder: change `P` |

    npm run -s shot -- 'arising/index.html?eye' --out $O/x.png --js "$(cat $T/pix.js)" --result $O/new.json --timeout 60000
    python3 $T/cmp.py $O/old.json $O/new.json
