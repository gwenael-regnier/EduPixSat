# EduPixSat — Du satellite au pixel

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25422583.svg)](https://doi.org/10.5281/zenodo.25422583)

Application web éducative pour **lire des images satellite**, les **traiter** (compositions colorées, classification des pixels) et réaliser en classe un **croquis cartographique** (légende, échelle, figurés, export PNG). Application autonome, sans installation ni serveur applicatif, ni compte. Elle tient dans une page HTML qui s'appuie sur `geotiff.js` et deux images, fournis avec elle. Interface en français et en anglais. English summary: [README.en.md](README.en.md).

Conçue pour l'enseignement de la géographie dans le secondaire. Auteur : Gwenaël Régnier — contact : edupixsat@grweb.fr

**Essayer en ligne : <https://edupixsat.grweb.fr/>** — code source : <https://github.com/gwenael-regnier/EduPixSat> — ressources pédagogiques : <https://www.satellite.grweb.fr> — recherche d'images pour l'application : [PixSat Go](https://pixsatgo.grweb.fr/)

![EduPixSat : une image satellite du Caire et son croquis classé en quatre classes](docs/capture-ecran.jpg)

## Ce que fait l'application

- ouvrir des images GeoTIFF (fichier local ou lien) et régler les compositions colorées (bandes, étirement) ;
- traiter l'image par classification des pixels : classification guidée (classes de référence) ou K-means ;
- corriger la classification (modes Pixel, Grappe et Nettoyage par zone polygonale) ;
- réaliser un croquis : légende, échelle, nord, textes, figurés ponctuels, linéaires et surfaciques ;
- enregistrer le travail au format `.pix` et exporter le croquis en PNG ;
- comparer deux images synchronisées et lire leurs signatures spectrales ;
- situer l'image (carte interactive en ligne, planisphère hors ligne) ;
- créer des croquis diachroniques.

## Ce que contient ce dépôt

| Inclus | Non inclus |
|---|---|
| le code source (`src/`) et le script de construction | les images et croquis d'exemple du site (`images/*.tif`, `cartes/*.pix`) : leurs menus sont absents de la version publique |
| l'application construite, prête à ouvrir (`dist/EduPixSat.html`) | votre clé CARTO (voir plus bas) |
| `geotiff.js` 2.1.3, l'image d'accueil et le logo (ces deux images : droits réservés, voir Licence) | |
| les tests, la documentation, `CITATION.cff` | |

La version en ligne sur <https://edupixsat.grweb.fr/> est construite avec `npm run build:site` : elle ajoute les menus d'exemples et la clé CARTO de l'auteur. Cette version est écrite dans `dist-site/`, dossier exclu de git, pour qu'elle ne soit jamais confondue avec la version publique de `dist/`.

## Utiliser l'application

Ouvrir `dist/EduPixSat.html` dans un navigateur récent. Les images ouvertes depuis l'ordinateur restent dans le navigateur.

Pour charger une image par lien relatif, servir le dossier `dist/` par un serveur web (par exemple `npx serve dist` ou `python3 -m http.server -d dist`).


## Construire depuis les sources

Prérequis : Node.js (testé avec la version 22). Aucune dépendance à installer.

```bash
npm run build        # version publique : génère dist/EduPixSat.html et copie assets/ dans dist/
npm run build:site   # version « site » : écrit dans dist-site/ (non versionné) et ajoute les menus d'exemples (images/ et cartes/ à placer dans assets/)
npm test          # tests de non-régression (i18n, croquis, correction, sécurité)
npm run check     # vérifie que la construction est identique à l'empreinte attendue
```

### Fond de carte CARTO : obtenir une clé gratuite

La carte de localisation affiche un fond de carte fourni par CARTO. Depuis 2026, CARTO demande une clé gratuite (jusqu'à 5 millions de requêtes par mois, sans compte). Sans clé, la carte fonctionne mais porte un filigrane « API key required ».

1. Ouvrir <https://carto.com/basemaps/apikey/> et demander une clé (gratuite, sans compte ; la demande vaut acceptation des [conditions de CARTO Basemaps](https://carto.com/legal/basemap-terms/)).
2. Recevoir la clé par e-mail (CARTO annonce quelques instants).
3. Construire l'application avec cette clé :

```bash
EDUPIXSAT_CARTO_KEY=votre_cle npm run build
# ou
node build.mjs --carto-key=votre_cle
```

Toute construction avec une clé s'écrit dans `dist-site/` (dossier non versionné), jamais dans `dist/`. La clé n'est jamais enregistrée dans le dépôt. Elle se retrouve forcément dans la page servie aux visiteurs : elle ne se cache pas. Pour qu'on ne puisse pas l'utiliser ailleurs, restreignez-la à votre domaine (CARTO permet des restrictions par site web : voir sa [FAQ](https://docs.carto.com/faqs/carto-basemaps)).

## Respect de la vie privée

Aucun compteur, aucun traceur, aucun compte. Les images et les croquis sont traités dans le navigateur. Seul le choix de langue est mémorisé localement (`localStorage`).

Lorsqu'une connexion Internet est disponible, la carte interactive charge Leaflet depuis un CDN (unpkg, jsDelivr ou cdnjs) et les tuiles du fond de carte (CARTO / OpenStreetMap) : l'adresse IP de l'utilisateur est alors visible de ces services. Hors ligne, l'application bascule sur un planisphère embarqué.

## Format `.pix`

Fichier JSON (`format: "EduPixSatCarto"`, version 1.4.0) qui contient le croquis, les classes, la légende, les figurés et le PNG de la carte. Les fichiers des versions antérieures sont ouverts et convertis automatiquement. N'ouvrez que des `.pix` de source fiable.

## Organisation du dépôt

| Chemin | Contenu |
|---|---|
| `src/` | sources, assemblées par `build.mjs` selon `source-order.json` |
| `assets/` | ressources d'exécution (geotiff.js, images) copiées dans `dist/` |
| `dist/` | application publique construite (`EduPixSat.html`) |
| `dist-site/` | version avec clé CARTO et exemples, non versionnée |
| `tools/` | tests et audit des textes à traduire |
| `docs/ARCHITECTURE.md` | principes de construction et découpage des modules |

## Citer ce logiciel

Régnier, G. (2026). *EduPixSat — Du satellite au pixel* (version 2.1.0) [Logiciel]. Zenodo. <https://doi.org/10.5281/zenodo.25422584>

Le DOI [10.5281/zenodo.25422583](https://doi.org/10.5281/zenodo.25422583) désigne l'ensemble des versions et renvoie toujours à la plus récente ; le DOI ci-dessus cite précisément la version 2.1.0. Voir aussi `CITATION.cff`. Journal des versions : `CHANGELOG.md`. Composants tiers : `THIRD-PARTY-NOTICES.md`.

## Licence

Code source : licence MIT, © 2026 Gwenaël Régnier. Le texte de la licence et la mention de copyright doivent être conservés dans toute copie ou partie substantielle du logiciel.

**Exception :** le logo (`assets/EduPixSat-Logo.jpg`) et l'image d'accueil (`assets/EduPixSat_img.jpg`) ne sont pas sous licence MIT : tous droits réservés. Ils peuvent rester à l'identique dans une copie non modifiée ; une version modifiée doit les remplacer par ses propres visuels. Détail dans `LICENSE`.
