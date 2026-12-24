# Processes: what is going on

Status: a design, 2026-12-24. Orin sent the first draft back and approved the second with changes, all taken here. Four questions wait for Shawn. Nothing here is built.

Decided by Shawn, 2026-12-24: a **score** is what is written and a **process** is what is running, and there is no *script*; several processes may run at once, with one owner for each thing they move; a view is where you face, and does not keep its hour.

## The four parts

| Part | What it is | Lasts |
|---|---|---|
| **Scene** | The forms, and their state now: date, hour, weather, growth, moons, look, what a body shows | Written; its state changes when someone or a process changes it |
| **Gaze** | Where you face, how wide you see, and the lens. A `view` in the scene is a written gaze | Not kept in the scene |
| **Consciousness** | Notes, messages, the selection, and the processes going on | The visit; notes are saved |
| **Process** | A score being played | Until it ends or is stopped |

Wind, clouds and the people's yoga are the scene's own life. A process is something someone began, and can stop.

## A score

A score is a list of leaves, played in order:

```
score { name = "Settling"; contents = [
  hillside,
  bell {},
  silence { duration = 30s },
  breathing { count = 6 },
  bell {}] }

score { name = "A bell now and then"; repeat = forever; contents = [bell {}, silence { duration = 600s }] }
```

- `contents`: one leaf or more; a score may hold scores. A `shoot` is refused: it is a menu.
- `repeat`: how many times it is played, a whole number of 1 or more, 1 unless said. `forever` is a number of the prelude's: until it is stopped. A part after one that is `forever`, or a `repeat` over 1 round one, is refused, since it could never begin.
- A `name` is needed where a person picks the leaf, on a seed and in `scores`; in `contents` it may be left out.
- A practice pressed by itself is a score of one part, so there is one way to run anything with a length.

Two new leaves:

- `silence { duration }`: nothing begins for that long. `duration` is over 0.
- `passing { rate = 1000 }`: the day passes at `rate` seconds for each second; below 0 it runs back, and 0 is refused.

### Time

| Part | Its length |
|---|---|
| `silence` | `duration` |
| `breathing` | the drop's coming, `count` breaths, one of rest, and the drop's gathering and going home |
| `attending` | a breath, times `breaths`, times the things in `on` |
| `walking` | `count` × `interval` |
| `becoming` | until its drops are home |
| `score` | its parts' lengths, times `repeat` |
| a bell's stroke, a `passing`, a state (`view`, `moment`, `weather`, `look` ...) | none: the next part begins with it |

- **Length comes from what is written**, never from what happens to be in view. So every stroke is known ahead.
- A score ends when its last part with a length ends. One with no such part ends when nothing it began goes on: a bell when its ring dies, a `passing` only when stopped. When a score ends, everything in it ends.
- A bell's ring and the last footprints hold nothing up and own nothing. Drops sent home early hurry, and a new becoming's drops wait for them.
- A `passing` goes on beside the parts after it, until another `passing` or the end of its score.
- A repeat whose run takes no time is refused.
- **What a state sets is true at once.** The glide there, five seconds for an hour, is only the picture catching up: it delays no part and ends no process. The glide follows the value as it now is, a passing hour included. When you take a thing in mid-glide, it goes on from where the picture is.
- A part whose thing is out of sight (the sun at night) passes as silence of its length, and Messages says so. A score left with nothing but parts passed over ends.

### Where scores are

On a seed, as leaves are now; in the world's own list, `scores = [ ... ]`, beside `views`; and in the prelude's list of the same name, for any scene: time passing at 1×, 60×, 1,000×, −1,000× and a day in a minute (1,440×), a breathing, a bell. The build puts the prelude's list and the world's in the scene's data, and the page shows both in one menu. That is the control the practices lack today.

A bell and a breathing start from a stone. Begun from the menu, they use the nearest seed's. In a scene with none, the bell only sounds, and the drop begins where it hangs.

## A process

```
{ score, began, pausedAt, paused, parts }
```

`pausedAt` is when it was paused, or nothing; `paused` is how long it has been paused before. `parts` holds what each part found when it began (the gaze, the stone, how the drops pair), so two processes of one kind never share it.

Four verbs, the same for every process: **begin, pause, resume, stop**. Stop is graceful, as now.

**A process is given its time.** Consciousness has the one clock. A process's time is now, less when it began, less what it was paused. No practice reads `performance.now`. So a hidden tab, a slow picture and a pause all come out right, and holding the clock for a measurement holds everything.

**A bell is sounded ahead**, up to 90 s, as now. Pausing or stopping takes back the strokes that have not sounded; one that is ringing rings out.

**Each kind answers four things:** how long it lasts, what it takes, what begins between two times (strokes, rings, states), and how it looks at a time.

## One owner for each thing

| Kind | Needs, and ends without | Uses, and goes on without |
|---|---|---|
| `passing` | the hour | |
| `breathing` | the breath | the gaze |
| `attending` | the light, the breath | the gaze |
| `walking` | the steps | the gaze |
| `becoming` | the drops | the gaze |
| `bell` | | the light, the gaze |
| a state | what it sets | |

- **A process takes everything its parts need and use once, when it begins.** What it loses it does not get back.
- **The newest takes a thing**: the process begun last, not the part. But none takes what it only *uses* from one that *needs* it. So a bell now and then never puts out an attending's light.
- **You are the newest whenever you act.** Turning your head takes the gaze, moving the hour takes the hour, selecting a thing takes the light. This one rule replaces today's `others`, `yield` and `unpin`.
- A part that loses what it needs passes as silence. If that leaves only silence ahead, the process ends. Messages says what took it.
- When an owner ends, the hour and the gaze stay as they are, the light goes out, the breath stills, and the drops go home.
- A paused process keeps what it owns until another takes it.

So a breathing may go on while the day passes and a bell sounds now and then. Two breathings may not, nor a breathing with an attending: there is one breath, and the page counts one. (That an attending needs the breath is new; today only the breathing moves the wind.)

## In Messages

Messages stays a log of what happened. After its last entry, always in view, is one row for each process, the newest last:

> **Ten breaths** · breath 4 of 10  [Pause] [Stop]
> **Time passing** · 1,000×  [Pause] [Stop]

- The rows are state, not entries. Beginning, ending, being stopped and losing a thing are each one entry in the log.
- A screen reader hears the log and the breath's words, not the rows' counting.
- Escape stops the newest. Pressing a practice in the picture stops it, as now. The play button begins a `passing` or pauses it, and Breathe begins a breathing or stops it: both use these verbs, with no state of their own.
- **An error in one process** stops that process, shows the failure bar with its name and the whole story, and leaves the others going. The layers share one drawing loop, so each process is caught by itself; an error of the GPU's is still the whole page's.
- A reload begins with none going. A scene cannot begin one by itself: a person does.

## What it replaces

`practices.js` and its special cases; the five practices' own clocks and `start`, `letGo`, `yield`, `going` and `stage`; the ring's clock in `attention.js`; `clock`, `rate` and `play` in `viewer.js`; the Breathe button's state; and `stop` in `motion.js`, by which any glide ends the day's playing. Following the Sun or Moon stays a setting of the gaze, and ends when anything takes the gaze. "Day in a minute" becomes a `passing`. "Sun sweep", noon to dawn and back, is not a rate: it goes (question 4).

`view` in the page splits into `gaze` and the scene's `state`. A saved view and a note keep the gaze alone, and `moment()` in `clock.js`, which picks what to save, is renamed: a moment is a date and an hour. Notes saved before this carry an hour: it is ignored, and a message says so once.

## Language check

- **Words.** New in the language: `score`, `contents`, `repeat`, `forever`, `silence`, `duration`, `passing`, `rate`, `scores`. `score`, `contents` and `silence` mean what they mean in Bell & Silence. There, `repeat = 4` is *up to* 4, as many as fit, since a score is given a duration; here it is 4. `duration` is a silence's alone here; there a score has one too. Its `rate` is a heart's beats. New on the page: process, pause, resume, stop. `interval` stays start to start and `hold` a pose's.
- **Kinds.** A leaf is a state, something played (a practice, a silence, a passing, a score) or a shoot. Any but a shoot may be put in a score, repeated, listed and reused with `let`.
- **Kernel.** Three prelude forms and a number, `forever`. One new mechanism: `scores`, a list the prelude may have as well as the world. The page loses several ways to start and stop for one.
- **Second paths.** `bell { count = 3; interval = 12s }` and a repeated score say one thing two ways (question 1).
- **Holes left open, on purpose.** A score given a duration, and a silence that fills it (`"fill"` is kept for that); lengths by chance; speech and pictures as parts; two becomings at once; scores made on the page; processes kept over a reload.

## Build, each about 45 minutes and shippable

1. The score's clock, a pure function with tests: which part is on at a time, what begins between two times, and when it ends.
2. Practices are given their time. Pause works underneath; nothing looks different.
3. Processes and owners, in place of `practices.js`. Several may go on at once.
4. The rows in Messages, with Pause and Stop.
5. `passing` replaces the page's own playing.
6. `gaze` and `state` split; saved views lose their hour.
7. `score`, `silence`, `scores` and the menu; the bell's `count` goes, if Shawn agrees.

Done when: a breathing, a passing and a repeated bell go on together; the bell leaves an attending's light alone; each pauses, resumes and stops from Messages; a paused bell stays silent; and an error raised in one leaves the others going.

## Questions

1. **Should a bell lose `count` and `interval`?** Recommended: yes. One stroke is a bell, and a score repeats it, as in Bell & Silence. Breathing and walking keep `count`, because it shapes what is drawn: the circle's share and where the steps end. It changes a form approved today, so it is its own decision. Orin agrees.
2. **Gaze or orientation, in the code?** Shawn said orientation. Recommended: `gaze`, which eight of the page's files already use for exactly this, because Orientation is the bar's name, and the bar also moves the hour. Orin agrees.
3. **Does your own act end a process, or only take the thing from it?** Recommended: as written. Turning your head never ends a practice; moving the hour ends a `passing`. Orin agrees.
4. **May "Sun sweep" go?** Recommended: yes. A `passing` with the gaze following the Sun shows the whole day.
