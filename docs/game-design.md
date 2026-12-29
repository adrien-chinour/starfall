# Starfall — document de game design

Statut : **en vigueur pour la version 0.1** (jalon 1, 2026-12-25). Les points « À valider » attendent un choix.

## Vision

Un jeu d'action-RPG spatial en vue de dessus, solo, dans le navigateur. Le joueur pilote directement son
vaisseau sur une carte 2D ouverte, combat, récolte et remplit des missions. Plus il s'éloigne de la station de
départ, plus les zones sont vastes et les ennemis dangereux. Les missions journalières donnent les insignes qui
débloquent des vaisseaux plus grands : la progression se joue par sessions courtes, chaque jour.

C'est un jeu **détente**, au rythme lent : on clique où aller, le vaisseau s'y rend et sa tourelle tire seule. Pas
de visée ni de combinaison de touches ; l'attention va au placement et à l'exploration. La caméra est zoomée sur le
vaisseau, qui occupe une bonne part de l'écran. Il se joue à la souris seule, au doigt ou à la manette.

Références d'esprit (mécaniques seulement, rien de repris en nom, en image ni en texte) : la progression par paliers
d'un jeu de gestion spatiale en ligne, le déplacement au clic d'un jeu de stratégie, la boucle butin-niveau d'un
action-RPG. S'y ajoutent sept mécaniques inspirées d'EVE Online et de Star Citizen, retenues le 2026-12-25 (section
[Systèmes inspirés d'EVE Online et de Star Citizen](#systèmes-inspirés-deve-online-et-de-star-citizen)).

Rendu : **fausse 2D**. Le jeu se joue sur un plan, mais il est rendu en 3D vue de haut, caméra légèrement inclinée :
vaisseaux en relief qui s'inclinent dans les virages, lumière du soleil sur le métal, planètes et nébuleuses en
profondeur.

## Boucle de jeu

1. **Station** (hub) : choisir les missions du jour, équiper le vaisseau, vendre, réparer.
2. **Sortie** : voler vers une zone, combattre, récolter ferraille et minerai, atteindre des balises.
3. **Retour** : rendre les missions, encaisser crédits, XP et insignes.
4. **Progression** : monter de niveau et en grade, lancer une compétence, améliorer ou débloquer un vaisseau.
5. La zone suivante devient accessible ; recommencer, plus loin.

Une session type dure 10 à 20 minutes : les trois missions du jour plus une sortie libre.

## Contrôles

Une seule action : choisir où aller. Un clic pose une destination (cercle de visée et trajet en pointillés) ; le
vaisseau pivote vers elle, accélère, puis freine pour s'arrêter dessus. Le tir est automatique : une tourelle dorsale
pivote indépendamment de la coque et vise l'ennemi le plus proche à portée (cercle de verrouillage autour de la cible).

| Action | Souris (principal) | Tactile | Manette |
|---|---|---|---|
| Aller à un point | clic ; maintenir pour guider en continu | toucher | stick gauche (destination devant le vaisseau) |
| S'arrêter | clic droit, ou clic sur son vaisseau | toucher son vaisseau | relâcher le stick |
| Boost (postcombustion) | maintenir `Maj` | maintenir le bouton BOOST | maintenir RT |
| Zoom | molette, `+` et `−` | pincer à deux doigts | LB et RB |
| Tir | automatique | automatique | automatique |
| Engager un ennemi | clic sur l'ennemi (ordre « orbiter ») | toucher l'ennemi | A : l'ennemi le plus proche |
| Changer d'ordre | menu radial autour de la cible | menu radial | X : orbiter, distance, approcher |
| Action à portée : amarrer, vider une épave, miner un rocher | `R`, bouton d'action en bas de l'écran | bouton rond d'action, à gauche | A quand aucun ennemi n'est proche |
| Amarrer à la station | clic sur la station, bouton d'action, `E` | toucher la station, bouton d'action | Y près de la station |
| Saut quantique | panneau Navigation, carte, `1` à `4` | panneau Navigation, carte | Y loin de la station |
| Récupérer une épave, miner (niveau 3) | clic sur l'épave ou le rocher, bouton d'action | toucher l'épave ou le rocher | A quand aucun ennemi n'est proche |
| Consommables | `5` à `8`, barre à droite de la coque | boutons au-dessus de la coque | croix : haut, droite, bas, gauche |
| Lancer une sonde (niveau 5) | `F`, panneau Navigation | panneau Navigation | LT |
| Carte du système | `M` ou `Tab`, bouton carte, clic sur la minicarte | bouton carte, minicarte | Select |
| Ramasser le butin | automatique à moins de 150 u | automatique | automatique |
| Pause | Échap, `P`, bouton pause | bouton pause | Start |

Le clavier (ZQSD ou WASD) reste disponible en secours, `Espace` engage l'ennemi le plus proche. Le dernier appareil
utilisé prend la main. Le module actif viendra avec les composants (jalon 2).

**Boost** : tant qu'on le maintient, la vitesse maximale passe à ×1,8 et la poussée à ×2 ; sans destination, le
vaisseau fonce tout droit. Il vide une jauge d'énergie (barre ambre sous le bouclier, anneau du bouton tactile) en
3,6 s (Moucheron), 3 s (Faucon) ou 2,4 s (Bastion), +10 % par niveau de propulseurs. La jauge se recharge à 20 %
par seconde après 1 s sans boost. Vidée à fond, elle passe au rouge et le boost reste coupé jusqu'à 25 %. À la fin
du boost, l'excédent de vitesse se dissipe en une seconde environ. Le boost est disponible dès le début.

Physique : le vaisseau ne file que vers l'avant. Il tourne à vitesse limitée (environ 100° par seconde pour le
Moucheron), ne pousse que lorsqu'il est à peu près aligné et freine à l'approche du point. La dérive latérale est vite
amortie. Vitesse de croisière du Moucheron : 160 u/s. Chaque classe a sa masse : un éclaireur vire sec, un croiseur
met plusieurs secondes à faire demi-tour.

Caméra : le zoom de base s'adapte à l'écran pour montrer partout la même surface de monde, environ 235 000 u²
(710 × 330 u sur un écran large, 380 × 610 u sur un téléphone en portrait) ; le joueur l'ajuste de 55 % à 145 %. Elle
suit le vaisseau avec un léger retard et une avance dans le sens de la marche. Un ennemi hors champ qui approche est
signalé par une flèche rouge en bord d'écran, l'objectif de quête par un losange doré avec sa distance. Ces repères
de bord d'écran glissent vers le centre quand un bouton ou un panneau du HUD les cacherait (BOOST en paysage).

**Mobile** : le jeu se joue au doigt sur téléphone, en portrait comme en paysage. La zone de jeu occupe presque tout
l'écran, le HUD passe en version compacte, et la surface visible constante garde le combat à l'écran (les pillards
restent à 180 u, la demi-largeur visible en portrait est d'environ 190 u). Sur téléphone, le panneau Navigation est
replié par défaut en un bandeau « Navigation » et son nombre de choix (ou le compte à rebours du combat) ; un toucher
le déplie, un toucher sur son en-tête le replie. Le panneau de quête se replie de même en une ligne (étape et
progression ; le contrat passe aussi sur une ligne, l'incident reste entier). Le choix est gardé dans les réglages ; sur
ordinateur, les deux panneaux sont dépliés par défaut et se replient d'un clic.

**Jeu installable** : le jeu s'installe comme une application (bouton « Installer le jeu » à l'écran titre sur Android
et ordinateur, « Partager › Sur l'écran d'accueil » indiqué sur iPhone) ; il se lance alors en plein écran depuis son
icône, et ses fichiers restent en cache : il démarre sans réseau, la sauvegarde en ligne attend le retour du réseau.

**Résolution adaptée** : sur téléphone, le rendu se fait à 1,75 pixel par point au plus (2 sur ordinateur). Si le jeu
tourne sous 40 images par seconde pendant 6 s d'affilée, la résolution baisse d'un cran (0,25) jusqu'à 1, sans
remonter dans la session. Le réglage « Mesure des performances » affiche en haut de l'écran les images par seconde,
les images lentes, le temps de calcul, les appels de dessin et la résolution.

**Guide** : à l'écran titre et en pause, un guide en quatre onglets présente le jeu, liste le contenu (quête,
vaisseaux, équipement, grades, ennemis par zone, zones et stations, activités), répond aux questions fréquentes et
affiche le journal des versions (`CHANGELOG.md`). Tant que le journal de la version en cours n'a pas été ouvert, le
bouton du titre devient « Nouveautés » et ouvre l'onglet Versions ; une nouvelle partie compte la version comme lue.
Une adresse en `#guide`, `#contenu`, `#faq` ou `#versions` ouvre le guide sur cet onglet. Échap le ferme.

Priorité de cible : l'ennemi le plus proche ; les équipements pourront la changer (le plus faible, l'élite d'abord).

## Le monde

La carte est un disque centré sur la station Origine, découpé en anneaux. Le niveau des ennemis croît avec la
distance au centre, et chaque anneau est plus large que le précédent.

| Zone | Anneau | Niveaux | Ennemis typiques | Accès |
|---|---|---|---|---|
| 1. Ceinture d'Origine | 0 à 3 000 u | 1 à 5 | drones, pillards isolés | dès le départ |
| 2. Champ de débris | 3 000 à 8 000 u | 5 à 12 | essaims, tourelles abandonnées | grade Lieutenant |
| 3. Nébuleuse Cendre | 8 000 à 16 000 u | 12 à 20 | chasseurs furtifs, frégates pirates | grade Commandant |
| 4. Frontière | 16 000 à 26 000 u | 18 à 28 | Escadre noire : lanciers, bombardiers, brouilleurs, mines | Varek abattu (mission 3.6) |
| 5. L'Abysse | 26 000 à 38 000 u | 26 à 36 | entités : éclats, spectres, sentinelles | Hurlant abattu (mission 4.7) |

Une zone non débloquée est traversable, mais ses ennemis la rendent mortelle : la barrière est le danger, pas un mur.
Chaque zone a une station relais (point de réapparition) à débloquer, et un boss de zone.

**Champ de débris** (chapitre 2) : une quarantaine de nuages d'épaves (six à quatorze pièces, aux deux tiers des
épaves), treize coques géantes gardées chacune par une ou deux tourelles, l'épave du croiseur colonial « Vigilant »
(5 600, −2 000) et ses trois tourelles, six nids de l'essaim au nord, entre 5 200 et 7 700 u, autour du repaire de la
Reine (2 200, −6 900). L'avant-poste Kappa (3 500, −2 600) sert de station relais. Les ennemis ordinaires
n'apparaissent pas à moins de 650 u d'une station.

**Nébuleuse Cendre** (chapitre 3) : trente-six nuages de cendre (380 à 800 u de rayon), environ 400 rochers de
cendre, dont 28 amas, et deux repères. La **cité Lumen** (6 900, −3 300) se dresse à la lisière, encore dans le
Champ de débris. Les trois **balises** du réseau Lumen se trouvent en (10 400, −1 200), (11 000, −4 600) et
(8 600, −9 400). Plus loin, la **Forge** (10 200, −8 600), l'astéroïde-fonderie de la Rouille, est couverte d'un
bouclier tenu par trois pylônes à 560 u. Dans un nuage de cendre, la portée du radar et la détection des ennemis
tombent à 70 % ; le HUD l'affiche (« Nuage de cendre · radar N u »). La nébuleuse a ses apparitions propres :
chasseurs furtifs (32 %), une frégate s'il n'y en a pas déjà une (14 %), essaims (20 %), pillards (20 %), drones.
La disposition des deux premiers anneaux ne change pas : seuls les rochers trop proches de Lumen ou de la Forge
disparaissent.

**Frontière** (chapitre 4) : l'Escadre noire, sortie de l'Abysse, y a posé ses lignes. Environ 300 rochers
supplémentaires (30 % d'épaves), trois **champs de mines** de neuf mines chacun, autour de (16 900, 600),
(19 400, −6 900) et (22 300, −1 200). La **Citadelle** (17 400, −3 200), forteresse de la ligne, sert de station
relais. Les trois **relais de la ligne** se trouvent en (19 800, 1 400), (21 200, −4 600) et (19 000, −10 200) ; le
mouillage du croiseur « Hurlant » en (23 600, −7 400). Dans le champ d'un brouilleur (900 u, 1 170 u pour un élite),
la portée du radar tombe à 70 % ; le HUD l'affiche (« Brouillage · radar N u ») et la minicarte marque les
brouilleurs en rose. Apparitions propres : escadrille de 3 lanciers (4 à partir du niveau 23, 36 %), un bombardier
s'il n'y en a pas déjà un (16 %), un brouilleur escorté de 2 lanciers (18 %), chasseurs furtifs (15 %), frégates.

**L'Abysse** (chapitre 5) : là d'où est venue la Chute. Environ 340 cristaux sombres (15 % d'épaves anciennes). Le
**Phare** (27 800, −2 400), avant-poste de la Citadelle, sert de station relais. Trois **failles** gravitationnelles
en (29 800, 1 800), (31 600, −5 600) et (28 800, −10 400) : à moins de 900 u, elles attirent le vaisseau vers leur
cœur (jusqu'à 170 u/s² au centre, rien au bord) ; à moins de 120 u du cœur, la coque brûle. Le HUD l'affiche
(« Faille · attraction gravitationnelle »). Trois **fragments** de ce qui est tombé dérivent dans leur champ, en
(30 300, 1 500), (32 100, −5 300) et (29 300, −10 700). Au fond, le **Puits** (35 200, −4 200), cratère de l'impact,
voilé par un bouclier tenu par trois sentinelles à 640 u, jusqu'à la mission 5.5. Apparitions propres : grappe de
2 éclats (3 à partir du niveau 30, 40 %), spectre (un second à partir du niveau 31, 30 %), escadrille de lanciers
(15 %), brouilleur escorté de 2 éclats (15 %). Les dégâts continus (rayons, cœur des failles) s'appliquent par
paliers de 0,4 s.

**Le Miroir** (chapitre 6) : l'ouest de l'Abysse, qui répond à l'est une fois le Veilleur abattu ; avant, rien ne s'y
voit et l'Envers ne se découvre pas. La cité de l'**Envers** (−27 800, 2 400) fait face au Phare, et le **cœur**
(−35 200, 4 200), un disque d'argent, au Puits. Tout le chapitre se joue à moins de 3 000 u de la cité, sauf l'Autre, au
cœur : quatre **prismes** barrent ses accès en diagonale, à 2 000 u ; l'image du **Vigilant**, entier, est amarrée au
bout de la jetée nord, à 1 400 u ; trois sentinelles éteintes se dressent à l'ouest, à 2 600 u. Rallumées, elles
allument une ligne de feux jusqu'au cœur. À moins de 10 500 u du cœur, dans l'Abysse, les ennemis suivent leur propre
échelle : niveau 34 au bord, 41 au cœur, 35 autour de la cité. Apparitions : reflet (45 %), spectre (25 %), 2 éclats
(17 %), 3 lanciers (13 %).

### Régions de l'ouest

La quête reste à l'est ; quatre régions dessinées à la main occupent l'ouest et le sud. Leur contenu vient de graines à part,
posées après le reste : seuls les rochers qui se trouvaient à leur place disparaissent. Entrer dans une région affiche
son nom.

**Relais éteints** : chaque région a un relais de saut, marqué « Relais éteint » sur la carte dès que sa zone y figure.
Rester 8 s à moins de 220 u le rallume (s'éloigner remet le compte à zéro) : la région devient une destination de
saut, et 3 pillards agressifs arrivent à 620 u, du côté d'Origine.

**Les Carrières** (−2 650, 5 500), Champ de débris, niveaux 7 à 12 : un anneau de 34 gros astéroïdes (75 à 140 u de
rayon) entre 950 et 1 800 u du centre, ouvert du côté d'Origine, où se tient le relais. Au centre, le **Comptoir des
Carrières**, station qui ne s'ouvre qu'une fois le relais rallumé, achète le minerai 25 % au-dessus du cours. Dix
**filons**, reconnaissables à leurs cristaux dorés, donnent trois fois le minerai d'un rocher et se rechargent en
10 min. Le laser fait du **bruit** : 0,55 par filon, 0,2 par rocher de la région, qui s'efface en 90 s. À 0,5, un
message prévient ; à 1, trois pillards (quatre dès le niveau 12) surgissent à 620 u.

**Le Cimetière de la Flotte** (−9 000, −8 600), Nébuleuse Cendre, niveaux 13 à 19, 3 000 u de rayon : sept croiseurs
coloniaux d'environ 1 070 u, brisés en deux, solides, avec un passage d'environ 230 u entre les moitiés. Chaque moitié
a une **soute** (feu vert) à vider en 6 s : 2,5 fois la ferraille d'une épave et 4 pièces. Onze tourelles veillent
encore, et 70 débris ordinaires dérivent autour.

**Épave de la semaine** : chaque semaine (du lundi au dimanche, heure locale), un croiseur différent cache quelque
chose, marqué en or sur la carte et dans l'espace une fois le relais rallumé. Vider l'une de ses soutes réveille
3 chasseurs furtifs et rapporte, une fois par semaine, 4 insignes, 60 crédits par niveau de la zone, des pièces
(6 plus une tous les 3 niveaux) et une chance sur cinq d'un plan Mk V (dès le niveau 20).

**Les Fiefs de la Rouille** (−20 600, −1 200), Frontière, niveaux 20 à 25, 4 200 u de rayon, relais en (−16 500, −3 300) :
quatre postes, chacun autour de son repère, dans une ceinture d'épaves.

| Poste | Position | Niveau | Garnison | Chef |
|---|---|---|---|---|
| L'Écluse | (−18 300, −500) | 20 | 2 tourelles, 3 pillards | « Vieux Varan », pillard |
| Grand-Clou | (−20 800, 1 300) | 22 | 3 tourelles, 2 pillards, 1 chasseur furtif | « La Soudure », chasseur furtif |
| La Scorie | (−21 200, −3 800) | 23 | 3 tourelles, 2 pillards, 1 chasseur furtif | « Grande-Gueule », frégate |
| Brise-Lame | (−23 500, −1 100) | 25 | 4 tourelles, 2 pillards, 2 chasseurs furtifs | « Mère Cendrier », frégate |

- **Prise** : la garnison se lève à 1 500 u et se relève entière si on s'éloigne à plus de 1 950 u avant la fin. Le chef
  est un élite nommé à la coque renforcée (×4 pour les petits, ×2,2 pour les frégates) ; il ne lâche rien lui-même.
  Garnison abattue, rester 6 s à moins de 330 u prend le poste : 1 insigne, 60 crédits par niveau de la zone, et les
  chances de plan d'un élite nommé.
- **Tenu** : le poste est un quai et une destination de saut, avec zone sûre (1 100 u) et canons (460 u). Aucune
  livraison n'y mène. Il verse un **tribut** de 8 crédits par heure et par niveau du pilote, moitié plus si les quatre
  sont tenus, en temps réel, jusqu'à 8 h ; il s'encaisse au quai de n'importe quel poste tenu.
- **Assaut** : après 20 min de vol sans assaut (hors station, hors boss), un poste tenu est menacé. Le pilote a 4 min pour
  arriver à moins de 900 u ; deux vagues suivent (3 pillards et 1 chasseur furtif, puis 1 frégate, 2 pillards et 1 chasseur furtif).
  Pendant l'assaut, le quai est fermé et les canons se taisent. Repoussé : 2 insignes et 50 crédits par niveau de la zone.
  Délai écoulé : le poste est perdu, à reprendre ; s'il était le port d'attache, celui-ci revient à une cité connue, sinon
  à Origine. Rien ne se perd jeu fermé ni à quai.

**L'Orage** (−7 600, 20 000), Frontière, niveaux 19 à 27, 4 200 u de rayon, relais au bord en (−6 002, 15 792) :

- Le **bouclier ne se recharge plus**, sauf à moins de 240 u d'un des dix **paratonnerres**.
- La **foudre** tombe par salves de trois, toutes les 3 à 4 s au bord, 2 à 3 s au cœur : la première là où le vaisseau
  sera s'il garde son cap, les autres autour. Un cercle rouge de 120 u l'annonce 1,3 s avant. Elle inflige 4 fois la puissance des ennemis du lieu
  (environ 55 points au niveau 19, 110 au niveau 25) et enlève 30 % de leur coque aux ennemis qu'elle touche. Un paratonnerre
  l'attire et la rend inoffensive.
- **Reliques** : trois des six emplacements, tirés chaque jour, hors de portée des paratonnerres. Rester 7 s à moins de 140 u
  en décode une ; s'écarter pour esquiver met le décodage en pause, s'éloigner à plus de 280 u l'annule. Chacune donne 2 insignes,
  40 crédits par niveau, 4 pièces et une tous les 10 niveaux, 12 % d'un niveau d'XP et les chances de plan d'une relique.

### Carte

**Carte du système** : vue de dessus des zones, des nuages d'épaves, des stations, des points de saut connus, du
repaire de la Reine (une fois la mission 2.6 atteinte), de l'objectif de quête et du vaisseau. À partir du grade
Commandant, elle s'élargit à la Nébuleuse Cendre : nuages de cendre, balises (allumées ou non), Forge une fois
localisée. Une fois Varek abattu, elle s'élargit à la Frontière : Citadelle, relais de la ligne (tenus ou non),
champs de mines, mouillage du Hurlant après la mission 4.6. Une fois le Hurlant abattu, elle s'élargit à l'Abysse :
Phare, failles (sondées ou non), fragments restants, Puits. Une fois le Veilleur abattu, elle montre le Miroir et ses
sentinelles (rallumées ou non). La minicarte suit la même échelle. Elle suspend le vol et
permet de lancer un saut quantique vers une destination connue, à plus de 500 u. Elle s'ouvre centrée sur le vaisseau,
à une échelle lisible ; on la déplace au doigt ou à la souris et on zoome au pincement, à la molette ou aux boutons
+ et −, jusqu'à 700 u de rayon visible. Les boutons « Vaisseau » et « Système » recentrent sur le vaisseau ou montrent
tout le système.

Le contenu est généré à partir d'une graine fixe : astéroïdes, épaves et balises restent aux mêmes endroits d'une
partie à l'autre ; les ennemis réapparaissent par vagues autour de points de spawn.

## Personnage et vaisseau : les stats

Deux couches de progression :

- **Le pilote** gagne de l'XP et des niveaux. Chaque niveau renforce la coque (+12) et le bouclier (+6), augmente les
  dégâts de 10 % et répare entièrement le vaisseau. Un niveau demande 40 × niveau^1,5 XP ; à partir du 31e, 8 % de
  plus par niveau, cumulés, pour que les grappes d'ennemis de la fin du jeu ne donnent pas un niveau par minute. Les
  compétences s'apprennent à part, en temps réel (jalon 2, voir [Compétences en temps
  réel](#compétences-en-temps-réel-eve-online)).
- **Le pilote** porte un **grade**, gagné en montant de niveau (voir ci-dessous) : c'est lui qui ouvre vaisseaux,
  zones et services.
- **Le vaisseau** a une classe, des stats de base et des emplacements d'équipement.

| Stat | Effet |
|---|---|
| Coque | points de vie ; à 0, destruction |
| Bouclier | absorbe avant la coque, se régénère (16 points/s) après 2,5 s sans dégât |
| Énergie | alimente armes secondaires et modules |
| Vitesse, maniabilité | poussée maximale, vitesse de rotation |
| Dégâts, cadence, portée | par arme |
| Critique | chance et multiplicateur |
| Soute | quantité de ressources transportables |

**Équipement jouable** (depuis la version 0.3) : l'équipementier de la cité Lumen améliore quatre emplacements,
de Mk I (d'origine) à Mk IV. L'équipement suit le pilote d'un vaisseau à l'autre.

| Emplacement | Effet par niveau | Mk II | Mk III | Mk IV |
|---|---|---|---|---|
| Canons | +12 % de dégâts | 800 crédits | 2 400 crédits, Capitaine | 6 000 crédits, Commandant |
| Bouclier | +15 % de capacité et de recharge | idem | idem | idem |
| Propulseurs | +6 % de vitesse, +10 % de poussée et de virage | idem | idem | idem |
| Blindage | +12 % de coque | idem | idem | idem |

Un **Mk V** (version 0.9) se fabrique à l'Atelier, sur plan, par-dessus le Mk IV (voir Industrie).

Les stats d'un vaisseau valent : base du pilote (niveau) × multiplicateurs de la classe × bonus d'équipement.

**Équipement, vision** : armes, bouclier, moteur, réacteur, modules. Chaque objet a un niveau et une rareté
(commun, peu commun, rare, épique, légendaire), avec 0 à 3 affixes tirés au sort (« +12 % cadence »,
« bouclier +40 »). Pas encore jouable.

## Grades

Dix grades, de Cadet à Amiral. Atteindre le niveau requis promeut le pilote : bannière « Promotion » en vol, galons
mis à jour dans le HUD. Chaque grade débloque quelque chose de concret ; un vaisseau demande en plus des insignes,
gagnés en mission. La bannière et le panneau du hangar (« Prochain : … ») lisent ce qu'ouvre un grade dans les tables
du contenu (`gradeUnlocks`, `src/data/unlocks.ts`) : vaisseaux, zones, paliers d'équipement, laser minier,
consommables, sondes, plans, drones d'escorte, livrée. Un test exige que chaque grade ouvre quelque chose et que chaque
seuil de niveau de ce contenu tombe sur le niveau d'un grade.

| Grade | Niveau | Galons | Débloque |
|---|---|---|---|
| Cadet | 1 | 1 chevron d'argent | Moucheron, Ceinture d'Origine, équipement Mk II |
| Enseigne | 3 | 2 chevrons d'argent | laser minier, Atelier, nanites de réparation |
| Lieutenant | 5 | 3 chevrons d'argent | Faucon, Champ de débris, sondes d'exploration |
| Capitaine | 8 | 2 galons d'or | équipement Mk III, cellule de bouclier |
| Commandant | 12 | 3 galons d'or | Bastion, Nébuleuse Cendre, équipement Mk IV, Boutique |
| Capitaine de frégate | 16 | 4 galons d'or | surcharge de canons, drone d'escorte |
| Capitaine de vaisseau | 20 | 5 galons d'or | Héron, charge IEM, plans Mk V |
| Commodore | 25 | 1 étoile | second drone d'escorte |
| Contre-amiral | 30 | 2 étoiles | Léviathan |
| Amiral | 40 | 3 étoiles et lauriers | Éclipse, livrée dorée |

La Frontière et L'Abysse s'ouvrent avec la quête (Varek, puis le Hurlant abattus), pas avec un grade.

**Drones d'escorte.** Dès Capitaine de frégate, un drone, un orbe cerclé d'un halo qui tourne sur lui-même, tourne autour du vaisseau (20 u au-delà de sa coque, un tour
en 5 s) et tire sur la cible du pilote quand elle est à moins de 340 u de lui : un trait toutes les 0,8 s, qui ajoute
12 % des dégâts par seconde du vaisseau, surcharge comprise. Un second drone le rejoint au grade de Commodore, à
l'opposé. Ils prennent la cible du pilote sans en choisir d'autre, ne peuvent pas être touchés et ne coûtent rien ;
ils suivent le vaisseau pendant le saut et disparaissent au quai. Réglages : `ESCORT`, `src/data/tuning.ts`.

**Livrée dorée.** Au grade d'Amiral, les vaisseaux du pilote et ses drones prennent une livrée or : liserés, lumières
et verrière dorés, éclairs de tir dorés.

Le grade ne se perd jamais. Le niveau continue de monter entre deux grades (points de compétence, coque, bouclier).

## Vaisseaux

| Classe | Nom | Rôle | Emplacements | Déblocage |
|---|---|---|---|---|
| Intercepteur léger | Moucheron | rapide, fragile, railguns d'aile | 2 armes, 1 module | départ (Cadet) |
| Chasseur lourd | Faucon | dégâts à courte portée, missiles | 3 armes, 1 module | Lieutenant + 10 insignes |
| Canonnière | Bastion | coque lourde, canons de flanc, tourelles | 3 armes, 2 modules | Commandant + 30 insignes |
| Croiseur d'escorte | Héron | trois tourelles, longue portée, gros boost | 3 tourelles | Capitaine de vaisseau + 60 insignes |
| Cuirassé | Léviathan | quatre tourelles, coque de forteresse, lent | 4 tourelles | Contre-amiral + 80 insignes |
| Frégate de l'Amirauté | Éclipse | trois canons lourds, bouclier immense, agile | 3 tourelles | Amiral + 150 insignes |

Un vaisseau plus grand n'est pas seulement plus fort : il est plus gros (plus facile à toucher), plus lent à virer,
et change la façon de jouer.

Jouables depuis la version 0.3, au chantier naval de la cité Lumen (et de la Citadelle, chapitre 4) : un vaisseau acheté reste au hangar, et on
change de vaisseau à quai (« Piloter »), coque remise à la même proportion et bouclier plein. Le prix se paie en
insignes et en crédits, au grade requis.

| Vaisseau | Prix | Coque | Bouclier | Dégâts par tir | Armement | Vitesse | Radar | Rayon touché |
|---|---|---|---|---|---|---|---|---|
| Moucheron | départ | ×1 | ×1 | ×1 | 1 tourelle, tir alterné toutes les 0,3 s | 160 u/s | 340 u | 16 u |
| Faucon | Lieutenant, 10 insignes, 2 500 crédits | ×1,4 | ×1,2 | ×0,85 | 1 tourelle double, 2 traits toutes les 0,3 s | 152 u/s | 320 u | 19 u |
| Bastion | Commandant, 30 insignes, 8 000 crédits | ×2,2 | ×1,6 | ×1 | 2 tourelles, toutes les 0,34 s | 128 u/s | 380 u | 24 u |
| Héron | Capitaine de vaisseau, 60 insignes, 22 000 crédits | ×2,7 | ×2,3 | ×1,05 | 3 tourelles, toutes les 0,32 s | 150 u/s | 430 u | 26 u |
| Léviathan | Contre-amiral, 80 insignes, 45 000 crédits | ×3,5 | ×2,9 | ×1,1 | 4 tourelles, toutes les 0,36 s | 120 u/s | 470 u | 32 u |
| Éclipse | Amiral, 150 insignes, 90 000 crédits | ×3,1 | ×3,8 | ×1,35 | 3 tourelles, toutes les 0,32 s | 150 u/s | 460 u | 29 u |

Le Faucon vire un peu moins vite que le Moucheron (1,65 contre 1,8 rad/s), le Bastion nettement moins (1,2), le
Héron entre les deux (1,4), l'Éclipse presque autant (1,35), le Léviathan le plus lentement (0,95). Le Héron et l'Éclipse ont 3,2 s de boost, le Bastion et le
Léviathan 2,4 s.

## Ennemis

| Archétype | Comportement |
|---|---|
| Drone | fonce sur le joueur, explose au contact |
| Pillard | garde ses distances, tire en rafale |
| Tourelle | statique, tête qui pivote, double tir à 440 u ; garde une coque géante, revient 4 min après sa destruction |
| Essaim | meute de 4 à 5 petits drones qui tournent autour d'un point puis plongent à tour de rôle sur le joueur (5 dégâts au contact) ; 35 % des apparitions dans le Champ de débris |
| Nid | statique, pond un essaim toutes les 3,2 s jusqu'à 5 ; revient 5 min après sa destruction |
| Chasseur furtif | occulté (une ondulation à peine visible, absent du radar et de la minicarte, impossible à verrouiller) ; s'approche en tournant, se dévoile à 150 u, ralentit et tire une rafale de 3 traits rapides, puis se cache de nouveau 1,2 s après avoir décroché, s'il est à plus de 110 u ; Nébuleuse Cendre |
| Frégate de la Rouille | lente, garde le flanc tourné vers le joueur à 290 u, tire des éventails de 5 traits (7 si élite), lance un drone d'escorte toutes les 8 s, 3 au plus ; Nébuleuse Cendre |
| Pylône | statique, garde le bouclier de la Forge, tire des paires d'orbes lents à 480 u ; revient 5 min après sa destruction, jusqu'à la fin de la mission 3.5 |
| Lancier | chasseur de l'Escadre noire, en escadrille de 3 ou 4 : passes de mitraillage à 230 u/s à travers le joueur, paires de traits rapides ; réveiller l'un réveille l'escadrille ; Frontière |
| Bombardier | lent et blindé (coque ×4,8 d'un lancier), reste à 270 u et lance toutes les 5,5 s une torpille à tête chercheuse (135 u/s, quatre fois les dégâts d'un trait), qu'on peut esquiver en virant ou abattre ; escorté de 2 lanciers ; Frontière |
| Brouilleur | fuit le joueur à 460 u ; son champ réduit le radar à 70 % ; toutes les 4,5 s, une impulsion à 520 u vide la moitié de la jauge de boost ; Frontière |
| Mine | statique, invisible au-delà de 260 u ; s'arme à 90 u et explose 0,7 s plus tard (150 u de rayon) ; revient 3 min après sa destruction ; champs de mines de la Frontière |
| Éclat | cristal de l'Abysse, en grappe : tourne à 230 u du joueur et tire des paires de traits ; brisé, il se fend en 2 éclats plus petits (35 % de la coque, plus rapides, un seul trait), qui rapportent 40 % de l'XP et de la ferraille |
| Spectre | à demi transparent ; dérive à distance, puis toutes les 3,4 s environ se téléporte à 170–250 u du joueur et tire une rafale de 3 traits rapides après 0,45 s ; Abysse |
| Sentinelle | statique, garde le voile du Puits ; une fois réveillée, ses deux rayons opposés de 520 u s'allument en 1,5 s et balaient le cercle (0,5 rad/s) ; un anneau de 10 traits toutes les 4,5 s ; revient 5 min après sa destruction, jusqu'à la fin de la mission 5.5 |
| Reflet | copie du vaisseau que pilote le joueur au moment où il apparaît, mêmes canons, même taille ; tourne lentement à 240 u et tire une salve toutes les 1,9 s ; Miroir |
| Prisme | statique ; sa face (66° de part et d'autre) renvoie les tirs comme un miroir, son dos est nu ; il pivote vers le joueur à 0,28 rad/s, moins vite qu'un vaisseau qui lui tourne autour ; trois traits lents toutes les 3,2 s ; revient 5 min après sa destruction, jusqu'à la fin de la mission 6.3 |
| Élite | ennemi normal avec 1 affixe, 2 à partir du niveau 6 une fois sur deux, meilleur butin ; certains portent un nom (voir « Contrats, incidents, élites nommés et boss errants ») |
| Boss de zone | phases, motifs de tir, apparition sur balise |

Affixes des élites : **blindé** (dégâts subis −40 %), **rapide** (vitesse +35 %, délai de tir −25 %),
**régénérant** (5 % de la coque par seconde après 2 s sans dégâts). Leur nom s'affiche au-dessus de l'ennemi.

**Rythme détente** : peu d'ennemis à la fois (3 dans la Ceinture d'Origine, 2 de plus par zone), et ils restent
passifs, à dériver, tant que le joueur n'entre pas dans leur rayon de détection (environ 300 u, soit à peu près le
bord de l'écran au zoom par défaut) ; un « ! » signale qu'ils l'ont repéré. Les pillards restent à 180 u et tirent à
moins de 300 u, pour que le combat se déroule à l'écran. Tirs ennemis lents et esquivables, cadence basse, bouclier qui se régénère vite. Le joueur
choisit ses combats ; la difficulté vient de la zone où il s'aventure, pas de la pression constante.

Niveau d'un ennemi = niveau minimal de la zone + part de la distance parcourue dans l'anneau. Butin et XP suivent.
La coque des ennemis gagne 18 % par niveau, cumulés. Leurs dégâts, ceux des failles et de la foudre gagnent aussi 18 %
par niveau jusqu'au niveau 12, puis 12 % : la coque du pilote grandit d'un montant fixe par niveau et ne suivrait pas.
Au-delà du niveau 36, où l'équipement est au complet, la coque des ennemis ne gagne plus que 10 % par niveau, comme les
dégâts du pilote, et leurs dégâts 3 %.
Réglages : `foeScale` et `foeDamage`, `src/data/tuning.ts`.

## Missions

**Journalières** (version 0.7) : trois par jour, renouvelées à minuit, heure locale. Tirées, sans doublon, avec
une graine dérivée du jour et selon le niveau du pilote au premier tirage du jour : les mêmes toute la journée. Elles
comptent où que soit le pilote, sans avoir à les accepter, et paient dès qu'elles sont remplies. Elles se lisent dans
l'onglet « Contrats » de toute station.

| Journalière | Objectif | Accessible |
|---|---|---|
| Chasse | abattre 20 à 30 ennemis (mines exceptées) | dès le niveau 1 |
| Élites | abattre 2 à 4 élites | niveau 4 |
| Élite nommé | abattre un élite nommé | niveau 6 |
| Récupération | vider 4 à 6 épaves au rayon | rayon installé |
| Incidents | mener à bien 2 incidents en vol | niveau 3 |
| Contrats | remplir 2 ou 3 contrats | dès le niveau 1 |
| Voyage | parcourir 15 000 u plus 400 par niveau, au moteur (les sauts ne comptent pas) | dès le niveau 1 |
| Ferraille | ramasser 60 ferrailles plus 12 par niveau | dès le niveau 1 |
| Exploration | décoder 2 sites cachés | niveau 5 |
| Minage | extraire 30 à 40 unités de minerai, plus une demie par niveau | niveau 3 |
| Fabrication | lancer une fabrication à l'Atelier | niveau 3 |

Chacune rapporte 2 **insignes**, 25 crédits par niveau et 8 % de l'XP du niveau suivant. Les trois remplies dans la
journée ajoutent un bonus d'insignes égal à la série de jours d'affilée (1 le premier jour, 7 au plus) ; un jour
sans les trois remet la série à zéro.

**Hebdomadaire** : un boss de zone à vaincre, gros lot d'insignes. Pas encore jouable ; les boss errants (ci-dessous)
tiennent ce rôle pour l'instant.

## Contrats, incidents, élites nommés et boss errants

Contenu répétable, jouable dès le début et après la fin de la quête (version 0.6). Les récompenses suivent le niveau
du pilote : l'XP en part de l'XP du niveau suivant, les crédits par niveau.

**Contrats** : chaque station a un tableau de trois offres, onglet « Contrats » de l'écran de station. Les offres
viennent de la station et d'une graine du tableau : elles restent les mêmes jusqu'à ce qu'un contrat soit accepté,
rempli ou abandonné, ou qu'on paie de nouvelles offres (15 crédits par niveau) ; alors tous les tableaux changent.
Un contrat à la fois ; il se remplit où que soit le pilote et paie dès qu'il est rempli, sans retour en station. Un
tableau tire des genres différents ; les primes complètent s'il en manque.

| Contrat | Objectif | XP | Crédits | Autre |
|---|---|---|---|---|
| Prime | abattre N ennemis d'un type de la zone (6 à 10 drones, 2 à 3 frégates…) | 14 % | 30 par niveau | — |
| Prime nommée | abattre un élite nommé dans son repaire, marqué sur la carte | 22 % | 55 par niveau | 1 insigne, 3 pièces et plus |
| Récupération | vider 3 à 5 épaves au rayon dans une zone d'épaves (rayon installé) | 12 % | 35 par niveau | 2 pièces et plus |
| Livraison | s'amarrer à une autre station connue, à 1 500 u au moins | 10 % | 20 par niveau, plus 0,25 par unité de distance | — |
| Relevé | passer à moins de 150 u de 3 points, dans l'ordre | 12 % | 30 par niveau | 1 pièce et plus |

Zone d'un contrat : celle du niveau du pilote (la précédente trois fois sur dix), jamais plus près que la zone de la
station ni plus loin que la limite de vol. Les repaires et les points de relevé sont tirés hors des zones sûres, dans
un secteur de la zone : n'importe où autour de l'anneau pour les quatre premières zones, du côté de la station pour
l'Abysse, dont l'ouest n'a pas encore de point de saut. Primes nommées et relevés paient en plus
0,04 crédit par unité de distance. Les récupérations de la Nébuleuse Cendre mènent au Cimetière de la Flotte. Le HUD suit le contrat sous la quête (violet), avec un repère vers la cible.

**Élites nommés** : 12 % des élites itinérants (essaims exceptés) portent un nom tiré de leur zone (« Grinche »,
« Kessa la Rouge », « Fêlure »…). Un élite nommé a deux affixes et 1,8 fois la coque d'un élite. À sa mort, en plus
du butin d'élite : 30 crédits par niveau, des pièces (2 plus une tous les 5 niveaux), et un insigne une fois sur trois
environ. La cible d'une prime nommée apparaît, niveau de la zone + 1, quand le pilote passe à moins de 900 u de son
repaire ; s'il s'éloigne, elle y retourne.

**Incidents en vol** : toutes les 150 s de vol hors zone sûre (sans saut ni boss en cours), trois chances sur quatre
qu'il se passe quelque chose, à 650–900 u du vaisseau. Un seul à la fois ; la mort ou l'amarrage y met fin, et
s'éloigner de plus de 1 800 u l'abandonne. Les assaillants sont des ennemis légers de la zone (ni essaims, ni
frégates, ni bombardiers), et ne disparaissent pas tant que l'incident dure. Le HUD l'affiche en orange avec son
compte à rebours.

| Incident | Part | Déroulé | Récompense |
|---|---|---|---|
| Signal de détresse | 45 % | un cargo attaqué par 3 à 5 assaillants, qui se tournent vers le pilote quand il arrive à moins de 700 u ; 100 s pour tous les abattre | 40 crédits par niveau, 2 pièces et plus |
| Cache d'épave | 35 % | passer à moins de 60 u de la cache en 120 s ; une fois sur trois, elle est piégée : 3 assaillants surgissent et c'est une embuscade | 25 crédits par niveau, ferraille et pièces |
| Embuscade | 20 % | 4 ennemis surgissent à 320 u, dont 2 élites, un nommé une fois sur quatre ; 90 s pour les abattre | 50 crédits par niveau |

Semer une embuscade (2 700 u) ou laisser filer le temps y met fin sans récompense.

**Boss errants** (version 0.7) : une fois le chapitre d'une zone terminé, son boss errant y rôde. Toutes les 240 s de
vol dans la zone, hors zone sûre, sans boss en vue, une chance sur deux qu'il apparaisse à 750–1 000 u, annoncé par
un message et un repère rouge (écran, minicarte, carte). C'est un élite nommé à trois affixes, 1,6 fois plus grand,
six fois la coque d'un élite, trois niveaux au-dessus de la zone, escorté de 3 élites légers. Il a sa barre de boss.
Il ne disparaît qu'à plus de 3 200 u ; abandonné, il reviendra à un autre tirage. À sa mort : des insignes, 120
crédits par niveau et des pièces (8 plus une tous les 4 niveaux).

| Zone | Boss errant | Type | Insignes |
|---|---|---|---|
| Ceinture d'Origine | « Le Rôdeur » | pillard | 2 |
| Champ de débris | « Croc-de-Fer » | pillard | 3 |
| Nébuleuse Cendre | « La Veuve de Cendre » | chasseur furtif | 3 |
| Frontière | « Le Margrave » | lancier | 4 |
| L'Abysse | « L'Écho noir » | spectre | 5 |

## Quête principale

Il y a vingt ans, la Chute a pulvérisé l'anneau colonial : une pluie de débris venue de l'Abysse. La station
Origine est le dernier poste tenu. Cadet tout juste breveté, le joueur reprend l'espace anneau par anneau et cherche
ce qui est tombé. Les pillards de la Rouille ont fait leur nid dans les ruines.

Six chapitres jouables : un par zone, puis le Miroir, à l'ouest de l'Abysse. Les missions s'enchaînent dans l'ordre, ne se rejouent pas, et chacune demande un
**niveau minimal** : tant qu'il n'est pas atteint, elle reste verrouillée (« niveau N requis » dans le suivi de
quête), et les missions journalières ou le vol libre apportent l'XP qui manque. Les récompenses de quête ne suffisent
pas à elles seules pour atteindre le niveau suivant. La dernière mission d'un chapitre mène à la zone suivante, dont
l'accès demande aussi le grade correspondant.

| Chapitre | Zone | Niveaux | Missions | Boss |
|---|---|---|---|---|
| 1. Le cadet | Ceinture d'Origine | 1 à 5 | 5 | « Croc », pillard de la Rouille |
| 2. Les épaves de la Chute | Champ de débris | 5 à 11 | 6 | la Reine de l'essaim |
| 3. Dans la cendre | Nébuleuse Cendre | 11 à 18 | 6 | Varek, chef de la Rouille |
| 4. La ligne | Frontière | 18 à 26 | 7 | le croiseur « Hurlant » |
| 5. Ce qui est tombé | L'Abysse | 26 à 34 | 7 | le Veilleur |
| 6. Le Miroir | L'Abysse, à l'ouest | 34 à 42 | 7 | l'Autre |
| 7. Ce qui dort dessous (prévu) | tout le système | 42 à 50 | 7 | le Dormeur |

Chapitre 1, jouable dans la version 0.1 :

| Mission | Niveau | Objectif | Récompense |
|---|---|---|---|
| 1.1 Premier vol | 1 | détruire 3 drones | 40 XP, 60 crédits |
| 1.2 Ferraille et poussière | 2 | récupérer 15 ferrailles | 60 XP, 80 crédits |
| 1.3 Le signal coupé | 3 | rejoindre le relais Sigma | 100 XP, 120 crédits, 1 insigne |
| 1.4 La Rouille | 4 | abattre le pillard « Croc », qui apparaît près du relais | 160 XP, 200 crédits, 2 insignes |
| 1.5 Le passage | 5 (Lieutenant) | atteindre le Champ de débris | 250 XP, 300 crédits, 3 insignes |

Chapitre 2, jouable depuis le 2026-12-25 :

| Mission | Niveau | Objectif | Récompense |
|---|---|---|---|
| 2.1 Le cimetière | 5 | s'amarrer à l'avant-poste Kappa, qui installe le rayon de récupération | 300 XP, 300 crédits, 2 insignes |
| 2.2 Récupérateurs | 6 | vider 4 épaves au rayon | 400 XP, 350 crédits, 2 insignes |
| 2.3 Tourelles mortes | 7 | détruire 3 tourelles | 500 XP, 400 crédits, 3 insignes |
| 2.4 La boîte noire | 8 | récupérer la boîte noire du « Vigilant » | 650 XP, 500 crédits, 3 insignes |
| 2.5 Le nid | 9 | détruire 2 nids de l'essaim | 800 XP, 600 crédits, 4 insignes |
| 2.6 La Reine | 11 | abattre la Reine de l'essaim, qui sort de son repaire à 1 300 u | 1 200 XP, 1 000 crédits, 6 insignes |

La Reine a trois phases. Elle tire en éventail de cinq traits ; sous 60 % de sa coque, elle appelle une couvée de
trois essaims toutes les 7 s ; sous 30 %, elle lâche un anneau de quatorze traits toutes les 3,8 s. Elle ne s'éloigne
pas à plus de 1 000 u de son repaire. Une barre de vie en haut de l'écran la suit.

Chapitre 3, jouable dans la version 0.3 :

| Mission | Niveau | Objectif | Récompense |
|---|---|---|---|
| 3.1 Le voile | 11 | s'amarrer à la cité Lumen | 1 500 XP, 1 200 crédits, 4 insignes |
| 3.2 Échos | 12 | abattre 4 chasseurs furtifs | 1 700 XP, 1 300 crédits, 4 insignes |
| 3.3 Le convoi | 13 | détruire 2 frégates de la Rouille | 1 900 XP, 1 500 crédits, 5 insignes |
| 3.4 Les balises | 14 | rallumer les 3 balises du réseau Lumen, dans l'ordre (passer à moins de 160 u) | 2 200 XP, 1 700 crédits, 5 insignes ; la Forge devient une destination de saut |
| 3.5 La Forge | 16 | détruire les 3 pylônes du bouclier de la Forge | 2 500 XP, 2 000 crédits, 6 insignes |
| 3.6 Varek | 17 | abattre Varek, qui sort de la Forge à 1 300 u | 3 000 XP, 3 000 crédits, 8 insignes |

À partir de la deuxième balise, le signal attire des chasseurs furtifs : deux à la deuxième, trois à la troisième,
qui surgissent à 480 u, déjà lancés sur le joueur.

Varek, sur le « Brasier », a trois phases. Il tire en éventail de sept traits quand il n'est pas occulté, et ne
s'éloigne pas à plus de 1 100 u de la Forge. Phase 1 : un obus lent et lourd (triple dégâts) toutes les 5 s.
Sous 60 % de sa coque : il s'occulte 3,5 s en appelant jusqu'à trois chasseurs furtifs, puis réapparaît dans un
anneau de seize traits. Sous 30 % : il tire des spirales de deux traits toutes les 0,1 s pendant 2,6 s, avec 1,8 s de
répit. Pendant un combat de boss (boss engagé à moins de 900 u), la caméra recule et se centre entre le joueur et le
boss.

Chapitre 4, jouable dans la version 0.4 :

| Mission | Niveau | Objectif | Récompense |
|---|---|---|---|
| 4.1 La Citadelle | 18 | s'amarrer à la Citadelle, sur la Frontière | 3 200 XP, 2 500 crédits, 6 insignes |
| 4.2 Champ de mines | 19 | détruire 6 mines | 3 400 XP, 2 600 crédits, 6 insignes |
| 4.3 Escadrilles | 20 | abattre 8 lanciers | 3 800 XP, 2 800 crédits, 7 insignes |
| 4.4 Silence radio | 21 | détruire 3 brouilleurs | 4 200 XP, 3 000 crédits, 7 insignes |
| 4.5 Tenir la ligne | 22 | tenir les 3 relais de la ligne, dans l'ordre, 25 s chacun | 4 800 XP, 3 400 crédits, 8 insignes |
| 4.6 Les bombardiers | 23 | abattre 4 bombardiers | 5 200 XP, 3 800 crédits, 8 insignes |
| 4.7 Le Hurlant | 25 | abattre le croiseur « Hurlant », qui lève l'ancre à 1 400 u | 6 500 XP, 6 000 crédits, 12 insignes |

**Tenir un relais** (mission 4.5) : rester dans le cercle de 320 u du relais. Le compteur avance tant qu'on est dans
le cercle, se suspend dehors et repart de zéro après une mort. À l'arrivée, une escadrille de 3 lanciers (4 au
deuxième relais, 5 au troisième) attaque ; à 12 s, un bombardier et 2 lanciers ; au troisième relais, un brouilleur
en plus. Le HUD montre une barre « Relais N de la ligne · x / 25 s » ; un relais tenu s'allume.

Le Hurlant a trois phases. Il présente le flanc au joueur à 340 u et tire des bordées de douze traits (six par
flanc) toutes les 3 s, et ne s'éloigne pas à plus de 1 300 u de son mouillage. Phase 1 : une torpille toutes les 6 s.
Sous 65 % de sa coque : il lève ses boucliers (dégâts subis ×0,2) tant qu'un de ses deux brouilleurs vit, lance deux
lanciers, et rappelle deux brouilleurs 20 s après la chute des derniers ; la barre de boss affiche « boucliers ».
Sous 30 % : il fonce sur le joueur (230 u/s, quatre fois les dégâts d'un trait au contact), avec des bordées
toutes les 2,4 s.

Chapitre 5, jouable dans la version 0.5 :

| Mission | Niveau | Objectif | Récompense |
|---|---|---|---|
| 5.1 Le Phare | 26 | s'amarrer au Phare, au bord de l'Abysse | 7 000 XP, 6 500 crédits, 10 insignes |
| 5.2 Éclats | 27 | briser 12 éclats (les plus petits comptent) | 7 600 XP, 7 000 crédits, 10 insignes |
| 5.3 Les failles | 28 | sonder les 3 failles, dans l'ordre : 8 s à moins de 300 u du cœur | 8 400 XP, 7 500 crédits, 11 insignes |
| 5.4 Spectres | 29 | abattre 5 spectres | 9 200 XP, 8 000 crédits, 11 insignes |
| 5.5 Les sentinelles | 30 | détruire les 3 sentinelles du Puits | 10 000 XP, 8 500 crédits, 12 insignes |
| 5.6 Ce qui reste | 31 | récupérer les 3 fragments, dans l'ordre (passer à moins de 80 u) | 11 000 XP, 9 000 crédits, 12 insignes |
| 5.7 Le Veilleur | 33 | abattre le Veilleur, qui s'éveille à 1 500 u du Puits | 14 000 XP, 15 000 crédits, 25 insignes |

**Sonder une faille** (mission 5.3) : le compteur avance tant qu'on reste à moins de 300 u du cœur, contre
l'attraction, et se suspend dehors ; à l'arrivée, 2 spectres sortent de la faille (3 à la deuxième, 4 à la
troisième). Le HUD montre une barre « Sonde de la faille N · x / 8 s » ; une faille sondée garde un feu doré.
**Fragments** (mission 5.6) : chaque fragment récupéré fait surgir 2 spectres (puis 3, puis 4), et 2 éclats à partir
du deuxième.

Le Veilleur, l'œil de cristal au fond du Puits, a trois phases ; il dérive sur un cercle de 180 u autour du Puits et
ses rayons de 720 u brûlent ce qu'ils touchent. Phase 1 : deux rayons, un anneau de 12 traits toutes les 4 s. Sous
60 % de sa coque : trois rayons plus rapides, il attire le vaisseau vers lui (jusqu'à 75 u/s² à moins de 1 200 u),
un anneau de 14 traits toutes les 5 s, et il appelle 2 éclats toutes les 10 s (4 au plus). Sous 25 % : quatre
rayons, des spirales de traits, et une téléportation toutes les 5 s à 420 u du joueur, sans quitter le Puits
(900 u). Sa chute réveille le Miroir : le Phare capte son propre
appel, venu de l'ouest.

**Le Veilleur était un gardien.** Ce qui est tombé il y a vingt ans n'est pas une arme : le Veilleur tenait autre chose
endormi, et les débris de la Chute fuyaient le centre. L'abattre était une erreur, que les chapitres 6 et 7 racontent.

Chapitre 6, « Le Miroir » :

| Mission | Niveau | Objectif | Récompense |
|---|---|---|---|
| 6.1 Le second feu | 34 | s'amarrer à l'Envers, la cité vide | 14 000 XP, 12 000 crédits, 12 insignes |
| 6.2 Reflets | 35 | abattre 6 reflets de son propre vaisseau, autour de la cité | 15 000 XP, 12 500 crédits, 12 insignes |
| 6.3 Les prismes | 36 | briser les 4 prismes qui barrent les accès de la cité, à revers | 16 500 XP, 13 000 crédits, 13 insignes |
| 6.4 Le Vigilant, intact | 37 | copier le journal du croiseur, à quai au nord : 10 s à moins de 260 u | 18 000 XP, 14 000 crédits, 13 insignes |
| 6.5 Tenir l'Envers | 38 | repousser 3 vagues autour de l'Envers | 20 000 XP, 15 000 crédits, 14 insignes |
| 6.6 Qui garde les sentinelles | 40 | rallumer les 3 sentinelles à l'ouest de la cité, dans l'ordre | 24 000 XP, 16 000 crédits, 15 insignes |
| 6.7 L'Autre | 41 | abattre l'Autre, qui apparaît à 1 300 u du cœur | 30 000 XP, 25 000 crédits, 30 insignes |

**Journal du Vigilant** (6.4) : le compteur se suspend hors du rayon ; à l'arrivée, 2 spectres et un reflet attaquent.
Le journal dit : « Le Veilleur ne nous chasse pas. Il monte la garde. »
**Tenir l'Envers** (6.5) : une vague arrive 4 s après qu'on s'est approché à 1 300 u (2 reflets et 2 spectres ; un
bombardier, 3 lanciers et un reflet ; 3 reflets et un brouilleur). Pendant une vague, le quai est fermé ; les canons de la
cité dorment, et ne s'éveillent qu'à la fin de cette mission. S'éloigner à plus de 2 200 u ou mourir annule la vague en cours, pas celles déjà repoussées.
**Rallumer une sentinelle** (6.6) : rester 12 s à moins de 280 u ; 3 ennemis attaquent, puis 4, puis 5, et le compteur
s'arrête tant que l'un d'eux est à moins de 200 u d'elle.

**L'Autre** (niveau 42) est le vaisseau du joueur, en sombre, et porte la même classe. Phase 1 : il se place à l'opposé du
joueur par rapport au cœur, avec un temps de retard : il file, puis s'arrête, et c'est là qu'on le touche. Il ne s'éloigne
jamais à plus de 290 u, sous le plus court radar du chantier, et tire une salve par seconde. Sous 65 % de sa coque, il
puise dans les consommables, un toutes les 7 s : cellule (dégâts subis ×0,25 pendant 3,5 s), surcharge (cadence doublée
pendant 4 s), impulsion à 420 u (boost vidé, bouclier à moitié) avec 2 drones. Sous 30 %, il se dédouble : le leurre a la
même étiquette et la même barre de vie, tire bien moins fort et cède vite ; les deux échangent parfois leurs places. Seul
le vrai a des flammes aux réacteurs, et le repère de quête reste sur le cœur. Un autre leurre vient 8 s après la chute
du précédent. Sa mort termine la quête jouable.

Récompenses du chapitre : l'Envers, cité et port d'attache, dont les contrats se jouent dans l'ouest de l'Abysse, et
des insignes pour l'Éclipse.

Chapitre 7, « Ce qui dort dessous » (prévu, pas encore jouable) : l'appel vient d'Origine, bâtie sur ce que le Veilleur
gardait. Sa mort l'a réveillé.

| Mission | Niveau | Objectif |
|---|---|---|
| 7.1 L'appel d'Origine | 42 | revenir à la station Origine |
| 7.2 Les brèches | 43 | refermer 3 brèches : Ceinture, Champ de débris, Nébuleuse |
| 7.3 La dette de la Rouille | 44 | escorter un convoi de la Rouille jusqu'à la Forge |
| 7.4 Le cœur du Hurlant | 45 | extraire le réacteur de son épave, dans la Frontière |
| 7.5 La serrure | 46 | porter les 3 fragments de la mission 5.6 à Lumen, bâtie sur la serrure |
| 7.6 Le siège d'Origine | 48 | tenir 4 vagues avec la Citadelle et la Rouille |
| 7.7 Le Dormeur | 50 | l'affronter, sous la station |

**La Rouille devient une alliée** à ce chapitre : ses pilotes combattent aux côtés du joueur. Le Dormeur aurait trois
phases : ses bras sortent de la Ceinture ; il éteint les tourelles et attire les débris ; son œil s'ouvre, et les alliés
ouvrent des fenêtres de tir. Récompenses : la vraie fin, une livrée unique, les brèches comme activité répétable. Les
ennemis de haut niveau près du centre restent cantonnés aux brèches, pour ne pas fermer la Ceinture aux nouveaux pilotes.

Accès aux zones : un Cadet ou un Enseigne bute sur la limite de la Ceinture d'Origine (3 000 u) avec le message
« grade Lieutenant requis » ; un Lieutenant entre dans le Champ de débris ; un Commandant (niveau 12) entre dans la
Nébuleuse Cendre (8 000 u). La Frontière (16 000 u) reste fermée jusqu'à la mort de Varek (« Frontière : abattre
Varek d'abord (mission 3.6) ») ; ensuite, la limite passe au bord de l'Abysse (26 000 u, « L'Abysse : abattre le
Hurlant d'abord (mission 4.7) »), puis, une fois le Hurlant abattu, au bord du système (38 000 u).

Retours : bannière « Mission accomplie » avec les récompenses, puis message « Nouvelle mission » ou « Prochaine
mission : niveau N requis ». Le suivi de quête reste affiché dans le HUD, avec la progression ou la distance.

## Économie

| Ressource | Source | Usage |
|---|---|---|
| Crédits | missions, contrats, incidents, élites nommés, vente de la ferraille (2 crédits pièce), des pièces (12 crédits pièce) et du minerai (4 à 16 crédits l'unité) | réparations, vaisseaux, équipement, drone de récolte, nouvelles offres de contrats, Mk V, Boutique |
| Ferraille | ennemis détruits, épaves | vente, fabrication à l'Atelier |
| Pièces récupérées | épaves vidées au rayon | vente, fabrication à l'Atelier |
| Minerai | rochers, au laser minier, Boutique | vente, fabrication à l'Atelier |
| Insignes | missions de quête, journalières, primes nommées, élites nommés, boss errants | achat des vaisseaux (dépensés) |

## Stations

Sept stations : **Origine** (Ceinture d'Origine), l'**avant-poste Kappa** (Champ de débris), découvert en passant à
moins de 620 u, la **cité Lumen**, découverte à 1 800 u, la **Citadelle** (Frontière), découverte à 1 600 u, le
**Phare** (Abysse), découvert à 1 600 u, l'**Envers** (Abysse, une fois le Miroir ouvert), découvert à 1 800 u, et le **Comptoir des Carrières** (Champ de débris), ouvert une fois son
relais rallumé (voir « Régions de l'ouest »). Zone sûre : aucun ennemi n'apparaît à moins de 650 u (1 600 u autour de
Lumen, 1 200 u autour de la Citadelle, 900 u autour du Phare, 1 300 u autour de l'Envers), et les tourelles abattent tout hostile, boss excepté,
qui entre dans un rayon de 520 u (Origine), 440 u (Kappa, Comptoir), 1 250 u (Lumen), 820 u (Citadelle) 600 u (Phare) ou 1 100 u (Envers, après la mission 6.5).

La **Citadelle** est la forteresse de la ligne : un donjon hexagonal sur un bastion en étoile, six tours de canons,
un anneau de capteurs qui tourne lentement et une jetée d'amarrage au sud. Elle a, comme Lumen, un chantier naval
(qui vend le Héron et le Léviathan) et un équipementier ; trois pistes, au pied du bastion, exposent un Bastion, un
Héron et un Léviathan (voir la vitrine des cités, plus bas). Le **Phare**, sans chantier, est un poste avancé : une
plateforme hexagonale, une jetée et une tour dont le faisceau balaie l'Abysse.

**L'Envers** est l'opposé de Lumen : une cité d'environ 1 900 u, dessinée d'un trait et vide. Six ailes identiques en
étoile autour d'une lanterne, chacune avec son canal de lumière et ses quatre rangs d'obélisques, deux anneaux, un
disque d'eau immobile dessous, des enseignes sans rien à vendre. Le sud reste libre pour l'approche, le nord porte la
jetée du Vigilant. **Elle s'éveille avec la quête** : une aile s'allume à chaque mission du chapitre 6, ses canons après
la 6.5, et le trafic revient une fois l'Autre abattu. Chantier naval et équipementier fonctionnent dès l'arrivée. Au
bout des ailes, six vaisseaux exposés, pareils des deux côtés : deux Éclipses à l'entrée, deux Léviathans, deux Hérons.

La **cité Lumen** est une grande cité marchande d'environ 1 900 u, qui a poussé sans plan : dix quartiers de travers, à
des hauteurs différentes, autour d'une flèche décentrée ; tours (blocs à gradins, tours de verre hexagonales, tours
jumelles à passerelle, tours d'atterrissage), passerelles et conduites jetées d'un quartier à l'autre, huit pontons
coudés de toutes les longueurs, un anneau d'habitat inachevé dont les membrures restent nues, une cour à conteneurs,
des grues, de vieilles coques habitées, quatre voiles solaires. Seul le sud reste dégagé : un couloir d'approche balisé
de feux y mène au quai. La flèche s'élève au-dessus du plan de vol, vers la caméra : elle glisse sur la cité quand on se déplace et
s'efface quand le vaisseau passe dessous. Vingt-huit vaisseaux amicaux l'animent : une navette qui va et vient depuis
chaque ponton, des cargos sur six routes (dont deux vers Kappa), des navettes entre les
quartiers et autour de la cité, deux patrouilles en formation. Ce trafic est décoratif, sans collision : il passe sous
le plan de vol.

**Vitrine des cités.** Les trois cités à chantier naval exposent les vaisseaux du joueur, à l'échelle. Au bout de
chacun des huit pontons de Lumen, une piste éclairée porte un Faucon, un Bastion, un Héron ou un Léviathan (un Faucon et
un Héron en livrée dorée), deux sur plateau tournant ; au-dessus du marché, le hall du chantier présente un Léviathan
doré qui tourne sur un pont octogonal, ses deux drones d'escorte en orbite. La Citadelle expose ses trois pistes.
Sous chaque vaisseau exposé, à moins de 1 100 u, une étiquette donne sa classe et ce qu'il faut pour l'avoir :
« À bord », « Au hangar », « En vente » avec ses insignes et son prix quand le grade le permet, sinon le grade exigé
et les insignes. On n'achète qu'au chantier naval.

Les vaisseaux exposés à hauteur de vol sont **solides** : le vaisseau du joueur glisse le long de leur coque, sans
dégât. Le pilote automatique les contourne ; un ordre donné sur l'un d'eux arrête le vaisseau à côté. Le saut
quantique, les tirs et les ennemis les ignorent. Le Léviathan du hall, sous le plan de vol, se survole.

**Panneaux publicitaires.** Trente-trois panneaux en 3D jalonnent le système : autour des stations, sur les routes, sur
les toits de Lumen, jusqu'au bord du Puits. Quatorze annonces de marques inventées, chacune avec son produit en relief
qui pivote sur une tablette. Ils sont portés par une bouée à panneaux solaires, un rocher ou un mât en ville ; les plus
isolés penchent et clignotent. Plantés sous le plan de vol, à l'écart des rochers, ils se survolent sans collision.

Entre la caméra et le plan de vol, des éléments passent au premier plan près des deux cités : Faucons et Hérons qui croisent en altitude, un convoi de trois
cargos qui traverse l'approche de Lumen, une poussière lumineuse en suspension. Plus ils sont hauts, plus ils glissent
vite quand la caméra bouge ; ils s'effacent en passant au-dessus du vaisseau du joueur pour ne jamais le cacher. À quai, l'écran de toute station a trois onglets, **Quai** (ses services), **Contrats**
(le tableau des contrats) et **Atelier** (fabrication, voir Industrie) ; une cité en ajoute deux, **Chantier naval** (achat et changement de vaisseau) et
**Équipementier** (amélioration des quatre emplacements). Le dernier quai devient le port d'attache :
c'est là qu'on se réveille et qu'on est remorqué. On s'y amarre en touchant la station ou par le bouton d'action (autopilote jusqu'au quai,
amarrage dans un rayon de 260 u du centre, 300 u pour le Phare, 340 u pour la Citadelle, 500 u pour Lumen et l'Envers). Une fois à quai :

- **Hangar** : état de la coque, réparation à 0,5 crédit par point de coque manquant ;
- **Soute et marché** : vente séparée de la ferraille, des pièces et du minerai (l'Atelier les utilise) ;
- **Drone de récolte** : déchargement et amélioration (voir ci-dessous) ;
- **Grade** et **quête** : progression du chapitre en cours ;
- **Décoller** : retour dans l'espace, bouclier plein.

La partie est sauvegardée à chaque amarrage, chaque décollage, chaque mission et toutes les 10 s.

**Drone de récolte** (mode hors ligne) : il récolte de la ferraille et des pièces en temps réel, jeu ouvert ou
fermé, depuis la première fois que le jeu voit la sauvegarde. Il rapporte (30 + 10 × niveau du pilote) crédits de
valeur par heure en Mk I, 30 % en pièces et le reste en ferraille. Sa soute couvre un nombre d'heures limité ; pleine,
il s'arrête jusqu'au déchargement. On le décharge à quai, dans n'importe quelle station, dans la soute du vaisseau,
puis on vend comme d'habitude ; il repart aussitôt. Une horloge reculée ne donne jamais de récolte négative.

| Drone | Rendement | Soute | Prix |
|---|---|---|---|
| Mk I | ×1 | 6 h | offert |
| Mk II | ×1,5 | 8 h | 1 500 crédits |
| Mk III | ×2,25 | 10 h | 4 000 crédits |
| Mk IV | ×3,4 | 12 h | 9 000 crédits |

Améliorer décharge d'abord ce qu'il a récolté à l'ancien rendement.

**Sauvegarde en ligne** (décision du 2026-12-25) : sans compte ni e-mail. Elle démarre seule après la première
mission réussie (ou par « Activer maintenant » à la station) et suit la partie : envoi immédiat à l'amarrage, au
décollage, à chaque mission, à chaque niveau et à la fermeture de la page, sinon au plus une fois par minute. Le
panneau « Sauvegarde en ligne » de la station donne :

- un **code de transfert** de 8 caractères, valable 10 min et à usage unique, à saisir sur un autre appareil (écran
  titre, « Récupérer une partie ») ;
- un **code de secours** de 16 caractères, permanent, à noter : il restaure la partie sur n'importe quel appareil ;
  le renouveler invalide l'ancien.

Récupérer une partie remplace celle de l'appareil, après confirmation. Si deux appareils ont progressé chacun de
leur côté, le jeu montre les deux versions (grade, niveau, mission, date) et le joueur garde celle qu'il veut ; deux
versions au contenu identique ne sont jamais un conflit, ni une partie reprise sur le même appareil après avoir quitté l'onglet. Le serveur conserve les 20 dernières révisions. « Nouvelle partie » détache l'appareil de sa sauvegarde en ligne, qui
reste récupérable avec son code de secours. Sans réseau, le jeu continue sur la sauvegarde locale.

## Mort

Décision du 2026-12-25 : **réparation payante**. Le vaisseau détruit est remorqué à son port d'attache (la dernière
station où il s'est amarré). La soute est
conservée, l'XP et le niveau aussi ; la coque revient à 25 % et sa réparation se paie au hangar. Si les crédits ne
suffisent pas et que la coque est sous la moitié, une réparation d'urgence gratuite la remonte à 50 %. Pas de perte
définitive : on ne perd jamais son vaisseau.

## Systèmes inspirés d'EVE Online et de Star Citizen

Sept mécaniques retenues le 2026-12-25, adaptées au rythme détente et au jeu solo. Deux sont jouables dans la
version 0.1 ; les autres sont réparties sur les jalons suivants ([feuille de route](feuille-de-route.md)).

### Commandes tactiques (EVE Online) · jouable

Toucher un ennemi le verrouille et lance l'ordre **Orbiter** (cercle de 200 u, sens choisi selon la trajectoire). Un
menu radial s'ouvre autour de la cible pendant 4 s : **Orbiter**, **Approcher** (jusqu'à 70 u), **Distance** (tenir
320 u). L'ordre recalcule la destination à chaque pas ; la tourelle tire en priorité sur sa cible. Un clic dans
l'espace, le stick ou le clavier annulent l'ordre ; la destruction de la cible aussi.

### Saut quantique (Star Citizen) · jouable

Voyage rapide vers un lieu connu : la station Origine dès le départ, le relais Sigma une fois approché à moins de
500 u. Conditions : destination à plus de 500 u, et pas en combat. **En combat** : des tirs échangés (dégât reçu ou
infligé) il y a moins de 8 s, ou un ennemi agressif et visible à moins de 1 200 u. Le panneau Navigation remplace
alors ses lignes de saut par « Saut verrouillé · combat » et le compte à rebours (ou « ennemi »), et la carte grise ses boutons de
saut. Hors combat, le panneau liste les quatre destinations connues les plus proches (trois sur téléphone), moins s'il
manque de place sous les panneaux de droite, et, s'il y en a d'autres, une ligne « Autres sauts · carte » qui ouvre
la carte, où elles sont toutes. Le panneau Navigation se tient en bas à droite, sur ordinateur comme sur téléphone, et
se replie (voir **Mobile**) ; l'amarrage et le rayon sont sur le bouton d'action. Le vaisseau s'aligne et charge 3 s ; un dégât pendant la charge l'interrompt. Le saut file jusqu'à 2 600 u/s, sans collision ni combat,
puis le vaisseau ressort à 140 u/s. Pas de carburant dans la version 0.1 ; la portée dépendra du propulseur
quantique (composants).

### Compétences en temps réel (EVE Online)

File de compétences qui progresse en temps réel, jeu ouvert ou fermé : on choisit, le temps fait le reste. Six
branches (Artillerie, Ingénierie, Pilotage, Navigation, Industrie, Commerce), cinq rangs chacune, durées de quelques
minutes au rang 1 à une journée au rang 5. Une compétence de classe est requise pour piloter chaque vaisseau
(Faucon : Pilotage de chasseur rang 1). Jalon 2.

### Composants de vaisseau (Star Citizen)

Le hangar remplace l'équipement générique : réacteur, bouclier, propulseur, propulseur quantique, refroidisseur,
armes et modules, en tailles S, M et L selon le vaisseau. Le réacteur fournit un budget d'énergie que les
composants consomment ; la chaleur des armes réduit la cadence au-delà d'un seuil. Jalon 2.

### Fret et récupération (Star Citizen)

Contrats de transport entre stations (soute, temps limite, prime) et rayon de récupération qui démonte les épaves
du Champ de débris en ferraille et en pièces. Fret au jalon 4.

**Récupération, jouable** : le rayon s'installe à l'avant-poste Kappa (mission 2.1). On touche une épave (ou le
bouton d'action) : à moins de 150 u de son bord, le rayon s'accroche aussitôt ; plus loin, le vaisseau s'en approche,
ralentit, puis le rayon la vide en 3 s plus 1 s par 40 u de rayon (6 s pour le « Vigilant »). S'éloigner à plus de
200 u, donner un ordre ou sauter interrompt la récupération (version 0.9 : portée de 75 u auparavant). L'épave rend de
la ferraille selon sa taille et le niveau de la zone, 5 XP par niveau, et parfois des pièces (1, 2 pour une grosse
épave, 4 pour le « Vigilant »). Une épave vidée s'assombrit et se recharge en 10 min.

### Industrie (EVE Online) · jouable

Version 0.9. **Minage**, dès le niveau 3 : le rayon de récupération sert aussi de laser minier, sur les rochers
(astéroïdes, rochers de cendre, cristaux). On mine un rocher par le bouton d'action (`R`), en le touchant ou avec A :
le vaisseau s'en approche, puis le laser travaille 2,5 s plus une seconde par 30 u de rayon. Le rocher donne 2 unités
plus une par 10 u de rayon (5 à 8 en général), 3 XP par niveau de la zone, puis se vide pour 5 min (il s'assombrit).
Le minerai dépend de la zone :

| Minerai | Zones | Vente |
|---|---|---|
| Ferrite | Ceinture d'Origine, Champ de débris | 4 crédits |
| Cendrite | Nébuleuse Cendre | 7 crédits |
| Iridium | Frontière | 11 crédits |
| Abyssite | Abysse | 16 crédits |

La **soute à minerai** dépend du vaisseau : Moucheron 40, Faucon 60, Bastion 100, Héron 90, Léviathan 150. Pleine,
le laser refuse un nouveau rocher.

**Atelier**, dans toute station : une commande à la fois, payée d'avance, qui avance en temps réel, jeu ouvert ou
fermé ; la navette de l'Atelier la livre où que soit le pilote, dès qu'elle est prête. Un consommable se commande par
un ou par trois.

| Consommable | Niveau | Effet | Coût de l'unité | Temps | Au plus | Recharge |
|---|---|---|---|---|---|---|
| Nanites de réparation | 3 | 40 % de la coque en 5 s | 20 ferrailles, 8 ferrite | 1 min | 5 | 15 s |
| Cellule de bouclier | 8 | bouclier plein d'un coup | 10 ferrailles, 1 pièce, 6 ferrite, 4 cendrite | 1 min 30 | 5 | 20 s |
| Surcharge de canons | 16 | +50 % de dégâts pendant 12 s | 2 pièces, 6 cendrite, 3 iridium | 3 min | 3 | 30 s |
| Charge IEM | 20 | onde de 320 u : 25 % de la coque des ennemis touchés, 4 % pour un boss | 3 pièces, 4 iridium, 3 abyssite | 4 min | 3 | 30 s |

Une seconde sépare deux consommables, quels qu'ils soient ; on ne s'en sert ni à quai ni pendant un saut.

**Mk V** : un emplacement au Mk IV passe au Mk V sur plan, pour 12 000 crédits, 20 pièces, 25 iridium et 20
abyssite, en 20 min. Le Mk V ajoute un niveau de bonus (+12 % de dégâts pour les canons, etc.) ; l'équipementier ne
le vend pas. Les **plans** tombent dès le niveau 20, un par emplacement qui en manque : à coup sûr sur un boss errant,
une fois sur cinq sur une relique décodée, une fois sur vingt-cinq sur un élite nommé.

**Boutique**, dans toute station, dès le niveau 12 (Commandant) : les minerais s'achètent en crédits, par 1, 5 ou 20.
C'est un dépannage au prix fort, pas la solution de facilité : un débutant doit miner. Ferraille et pièces ne se
vendent pas, elles se récoltent. Une unité coûte 60 fois son prix de vente, le même prix pour tous les niveaux : la
ferrite d'une dose de nanites revient à 1 920 crédits, environ cinq primes au niveau 12, deux au niveau 30. Le stock
est illimité ; le minerai acheté doit tenir dans la soute. Un achat ne compte pas pour les journalières. Réglages :
`SHOP`, `src/data/industry.ts`.

| Minerai | En vente dès le niveau | Prix |
|---|---|---|
| Ferrite | 12 | 240 crédits |
| Cendrite | 12 | 420 crédits |
| Iridium | 16 | 660 crédits |
| Abyssite | 20 | 960 crédits |

L'iridium et l'abyssite arrivent en vente avec la première recette de l'Atelier qui en demande.

### Exploration par sondes (EVE Online) · jouable

Version 0.8, dès le niveau 5. Chaque jour, minuit heure locale, chaque zone à portée de vol cache **2 sites**, tirés
d'une graine du jour : mêmes places toute la journée, hors des zones sûres. Un site décodé ne revient que le
lendemain.

- **Signal faible** : à moins de 2 600 u d'un site, un message le signale, une fois par site et par jour.
- **Sondes** : 4 en réserve, une de plus toutes les 25 s. Une sonde se lance où est le vaisseau, couvre 1 500 u et
  dure 150 s ; au plus 4 en vol, la plus ancienne disparaît. Le site apparaît dans un cercle d'incertitude, décalé
  par rapport au site : 700 u de rayon s'il est sous une sonde, 300 u sous deux, l'endroit exact sous trois. À
  moins de 320 u, le vaisseau le voit sans sonde. Cercles et repères sur l'écran, la minicarte et la carte.
- **Décodage** : rester 6 s à moins de 140 u du site ; s'éloigner à plus de 280 u le remet à zéro. Au début du
  décodage, 40 % de chances d'une embuscade : 3 ennemis légers de la zone, dont un élite, arrivent à 380 u.

| Site | Part | Récompense |
|---|---|---|
| Relique | 30 % | 18 % de l'XP du niveau suivant, 20 crédits par niveau, 2 pièces, 1 insigne |
| Cache de contrebande | 40 % | 6 % de l'XP, 70 crédits par niveau, 4 pièces |
| Archive de la Chute | 30 % | 25 % de l'XP, 15 crédits par niveau, 1 pièce, et une page de l'histoire de la Chute (12, dans l'ordre) |

Chaque site ajoute une pièce par tranche de 10 niveaux. Les épaves, nids et anomalies restent pour plus tard.

## Hors périmètre, pour plus tard

- Expéditions automatiques en temps réel (envoyer un vaisseau de la flotte pendant qu'on est absent), clin d'œil à la
  gestion spatiale par paliers.
- Flotte d'escorte pilotée par l'IA.

## À valider

1. Le nom des zones, vaisseaux et ressources.
2. L'ordre d'arrivée des systèmes inspirés d'EVE Online et de Star Citizen (proposé : jalons 2 à 5).
3. Trois missions par jour, ou davantage avec un plafond d'insignes.
4. L'intrigue de la quête principale (la Chute, la Rouille) et ses noms.
5. Promotion automatique au niveau requis, ou épreuve de promotion (mission dédiée) à réussir pour obtenir le grade.
