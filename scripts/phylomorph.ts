import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
// Build the scene and its three studies as single-file HTML pages. The scene and Body load the adjacent baked body.

import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src/phylomorph');
const DOCS = join(ROOT, 'docs/phylomorph');
// the source's own fingerprint, not HEAD's: a page stamped with HEAD is stale the moment it is committed, so every build
// after a commit changed the page and every ship saw a dirty docs/ (a build of the same source must give the same page)
// when the pages were built, as an ISO instant; a page shows it in the viewer's own time zone
// (the last commit to the sources, so the same source builds the same page; now, when the sources have uncommitted edits)
const BUILT = (() => {
  const git = (a: string) => execFileSync('git', a.split(' '), { cwd: ROOT }).toString().trim();
  try {
    if (!git('status --porcelain -- src scripts package.json'))
      return new Date(git('log -1 --format=%cI -- src scripts package.json')).toISOString();
  } catch (e) {
    process.stderr.write(`phylomorph: git could not give the commit time (${e}); the build time is now\n`);
  }
  return new Date().toISOString();
})();
const COMMIT = (() => {
  const h = createHash('sha1');
  const walk = (d: string): void => {
    for (const n of readdirSync(d).sort()) {
      const f = join(d, n);
      if (statSync(f).isDirectory()) walk(f);
      else h.update(n).update(readFileSync(f));
    }
  };
  walk(join(ROOT, 'src'));
  return h.digest('hex').slice(0, 7);
})();
// the commit the sources last changed in (as BUILT is the time of it): the About page links to it; DIRTY when the sources have edits since
const GIT = (() => {
  const git = (a: string) => execFileSync('git', a.split(' '), { cwd: ROOT }).toString().trim();
  try {
    return {
      hash: git('log -1 --format=%H -- src scripts package.json'),
      dirty: !!git('status --porcelain -- src scripts package.json'),
    };
  } catch (e) {
    process.stderr.write(`phylomorph: git could not give the commit (${e}); the About page will show none\n`);
    return { hash: '', dirty: false };
  }
})();
const APPS = new Set(['land', 'mountains']);
const MARK = '<!-- SCENE SCRIPT -->';
const STUDIES = [
  ['ink', 'Ink'],
  ['plant', 'Plant'],
  ['body', 'Body'],
  ['board', 'Light board'],
  ['land', 'Land'],
  ['mountains', 'Mountains'],
] as const;

/** a study that is one full-window view with its controls on it (design 16): no nav, no main, a home-screen web app */
function appPage(name: string, key: string, css: string, content: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="${name}">
<meta name="theme-color" content="#000000">
<title>${name} · Phylomorph</title>
<link rel="icon" href="img/mark.svg" type="image/svg+xml">
<link rel="manifest" href="${key}.webmanifest">
<style>${css}</style>
</head>
<body class="app-page">
${content.trim()}
${MARK}
</body>
</html>
`;
}

function studyPage(key: string, name: string, css: string, content: string): string {
  const links = [
    '<a href="index.html">Phylomorph</a>',
    ...STUDIES.map(
      ([page, label]) => `<a href="${page}.html"${page === key ? ' aria-current="page"' : ''}>${label}</a>`,
    ),
    '<a href="scene.html">Open the scene</a>',
  ];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} · Phylomorph</title>
<link rel="icon" href="img/mark.svg" type="image/svg+xml">
<style>${css}</style>
</head>
<body>
<main>
<nav aria-label="Phylomorph design">${links.join(' ')}</nav>
${content.trim()}
</main>
${MARK}
</body>
</html>
`;
}

// /terrain2/ was the page's address while the first Terrain page lived at /terrain/: a static redirect, keeping #hash and dropping ?query
/** the older demos are abandoned (Shawn, 2026-12-13): each carries one bar at its top that points at Landfall; `up` is the path from the page to the site's root */
const retired = (html: string, up: string): string => {
  const at = html.search(/<body[^>]*>/i);
  if (at < 0) throw new Error('a retired page has no <body> to put the Landfall bar in');
  const end = html.indexOf('>', at) + 1;
  const bar = `<a href="${up}landfall/" style="position:fixed;top:0;left:0;right:0;z-index:2147483647;display:block;padding:6px 12px;font:13px/1.3 system-ui,sans-serif;text-align:center;color:#fff4cc;background:rgba(24,19,11,.88);text-decoration:none;border-bottom:1px solid #ffd478">This demo is retired. The new one is <b>Landfall</b> &rarr;</a>`;
  return html.slice(0, end) + bar + html.slice(end);
};
const REDIRECT = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Terrain · Phylomorph</title>
<meta http-equiv="refresh" content="1; url=../terrain/">
<script>location.replace('../terrain/' + location.hash);</script>
</head>
<body>
<p><a href="../terrain/">Terrain</a></p>
</body>
</html>
`;

export async function buildPhylomorph(): Promise<string[]> {
  const css = readFileSync(join(SRC, 'studies/studies.css'), 'utf8');
  const pages = [
    { key: 'scene', entry: 'main.ts', html: readFileSync(join(SRC, 'page.html'), 'utf8') },
    { key: 'index', entry: 'home.ts', html: readFileSync(join(SRC, 'home.html'), 'utf8') },
    ...STUDIES.map(([key, label]) => ({
      key,
      entry: `studies/${key}.ts`,
      html: APPS.has(key)
        ? appPage(label, key, css, readFileSync(join(SRC, `studies/${key}.html`), 'utf8'))
        : studyPage(key, label, css, readFileSync(join(SRC, `studies/${key}.html`), 'utf8')),
    })),
  ];
  const output = await Promise.all(
    pages.map(async ({ key, entry, html }) => {
      const result = await build({
        entryPoints: [join(SRC, entry)],
        bundle: true,
        outfile: join(DOCS, `${key}.js`),
        sourcemap: 'linked', // key.js.map beside it, with the sources: a stack names src/…ts:line
        format: 'iife',
        target: 'es2022',
        legalComments: 'none',
        charset: 'utf8',
        loader: { '.glsl': 'text', '.svg': 'text' },
        define: { __COMMIT__: JSON.stringify(COMMIT), __BUILT__: JSON.stringify(BUILT) },
      });
      if (result.errors.length || !html.includes(MARK)) throw new Error(`Missing script or script marker for ${key}`);
      const path = join(DOCS, `${key}.html`);
      const page = retired(
        html.replace(MARK, () => `<script src="${key}.js?v=${encodeURIComponent(BUILT)}"></script>`),
        '',
      );
      return { key, path, page };
    }),
  );
  // Terrain is bundled: GLSL and SVG by the text loader
  const t2 = join(DOCS, 'terrain');
  mkdirSync(t2, { recursive: true });
  await build({
    entryPoints: [join(SRC, 'terrain/main.ts')],
    bundle: true,
    outfile: join(t2, 'main.js'),
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked', // main.js.map beside it, with the sources
    loader: { '.glsl': 'text', '.svg': 'text' },
    define: {
      __BUILT__: JSON.stringify(BUILT),
      __COMMIT__: JSON.stringify(GIT.hash),
      __DIRTY__: JSON.stringify(GIT.dirty),
    },
  });
  const terrainHtml = readFileSync(join(SRC, 'terrain/index.html'), 'utf8');
  const terrainScript = '<script src="main.js"></script>';
  if (!terrainHtml.includes(terrainScript)) throw new Error('terrain/index.html has no main.js script tag to stamp');
  writeFileSync(
    join(t2, 'index.html'),
    retired(
      terrainHtml.replace(terrainScript, () => `<script src="main.js?v=${encodeURIComponent(BUILT)}"></script>`),
      '../',
    ),
  ); // stamped like the other pages: a cached bundle never runs under a new page
  cpSync(join(SRC, 'terrain/moon.bin'), join(t2, 'moon.bin')); // the moon's albedo map, 128 KB, fetched by the page
  cpSync(join(SRC, 'terrain/stars.bin'), join(t2, 'stars.bin')); // the star catalogue: 830 KB, fetched by the page, not in the bundle
  cpSync(join(SRC, 'terrain/near.bin'), join(t2, 'near.bin')); // the faint stars near the Sun: 73 KB, fetched when the journey first leaves home
  writeFileSync(join(t2, 'built.txt'), BUILT); // the page reads this tiny stamp to tell whether a newer build is up
  // the water lab, /water/: its own folder page on Terrain's sheet shell, so its page takes Terrain's theme script and style (one stylesheet for both)
  const w2 = join(DOCS, 'water');
  mkdirSync(w2, { recursive: true });
  await build({
    entryPoints: [join(SRC, 'water/main.ts')],
    bundle: true,
    outfile: join(w2, 'main.js'),
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked',
    loader: { '.glsl': 'text', '.svg': 'text', '.bin': 'binary' },
    define: {
      __BUILT__: JSON.stringify(BUILT),
      __COMMIT__: JSON.stringify(GIT.hash),
      __DIRTY__: JSON.stringify(GIT.dirty),
    },
  });
  const from = terrainHtml.indexOf('<script>');
  const to = terrainHtml.indexOf('</style>') + '</style>'.length;
  if (from < 0 || to < from)
    throw new Error('terrain/index.html has no theme script and style to share with the water page');
  const waterHtml = readFileSync(join(SRC, 'water/index.html'), 'utf8');
  if (!waterHtml.includes('<!-- TERRAIN STYLE -->') || !waterHtml.includes(terrainScript))
    throw new Error('water/index.html has no TERRAIN STYLE marker or no main.js script tag to stamp');
  writeFileSync(
    join(w2, 'index.html'),
    retired(
      waterHtml
        .replace('<!-- TERRAIN STYLE -->', () => terrainHtml.slice(from, to))
        .replace(terrainScript, () => `<script src="main.js?v=${encodeURIComponent(BUILT)}"></script>`),
      '../',
    ),
  );
  writeFileSync(join(w2, 'built.txt'), BUILT);
  // the water lab rewrite, /water2/: its own folder page on Terrain's sheet shell, so its page takes Terrain's theme script and style (one stylesheet for both)
  const wd = join(DOCS, 'water2');
  mkdirSync(wd, { recursive: true });
  await build({
    entryPoints: [join(SRC, 'water2/main.ts')],
    bundle: true,
    outfile: join(wd, 'main.js'),
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked',
    loader: { '.glsl': 'text', '.svg': 'text', '.bin': 'binary' },
    define: {
      __BUILT__: JSON.stringify(BUILT),
      __COMMIT__: JSON.stringify(GIT.hash),
      __DIRTY__: JSON.stringify(GIT.dirty),
    },
  });
  const water2Html = readFileSync(join(SRC, 'water2/index.html'), 'utf8');
  if (!water2Html.includes('<!-- TERRAIN STYLE -->') || !water2Html.includes(terrainScript))
    throw new Error('water2/index.html has no TERRAIN STYLE marker or no main.js script tag to stamp');
  writeFileSync(
    join(wd, 'index.html'),
    retired(
      water2Html
        .replace('<!-- TERRAIN STYLE -->', () => terrainHtml.slice(from, to))
        .replace(terrainScript, () => `<script src="main.js?v=${encodeURIComponent(BUILT)}"></script>`),
      '../',
    ),
  );
  writeFileSync(join(wd, 'built.txt'), BUILT);
  // Landfall, /landfall/: the V8 coast in Form Language 0.2, on Terrain's sheet shell, so its page takes Terrain's theme script and style (one stylesheet for both)
  const ld = join(DOCS, 'landfall');
  mkdirSync(ld, { recursive: true });
  cpSync(join(SRC, 'terrain/moon.bin'), join(ld, 'moon.bin'));
  cpSync(join(SRC, 'terrain/stars.bin'), join(ld, 'stars.bin'));
  await build({
    entryPoints: [join(SRC, 'landfall/main.ts')],
    bundle: true,
    outfile: join(ld, 'main.js'),
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked',
    loader: { '.glsl': 'text', '.svg': 'text', '.bin': 'binary', '.form': 'text' },
    define: {
      __BUILT__: JSON.stringify(BUILT),
      __COMMIT__: JSON.stringify(GIT.hash),
      __DIRTY__: JSON.stringify(GIT.dirty),
    },
  });
  const landfallHtml = readFileSync(join(SRC, 'landfall/index.html'), 'utf8');
  if (!landfallHtml.includes('<!-- TERRAIN STYLE -->') || !landfallHtml.includes(terrainScript))
    throw new Error('landfall/index.html has no TERRAIN STYLE marker or no main.js script tag to stamp');
  writeFileSync(
    join(ld, 'index.html'),
    landfallHtml
      .replace('<!-- TERRAIN STYLE -->', () => terrainHtml.slice(from, to))
      .replace(terrainScript, () => `<script src="main.js?v=${encodeURIComponent(BUILT)}"></script>`),
  );
  writeFileSync(join(ld, 'built.txt'), BUILT);
  // Landfall next, /landfall/next/: the rewrite from scratch (meta/design/landfall-next.md), nothing shared with the code above
  const nd = join(ld, 'next');
  mkdirSync(nd, { recursive: true });
  cpSync(join(SRC, 'terrain/moon.bin'), join(nd, 'moon.bin')); // the sky library fetches these beside the page
  cpSync(join(SRC, 'terrain/stars.bin'), join(nd, 'stars.bin'));
  await build({
    entryPoints: [join(ROOT, 'src/landfall/main.ts')],
    bundle: true,
    loader: { '.form': 'text', '.glsl': 'text', '.svg': 'text', '.bin': 'binary' }, // the sky library is Terrain's: its GLSL, star and moon data
    outfile: join(nd, 'main.js'),
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked',
    define: {
      __BUILT__: JSON.stringify(BUILT),
      __COMMIT__: JSON.stringify(GIT.hash),
      __DIRTY__: JSON.stringify(GIT.dirty),
    },
  });
  writeFileSync(join(nd, 'built.txt'), BUILT); // the drawer's "a new version is out" check reads it
  const nextHtml = readFileSync(join(ROOT, 'src/landfall/index.html'), 'utf8');
  if (!nextHtml.includes('<script src="main.js"></script>'))
    throw new Error('landfall/index.html has no main.js script tag to stamp');
  writeFileSync(
    join(nd, 'index.html'),
    nextHtml.replace(
      '<script src="main.js"></script>',
      () => `<script src="main.js?v=${encodeURIComponent(BUILT)}"></script>`,
    ),
  );
  // the current's solver of /water2/, a module Worker the page starts by this address (off the page's thread)
  await build({
    entryPoints: [join(SRC, 'water/currentWorker.ts')],
    bundle: true,
    outfile: join(wd, 'current.js'),
    format: 'esm',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked',
  });
  // the coastal world of V8, /coastal/: a viewer that reads the published V8 files in coastal/v8/ at runtime (hand-written, committed: coastal/scene.html and v8/)
  const cd = join(DOCS, 'coastal');
  mkdirSync(cd, { recursive: true });
  await build({
    entryPoints: [join(SRC, 'coastal/main.ts')],
    bundle: true,
    outfile: join(cd, 'main.js'),
    define: { __COMMIT__: JSON.stringify(COMMIT), __BUILT__: JSON.stringify(BUILT) },
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked',
  });
  const coastalHtml = readFileSync(join(SRC, 'coastal/index.html'), 'utf8');
  if (!coastalHtml.includes(terrainScript)) throw new Error('coastal/index.html has no main.js script tag to stamp');
  writeFileSync(
    join(cd, 'index.html'),
    retired(
      coastalHtml.replace(terrainScript, () => `<script src="main.js?v=${encodeURIComponent(BUILT)}"></script>`),
      '../',
    ),
  );
  // the old address, /terrain2/: a redirect to /terrain/ with the hash (the one file the build writes there)
  const old = join(DOCS, 'terrain2');
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, 'index.html'), REDIRECT);
  return output.map(({ key, path, page }) => {
    writeFileSync(path, page);
    if (APPS.has(key)) {
      const label = STUDIES.find(([k]) => k === key)?.[1] ?? key;
      const manifest = {
        name: `${label} · Phylomorph`,
        short_name: label,
        start_url: `${key}.html`,
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [{ src: 'img/mark.svg', sizes: 'any', type: 'image/svg+xml' }],
      };
      writeFileSync(join(DOCS, `${key}.webmanifest`), JSON.stringify(manifest, null, 2));
    }
    const kb = (f: string) => (statSync(join(DOCS, f)).size / 1024).toFixed(0);
    return `docs/phylomorph/${key}.html (${kb(`${key}.html`)} KB + ${key}.js ${kb(`${key}.js`)} KB)`;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${(await buildPhylomorph()).join('\n')}\n`);
}
