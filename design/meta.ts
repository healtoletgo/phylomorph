import type { Word } from './page.ts';

/**
 * The words the document defines. A popover opens from the first use on a page of a word's `pattern`, a regular
 * expression for how it appears in running text (the earlier word wins where two overlap); a word without one has no
 * popover on the page and is only listed on the Overview.
 */
export const WORDS: Word[] = [
  {
    term: 'The Eye',
    meaning: 'The fixed point that everything is seen from. It never moves. The main scene is also named after it.',
    pattern: 'the Eye',
  },
  { term: 'Form', meaning: 'Anything that can appear: a mountain, a word, a warmth, a button. Scenes describe forms.' },
  { term: 'Appearance', meaning: 'How a form looks from the Eye, at this moment and in this light.' },
  { term: 'Relationship', meaning: 'One form depending on a value of another, such as grass reading the shade.' },
  {
    term: 'Attention',
    meaning: 'What is being looked at, now, and how closely. To the machine, the queries the pixels make.',
  },
  { term: 'Object', meaning: 'Named values that belong together. A copy can change some of them and keep the rest.' },
  { term: 'Node', meaning: 'One small calculation in the graph a scene becomes. Its value is its answer.' },
  { term: 'Edge', meaning: 'A link from the node whose answer is read to the node that reads it.' },
  {
    term: 'Query',
    meaning: 'What attention asks: which direction, how wide, at what moment, for which value.',
  },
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
    pattern: 'saved scenes?',
  },
  { term: 'Edit', meaning: 'A change to an input, or to the saved scene. Undo removes it. The code calls it a patch.' },
  {
    term: 'Scene language',
    meaning:
      'The one way of writing a scene down. The saved scene, the controls and the picture are all views of it. It isn’t built yet.',
    pattern: 'scene language',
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
    pattern: 'partial evaluation',
  },
  {
    term: 'Expression',
    meaning: 'A small formula, such as how bright the sky is in a given direction.',
    pattern: 'expressions?',
  },
  {
    term: 'Basic operation',
    meaning: 'One of the few building blocks that every relationship should be made from. They aren’t settled yet.',
    pattern: 'basic operations?',
  },
  { term: 'Kernel', meaning: 'The small core program that works out expressions.', pattern: 'kernel' },
  {
    term: 'Connected scene',
    meaning: 'A small test scene in which a few things affect one another.',
    pattern: 'connected scenes?',
  },
  { term: 'Arising', meaning: 'The current version of Phylomorph, begun on 19 December 2026.', pattern: 'Arising' },
  {
    term: 'Landfall',
    meaning: 'An earlier version with meadows, trees and water. It still runs, and is no longer developed.',
    pattern: 'Landfall',
  },
  { term: 'Reference', meaning: 'A picture of the look being aimed at. Phylomorph didn’t draw it.' },
  { term: 'Bell &amp; Silence', meaning: 'A meditation app, and the first that will use Phylomorph.' },
];
