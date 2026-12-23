import type { Page } from '../page.ts';

// No parts: the build writes this page from design/status.ts (design/build.ts, deriveStatus).
export const page: Page = {
  id: 'status',
  title: 'Status',
  summary: 'What is built, partly built and not built, page by page.',
  body: [].join(''),
};
