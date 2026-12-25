# Starfall — architecture technique

Statut : **proposition à valider** (jalon 0, 2026-12-25).

## Stack

- TypeScript, outillé par Vite+ selon la convention du workspace (`vp run qa`, `vite.config.ts` seul fichier de
  configuration d'outil).
- Rendu du monde : **Canvas 2D**, sans moteur. Le volume d'entités visé (quelques centaines à l'écran) tient sans
  WebGL ; si la Nébuleuse ou l'Abysse demandent des effets lourds, on passera à PixiJS derrière la même interface
  de rendu.
- Interface (station, hangar, missions, inventaire) : DOM au-dessus du canvas, en **Preact** (3 ko, composants,
  état réactif). Le HUD de vol est dessiné dans le canvas.
- Aucun back-end au départ. Site statique.

## Découpage

```
src/
  core/      simulation pure : vecteurs, physique, collisions, RNG à graine, horloge à pas fixe
  game/      règles : entités, systèmes (mouvement, tir, IA, butin, XP), zones, missions
  data/      contenu typé : vaisseaux, armes, ennemis, zones, pool de missions (tables, pas de logique)
  render/    dessin canvas : caméra, sprites vectoriels, particules, HUD
  ui/        écrans Preact : station, hangar, missions, carte
  save/      sauvegarde versionnée et migrations
  main.ts
```

Règle de dépendance : `core` ne dépend de rien ; `game` dépend de `core` et `data` ; `render` et `ui` lisent l'état
de `game` sans le modifier autrement que par des commandes. Vérifiable par `no-restricted-imports` d'Oxlint.

## Boucle

Simulation à pas fixe de 1/60 s, rendu à chaque frame avec interpolation. La simulation ne lit ni le DOM ni
`Date.now()` : l'entrée (manette, souris, tactile, clavier) arrive sous forme de commandes, le temps par l'horloge. Elle est donc
testable par Vitest sans navigateur, et rejouable.

Entrées : une couche `input` traduit souris, tactile, manette (Gamepad API, lue à chaque frame, zone morte de 0,2
sur le stick) et clavier en une commande unique `{ dest: {x, y} | null, zoom }` en coordonnées du monde. Le clic ou
le toucher est converti par la caméra (`render`), qui connaît le zoom ; le pincer à deux doigts règle le zoom, un
toucher sur son propre vaisseau donne `dest: null` ; le stick et le clavier posent une destination à 260 u devant
le vaisseau. Le dernier appareil utilisé prend la main. Rotation, poussée et freinage vers la destination, comme le
ciblage automatique de la tourelle, sont des règles de `game`, pas de l'entrée.

Caméra : le zoom de base vaut `√(largeur × hauteur) / 485`, borné entre 0,8 et 2,2, multiplié par le réglage du
joueur (0,55 à 1,45) ; c'est une affaire de `render`, la simulation ne connaît que des unités du monde.

Quêtes : la progression (`{ index, avancement }`) vit dans l'état du jeu et dans la sauvegarde ; les missions sont
une table de `src/data` (identifiant, niveau minimal, type d'objectif, cible, récompenses), évaluée par `game` à
partir des événements de la simulation (ennemi détruit, ferraille ramassée, point atteint).

Entités : tableaux de composants simples (position, vitesse, coque, arme, IA), sans bibliothèque ECS.
Collisions : grille spatiale uniforme, cellules de 256 u.

## Aléatoire

Un générateur à graine (mulberry32 ou sfc32). Graines dérivées :

- monde : graine fixe du jeu, pour placer astéroïdes, épaves, balises ;
- missions du jour : hachage de la date locale `AAAA-MM-JJ` ;
- butin : graine de la partie + compteur.

## Sauvegarde

- Interface `SaveStore` (`load`, `save`) ; première implémentation : `localStorage`, clé `starfall:save`.
- Document JSON avec un champ `version` ; chaque changement de schéma ajoute une fonction de migration
  `vN → vN+1`. Une sauvegarde plus récente que le code est refusée sans être écrasée.
- Sauvegarde automatique au retour à la station et toutes les 30 s en vol.
- Export et import d'un fichier JSON depuis le menu : sauvegarde manuelle, et chemin vers un futur serveur.
- Plus tard : `RemoteSaveStore` derrière la même interface, avec l'heure serveur pour les missions.

## Hébergement

Site statique. Choix de l'hébergeur au moment du premier déploiement (Coolify ou o2switch, déjà utilisés).

## À valider

1. Canvas 2D sans moteur plutôt que PixiJS ou Phaser dès le départ.
2. Preact pour les écrans, ou DOM sans framework.
