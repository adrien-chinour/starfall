# Starfall — document de game design

Statut : **proposition à valider** (jalon 0, 2026-12-25). Chaque section marquée « À valider » attend un choix.

## Vision

Un jeu d'action-RPG spatial en vue de dessus, solo, dans le navigateur. Le joueur pilote directement son
vaisseau sur une carte 2D ouverte, combat, récolte et remplit des missions. Plus il s'éloigne de la station de
départ, plus les zones sont vastes et les ennemis dangereux. Les missions journalières donnent les insignes qui
débloquent des vaisseaux plus grands : la progression se joue par sessions courtes, chaque jour.

C'est un jeu **détente**, au rythme lent : on clique où aller, le vaisseau s'y rend et sa tourelle tire seule. Pas
de visée ni de combinaison de touches ; l'attention va au placement et à l'exploration. La caméra est zoomée sur le
vaisseau, qui occupe une bonne part de l'écran. Il se joue à la souris seule, au doigt ou à la manette.

Références d'esprit (mécaniques seulement) : la progression par paliers d'un jeu de gestion spatiale en ligne, le
déplacement au clic d'un jeu de stratégie, la boucle butin-niveau d'un action-RPG.

## Boucle de jeu

1. **Station** (hub) : choisir les missions du jour, équiper le vaisseau, vendre, réparer.
2. **Sortie** : voler vers une zone, combattre, récolter ferraille et minerai, atteindre des balises.
3. **Retour** : rendre les missions, encaisser crédits, XP et insignes.
4. **Progression** : monter de niveau et en grade, dépenser les points de compétence, améliorer ou débloquer un vaisseau.
5. La zone suivante devient accessible ; recommencer, plus loin.

Une session type dure 10 à 20 minutes : les trois missions du jour plus une sortie libre.

## Contrôles

Une seule action : choisir où aller. Un clic pose une destination (cercle de visée et trajet en pointillés) ; le
vaisseau pivote vers elle, accélère, puis freine pour s'arrêter dessus. Le tir est automatique : une tourelle dorsale
pivote indépendamment de la coque et vise l'ennemi le plus proche à portée (cercle de verrouillage autour de la cible).

| Action | Souris (principal) | Tactile | Manette |
|---|---|---|---|
| Aller à un point | clic ; maintenir pour guider en continu | toucher | stick gauche (destination devant le vaisseau) |
| S'arrêter | clic droit | — | relâcher le stick |
| Zoom | molette, `+` et `−` | pincer (plus tard) | LB et RB |
| Tir | automatique | automatique | automatique |
| Module actif | raccourci (plus tard) | bouton (plus tard) | X, Y, B (plus tard) |
| Interagir (station, balise, butin) | clic sur l'objet | toucher | automatique à l'approche, A pour confirmer |
| Carte, pause | Tab, Échap | bouton | Select, Start |

Le clavier (ZQSD ou WASD) reste disponible en secours. Le dernier appareil utilisé prend la main.

Physique : le vaisseau ne file que vers l'avant. Il tourne à vitesse limitée (environ 100° par seconde pour le
Moucheron), ne pousse que lorsqu'il est à peu près aligné et freine à l'approche du point. La dérive latérale est vite
amortie. Vitesse de croisière du Moucheron : 160 u/s. Chaque classe a sa masse : un éclaireur vire sec, un croiseur
met plusieurs secondes à faire demi-tour.

Caméra : zoom ×1,8 par défaut, de ×1 à ×2,6. Elle suit le vaisseau avec un léger retard et une avance dans le sens
de la marche. Un ennemi hors champ qui approche est signalé par une flèche en bord d'écran.

Priorité de cible : l'ennemi le plus proche ; les équipements pourront la changer (le plus faible, l'élite d'abord).

## Le monde

La carte est un disque centré sur la station Origine, découpé en anneaux. Le niveau des ennemis croît avec la
distance au centre, et chaque anneau est plus large que le précédent.

| Zone | Anneau | Niveaux | Ennemis typiques | Accès |
|---|---|---|---|---|
| 1. Ceinture d'Origine | 0 à 3 000 u | 1 à 5 | drones, pillards isolés | dès le départ |
| 2. Champ de débris | 3 000 à 8 000 u | 5 à 12 | essaims, tourelles abandonnées | grade Lieutenant |
| 3. Nébuleuse Cendre | 8 000 à 16 000 u | 12 à 20 | chasseurs furtifs, frégates pirates | grade Commandant |
| 4. Frontière | 16 000 à 30 000 u | 20 à 30 | escadres, élites | grade Capitaine de vaisseau |
| 5. L'Abysse | au-delà | 30 et plus | entités, boss errants | grade Contre-amiral |

Une zone non débloquée est traversable, mais ses ennemis la rendent mortelle : la barrière est le danger, pas un mur.
Chaque zone a une station relais (point de réapparition) à débloquer, et un boss de zone.

Le contenu est généré à partir d'une graine fixe : astéroïdes, épaves et balises restent aux mêmes endroits d'une
partie à l'autre ; les ennemis réapparaissent par vagues autour de points de spawn.

## Personnage et vaisseau : les stats

Deux couches de progression :

- **Le pilote** gagne de l'XP et des niveaux. Chaque niveau donne un point de compétence dans trois branches :
  Artillerie (dégâts, critique, cadence), Ingénierie (coque, bouclier, énergie), Pilotage (vitesse, maniabilité,
  esquive).
- **Le pilote** porte un **grade**, gagné en montant de niveau (voir ci-dessous) : c'est lui qui ouvre vaisseaux,
  zones et services.
- **Le vaisseau** a une classe, des stats de base et des emplacements d'équipement.

| Stat | Effet |
|---|---|
| Coque | points de vie ; à 0, destruction |
| Bouclier | absorbe avant la coque, se régénère après 3 s sans dégât |
| Énergie | alimente armes secondaires et modules |
| Vitesse, maniabilité | poussée maximale, vitesse de rotation |
| Dégâts, cadence, portée | par arme |
| Critique | chance et multiplicateur |
| Soute | quantité de ressources transportables |

**Équipement** : armes, bouclier, moteur, réacteur, modules. Chaque objet a un niveau et une rareté (commun, peu
commun, rare, épique, légendaire), avec 0 à 3 affixes tirés au sort (« +12 % cadence », « bouclier +40 »).

## Grades

Dix grades, de Cadet à Amiral. Atteindre le niveau requis promeut le pilote : bannière « Promotion » en vol, galons
mis à jour dans le HUD. Chaque grade débloque quelque chose de concret ; un vaisseau demande en plus des insignes,
gagnés en mission.

| Grade | Niveau | Galons | Débloque |
|---|---|---|---|
| Cadet | 1 | 1 chevron d'argent | Moucheron, Ceinture d'Origine |
| Enseigne | 3 | 2 chevrons d'argent | atelier : amélioration d'équipement |
| Lieutenant | 5 | 3 chevrons d'argent | Faucon, Champ de débris |
| Capitaine | 8 | 2 galons d'or | contrat hebdomadaire contre le boss de zone |
| Commandant | 12 | 3 galons d'or | Bastion, Nébuleuse Cendre |
| Capitaine de frégate | 16 | 4 galons d'or | drone d'escorte |
| Capitaine de vaisseau | 20 | 5 galons d'or | Héron, Frontière |
| Commodore | 25 | 1 étoile | équipement épique au marché |
| Contre-amiral | 30 | 2 étoiles | Léviathan, L'Abysse |
| Amiral | 40 | 3 étoiles et lauriers | livrée dorée, contrats de boss errants |

Le grade ne se perd jamais. Le niveau continue de monter entre deux grades (points de compétence, coque, bouclier).

## Vaisseaux

| Classe | Nom | Rôle | Emplacements | Déblocage |
|---|---|---|---|---|
| Intercepteur léger | Moucheron | rapide, fragile, railguns d'aile | 2 armes, 1 module | départ (Cadet) |
| Chasseur lourd | Faucon | dégâts à courte portée, missiles | 3 armes, 1 module | Lieutenant + 10 insignes |
| Canonnière | Bastion | coque lourde, canons de flanc, tourelles | 3 armes, 2 modules | Commandant + 30 insignes |
| Frégate lance | Héron | canon spinal, silos, drones, portée | 4 armes, 3 modules | Capitaine de vaisseau + 80 insignes |
| Cuirassé | Léviathan | canon spinal, batteries de flanc, très lent | 6 armes, 4 modules | Contre-amiral + 200 insignes |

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
passifs, à dériver, tant que le joueur n'entre pas dans leur rayon de détection (environ 300 u, soit à peu près le
bord de l'écran au zoom par défaut) ; un « ! » signale qu'ils l'ont repéré. Les pillards restent à 180 u et tirent à
moins de 300 u, pour que le combat se déroule à l'écran. Tirs ennemis lents et esquivables, cadence basse, bouclier qui se régénère vite. Le joueur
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

## À valider

1. Le nom des zones, vaisseaux et ressources.
2. La perte de soute à la mort (alternative : aucune perte, seulement un retour à la station).
3. Trois missions par jour, ou davantage avec un plafond d'insignes.
4. Promotion automatique au niveau requis, ou épreuve de promotion (mission dédiée) à réussir pour obtenir le grade.
