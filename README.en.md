# EduPixSat — From the satellite to the pixel

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25422583.svg)](https://doi.org/10.5281/zenodo.25422583)

A stand-alone educational web application for **reading satellite images**, **processing** them (colour composites, pixel classification) and producing a **map sketch** in class (legend, scale, symbols, PNG export). No installation, no application server, no account. The interface is available in French and English.

Designed for teaching geography in secondary schools. Author: Gwenaël Régnier — contact: edupixsat@grweb.fr

**Try it online: <https://edupixsat.grweb.fr/>** — source code: <https://github.com/gwenael-regnier/EduPixSat> — teaching resources (French): <https://www.satellite.grweb.fr> — image search tool: [PixSat Go](https://pixsatgo.grweb.fr/)

![EduPixSat: a satellite image of Cairo and its sketch classified into four classes](docs/capture-ecran.jpg)

## What it does

- opens GeoTIFF images (local file or link) and sets colour composites (bands, stretch);
- processes the image by pixel classification: guided classification (reference classes) or K-means;
- corrects the classification (pixel, cluster and polygon clean-up modes);
- builds a map sketch: legend, scale, north arrow, text, point, line and area symbols;
- saves work as `.pix` files and exports the sketch as PNG;
- compares two synchronised images and reads their spectral signatures;
- locates the image (online map, offline world map) and builds diachronic sketches.

## Use

Open `dist/EduPixSat.html` in a recent browser after building (below). Images opened from your computer stay in the browser. To load an image by relative link, serve `dist/` with a web server, for example `python3 -m http.server -d dist`.

## Build from source

Requires Node.js (tested with 22). No dependencies to install.

```bash
npm run build   # public version -> dist/
npm test        # regression tests
npm run check   # checks the build is identical to the expected hash
```

The base map is provided by CARTO, which now requires a free API key: request one at <https://carto.com/basemaps/apikey/> (no account needed), then build with `EDUPIXSAT_CARTO_KEY=your_key npm run build:site`. Builds that use a key are written to `dist-site/`, which is never committed. Without a key the map works but shows a watermark. Restrict your key to your own domain in the CARTO dashboard.

More: `docs/ARCHITECTURE.md`, `CHANGELOG.md`, `THIRD-PARTY-NOTICES.md`, `CITATION.cff`.

## Licence

Source code: MIT License, © 2026 Gwenaël Régnier. **Exception:** the logo (`assets/EduPixSat-Logo.jpg`) and the home image (`assets/EduPixSat_img.jpg`) are not under the MIT License: all rights reserved. See `LICENSE`.

## Citation

Régnier, G. (2026). *EduPixSat — Du satellite au pixel* (version 2.1.0) [Software]. Zenodo. <https://doi.org/10.5281/zenodo.25422584>

DOI [10.5281/zenodo.25422583](https://doi.org/10.5281/zenodo.25422583) stands for all versions and always resolves to the latest; the DOI above cites version 2.1.0 exactly. See also `CITATION.cff`.
