---
name: ajouter-contenu
description: Liste de contrôle pour ajouter du contenu à Starfall sans rien oublier. Couvre un ennemi, une mission ou un chapitre, un vaisseau ou un équipement, une destination ou une station, et tout changement du schéma de sauvegarde. À utiliser avant d'écrire du code de contenu, puis pour vérifier la PR.
argument-hint: "[ennemi | mission | chapitre | vaisseau | équipement | station | sauvegarde] <nom>"
---

# Ajouter du contenu à Starfall

Le contenu vit en tables typées dans `src/data` ; la logique ne code rien en dur. Beaucoup de tables sont des
`Record` sur un type union : un oubli y casse la compilation, mais pas partout. Suivre la liste qui correspond, puis
la section « Toujours ».

## Ennemi

1. `src/data/tuning.ts` : entrée `FOES.<type>` (hp, vitesse, tir, `radius`, `xp`, `aggro`, `length`), commentée.
2. `src/game/state.ts` : le type dans `FoeType`, et les champs d'état propres s'il en faut (réutiliser `mode`, `t2`,
   `shots`, `cloaked` avant d'en ajouter).
3. `src/game/combat.ts` : `SCRAP` (butin), `makeFoe` (état initial), `killFoe` (taille d'explosion, `questEvent`
   si une mission le compte), `isStatic` pour un ennemi fixe, `bossClass` pour un boss à grand modèle.
4. `src/game/foes.ts` : une fonction `<type>Ai` et son aiguillage dans `stepFoes` ; les apparitions, au choix :
   table de zone (`spawnNebula`…), site fixe (`src/game/sites.ts`, `RESPAWN`), événement de quête
   (`src/game/sim.ts`) ou boss (`spawnBoss`).
5. Rendu : un constructeur de modèle dans `src/render/rust.ts` ou `ships.ts` (kit en unités de vaisseau, longueur
   100, nez vers +x), sa clé dans `FoeModelKey` et `buildFoeTemplates`, puis `foeKey` et le placement dans
   `src/render/view.ts`.
6. `src/ui/hud.ts` : `FOE_NAMES`, et les textes de toast et de phase s'il s'agit d'un boss ; `src/data/guide.ts` :
   l'entrée `BESTIARY` (zone d'apparition, une phrase pour le joueur), que le guide affiche.
7. `src/audio/audio.ts` si un événement propre doit s'entendre.

## Mission ou chapitre

1. `src/data/quest.ts` : la mission dans `QUEST` (id, niveau minimal, objectif, `count`, `at`, récompenses), son
   `MissionKind` s'il est nouveau, et pour un chapitre l'entrée de `CHAPTERS` (zone, niveaux, boss).
2. Le compteur : `questEvent(s, "<kind>")` là où l'objectif se réalise ; la cible affichée dans
   `src/game/targets.ts` (`questTarget`), sinon la flèche dorée ne mène nulle part.
3. Nouvelle zone ou nouveau décor : générer à part (`generateNebula`) sans déplacer les anneaux existants. Comparer
   l'ancien et le nouveau `generateField` (rochers et sites perdus) avant de valider. La limite de vol se règle
   dans `flightLimit` (`src/game/player.ts`).
4. Fin de chapitre : texte de `QUEST_END` (`src/ui/hud.ts`). Mettre à jour le test du chapitre précédent, qui
   attend la mission suivante.
5. Carte et minicarte (`src/ui/map.ts`, minicarte de `src/ui/hud.ts`) : rayon et repères.

## Vaisseau ou équipement

1. `src/data/ships.ts` : `SHIPS` (grade, prix en insignes et crédits, multiplicateurs, tourelles, `radius`,
   `length`) ou `GEAR` et `GEAR_TIERS`.
2. Ce qui dépend du vaisseau (coque, bouclier, dégâts, cadence, vitesse, radar, rayon touché) passe par
   `shipStats` (`src/game/ship.ts`). `PLAYER` (`src/data/tuning.ts`) ne garde que les constantes communes : portée
   d'orbite, vitesse des traits, rotation de la tourelle.
3. Modèle du joueur : `buildPlayer` (`src/render/ships.ts`) renvoie `turret`, `turrets` (que la vue fait pivoter)
   et `shield` (taille de la bulle) ; `View.setShip` le reconstruit au changement de vaisseau.
4. Écrans : `ShipCard` et `Outfitter` dans `src/ui/screens.tsx` lisent les tables ; vérifier qu'aucun texte ne
   déborde sur mobile.

## Destination ou station

`DESTINATIONS` (rayon de découverte), `STATIONS` (`guard`, `safe`, `city`, quai), `DestId` et `StationId` dans
`src/data/quest.ts`. Libérer l'emplacement du décor (`CLEAR` ou `LATE_CLEAR` dans `src/game/world.ts`). Ajouter
le modèle dans la vue et le repère sur la carte.

## Sauvegarde

Tout champ ajouté à `Progress` ou à `SaveData` : `SAVE_VERSION` + 1 et une migration dans `MIGRATIONS`
(`src/save/save.ts`), qui garde les champs existants. Ajouter un test de migration depuis la version précédente
dans `src/save/save.test.ts`. Le serveur stocke le document tel quel : rien à changer côté `server/`.

## Toujours

- Un test de comportement par ajout (`src/game/chapter<N>.test.ts` : poser l'état, faire tourner `step`, vérifier
  l'effet), pas un test qui relit la table.
- Docs dans la même PR : `docs/game-design.md` (règle, chiffres), `docs/direction-artistique.md` (modèle, taille,
  livrée), `docs/statistiques.md` si un événement de statistiques change. Les éliminations sont déjà comptées par
  type (`k_<type>`).
- Guide du jeu : une ligne dans `CHANGELOG.md` (entrée de la nouvelle version, ou `## À venir`) ; la FAQ et les
  activités de `src/data/guide.ts` si une règle qu'elles citent change. Les tableaux de l'onglet Contenu (chapitres,
  vaisseaux, équipement, grades, zones, stations) se lisent dans les tables : rien à recopier.
- `vp run qa`, puis le skill `essai-jeu` pour les captures de la PR (`spawn` pour faire apparaître un ennemi).
