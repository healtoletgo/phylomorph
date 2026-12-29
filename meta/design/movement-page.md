# The movement page: its viewing area

Shawn, 29 December: the list is fine; the viewing area is confused. "It doesn't actually show both poses … sometimes there's only one pose
selected … icons up at the top, and then a whole bunch of icons across the bottom, and then the pose doesn't seem particularly labeled."

## What was wrong

Looked at in seven states, at 1400 × 850 and at a phone's width.

1. **It never says what you are looking at.** The pose's name was 13 px, under two rows of controls, in front of a web address.
2. **A move has two poses, and only one was named.** The one it came from was kept by the program and shown nowhere, so the slider ran from
   nothing to nothing.
3. **Controls stood where there was room, not by what they act on.** *Other side* and *Variants* change the pose; *Pace*, *Play* and
   *Side by side* are of the move; *Go on by itself* is neither. They shared two rows.
4. **Two equal blue sliders, one over the other,** were the pace and the time.
5. **Before the first move there was a slider of 0.0 seconds** and a button that did nothing.
6. **What is for the workshop was in front:** milliseconds of drawing, a licence cut in half by the edge.
7. **Twenty-two numbered buttons** said nothing of what they would do, and ran off the side.
8. **An icon said what it was only after a second of holding still over it.**
9. **The body filled half the height** of the stage.

## The design

**The stage says what it shows, and the bar under it is the move, from one pose to the other.**

- **Top left, the title:** what the body is doing. For a pose its name, "To Warrior II" until it gets there; then a quiet line: its other
  names, and how it is known ("from 452 takes by 100 people"). For a take what is done in it; for the camera, *Webcam*. Under a pose's title are
  the two controls that change the pose: *Other side*, and its variants, a list with a step either way.
- **Sources** opens over the stage: licences, credits, addresses and recordings. Closed, it takes no room.
- **Top right, how it is looked at:** figure, mirror, close-ups; then, apart, *Copy*. The milliseconds go; Copy has them.
- **Under the stage, the bar, the same for all that has a time:** play, a slider, how far of how long, the pace.
  For a move its two ends are **stills of the two poses, with their names**, and between the names what it goes by, if anything. A still is the
  body itself, drawn by the stage. Pressing either shows that end of the move. *Go back* goes to the pose it came from. A move that set off
  from the middle of another says "On the way to …" there, and its still is of the body as it was; side by side starts from the whole pose, and
  says so.
- **Before the first move** the bar has only the pose that the body is in, and says: "Pick another pose in the list, and the body goes to it."
- **On the bar at its right,** in words too where there is room: *Side by side*, which compares ways of this move, and *Go on by itself*.
- **The pace is a choice,** ¼× to 4×, not a second slider, and a take has it too.
- **Every icon names itself at once,** on hover and on the keyboard's focus.
- **Space** plays and pauses, unless a control that uses it has the focus (as in Bell & Silence). Escape closes the sources.

**The look is Bell & Silence by night,** with its colour jobs: forest grounds, sand ink, sage controls, lake blue for what is selected and for
focus; one filled round button, *Play*, for the main act. The list keeps its layout and takes the colours.

## In-between poses

Shawn, the same day: some poses "aren't really poses in their own right … maybe by default the filter filters them out". 111 of the 463 are
what a body passes through ("Stepping, elbows bent"), picked by hand from their names: `IN_BETWEEN` in `names.ts`. The list, the random button and
*Go on by itself* leave them out; the count says how many of them match what is sought; the filter's *In-between poses*, under *Also show*, brings them in. Ways still
go through them.

## The address

Shawn: "it would be nice if the page took URL parameters … you can give me links to particular poses and transitions". The address says what the
page shows, and is kept true as it changes, so what is in the bar of the browser is the link.

| | |
|---|---|
| `pose` | the pose, by its name; `, other side` after it for that |
| `from` | the pose it came from: the move is played from there |
| `take` | a take, by its source and file: `accad/Female1_A07_Crouch` |
| `at` | stopped so many seconds from the beginning; without it, played. A move that began in the middle of another is written without it |
| `pace` | 0.25, 0.5, 1, 2 or 4 |
| `on` | what is ticked: `figure`, `mirror`, `closeups`, `sides`, `wander` |
| `look` | from where: degrees round the body, degrees up, metres off |

`http://127.0.0.1:4747/?from=Mountain&pose=Warrior+II&at=0.6`. What an address asks wrongly is said on the page. The webcam has no address: a link
never opens a camera.

## Language check

- **Words:** new on the page: *Sources* (was "Where this comes from"), *Go back*, *In-between poses*. Copy has the address
  too. In code: `Ends`, `still`, `IN_BETWEEN`.
- **Kinds:** a pose's move, a take and the ways side by side all use one bar (`Timed`). The camera has no time and no bar.
- **Kernel:** nothing. A still is the stage's own drawing of a pose.
- **Second paths:** going to a pose is one act, from the list, the random button, a variant, the other side, *Go back* or the address.
- **Holes closed:** pace works on takes; the start of a move can be seen; any state but the camera's can be linked to. **Left open:** a take's
  ends have no stills; the search and the filter are not in the address; which ways are shown side by side is not either.

Orin reviewed the design before it was built. Not taken: one ending for all (takes and side by side repeat, a move stops), as nobody asked for it.
