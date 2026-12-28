# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

An interactive fishing atlas of Maine's lakes and rivers, live at https://soup6.github.io/maine-lakes/. It is a static site with no backend: Svelte 5, TypeScript, Vite and MapLibre GL.

## Commands

Run everything in `app/`. `npm run data`, and every script that runs it, needs [tippecanoe](https://github.com/felt/tippecanoe) (`brew install tippecanoe`) whenever the data has to be rebuilt. Supported Node versions are in `app/README.md`.

```bash
npm run dev        # convert the data, then serve with live reload
npm run check      # types (there is no linter)
npm run test:unit  # logic and component tests, no built data needed
npm test           # convert the data, then all tests, including build-data.test.ts
npm run site       # build, then replace the published site at the top of the repo
npx vitest run src/lib/logic.test.ts        # one test file
npx vitest run src/lib/logic.test.ts -t "part of a test name"
node scripts/build-data.mjs --force         # rebuild data even if it looks up to date
```

## What is source and what is built

- `app/` is the source. `source-data/` holds the records it is built from.
- The top-level `index.html`, `assets/` and `data/` are the built site that GitHub Pages serves. Never edit them by hand. A change is only published once `npm run site` has been run and its output committed.
- `app/public/data/` is also generated, and ignored by git.
- A downloaded copy of this folder may have no `.git`. To publish from one, run `npm run site`, copy the project into a clone of `soup6/maine-lakes` (without `node_modules`, `dist` or `app/public/data`), then commit and push to `main`. GitHub Pages takes a minute or two to update.

## Data pipeline

`source-data/*.js` → `app/scripts/build-data.mjs` → `app/public/data/` → loaded by `app/src/lib/data.ts`

- The headers in `source-data/` say to edit a spreadsheet instead, but the spreadsheets and `build_data.py` / `build_streams.py` are not in this project. Correct wrong values directly in `source-data/`, checked against the official source.
- The build writes a small `index.json` (one record per water, for search, filters and lists), `detail/*.json` shards fetched when a water is opened, and `atlas.pmtiles` with the outlines. A new field goes in the index only if lists, filters or search need it, and its type goes in `data.ts`.
- The shard count (`SHARDS`, 53) is repeated in `build-data.mjs`, `data.ts` and `build-data.test.ts`. Keep them the same.
- The build stops on bad data rather than publishing it. Waters closed all year must match the hand-reviewed `CLOSED_ALL` list; if a rule change trips that check, review the law book entry before editing the list (which `build-data.test.ts` repeats).
- `INCLUDE_BOOK` stays `false`: the DeLorme guide-book text has unconfirmed reuse rights, and a test checks that none of it is published.
- Each build gets a content-hash `release`. It versions the URLs of `atlas.pmtiles` and the detail shards, and a returning tab checks `release.json` to pick up new data.

Conventions that are easy to get wrong:

- Coordinates are `[lng, lat]` in the index and GeoJSON, but `[lat, lng]` in `source-data/` and for points inside `detail/*.json` (the `LngLat` and `LatLng` types).
- Lake ids are MIDAS numbers as strings without leading zeros (padded only for display and in URLs). River ids look like `MS0001`.
- Species are indexes into `index.species`, and those can shift between releases.
- Species statuses carry a year, as in `Extirpated (1980)`, so match with `startsWith`. Extirpated fish must not count as present.
- `tier` marks rivers that have fishing information. The others are "quiet": hidden unless searched for or asked for.

## App architecture

- `src/lib/app.svelte.ts` exports one `app` object (runes in a class) that holds all shared state: filters, query, selection, open panels and basemap. Components read it and call its methods. `matches` is the single derived result that both the lists and the map show.
- `src/lib/filters.ts` holds the pure filtering logic. Some filters apply only to lakes or only to rivers, and switching one on hides the other kind, so use `app.only()` for those.
- The address bar is the shareable state. `src/lib/url.ts` turns state into query parameters and back, and also upgrades links made by the first version of the atlas. The `#` part belongs to the map camera. A new filter has to be added to `filters.ts`, `url.ts` and `active` in `app.svelte.ts`.
- Components do not move the map themselves. They set `app.target` (through `show`, `goTo` or `setCounty`), and `MapView.svelte` responds.
- `src/lib/style.ts` builds the entire MapLibre style: basemap plus the `atlas-*` layers. Filters reach the map as layer filters from `viewFilters()`, and changing basemap replaces the whole style.
- `src/lib/prefs.svelte.ts` may write preferences to the browser only with the visitor's consent. Settings that arrive in a shared link are not saved unless the visitor changes them.
- The sideways-phone condition is in both `src/lib/layout.ts` and the media queries in `src/atlas.css`. Change them together.
- The look is carried over from the original atlas on purpose. Reuse the classes and colors in `atlas.css`, and don't restyle the interface unless asked.

## Tests

Tests sit beside the files they test. Component and app-state tests start with `// @vitest-environment jsdom` and must import `src/test/dom.ts` first, because `app.svelte.ts` calls `matchMedia` as soon as it loads.
