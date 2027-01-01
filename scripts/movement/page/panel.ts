// The webcam's part of the page: the camera is open while it is shown, and what is seen can be recorded.
import type { Body, Pose } from '../../../src/arising/body.ts';
import type { Elbows } from '../elbow.ts';
import type { Face, facer } from '../face.ts';
import type { Point } from '../points.ts';
import { relaxing } from '../relax.ts';
import { retargeter } from '../retarget.ts';
import { element, iconOf, say, words } from './messages.ts';
import { type Camera, camera, recording } from './webcam.ts';

/** what a recording is read with: where an elbow is by its hand, how the body stands at ease, for what is not seen, and its face */
export interface Reading {
  elbows: Elbows;
  stands: Pose;
  faced: ReturnType<typeof facer>;
}
export interface Live {
  faced: Reading['faced'];
  camera: Camera;
  relax: ReturnType<typeof relaxing>;
  retarget: ReturnType<typeof retargeter>;
  follow: ReturnType<typeof following>;
  record: ReturnType<typeof recording> | null;
}

/** over how long a face follows what is seen, and goes back to being at ease when it is not, ms */
const [FOLLOWS, EASES] = [35, 400];
/** the face as it is shown: on its way to what is seen, or to being at ease */
function following() {
  const face: Face = {};
  let looked = 0;
  return (seen: Face | null, now: number): Face => {
    const by = 1 - Math.exp(-(now - looked) / (seen ? FOLLOWS : EASES));
    looked = now;
    for (const name of new Set([...Object.keys(face), ...Object.keys(seen ?? {})]))
      face[name] = (face[name] ?? 0) + ((seen?.[name] ?? 0) - (face[name] ?? 0)) * by;
    return face;
  };
}
/** what is not seen, in words, by its nearest part to the trunk */
export function unseen(relaxed: readonly Point[]): string {
  const out: string[] = [];
  const all = new Set<string>(relaxed);
  if (all.has('nose')) out.push('head');
  if (all.has('hip.L') && all.has('hip.R')) out.push('hips');
  for (const [side, own] of [
    ['L', 'left'],
    ['R', 'right'],
  ] as const)
    for (const limb of [
      [`elbow.${side} ${own} arm`, `wrist.${side} ${own} forearm`, `knuckle.index.${side} ${own} hand`],
      [`knee.${side} ${own} leg`, `ankle.${side} ${own} shin`, `toe.${side} ${own} foot`],
    ]) {
      const first = limb.find((one) => all.has(one.slice(0, one.indexOf(' '))));
      if (first) out.push(first.slice(first.indexOf(' ') + 1));
      else if (limb[0]?.startsWith('elbow') && all.has(`tip.index.${side}`)) out.push(`${own} fingers`);
    }
  return out.join(', ');
}
export function cameraPanel(
  body: Body,
  reading: () => Promise<Reading>,
  on: { opened: () => void; closed: () => void; recording: (now: boolean) => void; kept: () => Promise<void> },
) {
  const [recordButton, nameField] = [element<HTMLButtonElement>('record'), element<HTMLInputElement>('name')];
  let live: Live | null = null;
  let asked = 0;
  let starting = 0;
  const seeing = (now: boolean, said: string): void => {
    element('picture').hidden = !now;
    element('recording').hidden = !now;
    element('seen').textContent = said;
  };
  const recordingIs = (now: boolean): void => {
    iconOf(recordButton, now ? 'stop' : 'record', now ? 'Stop and keep' : 'Record');
    on.recording(now);
  };
  function stop(): void {
    asked++;
    if (!live) return;
    if (live.record) say(`The recording of ${live.record.frames()} frames was not kept: the camera was closed.`);
    live.camera.stop();
    live = null;
    seeing(false, 'The camera is closed. Press Webcam to open it.');
    recordingIs(false);
    on.closed();
  }
  function open(): void {
    if (live || (starting && starting === asked)) return;
    const mine = ++asked;
    starting = mine;
    seeing(false, 'The camera is opening…');
    // (the camera last: one that is open is always shown)
    reading()
      .then(async (read) => [await camera(), read] as const)
      .then(([opened, { elbows, stands, faced }]) => {
        // (something else was chosen while it started)
        if (mine !== asked) return opened.stop();
        on.opened();
        live = {
          camera: opened,
          faced,
          relax: relaxing(body, stands, elbows),
          retarget: retargeter(body),
          follow: following(),
          record: null,
        };
        seeing(true, '');
      })
      .catch((error: unknown) => {
        say(words(error));
        if (mine === asked) seeing(false, 'The camera did not open. Press Webcam to try again.');
      })
      .finally(() => {
        if (starting === mine) starting = 0;
      });
  }
  recordButton.onclick = () => {
    if (!live) return;
    const name = nameField.value.trim();
    const made = live.record;
    if (!made) {
      if (!/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(name)) {
        say('Give the recording a name first: letters, digits, spaces, "-" or "_".', 'note');
        nameField.focus();
        return;
      }
      live.record = recording(name);
      recordingIs(true);
      return;
    }
    const holder = live;
    made.rename(name);
    recordButton.disabled = true;
    // (the camera goes on while it is sent, and those frames are not in it)
    const sent = made.frames();
    made
      .keep()
      .then(async (file) => {
        say(`Kept ${file} (${sent} frames) with the takes, under webcam.`, 'note');
        holder.record = null;
        recordingIs(false);
        await on.kept();
      })
      // (the recording goes on, so that it can be kept under another name)
      .catch((error: unknown) => {
        say(`The recording is not kept: ${words(error)} It goes on. Press "Stop and keep" to try again.`);
      })
      .finally(() => {
        recordButton.disabled = false;
      });
  };
  return { live: () => live, open, stop };
}
