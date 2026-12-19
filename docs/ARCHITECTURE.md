# Architecture

## Principe

EduPixSat est une application autonome : **une page HTML** (`dist/EduPixSat.html`), qui s'appuie sur `geotiff.js` et deux images copiés à côté d'elle. Elle est utilisable depuis un serveur, en `file://` et hors connexion. La version avec clé CARTO ou exemples est écrite à part, dans `dist-site/` (non versionné). Les fichiers de `src/` servent uniquement au développement : `build.mjs` les assemble, sans bundler ni dépendance, dans l'ordre fixé par `source-order.json`.

- `src/document.html` est le gabarit : il contient des jetons `@@EDUPIXSAT_…@@`.
- `source-order.json` associe chaque jeton à un fichier de `src/`. Chaque jeton doit apparaître exactement une fois ; la construction échoue sinon.
- La construction est déterministe : mêmes sources, même fichier (`npm run check` le vérifie).
- Les ressources d'exécution (`assets/`) sont copiées à côté du HTML.

## Pourquoi des fragments et non des modules

Le code est historiquement écrit dans deux closures JavaScript qui partagent un état commun. Les fichiers de `src/` sont des **fragments réinjectés à leur emplacement d'origine** dans ces closures : ils n'utilisent ni `import` ni `export` et accèdent directement aux variables de la closure. L'ordre dans `source-order.json` est donc significatif.

## Découpage de `src/`

| Chemin | Responsabilité |
|---|---|
| `document.html`, `styles.css` | structure HTML et feuille de style |
| `config.js`, `version.js` | version publique, format `.pix`, validation des couleurs importées ; affichage de la version |
| `splash.js` | fermeture de l'écran d'introduction |
| `i18n/` | traductions français / anglais et mise à jour des textes visibles |
| `core/` | tâches longues, cycle de vie de l'application |
| `ui/` | fenêtres, modales, menus, navigation mobile |
| `image/` | chargement des GeoTIFF, rendu RVB, bandes, visualisation |
| `compare.js` | comparaison de deux GeoTIFF, carte, signatures spectrales |
| `classification/` | classification guidée et K-means |
| `correction/` | correction manuelle (Pixel, Grappe, Nettoyage polygonal) |
| `carto/` | croquis : état, superposition, figurés, légende, échelle, surfaces, éditeur |
| `export/` | enregistrement de fichiers, export PNG du croquis |
| `geolocation/` | conversions EPSG/UTM, carte Leaflet, planisphère hors ligne |
| `pix.js` | sérialisation, export, import et migration du format `.pix` |
| `diachrony/` | croquis diachroniques |
| `bootstrap/` | branchement des entrées et routage des actions de menu |

## Règles de contribution

1. Déplacer du code et le modifier font l'objet de changements séparés.
2. Chaque modification est suivie de `npm run build` et `npm test`.
3. Toute chaîne visible est traduite dans `i18n/fr.js` et `i18n/en.js` ; `npm run audit:i18n` liste les textes français restants à vérifier.
4. Les données lues dans un fichier (`.pix`, GeoTIFF) ne sont jamais insérées dans le DOM sans `escapeHtml` ; les couleurs passent par `edupixSafeColor`.
5. Aucune clé d'API dans le code : `npm test` échoue si une clé CARTO apparaît dans les sources.
6. Un changement du format `.pix` incrémente `pixVersion` dans `config.js` et conserve la lecture des versions antérieures.

## Tests

| Commande | Contrôle |
|---|---|
| `node tools/test-i18n.mjs` | couverture français/anglais, libellés, ressources |
| `node tools/test-carto-pix.mjs` | croquis, légende, cycle d'enregistrement `.pix` |
| `node tools/test-correction-polygon.mjs` | sélection polygonale du mode Nettoyage |
| `node tools/test-polygon-2.1.mjs` | création et édition des surfaces polygonales |
| `node tools/test-security.mjs` | validation des couleurs importées, absence de clé dans les sources |

Les tests chargent les fragments dans un contexte `node:vm` : ils ne nécessitent ni navigateur ni dépendance.
