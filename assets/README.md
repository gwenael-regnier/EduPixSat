# Ressources d'exécution

Tout le contenu de ce dossier est copié dans `dist/` par `npm run build`, à côté de `EduPixSat.html`.

| Fichier | Rôle |
|---|---|
| `geotiff.js` | Lecture des GeoTIFF : geotiff.js 2.1.3, licence MIT, identique à la version publiée sur npm |
| `EduPixSat_img.jpg` | Image d'accueil |
| `EduPixSat-Logo.jpg` | Logo du menu |

Les deux images sont de l'auteur. Elles sont **exclues de la licence MIT** du code : tous droits réservés (voir `LICENSE`). Elles peuvent rester à l'identique dans une copie non modifiée ; une version modifiée du logiciel doit les remplacer par ses propres visuels.

Pour la version « site » (`npm run build:site`), ajouter aussi `images/*.tif` et `cartes/*.pix` dans ce dossier : ils alimentent les menus d'exemples, absents de la version publique.
