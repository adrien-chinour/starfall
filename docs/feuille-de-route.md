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
- [x] Sauvegarde en ligne sans compte, codes de transfert et de secours (2026-12-25).
- [ ] CI GitHub Actions.
- [ ] Essai sur un vrai téléphone et une vraie manette.

## Jalon 2 — Missions, hangar et compétences

- [x] Trois missions journalières, série, insignes (version 0.7).
- Hangar à composants (réacteur, bouclier, propulseurs, refroidisseur, armes), budget d'énergie et chaleur.
- Compétences en temps réel : file, six branches, progression hors ligne.
- ~~Achat du Faucon (grade Lieutenant, insignes)~~ : livré avec le chapitre 3, au chantier naval de Lumen ; reste
  la compétence de classe.

## Jalon 3 — Champ de débris (chapitre 2 livré le 2026-12-25, avant le jalon 2)

- [x] Zone 2 : nuages d'épaves, coques géantes, épave du « Vigilant », essaims, tourelles, nids, élites à affixes.
- [x] Avant-poste Kappa, deuxième station et port d'attache.
- [x] Rayon de récupération sur les épaves, pièces récupérées.
- [x] Chapitre 2 de la quête, six missions, boss la Reine de l'essaim en trois phases.
- [x] Carte du système, avec saut quantique.
- [ ] Mission hebdomadaire (dépend des missions du jalon 2).

## Nébuleuse Cendre (chapitre 3, version 0.3)

- [x] Zone 3 : nuages de cendre qui réduisent radar et détection, rochers de cendre, apparitions propres.
- [x] Cité Lumen : grande cité marchande, trafic de vaisseaux amicaux, troisième port d'attache.
- [x] Chantier naval : Moucheron, Faucon, Bastion ; achat en insignes et crédits, changement de vaisseau à quai.
- [x] Équipementier : canons, bouclier, propulseurs, blindage, de Mk I à Mk IV.
- [x] Chasseurs furtifs, frégates de la Rouille et leurs drones, pylônes de la Forge.
- [x] Chapitre 3 de la quête, six missions, balises du réseau Lumen, boss Varek en trois phases.
- [ ] Mission hebdomadaire contre Varek (dépend des missions du jalon 2).

## Frontière (chapitre 4, version 0.4)

- [x] Zone 4 : rochers et épaves, trois champs de mines, apparitions propres ; ouverte après Varek.
- [x] La Citadelle, quatrième port d'attache, avec chantier naval et équipementier.
- [x] Héron, croiseur d'escorte à trois tourelles.
- [x] Escadre noire : lanciers en escadrille, bombardiers à torpilles, brouilleurs, mines.
- [x] Chapitre 4 de la quête, sept missions, relais de la ligne à tenir, boss le « Hurlant » en trois phases.

## Abysse (chapitre 5, version 0.5)

- [x] Zone 5 : cristaux, failles gravitationnelles, fragments, le Puits voilé ; ouverte après le Hurlant.
- [x] Le Phare, cinquième port d'attache.
- [x] Léviathan, cuirassé à quatre tourelles.
- [x] Entités : éclats qui se fendent, spectres qui se téléportent, sentinelles à rayons.
- [x] Chapitre 5, sept missions (failles à sonder, fragments), boss le Veilleur en trois phases ; fin de la quête.

## Contenu répétable (version 0.6)

- [x] Contrats de station : primes, primes nommées, récupération, livraison, relevés ; trois offres par tableau.
- [x] Élites nommés, avec butin et insignes.
- [x] Incidents en vol : signal de détresse, cache d'épave (parfois piégée), embuscade.

## Journalières et boss errants (version 0.7)

- [x] Trois journalières par jour, série et bonus d'insignes.
- [x] Un boss errant par zone, une fois son chapitre fini.
- [x] Liste de sauts du HUD limitée aux plus proches.

## Jalon 4 — Industrie et fret (version 0.9)

- [x] Laser minier, quatre minerais selon la zone, soute par vaisseau.
- [x] Atelier : fabrication en temps réel, quatre consommables de combat, Mk V sur plan.
- [x] Bouton d'action contextuelle, navigation en bas à droite sur ordinateur.
- Raffinage, contrats de transport entre stations.

## Jalon 5 — Exploration (version 0.8)

- [x] Sondes, sites cachés tirés chaque jour : reliques, caches de contrebande, archives de la Chute.
- [x] Embuscades au décodage, journalière « Exploration », douze pages d'archives.
- Épaves, nids et anomalies à sonder.

## Régions de l'ouest

- [x] Relais éteints à rallumer, Les Carrières et leur comptoir, le Cimetière de la Flotte, contrats tout autour des
  trois premiers anneaux.
- [x] Fiefs de la Rouille à prendre et à défendre, l'Orage et ses reliques, contrats tout autour de la Frontière.
- [x] Le Miroir (Abysse) et le chapitre 6 : l'Envers, reflets, prismes, boss l'Autre, vaisseau Éclipse.
- [x] L'Envers devient une cité, opposée à Lumen, et le chapitre 6 se resserre autour d'elle.
- Une cité de la Rouille dans les Fiefs, au chapitre 7 : coques soudées, lanternes orange, linge et fumées.
- Une cité-jardin dans le sud de la Frontière : serres, bois clair, lumière du jour.
- Chapitre 7, « Ce qui dort dessous » : écrit dans le game design, à réaliser.

## Ensuite

Expéditions, boss errants, contenu de fin de partie.
