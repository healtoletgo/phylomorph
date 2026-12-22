import type { Page } from '../page.ts';

// No parts: the build writes this page from the changes written in every other page (design/build.ts, deriveChanges).
export const page: Page = {
  id: 'changes',
  title: 'Every change',
  summary: 'All the changes in this document, by step.',
  generated: 'changes',
  parts: [],
};
