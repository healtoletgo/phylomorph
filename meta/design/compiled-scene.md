# The compiled scene

Shawn, 2026-12-24: the page should load a compiled scene, made and checked whenever the scene is edited, kept beside its source, with whatever can be worked out beforehand already in it. Reviewed by Orin the same day; his changes are in.

## What there is

`npm run arising` compiles `src/landfall/scenes/bellstone-estuary.form`: it checks it (each error names its place) and writes what the page loads: `bellstone-estuary.json` (the land's numbers), `things.json` (what stands there, and where each run of a `.bin` lies), `people.bin`, `within.bin`. The rest is worked out from those at every load.

## What was measured (this Mac; a phone takes several times as long)

Behind a server that waits 60 ms a request and sends 50 Mbit/s, the first picture came at 1.43 s and everything stood at 2.8 s. Joining the page's 78 scripts into six made that 0.66 s and 2.0 s. What is left:

| Worked out at load | ms | sent instead, gzipped | at 50 Mbit/s |
|---|---|---|---|
| every leaf and branch (four workers since; one took this) | 1,440 in Node, all 2,808 plants that are seen | over 18 MB (measured with 254 plants) | over 3 s |
| ground cover, and the small stones (worker, beside the other) | 790 | 1.25 MB | 200 ms |
| the land's heights (GPU), needed by the first picture | 38 | 0.9 to 1.5 MB | 150 to 240 ms |

A result is compiled when sending it takes less time than working it out. So: the cover and stones, yes; leaves, no (share the work among several workers, nearest first); heights, no.

## The design

1. **`cover.bin`**, one more output of `npm run arising`, beside `people.bin` and like it: runs of numbers whose places are in `things.json` (`cover`). It holds what `ground-cover.ts` answers today: the map, the stones, their table. The page asks for it at once, with `things.json`.
2. Every `.bin` is stored gzipped, since GitHub Pages sends them as they are, and the page unpacks it (DecompressionStream). `people.bin` goes from 1.58 to 0.70 MB.
3. **Stamp.** `cover.bin` starts with a hash of the rest, and `things.json` holds the same hash. The page compares them, so a file from another build is an error that names it, not a wrong meadow.
4. `ground-cover.ts` becomes a plain function run by the build, and everything it is asked moves there from `furnish()`: the rocks and plants, the people's widths, the seeds' 0.55 m, the grid's layout, the river's levels. The page's worker for it goes.
5. **`src/arising/bellstone-estuary-heights.bin`**, committed: the heights and the river's levels as the page's own shaping (`shape.js`) makes them, because the build server has no GPU. It is for the build alone. It starts with the hash of what the shaping was given: `shapeInputs()`'s answer, `shaping-wgsl.js` and `shape.js`.
6. `npm run arising` compares that hash. If it differs: with a GPU it makes the heights again, in headless Chrome, and says so; on the build server it stops: `bellstone-estuary-heights.bin is older than the land. Run npm run arising on a machine with a GPU, and commit it.`

**The heights are made twice, on purpose**: on the device for the picture, and once for the build. Both run the same shader on the same numbers, and the hash holds them to it; what may differ is a float's last bits.

**The loop.** `npm run quick` runs this step inside its 10 s. The cover may add 1 s; past that it is made only when its inputs' hash has changed. Built, it adds 1 s (2.5 to 3.4 s) and is made every time.

**Kept between builds** (2026-12-24, Dakini; scripts/arising-scene.ts). The compiled scene is kept in `node_modules/.cache/arising-scene` until something it is made from changes: the modules that take part (esbuild says which), the files they read (noted as they are read), the kernel's grid, Node's version. `npm run arising` took 4.4 s; it takes 0.3 s when the scene has not changed and 3.3 to 3.9 s when it has, since the world is now evaluated once, not twice. The build server keeps nothing and compiles it each time.

## Language check

- Words: none new to the scene's language. "cover" is the page's word already (`cover.js`, `setCover`); "heights" is `shape.js`'s.
- Kinds: `.bin` with runs in `things.json` exists (`people.bin`). `bellstone-estuary-heights.bin` is a second generated file kept in git beside `bellstone-estuary.json`.
- Kernel: unchanged. No new command: `npm run arising` is the compile step.
- Second paths: closes one (the cover was decided at each load). Opens one, stated above (heights).
- Holes: `lift` (the summit slider) moves the land under a cover made for no lift, as today.

## The opening picture

Shawn, 2026-12-24: on the phone the scene takes a long time to open, "loading should be near instant".

**What was measured** (Safari on this Mac, programs the browser had never seen): the first picture came at 4.7 s and everything at 13.3 s; with the programs kept from an earlier visit, 0.4 s and 1.5 s. The difference is the browser building the GPU's programs. It does so after every new version, and a page cannot send built ones. Building each once, side by side, and what shows first, made it 1.9 s and 6.7 s (1cdb04e8). A phone takes longer.

Shawn, 2026-12-24: "dont fake anything". The first view comes from the live renderer. A stored picture made the scene look ready while the controls were unavailable. Show progress and let the visitor open the menu, copy a startup report or reload while the browser prepares the scene.
