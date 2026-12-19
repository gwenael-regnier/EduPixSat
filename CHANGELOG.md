# Journal des modifications

Format `.pix` : 1.4.0 (les fichiers des versions antérieures restent lisibles).

## 2.1.0

- Surfaces : polygones simples, dessinés puis édités directement par leurs sommets (déplacement, suppression d'un sommet par double-clic ; les anciennes surfaces sont converties à l'ouverture).
- Correction : le mode Nettoyage utilise le même moteur polygonal ; **Valider** conserve les retouches, **Annuler** restaure l'état initial.
- Fenêtre de travail : fin repère extérieur suivant le pan et le zoom, absent de l'export.
- Menu *Ressources* : tutoriels vidéo (YouTube), lien vers PixSat Go, Copernicus Browser.
- Fond de carte CARTO Voyager ; la clé CARTO est désormais fournie à la construction (`EDUPIXSAT_CARTO_KEY`) et n'est plus dans le code.
- Sécurité : les couleurs lues dans un `.pix` sont validées (hexadécimal uniquement) et échappées avant affichage.
- Exemples Istanbul 2026 (images et croquis).
- Licence MIT (remplace CC BY-NC-SA 4.0) ; logo et image d'accueil exclus de la licence (droits réservés).
- Les constructions avec clé CARTO ou exemples s'écrivent dans `dist-site/` (non versionné), jamais dans `dist/`.
- Convertisseur GDAL supprimé (il n'était plus relié au menu) : plus aucune dépendance à gdal3.js.
- Version publique : les menus d'exemples (images et croquis hébergés sur le site) sont retirés ; `npm run build:site` les rétablit.
- Code source publié : construction sans dépendance (`npm run build`), tests (`npm test`), documentation d'architecture.

## 2.0.x

- 2.0.2 : zone polygonale pour le mode Nettoyage.
- 2.0.1 : remplissages des surfaces et des classes (aplat, hachures, hachures croisées, points), rotation directe des textes, titre et libellés facultatifs, source multiligne, double-clic pour redresser un linéaire.
- 2.0 : version stable modularisée ; édition cartographique ; interface français/anglais ; doubles flèches ; rotation des textes.
