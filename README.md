# maine-lakes

An interactive fishing atlas of Maine's lakes, ponds, rivers and streams. It is a static site: serve this folder and open `index.html`.

- `index.html`: page markup and map code (Leaflet)
- `trail-tiles.css`: the Trail Tiles design language. Colors, type and sizes are CSS variables at the top, and the map layers read their colors from the same variables.
- `lakes_*.js`, `streams_*.js`, `reg_codes.js`: generated data, not edited by hand
