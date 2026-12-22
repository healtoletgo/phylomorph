# Handoff, 2026-12-22: the Living Shore (the site's redesign)

**State.** Live on phylomorph.healtoletgo.com (home and /design/) and in the public artifact
"Phylomorph design" (91090208-371e-4583-a149-f3dd0e89ef0e). Main is clean, `npm run quick` passes,
design/test.js passes 11/11 (it takes about 100 s, by its own waits).

**What exists.** Shawn's spec "The Living Shore" (pasted in the session; its decisions in
meta/design/shore.md). `design/shore.ts` describes the world once (palette at dawn and dusk, ocean
colour by depth, mountains with lit and shadow faces, tree, water, reflections, the bank) and
renders both pages through `shell()`; `shore-client.ts` is its browser half (hour toggle, Top,
Contents, ink on water); `shore.css` its layout. The design document is now one file per page
(`design/pages/<id>.ts`, typed by `design/page.ts`, listed in `design/pages.ts`); `design/README.md`
says how to edit it; build errors say "Write instead:".

**Shawn decided today.** Dawn/Dusk as the hours; "Top" (not Horizon); the hour toggle and a GitHub
icon at the banner's top right, visible only at the top; Search over every page as in mkdocs; the
nav re-roots at the open part with "‹ Contents" to go back; no grass tufts; refined illustration,
not primitive. Rejected (critic's proposals that reverse the spec): a paper reading surface, a panel
behind the navigation.

**Next, in order.**
1. Visual defects: none open from the critic's list. (Done since: the phone's bank curve is a smooth
   spline; the phone's Moon sits lower, clear of the wordmark; the tree is cut paper, lit from the sea side; the rim lines are gone;
   the banner is lower without the tallest range; the Sun and Moon set and rise; search is in the corner.)
   Shawn's direction for the look: paper cut (flat layers, soft shadows, light from one side). Judge with a half-scale crop at both hours and on the phone.
2. Orin's follow-ups on the restructure, listed at the end of
   meta/reviews/2026-12-22-design-site-code.md (silent no-ops first: they break the error rule).
3. Self-host the fonts once Shawn accepts the look; water animation is undecided (none now).

**Lesson.** A merge whose branch reformatted files can silently take the branch's older copy of files
main changed since (git reported no conflict and reverted the refinement). After merging a
reformatting branch, diff the merged result against main for the files both touched.
