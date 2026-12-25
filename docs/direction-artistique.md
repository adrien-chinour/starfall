# Starfall — direction artistique

Statut : **proposition à valider** (jalon 0, 2026-12-25). La planche visuelle et le prototype de vol sont publiés
en artefact privé : <https://claude.ai/artifact/CmD9ntUVqsP9jFwfXNfHHL> ; source : `design/fondations.html`.

## Intention

Cartographie spatiale rétro-futuriste : vaisseaux en formes vectorielles pleines, lisibles d'un coup d'œil, sur un
fond indigo profond peuplé de nébuleuses douces. Pas de pixel art, pas de textures : tout est dessiné par le code,
ce qui garde les sprites nets à toutes les tailles et rend chaque nouveau vaisseau facile à ajouter.

## Couleurs

| Rôle | Couleur | Usage |
|---|---|---|
| Vide | `#14112e` | fond de l'espace |
| Nébuleuse | `#2b2160` → `#3d2a6b` | dégradés de profondeur |
| Coque | `#efe9dc` | vaisseau du joueur, texte |
| Allié, bouclier | `#7fe3d2` | bouclier, stations, balises, XP |
| Danger | `#ff6a4d` | ennemis, tirs ennemis, coque basse |
| Butin | `#ffd27a` | ferraille, crédits, objets |

Rareté : commun `#c9c3b5`, peu commun `#7fe3d2`, rare `#6fa8ff`, épique `#c48bff`, légendaire `#ffd27a`.

## Typographie

- Titres et HUD : **Chakra Petch** (Google Fonts), lettres anguleuses de console de bord.
- Texte courant : **Inter**.

## Formes

- Joueur : silhouette claire, tir turquoise ; ennemis : silhouettes anguleuses, tir corail. Couleur = camp.
- Taille à l'écran proportionnelle à la classe : Moucheron 24 u, Léviathan 120 u.
- Trois plans de parallaxe d'étoiles, nébuleuses au fond.

## À valider

1. La palette indigo, turquoise, corail.
2. Formes vectorielles dessinées par le code plutôt que sprites dessinés.
