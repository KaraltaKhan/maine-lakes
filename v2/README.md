# Maine Lakes v2

A rewrite of the atlas in TypeScript, Svelte 5, Vite and MapLibre GL. It replaced the original single-file atlas (v1), which is in the git history just before the commit "Replace the original atlas with v2". GitHub Pages serves the built site from the parent folder.

Needs Node 22.22.2 or later in the 22 series, 24.15 or later in the 24 series, or 26 and up, and [tippecanoe](https://github.com/felt/tippecanoe) (`brew install tippecanoe`).

```bash
npm install
npm run dev      # converts the data, then serves with live reload
npm run build    # static site in dist/, for any web host
npm run site     # builds, then copies the site to the parent folder for GitHub Pages
npm test         # filter, search and address logic
npm run check    # types
```

- `scripts/build-data.mjs` converts the v1 data files in the parent folder into `public/data/`, and stops if it finds duplicate ids, waters outside Maine or unknown rule codes.
- `src/lib/`: data loading, filters, search, address bar state, map style.
- `src/components/`: map, side panel, details sheet.
- `src/atlas.css`: the design. Each water is shown by its own outline and its fishery color, and everything else stays plain. Colors and sizes are CSS variables at the top; the map colors are in `src/lib/style.ts` and `src/lib/data.ts`.

Basemaps come from OpenFreeMap (Field, Street, Dark) and USGS The National Map (Topo, Satellite). Neither needs a key.

Lake and river outlines are vector tiles in one file, `atlas.pmtiles`, read in small pieces. The web host must support HTTP Range requests, as GitHub Pages and Cloudflare do.

## Where the data comes from

The data is in the `.js` files in the parent folder.

| File | Holds | Generator named in its header |
| --- | --- | --- |
| `lakes_data.js` | lake records and species names | `build_data.py`, from a spreadsheet |
| `lakes_regs.js` | MDIFW 2026 special-regulation text, by MIDAS number | `build_data.py` |
| `lakes_shapes.js` | lake outlines, by MIDAS number | `build_data.py` |
| `lakes_counties.js` | county outlines | none (no header) |
| `streams_data.js` | river and stream records | `build_streams.py`, from a spreadsheet |
| `streams_shapes.js` | river lines, by stream id | `build_streams.py` |
| `reg_codes.js` | MDIFW 2026 rule code key | `build_streams.py` |

Neither script nor any spreadsheet is in this project, and `scripts/build-data.mjs` only converts these files. Until the generators are recovered, correct a wrong value in the root data file, even where its header says not to, and check it against the official source.

The notes from the DeLorme printed guide book (each river's `notes`, `season`, `book`, `atlas` and `sections` in `streams_data.js`) are left out of the built data, because their reuse rights are unconfirmed. Species lists, and their citations of the book, are kept. With permission to republish, set `INCLUDE_BOOK = true` in `scripts/build-data.mjs` and rebuild.

Not done yet: regenerating the data from the official sources, getting permission for or replacing the DeLorme book data, offline use, river gauges.
