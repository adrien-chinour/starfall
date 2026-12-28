# Starfall

Action-RPG spatial solo dans le navigateur : on pilote un vaisseau en vue de dessus, de plus en plus loin de la
station de départ, contre des ennemis de plus en plus dangereux. Rendu en 3D vue de haut (Three.js), jouable à la
souris, au doigt ou à la manette.

[![Starfall en vol : Champ de débris, Nébuleuse Cendre, Frontière, Abysse et drones d'escorte](https://raw.githubusercontent.com/adrien-chinour/starfall/captures/teaser/extrait.webp)](https://raw.githubusercontent.com/adrien-chinour/starfall/captures/teaser/starfall-teaser-1080p.mp4)

**Teaser** (50 s, avec le son) : [1080p, 26 Mo](https://raw.githubusercontent.com/adrien-chinour/starfall/captures/teaser/starfall-teaser-1080p.mp4) · [720p, 11 Mo](https://raw.githubusercontent.com/adrien-chinour/starfall/captures/teaser/starfall-teaser-720p.mp4).
L'extrait ci-dessus, sans le son, en reprend 11 s.

État : **version 0.12**. La quête complète en cinq chapitres (Ceinture d'Origine, Champ de débris, Nébuleuse Cendre,
Frontière, Abysse), contrats de station, journalières, élites nommés, boss errants, incidents en vol, exploration par sondes et sites cachés du jour, minage, Atelier et consommables de combat, grades de Cadet à Contre-amiral, commandes tactiques, boost, saut quantique, rayon de
récupération, drone de récolte hors ligne, cinq stations dont la cité Lumen et la Citadelle avec leur chantier naval
(Moucheron, Faucon, Bastion, Héron, Léviathan) et leur équipementier, carte du système.

Jouer : <https://starfall.chinour.fr>. Guide et journal des versions : <https://starfall.chinour.fr/#guide>, ou
[CHANGELOG.md](CHANGELOG.md).

## Lancer

```sh
vp install
vp dev          # serveur de développement
vp run qa       # format, lint, types, tests
vp build        # version statique dans dist/
vp run design   # système de design dans dist/design/, servi sous /design/
```

Pour déboguer, `window.starfall` expose l'état de la partie, la vue, les actions des écrans et `spawn` (fait
apparaître un ennemi).

Essai dans le navigateur et captures : `scripts/essai/kit.ts` (Playwright et le Chrome de la machine), par exemple
`vp build`, `vp preview --port 4173`, puis `node scripts/essai/exemple.ts` (captures dans `/tmp/starfall-essai`).

Serveur (jeu et sauvegarde en ligne) : `vp build` puis `vp run serve`, sur <http://localhost:3000>, base SQLite
dans `data/`. Image de production : `docker build -t starfall .` puis
`docker run -p 3000:3000 -v starfall-data:/data starfall`.

## Livrer

- Chaque PR et chaque push sur `main` passent le workflow `ci` : `vp run qa`, `vp build`, `vp run design`, build de
  l'image Docker de production, lint du Dockerfile et des workflows.
- La production se déploie à la publication d'une release GitHub (workflow `deploy`), sans PR de version : la
  release porte la version. Son tag `vX.Y.Z` (plus récent que la dernière entrée numérotée du journal des versions),
  sa date et son nom (`X.Y.Z · <titre>`) deviennent les variables de build `GAME_VERSION`, `GAME_RELEASE_DATE` et
  `GAME_RELEASE_TITLE` de l'application Coolify. Le build (`scripts/release.ts`) les inscrit dans le jeu, et le guide
  montre la section `## À venir` de `CHANGELOG.md` sous ce numéro. Son commit doit être la tête de `main`. Le workflow
  lance ensuite le déploiement Coolify, attend que le site serve la version, puis vérifie santé, `/design/` et
  statistiques :

  ```sh
  gh release create v0.14.0 --target main --title "0.14.0 · <titre>" --notes "<lignes de « À venir »>"
  ```

- Hors release (`vp dev`, `vp build`, CI), la version vaut `dev`.
- Secrets de l'environnement GitHub `production` (ouvert aux seuls tags `v*`) : `COOLIFY_URL` et `COOLIFY_TOKEN`,
  jeton d'API Coolify aux permissions « write » (variables de build) et « deploy ».
- Si le workflow échoue : `gh run view <run> --log-failed`. Un build raté laisse l'ancien conteneur en service.
  Secours, sans Actions : `coolify deploy uuid thjubtxkndmd68pfif9kc64m` (CLI Coolify), qui construit la tête de
  `main`.

Statistiques de jeu anonymes (désactivables à l'écran titre) : tableau de bord `/admin` (page `admin/` en React et
shadcn/ui, `vp run admin` ; variables d'environnement `ADMIN_USER` et `ADMIN_PASSWORD` du serveur ; sans elles, pas
de tableau de bord) ou
`node server/stats.ts data/events.db`, détail dans [docs/statistiques.md](docs/statistiques.md).

## Documents

- [Game design](docs/game-design.md) : boucle, contrôles, monde, grades, quête, station, mort, systèmes à venir.
- [Architecture](docs/architecture.md) : stack, découpage, boucle, rendu, sauvegarde.
- [Direction artistique](docs/direction-artistique.md) : couleurs, typographie, vaisseaux, décor, interface.
- [Feuille de route](docs/feuille-de-route.md) : jalons jouables.
- Système de design (`design/index.html`, code dans `src/design/`) : visionneuse 3D et catalogue de tous les modèles
  du jeu, rendus par son propre code, avec la palette, les livrées, la typographie, les composants et les galons.
  En ligne sur <https://starfall.chinour.fr/design/> ; `vp run design:artefact` en fait la version de l'artefact
  (`dist-design/`, polices chargées depuis Google Fonts).
- `design/fondations.html` : planche de design du jalon 0, avec le prototype de vol en 2D.

## Licences des ressources

Aucune image ni aucun son externe, hors l'icône du jeu : tout est généré par le code. Polices Rajdhani (Indian Type Foundry) et
Titillium Web (Accademia di Belle Arti di Urbino), sous licence SIL Open Font License 1.1, servies depuis
`public/fonts`.
