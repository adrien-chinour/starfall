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
- Tableau de bord d'administration (`admin/`, servi sous `/admin`) : **React**, **Tailwind CSS** et **shadcn/ui**
  (composants Radix copiés par le CLI shadcn dans `admin/src/components/ui`, style `radix-nova`, mis au format du
  projet), graphiques **Recharts**. Build à part (`vp run admin`, `admin/vite.config.ts`) : rien de tout cela n'entre
  dans le jeu. Thème et polices du jeu (`admin/src/index.css`).
- Son : WebAudio, synthétisé par le code (aucun fichier audio).
- Polices Rajdhani et Titillium Web servies depuis `public/fonts` (licence SIL Open Font License).
- Aucun back-end. Site statique, chemins relatifs (`base: "./"`).

## Découpage

```
src/
  core/      maths, RNG à graine (mulberry32)
  data/      contenu typé : zones, grades, quête et destinations, réglages chiffrés (tuning.ts), textes du guide
             (guide.ts), journal des versions lu depuis CHANGELOG.md (changelog.ts)
  game/      simulation : état, monde (graine, grille des rochers), pilotage, ordres, saut, combat, IA, sites
             (tourelles, nids), récupération, cibles de quête, butin, quête, stations
  save/      sauvegarde versionnée et migrations
  render/    Three.js : vue et caméra, kit de construction des vaisseaux, décor, effets, textures procédurales
  input/     souris, toucher, clavier, manette → commandes
  ui/        HUD canvas, carte du système, écrans Preact, store des écrans, mesure des images (perf.ts)
  audio/     sons procéduraux
  pwa/       jeu installable : service worker (sw.js), installation (install.ts)
  design/    planche du système de design (design/index.html) : catalogue des modèles, visionneuse 3D
  main.ts    assemblage et boucle
admin/       tableau de bord (React, shadcn/ui) : lib/ (chargement, formats, modèle testé), components/, views/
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
vitesse, s'élargit pendant le saut quantique et tourne lentement autour de la station quand on est à quai (plus
haut à la cité Lumen). Pendant un combat de boss, elle recule de 30 % et se centre entre le vaisseau et le boss.

Rendu : environnement de reflets construit au chargement (PMREM), soleil directionnel (`render/lighting.ts`, partagé
avec la planche de design), matériaux métalliques avec
textures de tôles peintes par le code (`render/textures.ts`), parties lumineuses en couleurs HDR captées par le
bloom (`UnrealBloomPass`, seuil 1,1 : seules les lumières HDR font un halo, pas les coques au soleil). Les plaques des
coques sont assez mates (rugosité 0,66 à 0,72) : une plaque plate a une seule normale, et un reflet trop concentré
l'allumait d'un bloc quand le vaisseau s'inclinait en virage. Les vaisseaux sont assemblés en unités de vaisseau (longueur 100, nez vers +x) par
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

### Sauvegarde en ligne

- **Serveur** (`server/`) : Node 24 sans dépendance, TypeScript exécuté tel quel (`node server/main.ts`). Il sert le
  jeu (`dist/`), le système de design (`dist/design/`, sous `/design/` ; un dossier sans barre finale est redirigé
  vers `/dossier/`), le tableau de bord (`dist/admin/`, sous `/admin/`, derrière HTTP Basic) et l'API sous `/api`. Stockage SQLite intégré à Node (`node:sqlite`), fichier `DB_PATH`
  (`/data/starfall.db` en production) ; une copie par jour dans `BACKUP_DIR` (`VACUUM INTO`), 14 gardées.
- **Tables** : `saves` (document JSON opaque, révision, empreinte du code de secours), `tokens` (un jeton par
  appareil, stocké haché), `revisions` (20 dernières par sauvegarde), `links` (codes de transfert hachés, 10 min).
- **API** (format dans `src/save/protocol.ts`) : `POST /api/saves` crée ; `GET` et `PUT /api/saves/me` lisent et
  écrivent avec `Authorization: Bearer <jeton>` ; un `PUT` porte `baseRev` et reçoit `409` avec la version du
  serveur si elle a avancé ; `POST /api/saves/me/link` et `/recovery` donnent un code de transfert ou un nouveau
  code de secours ; `POST /api/claim` échange un code contre un jeton et la sauvegarde. Corps limité à 64 Ko,
  limites de débit par adresse (en-tête `CF-Connecting-IP`), CORS ouvert : pas de cookie, donc une version servie
  ailleurs (réseau local) peut synchroniser.
- **Client** : `save/cloud.ts` (client HTTP, règle `decide`, résumé d'une partie) et `save/sync.ts` (`CloudSync`),
  appelés par `main.ts` après chaque sauvegarde locale ; la simulation n'en sait rien. Le serveur ne lit pas la
  progression : les migrations restent dans le client. Seul un vrai changement de contenu (`contentKey`) marque la
  partie à envoyer, pour que les sauvegardes périodiques ne créent pas de faux conflits ; un serveur qui tient déjà
  le contenu de l'appareil n'en crée pas non plus, quelles que soient les révisions (deux envois à la fermeture de la
  page, `visibilitychange` puis `pagehide`, ou un envoi ordinaire qui croise celui de la fermeture). À la fermeture,
  rien ne part sans changement à envoyer, ni deux fois le même contenu. L'API est cherchée sur
  l'origine de la page (`/api`), puis sur `VITE_STARFALL_API` (production par défaut) si la page n'a pas d'API.

## Statistiques de jeu

Événements anonymes (missions, morts et leur cause, boss, amarrages, sauts, appareils) envoyés par lots à
`POST /api/events` et stockés dans une base SQLite à part (`EVENTS_PATH`, `/data/events.db` en production). Client
dans `src/telemetry/` (`telemetry.ts` pour la file et l'envoi, `tracker.ts` pour la lecture des événements du jeu),
serveur dans `server/events.ts`, rapport par `node server/stats.ts` (`report()`, sur une période qui peut finir dans le passé), lectures propres au
tableau de bord dans `server/insights.ts` (retour des joueurs, progression des nouveaux, carte des morts, contenu,
erreurs réunies), tableau de bord sous `/admin`
(`server/admin.ts` pour l'accès, HTTP Basic sur `ADMIN_USER` et `ADMIN_PASSWORD`, et le contrat `AdminReport` de
`GET /admin/api/report` ; page `admin/` ; comptes des sauvegardes par `SaveStore.summary()`). Tout chemin sous
`/admin` passe par le mot de passe ; la route des fichiers publics refuse `dist/admin/`, chemin décodé (`/%61dmin/`). Catalogue, règles et lecture :
[statistiques.md](statistiques.md). Le tout part aussi vers Vigie, avec les erreurs et leur pile
(`src/telemetry/vigie.ts`, `POST /api/vigie`).

## Monde et performances

- `game/world.ts` génère le décor à partir d'une graine : astéroïdes, nuages d'épaves, coques géantes, le
  « Vigilant », emplacements des tourelles et des nids. La Nébuleuse Cendre vient d'une graine à part
  (`generateNebula`) et s'ajoute sans déplacer les deux premiers anneaux : on retire seulement ce qui tombe trop
  près de Lumen, des balises ou de la Forge. La Frontière (`generateFrontier`) et l'Abysse (`generateAbyss`) viennent
  chacune de leur graine, de la même façon. Les régions de l'ouest (`layRegions`, tables dans `data/regions.ts`) se
  posent en dernier, avec leurs propres graines : elles ne décalent aucun tirage et retirent seulement les rochers à
  leur place. Leurs règles (relais, bruit du laser, épave de la semaine) sont dans `game/regions.ts`, leurs modèles
  dans `render/ouest.ts`. Les Fiefs ont `game/fiefs.ts` et `render/fiefs.ts` : un poste est une station de `STATIONS`
  marquée `fief`, ouverte tant que `known` le dit tenu. L'Orage a `game/storm.ts` et `render/storm.ts`. Un croiseur est solide par une chaîne de rochers `hull` et `cargo`, dessinés à part. Une grille de cases de 256 u (`buildGrid`, `rocksNear`) limite les
  collisions et les tirs aux rochers proches.
- Guide : `ui/guide.tsx`, ouvert depuis le titre et la pause, ou par l'adresse (`#guide`, `#contenu`, `#faq`,
  `#versions`). L'onglet Contenu se construit sur les tables de `data` (chapitres, vaisseaux, équipement, grades,
  zones, stations) ; `data/guide.ts` garde ce qu'elles ne disent pas (présentation, bestiaire, activités, FAQ).
  `data/changelog.ts` lit `CHANGELOG.md` (import `?raw`) et montre `## À venir` sous la version de la release.
  Celle-ci arrive au build : `scripts/release.ts` lit `GAME_VERSION`, `GAME_RELEASE_DATE` et `GAME_RELEASE_TITLE`
  (variables de build Coolify posées par le workflow `deploy`) et les passe au code par le `define` de Vite
  (`__GAME_RELEASE__`, lu par `data/version.ts`). Sans elles, la version vaut `dev`. Le réglage `seen` retient la dernière version lue : l'écran titre propose
  « Nouveautés » tant qu'elle diffère.
- Vaisseaux : `data/ships.ts` décrit les classes et l'équipement, `game/ship.ts` calcule les stats effectives
  (niveau × classe × équipement), `game/shipyard.ts` gère achats et changement de vaisseau à quai.
- `game/abyss.ts` porte l'Abysse : attraction des failles, dégâts continus regroupés par paliers (`addBurn`,
  `flushBurn`), sondes et fragments, IA des éclats, spectres, sentinelles et du Veilleur ; `beamsOf` donne les rayons,
  lus aussi par la vue.
- `game/contracts.ts` porte les contrats : offres d'un tableau tirées de la station et de `boardSeed` (rien n'est
  stocké que le contrat en cours), suivi (éliminations, épaves, amarrages, points de relevé), cibles nommées et
  `nameFoe`. `game/incidents.ts` tire et suit les incidents en vol, qui ne sont pas sauvegardés. Les tables vivent dans
  `data/contracts.ts`.
- `game/dailies.ts` tire les journalières du jour local (`GameState.today`, posé par `main.ts` à chaque image : la
  simulation ne lit pas l'horloge) et compte leur progression ; `game/rovers.ts` tire et récompense les boss errants.
  Tables dans `data/endgame.ts`.
- `game/exploration.ts` tire les sites cachés du jour (`sitesOf`, mémoïsé par jour et portée), suit les sondes, le
  cercle d'incertitude (`siteFuzz`, `siteGuess`) et le décodage ; seuls les sites décodés du jour sont sauvegardés
  (`progress.explored`). Tables dans `data/exploration.ts`, rendu dans `render/exploration.ts`.
- `game/industry.ts` porte le minage (le rayon de `game/salvage.ts` travaille aussi sur les rochers, `Salvage.mine`),
  la soute, l'Atelier (commandes datées en temps réel par `GameState.clock`, posé par `main.ts` comme `today`), les
  consommables et les plans. `game/actions.ts` choisit l'action à portée du bouton de raccourci (`nearAction`) :
  amarrer, vider une épave, miner. Tables dans `data/industry.ts`.
- `data/unlocks.ts` déduit ce qu'ouvre chaque grade des tables du contenu (`gradeUnlocks`) ; les grades ne portent
  aucun texte figé. `game/escort.ts` place les drones d'escorte autour du vaisseau à chaque pas (dérivés du grade,
  jamais sauvegardés) et tire des traits ordinaires du joueur ; `render/view.ts` les dessine et pose la livrée
  dorée de l'Amiral (`buildPlayer(…, gold)`).
- `game/sites.ts` fait apparaître les tourelles et les nids quand le joueur passe à moins de 1 700 u, les retire
  au-delà de 2 600 u et gère leur retour après destruction.
- Mesure et résolution : `ui/perf.ts` tient les durées d'image sur une fenêtre glissante (`FrameStats`) et le
  régulateur (`ResolutionGovernor`) qui baisse la résolution de rendu par crans de 0,25 si le jeu tourne lentement.
  `main.ts` mesure en vol, page visible, envoie l'événement `perf` toutes les 2 min et affiche la mesure si le réglage
  est actif ; `View.drawStats` donne appels de dessin et triangles de toute l'image (`renderer.info.autoReset` coupé,
  remis à zéro à chaque `render`). Sous automatisation (`navigator.webdriver`), le régulateur est coupé : le rendu
  logiciel des essais est toujours lent et leurs captures restent nettes.
- HUD : les panneaux passent par `Hud.panel`, qui les dessine et retient leur rectangle ; les repères de bord d'écran
  s'en écartent (`clearRadius`). Les panneaux Navigation et Quête se replient (`UiState.folded`, action `fold`), gardé
  dans le réglage `folded` (navigation repliée par défaut sur un écran tactile).
- Carte : `ui/map.ts` dessine à travers une vue (`MapView` : centre et zoom), bornée par `clampMapView` ; l'écran
  `MapScreen` la déplace au glisser, la zoome au pincement, à la molette et aux boutons.
- `render/scenery.ts` ne dessine que les rochers à moins de 1 500 u de la caméra (instances compactées chaque image).
- `data/showcase.ts` porte aussi les pontons de Lumen (`LUMEN_PIERS`), lus par le rendu et par la simulation, et en
  déduit les coques solides (`MOORED`, des capsules). `game/moored.ts` les fait respecter (`collideMoored`) et dévie le
  cap du pilote automatique (`detour`).
- `data/billboards.ts` décrit annonces et emplacements des panneaux ; `render/billboards.ts` construit chacun à la
  première approche (1 300 u) et ne le dessine qu'à cette distance. Un test refuse un emplacement trop près d'un
  rocher, d'un site ou d'un vaisseau posé.
- `render/lumen.ts` construit la cité Lumen et son trafic décoratif (vingt-huit vaisseaux sur des trajets fixes,
  dessinés à moins de 3 200 u de la caméra) ; sa flèche est un groupe à part, non écrasé, qui monte au-dessus du plan
  de vol. `render/showroom.ts` dessine la vitrine des deux cités à chantier naval, à moins de 3 600 u : vaisseaux
  exposés (table `data/showcase.ts`, étiquettes dans `ui/hud.ts`), hall du chantier, trafic en
  altitude et poussière. Tout ce qui flotte entre la caméra et le plan, flèche comprise, s'efface au-dessus du vaisseau
  du joueur (`coverFade` : le point où le rayon de la caméra qui passe par l'objet touche le plan, comparé à la
  position du vaisseau). `render/nebula.ts` les nuages de cendre (sprites coupés au-delà de la vue), les balises et la
  Forge, `render/rust.ts` les vaisseaux de la Rouille du chapitre 3, `render/frontier.ts` la Citadelle et les relais,
  `render/legion.ts` l'Escadre noire du chapitre 4, `render/abyss.ts` le Phare, les failles, les fragments, le Puits,
  les rayons et les entités du chapitre 5, `render/incidents.ts` le cargo en détresse, la cache et le point de relevé, `render/exploration.ts` les sondes et les
  sites cachés.

## Hébergement

Image Docker (`Dockerfile`) : build Vite+, puis `node:24-alpine` qui lance `server/main.ts` sur le port 3000, en
utilisateur `node`, avec le volume `/data` pour la base et ses copies. Cache long sur `assets/` (noms hachés), aucun
cache sur `index.html`. Le jeu est installable : `public/manifest.webmanifest`, icônes PNG de `public/`
(`favicon-*.png` détourées, `apple-touch-icon.png` et `app-icon-*.png` carrées et opaques, car iOS
remplit la transparence en blanc), et `sw.js`, émis
au build par le plugin `installable` de `vite.config.ts` avec la version dans le nom de son cache. Le service worker précharge la page et les fichiers qu'elle nomme,
sert les pages réseau d'abord (cache si hors ligne), les fichiers hachés et les polices cache d'abord, et laisse
passer `/api`. Il n'est enregistré qu'en production (`setupInstall`). Déployé par Coolify, projet Starfall, sur
<https://starfall.chinour.fr> ; contrôle de santé `/api/health`. L'image construit aussi le système de design
(`dist/design/`, servi sous `/design/`) et le tableau de bord (`dist/admin/`, servi sous `/admin/` ; cache privé
d'un an sur ses fichiers hachés, aucun sur sa page).

Intégration et livraison (`.github/workflows/`) : `ci` sur chaque PR et sur `main` (qualité, builds, image Docker
construite depuis le même contexte que Coolify, lint) ; `deploy` à la publication d'une release `vX.Y.Z` dont le
commit est la tête de `main` : appel à l'API de déploiement de Coolify, puis attente de la version sur le site.

## À valider

1. Le budget de performance sur téléphone d'entrée de gamme (mesure à faire sur un vrai appareil).
