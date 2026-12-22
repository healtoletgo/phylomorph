# Adversarial review of the design · 2026-12-21

Read against the live design document (phylomorph.healtoletgo.com/design/),
the repo's design notes, the backlog, and the language principles in
`~/.claude/skills/language-design/principles.md`. Shawn's stated directions
are treated as claims, not as protected.

Every claim below was checked against the document text. Where the document
already names a weakness, that is said; the value of a finding is highest
where the document does **not** yet name it.

## Conclusion first

The design is unusually honest and the fixed Eye is a genuinely strong idea.
But the three things it most depends on — **felt distance**, the **scene
language**, and **transformation** — are the three things it specifies least.

Two of the largest un-named risks were settled by Shawn in conversation on
2026-12-21 and are marked resolved below: the Eye/body question (the self body
is held by the view; the whole figure is a manifestation; the companion is the
subconscious) and the compiler/lazy question (execution is lazy; a compiler
may run to optimise; JIT versus ahead of time is still open). What remains is
the pattern: the document names its weak points and defers them, and the
deferrals stack.

## Findings the document does not yet name

### 1. The Eye is the body's eye, but the body is "in the scene"

The document says "The Eye is meant as the left eye, by tradition the
receiving one." The left eye is the body's own eye. But the body is proposed
as "the part of experience that is always there, so it belongs in the scene."
The body cannot be both the viewer and the seen. You cannot see your own eye
from inside it.

So the design wants the body at the centre of experience **and** the body as
an object in the scene, seen from an Eye that is the body's own. These do not
fit. Either:

- the Eye is a third-person eye, and then "the left eye" is the wrong word; or
- the Eye is the body, and then the body cannot be seen in the scene it is
  seen from; or
- the body in the scene is a second body, and then the founding statement
  ("everything appears around the Eye") needs a second Eye.

The document states both halves and never joins them. This is the largest
un-named inconsistency, because the body is one of the four ambitions and the
Eye is the idea everything else rests on.

**Resolved by Shawn, 2026-12-21.** There are two bodies, and the split is
the resolution:

- **The viewer's own body is held by the view.** The hands and the self body
  are relative to the Eye, not fixed to the world. Look down and they are
  there; turn, and they stay with you. This is the same held-by-the-view
  machinery the Becoming page builds for transitions, applied to the body.
- **The whole human figure is a manifestation, like a mountain — just a
  form.** It is not the viewer and not necessarily a second person. The
  explorations that show a whole figure are another form appearing in the
  dream, not a second Eye.

The companion follows from this: **the companion is your subconscious** —
pure thoughts arising, a voice in your head. Its manifestations in the world
can be anything, mostly natural forms, but any number of people or things can
appear. So the companion is not an external intelligence to be invited; it is
the dreamer's own arising, and a human form it shows is a form, not a second
conscious party.

**The future functionality is a user co-experiencing another user's dream.**
That is explicitly future, so "more than one person: not built, and not
planned yet" stays true — the co-experiencing is a separate, later thing, not
a presence in the scene now.

What this settles and what it leaves open:

- It settles the viewer/seen contradiction: the Eye is the dreamer's eye, the
  self body is view-held, and the whole figure is a form.
- It leaves the document's own companion description out of date. The design
  page describes the companion as "an optional intelligent companion" that is
  invited, sees only what it is given, and marks its words as its own. That
  is an external assistant. Shawn's companion is internal — the subconscious.
  The page needs to say which, or say that the external assistant is one
  possible form the subconscious takes. As written, the page and the vision
  disagree.
- It leaves the held-by-the-view machinery unstated for the body. The Becoming
  page builds "held by the world, the view, or part of each" for transitions
  and thoughts. The body page must now say the self body is view-held, and
  that this is the same mechanism, not a new one.

### 2. "Nothing is lost" is one of the four rules, and feelings are not saved

The four rules that "decide everything else" include **Nothing is lost**:
"Every change is saved, and can be undone." But the Practices page says "What
someone feels is theirs. It isn't saved unless they choose."

So one of the four foundational rules is false for the practice experience,
which is the project's oldest purpose. The document states both and never
reconciles them. A person who reads "nothing is lost" will expect what they
felt to be kept. It will not be. The rule should say plainly that it is about
the saved scene, not about experience — or the four rules are not four.

**Shawn's decision, 2026-12-21.** A real gap in the latest Arising, but not a
priority: feelings not being saved, and edits not being kept, are not
interesting yet. Leave it for a later pass. The scoping question above stays
open, deliberately.

### 3. The kernel's two-target agreement has no named tolerance

"About 35 operations give the same answer on the processor and the graphics
chip." The land is "computed a second time in Rust, and compared." But the
document never names the tolerance, or what happens when CPU and GPU drift
apart. WGSL and Rust floating point do not agree exactly. "The same answer"
is a strong claim. The design relies on the two agreeing and never says how
close is close enough, or on which device it was measured.

### 4. The largest saving has an uncounted cost

The hidden-land table is 556 directions by 913 distances. The document gives
the output ("surface and distance, 16 bytes a pixel") but never the table's
own memory. The fixed Eye's win is the project's largest, and its cost is not
counted. On a phone that is not trivial, and "phone first" is a stated rule.

### 5. "A compiler for experience" and "work out nothing until asked" are different machines

The document calls the system "a compiler for experience" and also "work out
nothing until it is asked for." A compiler maps source to target, eagerly. A
lazy evaluator maps demand to answer, on demand. The document's own numbers
show the win is caching (hidden land found once). The compiler metaphor
invites expectations — a build step, a finished target — that the actual
model does not have. The design should say which it is. It is not both.

**Resolved by Shawn, 2026-12-21.** They are two phases, not one machine, so
the tension dissolves: **execution is lazy**, and **a compiler may run to
optimise**. The scene is worked out on demand; a compiler specialises it
beforehand. The open question Shawn names is whether that compilation is
**JIT** or **ahead of time** — "maybe JIT, maybe just lazy execution of
compiled functions."

What this settles and what it leaves open:

- It settles the eager/lazy contradiction: the two were never the same phase.
- It leaves the JIT/AOT choice open, and that choice lands on two of the
  design's own rules. "Never make the person wait" favours compiling ahead of
  time (no stall at first ask). "Work out nothing until it is asked for"
  favours JIT (don't compile what may never be asked). The design wants both
  costs to be zero and has not said which it will pay.
- It leaves the real risk untouched, which is **recompilation on change**.
  The backlog already names it: "Adding a pin compiles new programs (it must:
  their constants move), in one go. Measure the freeze on the phone." And the
  first load on a phone is ~11 seconds, 4.1 of it seventeen programs
  compiling. JIT moves that freeze to first ask; ahead of time keeps it at
  load. Neither makes a *change* cheap. The decision Shawn is weighing is
  real but secondary — the thing that would matter is making recompilation
  incremental, and the design does not address that.
- It leaves two things the word "compiler" currently blurs. **Incremental
  specialisation** — an expression settles as its inputs become known — is
  run-time, lazy, and driven by what is asked; it is the evaluator's work,
  not a build step. **Compilation to the graphics chip** is the only real
  compile step, and it is the one that is JIT or ahead of time. Naming them
  separately would make the JIT question answerable, because it only applies
  to the second.

The sentence the design needs is roughly: *Execution is lazy. An expression
specialises as its inputs become known, and that is the evaluator's work, not
a build step. Separately, expressions are compiled to the graphics chip;
whether that compilation is ahead of time or just in time is open, and the
cost either way is the recompilation freeze on change, which is the thing to
measure.*

### 6. The companion is built before the language it reads exists

The companion "needed a precise description that it could read, change and
explain." But the scene language's "final form is settled in step 4
(Extract)," and the companion is placed in step 3 (Connect). So the companion
is built before the language it depends on is settled. The ordering is wrong,
or the companion's interface is not the scene language and the document should
say what it is.

### 7. "Attention" does two or three jobs

The word carries at least two meanings the document keeps apart nowhere:

- the philosophical third idea ("Forms, Relationships, Attention"), and
- the UI state ("Attention: how much space and emphasis each thing gets").

The kernel's "demand" may be a third. By the project's own language
principles, one word doing two jobs is a defect. The document does not flag
it, and the two senses are not the same thing: one is what the person means,
the other is what the renderer is asked.

### 8. The budget overrun has no fallback

If turning with shadow and grass takes over 16.7 ms on a phone, the document
says "Reconsider how the picture is made before adding more." That is a dead
end, not a plan. What is the fallback when the budget is blown? The design
has no answer, and the budget is the gate every later feature passes through.

## Findings the document names but does not resolve

These are fair to the design — it says them out loud. The finding is that the
naming has become a substitute for solving, and they stack.

### 9. Felt distance has no rendering model

"Distance is how far away something *feels*… The scale is a proposal. How
metres map onto it is still open." But the scene language writes real metres
("real distances are always written") and the renderer works in real metres.
So there are two distance concepts and no function between them. Until that
function exists, "one space from awareness to infinity" is a diagram. The
document knows; it is still the largest unspecified piece under the
philosophy.

### 10. The transition has no algorithm

The founding claim is that things become one another. The document lists the
manners (scatter, flow, redraw, grow, notice) and says the correspondence is
"a question of beauty… nothing can settle it on paper." True. But the plan
needs *an* algorithm to test, not a principle. The cheapest one (scatter)
should be built and judged, even if it is thrown away. "Nothing can settle it
on paper" is a reason to build, not a reason to wait.

### 11. The kernel is validated on light, and transformation is only the second check

"The first scene is all about light. This one tests becoming." And: "A kernel
chosen from light alone may be unable to do that." So the kernel's operations
are exercised on light first, and transformation is checked second, in the
same step. If the two scenes share no operations, "light and transformation
are two systems" — and the founding claim fails. The document names this risk
and gives no fallback for it. The cheapest way to learn whether the kernel can
transform is to try it before the kernel is chosen, not after.

### 12. "One light" and "specialised drawing is fine" pull against each other

"One Sun, one sky and one air light everything." But "specialised drawing is
still fine if it gives the same answer more cheaper[ly]." If specialised
drawing is allowed, then "one rule" is a goal, not a property. The document
states both. The escape hatch quietly empties the rule.

### 13. The reference place is established by pictures

The design says "a description that can be understood without being drawn is
a description of the thing, and not of a picture." But the reference place
(the sixteen-view coast) is set by reference pictures, and "Phylomorph didn't
draw it." The project's own standard for a true description is one it does
not yet meet for its own reference place. This is worth naming even if the
coast is eventually described in the language.

### 14. "Form" in the menu, "kind" in the document

"Arising's menu says 'Form' where this document says 'kind'." The document
notes this as a fact. By the project's own principles it is a defect — one
concept, one word, everywhere. It is small, and it is already named, so it is
cheap to fix.

## Structural problems

### 15. The document is 4,669 lines and its own "understand it" path is 15 minutes

A newcomer cannot read it. The document offers "three ways through," but the
"understand it" way is 15 minutes, which is not enough for 4,669 lines. The
"one-page checklist" lives inside the same document, so the long guide and
the checklist are not separated. A newcomer has no way in that matches the
time it claims to take.

### 16. Step 1 has no timeline, and it fixes the most urgent fault

The most urgent fault (losing work on reload) is in step 1 (Protect). Step 1
has no timeline. The four-week plan is *after* steps 1 and 2. So the fix for
the fault the document calls "the most urgent" is the most open-ended. That
is backwards.

### 17. "Five foundations in a month" is named but not broken

"Five foundations in a month is a habit, and this document could become the
reason for a sixth." The document names the habit. Step 5 (Grow) is "a whole
world" — the kind of large ambition that has caused restarts. The document
says "repair this one in place" but does not say *how* to avoid the sixth. It
says "don't." That is not a plan.

## What I would do, smallest first

1. ~~**Settle the Eye/body question.**~~ **Resolved by Shawn, 2026-12-21:**
   the self body and hands are held by the view (relative to the Eye, not the
   world); the whole human figure is a manifestation, a form like a mountain;
   the companion is the subconscious, a voice in your head; co-experiencing
   another user's dream is explicitly future. What remains is to write these
   into the design: the body page must say the self body is view-held and that
   this is the Becoming page's mechanism, and the companion page must stop
   describing an invited external assistant if the companion is the
   subconscious.
2. **Scope "nothing is lost."** Say it is about the saved scene, not about
   feelings — or the four rules are not four.
3. **Try transformation before choosing the kernel.** The cheapest test of
   the founding claim should come before the kernel is fixed, not after.
4. **Build one bad transition.** Scatter is cheap. Build it and judge it,
   even to throw it away.
5. **Write the felt-distance function,** even a placeholder. "One space" is a
   diagram until it is a function.
6. **Name the kernel tolerance and the table's memory.** Two numbers the
   design leans on and does not state.
7. **Put a timeline on step 1.** The most urgent fault should not be the most
   open.
8. **Separate the checklist from the guide.** A newcomer needs a page, not a
   book.
9. **Fix the two word defects already named.** Form/kind, attention's jobs.
10. **Decide what the companion reads.** Shawn has settled *who* the companion
    is (the subconscious), but not *what it reads*. If it is not the settled
    scene language, say what it is. The ordering problem in finding 6 stands.
11. **Settle JIT versus ahead of time, and name the recompilation freeze.**
    Shawn has resolved finding 5's contradiction but left the JIT/AOT choice
    open. Decide it, and measure the freeze on change, which neither choice
    fixes.

## What is genuinely strong

An adversarial review that only attacks is less useful than one that says
where the ground is solid.

- **The fixed Eye is a real idea.** Very few designs make the viewer's
  immobility the foundation. It makes the philosophy concrete and the drawing
  cheap at the same time. That is rare, and it is the design's best asset.
- **The honesty is rare.** Every page naming its own weak point is unusual.
  Most designs hide theirs. The problem is not the honesty; it is the
  deferrals behind it.
- **The kernel is small and checked.** Two-target compilation with a second
  calculation is real engineering discipline.
- **The quiet screen is right.** Three marks and a landscape. The restraint
  is good and matches the philosophy.
- **The plan's order is mostly right.** Protect before Connect before Grow is
  the correct order. The document knows this.

The problems are not with the ideas. They are with the deferrals. The design
is honest about every hole and solves almost none. That is the pattern to
break, and the smallest way to break it is items 1 to 4 above: each is a
decision, not a build.