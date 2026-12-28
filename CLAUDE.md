# Starfall

Action-RPG spatial solo, navigateur. Lire `README.md` puis les documents de `docs/` avant d'agir : le game design
fait foi pour les règles du jeu, l'architecture pour le code.

## Stack

- TypeScript, Vite+ (convention `tooling-js` du workspace), Three.js pour le monde (3D vue de haut), canvas 2D pour
  le HUD, Preact pour les écrans, WebAudio pour le son. Tout le contenu visuel et sonore est généré par le code,
  sauf l'icône du jeu (`public/favicon*`, `app-icon*`, `apple-touch-icon.png`).
- Tableau de bord `admin/` (servi sous `/admin`) : React, Tailwind et shadcn/ui, build à part (`vp run admin`) ;
  ajouter un composant : `pnpm dlx shadcn@latest add <nom>` dans un projet Vite à part, puis copier le fichier.
- Serveur `server/` : Node 24 sans dépendance (TypeScript exécuté tel quel, `node:sqlite`), sert le jeu et l'API de
  sauvegarde en ligne ; ses tests tournent avec ceux du jeu.
- Prose en français, code et commentaires en anglais, Conventional Commits en français (cadre du workspace).

## Règles

- La simulation (`src/core`, `src/game`) ne lit ni le DOM ni `Date.now()` : entrées et temps arrivent en paramètre.
- Le contenu (vaisseaux, ennemis, zones, missions) vit dans `src/data` sous forme de tables typées, pas dans la logique.
- Tout changement du schéma de sauvegarde ajoute une migration ; une sauvegarde existante doit toujours se charger.
- Une règle de jeu modifiée se reporte dans `docs/game-design.md` dans la même PR.
- Un événement de statistiques ajouté ou modifié se reporte dans `docs/statistiques.md` dans la même PR.
- Une PR qui change ce que voit le joueur ajoute ses lignes sous `## À venir` de `CHANGELOG.md`, affiché dans le
  guide du jeu. La version n'est dans aucun fichier : elle vient de la release (tag `vX.Y.Z`, voir `README.md`,
  « Livrer »), et le build de la release affiche « À venir » sous son numéro. Pas de PR de version.
- Une PR qui touche au gameplay ou au rendu montre des captures des ajouts dans sa description (bureau, et mobile si
  l'interface change) : skill `essai-jeu`, images sur la branche orpheline `captures`.

## Skills du projet

Dans `.claude/skills/` :

- `essai-jeu` : build local, Chrome piloté par Playwright (`scripts/essai/kit.ts`), captures pour la PR.
- `ajouter-contenu` : liste de contrôle pour un ennemi, une mission, un chapitre, un vaisseau, une station ou un
  changement de sauvegarde.

## Workflow agent

- **Mode** : poc.
- **Vérification** : `vp run qa`, puis `vp build` et un essai dans le navigateur (skill `essai-jeu`) pour tout
  changement de rendu ou de gameplay.
- **Modèles** : `.github/pull_request_template.md`.
- **Branches** : `issue/<n>-<slug>` sur `main`, worktree dans `~/code/.worktrees/starfall/<branche>`.
- **CI** : workflow `ci` (jobs `QA and builds`, `Docker image`, `Lint Dockerfile and workflows`).
- **Fusion** : le mainteneur.
- **Déploiement** : workflow `deploy`, lancé par la publication d'une release `v<version>` (voir `README.md`,
  « Livrer ») ; il vérifie lui-même le site après le déploiement.
