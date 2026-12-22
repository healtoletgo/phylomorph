import type { Page } from '../page.ts';

// No parts: the build writes this page from the weak point of every other page (design/build.ts, deriveWeak).
export const page: Page = {
  id: 'weak',
  title: 'Weak points',
  summary: 'The weakest part of every page, in one list.',
  generated: 'weak',
  parts: [],
};
