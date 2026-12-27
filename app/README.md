# The app

TypeScript, Svelte 5, Vite and MapLibre GL. The design is the original single-file atlas's, carried over.

Needs Node 22.22.2 or later in the 22 series, 24.15 or later in the 24 series, or 26 and up, and [tippecanoe](https://github.com/felt/tippecanoe) (`brew install tippecanoe`).

```bash
npm install
npm run dev      # converts the data, then serves with live reload
npm run build    # static site in dist/, for any web host
npm run site     # builds, then copies the site to the top folder for GitHub Pages
npm test         # converts the data, then all tests
npm run test:unit # logic and component tests only, no data needed
npm run check    # types
```

- `scripts/build-data.mjs`: converts `../source-data/` into `public/data/`, and stops if it finds duplicate ids, waters outside Maine, unknown rule codes, a launch or dam more than 5 km from its water, or a change to the reviewed list of waters closed all year.
- `src/App.svelte`: the page frame: header, search, sidebar and keyboard shortcuts.
- `src/components/`
  - `MapView.svelte`, `Dialogs.svelte`, `CookieBar.svelte`: the map with its buttons, the pop-up windows, the cookie choice.
  - `panels/`: the side panel, water list and filters.
  - `details/`: the sheet for a chosen lake or river.
  - `ui/`: small shared pieces.
- `src/lib/`: app state, data loading, filters, search, address bar, saved preferences, legal text and icons. `style.ts` holds the map's colors and layers.
- `src/atlas.css`: the page's design. `src/assets/`: fonts, artwork, terrain and town names.
- Tests sit beside the files they test.

Roads and other background data come from OpenFreeMap, and Satellite imagery from USGS The National Map. Neither needs a key. The terrain is part of the app.

Lake and river outlines are vector tiles in one file, `atlas.pmtiles`, read in small pieces. The web host must support HTTP Range requests, as GitHub Pages and Cloudflare do.

## Where the data comes from

The data is in `../source-data/`.

| File | Holds | Generator named in its header |
| --- | --- | --- |
| `lakes_data.js` | lake records and species names | `build_data.py`, from a spreadsheet |
| `lakes_regs.js` | MDIFW 2026 special-regulation text, by MIDAS number | `build_data.py` |
| `lakes_shapes.js` | lake outlines, by MIDAS number | `build_data.py` |
| `lakes_counties.js` | county outlines | none (no header) |
| `streams_data.js` | river and stream records | `build_streams.py`, from a spreadsheet |
| `streams_shapes.js` | river lines, by stream id | `build_streams.py` |
| `reg_codes.js` | MDIFW 2026 rule code key | `build_streams.py` |
| `law_pages.js` | law book PDF page of each water's entry | added by hand |
| `law_notes.js` | doubts about which water a rule covers | added by hand |
| `lakes_stocking.js` | lake stocking by species | added by hand |

Neither script nor any spreadsheet is in this project, and `scripts/build-data.mjs` only converts these files. Until the generators are recovered, correct a wrong value in `source-data/`, even where its header says not to, and check it against the official source.

The notes from the DeLorme printed guide book (each river's `notes`, `season`, `book`, `atlas` and `sections` in `streams_data.js`) are left out of the built data, because their reuse rights are unconfirmed. Species lists, and their citations of the book, are kept. With permission to republish, set `INCLUDE_BOOK = true` in `scripts/build-data.mjs` and rebuild.

Not done yet: regenerating the data from the official sources, getting permission for or replacing the DeLorme book data, offline use, river gauges.
