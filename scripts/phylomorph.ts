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
        define: { __COMMIT__: JSON.stringify(COMMIT), __BUILT__: JSON.stringify(BUILT) },
      });
      if (result.errors.length || !html.includes(MARK)) throw new Error(`Missing script or script marker for ${key}`);
      const path = join(DOCS, `${key}.html`);
      const page = html.replace(MARK, () => `<script src="${key}.js?v=${encodeURIComponent(BUILT)}"></script>`);
      return { key, path, page };
    }),
  );
  // terrain2 is bundled: GLSL by the text loader; the old terrain's two script files (classic scripts there) get their export here
  const t2 = join(DOCS, 'terrain2');
  mkdirSync(t2, { recursive: true });
  await build({
    entryPoints: [join(SRC, 'terrain2/main.ts')],
    bundle: true,
    outfile: join(t2, 'main.js'),
    format: 'iife',
    target: 'es2022',
    legalComments: 'none',
    sourcemap: 'linked', // main.js.map beside it, with the sources
    loader: { '.glsl': 'text', '.svg': 'text' },
    define: { __BUILT__: JSON.stringify(BUILT) },
    plugins: [
      {
        name: 'terrain-scripts',
        setup(b) {
          const adapt = (filter: RegExp, to: (src: string) => string) =>
            b.onLoad({ filter }, (a) => ({ contents: to(readFileSync(a.path, 'utf8')), loader: 'js' }));
          adapt(/terrain[\\/]templates\.js$/, (s) => `${s}\nexport { TEMPLATES };`);
          adapt(/terrain[\\/]migrate\.js$/, (s) =>
            s
              .replace(/^\(function \(\) \{/m, 'export const migrateConfig = (function () {')
              .replace(/^ {2}if \(typeof window .*$/m, '  return migrateConfig;'),
          );
        },
      },
    ],
  });
  cpSync(join(SRC, 'terrain2/index.html'), join(t2, 'index.html'));
  cpSync(join(SRC, 'terrain2/stars.bin'), join(t2, 'stars.bin')); // the star catalogue: 830 KB, fetched by the page, not in the bundle
  cpSync(join(SRC, 'terrain2/near.bin'), join(t2, 'near.bin')); // the faint stars near the Sun: 73 KB, fetched when the journey first leaves home
  writeFileSync(join(t2, 'built.txt'), BUILT); // the page reads this tiny stamp to tell whether a newer build is up
  // the terrain lab is static files: copied as they are
  cpSync(join(SRC, 'terrain'), join(DOCS, 'terrain'), { recursive: true });
  writeFileSync(
    join(DOCS, 'terrain', 'built.js'),
    `window.BUILT = ${JSON.stringify({ at: BUILT, commit: COMMIT })};\n`,
  );
  // each build's scripts get their own URLs, so a browser holding an older build's files cannot mix them in
  const v = encodeURIComponent(BUILT);
  for (const f of ['index.html', 'app.js', 'render.js', 'worker.js', 'language.js', 'view.js']) {
    const file = join(DOCS, 'terrain', f);
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(
        /(src|from) ?(=?) ?(["'])(\.?\/?)((?:vendor\/atmosphere\/)?[a-z]+\.js)\3/g,
        (_m, a, eq, q, dot, name) => `${a}${a === 'from' ? ' ' : eq}${q}${dot}${name}?v=${v}${q}`,
      ),
    );
  }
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
