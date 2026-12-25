// What the scene places where something else is already: a birch in the river, a word in a rock. What is written always
// holds (design/vision.ts), so it stands there; but whoever writes it is told, and where there is room near by.
import type { Ground } from '../src/arising/standing.ts';

interface Placed {
  x: number;
  z: number;
  height: number;
}
export interface Things {
  plants: (Placed & { look: { name: string; aboveWater: number[] }; written?: boolean })[];
  words: (Placed & { text: string })[];
  rocks: (Placed & { width: number; radii?: number[] })[];
}
/** water this deep is no more than wet ground, metres */
const WET = 0.05;
/** how far round a place is looked at for a better one, metres */
const NEAR = 40;

/** a place as the scene writes it */
const placeOf = (x: number, z: number): string => {
  const bearing = ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360;
  return `@${Number(bearing.toFixed(1))}°/${Number(Math.hypot(x, z).toFixed(1))}m`;
};

export function meetings({ plants, words, rocks }: Things, land: Ground): string[] {
  const depth = (x: number, z: number): number => land.water(x, -z) - land.height(x, -z);
  const each = [
    ...plants
      .filter((p) => p.written)
      .map((p) => ({
        ...{ ...p, is: `the ${p.look.name.toLowerCase()}` },
        ...{ foot: 0.02 * p.height, deepest: -(p.look.aboveWater[0] ?? 0) },
      })),
    ...words.map((one) => ({
      ...one,
      is: `“${one.text.trim()}”`,
      foot: 0.5 * one.height,
      deepest: 0,
    })),
  ];
  return each.flatMap((one) => {
    const bears = Math.max(WET, one.deepest);
    const inRock = (x: number, z: number) =>
      rocks.find((r) => r.height > 0.3 && Math.hypot(r.x - x, r.z - z) < 0.45 * r.width + one.foot);
    const [wet, rock] = [depth(one.x, one.z), inRock(one.x, one.z)];
    if (wet <= bears && !rock) return [];
    const where = placeOf(one.x, one.z);
    const said = rock
      ? `in ${rock.radii ? 'a round thing' : 'a rock'} ${rock.height.toFixed(1)} m high`
      : `in water ${wet.toFixed(1)} m deep`;
    const free = Array.from({ length: NEAR * 24 }, (_, i) => {
      const [away, turn] = [1 + Math.floor(i / 24), ((i % 24) * Math.PI) / 12];
      return [one.x + away * Math.sin(turn), one.z + away * Math.cos(turn)] as const;
    }).find(([x, z]) => depth(x, z) < 0 && !inRock(x, z));
    const help = free ? `It is dry and clear at ${placeOf(...free)}.` : `Nothing is dry and clear within ${NEAR} m.`;
    return [`${one.is} ${one.height.toFixed(1)} m high at ${where} stands ${said}, as written. ${help}`];
  });
}
