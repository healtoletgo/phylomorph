// What the body on the stage was made from: the recordings, who made them, on what terms, and the pages they were fetched from.
import { type Entry, type From, fromOf } from '../library.ts';
import type { Source, Take } from '../take.ts';
import { published } from './files.ts';
import { element, entitle, say } from './messages.ts';

const made = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  ...inside: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const out = document.createElement(tag);
  out.append(...inside);
  return out;
};
/** a link to where something was fetched from; what is no address of the web is said as it is */
function link(url: string, text = url): Node | string {
  if (!/^https?:\/\//.test(url)) return text;
  return Object.assign(made('a', text), { href: url, target: '_blank', rel: 'noopener noreferrer' });
}
/** words, with the web addresses in them as links */
const linked = (words: string): (Node | string)[] =>
  words.split(/(https?:\/\/[^\s)]*[^\s).,])/).map((part, i) => (i % 2 ? link(part) : part));
const terms = ({ url, licence, credit }: Pick<Source, 'url' | 'licence' | 'credit'>): HTMLElement =>
  made('p', link(url), made('br'), 'Licence: ', ...linked(licence), made('br'), 'Credit: ', ...linked(credit));
const OWN = 'The figure beside a pose is this body’s own joints, not a recording.';
const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function takeFrom(take: Take): void {
  const { source, says, name, sizes, person, times } = take;
  const seconds = ((times.at(-1) ?? 0) - (times[0] ?? 0)).toFixed(1);
  entitle(says || name, [name, ...(source.url === 'webcam' ? [] : [`by ${person}`])].join(' · '));
  const head = made('p', made('strong', name), ` · ${seconds} s · sizes ${sizes}`);
  // (a time that was not written down is not guessed)
  const when = source.recorded
    ? new Date(source.recorded).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'medium' })
    : null;
  if (source.url === 'webcam') {
    const own = `Recorded by this computer’s webcam, ${when ?? 'at a time that was not written down'}.`;
    element('about').replaceChildren(head, made('p', own, made('br'), `Licence: ${source.licence}`));
    return;
  }
  if (take.generated) {
    const { model, seed, missed } = take.generated;
    const [first, last] = missed.map((x) => (100 * x).toFixed(1));
    const how = `Generated, not recorded, by ${model}, seed ${seed}. It was ${first} cm from the first pose and ${last} cm from the last.`;
    element('about').replaceChildren(head, made('p', how), terms(source));
    return;
  }
  const file = `Performer: ${person} · ${when ? `Recorded ${when} · ` : ''}SHA-256 of the file: ${source.sha256}`;
  element('about').replaceChildren(head, terms(source), made('small', file));
}

/** @param has whether a take is on this computer
 * @param play plays it from so many seconds in */
export function poseFrom(
  pose: Entry,
  from: readonly From[],
  has: (take: string) => boolean,
  play: (take: string, seconds: number) => void,
): void {
  const about = element('about');
  const known = (how: string): void =>
    entitle(pose.name, [...pose.synonyms.filter((one) => one !== `${pose.name} Pose`), how].join(' · '));
  const head = made('p', made('strong', pose.name));
  if (pose.page) {
    const source = from.find((one) => pose.sources.includes(one.source));
    if (!source) {
      say(`Nothing says on what terms "${pose.name}" was made.`);
      known('made by hand');
      about.replaceChildren(head);
      return;
    }
    known('made by hand, from no recording');
    about.replaceChildren(head, made('p', 'Its own file: ', link(pose.page)), terms(source), made('small', OWN));
    return;
  }
  const takes = Object.entries(pose.takes ?? {});
  known(`from ${count(takes.length, 'take')} by ${count(pose.people, 'person', 'people')}`);
  head.append(`, the middle of ${count(pose.holds, 'moment')}`);
  const by = new Map<From, [string, number[]][]>();
  for (const one of takes) {
    const source = fromOf({ from: [...from] }, one[0]);
    by.set(source, [...(by.get(source) ?? []), one]);
  }
  const seen = pose.seen.length ? [made('p', `Seen in: ${pose.seen.join('; ')}`)] : [];
  const parts = [...by].map(([source, all]) => {
    const list = made('ul');
    const details = made('details', made('summary', `${source.take ?? source.source}: ${count(all.length, 'take')}`));
    // (some have hundreds: they are written out when they are asked for)
    details.ontoggle = () => {
      if (list.childElementCount) return;
      for (const [take, times] of all) {
        const item = made('li', `${take} at `);
        times.forEach((at, i) => {
          if (i) item.append(', ');
          if (!has(take)) {
            item.append(`${at} s`);
            if (i === times.length - 1 && !published()) item.append(' (not on this computer)');
            return;
          }
          const button = Object.assign(made('button', `${at} s`), { type: 'button', title: 'Play it from here' });
          button.onclick = () => play(take, at);
          item.append(button);
        });
        list.append(item);
      }
    };
    details.append(list);
    return made('div', terms(source), details);
  });
  about.replaceChildren(head, ...seen, ...parts, made('small', OWN));
}
