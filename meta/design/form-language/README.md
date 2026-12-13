# Form Language 0.2: a proposed natural-form language, written as the V8 coastal scene

Two files, kept unchanged as Shawn downloaded them (2026-12-13). Both are an outside analysis, not code we run:

- [`v8-0.2.form`](v8-0.2.form): the whole V8 coastal world (the scene at /coastal/) written in a proposed language. It includes the coast, the relief controls and summits, the river sections, the rocks, the trees, the woodland patches, the grass, the ocean, the sky and the 20 views.
- [`v8-0.2-notes.md`](v8-0.2-notes.md): the contracts each catalog form would need, how editing and ownership work, the order of evaluation, and what was and was not checked.

The numbers were transcribed from [`docs/phylomorph/coastal/v8/phylomorph_v8_handoff.yaml`](../../../docs/phylomorph/coastal/v8/phylomorph_v8_handoff.yaml), and the notes say they match to under a millimetre. No parser, checker or renderer for this language exists yet.

Why it is kept: it is one concrete answer to the questions in [landscape-language-problem.md](../landscape-language-problem.md). It shows forms nested as parts, `where` as a space every form has, ordered parts for courses and coastlines, dependencies between outputs rather than whole forms, generated populations next to hand-placed items, and views as turns of a fixed eye. Read it as a proposal to judge against the language principles, not as a decided design.

The same two files are also in dharmatiles, at `reference/form-language/`.
