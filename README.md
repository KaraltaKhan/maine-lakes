# maine-lakes

An interactive fishing atlas of Maine's lakes, ponds, rivers and streams: https://soup6.github.io/maine-lakes/

- `v2/`: the source, in Svelte and MapLibre. See [v2/README.md](v2/README.md).
- `index.html`, `assets/`, `data/`: the built site, which GitHub Pages serves. Do not edit these; run `npm run site` in `v2/` and commit the result.
- `lakes_*.js`, `streams_*.js`, `reg_codes.js`: the data the build reads. Their original generators are not in this project, so corrections are made in these files; see [v2/README.md](v2/README.md) for details.

The original single-file atlas was replaced by v2. Its last version is `index.html` in the commit just before "Replace the original atlas with v2".
