# Form Language 0.2: a natural-form language for painting scenes, written as the V8 coastal scene

Files kept unchanged as Shawn downloaded them (2026-12-13), from a design conversation outside this repo. None is code we run.

Start with the handoff:

- [`phylomorph-form-language-handoff.yaml`](phylomorph-form-language-handoff.yaml): the full handoff. Its parts are the intent and constraints in Shawn's words, the current design (Form, Space, Value, Expression, Matter, the fixed Eye), the primitives, the text language, graphical authoring, the runtime, the V8 reconstruction, the adversarial reviews, how the design evolved, and open implementation questions. Every claim is tagged as a user decision, a working proposal, historical or unresolved. Its appendices embed `v8-0.2.form`, its notes, the earlier `v8.form` and the original V8 handoff.
- [`phylomorph-form-language-research-archive.yaml`](phylomorph-form-language-research-archive.yaml): the companion archive. It holds the earlier research dossiers (the problem, prior art, secondary research, a synthesis) and worked experiments (the V8 worked examples and the language 0.1 numerical experiment), all embedded with their checksums. It is historical evidence, not syntax.

The scene and its notes, also embedded in the handoff:

- [`v8-0.2.form`](v8-0.2.form): the whole V8 coastal world (the scene at /coastal/) written in a proposed language. It includes the coast, the relief controls and summits, the river sections, the rocks, the trees, the woodland patches, the grass, the ocean, the sky and the 20 views.
- [`v8-0.2-notes.md`](v8-0.2-notes.md): the contracts each catalog form would need, how editing and ownership work, the order of evaluation, and what was and was not checked.

The numbers were transcribed from [`docs/phylomorph/coastal/v8/phylomorph_v8_handoff.yaml`](../../../docs/phylomorph/coastal/v8/phylomorph_v8_handoff.yaml), and the notes say they match to under a millimetre. No parser, checker or renderer for this language exists yet.

Status, from the handoff: Shawn considers the direction (Form and Space, the fixed Eye, ordinary expressions, parts that can be selected, the UI and text editing one document, no feedback loops, reparenting done by the editor) good enough to proceed. Grammar, IDs, type contracts and the catalog algorithms are still provisional, to be refined while implementing.

Why it is kept: it is one concrete answer to the questions in [landscape-language-problem.md](../landscape-language-problem.md). It shows forms nested as parts, `where` as a space every form has, ordered parts for courses and coastlines, dependencies between outputs rather than whole forms, generated populations next to hand-placed items, and views as turns of a fixed eye. Judge the details against the language principles as they are built.

The same files are also in dharmatiles, at `reference/form-language/`.
