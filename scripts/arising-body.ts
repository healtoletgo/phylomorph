// The body that the people of any scene have, made ready once: a grown person, of the age that the packs' moves are
// made for. What a scene says of someone, their place, colours and chance, is laid over it as the scene is read
// (src/arising/level.js).
import { people, type Shown } from './arising-people.ts';

const plain = { color: [0.5, 0.5, 0.5], program: '' };

export function body(): { shown: Shown; bin: Uint8Array } {
  const one = { x: 0, z: 0, facing: 180, round: ['standing'], age: 30, chance: 0, skin: plain, clothes: plain };
  const { shown, bin } = people(
    [one],
    () => 0,
    () => {},
  );
  if (!shown[0]) throw new Error('The body of any scene was not made.');
  return { shown: shown[0], bin };
}
