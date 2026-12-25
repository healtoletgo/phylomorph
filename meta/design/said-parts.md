# What you say becomes part of the scene

*Built 2026-12-25 (`src/arising/added.js`). Move 1 of the fourth review (`meta/vision-log.md`).*

A line that makes a thing is **added to the scene's own source**, and the scene is read again.

- `part memory = words { text = "we swam here" }` adds that part. It is the line the scene's file would have, with no new
  syntax. `part` with a name the scene has already is refused, as in the file.
- `words { … }` or `mushroom { … }` with no name is the same line with a name worked out: `words1`, `mushroom2`. The answer
  gives the whole line, so the name is known. No number is used twice.
- One with no `where` stands before whoever says it (`src/arising/room.js`): whole in the picture, on dry land, with nothing in
  the way, at a distance that suits its height. Words with no height look as high wherever that is. The place is written into
  the line, so it stays there.
- From then on the name means that thing: `becoming { from = memory; to = stars }`, or `part b = words { …; where =
  memory.where }`.
- The source with its added lines is evaluated whole, and compared with the world as it stands. What is new is given to the
  layer that draws it. The scene's own checks and errors apply, and there is one path for every kind.
- Words, rocks, round things (a mushroom) and plants. A plant is as big as its kind grows unless it says. Whatever else a line
  would change in the world (a person, the ground) is refused, for its layer can't take additions yet.
- An added plant is laid out by itself in a worker, goes after the file's own in every buffer, and is drawn among them by how
  far it is (`plants-added.js`). A plant that becomes something lets go of its leaves and goes back into the ground, with its
  shadow, and grows again (`plants-stand.js`). Grass isn't cleared round an added trunk, and its leaves don't fall in autumn.
- The answer says how far it stands, and if it is in a rock or the water, behind something, or out of the picture.
- **It lasts.** The added lines are kept on the device, for each scene, as private notes are. When the page opens they are
  read again after the scene has shown, and are in the history at the time they were said. One that no longer reads is
  reported with its error, and kept.
- **It can be taken away.** Its line in the history has a button, “Remove”. The thing goes, its line stays in the
  history, since it was said, and that it was removed is a line too.

## What it costs
The scene is read in a worker (`src/arising/reader.js`), so no picture waits on it. On this Mac the first line is answered in
0.7 s and each after it in 0.1 s, and the longest wait between two pictures is about 60 ms. With nothing added, nothing is loaded
or read at the opening. What the worker answers follows only from what it is asked, so one that fails is ended and replaced.

## Language check
- Words: none new in the language. “Remove” is a new action's label; processes have “Stop”, notes have “Delete note”.
- Kinds: `part` in a line, as in a file. A leaf (`weather`, `becoming`) said alone still acts at once and is not added.
- Kernel: unchanged. `readLine` stops knowing about words.
- Second paths: closes one, words' own list. The build and the page then read a scene by the same evaluator.
- Holes: trees, people and seeds can't be added; a part can't be changed in place (remove it and say it again); an agent can't
  remove one, as only the button does; a part that
  another added part names can't be removed before that one.
