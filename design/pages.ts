// The document's pages in reading order, in their groups. To add a page: write design/pages/<id>.ts (see
// design/README.md), import it here, and put it in a group.
import type { Group } from './page.ts';
import { page as body, note as bodyNote } from './pages/body.ts';
import { page as changes } from './pages/changes.ts';
import { page as errors } from './pages/errors.ts';
import { page as experience, note as experienceNote } from './pages/experience.ts';
import { page as history, note as historyNote } from './pages/history.ts';
import { page as land, note as landNote } from './pages/land.ts';
import { page as language, note as languageNote } from './pages/language.ts';
import { page as library, note as libraryNote } from './pages/library.ts';
import { page as light, note as lightNote } from './pages/light.ts';
import { page as making, note as makingNote } from './pages/making.ts';
import { page as model, note as modelNote } from './pages/model.ts';
import { page as painting, note as paintingNote } from './pages/painting.ts';
import { page as plan, note as planNote } from './pages/plan.ts';
import { page as plants, note as plantsNote } from './pages/plants.ts';
import { page as practices } from './pages/practices.ts';
import { page as questions } from './pages/questions.ts';
import { page as review, note as reviewNote } from './pages/review.ts';
import { page as runs, note as runsNote } from './pages/runs.ts';
import { page as runtime, note as runtimeNote } from './pages/runtime.ts';
import { page as status } from './pages/status.ts';
import { page as thoughts } from './pages/thoughts.ts';
import { page as tour } from './pages/tour.ts';
import { page as transform, note as transformNote } from './pages/transform.ts';
import { page as views, note as viewsNote } from './pages/views.ts';
import { page as water } from './pages/water.ts';
import { page as weak } from './pages/weak.ts';

export const GROUPS: Group[] = [
  { name: 'Tour', pages: [tour] },
  { name: 'Guide', pages: [experience, thoughts, making, practices] },
  { name: 'Model', pages: [model, language, transform] },
  { name: 'Library', pages: [painting, light, land, water, plants, views, body] },
  { name: 'Internals', pages: [runs, runtime, library, errors] },
  { name: 'Status', pages: [status] },
  { name: 'Decisions', pages: [plan, changes, weak, questions, review, history] },
];

/** What the Status page says under each page's rows: the pictures and prose that went with where the page stands today. */
export const NOTES: { page: string; body: string }[] = [
  { page: 'body', body: bodyNote },
  { page: 'experience', body: experienceNote },
  { page: 'history', body: historyNote },
  { page: 'land', body: landNote },
  { page: 'language', body: languageNote },
  { page: 'library', body: libraryNote },
  { page: 'light', body: lightNote },
  { page: 'making', body: makingNote },
  { page: 'model', body: modelNote },
  { page: 'painting', body: paintingNote },
  { page: 'plan', body: planNote },
  { page: 'plants', body: plantsNote },
  { page: 'review', body: reviewNote },
  { page: 'runs', body: runsNote },
  { page: 'runtime', body: runtimeNote },
  { page: 'transform', body: transformNote },
  { page: 'views', body: viewsNote },
];
