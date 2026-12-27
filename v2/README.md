# Maine Lakes v2

A rewrite of the atlas in TypeScript, Svelte 5, Vite and MapLibre GL. The original app in the parent folder still works and is not touched.

Needs Node 22.12 or later and [tippecanoe](https://github.com/felt/tippecanoe) (`brew install tippecanoe`).

```bash
npm install
npm run dev      # converts the data, then serves with live reload
npm run build    # static site in dist/, for any web host
npm test         # filter, search and address logic
npm run check    # types
```

- `scripts/build-data.mjs` converts the v1 data files in the parent folder into `public/data/`, and stops if it finds duplicate ids, waters outside Maine or unknown rule codes.
- `src/lib/`: data loading, filters, search, address bar state, map style.
- `src/components/`: map, side panel, details sheet.
- `src/atlas.css`: the design. Each water is shown by its own outline and its fishery color, and everything else stays plain. Colors and sizes are CSS variables at the top; the map colors are in `src/lib/style.ts` and `src/lib/data.ts`.

Basemaps come from OpenFreeMap (Field, Street, Dark) and USGS The National Map (Topo, Satellite). Neither needs a key.

Lake and river outlines are vector tiles in one file, `atlas.pmtiles`, read in small pieces. The web host must support HTTP Range requests, as GitHub Pages and Cloudflare do.

Not done yet: regenerating the data from the official sources, replacing the DeLorme book data, offline use, river gauges.
