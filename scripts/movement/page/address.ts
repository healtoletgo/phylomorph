// The page's address says what the page shows, so that a link opens it as it was: ?from=Mountain&pose=Warrior II, other side&at=0.7
import { named, type Posed, posedOf } from '../take.ts';
import type { Timed } from './clocking.ts';
import type { Listed } from './list.ts';
import type { Looked } from './looking.ts';
import { element, say } from './messages.ts';

/** the boxes that an address can tick, by their ids, as Copy lists them */
const BOXES = ['figure', 'mirror', 'closeups', 'painted', 'sides', 'loop', 'wander'] as const;
/** those that are ticked when a page opens, which an address can turn off */
const TICKED: readonly string[] = ['painted'];
const KNOWN = ['pack', 'pose', 'from', 'take', 'at', 'pace', 'on', 'off', 'look'];
/** how often it is written, ms: a browser stops a page that writes it all the time */
const EVERY = 600;

export interface Shows {
  /** the pack that the body keeps to, by its name */
  pack?: string;
  /** the pose that the body is in or goes to, and the one it came from */
  pose?: Posed;
  from?: Posed;
  /** a take's source and file */
  take?: string;
  /** seconds from the beginning, where it is stopped */
  at?: number;
  /** degrees, degrees, and metres where a hand has set them */
  look: Looked;
}
export const takeName = ({ source, file }: Listed): string => `${source}/${file.replace(/\.json$/, '')}`;

/** What the address asks for. What it asks wrongly is said, and left out. */
export function asked(): Partial<Shows> {
  const all = new URLSearchParams(location.search);
  const wrong = (name: string, rule: string): void => say(`The address has ${name}=${all.get(name)}. ${rule}`);
  for (const name of new Set(all.keys()))
    if (!KNOWN.includes(name)) wrong(name, `It can have only ${KNOWN.join(', ')}, so this is left out.`);
  const out: Partial<Shows> = {};
  for (const [name, value] of all)
    if (!value && KNOWN.includes(name)) wrong(name, 'Nothing is written after it, so it is left out.');
  const pack = all.get('pack');
  if (pack) out.pack = pack;
  const [pose, from, take] = [all.get('pose'), all.get('from'), all.get('take')];
  if (take && pose) wrong('pose', 'It has a take as well, and only one can be shown: the take is.');
  if (pose && !take) out.pose = posedOf(pose);
  if (from && pose && !take) out.from = posedOf(from);
  else if (from && !take) wrong('from', 'It needs a pose to go to as well, such as &pose=Warrior II.');
  if (take) out.take = take;
  const at = all.get('at');
  if (at) {
    if (Number(at) >= 0 && Number.isFinite(Number(at))) out.at = Number(at);
    else wrong('at', 'It is a number of seconds from the beginning, such as 0.7.');
  }
  const pace = all.get('pace');
  const paces = element<HTMLSelectElement>('pace');
  if (pace) {
    if ([...paces.options].some(({ value }) => value === pace)) paces.value = pace;
    else wrong('pace', `It is one of ${[...paces.options].map(({ value }) => value).join(', ')}.`);
  }
  const look = all.get('look');
  if (look) {
    const parts = look.split(',').map((part) => (part.trim() ? Number(part) : Number.NaN));
    const [, up, off = 1] = parts as unknown as Looked;
    if (
      (parts.length === 2 || parts.length === 3) &&
      parts.every(Number.isFinite) &&
      up >= -6 &&
      up <= 80 &&
      off >= 0.45 &&
      off <= 12
    )
      out.look = parts as unknown as Looked;
    else
      wrong(
        'look',
        'It is degrees round the body, degrees up from -6 to 80, and if you like metres off from 0.45 to 12, such as 26,10 or 26,10,3.4.',
      );
  }
  return out;
}
/** stop where the address asks, or as near as there is: past the end is said */
export function stopAt(at: number, move: Timed): void {
  const end = move.seconds();
  if (at > end)
    say(
      end
        ? `The address has at=${at}, but this is ${end.toFixed(1)} s long, so it is at its end.`
        : `The address has at=${at}, but nothing moves here: add &from=.`,
    );
  move.seek(Math.min(at, end));
}
/** Tick the boxes that the address asks for, as if they were pressed: it is called when the body is where the address wants it. */
export function tick(): void {
  const names = (new URLSearchParams(location.search).get('on') ?? '').split(',').filter(Boolean);
  if (names.includes('loop') && names.includes('wander'))
    say('The address turns on both loop and wander. Only one can say what comes at the end, so it is the later.');
  for (const name of names) {
    if (!(BOXES as readonly string[]).includes(name)) {
      say(`The address has on=${name}. It can turn on only ${BOXES.join(', ')}.`);
      continue;
    }
    const box = element<HTMLInputElement>(name);
    if (box.disabled)
      say(
        `The address turns on ${name}, but that is not to be had here. ${box.closest('label')?.dataset['tip'] ?? ''}.`,
      );
    else if (!box.checked) box.click();
  }
  for (const name of (new URLSearchParams(location.search).get('off') ?? '').split(',').filter(Boolean)) {
    if (!TICKED.includes(name)) say(`The address has off=${name}. It can turn off only ${TICKED.join(', ')}.`);
    else if (element<HTMLInputElement>(name).checked) element(name).click();
  }
}
function partsOf(is: Shows): [string, string][] {
  const pace = element<HTMLSelectElement>('pace').value;
  const ticked = (name: string): boolean => element<HTMLInputElement>(name).checked;
  const on = BOXES.filter((name) => ticked(name) && !TICKED.includes(name));
  const off = TICKED.filter((name) => !ticked(name));
  return [
    ...(is.pack ? [['pack', is.pack] as [string, string]] : []),
    ...(is.from ? [['from', named(is.from)] as [string, string]] : []),
    ...(is.pose ? [['pose', named(is.pose)] as [string, string]] : []),
    ...(is.take ? [['take', is.take] as [string, string]] : []),
    ...(is.at === undefined ? [] : [['at', String(Math.round(is.at * 100) / 100)] as [string, string]]),
    ...(pace === '1' ? [] : [['pace', pace] as [string, string]]),
    ...(on.length ? [['on', on.join(',')] as [string, string]] : []),
    ...(off.length ? [['off', off.join(',')] as [string, string]] : []),
    ['look', is.look.join(',')],
  ];
}
/** @param shows what the page shows now, or null for what no address can open again: the webcam
 * @returns writes it into the address, if it is not there yet: it is called for each frame */
export function addressing(shows: () => Shows | null): (now: number) => void {
  let written = 0;
  return (now) => {
    if (now - written < EVERY) return;
    written = now;
    const is = shows();
    const all: [string, string][] = is ? partsOf(is) : [];
    // (commas and slashes stay as they are, to be read; a browser writes ' as %27 itself)
    const search = all.map(
      ([k, v]) =>
        `${k}=${encodeURIComponent(v).replace(/%2C/g, ',').replace(/%2F/g, '/').replace(/%20/g, '+').replace(/'/g, '%27')}`,
    );
    const address = search.length ? `?${search.join('&')}` : location.pathname;
    if (address !== (location.search || location.pathname)) history.replaceState(null, '', address);
  };
}
