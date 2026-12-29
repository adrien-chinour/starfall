import { CONTRACTS, INCIDENTS, NAMED } from "./contracts.ts";
import { DAILY } from "./endgame.ts";
import { ARCHIVES, EXPLORE } from "./exploration.ts";
import { MINING, PLAN_LEVEL, SHOP } from "./industry.ts";
import { FIEF, STORM, WEEKLY, WEST_RELAY } from "./regions.ts";
import { COMBAT, DRONE, FOES, JUMP, SALVAGE, STATION_RULES } from "./tuning.ts";

/** The guide shown from the title screen and the pause menu: text that the tables of `src/data` cannot give. */

export const PITCH = [
  "Starfall est un action-RPG spatial solo, dans le navigateur. On pilote un vaisseau en vue de dessus, de plus en " +
    "plus loin de la station de départ, contre des ennemis de plus en plus dangereux.",
  "Le rythme est détente : on choisit où aller, le vaisseau s'y rend et sa tourelle tire seule. L'attention va au " +
    "placement, aux ordres tactiques et à l'exploration, pas à la visée.",
  "Ceinture d'Origine, trente ans après la Chute : la quête remonte, chapitre après chapitre, jusqu'à ce qui est " +
    "tombé.",
] as const;

export const LOOP: readonly (readonly [string, string])[] = [
  ["Station", "réparer, vendre, choisir un contrat, changer de vaisseau ou d'équipement."],
  ["Sortie", "voler vers une zone, combattre, vider des épaves, remplir missions et journalières."],
  ["Retour", "s'amarrer, encaisser crédits, XP et insignes ; la partie est sauvegardée."],
  ["Progression", "monter en niveau et en grade, acheter un vaisseau plus grand, aller plus loin."],
];

/** Where each kind of foe first shows up (zone index), and what to expect from it. */
export const BESTIARY: Record<keyof typeof FOES, { zone: number; boss?: boolean; text: string }> = {
  drone: { zone: 0, text: "Fonce sur le vaisseau et explose au contact." },
  raider: { zone: 0, text: "Garde ses distances et tire en rafale." },
  swarm: { zone: 1, text: "Meute de petits drones qui tournent autour d'un point, puis plongent à tour de rôle." },
  turret: { zone: 1, text: "Statique sur les coques géantes : tête pivotante, double tir à longue portée." },
  nest: { zone: 1, text: "Statique, il pond des essaims tant que le vaisseau reste près." },
  queen: { zone: 1, boss: true, text: "Boss du chapitre 2 : éventails de tirs, couvées d'essaims, anneaux de tirs." },
  stalker: {
    zone: 2,
    text: "Occulté et absent du radar : il s'approche, se dévoile le temps d'une rafale, puis disparaît.",
  },
  frigate: { zone: 2, text: "Lente, elle tire des éventails de traits et lance des drones d'escorte." },
  pylon: { zone: 2, text: "Garde le bouclier de la Forge et tire des paires d'orbes lents." },
  varek: { zone: 2, boss: true, text: "Chef de la Rouille, boss du chapitre 3 : occultation, renforts, spirales." },
  lancer: {
    zone: 3,
    text: "Chasseur de l'Escadre noire, en escadrille : passes de mitraillage à travers le vaisseau.",
  },
  bomber: {
    zone: 3,
    text: "Lent et blindé, escorté : torpilles à tête chercheuse, à esquiver en virant ou à abattre.",
  },
  jammer: { zone: 3, text: "Fuit le combat, réduit le radar et vide la jauge de boost par impulsions." },
  mine: { zone: 3, text: "Invisible de loin : elle s'arme quand on s'approche et explose peu après." },
  hurlant: {
    zone: 3,
    boss: true,
    text: "Croiseur, boss du chapitre 4 : bordées et torpilles, boucliers tenus par des brouilleurs, éperonnage.",
  },
  shard: { zone: 4, text: "Cristal en grappe : brisé, il se fend en deux éclats plus petits et plus rapides." },
  wraith: { zone: 4, text: "Dérive à distance, puis se téléporte près du vaisseau pour tirer une rafale." },
  sentinel: { zone: 4, text: "Garde le voile du Puits : deux rayons qui balaient le cercle, des anneaux de tirs." },
  watcher: {
    zone: 4,
    boss: true,
    text: "Boss du chapitre 5 : rayons, attraction et éclats, puis téléportations et spirales.",
  },
  double: { zone: 4, text: "Copie du vaisseau que vous pilotez, avec les mêmes canons ; rôde dans le Miroir." },
  prism: {
    zone: 4,
    text: "Statique : sa face renvoie les tirs. Il pivote lentement vers le vaisseau, tournez autour pour frapper son dos.",
  },
  other: {
    zone: 4,
    boss: true,
    text: "Boss du chapitre 6 : votre vaisseau, en symétrie, avec vos consommables ; puis il se dédouble, et un seul est réel.",
  },
};

/** What there is to do besides the main quest. */
export const ACTIVITIES: readonly { name: string; when: string; text: string }[] = [
  {
    name: "Contrats de station",
    when: "Toute station",
    text:
      `${CONTRACTS.offers} offres par tableau : primes, primes nommées, récupération, livraison, relevés. Un contrat ` +
      "à la fois, payé dès qu'il est rempli ; de nouvelles offres contre quelques crédits.",
  },
  {
    name: "Missions journalières",
    when: "Chaque jour",
    text:
      `${DAILY.count} par jour, renouvelées à minuit (heure locale), sans avoir à les accepter : ${DAILY.insignes} ` +
      `insignes chacune, et un bonus de série jusqu'à ${DAILY.streakCap} insignes quand les trois sont remplies.`,
  },
  {
    name: "Exploration",
    when: `Dès le niveau ${EXPLORE.level}`,
    text:
      `${EXPLORE.perZone} sites cachés par zone et par jour, à trouver avec les sondes puis à décoder : reliques, ` +
      `caches de contrebande, archives de la Chute (${ARCHIVES.length} pages à réunir).`,
  },
  {
    name: "Récupération",
    when: "Chapitre 2",
    text:
      "Le rayon de récupération vide les épaves : ferraille et pièces, vendues au quai " +
      `(${STATION_RULES.scrapPrice} et ${SALVAGE.partPrice} crédits pièce).`,
  },
  {
    name: "Minage et Atelier",
    when: `Dès le niveau ${MINING.level}`,
    text:
      "Le laser minier extrait ferrite, cendrite, iridium ou abyssite des rochers. L'Atelier de toute station en fait " +
      `des consommables de combat et, sur plan (dès le niveau ${PLAN_LEVEL}), l'équipement Mk V.`,
  },
  {
    name: "Boutique",
    when: `Dès le niveau ${SHOP.level}`,
    text: "Toute station vend du minerai au prix fort : un dépannage quand il manque de quoi lancer une commande à l'Atelier. Récolter reste bien plus avantageux.",
  },
  {
    name: "Régions de l'ouest",
    when: "Dès le grade Lieutenant",
    text:
      `Deux relais éteints à rallumer en restant ${WEST_RELAY.time} s à côté. Les Carrières : filons à triple ` +
      "rendement, comptoir qui paie mieux le minerai, pillards attirés par le laser. Le Cimetière de la Flotte : " +
      `croiseurs brisés à fouiller, et chaque semaine une épave qui cache ${WEEKLY.insignes} insignes.`,
  },
  {
    name: "Fiefs de la Rouille",
    when: "Frontière, dès le chapitre 4",
    text:
      `Quatre postes ennemis à prendre : abattez la garnison et son chef, puis restez ${FIEF.time} s à côté. Un poste ` +
      `pris devient un quai et un point de saut, et verse un tribut même jeu fermé (${FIEF.tribute.hours} h au plus). ` +
      "La Rouille revient de temps en temps : défendez-le, ou reprenez-le.",
  },
  {
    name: "L'Orage",
    when: "Frontière, dès le chapitre 4",
    text:
      "Le bouclier ne s'y recharge plus et la foudre tombe là où vous allez : un cercle au sol l'annonce, changez de " +
      `cap. Les paratonnerres abritent et rechargent. Entre eux, ${STORM.relics} reliques par jour, ` +
      `${STORM.loot.insignes} insignes chacune.`,
  },
  {
    name: "Élites nommés",
    when: "Partout",
    text:
      `${Math.round(NAMED.chance * 100)} % des élites itinérants portent un nom : coque renforcée, deux affixes, ` +
      "meilleur butin, parfois un insigne.",
  },
  {
    name: "Incidents en vol",
    when: "Hors des zones sûres",
    text:
      `Un événement peut survenir toutes les ${INCIDENTS.every} s de vol : signal de détresse (un cargo à sauver), ` +
      "cache d'épave parfois piégée, embuscade d'élites.",
  },
  {
    name: "Boss errants",
    when: "Après chaque chapitre",
    text: "Un par zone, une fois son chapitre fini : élite géant à trois affixes et son escorte ; insignes, crédits et pièces.",
  },
  {
    name: "Drone de récolte",
    when: "Même jeu fermé",
    text:
      "Il récolte ferraille et pièces en temps réel. Sa soute couvre " +
      `${DRONE.tiers[0].hours} à ${DRONE.tiers[DRONE.tiers.length - 1].hours} h selon son niveau ; on le décharge à quai.`,
  },
];

export const FAQ: readonly { q: string; a: string }[] = [
  {
    q: "Faut-il créer un compte ?",
    a:
      "Non. La partie est sauvegardée sur l'appareil à chaque amarrage, décollage et mission, et toutes les 10 s. La " +
      "sauvegarde en ligne, sans compte ni e-mail, démarre seule après la première mission réussie.",
  },
  {
    q: "Comment continuer ma partie sur un autre appareil ?",
    a:
      "À quai, le panneau « Sauvegarde en ligne » donne un code de transfert (8 caractères, valable 10 min, à usage " +
      "unique) à saisir sur l'autre appareil, à l'écran titre, dans « Récupérer une partie ». Le code de secours " +
      "(16 caractères, permanent) restaure la partie sur n'importe quel appareil : notez-le.",
  },
  {
    q: "Deux appareils ont joué chacun de leur côté : laquelle garder ?",
    a:
      "Le jeu montre les deux versions (grade, niveau, mission, date) et vous gardez celle que vous voulez. Le serveur " +
      "conserve les 20 dernières révisions.",
  },
  {
    q: "Que se passe-t-il quand mon vaisseau est détruit ?",
    a:
      "Il est remorqué à son port d'attache, la dernière station où il s'est amarré. Soute, XP et niveau sont " +
      `conservés ; la coque revient à ${Math.round(STATION_RULES.respawnHull * 100)} % et se répare au hangar ` +
      `(${STATION_RULES.repairCostPerHull.toLocaleString("fr-FR")} crédit par point). Sans assez de crédits, une ` +
      `réparation d'urgence gratuite la remonte à ${Math.round(STATION_RULES.emergencyHull * 100)} %. On ne perd ` +
      "jamais son vaisseau.",
  },
  {
    q: "Une mission est « verrouillée, niveau requis » : que faire ?",
    a:
      "Chaque mission de la quête demande un niveau minimal. Gagnez de l'XP avec les contrats, les journalières, les " +
      "incidents, l'exploration ou en chassant dans la zone, puis revenez.",
  },
  {
    q: "Pourquoi le saut quantique est-il refusé ?",
    a:
      `En combat, le saut est verrouillé : des tirs échangés il y a moins de ${COMBAT.calm} s, ou un ennemi agressif ` +
      `à moins de ${COMBAT.radius.toLocaleString("fr-FR")} u. Le panneau Navigation affiche alors « Saut verrouillé » ` +
      `et le compte à rebours. La destination doit aussi être connue et à plus de ${JUMP.minDistance} u.`,
  },
  {
    q: "Comment gagner des crédits et des insignes ?",
    a:
      "Les crédits viennent des missions, des contrats, des incidents, des élites nommés et de la vente au quai. Les " +
      "insignes, qui paient les vaisseaux, viennent de la quête, des journalières et de leur série, de l'épave de la " +
      "semaine, des primes nommées, des élites nommés, des boss errants et des reliques.",
  },
  {
    q: "À quoi servent le minerai et l'Atelier ?",
    a:
      `Le minerai, extrait des rochers dès le niveau ${MINING.level} (touche R ou bouton d'action), se vend au quai ou ` +
      "paie les commandes de l'Atelier : consommables de combat (touches 5 à 8) et, sur plan, équipement Mk V. Une " +
      "commande avance en temps réel, même jeu fermé, et se livre où que vous soyez. S'il manque du minerai, la Boutique en vend, cher.",
  },
  {
    q: "Comment aller vite à l'ouest de la carte ?",
    a:
      "Des relais de saut y sont éteints, marqués en orange sur la carte. Volez jusqu'à l'un d'eux et restez à côté " +
      `${WEST_RELAY.time} s : il devient une destination de saut. Préparez-vous, son signal attire des pillards.`,
  },
  {
    q: "Comment changer de vaisseau ?",
    a:
      "Au chantier naval de la cité Lumen, de la Citadelle ou de l'Envers. Chaque vaisseau demande un grade et se paie en " +
      "insignes et en crédits ; un vaisseau acheté reste au hangar et l'on en change à quai.",
  },
  {
    q: "Le jeu avance-t-il quand je ne joue pas ?",
    a:
      "Le drone de récolte travaille en temps réel, jeu fermé compris, jusqu'à ce que sa soute soit pleine. Les " +
      "journalières et les sites cachés changent chaque jour à minuit, heure locale.",
  },
  {
    q: "J'ai fini la quête : et ensuite ?",
    a:
      "Contrats, journalières et leur série, boss errants, élites nommés, incidents en vol, sites cachés du jour, " +
      "reliques de l'Orage, fiefs à tenir et pages d'archives de la Chute : tout se renouvelle.",
  },
  {
    q: "Peut-on jouer sur téléphone ou à la manette ?",
    a:
      "Oui, au doigt sur téléphone, en portrait comme en paysage, et à la manette. Le dernier appareil utilisé prend " +
      "la main ; l'écran « Commandes » les détaille. Sur téléphone, les panneaux Navigation et Quête se replient d'un " +
      "toucher pour dégager l'écran.",
  },
  {
    q: "Peut-on installer le jeu ?",
    a:
      "Oui : bouton « Installer le jeu » à l'écran titre sur Android et sur ordinateur, ou « Partager › Sur l'écran " +
      "d'accueil » dans Safari sur iPhone. Lancé depuis son icône, le jeu s'ouvre en plein écran et démarre même " +
      "sans réseau ; la sauvegarde reste sur l'appareil.",
  },
  {
    q: "Quelles données le jeu envoie-t-il ?",
    a:
      "Si les statistiques sont actives : des événements de jeu anonymes (progression, morts, appareil), sans compte " +
      "ni donnée personnelle ; elles se coupent à l'écran titre ou en pause. La sauvegarde en ligne envoie la partie " +
      "au serveur pour la retrouver ailleurs.",
  },
];
