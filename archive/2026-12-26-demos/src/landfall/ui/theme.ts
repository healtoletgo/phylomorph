// The interface's theme (not the scene's day and night): System follows the device, or Light, or Dark.
// The choice is kept in
// localStorage; the resolved theme is data-theme on <html> ('light' or 'dark'),
// set before first paint by the inline script in
// index.html and kept here. Canvases read their colours from the page's variables with `ink()`.

import { note } from '../log.ts';

export type Choice = 'system' | 'light' | 'dark';
export const CHOICES: readonly Choice[] = ['system', 'light', 'dark'];
const KEY = 'terrain.theme';
const query = matchMedia('(prefers-color-scheme: light)');

const stored = (): Choice => {
  try {
    const s = localStorage.getItem(KEY);
    return CHOICES.find((c) => c === s) ?? 'system';
  } catch (e) {
    note(`the saved theme could not be read: ${e}; following the device instead`);
    return 'system';
  }
};

let choice: Choice = stored();

/** the theme in use: 'light' or 'dark' */
export const theme = (): string => document.documentElement.dataset['theme'] ?? 'dark';

const apply = () => {
  document.documentElement.dataset['theme'] = choice === 'system' ? (query.matches ? 'light' : 'dark') : choice;
};
apply();
query.addEventListener('change', apply);

export const choiceOf = (): Choice => choice;

export function setTheme(c: Choice): void {
  choice = c;
  apply();
  try {
    localStorage.setItem(KEY, c);
  } catch (e) {
    note(`the theme could not be saved, so it lasts only until the page is closed: ${e}`);
  }
}

/** a colour of the page's palette, by variable name (for canvases, which cannot use var()) */
export const ink = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
