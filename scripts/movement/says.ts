// What a recording is of, in plain words, where its source says it only by a file's name. Nothing is said that the source does not
// say (meta/design/movement-library.md).

/** a feeling that somebody was asked to show: nothing is known of what they felt */
export const acted = (feeling: string): string => `acted: ${feeling.toLowerCase()}`;

const DOING: Record<string, string> = {
  ...{ walk: 'walking', run: 'running', stand: 'standing', crouch: 'crouching', lie: 'lying', skip: 'skipping' },
  ...{ crawl: 'crawling', sway: 'swaying', wait: 'waiting', trun: 'turning', turn: 'turning', look: 'looking around' },
};
/** ACCAD: `Male2_B10_WalkTurnLeft45` is walking, turning left 45; letters from D on are Male2's martial arts */
export function accadSays(name: string): string {
  const [who, kind = '', ...rest] = name.split('_');
  const own = [kind, ...rest].filter((word) => !/^([A-Z]\d+|S\d|Take|\d+|Working)$/.test(word)).join(' ');
  const words = own
    .replace(/T?\b\d$|T\d$|(?<=[a-z])\d$/, '')
    .replace(/([a-z])2([A-Z])/g, '$1 To $2')
    .replace(/(?<=[a-z])(?=[A-Z\d])|(?<=\d)(?=[A-Z])/g, ' ')
    .toLowerCase()
    .split(/\s+/)
    .map((word, i, all) => (word === 'around' && all[i - 1] === 'look' ? '' : (DOING[word] ?? word)))
    .filter(Boolean)
    .join(' ');
  return who === 'Male2' && /^([D-G]\d+|Extended|Form)$/.test(kind) ? `martial arts: ${words}` : words;
}

const BOX = 'lifting and carrying a box';
/** HOLD: what its page says is done with what each file has in it, by the letter it is named by */
const WORK: Record<string, string> = {
  ...{ E: 'sitting on a chair', J: 'pushing a large box', K: 'rolling a box', L: BOX, M: `${BOX}, by a high one` },
};
export function holdSays(name: string): string {
  const plain = name.toLowerCase();
  const [, letter = '', number = ''] = /^([A-N])(\d+)(_|$)/.exec(name) ?? [];
  if (letter === 'I') return `climbing a ${Number(number) < 7 ? 'low' : Number(number) < 13 ? 'middling' : 'high'} box`;
  if (WORK[letter]) return `${WORK[letter]}${plain.includes('shoulder') ? ' with the shoulder' : ''}`;
  const pace = /slow|medium|normal|fast/.exec(plain)?.[0];
  if (letter) return `moving about${pace ? `, ${pace}` : ''} (its source does not say how)`;
  const how = [
    [/push_recover/, 'standing, pushed and catching balance'],
    [/squat/, 'squatting'],
    [/shuffle_turn/, 'turning in place with small steps'],
    [/backward/, 'walking backward'],
    [/sidestep/, 'sidestepping'],
    [/stand_and_reach/, 'standing and reaching'],
    [/natural_reach/, 'reaching'],
    [/^bi|^single/, 'reaching with one hand or both'],
    [/unstructured_step/, 'stepping about'],
    [/walk_jog/, 'walking and jogging'],
    [/jog/, 'jogging'],
    [/sprint/, 'running fast'],
    [/mixed/, 'walking and running, changing pace'],
    [/walk/, 'walking'],
  ] as const;
  const found = how.find(([word]) => word.test(plain))?.[1];
  if (!found) throw new Error(`Nothing says what is done in HOLD's ${name}.`);
  return pace && found !== 'reaching' ? `${found}, ${pace}` : found;
}
