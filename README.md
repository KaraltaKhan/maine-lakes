# maine-lakes

An interactive fishing atlas of Maine's lakes, ponds, rivers and streams. It is a static site: serve this folder and open `index.html`.

- `index.html`: the atlas as one self-contained file, with fonts, data and terrain built in
- The files below belong to the previous Leaflet version (commit 56aa0ef) and are not loaded by `index.html`
- `trail-tiles.css`: the Trail Tiles design language. Colors, type and sizes are CSS variables at the top, and the map layers read their colors from the same variables.
- `lakes_*.js`, `streams_*.js`, `reg_codes.js`: generated data, not edited by hand
