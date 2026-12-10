// The two named points on the zoom band. Zoom is the degrees across the window's shorter side.
//
// "1x" is the phone camera's main lens: 26 mm equivalent on a 4:3 sensor, whose shorter side is 25.96 mm of a 43.27 mm equivalent diagonal;
// across it 2 atan(12.98 / 26) = 53.1 degrees. The page's default has always been 50, and this point is that default, so ONE is 50 (about the
// lens, and kept so today's pictures and old links stay what they were).
//
// "Life size": the window's shorter side subtends the angle its real length makes at a typical viewing distance, so what is drawn is as big
// as the real thing. A browser does not tell the physical size of a screen, so it is guessed per kind of device, by one function, `lifeSize`:
// a phone (touch, shorter screen side under 600 css px): a css px is 1/160 in, held 30 cm away; a tablet (touch, larger): 1/132 in, 40 cm; a
// laptop or desktop: 1/96 in, 60 cm. It is a guess: About > Debug's report states it (`zoomReport`).

export const ONE = 50;

export type Device = 'phone' | 'tablet' | 'desktop';
const GUESS: Record<Device, { pxPerInch: number; cm: number }> = {
  phone: { pxPerInch: 160, cm: 30 },
  tablet: { pxPerInch: 132, cm: 40 },
  desktop: { pxPerInch: 96, cm: 60 },
};

export const deviceKind = (touch: boolean, screenShorter: number): Device =>
  touch ? (screenShorter < 600 ? 'phone' : 'tablet') : 'desktop';

/** the zoom (degrees across the shorter side) at which `shorterPx` css pixels are life size on `device` */
export function lifeSize(shorterPx: number, device: Device): number {
  const g = GUESS[device];
  const cm = (shorterPx / g.pxPerInch) * 2.54;
  return (2 * Math.atan(cm / 2 / g.cm) * 180) / Math.PI;
}

/** this device's kind, from the browser */
export const thisDevice = (): Device =>
  deviceKind(
    navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches,
    Math.min(screen.width, screen.height),
  );

/** what the page reports of the guess */
export const zoomReport = (shorterPx: number) => {
  const device = thisDevice();
  return { one: ONE, device, assumed: GUESS[device], lifeSize: lifeSize(shorterPx, device) };
};
