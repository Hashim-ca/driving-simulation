# Fewer bytes, 24 December

On the line before the first drive, gzip, without the pictures of the loading screen:

| What | Before | After | How |
|---|---|---|---|
| Models | 10.26 MB, 118 files | 5.15 MB, 4 files | own coder, `src/unpack.js`, `scripts/pack.mjs` |
| Engine | 756 KB | 272 KB | only the parts used, `scripts/engine.mjs` |
| Scripts | 960 KB | 777 KB | minified by the build (esbuild) |
| Baked light | 1110 KB | 1040 KB | same coder as the models, unpacked by the worker |
| Map | 718 KB | 511 KB | differences and columns, still JSON |

**The same?** Every number of every model comes back; the build checks all of them and stops otherwise. The order of points and triangles is another one, the first corner of a triangle too, and -0 is 0. Order is kept where it can be seen: glass, faces closer than 0.3 mm in one plane, and pairs back to back between which `Fade.thin` chooses. Map and light come back identical.

**Cost.** Cold in Safari's script engine, all models, busy machine, processor time: before 0.4 s, now 0.55 s with WebAssembly, 1.2 s with plain script (pages that forbid WebAssembly). Memory of the unpacker: 15.5 MB at most, gone when the worker is closed.

**After a change of the coder**: `node scripts/unpack/make.mjs` (needs clang), then build. The build compares script and WebAssembly.

## Caching, for whoever hosts the game
`scripts/site.mjs` puts all files but the page into a folder named after its contents, `v-<hash>/`. (Since 26 December each file has a folder of its own; one for all made every release a first visit.) With Next.js, in `headers()` of `next.config.mjs`:

    { source: "/soma-drive/v-:hash/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }

The usual default of static hosts makes the browser ask for every file again on each visit. With this line a second visit asks only for the page. Keep the folder of the version before for one release: a page still open from yesterday loads its sound worker late.

## Tried and left
- Lossless WebP or PNG as a carrier read back through a canvas: Safari's private mode adds noise to what is read back. The bundles are PNG files, but only their bytes are read.
- DecompressionStream with Brotli: only from iOS 18.4.
- An adaptive binary coder: 4.88 instead of 5.15 MB, but 1.6 s instead of 1.2 s in script.
- A coder of its own for the map: 554 KB, larger than the plain differences after gzip.
- Finer contexts for positions: 20 KB.
- All cars on the grid of 1/8192 m that the player's car has: 340 KB less, but it moves points by up to 0.06 mm.
- Not tried: packing the people's JPEG pictures once more (830 KB, perhaps a fifth), smaller sets of letters for the sign fonts (138 KB).
