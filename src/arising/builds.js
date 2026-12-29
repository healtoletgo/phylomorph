// @ts-check
// Building the graphics programs, a few at a time. Safari's engine builds as many at once as it is asked for, each on a core
// of its own; asked for all 80 a phone had none left for the page, which stood still for ten seconds (2026-12-26). So each
// begins only when the page has had a turn. Where that turn comes late there are too many, and there are never so many again.

/** a turn this late, ms, and someone would feel it */
const LATE = 120;
const BEAT = 50;
/** one by one they would take twice as long, and a phone has a core for the page beside two */
const FEWEST = 2;
/** how many of the slowest the report names */
const NAMED = 12;

/** Notes each call to the device or its queue that keeps the page waiting, so that a freeze can be told from one outside our
 * code. @param {any} owner @param {(call: {what: string, at: number, ms: number}) => void} slow */
function noted(owner, slow) {
  for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(owner))) {
    const { value } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(owner), name) ?? {};
    if (typeof value !== 'function' || name === 'constructor') continue;
    owner[name] = (/** @type {any[]} */ ...given) => {
      const at = performance.now();
      try {
        return value.apply(owner, given);
      } finally {
        const ms = performance.now() - at;
        if (ms > LATE) slow({ what: `${name} ${given[0]?.label ?? ''}`.trim(), at, ms });
      }
    };
  }
}

/** Makes a device build its programs so. @param {GPUDevice} device @param {number} [cores] */
export function buildInTurns(device, cores = navigator.hardwareConcurrency || 4) {
  let room = Math.max(FEWEST, Math.floor(cores / 2));
  let most = Math.max(FEWEST, cores - 2);
  /** each program built: ms from the page's start to its turn, and ms it then took @type {{label: string, at: number, ms: number}[]} */
  const all = [];
  /** for the report: the most at once, how often the page's turn came late, the longest wait with what was being built, and the
   * programs that took longest */
  /** @type {{at: number, ms: number}[]} */
  const freezes = [];
  /** @type {{what: string, at: number, ms: number}[]} */
  const calls = [];
  for (const owner of [device, device.queue]) noted(owner, (call) => calls.push(call));
  const longest = (/** @type {{what?: string, at: number, ms: number}[]} */ of) =>
    of
      .toSorted((a, b) => b.ms - a.ms)
      .slice(0, NAMED)
      .map(({ what, at, ms }) => `${what ? `${what} ` : ''}${Math.round(ms)} (from ${(at / 1000).toFixed(1)} s)`)
      .join(' · ') || 'none';
  const turns = {
    ...{ most, late: 0, longest: 0, during: '' },
    /** when the page stood still while programs were built, and which calls kept it waiting */
    freezes: () => `The page stood still, in ms: ${longest(freezes)}. Calls that kept it waiting: ${longest(calls)}`,
    /** Once nothing waits for its turn and there is room for more: what is not needed yet is begun then. @returns {Promise<void>} */
    spare: () =>
      new Promise((tell) => {
        spared.push(tell);
        begin();
      }),
    slowest() {
      return `${all.length} programs. The slowest, in ms: ${longest(all.map(({ label, at, ms }) => ({ what: label, at, ms })))}`;
    },
  };
  let building = 0;
  /** what has been built since the page's last beat, or still is: after a long wait most of it has ended @type {Set<string>} */
  const lately = new Set();
  /** @type {string[]} */
  const now = [];
  let atOnce = 0;
  /** built since there was last room for one more */
  let built = 0;
  /** @type {(() => void)[]} */
  const waiting = [];
  /** those told once nothing waits and there is room @type {(() => void)[]} */
  const spared = [];
  let beginning = false;
  /** the page's own beat while anything is built: where it comes late there are too many */
  let beating = 0;
  function beat() {
    let last = performance.now();
    beating = window.setInterval(() => {
      const waited = performance.now() - last - BEAT;
      last += waited + BEAT;
      // (a page nobody looks at has its beats a second apart)
      if (waited > LATE && atOnce > 0 && !document.hidden) {
        turns.late++;
        freezes.push({ at: last - waited - BEAT, ms: waited });
        if (waited > turns.longest) Object.assign(turns, { longest: waited, during: [...lately].join(', ') });
        if (atOnce >= FEWEST) {
          most = room = turns.most = Math.max(FEWEST, Math.floor(atOnce / 2));
          built = 0;
        }
      }
      lately.clear();
      for (const label of now) lately.add(label);
      atOnce = building;
      if (building === 0) {
        clearInterval(beating);
        beating = 0;
      }
    }, BEAT);
  }
  /** the next one, once the page has had its turn (one nobody looks at gets none sooner than a second, and needs none) */
  function begin() {
    if (waiting.length === 0 && building < room) for (const tell of spared.splice(0)) tell();
    if (beginning || waiting.length === 0 || building >= room) return;
    beginning = true;
    const next = () => {
      beginning = false;
      if (building < room) {
        building++;
        atOnce = Math.max(atOnce, building);
        if (!beating) beat();
        waiting.shift()?.();
      }
      begin();
    };
    if (document.hidden) queueMicrotask(next);
    else setTimeout(next, 0);
  }
  function ended() {
    building--;
    if (++built >= room && room < most) {
      room++;
      built = 0;
    }
    begin();
  }
  /** @template D, P @param {(descriptor: D) => Promise<P>} build @returns {(descriptor: D) => Promise<P>} */
  const inTurn = (build) => async (descriptor) => {
    await new Promise((/** @type {(value?: undefined) => void} */ go) => {
      waiting.push(go);
      begin();
    });
    const label = String(/** @type {any} */ (descriptor)?.label || 'a program with no name');
    now.push(label);
    lately.add(label);
    const at = performance.now();
    try {
      return await build.call(device, descriptor);
    } finally {
      all.push({ label, at, ms: performance.now() - at });
      now.splice(now.indexOf(label), 1);
      ended();
    }
  };
  device.createRenderPipelineAsync = inTurn(device.createRenderPipelineAsync);
  device.createComputePipelineAsync = inTurn(device.createComputePipelineAsync);
  return turns;
}
