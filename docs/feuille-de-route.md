# Starfall — feuille de route

Le jeu se construit par jalons jouables. Chaque jalon se termine par une version que l'on peut lancer et juger.

## Jalon 0 — Fondations (terminé)

- Game design ([game-design.md](game-design.md)), architecture ([architecture.md](architecture.md)), direction
  artistique ([direction-artistique.md](direction-artistique.md)).
- Prototype de vol jouable dans la planche de design (`design/fondations.html`).

## Jalon 1 — Premier vol (version 0.1 livrée le 2026-12-25)

- [x] Projet Vite+ (`vp run qa`), boucle à pas fixe, simulation testée.
- [x] Rendu Three.js en 3D vue de haut : vaisseaux procéduraux en relief, éclairage, bloom, planètes, nébuleuse.
- [x] Le Moucheron : déplacement au clic, tourelle à tir automatique, bouclier.
- [x] Commandes tactiques : orbiter, approcher, garder la distance (EVE Online).
- [x] Saut quantique vers la station et le relais Sigma (Star Citizen).
- [x] Zone 1 : astéroïdes, drones et pillards ; épaves dans le Champ de débris.
- [x] XP, niveaux et grades du pilote, crédits, ferraille, insignes.
- [x] Quête principale, chapitre 1 (cinq missions à niveau minimal, boss « Croc »).
- [x] Jouable sur téléphone et à la manette : toucher, pincer, HUD compact.
- [x] Station Origine : amarrage, réparation payante, vente, remorquage après destruction.
- [x] Sauvegarde locale versionnée, son procédural.
- [ ] CI GitHub Actions (le dépôt n'a pas encore de remote).
- [ ] Essai sur un vrai téléphone et une vraie manette.

## Jalon 2 — Missions, hangar et compétences

- Trois missions journalières, série, insignes.
- Hangar à composants (réacteur, bouclier, propulseurs, refroidisseur, armes), budget d'énergie et chaleur.
- Compétences en temps réel : file, six branches, progression hors ligne.
- Achat du Faucon (grade Lieutenant, insignes, compétence de classe).

## Jalon 3 — Champ de débris

- Zone 2 complète : essaims, tourelles, élites, station relais.
- Rayon de récupération sur les épaves.
- Boss de zone et mission hebdomadaire, chapitre 2 de la quête.
- Carte du monde.

## Jalon 4 — Industrie et fret

- Laser minier, raffinage, fabrication en temps réel à partir de plans.
- Contrats de transport entre stations.

## Jalon 5 — Exploration

- Sondes, sites cachés tirés chaque jour.

## Ensuite

Zones 3 à 5, Bastion, Héron, Léviathan, chapitres 3 à 5, expéditions, sauvegarde serveur.
