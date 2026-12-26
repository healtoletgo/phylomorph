// The water's waves as one small picture, made once a frame and read by every water pixel: what the grass does with its
// pictures. Three square tiles that repeat without a seam (every wave fits its tile a whole number of times): the
// ripples, the waves and the rapids. A texel holds the surface's slope along and across the wind, and the squares of
// both; its mips average them, so a far pixel reads the mean slope it sees and, from the squares, the variance of what
// it cannot see: the roughness that spreads a reflection. No footprint rule and no noise of its own is needed.
import { hash3 } from '../language/hash.ts';
/** metres a tile spans: the ripples', the waves', the rapids' */
export const WAVE_TILES = [7, 89, 11] as const;
const PER_TILE = 28;
export const GRAVITY = 9.81;
const TENSION = 7.4e-5; // water's surface tension over its density, m3/s2

type Wave = { along: number; across: number; slope: number; omega: number; phase: number };

/** a wind's waves in a tile: lengths spread evenly by octave, crossing the wind's way more the shorter they are */
export function wavesOf(tile: number, wind: number): Wave[] {
  const size = WAVE_TILES[tile] as number;
  const [longest, shortest] = (
    [
      [1.9, 0.11],
      [16, 2],
      [2.6, 0.3],
    ] as const
  )[tile] as readonly [number, number];
  const rapids = tile === 2;
  const open = tile === 1;
  const spread = open ? 1.05 : 1.5;
  // as Terrain's spectrum: a wave carries a slope up to the longest the wind has had room to raise
  const steep = (0.035 + 0.0045 * wind) * (1 + 0.025 * wind) * Math.min(1, wind / 1.5);
  const peak = 1.6 * (0.09 * wind * wind + 0.4);
  const rand = (i: number, k: number) => hash3(i, k, 71 + tile) / 2 ** 32;
  return Array.from({ length: PER_TILE }, (_, i) => {
    const length = longest * (shortest / longest) ** ((i + rand(i, 0)) / PER_TILE);
    // The longer wave tile has two crossing groups. The shorter wind chop spans both.
    const group = open ? (i % 2 === 0 ? 0.32 : -0.49) * (length / longest) ** 0.45 : 0;
    const way = group + spread * (rand(i, 1) + rand(i, 2) - 1) * 1.6;
    const along = Math.round((size / length) * Math.cos(way));
    const across = Math.round((size / length) * Math.sin(way));
    const k = (2 * Math.PI * Math.max(1, Math.hypot(along, across))) / size;
    const real = (2 * Math.PI) / k;
    return {
      along,
      across,
      slope: rapids ? 0.085 : (0.34 * steep) / (1 + (real / peak) ** 3),
      // a rapid's waves run up the river as fast as it runs down: over the bed they only rise and sink
      omega: Math.sqrt(GRAVITY * k + TENSION * k ** 3) * (rapids ? 0.22 : 1),
      phase: rand(i, 3) * 2 * Math.PI,
    };
  });
}
