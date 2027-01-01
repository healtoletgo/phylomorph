// The slider, the clock and the button to play: of a take, of the way to a pose, or of the ways side by side, each from beginning to end.
import { element, iconOf } from './messages.ts';

export interface Timed {
  seconds: () => number;
  /** how far it is, seconds */
  gone: () => number;
  playing: () => boolean;
  /** play, or pause */
  play: () => void;
  seek: (to: number) => void;
}
/** seconds that what loops stays at its end */
const HOLDS = 0.8;
const loops = (): boolean => element<HTMLInputElement>('loop').checked;
/** Loop and Go on by itself each say what comes at the end of a move, so there is one of them at most. */
export function oneAtTheEnd(): void {
  const both = [element<HTMLInputElement>('loop'), element<HTMLInputElement>('wander')];
  for (const one of both)
    one.addEventListener('change', () => {
      if (one.checked) for (const other of both) if (other !== one) other.checked = false;
    });
}
/** how far something is, so many seconds on: it stays at its end, unless Loop has it begin again (a little past the end is the wait there) */
export function onward(gone: number, by: number, seconds: number): number {
  if (!loops()) return Math.min(gone + by, seconds);
  return gone >= seconds + HOLDS ? 0 : gone + by;
}
/** whether what has not been paused still moves */
export const moves = (gone: number, seconds: number): boolean => seconds > 0 && (gone < seconds || loops());
/** Play or pause, as the button does: from its end it goes from its beginning */
export function pressed(gone: number, playing: boolean, seconds: number): [gone: number, playing: boolean] {
  if (playing && moves(gone, seconds)) return [gone, false];
  return [gone >= seconds ? 0 : gone, true];
}
/** @param now what they are of, and the returned shows how far it is: it is called for each frame */
export function clocking(now: () => Timed): () => void {
  const [play, seek, clock] = [element<HTMLButtonElement>('play'), element<HTMLInputElement>('seek'), element('clock')];
  play.onclick = () => now().play();
  seek.oninput = () => now().seek(Number(seek.value));
  let was: boolean | null = null;
  return () => {
    const one = now();
    const [seconds, gone, playing] = [one.seconds(), one.gone(), one.playing()];
    // (until something has moved there is nothing to play; the controls stay in their places)
    seek.disabled = !seconds;
    play.disabled = !seconds;
    seek.max = String(seconds || 1);
    seek.value = String(gone);
    clock.textContent = `${gone.toFixed(1)} of ${seconds.toFixed(1)} s`;
    if (was === playing) return;
    was = playing;
    iconOf(play, playing ? 'pause' : 'play', playing ? 'Pause' : 'Play');
  };
}
