# Phylomorph: principles

*Shawn's. Adopted 2026-12-24 and restored to his full wording the same evening. The one place these are said; every other
page points here. The first part is short and stable. [The full statement](#the-full-statement) below it is his text, kept
word for word: judge designs and reviews by it, not by the short part alone.*

**Purpose.** Enable the richest, most beautiful first-person dream experiences with the least specification, machinery
and computation.

**North star.** Maximize the richness of subjective experience per unit of specification, implementation and
computation.

**Philosophy.** Phylomorph represents consciousness within which experiences arise, transform and dissolve, rather
than an objective world containing an observer. Landscapes, bodies, thoughts, sensations and interfaces inhabit one
experiential space.

**Qualities.** Radically simple; radically normal; radically intuitive; radically elegant; radically expressive;
radically performant; radically beautiful; radically continuous; robust.

> Few concepts. Consistent meanings. Direct expression. Necessary computation. Observable truth. All in service of
> beautiful subjective experience.

1. **Simplicity.** Prefer subtraction, ordinary language and familiar mechanisms. Minimize concepts, code, state and
   independent decisions. Reveal complexity only when needed.
2. **Unity.** One meaning per concept, one source per fact. Compose universal primitives rather than inventing special
   cases. Preserve semantics across forms, representations, scales and interfaces.
3. **Expression.** Describe intention, not implementation. Scenes and scores determine appearance and behavior. Clone and
   modify archetypes. Nature supplies overridable defaults; the artist has the final word. Evoke experience rather than
   simulate reality.
4. **Economy.** Do only what is demanded, only when necessary, at the appropriate precision, on the appropriate processor.
   Derive dependencies, specialize as early as possible, and do no work when nothing relevant changes.
5. **Integrity.** Be correct, continuous, observable and recoverable. Fail loudly and specifically, preserve the person's
   work, and verify behavior, beauty and performance through evidence.

**When two conflict**, decide by the purpose and by demonstrated evidence. There is no ranking: experiential quality is not
sacrificed for architectural purity, and a deviation is made explicit and justified. What is never traded: the fixed Eye;
continuity; the artist over physics; accessibility; privacy; errors that say what happened.

## Before adding anything

- Can something be removed instead?
- Can an existing concept express this?
- Can the author describe it more directly?
- Can the computation disappear?
- Can we demonstrate that it works?
- Does this make the experience more beautiful or expressive?

## What stays where it is

Each of these says what the principles come to in one kind of work, precisely enough to check.

| Page | What it settles |
|---|---|
| [The vision](../design/vision.ts), published at `/vision/` | What is being made, and how to tell whether a version is closer |
| [Reviewing against the vision](review.md) | How every review here is done; the review list below is part of it |
| [Intention](intention.md) | What Phylomorph is: consciousness, not a world |
| [The experience](design/experience.md) | How it is used |
| [Arising](design/arising.md) | The experiments, and how the Eye's demands are worked out |
| The language canon and the error policy (global, for every project) | How words and kinds are judged; how failures are told |
| Lean and loud (global) | How code is audited. Its order of priorities is for projects without principles of their own |

## The full statement

*Shawn's words. It describes the direction as well as what exists; what is built and what is not yet is in
[the review of 24 December](history/2026-12-24-intent-review.md).*

### Simplicity

**Minimize what must exist, be understood, specified, maintained and decided.**

- Prefer subtraction over addition.
- Minimize named concepts, primitives, mechanisms and moving parts.
- Minimize independent decisions, not merely lines of code.
- Prefer ordinary language and established conventions.
- Prefer straightforward, recognizable implementations.
- Adopt familiar interactions wherever they suffice.
- Avoid incidental complexity, speculative abstractions and ceremony.
- Avoid configuration where a sensible derived default suffices.
- Avoid defensive machinery that conceals underlying defects.
- Reveal complexity progressively through curiosity and intention.
- Make simple things trivial without making sophisticated things impossible.
- Make the unusual possibilities accessible through ordinary mechanisms.
- Do not introduce a fundamental concept until at least two substantially different phenomena genuinely require it.

### Unity

**One meaning per concept, one authoritative source per fact. Obtain expressive power through composition rather than
specialization.**

- Maintain a minimal, coherent conceptual vocabulary through Orin.
- Interpret every named concept consistently throughout the system.
- Reuse existing concepts before naming new ones.
- Avoid synonyms for established concepts and overloaded terminology.
- Find common operations beneath apparently different phenomena.
- Prefer general composable mechanisms to bespoke algorithms.
- A property works wherever its prerequisites are satisfied, regardless of the kind of thing possessing it.
- Do not dispatch behavior by arbitrary categories when values and relationships can determine it.
- Keep forms, relationships and attention as the conceptual foundation.
- Treat landscape, body, thought and interface as manifestations within one experiential space.
- Derive secondary state rather than maintaining competing authorities.
- Keep ownership, placement and dependency distinct.
- Preserve semantic identity across representations, scales, interfaces and execution targets.
- Permit specialized representations without specialized semantics.
- Authored and inferred forms with identical values behave identically.
- Every way of editing a scene changes the same authoritative description.
- Maintain one canonical statement of project principles.

### Expression

**Describe the intended experience, not the machinery producing it. Maximize expressive power per unit of
specification.**

- Scene and score languages drive all authored appearance and behavior.
- Prefer declarative values, expressions and relationships over imperative procedures.
- Specifications should be as concise and closely aligned with artistic intention as possible.
- Express relationships directly rather than encoding their consequences.
- Describe a hand resting on a knee rather than prescribing coordinates.
- Use prototype-based archetypes with clone-and-modify semantics.
- A clone inherits its archetype except where explicitly overridden.
- Changes to an archetype propagate through inherited properties.
- Calculate sensible defaults from archetypes, context, relationships and knowledge of nature.
- Defaults remain independently editable, suppressible, replaceable and freezable.
- Inference assists the artist but never overrides artistic intention.
- Keep knowledge of nature in composable libraries, not hardcoded into the evaluator.
- Minimize hardcoded appearance and behavior algorithms.
- Make phenomena independently expressible apart from their usual causes.
- Prefer painted effects to physical simulations.
- Use simulation when it genuinely provides the simplest, most expressive or most convincing result.
- Compose complex natural phenomena from ordinary effects.
- Permit physically impossible but experientially convincing relationships.
- Treat realism as a resource, not a constraint.
- Preserve the ability to transform between otherwise unrelated forms.
- Preserve independent control of appearance, position, depth, scale, material, illumination and behavior where
  meaningful.
- Keep authored descriptions independent of hardware and execution strategy.
- Maximize the range of possible experiences without proportionally expanding the implementation.

### Economy

**Do only what attention demands, only when necessary, at the appropriate precision, on the appropriate processor.**

- Eliminate computation before optimizing computation.
- Prefer zero work to faster work.
- Derive dependencies automatically from expressions.
- Evaluate lazily according to actual demand.
- Partially evaluate and specialize expressions as soon as their inputs become known.
- Eliminate unused expressions, branches and intermediate results.
- Move invariant calculations outside repeated evaluation.
- An answer remains settled until a relevant dependency changes.
- Reevaluate only affected portions of the dependency graph.
- Do not mistake caching for eliminating unnecessary computation.
- Retain results only where dependencies, demand and measured reuse justify doing so.
- Exploit the fixed Eye and stable relationships to eliminate work.
- Derive visibility, support and precision requirements.
- Avoid evaluating invisible or perceptually irrelevant contributions.
- Preserve significant subpixel contributions such as stars.
- Calculate only the requested value, not every possible value.
- Choose representations appropriate to perceptual footprint.
- Preserve identity and aggregate appearance across changes in detail.
- Partition execution between CPU and GPU according to dependencies, parallelism, precision and measured cost.
- CPU and GPU execution preserve the same intended semantics.
- Avoid unnecessary transfers, synchronization and allocations.
- No perpetual rendering, polling or update loops without demand.
- An unchanged experience incurs no unnecessary computational cost.
- Time-dependent work runs only while its effects require evaluation.
- Keep interaction immediate through incremental, progressive and asynchronous evaluation.
- Measure actual CPU, GPU, memory and transfer costs.
- Judge optimizations against perceptual quality and continuity.

### Integrity

**Be correct, continuous, observable and recoverable. Make truth apparent and verify it through evidence.**

- Lean and loud rather than elaborate and defensive.
- Validate external values at their authoritative boundary.
- Make invalid states difficult to represent.
- Reject invalid relationships explicitly.
- Report dependency cycles by naming their participants.
- Never silently swallow unexpected failures.
- Never disguise unsupported behavior as successful execution.
- Distinguish expected invalid input from unexpected system failure.
- Report failures in ordinary, specific and actionable language.
- Preserve diagnostic detail without burdening ordinary interaction.
- Keep the last valid experience when possible, explicitly identifying stale state.
- Preserve authored work through failures and recovery.
- Avoid duplicated authorities and inconsistent state transitions.
- Make dependencies, provenance and evaluation costs inspectable.
- Explain why something appears, changes, disappears or costs time.
- Distinguish invisibility from unsupported specification.
- Preserve identity and quality through turns, zooms, edits, transformations and transitions.
- Test continuity in motion, not merely isolated screenshots.
- Verify behavior through focused automated tests.
- Verify visual quality through numerical comparisons and human inspection.
- Verify performance through measurements on relevant devices.
- Keep checks sufficiently inexpensive to run routinely.
- Prefer demonstrated correctness over elaborate assurances.

### Experiential intention

**Observer**

- Experience arises relative to the observing Eye.
- The experiencer is not fundamentally an object inside the world.
- The subjective body is itself an appearance.
- The first-person perspective is fundamental.
- Physical geometry serves subjective experience.
- Preserve freedom to depart from physical geometry.

**Naturalism**

- Aim for dreamlike naturalism.
- Make ordinary phenomena convincing enough that departures from nature become extraordinary.
- Understand nature well enough to evoke it economically.
- Nature supplies expectations; the artist determines experience.
- One convincing brushstroke can surpass a thousand exact calculations.
- Physical accuracy is neither necessary nor sufficient for beauty.

**Continuity**

- Forms arise, transform and dissolve.
- Avoid unnecessary discontinuities and replacements.
- Prefer meaningful continuous transformation to arbitrary crossfades.
- Preserve identity through changes in representation and detail.
- Ink is one appearance and manner of transformation, not a compulsory underlying physical substance.

**Beauty**

- Beauty is functional, not ornamental.
- Consider composition, light, color, typography, proportion, motion, sound, rhythm and empty space.
- Prefer restraint, quietness and sensitivity to context.
- Beauty must survive repetition and prolonged inhabitation.
- Judge the experience alongside implementation and performance.
- Never optimize solely for numerical metrics at the expense of experiential quality.

**Interaction**

- Make operating an extraordinary environment feel ordinary.
- Keep the experience itself primary.
- Expose only the interface currently needed.
- Let curiosity reveal progressively deeper capabilities.
- Make transitions between experiencing, exploring, editing and creating natural.
- The visitor need not understand the underlying philosophy.
- Preserve responsiveness, accessibility and user agency.

### Architectural direction

#### Conceptual model

**Person**

- form: anything that can appear
- relationship: one form depending on another
- attention: what is being experienced and how closely

**Author**

- object: named values with prototype-based variation
- expression: a value or relationship expressed declaratively
- scene: authoritative description of forms and relationships
- score: authoritative description of behavior through time

**Machine**

- node: a calculation whose value is its answer
- edge: an explicit dependency between nodes
- query: demand for a particular answer at a particular precision

**Governing rule.** Nothing is evaluated until demanded. An answer remains settled until a relevant dependency
changes.

**Responsibility**

- scene: owns authored state
- score: advances authored state through time
- evaluator: derives dependencies and specializes expressions
- execution: chooses representations and CPU/GPU strategies
- viewer: presents and interpolates without competing ownership
- monitor: observes without becoming an authority
- library: supplies archetypes and knowledge of nature

**Authoring**

- The picture, controls and source are views of one description.
- Direct manipulation, textual editing and AI-assisted editing operate on the same authoritative scene.
- Saving, undo, recovery and sharing derive from that description.
- No hidden alternative authoring model.
- No special behavior merely because a value originated from inference rather than explicit authorship.

#### Extensibility

**Preferred order**

- Express the phenomenon using existing values and relationships.
- Compose existing operations.
- Define or extend a library archetype.
- Generalize an existing mechanism.
- Introduce a new primitive only when genuinely necessary.

**New primitive requirements**

- Cannot be expressed adequately with existing primitives.
- Serves multiple substantially different phenomena.
- Has a precise and consistent meaning.
- Composes with existing mechanisms.
- Preserves artistic sovereignty.
- Has explicit dependencies and demand semantics.
- Justifies its conceptual and computational cost.

### Decision framework

**Questions**

- simplicity: Can something be removed instead?
- unity: Can an existing concept express this?
- expression: Can the author describe it more directly?
- economy: Can the computation disappear?
- integrity: Can we demonstrate that it works?
- purpose: Does this make the experience more beautiful or expressive?

**Optimization order**

- Eliminate the requirement if unnecessary.
- Eliminate independent decisions and duplicated state.
- Eliminate unnecessary concepts and mechanisms.
- Express the requirement declaratively.
- Eliminate unnecessary computation through dependencies and demand.
- Specialize and partially evaluate what remains.
- Select the appropriate representation and execution target.
- Optimize remaining measured bottlenecks.

**Tradeoffs**

- Simplicity means minimum total necessary complexity, not merely minimum implementation size.
- Generality is valuable when it removes mechanisms, not when it introduces speculative abstractions.
- Normality is the default, not a prohibition against innovation.
- Performance is experiential responsiveness as well as resource economy.
- Expressiveness means more possibilities from fewer primitives, not more options and settings.
- Robustness means correctness and recoverability, not concealing errors behind fallback machinery.
- Physical simulation is a tool, not a philosophical commitment.
- Beauty and continuity constrain computational approximations.
- Do not undertake speculative rewrites merely to satisfy a principle.
- Resolve tensions according to the project's purpose and demonstrated evidence.

### Standing agent instructions

- Treat these principles as standing design and implementation criteria.
- Apply them without requiring Shawn to restate them for each task.
- Consult the existing conceptual registry before introducing terminology.
- Understand existing mechanisms before proposing additional ones.
- Look for opportunities to remove entire mechanisms.
- Prefer changes that simultaneously simplify the system and increase its expressive power.
- Treat repeated bespoke solutions as evidence of a missing or underused common operation.
- Treat repeated computation as evidence of potentially unexploited dependencies or invariants.
- Treat duplicated state as evidence of unclear ownership.
- Treat verbose specifications as evidence of potentially inadequate archetypes or abstractions.
- Treat silent fallback as a potential integrity defect.
- Do not sacrifice experiential quality for architectural purity.
- Distinguish established architecture, intended direction and experimental proposals.
- Verify claims against actual implementation and measurements.
- Make deviations from these principles explicit and justified.
- Keep recommendations concrete, proportionate and actionable.

### Review

**Where a review starts.** With [the vision](review.md): is Arising closer to it, and what would bring it closest next?
What follows is the craft that comes after.

**Orientation.** Review for architectural, conceptual, expressive and computational economy as well as correctness,
reliability and beauty.

**Inspect**

- unnecessary concepts and terminology
- inconsistent interpretations of existing concepts
- unnecessary mechanisms and special cases
- multiple owners of the same fact
- redundant or independently maintained state
- hardcoded artistic decisions
- unnecessary authoring complexity
- missing archetypes or composable relationships
- physical simulation where painted effects suffice
- unnecessary evaluation and invalidation
- missed opportunities for partial evaluation
- inappropriate CPU/GPU partitioning
- unnecessary idle activity
- silent failures and misleading fallbacks
- broken continuity or identity
- departures from familiar interaction conventions
- degradation of experiential quality

**Report**

- Lead with the most consequential findings.
- Identify the violated principle and concrete evidence.
- Prefer remedies that remove complexity.
- Distinguish observed defects from speculative improvements.
- Quantify costs and benefits where measurable.
- Verify proposed simplifications preserve required behavior.
- Do not modify code during a review unless requested.

### Governance

**Canonical source.** Maintain one authoritative principles document. Other instructions reference it rather than
maintaining independently evolving formulations.

**Consumers**

- AGENTS.md
- CLAUDE.md
- Orin
- Phylomorph design document
- Arising implementation
- Lean and Loud review
- future design and implementation agents

**Relationship to existing documents.** These principles consolidate overarching intentions and decision criteria.
Detailed specifications, established architectural decisions and experimental findings remain in their respective
documents without duplicating the governing philosophy.

**Adoption**

- Reconcile existing principle statements against this document.
- Preserve meaningful requirements not captured by the consolidation.
- Remove redundant formulations after reconciliation.
- Distinguish aspirational architecture from implemented behavior.
- Adopt incrementally; this is not an instruction to rewrite the system.

### Provenance

- Shawn's original radical quality criteria
- Shawn's declarative and computational architecture principles
- Orin's conceptual and terminological economy
- meta/intention.md
- meta/design/arising.md
- meta/design/experience.md
- design/pages/model.ts
- design/pages/language.ts
- design/pages/runtime.ts
- design/pages/painting.ts
- design/pages/errors.ts
- meta/history/2026-12-24-lean-and-loud-codex.md

> I've deliberately separated the five canonical principles from their operational implications. The five should
> remain stable and memorable; the implications preserve the accumulated nuance for coding agents, architectural
> decisions and reviews. This is a consolidated proposal, not a repository modification or an assertion that every
> architectural aspiration is already implemented.
