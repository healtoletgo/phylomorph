// @ts-check
// Building the graphics programs, a few at a time. Safari's engine builds as many at once as it is asked for, each on a core
// of its own; asked for all 80 a phone had none left for the page, which stood still for ten seconds (2026-12-26). So each
// begins only when the page has had a turn. Where that turn comes late there are too many, and there are never so many again.

/** a turn this late, ms, and someone would feel it */
const LATE = 120;
const BEAT = 50;
/** one by one they would take twice as long, and a phone has a core for the page beside two */
const FEWEST = 2;

/** Makes a device build its programs so. @param {GPUDevice} device @param {number} [cores] */
export function buildInTurns(device, cores = navigator.hardwareConcurrency || 4) {
  let room = Math.max(FEWEST, Math.floor(cores / 2));
  let most = Math.max(FEWEST, cores - 2);
  /** for the report: the most at once, and how often the page's turn came late */
  const turns = { most, late: 0 };
  let building = 0;
  /** built since there was last room for one more */
  let built = 0;
  /** @type {(() => void)[]} */
  const waiting = [];
  let beginning = false;
  /** the page's own beat while anything is built: where it comes late there are too many */
  let beating = 0;
  function beat() {
    let last = performance.now();
    beating = window.setInterval(() => {
      const now = performance.now();
      const late = now - last > BEAT + LATE;
      last = now;
      if (building === 0) {
        clearInterval(beating);
        beating = 0;
        // (a page nobody looks at has its beats a second apart)
      } else if (late && building >= FEWEST && !document.hidden) {
        turns.late++;
        most = room = turns.most = Math.max(FEWEST, Math.floor(building / 2));
        built = 0;
      }
    }, BEAT);
  }
  /** the next one, once the page has had its turn (one nobody looks at gets none sooner than a second, and needs none) */
  function begin() {
    if (beginning || waiting.length === 0 || building >= room) return;
    beginning = true;
    const next = () => {
      beginning = false;
      if (building < room) {
        building++;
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
    try {
      return await build.call(device, descriptor);
    } finally {
      ended();
    }
  };
  device.createRenderPipelineAsync = inTurn(device.createRenderPipelineAsync);
  device.createComputePipelineAsync = inTurn(device.createComputePipelineAsync);
  return turns;
}
