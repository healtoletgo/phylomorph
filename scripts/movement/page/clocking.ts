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
/** @param now what they are of, and the returned shows how far it is: it is called for each frame */
export function clocking(now: () => Timed): () => void {
  const [play, seek, clock] = [element('play'), element<HTMLInputElement>('seek'), element('clock')];
  play.onclick = () => now().play();
  seek.oninput = () => now().seek(Number(seek.value));
  let was: boolean | null = null;
  return () => {
    const one = now();
    const [seconds, gone, playing] = [one.seconds(), one.gone(), one.playing()];
    seek.disabled = !seconds;
    seek.max = String(seconds || 1);
    seek.value = String(gone);
    clock.textContent = `${gone.toFixed(1)} of ${seconds.toFixed(1)} s`;
    if (was === playing) return;
    was = playing;
    iconOf(play, playing ? 'pause' : 'play', playing ? 'Pause' : 'Play');
  };
}
