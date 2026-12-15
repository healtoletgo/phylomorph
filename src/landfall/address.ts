// The page address's view words (#pan=, #tilt=, #fov=), read as numbers. Pure: main.ts says the mistakes.

/** the range each word may take, in degrees (the fov's from the page's own zoom limits) */
export interface AddressRanges {
  fov: [number, number];
}

export interface AddressView {
  /** the words given and valid; a word absent or invalid is not here, so the scene's view stands for it */
  pan?: number;
  tilt?: number;
  fov?: number;
  /** where the meadow's volume is marched (#volume=half or full) */
  volume?: 'half' | 'full';
  /** one sentence per mistake: the word, what was given, what is allowed */
  mistakes: string[];
}

const TILT: [number, number] = [-89, 89];

/** reads pan, tilt and fov from an address's words; an invalid one is a mistake, never a silent 0 */
export function viewOfAddress(words: URLSearchParams, ranges: AddressRanges): AddressView {
  const out: AddressView = { mistakes: [] };
  const read = (name: 'pan' | 'tilt' | 'fov', allowed: string, ok: (n: number) => boolean): void => {
    const given = words.get(name);
    if (given === null) return;
    const n = given.trim() === '' ? Number.NaN : Number(given);
    if (Number.isFinite(n) && ok(n)) out[name] = n;
    else
      out.mistakes.push(`the address says ${name}=${given}, which is not ${allowed}; the scene's own ${name} is used`);
  };
  read('pan', 'a number of degrees (clockwise from north)', () => true);
  read('tilt', `a number of degrees from ${TILT[0]} to ${TILT[1]}`, (n) => n >= TILT[0] && n <= TILT[1]);
  read(
    'fov',
    `a number of degrees from ${ranges.fov[0]} to ${ranges.fov[1]}`,
    (n) => n >= ranges.fov[0] && n <= ranges.fov[1],
  );
  const vol = words.get('volume');
  if (vol !== null) {
    if (vol === 'half' || vol === 'full') out.volume = vol;
    else out.mistakes.push(`the address says volume=${vol}, which is not half or full; the default, half, is used`);
  }
  return out;
}
