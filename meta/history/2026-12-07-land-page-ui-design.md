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
