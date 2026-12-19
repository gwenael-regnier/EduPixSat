# Composants tiers

EduPixSat est un fichier HTML autonome. Il s'appuie sur les composants suivants, qui conservent leur propre licence.

## Fourni dans ce dépôt

### geotiff.js 2.1.3 — `assets/geotiff.js`

Lecture des fichiers GeoTIFF. Copie de la version publiée sur npm (`geotiff@2.1.3`, `dist-browser/geotiff.js`), non modifiée et identique au fichier utilisé en ligne. <https://github.com/geotiffjs/geotiff.js>

```
The MIT License (MIT)

Copyright (c) 2015 EOX IT Services GmbH

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

## Chargé depuis un CDN (non redistribué ici)

### Leaflet 1.9.4

Carte interactive de localisation, chargée à la demande depuis unpkg, jsDelivr ou cdnjs (dans cet ordre de repli) lorsqu'une connexion Internet est disponible. <https://leafletjs.com>

```
BSD 2-Clause License

Copyright (c) 2010-2023, Volodymyr Agafonkin
Copyright (c) 2010-2011, CloudMade
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Services en ligne (facultatifs)

- **Fond de carte CARTO Voyager** (données © OpenStreetMap contributors, © CARTO) : soumis aux [conditions de CARTO Basemaps](https://carto.com/legal/basemap-terms/). Une clé gratuite est nécessaire (voir `README.md`).
- **Google Maps** : simple lien ouvert dans un nouvel onglet, aucune API utilisée.
- **Copernicus Browser**, **YouTube**, **CNES GéoImage** : liens du menu *Ressources*.

## Données embarquées

- **Planisphère hors ligne** : Natural Earth 1:110m (domaine public), obtenu via world-atlas 2.0.2 (ISC).
