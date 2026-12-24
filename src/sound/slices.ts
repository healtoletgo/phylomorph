/** milliseconds of work before the page is let go on */
const SLICE = 4;

/** Long work in slices, so that it holds up no frame: await `rest()` every few thousand numbers. */
export function slices(): () => Promise<void> | undefined {
  let until = performance.now() + SLICE;
  return () => {
    if (performance.now() < until) return undefined;
    return new Promise((resolve) =>
      setTimeout(() => {
        until = performance.now() + SLICE;
        resolve();
      }),
    );
  };
}
