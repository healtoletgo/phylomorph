# Handoff: build the perceptual field into Bedrock (December 18, evening)

**Next session starts here.** Read, in order: this page, [meta/design/perceptual-field.md](../design/perceptual-field.md)
(Shawn's architecture, with the decisions taken on it at the top), then the numbers in
[2026-12-18-bedrock-sparse.md](2026-12-18-bedrock-sparse.md) as needed.

## The task: experiment 1, the persistent spherical pyramid, in Bedrock

Shawn's words: "build this into the bedrock prototype". Not a new codebase; Bedrock stays the baseline
(tag the commit before starting, so the old path can be benchmarked against).

Goal: a coarse layer covering the whole sphere, always resident and never evicted. Finer pages are
refinements, drawn when present. When a fine page is missing, the frame samples its ancestor, so no
frame ever waits for a page and eviction costs detail, never a hole.

**Decided (Shawn, 2026-12-18):**
- A softer picture that sharpens is fine. **It must feel like a camera's focus: smooth, never a snap.**
  "Human eyes work that way." When the view rests, it converges to full detail.
- That focus is not a crossfade: no alpha mix of parent and child. Do it as a focus pull: the sampling
  blur eases from the parent's scale to the child's over a few frames (e.g. a per-page or per-level
  detail bias that eases toward zero). Parent and child must agree where one hands to the other
  (the seamless hand-offs rule); check it by measuring bands, not by eye alone.
- Order after this: experiment 2 aimed at the near field (grass, water). Experiments 3 (a general
  Form contract) and 4 (astronomy) are deferred.

**Open, for the designer to settle (and orin to review, per the global rule, since a resident
level is a new kind):**
- Bedrock's levels are four per octave (`Key = [tiles per revolution, azimuth, elevation]`,
  crates/bedrock/src/visibility.rs). The document wants strict ×2 nesting so a parent covers its
  children exactly. Either keep four-per-octave and fall back to the nearest coarser resident page,
  or move to ×2 levels. Choose by what keeps parent and child agreeing at the hand-off.
- What the coarse layer holds: responses (survives sun changes) or colours (cheapest to draw, but
  invalid when the light moves), or both. A rough guess: the land band at a quarter of the standard
  resolution is ~108 pages, about 7 MB of colour or 14 MB of responses, so it's cheap either way.
- Then shrink the fine pools: they no longer need to hold a whole turn. Aim at the document's
  ~100 MB target and measure what it costs.

**Done when (phone, the one-press Bench, standard view):**
- Zoom in and out: p99 well under the current 24 ms (aim ≤ 8).
- Cold first view: no frame waits for pages (now 15–33 ms).
- The low wide repeat turn draws every frame with no hole, whatever it regenerates.
- GPU memory well under today's ~330 MB.
- Shawn judges the focus on the phone: smooth, no snap.
Add bench phases as needed (a "first frame" phase, a fast zoom). Keep the bench one press.

## State at hand-off (all pushed, main)

- The colour atlas is the one path (`0a67d15c`): 1,920 colour pages (128 MB) + 992 response pages
  (132 MB). Sky and sea are never stored (`8874a765`). The Milky Way is baked into a 72 MiB galactic
  texture (`a1abde93`); Shawn says it looks the same. Eviction takes other levels first, then the page
  farthest from the view (`1e011c1e`). The bench starts from a fixed standard view (`25dec86e`).
- Phone, standard view (14:00 run): steady turn 4 / 6 ms (the floor is 3 / 4), zoom 4 / 24, night
  with moving light 10 / 18, twilight 9 / 17 before the Milky Way bake (9 / 13 after, on another view).
- Known warts: the atlas column count is written in both bedrock.wgsl and visibility.rs; zoom churn;
  sky is drawn per pixel every frame (idea: cache sky directions while time is held).
- Untracked and not ours: shot.png, meta/reviews/landfall-dreams.html. Leave them.

## How this session worked (keep it)

Opus designed and judged; Sonnet builders built each change in prototype mode with a short brief
(goal, decided, files, the exact bench command, done-when, budget); a Haiku runner ran benchmarks.
Every change was published as soon as quick passed, the handoff was updated after each result, and
each agent's tokens went into meta/tokens.md. Shawn runs one Bench press on his iPhone and pastes the report.
Phone times are whole milliseconds and its GPU timestamps are useless: read submit-to-done.
