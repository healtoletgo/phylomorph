// 100STYLE: one person who stands and walks in a hundred put-on ways, each for a minute or more.
import { checked, type Take } from './take.ts';

/** What is read of each recording, seconds: a way of walking repeats itself, so that so much says it. Before it the person walks in
 * and stands with both arms straight out to be measured (which was over by 10.1 s in all 200), and in the last 10 s once more. */
const [FROM, TO, LAST] = [11, 31, 10];
/** that part of one. Its times stay those of the file. */
export function middleOf(take: Take): Take {
  const to = Math.min(TO, (take.times.at(-1) as number) - LAST);
  const own = take.times.map((t, i) => (t >= FROM && t <= to ? i : -1)).filter((i) => i >= 0);
  if (!own.length) throw new Error(`${take.name} ends at ${take.times.at(-1)} s, before there is any of it to read.`);
  const part = [own[0], (own.at(-1) as number) + 1] as const;
  return checked({ ...take, times: take.times.slice(...part), frames: take.frames.slice(...part) });
}
/** `Angry_FW` is walking forward and `Angry_ID` is standing, says the source */
export function styleSays(name: string): string {
  const [way = '', how] = name.split('_');
  const plain = way.replace(/(?<=[a-z])(?=[A-Z\d])/g, ' ').toLowerCase();
  return `${how === 'ID' ? 'standing' : 'walking'}, in a put-on way: ${plain}`;
}
