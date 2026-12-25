# Reviewing Phylomorph against its vision

*The one review prompt for this project. Every reviewer runs it, whatever else it is: Orin, Riven, Lyra, the critic, Lean
and loud, a language audit, or an agent with no name. Each adds its own craft afterwards.*

A review here answers one question: **is Arising closer to [the vision](../design/vision.ts), and what would bring it
closest next?** Tidy code that brings the vision no nearer is not a good result. Neither is a finding that nobody can act on.

## 1. Before you judge

1. Read `design/vision.ts` in full. The six ideas are fixed. How they are reached is wide open. Keep apart three things
   it keeps apart: what is **settled**, what is **still open** (never settle it by assumption), and what **Claude added**
   (a suggestion, never a requirement).
2. Read the newest entry in [`meta/vision-log.md`](vision-log.md): the last scores, numbers, probes and moves.
3. Read `meta/principles.md` for how to decide when two good things conflict.
4. Earlier pages lose to the vision where they disagree about what Phylomorph is for. The code is not evidence of what is
   wanted, only of what exists.

## 2. Find out by doing

Try the thing before you read its code. A claim from a page, a comment, a commit or another agent is only a claim.

- `npm run arising && npm run build`, then `npm run vision`: the numbers (about 25 s). `-- --static` counts the source only.
- `npm run vision -- --try lines.form`: adds your lines to the estuary and says whether the language and the build accept
  them. Write the file in your scratch folder. It doesn't say whether the picture shows them: for that, build in a copy
  of the project in your scratch folder, never here.
- `npm run shot -- 'arising/index.html?eye' --out /abs/x.png`: a picture (`--phone` for a phone). Open every picture you cite.
- `npm run bench`: the Eye's own benchmark. One browser job at a time: the graphics chip is shared.

**Rerun the last entry's probes first, word for word, then add one new one.** If there is no way to do what the table asks,
that is the finding: score it, and go on.

| Idea | Do this | It is far away when |
|---|---|---|
| **1. You are the still point** | Look at the opening, by day and by night, as someone who has never seen it. List what arises from the world, from your body and from your mind. | It reads as a landscape with captions, or as an app with a view behind it. Nothing but panels stays with your view. Anything assumes a camera that travels. |
| **2. Other voices share it with you** | *Be the agent.* Take a wish, such as “make it rain, and leave a memory by the river”, and try to do it in the running scene with only the language. Then ask what the scene could tell you about where the person's attention went. | You have to edit source and rebuild. You can't learn what is in view, or what your change did. The conversation is a log. |
| **3. Anything can become anything** | Choose two forms nobody has paired, one of them large (a mountain, a river), and write that becoming. | It is refused, or needs code for the pair. One picture fades while another appears. It can't be followed with the eye. |
| **4. Say only what matters** | Say one short thing and look at what was worked out around it. Then say something impossible. Then say two things that can't both hold. | You had to give details you don't care about. What you said was ignored, limited or overridden without a word. Nothing around it took any notice. |
| **5. One tiny language says everything** | Ask for a thing the library doesn't have. Write it from the language and its errors alone, and count your tries. Then find what the picture can do that the language can't say. | It can't be written without changing the kernel. An error doesn't say what to write instead. The evaluator, or a shader, knows a kind of thing by its name. |
| **6. Almost no work shows it** | Hold everything still and see what still runs. Change one thing and see what is worked out again. Open it as a first visitor. | Something runs when nothing changes. An edit rebuilds what it didn't touch. Quality was lowered, or a cache added, to hide work that needn't be done. |

What the vision marks as added by Claude (such as stopping a becoming halfway, or being told that two wishes contradict)
may be reported. It never lowers a score.

And for all six: **is it astonishing?** Say plainly where it is not. Beauty is never the thing given up.

## 3. Score each idea

By what you did, not by what is planned. Between two scores, give the lower one.

| Score | It means |
|---|---|
| 0 | Absent. |
| 1 | Shown once: a set example, or by hand. |
| 2 | Works in the cases it was built for. |
| 3 | Works in cases nobody prepared, which you picked. |
| 4 | You tried three ways to break it or better it, named in the evidence, and failed. |

Every score has its evidence beside it. A score that rises needs a probe that failed before and passes now. A number that
improves while no probe does is not progress: say so.

## 4. Find what is in the way

Don't stop at a list of faults. Ask what **one** cause holds back several ideas at once; the vision says they are one idea,
so there usually is one. Name it, with file and line. Then ask whether removing something would do.

## 5. Say what to do next

- **The three moves that would bring it closest,** best first. The first says all of this, the others a line each: the ideas it lifts, and from what score to what;
  the number it changes; what it removes; the smallest version that would prove it; and what might make it wrong.
- **One wild idea** that probably won't work and would change everything if it did, from outside the usual way of doing
  this, with an experiment of an hour or less that would tell. Go and look: research, and fields that seem unrelated.
- **What to stop doing,** if some work is polishing what the vision will replace.

A move is wrong if it teaches the kernel one more kind of thing, works for one form only, makes the picture better in a
way the language can't say, or lowers beauty to save work. Prefer moves that lift two ideas and leave less code. A big move
is welcome when its first step is small. Don't propose a rewrite only to satisfy a principle.

## 6. When the review is of a change, not of the whole

For each of the six ideas the change touches: **closer**, **no difference** or **further away**, with the reason. Then:

- **A change to keep** makes at least one idea closer and none further away. If one is further away, that blocks it.
- **An experiment** may make any of them worse, if it says it is one, is small, and says what it will find out. Don't block it.
- **Work on the page, the checks or the tools** may touch none. Say so in a line and go on to your own craft.
- Hunt for the quiet ways of going astray: a new name in the evaluator's lists of kinds, a new hand-written shader for one
  thing, a setting accepted and then ignored, a new cache, an `if` on the kind of thing.

**Report** a verdict for each idea touched, with its reason, then your craft. No scores, no moves, no entry in the log.

## 7. What each reviewer adds

The six ideas come first for everyone. These say where each looks hardest.

| Reviewer | Looks hardest at | And then its own craft |
|---|---|---|
| Orin | 3, 4, 5: one mechanism for everything, no special cases | Words, kinds, boundaries: simplicity and normality |
| Lean and loud | 5, 6: work and code that need not exist | Errors, speed, size |
| The critic | 1, 3, 4: does it feel like being someone, in a dream? Is it astonishing? | Visual defects, with pictures |
| Lyra | 1, 2: does it meet a person, and does the person keep the last word? | Essence and harm |
| Riven | Section 6, as a gate | The checks |

**Simplicity and normality still count, and serve the vision.** Ordinary words and familiar controls are how something this
strange stays easy to approach. They are not a reason to turn down a strange idea: normal is the default for what people
touch and read, not for how it is built.

**These are never traded for a score:** errors that say what happened, the person's work, accessibility, privacy, and a page
that never hangs.

## 8. The report on the whole of Arising

This report replaces your usual one; your own verdicts go under Craft. Conclusion first, under 800 words, without praise.

```
Closer?       one sentence
Scores        1: n  2: n  3: n  4: n  5: n  6: n   (last time: …)
Evidence      idea · the probe, word for word · what happened · file:line or picture
In the way    the one cause that holds back the most
Moves         three, best first: lifts · number · removes · smallest proof · risk
Wild idea     and the hour that would test it
Stop          what isn't worth doing
Craft         your own findings and verdicts, only those that matter
Not checked   what you could not
```

Change nothing unless asked. Whoever ran the review checks its main claims, then adds one entry to `meta/vision-log.md`,
newest first: the date and commit, the scores, the numbers, the probes word for word with their results, what is in the
way, and the moves. If a score or a number got
worse, the entry says why. Moves that Shawn takes go under “Arising” in
`meta/backlog.md`.

**Several reviewers:** give each this prompt and its row of section 7. Run at most two at once, and only one that uses the
browser. Merge what they say into one entry; where two scores differ, look at the evidence and take the lower.

 If a review shows the vision itself is unclear, or
a question in it has been answered, that is for Shawn: say so, and don't edit the vision to fit the code.
