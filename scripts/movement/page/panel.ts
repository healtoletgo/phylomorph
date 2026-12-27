// The webcam's buttons: open and close the camera, and record what is seen.
import type { Body } from '../../../src/arising/body.ts';
import { retargeter } from '../retarget.ts';
import { element, say, words } from './messages.ts';
import { type Camera, camera, recording } from './webcam.ts';

export interface Live {
  camera: Camera;
  retarget: ReturnType<typeof retargeter>;
  record: ReturnType<typeof recording> | null;
}

export function cameraPanel(body: Body, on: { opened: () => void; closed: () => void; kept: () => Promise<void> }) {
  const [camButton, recordButton, nameField] = [
    element<HTMLButtonElement>('webcam'),
    element<HTMLButtonElement>('record'),
    element<HTMLInputElement>('name'),
  ];
  let live: Live | null = null;
  let starting = false;
  let asked = 0;
  function stop(): void {
    asked++;
    if (!live) return;
    if (live.record) say(`The recording of ${live.record.frames()} frames was not kept: the camera was closed.`);
    live.camera.stop();
    live = null;
    element('camera').hidden = true;
    recordButton.textContent = 'Record';
    camButton.textContent = 'Webcam';
    on.closed();
  }
  camButton.onclick = () => {
    if (live) return stop();
    if (starting) return;
    starting = true;
    const mine = ++asked;
    element('camera').hidden = false;
    camButton.textContent = 'Starting…';
    camera()
      .then((opened) => {
        // (a take was chosen while it started)
        if (mine !== asked) {
          opened.stop();
          element('camera').hidden = true;
          camButton.textContent = 'Webcam';
          return;
        }
        on.opened();
        live = { camera: opened, retarget: retargeter(body), record: null };
        camButton.textContent = 'Close the webcam';
      })
      .catch((error: unknown) => {
        element('camera').hidden = true;
        camButton.textContent = 'Webcam';
        say(words(error));
      })
      .finally(() => {
        starting = false;
      });
  };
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
      recordButton.textContent = 'Stop and keep';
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
        recordButton.textContent = 'Record';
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
  return { live: () => live, stop };
}
