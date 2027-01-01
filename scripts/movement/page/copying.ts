// What the page is doing now, as text, to be pasted where somebody is asked why it looks as it does.
import type { Body, Skeleton } from '../../../src/arising/body.ts';
import { type Q, qmul, undo } from '../../../src/arising/turns.ts';
import type { Points } from '../points.ts';
import { anglesOf, jointsOf, RANGES } from '../ranges.ts';
import { element, iconOf, say, words } from './messages.ts';

const round = (x: number, by = 1e4): number => Math.round(x * by) / by;
const degrees = (x: number): number => Math.round((x * 180) / Math.PI);

/** The body as it stands: each bone's own turn, and how far the joints of hands and feet are bent, aside and turned, degrees. */
function bodyNow(body: Body, sk: Skeleton) {
  const { bones, parents } = body.h;
  const own = (i: number): Q => {
    const parent = parents[i] as number;
    const turn = sk.wq[i] as Q;
    return parent < 0 ? turn : qmul(undo(sk.wq[parent] as Q), turn);
  };
  return {
    root: (sk.wp[parents.indexOf(-1)] as number[]).map((x) => round(x)),
    joints: Object.fromEntries(
      [...jointsOf(body)].map(([name, joint]) => {
        const { bent, aside, turned } = anglesOf(joint, own(joint.bone));
        return [name, { is: [bent, aside, turned].map(degrees), range: RANGES[joint.kind] }];
      }),
    ),
    turns: Object.fromEntries(
      bones.flatMap((name, i) => {
        const turn = own(i);
        return Math.abs(turn[3]) > 0.999999 ? [] : [[name, turn.map((x) => round(x))]];
      }),
    ),
  };
}
export interface State {
  sk: Skeleton | null;
  /** what the body is doing */
  doing: object;
  /** what the camera saw of the person, if it is open */
  seen: Points | null;
  view: object;
  times: object;
}
/** how long the button says that it is done, ms */
const SAYS = 1600;
/** Copy a text. A browser has a clipboard only for a page of this machine or of https, and not for one on the network: there the text
 * is picked in a box out of sight, and copied as a person would. */
async function copied(text: string): Promise<void> {
  if (isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  box.className = 'unseen';
  document.body.append(box);
  box.select();
  box.setSelectionRange(0, text.length);
  const done = document.execCommand('copy');
  box.remove();
  if (!done) throw new Error('the browser did not let the page copy. Use the page on the computer for this.');
}
export function copying(body: Body, now: () => State): void {
  const button = element('copy');
  const usual = button.getAttribute('aria-label') ?? 'Copy';
  let done = 0;
  button.onclick = async () => {
    try {
      const { sk, seen, ...rest } = now();
      const ticked = [...document.querySelectorAll<HTMLInputElement>('main input[type="checkbox"]')];
      const text = JSON.stringify(
        {
          ...{
            what: 'the movement library, as it is now',
            when: new Date().toISOString(),
            address: location.href,
            browser: navigator.userAgent,
          },
          ...rest,
          on: ticked.filter((one) => one.checked).map((one) => one.id),
          pace: Number(element<HTMLInputElement>('pace').value),
          said: [...element('messages').children].map((one) => one.textContent),
          seen: seen && Object.fromEntries(Object.entries(seen).map(([name, p]) => [name, p.map((x) => round(x))])),
          body: sk && bodyNow(body, sk),
        },
        null,
        1,
      ).replace(/\[[^[\]{}]*\]/g, (list) => list.replace(/\s+/g, ' '));
      await copied(text);
      iconOf(button, 'done', 'Copied');
      clearTimeout(done);
      done = window.setTimeout(() => iconOf(button, 'copy', usual), SAYS);
      say(
        `Copied what the page is doing now${seen ? ', with where your body is seen' : ''}. Paste it to whoever asks.`,
        'note',
      );
    } catch (error) {
      say(`What the page is doing could not be copied: ${words(error)}`);
    }
  };
}
