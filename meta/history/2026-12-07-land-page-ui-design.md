# Design 16 (draft): the Land page as one view with its controls on it

Shawn, 2026-12-07:
- easy to use on an iPhone: bigger, tactile controls, no text selection, no page zoom;
- one of the two views at a time, selectable;
- controls that apply to only one view show only there (Compression in the overview);
- every control usable in full screen: an overlay on the 3-D view, maybe one control at a time, opened by tapping an icon,
  so there is no page scrolling;
- the viewport's buttons become icons.

## Today
- A header and intro text, the overview canvas, a Compression row, the eye canvas, and a Sun row (‹ slider ›).
- Each canvas has Reset and Full screen text buttons.
- The page scrolls.
- Coming: Moon age and Moon latitude (design 14), Weather and Clouds (design 15).

## The design
**The page is the view.** One canvas fills the window (safe areas respected). Nothing scrolls, and nothing on it is
selectable text.

1. **View.** One choice: **Eye** (the person's eye) or **Overview** (the land from outside). It is a two-icon toggle,
   top left, the same everywhere. Each view keeps its own camera (turn, zoom, pan) when you switch away and back.
2. **The control bar.** A row of icons along the bottom edge, over the view, one per control:
   - Sun;
   - Moon age;
   - Moon latitude;
   - Weather;
   - Clouds;
   - Compression (overview only).
   
   Tapping an icon opens **that control's panel**: one wide slider with ‹ › step buttons and its label and value, just
   above the bar. **One panel at a time.** Tapping the same icon, or tapping the view, closes it. Dragging on the view
   still turns and looks. A control that doesn't apply to the current view isn't in the bar.
3. **View actions**, top right as icons: Reset (the view's camera) and Full screen.
   - Full screen uses the Fullscreen API where it exists.
   - iPhone Safari has none for a canvas, so there the page itself is already the full window. A home-screen web-app
     manifest (`apple-mobile-web-app-capable`, standalone) hides the browser's chrome when opened from the home screen.
4. **About.** The header's title and intro move behind an ⓘ icon (top right), shown as a sheet over the view.
5. **Touch.**
   - Every target is at least 44×44 pt.
   - Slider thumbs are about 28 pt with a wide track hit area.
   - The ‹ › buttons repeat while held.
   - `user-select: none`; `touch-action: none` on the view (its own drag and pinch); the viewport meta stops page zoom;
     no double-tap zoom.
   - A short haptic-like press state (scale and colour) on every icon.
6. **Icons.** One set of plain line icons drawn in the page (inline SVG), in the ink's colours, with an aria-label each.
   The panel always shows the control's word, so the icon is never the only name.

## Not in this design
- Landscape/portrait layouts beyond "the bar runs along the bottom".
- Keyboard shortcuts.

## Language check
- **Words:**
  - **View**, with its two values **Eye** and **Overview** (today's "the person's eye" and "the overview"); one word for
    the choice;
  - **control**: a named setting, one icon and one panel;
  - **panel**: the open control;
  - **Reset** and **Full screen** kept;
  - **About**.
  
  No new words for sliders.
- **Kinds:** control, with one verb set for every control: open, set, step, close. View actions (Reset, Full screen)
  belong to the view.
- **Kernel:** a control is (name, icon, value, range, step, views it applies to). The bar is the list of controls for the
  current view. A new control is one row of data, with no new layout.
- **Second paths:**
  - The intro text moves into About; it must not also stay on the page.
  - The canvas buttons' old text versions are removed.
- **Holes:** a control that is not a number (Weather's day number with ‹ ›; a later choice control) still fits the one
  form: a value with steps.

## Changes after orin's review (2026-12-07, verdict ACCRETING)
- **The study pages' one form.** The shell (one full-window canvas, the controls, one panel, the actions, About) and a
  single `control(...)` built from data live in studies/study.ts and studies.css. `choice`, `slider` and `press` go once
  nothing calls them. Land migrates first; ink.ts (10 calls) and plant.ts (6) migrate as each is touched.
- **A control** is (name, icon, aria-label, kind, value, steps, views). Its kind is **number** (range, step) or **choice**
  (a list of values, stepping through them). Weather and View fit the same form.
  - `views` is a list: Sun and the Moon and Weather controls apply to both views; Compression applies to Overview only.
  - A control's value is shared across views. The camera belongs to the view.
- **View is a choice control** (Eye, Overview) in the data. It is placed top left, apart from the bar, because it is the
  mode; it is absent on pages with one view.
- **One panel at a time** is a touch-layout constraint, not a rule of the language.
- **About opens a panel**, the same word; "sheet" is cut. It is a page action in the top-right row. Reset ("the view's
  camera") and Full screen are view actions in the same row.
- **One registry** for name, icon and aria-label together.
- **In the same commit:** delete the old text buttons, the intro on the page and the Sun row; the intro moves into About.

## Addition (Shawn, 2026-12-07): Diagnostics
A page action, **Diagnostics** (the ordinary word), shown as an icon in the top-right row beside About. It opens a panel,
the same panel form, holding the page's state as plain text, with a **Copy** button that puts the text on the clipboard.
It was built before design 16 as a stopgap; when design 16 lands it becomes one of the page actions. It was not reviewed
by orin before building; orin reviews it at the merge of design 16.

## Addition (Shawn, 2026-12-07): cyclic controls
A number control may have a **cycle**, its period: the Sun's is one day, the Moon age's 29.5 days. A cyclic control is
drawn as a **ribbon** that slides under a fixed centre mark, with its value's labels (hours for the Sun) passing by. It
is dragged continuously in either direction, forever, for as many cycles as you like. The value keeps counting, and the
part that reads it takes it modulo the cycle, so there is no jump at the wrap. A flick keeps it gliding a short way and
it eases to a stop. ‹ › still step. A control without a cycle stays a bounded slider. This is one more field of the one
control form (`cycle?`), not a new kind.

## Addition (Shawn, 2026-12-07): the heading and tilt readout
A small, graphical, read-only readout in the bottom bar, at its right end, for views with a camera that turns.
- **Heading:** a compass ring that turns with the view, its N marked in gold, plus E, S and W as small ticks or letters;
  the top of the ring is where you look.
- **Tilt:** a short arc beside it, with the horizon as a line and a needle at the view's tilt, from −90° to +90°.
- Both are drawn as thin ink lines in the page's colours, with no numbers by default. Tapping them shows the degrees
  for a moment.
- It reads the view's camera (turn, tilt) each frame it is drawn. It sets nothing, so it is not a control: there is no
  icon, no panel and no URL state. In the Overview it shows the heading only.
- Word: **heading** (the ordinary navigation word for the direction you face); **tilt** (already the camera's word).
- **After orin's review:**
  - **Kind:** a **readout** is a new kind: output, not input, and not a control. It is logged in the ledger.
  - **Words:** the angle you face stays **turn**, the existing hash and camera word, so "heading" is not used. The readout
    is the **compass** (it shows the turn) and the **tilt** (the view direction's angle above the horizon, derived from
    the camera's at and to, with `tilt` the name wherever it is computed).
  - **Form:** "tap shows degrees" is cut. There are no numbers; the drawing is the readout.

## Change (Shawn, 2026-12-07): About holds Diagnostics
There is one entry point for information about the view: **About** (ⓘ). Its panel shows the About text first, then
Diagnostics below it, reached by scrolling within the panel. The Copy action there is an icon button (copy glyph,
aria-label "Copy"). The separate Diagnostics icon is removed. This removes a page action; it adds none.

## Change (Shawn, 2026-12-07): compass and tilt become view actions
The readout kind is removed. The compass and the tilt are **view actions**, like Reset: buttons on the same button
background as the other icons, in the bottom bar's right end. Each one draws its state as its icon.
- **Compass:** bold and symbolic. A ring with a bold N needle or wedge pointing to north, and at most three small
  ticks for E, S and W. Tapping it turns the view to face north (turn 0), easing over about 0.3 s.
- **Tilt:** one dimension, so one bold mark. A horizon line with a bold needle at the view's tilt. Tapping it levels
  the view (tilt 0), easing the same way.
- **Style:** the strokes match the other icons' weight. No fine detail.
- **Overview:** the compass only.

This removes a kind (readout) and adds two view actions that sit beside Reset. "Readout" leaves the ledger.

## Change (2026-12-07): the Eye's lens is set on the screen's longer side
The Eye's lens angle (60°) applies to the screen's longer side. On a portrait phone it was set on the width, which made
the view about 88° tall: a wide-angle stretch that bends clouds and the sun near the top and bottom as the view tilts.
Now a portrait phone sees 60° top to bottom and about 37° across, and landscape is as before. Zoom still scales it.
