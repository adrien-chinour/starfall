# Starfall

Action-RPG spatial solo, navigateur. Lire `README.md` puis les documents de `docs/` avant d'agir : le game design
fait foi pour les règles du jeu, l'architecture pour le code.

## Stack

- TypeScript, Vite+ (convention `tooling-js` du workspace), Canvas 2D pour le monde, Preact pour les écrans.
  Projet pas encore initialisé : jalon 1.
- Prose en français, code et commentaires en anglais, Conventional Commits en français (cadre du workspace).

## Règles

- La simulation (`src/core`, `src/game`) ne lit ni le DOM ni `Date.now()` : entrées et temps arrivent en paramètre.
- Le contenu (vaisseaux, ennemis, zones, missions) vit dans `src/data` sous forme de tables typées, pas dans la logique.
- Tout changement du schéma de sauvegarde ajoute une migration ; une sauvegarde existante doit toujours se charger.
- Une règle de jeu modifiée se reporte dans `docs/game-design.md` dans la même PR.

## Workflow agent

- **Mode** : poc.
- **Vérification** : `vp run qa` (à partir du jalon 1).
- **Branches** : `issue/<n>-<slug>` sur `main`, worktree dans `~/code/.worktrees/starfall/<branche>`.
- **Fusion** : le mainteneur.
