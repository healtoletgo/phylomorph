import { el } from './instruments.js';

// The Scene sheet: the view and the scene's state as they are now, then the scene as it is written, comments and all.
// The three are different things (meta/design/processes.md, The four parts), so each has its own heading.

const percent = (n) => `${Math.round(100 * n)}%`;
const degrees = (n) => `${Number(n.toFixed(1))}°`;
const hours = (n) => {
  const minutes = Math.floor(n * 60 + 1e-6);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/** what the page's `view` holds of the view, each with its words @type {Record<string, [string, (v: any) => string]>} */
const VIEW = {
  yaw: ['Facing', (n) => `${degrees(n)} clockwise from north`],
  pitch: ['Tilt', (n) => (n === 0 ? 'level' : `${degrees(Math.abs(n))} ${n > 0 ? 'up' : 'down'}`)],
  fov: ['Field of view', degrees],
  lens: ['Projection', (name) => (name === 'perspective' ? 'rectilinear' : name)],
};
/** and of the scene's state @type {Record<string, [string, (v: any) => string]>} */
const STATE = {
  date: ['Date', String],
  hour: ['Hour', hours],
  latitude: ['Latitude', (n) => `${degrees(Math.abs(n))} ${n < 0 ? 'south' : 'north'}`],
  sun: ['Sun', (at) => (at ? `placed by hand at ${at.map(degrees).join(', ')}` : 'where the date and hour put it')],
  cumulus: ['Clouds', percent],
  windSpeed: ['Wind', (n) => `${n.toFixed(1)} m/s`],
  windFrom: ['Wind from', degrees],
  windGust: ['Gusts', percent],
  visibility: ['Visibility', (n) => `${Math.round(n)} km`],
  mist: ['Mist', percent],
  haze: ['Haze', (n) => `${n.toFixed(2)}×`],
  aurora: ['Aurora', percent],
  moons: ['Moons', String],
  grown: ['Growth', percent],
  snow: ['Snow', (on) => (on ? 'shown' : 'hidden')],
  snowLine: ['Snow line', (n) => `${Math.round(n)} m`],
  lift: ['Summit raised', (n) => `${Math.round(n)} m`],
  layers: ['Shown within the body', (names) => names.join(', ') || 'nothing'],
  look: ['Look', (name) => (name === 'none' ? 'as it is' : name)],
};

/** @param {string} id @param {[string, string][]} rows */
function list(id, rows) {
  el(id).replaceChildren(
    ...rows.flatMap(([name, value]) => {
      const [term, words] = [document.createElement('dt'), document.createElement('dd')];
      term.textContent = name;
      words.textContent = value;
      return [term, words];
    }),
  );
}

/** Open the sheet. `written` is where the scene is written and a way to read it; a study without one shows its settings.
 * @param {{title: string}} definition @param {Record<string, any>} now the page's `view`
 * @param {{file: string, read: () => Promise<string>}|undefined} written @param {(error: unknown, doing: string) => void} fail */
export async function openScene(definition, now, written, fail) {
  const rows = (names) =>
    Object.entries(names)
      .filter(([key]) => now[key] !== undefined)
      .map(([key, [name, words]]) => /** @type {[string, string]} */ ([name, words(now[key])]));
  // (what has no words here yet is still listed, by the name the code has for it)
  const others = Object.entries(now)
    .filter(([key, value]) => !(key in VIEW) && !(key in STATE) && value !== undefined)
    .map(([key, value]) => /** @type {[string, string]} */ ([key, JSON.stringify(value)]));
  el('scene-name').textContent = definition.title;
  list('scene-view', rows(VIEW));
  list('scene-state', [...rows(STATE), ...others]);
  el('scene-file').textContent = written
    ? `${written.file}, as its author wrote it`
    : 'This study has no scene file. These are its settings, from src/arising/scenes.js';
  const source = el('source');
  source.textContent = written ? 'Loading the scene…' : JSON.stringify(definition, null, 2);
  const sheet = el('description');
  sheet.showModal();
  sheet.scrollTop = 0;
  if (!written) return;
  try {
    source.textContent = await written.read();
  } catch (error) {
    source.textContent = `The scene could not be read. ${error}`;
    fail(error, 'Reading the scene');
  }
}
