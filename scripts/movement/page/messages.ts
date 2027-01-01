// The page's one place for what went wrong and what was done: nothing fails without a line here.
const said = new Map<string, { item: HTMLLIElement; times: number }>();

export function say(text: string, kind: 'error' | 'note' = 'error'): void {
  const list = document.getElementById('messages');
  if (!list) throw new Error(`The page has no list of messages, to say: ${text}`);
  const had = said.get(text);
  if (had?.item.isConnected) {
    had.times += 1;
    had.item.textContent = `${text} (${had.times} times)`;
    return;
  }
  const item = document.createElement('li');
  item.className = kind;
  item.textContent = text;
  item.title = 'Press to put away';
  item.onclick = () => item.remove();
  list.append(item);
  said.set(text, { item, times: 1 });
}
export const words = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export const element = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no element "${id}".`);
  return found as T;
};
/** an answer of the server's, or an error that says what was asked and what it said */
export async function get(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init).catch((error: unknown) => {
    throw new Error(
      `Could not reach ${url} (${words(error)}). Is this computer online, or on your own machine, is "movement.ts show" still running?`,
    );
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}: ${await response.text()}`);
  return response;
}
/** say over the stage what it shows, and quietly what more there is to say of it */
export function entitle(doing: string, known: string): void {
  element('doing').textContent = doing;
  element('known').textContent = known;
}
/** show a button as one of the page's icons, with what it does as its name */
export function iconOf(button: HTMLElement, icon: string, name: string): void {
  button.querySelector('use')?.setAttribute('href', `#icon-${icon}`);
  if (button.dataset['tip'] === undefined) button.title = name;
  else button.dataset['tip'] = name;
  button.setAttribute('aria-label', name);
}
