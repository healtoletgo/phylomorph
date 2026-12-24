# A heart

Built 2026-12-24, after Orin's review. Bell & Silence's heart, for Arising. Shawn asked for its bell, breath and heartbeat; the bell and the breath are in.

## What it is
`heart { name; interval = 1s; variability = 0.06s; coherence = 0.9 }` is a leaf: a heart beats, and is heard, until it is stopped, another heart begins, or the score it is in ends.

- `interval` is from one beat to the next, on average: 0.5 s to 1.5 s.
- `variability` is how far one interval differs from the next: the RMSSD aimed for, 0 s to 0.1 s. It may be 0. No interval leaves 0.43 s to 1.58 s, as in Bell & Silence, so a fast heart asked to vary a great deal varies less.
- `coherence`, 0 to 1, is how much of that follows the breath: it quickens a little on the breath in and eases on the breath out.

It is only heard, as in Bell & Silence, and never shown: its two sounds, as with an ear against the chest. The page says nowhere that it is the listener's own.

## The breath it follows
- The air of the breaths going on in the scene, a breathing's or an attending's, from the one source the ocean sounds from. It reads the breath and takes nothing from it.
- With none, the body's own natural breathing, as in Bell & Silence, which nothing shows and nothing sounds. A breathing's coming, its rest and its going home have no breaths, so they count as none.
- While the breath is paused no air moves, and the heart steadies.
- Breaths in or out of under 0.5 s or over 30 s count as none: they are silent too, and the page says so.
- Beats already told stand, so a breath begun, paused or stopped is heard in the heart within 3 s. Pausing the heart takes back its beats that have not sounded.

## Where
- The seed gets one leaf, Bell & Silence's calm heart: `heart { name = "A calm heart"; interval = 1.07s }`.
- It is a process like the others: a row in Messages with Pause, Stop and the page's Volume, and its average as written, "56 a minute". It needs the heart, a new thing of which there is one, and uses nothing. It moves no view, wind or light.
- It stands to the bell and the breath as it does in Bell & Silence, 12 dB under the bell.
- A phone's small speaker cannot sound the heart's own pitch, so on a screen under 600 px wide it is raised, as there. That is a guess at the speaker: headphones on a phone are raised too, and a phone on its side may not be.

## How
- The heart is the one in `src/sound/body/engine.ts`, already copied. `Body` gets one optional input, the air's flow, in place of its own breath; the file's head says so, as it is no longer a bare copy.
- Its variability needs a scale, found by running a second body for 70 s of time at the breath's written lengths (4 to 13 ms of work), never on a paused breath.
- `src/sound/heart.ts` has only the two sounds, ported from `physio/sound.ts`, and tells the beats 3 s ahead, as the breath's loudness is told.
- A test holds it to the original's intervals for the same breath and seed.

## In a score (step 7 of processes.md)
`passing` and `heart` have the same rule: each goes on beside the parts after it until its score ends or another of its kind begins. It is a property of a kind, not a case for `passing`.

## Language check
- Words: `heart`, `variability`, `coherence` are new, each with its meaning in Bell & Silence. `interval` is the language's own, start to start, a time. Bell & Silence says `rate` in beats a minute; here `rate` is a `passing`'s seconds for each second, and one word would have two units.
- Kinds: `heart` is a leaf like `bell` and `breathing`: named, listed, reused with `let`, put in a seed, a shoot or a score.
- Kernel: nothing new. A thing to own is added to `owners.js`: the heart.
- Second paths: no "no heartbeat" leaf. Bell & Silence needs one, since its hearts end only when another takes their place; here one ends with its score, and a nested score gives it a shorter one.
- Holes: which voice a breath has, and which bell, are still not said in the language. A person's own body does not yet show its heart.
