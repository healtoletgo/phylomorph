import type { Form, Word } from './page.ts';

/** the words the document defines: a popover opens from the first use of each term on a page */
export const WORDS: Word[] = [
  {
    term: 'The Eye',
    meaning: 'The fixed point that everything is seen from. It never moves. The main scene is also named after it.',
  },
  { term: 'Form', meaning: 'Anything that can appear: a mountain, a word, a warmth, a button. Scenes describe forms.' },
  { term: 'Appearance', meaning: 'How a form looks from the Eye, at this moment and in this light.' },
  { term: 'Phenomenon', meaning: 'Anything that appears in experience: a mountain, a shadow, a warmth, a thought.' },
  {
    term: 'Ink',
    meaning:
      'A flowing look from the earliest versions. It remains as one manner in which a thing can turn into another.',
  },
  {
    term: 'Kind',
    meaning:
      'The definition of a type of form, such as Moon. One kind can appear many times. Arising’s menu says “Form” where this document says “kind”.',
  },
  {
    term: 'Saved scene',
    meaning: 'The file that records everything a person has made. The picture can always be rebuilt from it.',
  },
  { term: 'Edit', meaning: 'One change to the saved scene. Undo removes it. The code calls it a patch.' },
  {
    term: 'Scene language',
    meaning:
      'The one way of writing a scene down. The saved scene, the controls and the picture are all views of it. It isn’t built yet.',
  },
  {
    term: 'Transition',
    meaning:
      'What joins a form to a new form while one becomes the other. It works on how they look, and not on what they are made of.',
  },
  { term: 'Lazy', meaning: 'Working nothing out until something asks for it.' },
  {
    term: 'Partial evaluation',
    meaning: 'Settling the part of an answer that can’t change, and keeping a smaller question for later.',
  },
  { term: 'Expression', meaning: 'A small formula, such as how bright the sky is in a given direction.' },
  {
    term: 'Basic operation',
    meaning: 'One of the few building blocks that every relationship should be made from. They aren’t settled yet.',
  },
  { term: 'Kernel', meaning: 'The small core program that works out expressions.' },
  { term: 'Connected scene', meaning: 'A small test scene in which a few things affect one another.' },
  { term: 'Arising', meaning: 'The current version of Phylomorph, begun on 19 December 2026.' },
  {
    term: 'Landfall',
    meaning: 'An earlier version with meadows, trees and water. It still runs, and is no longer developed.',
  },
  { term: 'Reference', meaning: 'A picture of the look being aimed at. Phylomorph didn’t draw it.' },
  { term: 'Bell &amp; Silence', meaning: 'A meditation app, and the first that will use Phylomorph.' },
];

/** how each word appears in running text, as a regular expression; the first match on a page opens its popover */
export const FORMS: Form[] = [
  { term: 'The Eye', pattern: 'the Eye' },
  { term: 'Phenomenon', pattern: 'phenomen(?:on|a)' },
  { term: 'Saved scene', pattern: 'saved scenes?' },
  { term: 'Scene language', pattern: 'scene language' },
  { term: 'Partial evaluation', pattern: 'partial evaluation' },
  { term: 'Expression', pattern: 'expressions?' },
  { term: 'Basic operation', pattern: 'basic operations?' },
  { term: 'Kernel', pattern: 'kernel' },
  { term: 'Connected scene', pattern: 'connected scenes?' },
  { term: 'Arising', pattern: 'Arising' },
  { term: 'Landfall', pattern: 'Landfall' },
];
