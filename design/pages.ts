// The document's pages in reading order, in their groups. To add a page: write design/pages/<id>.ts (see
// design/README.md), import it here, and put it in a group.
import type { Group } from './page.ts';
import { page as approach } from './pages/approach.ts';
import { page as architecture } from './pages/architecture.ts';
import { page as body } from './pages/body.ts';
import { page as calculated } from './pages/calculated.ts';
import { page as changes } from './pages/changes.ts';
import { page as drawing } from './pages/drawing.ts';
import { page as errors } from './pages/errors.ts';
import { page as evaluation } from './pages/evaluation.ts';
import { page as experience } from './pages/experience.ts';
import { page as forms } from './pages/forms.ts';
import { page as history } from './pages/history.ts';
import { page as land } from './pages/land.ts';
import { page as language } from './pages/language.ts';
import { page as library } from './pages/library.ts';
import { page as light } from './pages/light.ts';
import { page as making } from './pages/making.ts';
import { page as overview } from './pages/overview.ts';
import { page as painting } from './pages/painting.ts';
import { page as performance } from './pages/performance.ts';
import { page as philosophy } from './pages/philosophy.ts';
import { page as plan } from './pages/plan.ts';
import { page as plants } from './pages/plants.ts';
import { page as practices } from './pages/practices.ts';
import { page as questions } from './pages/questions.ts';
import { page as review } from './pages/review.ts';
import { page as runtime } from './pages/runtime.ts';
import { page as thoughts } from './pages/thoughts.ts';
import { page as tour } from './pages/tour.ts';
import { page as transform } from './pages/transform.ts';
import { page as views } from './pages/views.ts';
import { page as water } from './pages/water.ts';
import { page as weak } from './pages/weak.ts';

export const GROUPS: Group[] = [
  { name: 'Overview', pages: [overview, tour] },
  { name: 'Philosophy', pages: [philosophy, forms, transform, body, painting] },
  { name: 'Experience', pages: [experience, thoughts, making, practices] },
  { name: 'Nature', pages: [light, land, water, plants, views] },
  { name: 'Language', pages: [language, evaluation] },
  { name: 'Architecture', pages: [approach, architecture, calculated, runtime, library, drawing] },
  { name: 'Implementation', pages: [performance, errors] },
  { name: 'Plan', pages: [plan, changes, history] },
  { name: 'Review', pages: [review, weak, questions] },
];
