# Starfall — direction artistique

Statut : **proposition à valider** (jalon 0, révisée le 2026-12-25). La planche visuelle et le prototype de vol sont
en artefact privé : <https://claude.ai/artifact/CmD9ntUVqsP9jFwfXNfHHL> ; source : `design/fondations.html`.

## Intention

Science-fiction sombre et réaliste, dans la famille des jeux de conquête spatiale par navigateur : espace presque
noir, planètes et nébuleuses peintes, coques en métal ombré, interface en panneaux métalliques biseautés à liseré
cyan. Starfall garde sa propre identité : aucun visuel, logo ni mise en page repris d'un jeu existant.

Tout est dessiné par le code (Canvas 2D), sans image : les sprites restent nets à toutes les tailles, et un nouveau
vaisseau s'ajoute comme une fonction de dessin.

## Couleurs

| Rôle | Couleur | Usage |
|---|---|---|
| Vide | `#04070d` | fond de l'espace et de la page |
| Panneau | `#152131` → `#0b121c` | dégradé des panneaux d'interface |
| Arête | `#26364b`, `#3a5372` | bordures, séparateurs |
| Texte | `#d5dfea`, secondaire `#8a9bb0` | |
| Acier | `#f4f8fb` → `#273241` | coques du joueur |
| Cyan | `#4fc3f7` | ce qui est à soi : liserés, tirs, bouclier, XP, réacteurs |
| Rouge | `#e5483b` | ennemis, tirs ennemis, coque basse |
| Or | `#e9b65a` | butin, crédits, récompenses, élites |

Rareté : commun `#a9b3bf`, peu commun `#5fd38d`, rare `#5b9dff`, épique `#b47cff`, légendaire `#e9b65a`.

## Typographie

- Titres, HUD, chiffres : **Rajdhani** (Google Fonts), lettres techniques et serrées.
- Texte courant : **Titillium Web**.

## Vaisseaux

Vue de dessus, nez vers l'avant, éclairage fixe venant du haut à gauche. Chaque coque se compose avec un petit kit
de primitives (`metal`, `lines`, `boxes`, `nozzle`, `canopy`, `turret`, `nav`, `stripe`) :

- coque en dégradé métallique à arête centrale, liseré clair intérieur, contour sombre ;
- lignes de panneaux (trait sombre doublé d'un reflet), plaques et grilles d'aération ;
- cockpit vitré avec reflet, tourelles orientables, tuyères lumineuses ;
- feux de navigation rouge à bâbord, vert à tribord, blancs à la proue ;
- bandes cyan sur les coques du joueur, rouges sur les pirates (rouille et métal sombre).

Taille en vol : Moucheron 48 px, Faucon 68, Bastion 104, Héron 148, Léviathan 240. Chaque vaisseau est rendu une
fois en sprite hors écran à la résolution de l'écran, puis tourné à chaque frame.

## Décor

- Trois plans d'étoiles en parallaxe, nébuleuses en nappes douces, planètes peintes (dégradé, bandes, terminateur,
  halo d'atmosphère) en arrière-plan lent.
- Astéroïdes ombrés à cratères, en rotation lente.
- Station : moyeu, anneau de modules en rotation, panneaux solaires, feux clignotants.

## Interface

- Panneaux : dégradé sombre, bordure fine, en-tête marqué d'un trait cyan lumineux à gauche.
- Jauges : fond très sombre, remplissage en dégradé, halo pour le bouclier.
- HUD de vol : cadres translucides avec coins cyan, minicarte circulaire.

## À valider

1. La direction réaliste et sombre, et la palette ci-dessus.
2. Le niveau de détail et les silhouettes des cinq vaisseaux.
