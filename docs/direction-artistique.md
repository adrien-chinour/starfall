# Starfall — direction artistique

Statut : **proposition à valider** (jalon 0, révisée le 2026-12-26). Le système de design est en ligne sur
<https://starfall.chinour.fr/design/> et en artefact privé : <https://claude.ai/artifact/CmD9ntUVqsP9jFwfXNfHHL>.
Source : `design/index.html` et `src/design/`, construits avec le code de rendu du jeu (mêmes constructeurs, mêmes
lumières, même bloom) par `vp run design` pour le site (polices du jeu) et `vp run design:artefact` pour l'artefact
(polices de Google Fonts, planche 2D du jalon 0 à côté, `design/fondations.html`).

## Système de design

La page du système de design montre :

- une visionneuse 3D : rotation, zoom, vue de jeu (de haut, inclinée comme la caméra), variante élite ;
- le catalogue de tous les modèles, groupés par famille (vaisseaux du pilote, pirates et essaim, Rouille, Escadre
  noire, Abysse, stations et structures, décor), en miniatures rendues au chargement ;
- les gabarits : longueur de chaque vaisseau et ennemi, mesurée sur le modèle (canons compris, flammes et halos
  exclus) ;
- la palette, les livrées de coque peintes par le code, la typographie, les composants de `src/style.css` et du HUD
  (`src/ui/draw.ts`), les galons de grade.

Un modèle ajouté au jeu s'ajoute à la page par une ligne dans `src/design/catalogue.ts`.

## Intention

Science-fiction sombre et réaliste, dans la famille des jeux de conquête spatiale par navigateur : espace presque
noir, planètes et nébuleuses peintes, coques en métal ombré, interface en panneaux métalliques biseautés à liseré
cyan. Starfall garde sa propre identité : aucun visuel, logo ni mise en page repris d'un jeu existant.

Tout est dessiné par le code (Canvas 2D), sans image : les sprites restent nets à toutes les tailles, et un nouveau
vaisseau s'ajoute comme une fonction de dessin.

## Couleurs

| Rôle | Couleur | Usage |
|---|---|---|
| Vide | `#04070d` | fond de l'espace et de la page |
| Panneau | `#152131` → `#0b121c` | dégradé des panneaux d'interface |
| Arête | `#26364b`, `#3a5372` | bordures, séparateurs |
| Texte | `#d5dfea`, secondaire `#8a9bb0` | |
| Acier canon | `#d2dbe5` → `#6f7c8c` → `#12161c` | coques du joueur, sombres et liserées de lumière |
| Braise | `#ff7832` | évents thermiques, chaleur des moteurs |
| Cyan | `#4fc3f7` | ce qui est à soi : liserés, tirs, bouclier, XP, réacteurs |
| Rouge | `#e5483b` | ennemis, tirs ennemis, coque basse |
| Or | `#e9b65a` | butin, crédits, récompenses, élites |

Rareté : commun `#a9b3bf`, peu commun `#5fd38d`, rare `#5b9dff`, épique `#b47cff`, légendaire `#e9b65a`.

## Typographie

- Titres, HUD, chiffres : **Rajdhani** (Google Fonts), lettres techniques et serrées.
- Texte courant : **Titillium Web**.

## Vaisseaux

Deux rendus partagent la même intention. La planche de design (`design/fondations.html`) dessine les vaisseaux en
2D, avec un kit de primitives canvas ; le jeu (version 0.1) les construit en **3D** et les regarde de haut.

Le ton est militaire et agressif : coques sombres en acier canon, silhouettes en lame (ailes dentelées, ailerons
arrière, éperon), armes en évidence qui dépassent de la proue, cockpit en visière fumée, bandes cyan sur les coques
du joueur, rouille et rouge sur les pirates.

En 3D (`src/render/kit.ts`, `src/render/ships.ts`), chaque coque s'assemble en unités de vaisseau (longueur 100, nez
vers +x) :

- plaques extrudées et biseautées, empilées en étages (coque basse sombre, ailes, pont, épine, verrière) : le relief
  et le biseau accrochent la lumière du soleil ;
- tubes pour les canons, les railguns et les nacelles, avec tuyère, bague et disque chauffé ;
- une texture de tôles par livrée, peinte par le code et partagée par toutes les pièces : panneaux découpés au
  hasard, lignes de panneaux et reflets, rivets, bandes de danger, salissures et traînées, immatriculation
  (« 07 » sur le Moucheron, « CROC » sur le boss) ;
- une texture émissive : lignes d'énergie cyan (joueur) ou orange (pirates), bobines de railgun, feux ;
- matériaux métalliques (reflets d'un environnement sombre, clé chaude côté soleil, appoint bleu côté planète) ;
  les parties lumineuses sont en couleurs HDR, que le bloom transforme en halo ;
- en vol : le vaisseau s'incline dans les virages, flotte légèrement, ses flammes de réacteur s'allongent avec la
  poussée et laissent une traînée de particules ; le bouclier s'allume en bulle à l'impact. En boost, les flammes
  s'allongent encore de 160 % et la traînée devient dorée, deux fois plus dense et plus longue.

Taille en vol : le Moucheron mesure 54 u, près de 100 px sur un écran large au zoom de base ; drone 30 u, pillard
46 u, élites +30 %, « Croc » encore +25 %. Faucon 64 u (chasseur en flèche, tourelle double sur le dos), Bastion
82 u (canonnière à la silhouette de soucoupe : deux ailes rondes soudées à la coque de la poupe jusqu'au-delà du milieu,
prolongées par deux mandibules armées qui pointent vers l'avant de part et d'autre de la proue, bord extérieur arrondi
jusqu'à la pointe, bord intérieur droit le long d'une fente qui les sépare de la coque ; envergure 72 u, deux tourelles en tandem) ; chasseur furtif 40 u, frégate de la Rouille 100 u, Varek et
le « Brasier » 130 u. Héron 96 u (lance à proue
fourchue, rail lumineux entre les dents, plantée dans un anneau ouvert fait de deux demi-lunes blindées que des
étançons tiennent à distance ; trois tourelles sur l'échine) ;
lancier 44 u, bombardier 92 u, brouilleur 60 u, mine 26 u, le « Hurlant » 210 u. Léviathan 130 u (cuirassé à deux longues
proues parallèles réunies à la poupe, deux traverses dans la fente, blindage en plaques séparées par des encoches sur
une ossature sombre ; dôme et passerelle de commandement au fond de la fente, silos à missiles, défense rapprochée sur
les flancs, jupes évasées à radiateurs sur six réacteurs ; deux tourelles par proue) ; éclat 40 u (24 u brisé), spectre 56 u, sentinelle 80 u, le Veilleur 260 u.
Éclipse 112 u (disque sombre à dôme de verre pris dans un croissant ouvert vers l'avant, liseré lumineux sur le bord
intérieur, courte quille ; une tourelle sur la quille, une de chaque côté du disque) ; prisme 84 u.

Repères de vol : destination en anneau cyan pulsé au sol ; orbite et distance en cercle pointillé autour de la
cible ; zone d'amarrage en anneau autour de la station ; objectif de quête en losange doré avec sa distance, au-dessus
de la cible ou en bord d'écran ; ennemis hors champ en flèches rouges au bord de l'écran, plus pâles tant qu'ils sont
passifs ; crochets rouges sur la cible verrouillée, cyan sur la cible d'un ordre ; nombres de dégâts qui montent.

Effets : tirs en traits lumineux, éclair à la bouche, étincelles à l'impact, explosions en boule de feu, onde de
choc, lumière dynamique, braises et fumée ; saut quantique en anneau de charge qui se resserre, éclair au départ,
traînées d'étoiles et champ de vision élargi pendant le saut.

## Décor

- Nébuleuse peinte en profondeur, trois plans d'étoiles et une poussière proche, en vraie parallaxe 3D.
- Planètes en sphères éclairées par le soleil, à bandes et atmosphère lumineuse en bord ; un soleil au loin.
- Astéroïdes facettés, déformés par du bruit, en rotation lente ; épaves de la Chute (tôles arrachées et membrures)
  dans le Champ de débris.
- Station Origine : moyeu, anneau habité en rotation éclairé de cyan, bras d'amarrage, panneaux solaires, feux
  clignotants, tourelles qui tirent des traits cyan sur les intrus.
- Relais Sigma : anneau, parabole, panneaux ; feu rouge clignotant tant que le signal est coupé, cyan ensuite.
- Avant-poste Kappa : moyeu rafistolé, trois bras chargés de conteneurs, grue de récupération, anneau de feux verts,
  parabole tournante ; livrée « outpost » beige sale, liserés verts et ambre.
- Épave du « Vigilant » : croiseur colonial brisé en deux, proue et poupe décalées, tuyères mortes, immatriculation
  « VIGILANT CC-14 », feux rouges intermittents.
- Repaire de la Reine : masse de chitine et de pointes, loin sous le plan de jeu, pores vert acide atténués, pour
  rester un fond.
- Champ de débris : poussière de métal ambrée qui apparaît au-delà de 2 700 u ; épaves vidées assombries.
- Essaim et Reine : livrée « chitin », violet sombre tacheté, veines vert acide ; essaim en insecte à ailes de verre
  et yeux lumineux, Reine en raie à mandibules, abdomen segmenté et cœur incandescent. Tourelles en plateforme
  hexagonale rouillée, tête à double canon qui pivote ; nids en dôme entouré de cosses et d'épines.
- Nébuleuse Cendre : le fond vire au brun-rouge au-delà de 7 200 u ; nuages de cendre en sprites de fumée brune
  au-dessus et au-dessous du plan de jeu, braises orange qui dérivent ; rochers de cendre bruns et poreux.
- Cité Lumen : la plus grande structure du jeu (environ 2 200 u d'envergure, voiles comprises), livrée gris clair à
  liserés turquoise et bandes dorées, volontairement asymétrique et encombrée : aucun quartier à la même hauteur ni au
  même angle, flèche décentrée, pontons coudés, anneau d'habitat inachevé, conteneurs, grues, coques habitées, voiles
  solaires dépareillées, une petite roue et un radar qui tournent, couloir d'approche balisé de feux dorés.
  Les hauteurs sont écrasées de moitié (la cité s'étale sans jamais monter vers la caméra). Un vaisseau à quai au bout
  de chaque ponton, et cargos, navettes et patrouilles amicaux qui circulent autour, trente-six en tout.
- Panneaux publicitaires : caisson profond incliné comme au bord d'une route, liseré lumineux, lampes sur potences,
  treillis au dos, et le produit en relief sur une tablette (donut, nouilles, tasse, cœur, parapluie, vaisseau…).
  Couleurs franches, seules touches de rose, de jaune et de violet vifs du décor ; textes courts et drôles, marques
  inventées. Aucun affichage à plat dans le monde.
- Balises du réseau Lumen : mât et lampe rouge éteinte, faisceau turquoise et anneau une fois rallumées.
- Forge : astéroïde évidé en fonderie, tours de fusion, veines en fusion, évents orange ; dôme de bouclier discret
  (bord orangé, alvéoles) tant que la mission 3.5 n'est pas faite. Pylônes en obélisques rouillés à cœur orange.
- Rouille du chapitre 3 : livrée « stealth » graphite à liserés violets pour les chasseurs furtifs, presque
  invisibles quand ils sont occultés (ondulation à 6 % d'opacité) ; frégates en livrée rouille des pirates ; pylônes
  et « Brasier » en livrée « cinder », fer noirci de suie et liserés de braise.
- Frontière : le fond vire au violet au-delà de 15 000 u.
- Citadelle : forteresse en livrée « citadel » gris militaire, liserés ambre et bandes rouges ; donjon hexagonal sur
  un bastion en étoile à douze pointes, six tours de canons aux feux ambre et rouges qui clignotent, anneau de
  capteurs en rotation lente, jetée d'amarrage balisée au sud, couronne de lumière au sommet.
- Relais de la ligne : moyeu sombre, mât et quatre pylônes ; éteints, pylônes presque immobiles ; en cours de
  maintien, lampe ambre qui clignote et cercle de 320 u allumé ; tenus, lampe fixe et pylônes qui tournent.
- Escadre noire : livrée « legion » acier sombre à liserés cramoisis, flammes cramoisies ; élites à bandes
  cramoisies. Lancier en pointe de flèche à lames d'aile, bombardier en fer à repasser à soute à torpilles et quatre
  réacteurs, brouilleur en disque à six émetteurs autour d'un mât, mine en boule hérissée à œil rouge (apparaît en
  fondu), « Hurlant » en dague à deux ponts de canons, passerelle surélevée et quille cramoisie. Traits cramoisis,
  torpilles plus longues et plus épaisses ; impulsion du brouilleur en onde rose ; éclair rouge quand une mine
  s'arme.
- Abysse : le fond vire au bleu-vert sombre au-delà de 25 000 u ; rochers en grappes de cristaux sombres éclairés de
  l'intérieur, mats pour ne pas briller.
- Comptoir des Carrières : poste minier boulonné à un astéroïde creusé, trois foreuses qui tournent, silos à coiffe
  ambrée, convoyeur chargé de minerai, deux jetées au sud. Filons : cristaux dorés, qui disparaissent une fois minés.
- Relais de l'ouest : anneau brisé en trois arcs autour d'un mât ; feu rouge éteint, bandeau et halo cyan rallumé.
- Fiefs de la Rouille : bastion de ferraille hérissé de piques, deux jetées tordues au sud, deux bannières ; un repère par
  poste (pinces d'écluse, clou géant, cheminées de fonderie, éperon de croiseur). Feux et bannières orange, cyan une
  fois le poste pris ; ils clignotent pendant un assaut.
- Orage : nuages violets qui s'éclairent de l'intérieur, paratonnerres à bobines et pointe cyan au centre d'un cercle
  d'abri, cercle rose qui se remplit avant chaque éclair, coffrets à cœur violet pour les reliques.
- Croiseurs du Cimetière : deux modèles (un fin, un lourd à deux canons d'étrave) brisés en deux, gîte différente pour
  chaque moitié, côtes et tôles arrachées à la cassure, braises rouges, feu vert sur la soute, halo doré pour
  l'épave de la semaine.
- Phare : plateforme hexagonale grise, jetée au sud, tour à lanterne dont le double faisceau jaune pâle tourne.
- Failles : cœur noir cerclé de cyan, quatre anneaux qui tournent (cœur, sonde, attraction), poussière qui spirale
  vers le centre ; feu doré au bord d'une faille sondée.
- Fragments : cristal blanc qui tourne lentement, halo cyan et anneau.
- Puits : cuvette sombre sous le plan de jeu, cerclée de flèches de cristal ; voile en dôme à ondes cyan tant que la
  mission 5.5 n'est pas faite.
- Entités de l'Abysse : livrée « abyss » obsidienne à liserés cyan, flammes cyan, élites à bandes magenta. Éclat en
  étoile de cinq lames autour d'un cœur, spectre en lame à capuche à demi transparente qui scintille, sentinelle en
  obélisque sur trépied, le Veilleur en œil de cristal dans une couronne de huit pétales, l'iris tourné vers le
  joueur. Rayons en lames lumineuses cyan ; téléportation en éclat au départ et onde à l'arrivée. Les parties HDR du
  Veilleur et ses rayons sont atténués, et l'éclat d'impact plafonné à 110 u, pour que le combat reste lisible.
- Miroir : tout y est violet pâle (#c9b0ff). Envers : l'opposé de Lumen, symétrique au trait près ; obsidienne polie sans
  usure, argent, canaux et arêtes violets, fentes de fenêtres alignées, enseignes vierges ; lanterne à six pans dont le
  faisceau tourne à l'inverse de celui du Phare, disque d'eau à ondes lentes. Une aile endormie n'a plus aucune lumière.
  Cœur : disque d'argent sous le plan de jeu, ondes lentes, bord net ; halo doré sur une sentinelle rallumée. Vigilant :
  image translucide du croiseur entier, qui vacille. Reflet : le modèle du vaisseau du joueur en verre violet ; l'Autre et
  son leurre, le même presque noir. Prisme : miroir en arc devant un cœur de cristal. Tirs violets.
- Rayon de récupération : faisceau vert animé, anneau autour de l'épave, particules de ferraille aspirées vers le
  vaisseau.

## Interface

- Panneaux : dégradé sombre, bordure fine, en-tête marqué d'un trait cyan lumineux à gauche.
- Jauges : fond très sombre, remplissage en dégradé, halo pour le bouclier.
- HUD de vol : cadres translucides avec coins cyan, minicarte circulaire ; galons du grade à gauche de la barre d'XP.
  Au-delà d'un écran de 1 280 × 760, les panneaux grandissent avec l'écran (×1,4 en 1080p, ×2 au plus) ; les
  repères posés sur le monde (pointeurs, menu tactique, chiffres de dégâts) gardent leur taille.
- Soute : sur ordinateur, une rangée « Soute x / y » au-dessus des consommables, puis un cristal facetté à la couleur
  de chaque minerai à bord (ferrite gris acier, cendrite orange, iridium bleu pâle, abyssite turquoise) et sa
  quantité ; les mêmes cristaux devant les minerais de la soute à l'Atelier.
- Drones d'escorte : petite pointe de flèche de 18 u aux couleurs du vaisseau, cœur lumineux, ailettes en flèche,
  un réacteur ; ils tournent autour du vaisseau et se tournent vers la cible. Leur tir fait un éclair plus petit et
  un son plus aigu et plus bas que la tourelle.
- Livrée dorée (Amiral) : liserés bronze doré (#8a6a2e), lumières et réacteurs or (#ffc45a), verrière ambrée, sur le
  vaisseau et les drones, coque teintée champagne (#f2d79c), lignes lumineuses et flammes or, éclairs de tir dorés ;
  les traits restent cyan, pour ne jamais les confondre avec les tirs ennemis orange.
- Galons de grade : écusson sombre en pointe, chevrons d'argent (Cadet à Lieutenant), galons d'or (Capitaine à
  Capitaine de vaisseau), étoiles d'or sur fond pourpre sombre pour l'état-major, lauriers pour l'Amiral.
- Promotion : bannière centrale dorée, galons en grand, nom du grade et ce qu'il débloque.
- Menu tactique : trois boutons ronds autour de la cible (icônes orbite, approche, distance), qui s'ouvrent en éventail.
- Navigation : panneau en bas à droite, lignes « Saut » en cyan avec la distance.
- Bouton d'action : sur ordinateur, un cadre en bas au centre, touche `R` en pastille, libellé et distance ; sur
  téléphone, un bouton rond au-dessus de BOOST. Or pour l'amarrage, vert pour une épave, couleur du minerai pour un
  rocher ; la cible porte un anneau en pointillés de la même couleur.
- Consommables : carrés à droite de la coque (au-dessus sur téléphone), icône vectorielle et nombre ; nanites vert
  (#6dffb0), cellule cyan, surcharge orange (#ffab40), IEM violet (#c39bff). La recharge assombrit le carré, un effet
  en cours l'éclaire.
- Minerais : ferrite gris acier, cendrite orangée (#ff9a5c), iridium bleu pâle (#9fd0ff), abyssite turquoise ; le
  laser minier, ses étincelles et le « +N » prennent la couleur du minerai.
- Écrans : titre « STARFALL » sur la station en rotation, écran de station en trois panneaux (hangar, soute et
  grade, quête). En-tête sur une ligne : nom de la station, crédits et insignes, bouton « Décoller » (sur téléphone,
  le porte-monnaie passe sous le nom) ; onglets Quai, Contrats, Atelier (et chantier, équipementier dans une cité)
  sur une seule rangée, qui défile de côté sur téléphone. Contrats : le tableau d'un côté, les journalières de
  l'autre ; Atelier : commande et Mk V en haut, les quatre consommables en cartes sur une rangée ; Équipementier :
  les quatre emplacements sur une rangée. Sur un écran d'au moins 1 600 × 880, les écrans s'agrandissent (×1,25,
  ×1,6 à partir de 2 200 × 1 250).
- Boss errants en rouge (#ff6e6e) : repère, marque de carte ; le modèle d'élite agrandi 1,6 fois, avec la barre de
  boss en haut de l'écran.
- Contrats en violet (#c39bff), incidents en orange (#ffab40), quête en or : chacun a son panneau sous la quête (un
  seul sur téléphone, l'incident d'abord), son repère à l'écran et sur la carte.
- Incidents : le cargo en détresse est un cargo de Lumen à la dérive, balise rouge clignotante ; la cache, une caisse
  grise à bande orange lumineuse, qui tourne, cerclée d'un anneau orange ; le point de relevé, un anneau violet de
  150 u et une colonne de lumière.
- Exploration en turquoise (#5ff2d6) : cercles d'incertitude en pointillés qui tournent, repère marqué « ? » tant que
  l'endroit n'est pas sûr, barre de décodage en bas de l'écran. Sonde : petit cône argenté, feu turquoise qui
  clignote, onde au sol. Relique : trois blocs de pierre sombre penchés autour d'un cristal turquoise qui tourne ;
  cache de contrebande : caisses brunes sanglées, lampe rouge qui clignote ; archive de la Chute : anneau de métal
  brisé dressé sur un socle, lumière blanche en son cœur. Un anneau turquoise de 140 u marque la zone de décodage.
- Le fond de nébuleuse suit la caméra à 60 % de sa vitesse : son bord ne se voit plus aux confins du système.
- Guide : écran plein, voile sombre sur la scène, en-tête « Guide de Starfall » et bouton Fermer, quatre onglets
  (Présentation, Contenu, Questions, Versions). Présentation : texte d'accroche et tuiles de chiffres cyan ; Contenu :
  pastilles de sections, tableaux qui défilent de côté sur téléphone, ennemis par zone dans la couleur de la zone,
  boss en rouge ; Questions : questions repliables, la question ouverte en cyan ; Versions : une carte par version,
  numéro en cyan, étiquette « version en jeu », changements non numérotés en or. Au titre, le bouton « Nouveautés »
  et sa version en or remplacent « Guide » tant que le journal n'a pas été lu.

## À valider

1. La direction réaliste et sombre, et la palette ci-dessus.
2. Le niveau de détail et les silhouettes des six vaisseaux.
