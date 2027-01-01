// The movement library's page, served to this machine only, or with `lan` to read on the network it is on (meta/design/movement-library.md). The page asks nothing of any other
// host: the pose model and its wasm are served from here, and a Content-Security-Policy holds the page to it.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { kept } from './kept.ts';
import { hasKimodo, makeMoves } from './kimodo.ts';
import { poseOf, traveller } from './library.ts';
import { recordedLinks, wholeLibrary, wholeLinks, wholePacks, wholeRules } from './library-files.ts';
import { bodyDrawn, packsAlone } from './opening.ts';
import { POINTS, type Point } from './points.ts';
import { body } from './rig.ts';
import { bytesOf, stoodOf } from './stood.ts';
import { type Between, checked, type Generated, type Take } from './take.ts';

const PORT = 4747;
/** the largest take the page may send, bytes: half an hour of one camera */
const LARGEST = 64 * 2 ** 20;
const POLICY = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');
/** Phylomorph's library as npm run arising builds it, and what its files are */
const LIBRARY = fileURLToPath(new URL('../../docs/phylomorph/arising', import.meta.url));
const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.form': 'text/plain; charset=utf-8',
};
const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
/** the models the page asks for: the source each is fetched with, and its file */
const MODELS: Record<string, [source: string, file: string]> = {
  '/pose.task': ['videos', 'pose_landmarker_heavy.task'],
  '/hand.task': ['webcam', 'hand_landmarker.task'],
  '/face.task': ['webcam', 'face_landmarker.task'],
};
const WASM = here('../../node_modules/@mediapipe/tasks-vision/wasm');

interface Listed {
  source: string;
  file: string;
  name: string;
  says: string;
  seconds: number;
  generated?: Generated;
}
class Refused extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** What each take says of itself, and when its file was last changed. It is kept between runs, as to read them all takes ten seconds. */
const LISTED = kept('index', 'listed.json');
const listed = new Map<string, { at: number; listed: Listed }>(listedBefore());
function listedBefore(): [string, { at: number; listed: Listed }][] {
  if (!fs.existsSync(LISTED)) return [];
  try {
    const was = JSON.parse(fs.readFileSync(LISTED, 'utf8')) as [string, { at: number; listed: Listed }][];
    const whole = ([full, one]: (typeof was)[number]): boolean =>
      typeof full === 'string' &&
      Number.isFinite(one.at) &&
      Number.isFinite(one.listed.seconds) &&
      [one.listed.source, one.listed.file, one.listed.name, one.listed.says].every((x) => typeof x === 'string');
    if (!Array.isArray(was) || !was.every(whole)) throw new Error('it is not a list of takes');
    return was;
  } catch (error) {
    process.stderr.write(`show: ${LISTED} cannot be used, so every take is read again: ${(error as Error).stack}\n`);
    return [];
  }
}
/** every take there is now; one that cannot be read is named on stderr and left out, and the page is told */
function takes(): { takes: Listed[]; broken: string[] } {
  const out: Listed[] = [];
  const broken: string[] = [];
  const fresh: string[] = [];
  const root = kept('takes');
  if (!fs.existsSync(root)) return { takes: out, broken };
  for (const source of fs.readdirSync(root, { withFileTypes: true })) {
    if (!source.isDirectory()) continue;
    for (const file of fs.readdirSync(path.join(root, source.name)).sort()) {
      if (!file.endsWith('.json')) continue;
      const full = path.join(root, source.name, file);
      try {
        const at = fs.statSync(full).mtimeMs;
        let entry = listed.get(full);
        if (entry?.at !== at) {
          const take = checked(JSON.parse(fs.readFileSync(full, 'utf8')) as Take);
          const seconds = take.times.at(-1) ?? 0;
          entry = {
            at,
            listed: {
              source: source.name,
              file,
              name: take.name,
              says: take.says,
              seconds,
              ...(take.generated && { generated: take.generated }),
            },
          };
          listed.set(full, entry);
          fresh.push(full);
        }
        out.push(entry.listed);
      } catch (error) {
        process.stderr.write(`show: ${full}: ${(error as Error).stack}\n`);
        broken.push(`${source.name}/${file}: ${(error as Error).message}`);
      }
    }
  }
  if (fresh.length) {
    try {
      fs.mkdirSync(path.dirname(LISTED), { recursive: true });
      fs.writeFileSync(LISTED, JSON.stringify([...listed]));
    } catch (error) {
      process.stderr.write(`show: ${LISTED} was not kept, so the next start is slow: ${(error as Error).stack}\n`);
    }
  }
  return { takes: out, broken };
}

/** A take the page recorded, as it sent it: its name, times and points. Where it came from is said here, not by the page. */
function recorded(text: string): Take {
  let sent: unknown;
  try {
    sent = JSON.parse(text);
  } catch (error) {
    throw new Refused(400, `The recording is not JSON: ${(error as Error).message}`);
  }
  const { name, points, times, frames, face } = (sent ?? {}) as Record<string, unknown>;
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,59}$/.test(name))
    throw new Refused(400, 'A name is 1 to 60 letters, digits, spaces, "-" or "_", and begins with a letter or digit.');
  if (!Array.isArray(points) || !points.every((p) => POINTS.includes(p as Point)))
    throw new Refused(400, 'The recording’s points are not a list of a body’s points.');
  if (!Array.isArray(times) || !times.every((t) => Number.isFinite(t)))
    throw new Refused(400, 'The recording’s times are not a list of numbers.');
  if (!Array.isArray(frames) || !frames.every((f) => Array.isArray(f)))
    throw new Refused(400, 'The recording’s frames are not a list of lists.');
  if (!(frames as unknown[][]).some((f) => f.some(Boolean)))
    throw new Refused(400, 'Nobody is seen in the recording, so it is not kept.');
  const take: Take = {
    ...{ format: 'take 1', name: `webcam ${name}`, person: 'webcam', says: name, sizes: 'estimated' },
    source: {
      url: 'webcam',
      licence: 'private: recorded here',
      credit: 'recorded on this machine',
      // (there is no file that was read: this is of the frames themselves)
      sha256: createHash('sha256').update(JSON.stringify(frames)).digest('hex'),
      // (it is sent as it ends)
      recorded: new Date(Date.now() - 1000 * Number(times.at(-1) ?? 0)).toISOString(),
    },
    ...{ worked: points as Point[], points: points as Point[], times: times as number[] },
    frames: frames as Take['frames'],
    ...(face ? { face: face as NonNullable<Take['face']> } : {}),
  };
  try {
    return checked(take);
  } catch (error) {
    throw new Refused(400, (error as Error).message);
  }
}
async function bodyOf(req: IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += (part as Buffer).length;
    // (read to the end, and keep nothing past the cap, so that the answer reaches the page)
    if (size <= LARGEST) parts.push(part as Buffer);
  }
  if (size > LARGEST) throw new Refused(413, `The recording is over ${LARGEST / 2 ** 20} MB. Record a shorter one.`);
  return Buffer.concat(parts).toString('utf8');
}

/** the library as the ways are made of it, but for those a model generated, which would shape what is made next; read when the first is asked for */
let going: { poses: ReturnType<typeof wholeLibrary>['poses']; to: ReturnType<typeof traveller>['to'] } | null = null;
/** Have Kimodo make moves between two poses of the library, as long as ours takes, and to where ours would come to. */
function generate(text: string): Promise<number> {
  let sent: Partial<Between> | null;
  try {
    sent = JSON.parse(text) as Partial<Between> | null;
  } catch (error) {
    throw new Refused(400, `What was asked for is not JSON: ${(error as Error).message}`);
  }
  if (!going) {
    const { poses } = wholeLibrary();
    going = { poses, to: traveller(body, wholeRules(), poses, recordedLinks()).to };
  }
  const { poses, to } = going;
  const find = (end: 'from' | 'to'): { pose: string; otherSide: boolean; at: number } => {
    const { pose, otherSide } = sent?.[end] ?? {};
    const at = poses.findIndex(({ name }) => name === pose);
    if (at < 0 || typeof otherSide !== 'boolean')
      throw new Refused(400, `No pose of the library is ${JSON.stringify(pose)}, to go ${end}.`);
    return { pose: pose as string, otherSide, at };
  };
  const [first, last] = [find('from'), find('to')];
  const start = poseOf(body, poses[first.at] as (typeof poses)[number], first.otherSide);
  const way = to(start, last.at, last.otherSide);
  const between: Between = {
    from: { pose: first.pose, otherSide: first.otherSide },
    to: { pose: last.pose, otherSide: last.otherSide },
  };
  return makeMoves(between, start, way.at(way.seconds), way.seconds);
}

/** the page's own programs, each in one file: its own, and the worker that chooses the ways */
export async function pageScripts(): Promise<Record<'main' | 'worker' | 'mainMap' | 'workerMap', Uint8Array>> {
  const bundled = await build({
    entryPoints: { main: here('page/main.ts'), worker: here('page/worker.ts') },
    outdir: '/',
    ...{ bundle: true, format: 'esm', target: 'es2023', write: false, sourcemap: 'linked', minify: true },
    // (the library is brought by its address, as another website would: stage.ts)
    external: ['/arising/*'],
    alias: { 'mediapipe-vision': '@mediapipe/tasks-vision' },
  });
  const made = (name: string): Uint8Array => {
    const script = bundled.outputFiles.find((file) => path.basename(file.path) === name);
    if (!script) throw new Error(`esbuild made no ${name} for the page.`);
    return script.contents;
  };
  return {
    ...{ main: made('main.js'), worker: made('worker.js') },
    ...{ mainMap: made('main.js.map'), workerMap: made('worker.js.map') },
  };
}

/** this machine's own address on the network at home or at work */
function onNetwork(): string {
  const all = Object.values(networkInterfaces()).flatMap((list) =>
    (list ?? []).flatMap(({ family, internal, address }) => (family === 'IPv4' && !internal ? [address] : [])),
  );
  const at = all.find((one) => /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(one));
  if (!at) throw new Error('This machine is on no private network, so there is none to show the page on.');
  return at;
}
export async function show(given: string[]): Promise<void> {
  // (on the network it can only be read: nobody there makes or keeps anything here, or sees what a webcam recorded)
  const lan = given.includes('lan');
  const words = given.filter((word) => word !== 'lan');
  const host = lan ? onNetwork() : '127.0.0.1';
  const asked = words[0] === undefined ? PORT : Number(words[0]);
  if (!Number.isInteger(asked) || asked < 0 || asked > 65535)
    throw new Error(
      `"${words[0]}" is no port. Write movement.ts show, or show and a number from 0 to 65535, and lan for the network.`,
    );
  const scripts = await pageScripts();
  // (read once, all of one time: the library may be made anew while the page is open, a file at a time)
  const once =
    <T extends Buffer | string | Uint8Array>(now: T) =>
    (): T =>
      now;
  const fixed: Record<string, [type: string, read: () => Buffer | string | Uint8Array]> = {
    '/': ['text/html; charset=utf-8', once(fs.readFileSync(here('page/index.html')))],
    '/style.css': ['text/css', once(fs.readFileSync(here('page/style.css')))],
    '/main.js': ['text/javascript', () => scripts.main],
    '/worker.js': ['text/javascript', () => scripts.worker],
    '/main.js.map': ['application/json', () => scripts.mainMap],
    '/worker.js.map': ['application/json', () => scripts.workerMap],
    '/body.bin': ['application/octet-stream', once(bodyDrawn(here('../phylomorph-body/body.bin')))],
    '/links.json': ['application/json', once(JSON.stringify(wholeLinks()))],
    '/packs.json': ['application/json', once(JSON.stringify(wholePacks()))],
    '/rules.json': ['application/json', once(JSON.stringify(wholeRules()))],
    '/blendshapes.json': ['application/json', once(fs.readFileSync(here('library/blendshapes.json')))],
    '/poses.json': ['application/json', once(JSON.stringify(wholeLibrary()))],
    '/stood.bin': ['application/octet-stream', once(bytesOf(stoodOf(body, wholeLibrary().poses)))],
    '/takes.json': ['application/json', () => JSON.stringify({ ...seenTakes(), generates: !lan && hasKimodo() })],
  };
  // (the library that draws the page)
  const built = fs.existsSync(LIBRARY) ? fs.readdirSync(LIBRARY, { recursive: true, withFileTypes: true }) : [];
  for (const file of built.filter((one) => one.isFile())) {
    const at = path.join(file.parentPath, file.name);
    const type = TYPES[path.extname(file.name)] ?? 'application/octet-stream';
    fixed[`/arising/${path.relative(LIBRARY, at)}`] = [type, once(fs.readFileSync(at))];
  }
  if (!Object.hasOwn(fixed, '/arising/level.js'))
    throw new Error(`Phylomorph's library, which draws the page, is not in ${LIBRARY}. Run npm run arising first.`);
  for (const { name, told, stood } of packsAlone(body)) {
    // (as `answer` reads an address, with a space for its %20)
    const file = `/packs/${name}`;
    fixed[`${file}.json`] = ['application/json', once(JSON.stringify(told))];
    fixed[`${file}.bin`] = ['application/octet-stream', once(stood)];
  }
  let address = '';
  const seenTakes = (): ReturnType<typeof takes> => {
    const all = takes();
    return lan ? { ...all, takes: all.takes.filter(({ source }) => source !== 'webcam') } : all;
  };
  // (the links are 20 MB, and a fifth of it packed; what is fixed is packed once)
  const packed = new Map<string, Buffer>();
  const packedOf = (url: string, content: Buffer | string | Uint8Array): Buffer => {
    const was = packed.get(url) ?? gzipSync(content);
    packed.set(url, was);
    return was;
  };
  if (lan) for (const [url, [, read]] of Object.entries(fixed)) if (url !== '/takes.json') packedOf(url, read());
  /** what each is, in short: a browser that has it asks only whether it is still that */
  const marks = new Map<string, string>();
  const markOf = (url: string, content: Buffer | string | Uint8Array): string => {
    const was = marks.get(url) ?? `W/"${createHash('sha256').update(content).digest('base64url').slice(0, 22)}"`;
    marks.set(url, was);
    return was;
  };
  function sendFixed(
    req: IncomingMessage,
    res: ServerResponse,
    url: string,
    type: string,
    content: Buffer | string | Uint8Array,
  ): void {
    const more = { etag: markOf(url, content), 'cache-control': 'no-cache', vary: 'accept-encoding' };
    if (req.headers['if-none-match'] === more.etag) send(res, 304, type, '', more);
    else if (lan && /\bgzip\b/.test(String(req.headers['accept-encoding'])))
      send(res, 200, type, packedOf(url, content), { ...more, 'content-encoding': 'gzip' });
    else send(res, 200, type, content, more);
  }

  const send = (
    res: ServerResponse,
    status: number,
    type: string,
    content: Buffer | string | Uint8Array,
    more: Record<string, string> = {},
  ) => {
    res.writeHead(status, {
      'content-type': type,
      'content-security-policy': POLICY,
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      ...more,
    });
    res.end(content);
  };
  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.headers.host !== address) throw new Refused(403, `This page is only at http://${address}/.`);
    const url = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    if (lan && req.method !== 'GET') throw new Refused(403, 'On the network the page can only be looked at.');
    if (req.method === 'POST' && url === '/take') {
      if (req.headers.origin !== `http://${address}` || req.headers['content-type'] !== 'application/json')
        throw new Refused(403, 'Only this page may save a take.');
      const take = recorded(await bodyOf(req));
      fs.mkdirSync(kept('takes', 'webcam'), { recursive: true });
      const to = kept('takes', 'webcam', `${take.says}.json`);
      try {
        fs.writeFileSync(to, JSON.stringify(take), { flag: 'wx' });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        throw new Refused(409, `There is already a recording called "${take.says}". Give this one another name.`);
      }
      process.stdout.write(`show: kept ${to}\n`);
      send(res, 201, 'application/json', JSON.stringify({ file: `${take.says}.json` }));
      return;
    }
    if (req.method === 'POST' && url === '/generate') {
      if (req.headers.origin !== `http://${address}` || req.headers['content-type'] !== 'application/json')
        throw new Refused(403, 'Only this page may ask for moves.');
      const count = await generate(await bodyOf(req));
      return send(res, 201, 'application/json', JSON.stringify({ count }));
    }
    if (req.method !== 'GET') throw new Refused(405, `${req.method} is not done here.`);
    const known = fixed[url];
    if (known && url !== '/takes.json') return sendFixed(req, res, url, known[0], known[1]());
    if (known) return send(res, 200, known[0], known[1]());
    // (a name from the address is only ever looked up among the names there are, never made into a path)
    const [, kind, first, second] = url.split('/');
    if (kind === 'wasm' && second === undefined && fs.readdirSync(WASM).includes(first ?? '')) {
      const type = first?.endsWith('.wasm') ? 'application/wasm' : 'text/javascript';
      return send(res, 200, type, fs.readFileSync(path.join(WASM, first as string)));
    }
    if (kind === 'take') {
      const found = seenTakes().takes.find((t) => t.source === first && t.file === second);
      if (found) return send(res, 200, 'application/json', fs.readFileSync(kept('takes', found.source, found.file)));
    }
    const task = MODELS[url];
    if (task) {
      const model = kept(...task);
      if (!fs.existsSync(model))
        throw new Refused(404, `${task[1]} is not here. Run: node scripts/movement/movement.ts fetch ${task[0]}`);
      return send(res, 200, 'application/octet-stream', fs.readFileSync(model));
    }
    throw new Refused(404, `Nothing is at ${url}.`);
  }
  const server = createServer((req, res) => {
    answer(req, res).catch((error: unknown) => {
      const status = error instanceof Refused ? error.status : 500;
      process.stderr.write(
        `show: ${req.method} ${req.url}: ${status}: ${error instanceof Error ? error.stack : error}\n`,
      );
      if (res.headersSent) res.destroy();
      else send(res, status, 'text/plain; charset=utf-8', (error as Error).message);
    });
  });
  const listen = (port: number) =>
    new Promise<void>((done, fail) => {
      server.once('error', fail);
      server.listen(port, host, () => {
        server.off('error', fail);
        done();
      });
    });
  try {
    await listen(asked);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE' || words[0] !== undefined) throw error;
    process.stderr.write(`show: port ${asked} is in use, so another is taken.\n`);
    await listen(0);
  }
  const at = server.address();
  if (!at || typeof at === 'string') throw new Error('The server has no address.');
  address = `${host}:${at.port}`;
  server.on('error', (error) => process.stderr.write(`show: ${error.stack}\n`));
  process.stdout.write(`The movement library is at http://${address}/ (Ctrl-C ends it)\n`);
}
