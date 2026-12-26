// Quiet failures (offline, a cancelled request, a fallback): never an alarm over the scene, never silent. Each is
// kept here with its time, shown small and grey at the foot of the page (the latest one), logged to the console,
// and listed in the benchmark's copied report. Failures that are bugs go to the red messages (main.ts `show`).
export const notes: string[] = [];

export function note(text: string): void {
  const line = `${new Date().toISOString().slice(11, 19)} ${text}`;
  notes.push(line);
  if (notes.length > 50) notes.shift();
  // biome-ignore lint/suspicious/noConsole: a note is quiet, not silent: the console keeps it as well
  console.warn(text);
  const el = document.getElementById('note');
  if (el) el.textContent = text;
}
