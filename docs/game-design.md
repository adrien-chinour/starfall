# Starfall — document de game design

Statut : **proposition à valider** (jalon 0, 2026-12-25). Chaque section marquée « À valider » attend un choix.

## Vision

Un jeu d'action-RPG spatial en vue de dessus, solo, dans le navigateur. Le joueur pilote directement son
vaisseau sur une carte 2D ouverte, combat, récolte et remplit des missions. Plus il s'éloigne de la station de
départ, plus les zones sont vastes et les ennemis dangereux. Les missions journalières donnent les insignes qui
débloquent des vaisseaux plus grands : la progression se joue par sessions courtes, chaque jour.

C'est un jeu **détente** : on dirige, le vaisseau tire seul. Pas de visée ni de combinaison de touches ; l'attention
va au placement, à l'esquive et à l'exploration. Il se joue à la manette, ou à la souris seule.

Références d'esprit (mécaniques seulement) : la progression par paliers d'un jeu de gestion spatiale en ligne, le
pilotage nerveux d'un twin-stick shooter, la boucle butin-niveau d'un action-RPG.

## Boucle de jeu

1. **Station** (hub) : choisir les missions du jour, équiper le vaisseau, vendre, réparer.
2. **Sortie** : voler vers une zone, combattre, récolter ferraille et minerai, atteindre des balises.
3. **Retour** : rendre les missions, encaisser crédits, XP et insignes.
4. **Progression** : monter de niveau, dépenser les points de compétence, améliorer ou débloquer un vaisseau.
5. La zone suivante devient accessible ; recommencer, plus loin.

Une session type dure 10 à 20 minutes : les trois missions du jour plus une sortie libre.

## Contrôles

Une seule action continue : diriger. Le tir est automatique, sur l'ennemi le plus proche à portée (cercle de
verrouillage visible autour de la cible).

| Action | Manette (principal) | Souris | Tactile |
|---|---|---|---|
| Diriger | stick gauche | le vaisseau suit le curseur, vitesse selon la distance au vaisseau | toucher et glisser |
| Tir | automatique | automatique | automatique |
| Boost (énergie) | A ou RT | clic maintenu | double toucher (plus tard) |
| Module actif | X, Y, B (plus tard) | clic droit (plus tard) | bouton (plus tard) |
| Interagir (station, balise, butin) | automatique à l'approche, A pour confirmer | clic | toucher |
| Carte, pause | Select, Start | Tab, Échap | bouton |

Le clavier (ZQSD ou WASD, Maj) reste disponible en secours, sans être le mode de jeu prévu. Le dernier appareil
utilisé prend la main : toucher le stick reprend le contrôle à la souris.

Physique : inertie amortie. Le vaisseau accélère, dérive légèrement et freine seul quand on relâche. Chaque classe
de vaisseau a sa masse : un éclaireur vire sec, un croiseur dérive longtemps.

Priorité de cible : l'ennemi le plus proche ; les équipements pourront la changer (le plus faible, l'élite d'abord).

## Le monde

La carte est un disque centré sur la station Origine, découpé en anneaux. Le niveau des ennemis croît avec la
distance au centre, et chaque anneau est plus large que le précédent.

| Zone | Anneau | Niveaux | Ennemis typiques | Accès |
|---|---|---|---|---|
| 1. Ceinture d'Origine | 0 à 3 000 u | 1 à 5 | drones, pillards isolés | dès le départ |
| 2. Champ de débris | 3 000 à 8 000 u | 5 à 12 | essaims, tourelles abandonnées | niveau 5 |
| 3. Nébuleuse Cendre | 8 000 à 16 000 u | 12 à 20 | chasseurs furtifs, frégates pirates | niveau 12 + corvette |
| 4. Frontière | 16 000 à 30 000 u | 20 à 30 | escadres, élites | niveau 20 + frégate |
| 5. L'Abysse | au-delà | 30 et plus | entités, boss errants | niveau 30 + croiseur |

Une zone non débloquée est traversable, mais ses ennemis la rendent mortelle : la barrière est le danger, pas un mur.
Chaque zone a une station relais (point de réapparition) à débloquer, et un boss de zone.

Le contenu est généré à partir d'une graine fixe : astéroïdes, épaves et balises restent aux mêmes endroits d'une
partie à l'autre ; les ennemis réapparaissent par vagues autour de points de spawn.

## Personnage et vaisseau : les stats

Deux couches de progression :

- **Le pilote** gagne de l'XP et des niveaux. Chaque niveau donne un point de compétence dans trois branches :
  Artillerie (dégâts, critique, cadence), Ingénierie (coque, bouclier, énergie), Pilotage (vitesse, maniabilité,
  esquive par boost).
- **Le vaisseau** a une classe, des stats de base et des emplacements d'équipement.

| Stat | Effet |
|---|---|
| Coque | points de vie ; à 0, destruction |
| Bouclier | absorbe avant la coque, se régénère après 3 s sans dégât |
| Énergie | alimente boost, armes secondaires, modules |
| Vitesse, maniabilité | poussée maximale, vitesse de rotation |
| Dégâts, cadence, portée | par arme |
| Critique | chance et multiplicateur |
| Soute | quantité de ressources transportables |

**Équipement** : armes, bouclier, moteur, réacteur, modules. Chaque objet a un niveau et une rareté (commun, peu
commun, rare, épique, légendaire), avec 0 à 3 affixes tirés au sort (« +12 % cadence », « bouclier +40 »).

## Vaisseaux

| Classe | Nom | Rôle | Emplacements | Déblocage |
|---|---|---|---|---|
| Éclaireur | Moucheron | rapide, fragile | 2 armes, 1 module | départ |
| Intercepteur | Faucon | dégâts à courte portée | 3 armes, 1 module | niveau 5 + 10 insignes |
| Corvette | Bastion | coque lourde, tourelle | 3 armes, 2 modules | niveau 12 + 30 insignes |
| Frégate | Héron | drones, portée | 4 armes, 3 modules | niveau 20 + 80 insignes |
| Croiseur | Léviathan | batteries latérales, très lent | 6 armes, 4 modules | niveau 30 + 200 insignes |

Un vaisseau plus grand n'est pas seulement plus fort : il est plus gros (plus facile à toucher), plus lent à virer,
et change la façon de jouer.

## Ennemis

| Archétype | Comportement |
|---|---|
| Drone | fonce sur le joueur, explose au contact |
| Pillard | garde ses distances, tire en rafale |
| Tourelle | statique, tir à longue portée, protège une épave |
| Essaim | groupe de petits drones, se disperse puis converge |
| Élite | ennemi normal avec 1 à 2 affixes (« blindé », « rapide », « régénérant »), meilleur butin |
| Boss de zone | phases, motifs de tir, apparition sur balise |

**Rythme détente** : peu d'ennemis à la fois (3 dans la Ceinture d'Origine, 2 de plus par zone), et ils restent
passifs, à dériver, tant que le joueur n'entre pas dans leur rayon de détection (environ 500 u) ; un « ! » signale
qu'ils l'ont repéré. Tirs ennemis lents et esquivables, cadence basse, bouclier qui se régénère vite. Le joueur
choisit ses combats ; la difficulté vient de la zone où il s'aventure, pas de la pression constante.

Niveau d'un ennemi = niveau minimal de la zone + part de la distance parcourue dans l'anneau. Butin et XP suivent.

## Missions

**Journalières** : trois par jour, renouvelées à minuit, heure locale. Tirées d'un pool selon le niveau du pilote,
avec une graine dérivée de la date : les mêmes pour un même jour.

| Type | Exemple |
|---|---|
| Chasse | Détruire 15 drones dans la Ceinture d'Origine |
| Récolte | Rapporter 40 unités de minerai |
| Exploration | Atteindre la balise Kappa-7 |
| Survie | Tenir 2 minutes dans un nid d'essaims |
| Élite | Abattre un pillard élite |

Récompenses : crédits, XP, **insignes** (monnaie de déblocage des vaisseaux, gagnée surtout par ces missions).
Série : chaque jour consécutif où les trois sont faites ajoute un bonus d'insignes, plafonné à 7 jours.

**Hebdomadaire** : un boss de zone à vaincre, gros lot d'insignes. **Histoire** (plus tard) : une chaîne de
missions non répétables qui guide vers chaque nouvelle zone.

## Économie

| Ressource | Source | Usage |
|---|---|---|
| Crédits | ventes, missions | achats d'équipement, réparations |
| Ferraille | ennemis détruits | amélioration d'objets |
| Minerai | astéroïdes | vente, fabrication |
| Insignes | missions journalières et hebdo | déblocage des vaisseaux |

## Mort

Le vaisseau détruit réapparaît à la dernière station visitée. La soute est perdue (ressources non rendues),
l'équipement et l'XP sont conservés. Pas de perte définitive.

## Hors périmètre, pour plus tard

- Expéditions automatiques en temps réel (envoyer un vaisseau de la flotte pendant qu'on est absent), clin d'œil à la
  gestion spatiale par paliers.
- Flotte d'escorte pilotée par l'IA.
- Sauvegarde sur serveur et synchronisation entre appareils.
- Contrôles tactiles et manette.

## À valider

1. Le nom des zones, vaisseaux et ressources.
2. La perte de soute à la mort (alternative : aucune perte, seulement un retour à la station).
3. Trois missions par jour, ou davantage avec un plafond d'insignes.
