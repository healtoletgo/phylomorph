// @ts-check
import { chest, heartbeat } from '../sound/heart.ts';

// A heart that beats: heard and never shown, as in Bell & Silence (meta/design/heart.md). It follows the breath going on.

const AHEAD = 3; // seconds before it sounds that a beat is given to the sound's clock
const GOES = 0.5; // seconds to die away
/** points across under which a screen is taken for a phone's, with its small speaker */
const PHONE = 600;

/** What plays a `heart`.
 * @param {{sounds: ReturnType<typeof import('./sounds.js').createSounds>, volume: HTMLInputElement,
 *   air: ReturnType<typeof import('./breath-sound.js').createBreathSound>['air']}} given */
export function createHeart({ sounds, volume, air }) {
  return {
    needs: /** @type {import('./owners.js').Thing[]} */ (['heart']),
    uses: /** @type {import('./owners.js').Thing[]} */ ([]),
    /** @param {import('../sound/heart.ts').Heart} of @param {unknown} _view @param {unknown} _gaze
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin(of, _view, _gaze, with_) {
      const { time, alone } = with_;
      const began = time.now();
      let on = /** @type {{context: AudioContext, sound: ReturnType<typeof chest>}|null} */ (null);
      let going = true;
      let timer = 0;
      let followed = air.written();
      const beats = heartbeat(of, (t) => air.at(began + t - time.now()), followed);
      /** those told and not yet heard, and what takes each back @type {{beat: import('../sound/heart.ts').Beat, back: () => void}[]} */
      let told = [];
      /** @param {import('../sound/heart.ts').Beat} beat */
      function give(beat) {
        const { context, sound } = /** @type {NonNullable<typeof on>} */ (on);
        const at = context.currentTime + began + beat.t - time.now();
        return { beat, back: at < context.currentTime + 0.005 ? () => {} : sound(beat, at) };
      }
      const ahead = () => told.filter(({ beat }) => beat.t > time.now() - began);
      function tell() {
        if (!on || time.paused() || on.context.state !== 'running') return;
        const breaths = air.written();
        if (breaths !== followed) {
          followed = breaths;
          beats.follow(breaths);
        }
        told = [...ahead(), ...beats.until(time.now() - began + AHEAD).map(give)];
      }
      function goOn() {
        clearInterval(timer);
        timer = window.setInterval(() => alone(tell), 500);
        told = ahead().map(({ beat }) => give(beat));
        tell();
      }
      function hold() {
        clearInterval(timer);
        for (const { back } of told) back();
      }
      const one = sounds.begin(
        'The heart',
        with_,
        async () => null,
        (context, _made, out) => {
          on = { context, sound: chest(context, out, window.innerWidth < PHONE) };
          if (!time.paused()) goOn();
        },
        {
          again() {
            hold();
            if (!time.paused()) goOn();
          },
          refused: end, // (it is only heard, so there would be nothing of it)
        },
      );
      function end() {
        if (!going) return;
        going = false;
        hold();
        on = null;
        one.end(GOES);
      }
      const rate = `${Math.round(60 / of.interval)} a minute`;
      return {
        ...{ moving: () => going, progress: () => rate, controls: [volume] },
        ...{ stop: end, end, pause: hold, resume: () => on && goOn() },
      };
    },
  };
}
