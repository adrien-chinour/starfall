# Starfall

Action-RPG spatial solo dans le navigateur : on pilote un vaisseau en vue de dessus, de plus en plus loin de la
station de départ, contre des ennemis de plus en plus dangereux. Rendu en 3D vue de haut (Three.js), jouable à la
souris, au doigt ou à la manette.

État : **version 0.1** (jalon 1). Chapitre 1 de la quête, grades de Cadet à Lieutenant, commandes tactiques, saut
quantique, station.

## Lancer

```sh
vp install
vp dev          # serveur de développement
vp run qa       # format, lint, types, tests
vp build        # version statique dans dist/
```

Pour déboguer, `window.starfall` expose l'état de la partie, la vue et les actions des écrans.

## Documents

- [Game design](docs/game-design.md) : boucle, contrôles, monde, grades, quête, station, mort, systèmes à venir.
- [Architecture](docs/architecture.md) : stack, découpage, boucle, rendu, sauvegarde.
- [Direction artistique](docs/direction-artistique.md) : couleurs, typographie, vaisseaux, décor, interface.
- [Feuille de route](docs/feuille-de-route.md) : jalons jouables.
- `design/fondations.html` : planche de design du jalon 0, avec le prototype de vol en 2D.

## Licences des ressources

Aucune image ni aucun son externe : tout est généré par le code. Polices Rajdhani (Indian Type Foundry) et
Titillium Web (Accademia di Belle Arti di Urbino), sous licence SIL Open Font License 1.1, servies depuis
`public/fonts`.
