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

## Experiment 1, first revision live (`828cf7ad`, `8a535027`)

Design and orin's review: perceptual-field.md, "Experiment 1 in Bedrock". A resident coarse level
(responses, 16 tiles a turn, 96 pages, 12.8 MB, built at the first frame), a budget of 32 responses and
64 colours a frame nearest first, -1 draws the coarse level; then a focus blur on shaded colour over 8
frames (response mode only: the atlas has no spare word for the arrival frame). Fine response pool cut
992 → 896 to stay under the 128 MB binding limit.

Headless, phone size, p50 / p99 ms, baseline → now: zoom 4.0/8.0 → 4.8/6.3; low wide repeat 4.5/6.3 →
4.9/6.1; first frame 4.6 (one frame) → 5.0, then pages over 11 frames (p99 9.2); turn, zoom and moving
light 3.2/7.1 → 6.9/10.6 (5.1/6.9 without the focus: the blur shades ~5× on arriving pages).
Open: the phone Bench; Shawn's verdict on the focus; whether the focus's cost is worth it; focus in
atlas mode; then shrink the fine pools.

## Phone, 18:41 (8bd32ec6), and the fix (`6647ff2c`)

Phone p50/p99 old → new: turn, zoom and moving light 10/19 → 19/39 (the focus blur); zoom 6/13 → 9/15
(the 32/64 budget never bound); first frames 19, 12, 12 (coarse built on the first frame, and again
after each cache clear); low wide repeat 5/7 both. Shawn: "turn off the focus pull, let's just snap."
`6647ff2c`: focus deleted; coarse built at bake, never cleared; budget 8 responses / 16 colours, the
report says how many frames hit it (headless: nearly every moving frame). Headless turn-zoom-light
4.9/10.6, zoom 5.0/6.6, first frame 5.8/6.9 over 16 submits. Next: the phone Bench.

## Fixes after Shawn's looks (`4918affe`, `e267674c`, `19cbdabe`) and the phone, 19:31

- Flicker on load and drag: a light step clears the colour atlas; the frame then switched modes and
  missing colours fell to the coarse level while the response mode drew them sharp. A missing colour
  now draws from its fine response first (`4918affe`).
- Blue sky where grass should be while pages arrive: the coarse level was made before the uniforms
  held the sea level (0, so low ground was sea). Set at construction (`e267674c`).
- Coarse edges blocky when zoomed: mixed coarse cells now blend the four taps' own shaded colours by
  bilinear weights (sky and sea by share). Per-cell grouping (builder's `efb26036`) still stepped.

Phone p50/p99 ms, old build (18:36) → now: turn, zoom and moving light 10/19 → 7/10; zoom in and out
6/13 → 6/9; colour atlas zoom 6/12 → 6/11; first frame 11 then 6/10 over 16 frames (no frame waits);
cold midnight 15, 11 → 10, 7; low wide repeat 5/7 both. Direct still also fell 14/16 → 8/9, a path
these changes don't touch: the phone may have run cooler, so read the gains with that in mind.
Memory unchanged: 260 MB allocated. Next: shrink the fine pools (the coarse level makes a whole turn
in the pools unnecessary).

## Smaller pools (`e8bab2ec`): 260 MB → 106 MB allocated

RESPONSES 384 (+ the coarse 96), atlas 32 × 20 = 640 colour pages. The builder reported "repeat turns
did not regenerate"; that read the phase's entry frame. The designer's run, headless, phone size:
colour atlas 360° repeat now remakes 1,728 colours and 929 responses (all of a turn; before: none),
at 4.3 / 6.6 ms, with 60 of 360 frames held by the budget (coarse until the page comes). Zoom in and
out 5.5 / 6.8, turn-zoom-light 5.0 / 6.4. The trade: memory for repeat work, bounded per frame. The
phone decides.

## Page budget by time (`c5c07c90`, then predictive `4a392577`)

Measured (desktop GPU): a response page ~0.025 ms, a colour page ~0.008 ms, ray march ~70% of a
response page, 7% of window pages off screen; the fixed 8/16 budget used ~0.3 ms. Shawn asked for less
time on the coarse level. First an adaptive budget (+25% under 11 ms, halve over). Phone (ead3823):
turns perfect (256 a frame, never bound, 5/8 ms); first frame whole view in one 17-25 ms frame; but
zoom 10/23 (overshoot from late feedback) and twilight frames with no pages halved it to the floor of 4.
Now predictive: learns base (frames without pages) and cost per page; pages = (11 - base) / cost,
clamped 4..256, colours 2x; base never shrinks the page cost. Headless: zoom 4.5/9.7, turn-zoom-light
5.3/9.4. The phone decides. Its first frame starts from a guess of 0.08 ms a page.

Phone, predictive budget (cce6ff2, 20:27): turns never bind (0 of 360; budget 120-170 a frame, learned
~0.04-0.06 ms a page), 5/8-9 ms. Zoom in and out 11/20, colour atlas zoom 5/23, with the budget binding
on 39 of 61 zoom frames (mean 51 a frame, ~6x the old fixed 8). Turn-zoom-light 11/13. No phase drops
frames (rAF gaps over 20 ms: 0, except one 27 ms gap in the cold low wide turn and the 60x clock as
before); the high submit-to-done is latency. Learned page cost is noisy (0.005-0.22 ms): one base for
both modes (resolved ~4-5 ms, response ~7 ms, night ~8-9) blames the mode's difference on the pages.
Zoom is now the one case where the coarse level shows: next, draw a zoom from the neighbouring level.

**Shawn's verdict, 20:40: "I can't see coarse layers at all, either with turn or zoom."** The
neighbouring-level fallback for zoom is not needed now; not built. Experiment 1 stands: coarse level
resident (13 MB), predictive page budget, pools 106 MB. Open: the noisy page-cost estimate (one base
for both modes); zoom's p99 latency (20 ms, no dropped frames). Next by the plan: experiment 2 (near
field: grass, water).

## Grass in Bedrock (2026-12-18 night)

Design: meta/design/bedrock-grass.md (Shawn: grass behaviour is painted, not simulated; Orin: KERNEL). Live:
aeb9817b (Number fields, `lean`/`damping` per stand, baked), b682abaf (Landfall's near blades to 30 m, 1.17M,
posed by lean + push·wind·(1−damping)), a0641300 (blades listed once per zoom, posed once a frame, drawn
indirect: the vertex stage had redone each blade's store reads, wind and hashes at every vertex).
Phone, a0641300: 60 fps in every phase, 0 callbacks skipped, submit-to-done p50 13-15 ms, p99 19-22 ms, GPU
p50 9-10 ms (before grass 5/8-9; first port 32-37 ms at 45 fps). The learned base (~14 ms) is now above the
page budget's 11 ms target, so pages run at the floor of 4 a frame and half of turn frames hit it.
Open: the hard line where blades end at 30 m (hand-off and far sheen not built); blade shadows, flowers,
rush; blades from the first stand only; the painted demo patches sit behind a crest.
