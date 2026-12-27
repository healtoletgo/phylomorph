// @ts-check
// A silence: nothing, for so long (meta/design/processes.md).

/** What plays a `silence`. @returns {import('./processes.js').Kind} */
export const createSilence = () => ({
  needs: [],
  uses: [],
  /** @param {{duration: number}} of */
  begin({ duration }, _state, _view, { time }) {
    let over = false;
    const end = () => {
      over = true;
    };
    return {
      moving: () => !over && time.now() < duration,
      ...{ stop: end, end },
      progress: () =>
        duration === Infinity ? 'silence' : `silence, ${Math.max(0, Math.ceil(duration - time.now()))} s left`,
    };
  },
});
