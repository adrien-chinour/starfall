# Starfall — architecture technique

Statut : **en vigueur** depuis la version 0.1 (jalon 1, 2026-12-25).

## Stack

- TypeScript strict, outillé par Vite+ selon la convention du workspace (`vp run qa`, `vite.config.ts` seul fichier
  de configuration d'outil).
- Rendu du monde : **Three.js** (WebGL), en fausse 2D : le jeu se joue sur le plan `y = 0`, la caméra perspective
  le regarde de haut, inclinée de 24°. Choix du 2026-12-25, à la place du Canvas 2D prévu au jalon 0, pour le relief,
  la lumière et les effets (bloom). Aucun fichier 3D : vaisseaux, station, astéroïdes, textures et planètes sont
  générés par le code au chargement.
- HUD de vol : un canvas 2D au-dessus du canvas WebGL, qui projette les positions du monde à l'écran.
- Écrans (titre, station, pause, commandes) : **Preact**, en DOM au-dessus des deux canvas.
- Son : WebAudio, synthétisé par le code (aucun fichier audio).
- Polices Rajdhani et Titillium Web servies depuis `public/fonts` (licence SIL Open Font License).
- Aucun back-end. Site statique, chemins relatifs (`base: "./"`).

## Découpage

```
src/
  core/      maths, RNG à graine (mulberry32)
  data/      contenu typé : zones, grades, quête et destinations, réglages chiffrés (tuning.ts)
  game/      simulation : état, pilotage, ordres, saut, combat, IA, butin, quête, station
  save/      sauvegarde versionnée et migrations
  render/    Three.js : vue et caméra, kit de construction des vaisseaux, décor, effets, textures procédurales
  input/     souris, toucher, clavier, manette → commandes
  ui/        HUD canvas, écrans Preact, store des écrans
  audio/     sons procéduraux
  main.ts    assemblage et boucle
```

Règle de dépendance : `core` ne dépend de rien ; `game` dépend de `core` et `data` ; `render`, `ui`, `input` et
`audio` lisent l'état de `game` et ne le modifient que par des commandes (exception assumée : les actions de la
station, `repair`, `sellScrap`, appellent des fonctions de `game/station.ts`).

## Boucle

`main.ts` fait tourner la simulation à pas fixe de 1/60 s (`step(state, command, dt)`) tant que l'écran est « vol »
ou « station », puis dessine une frame : vue 3D, HUD, son. La simulation ne lit ni le DOM ni `Date.now()` ; elle est
testée par Vitest sans navigateur (`src/game/sim.test.ts`).

Commande (`game/sim.ts`) : `{ dest?, steer?, order?, jump?, dock?, undock?, lockNearest? }`. Un champ absent ne
change rien ; `dest: null` arrête le vaisseau. `input` la remplit : le clic est converti en point du plan par un
rayon depuis la caméra (`View.pick`), le stick et le clavier donnent une direction (`steer`), le toucher d'un ennemi
donne un ordre tactique. Le menu radial, le panneau Navigation et le bouton pause sont des boutons du HUD, testés au
toucher avant le reste.

Événements : la simulation pousse des événements (`fire`, `hit`, `explode`, `levelUp`, `promotion`, `questDone`,
`jumpStart`, `docked`…) dans `state.events` ; `main.ts` les vide à chaque frame et les distribue à la vue (effets),
au HUD (nombres de dégâts, bannières, messages) et au son.

Caméra (`render/view.ts`) : la distance de base montre une surface de monde constante, environ 235 000 u², quel que
soit l'écran ; le zoom du joueur (55 à 145 %) la divise. Elle suit le vaisseau avec une avance de 0,4 s sur sa
vitesse, s'élargit pendant le saut quantique et tourne lentement autour de la station quand on est à quai.

Rendu : environnement de reflets construit au chargement (PMREM), soleil directionnel, matériaux métalliques avec
textures de tôles peintes par le code (`render/textures.ts`), parties lumineuses en couleurs HDR captées par le
bloom (`UnrealBloomPass`). Les vaisseaux sont assemblés en unités de vaisseau (longueur 100, nez vers +x) par
`render/kit.ts` : plaques extrudées biseautées, tubes, sphères, fusionnées par matériau. Astéroïdes et épaves en
`InstancedMesh`, étoiles en points qui se répètent autour de la caméra, particules simulées sur le processeur.

Qualité : densité de pixels bornée à 2 (1,75 sur écran tactile) ; le réglage « Effets lumineux » coupe le bloom.

## Aléatoire

Générateur à graine (mulberry32). Le champ d'astéroïdes et d'épaves vient d'une graine fixe (`WORLD.seed`), les
textures de graines fixes par livrée ; l'apparition des ennemis et le butin tirent sur le générateur de la partie.

## Sauvegarde

- `save/save.ts` : `load(storage)` et `save(storage, progress, hullRatio, now)` sur `localStorage`, clé
  `starfall.save` ; les réglages (son, effets) sous `starfall.settings`.
- Document JSON avec un champ `v` ; chaque changement de schéma ajoute une migration `vN → vN+1` dans `MIGRATIONS`.
  La version 1 migre aussi l'instantané du prototype de la planche (version 0).
- Sauvegarde à l'amarrage, au décollage, à chaque mission ou niveau, toutes les 10 s et quand la page est masquée.
- Plus tard : export et import d'un fichier, puis sauvegarde serveur derrière la même interface.

## Hébergement

Site statique (`vp build` → `dist/`). Choix de l'hébergeur au premier déploiement (Coolify ou o2switch, déjà
utilisés).

## À valider

1. Un hébergeur pour une URL publique stable.
2. Le budget de performance sur téléphone d'entrée de gamme (mesure à faire sur un vrai appareil).
