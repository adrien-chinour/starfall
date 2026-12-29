import type { Vec } from "../core/math.ts";

export const STATION: Vec = { x: 0, y: 0 };
export const RELAY: Vec = { x: 1500, y: -1100 };
/** Salvagers' outpost in the debris field, second dock and respawn point. */
export const KAPPA: Vec = { x: 3500, y: -2600 };
/** Wreck of the colonial cruiser « Vigilant », guarded by its own turrets. */
export const VIGILANT: Vec = { x: 5600, y: -2000 };
/** Heart of the swarm, lair of its queen, deep in the debris field. */
export const HIVE: Vec = { x: 2200, y: -6900 };
/** Free trade city on the edge of the ash nebula: shipyard, outfitter, market, friendly traffic. */
export const LUMEN: Vec = { x: 6900, y: -3300 };
/** Beacons of the old Lumen network, lit in this order during mission 3.4. */
export const BEACONS: readonly Vec[] = [
  { x: 10400, y: -1200 },
  { x: 11000, y: -4600 },
  { x: 8600, y: -9400 },
];
/** Varek's lair: an asteroid forge hidden deep in the nebula, shielded by three pylons. */
export const FORGE: Vec = { x: 10200, y: -8600 };
/** Distance from the Forge to its shield pylons. */
export const PYLON_RING = 560;
/** Military fortress at the inner edge of the Frontier, on the line held against the fleets of the Abyss. */
export const CITADEL: Vec = { x: 17400, y: -3200 };
/** Relays of the line, held in turn during mission 4.5. */
export const LINE: readonly Vec[] = [
  { x: 19800, y: 1400 },
  { x: 21200, y: -4600 },
  { x: 19000, y: -10200 },
];
/** Minefields laid by the Black Fleet across the Frontier. */
export const MINEFIELDS: readonly Vec[] = [
  { x: 16900, y: 600 },
  { x: 19400, y: -6900 },
  { x: 22300, y: -1200 },
];
/** Anchorage of the cruiser « Hurlant », flagship of the Black Fleet. */
export const HURLANT: Vec = { x: 23600, y: -7400 };
/** The Citadel's lighthouse outpost at the edge of the Abyss, last dock before the Well. */
export const PHARE: Vec = { x: 27800, y: -2400 };
/** Gravity rifts left by the Fall, probed in this order during mission 5.3. */
export const RIFTS: readonly Vec[] = [
  { x: 29800, y: 1800 },
  { x: 31600, y: -5600 },
  { x: 28800, y: -10400 },
];
/** Fragments of what fell, inside the rifts' pull, recovered in this order during mission 5.6. */
export const FRAGMENTS: readonly Vec[] = [
  { x: 30300, y: 1500 },
  { x: 32100, y: -5300 },
  { x: 29300, y: -10700 },
];
/** The Well: the crater where it fell, home of the Watcher, behind a veil held by three sentinels. */
export const WELL: Vec = { x: 35200, y: -4200 };
/** The Quarries: a ring of large asteroids around a mining trading post, in the south of the debris field. */
export const CARRIERES: Vec = { x: -2650, y: 5500 };
/** Its jump relay, dead until a pilot reactivates it, in the ring's opening toward Origine. */
export const CARRIERES_RELAY: Vec = { x: -2216, y: 4599 };
/** Graveyard of the Fleet: whole cruisers broken in two, in the north-west of the ash nebula. */
export const CIMETIERE: Vec = { x: -9000, y: -8600 };
/** Its jump relay, on the side of Origine. */
export const CIMETIERE_RELAY: Vec = { x: -6900, y: -6600 };
/** The Rust's fiefs: four fortified posts Varek's lieutenants kept, in the west of the Frontier. */
export const FIEFS_AT: Vec = { x: -20600, y: -1200 };
export const FIEFS_RELAY: Vec = { x: -16500, y: -3300 };
/** The posts, from the nearest to Origine to the farthest. */
export const FIEF_POSTS = {
  ecluse: { x: -18300, y: -500 },
  grandclou: { x: -20800, y: 1300 },
  scorie: { x: -21200, y: -3800 },
  briselame: { x: -23500, y: -1100 },
} as const satisfies Record<string, Vec>;
/** The Storm: an ion tempest in the south of the Frontier, its relay on the edge, toward Origine. */
export const ORAGE: Vec = { x: -7600, y: 20000 };
export const ORAGE_RELAY: Vec = { x: -6002, y: 15792 };
/** Distance from the Well to its sentinels. */
export const SENTINEL_RING = 640;

/** The Mirror: the east of the Abyss turned about Origine, point for point. Its heart faces the Well. */
const across = (p: Vec): Vec => ({ x: -p.x, y: -p.y });
export const MIROIR: Vec = across(WELL);
/** L'Envers, the city that faces the Phare: empty, perfect, its lantern still on. Chapter 6 takes place around it. */
export const ENVERS: Vec = across(PHARE);
/** The Vigilant as it was before the Fall, whole, moored at the end of the city's north jetty; read in mission 6.4. */
export const GHOST: Vec = { x: ENVERS.x, y: ENVERS.y - 1400 };
/** Prisms broken in mission 6.3: one across each way into the city, two by two. */
export const PRISMS: readonly Vec[] = [
  [1500, 1350],
  [-1500, 1350],
  [-1500, -1350],
  [1500, -1350],
].map(([x, y]) => ({ x: ENVERS.x + x, y: ENVERS.y + y }));
/** Dead sentinels west of the city, across the way to the heart, lit again in this order during mission 6.6. */
export const MIRROR_SENTINELS: readonly Vec[] = [0.5, -0.5, 0].map((o) => {
  const a = Math.atan2(MIROIR.y - ENVERS.y, MIROIR.x - ENVERS.x) + o;
  return { x: ENVERS.x + Math.cos(a) * 2600, y: ENVERS.y + Math.sin(a) * 2600 };
});

export type MissionKind =
  | "drone"
  | "scrap"
  | "reach"
  | "boss"
  | "edge"
  | "dock"
  | "salvage"
  | "turret"
  | "blackbox"
  | "nest"
  | "stalker"
  | "frigate"
  | "beacon"
  | "pylon"
  | "mine"
  | "lancer"
  | "jammer"
  | "hold"
  | "bomber"
  | "shard"
  | "probe"
  | "wraith"
  | "sentinel"
  | "fragment"
  | "double"
  | "prism"
  | "log"
  | "defend"
  | "relight";

export interface BossSpec {
  kind: "raider" | "queen" | "varek" | "hurlant" | "watcher" | "other";
  name: string;
  /** Where it appears, once the player comes within `trigger`. */
  at: Vec;
  trigger: number;
  level: number;
  hp: number;
  elite: boolean;
}

export interface Mission {
  id: string;
  chapter: number;
  name: string;
  level: number;
  text: string;
  goal: number;
  kind: MissionKind;
  at?: Vec;
  boss?: BossSpec;
  /** Station to dock at, for a dock mission. */
  station?: StationId;
  /** Unlocked when the mission is done: the salvage beam, or the Forge as a jump destination. */
  unlock?: "beam" | "forge";
  xp: number;
  credits: number;
  insignes: number;
}

export const QUEST: readonly Mission[] = [
  {
    id: "1.1",
    chapter: 1,
    name: "Premier vol",
    level: 1,
    text: "Détruire 3 drones",
    goal: 3,
    kind: "drone",
    xp: 40,
    credits: 60,
    insignes: 0,
  },
  {
    id: "1.2",
    chapter: 1,
    name: "Ferraille et poussière",
    level: 2,
    text: "Récupérer 15 ferrailles",
    goal: 15,
    kind: "scrap",
    xp: 60,
    credits: 80,
    insignes: 0,
  },
  {
    id: "1.3",
    chapter: 1,
    name: "Le signal coupé",
    level: 3,
    text: "Rejoindre le relais Sigma",
    goal: 1,
    kind: "reach",
    at: RELAY,
    xp: 100,
    credits: 120,
    insignes: 1,
  },
  {
    id: "1.4",
    chapter: 1,
    name: "La Rouille",
    level: 4,
    text: "Abattre le pillard « Croc »",
    goal: 1,
    kind: "boss",
    boss: {
      kind: "raider",
      name: "Croc",
      at: { x: RELAY.x + 170, y: RELAY.y - 120 },
      trigger: 1100,
      level: 5,
      hp: 1.6,
      elite: true,
    },
    xp: 160,
    credits: 200,
    insignes: 2,
  },
  {
    id: "1.5",
    chapter: 1,
    name: "Le passage",
    level: 5,
    text: "Atteindre le Champ de débris",
    goal: 1,
    kind: "edge",
    xp: 250,
    credits: 300,
    insignes: 3,
  },
  {
    id: "2.1",
    chapter: 2,
    name: "Le cimetière",
    level: 5,
    text: "S'amarrer à l'avant-poste Kappa",
    goal: 1,
    kind: "dock",
    station: "kappa",
    at: KAPPA,
    unlock: "beam",
    xp: 300,
    credits: 300,
    insignes: 2,
  },
  {
    id: "2.2",
    chapter: 2,
    name: "Récupérateurs",
    level: 6,
    text: "Récupérer 4 épaves au rayon",
    goal: 4,
    kind: "salvage",
    xp: 400,
    credits: 350,
    insignes: 2,
  },
  {
    id: "2.3",
    chapter: 2,
    name: "Tourelles mortes",
    level: 7,
    text: "Détruire 3 tourelles abandonnées",
    goal: 3,
    kind: "turret",
    xp: 500,
    credits: 400,
    insignes: 3,
  },
  {
    id: "2.4",
    chapter: 2,
    name: "La boîte noire",
    level: 8,
    text: "Récupérer la boîte noire du « Vigilant »",
    goal: 1,
    kind: "blackbox",
    at: VIGILANT,
    xp: 650,
    credits: 500,
    insignes: 3,
  },
  {
    id: "2.5",
    chapter: 2,
    name: "Le nid",
    level: 9,
    text: "Détruire 2 nids d'essaim",
    goal: 2,
    kind: "nest",
    xp: 800,
    credits: 600,
    insignes: 4,
  },
  {
    id: "2.6",
    chapter: 2,
    name: "La Reine",
    level: 11,
    text: "Abattre la Reine de l'essaim",
    goal: 1,
    kind: "boss",
    at: HIVE,
    boss: { kind: "queen", name: "Reine de l'essaim", at: HIVE, trigger: 1300, level: 11, hp: 1, elite: false },
    xp: 1200,
    credits: 1000,
    insignes: 6,
  },
  {
    id: "3.1",
    chapter: 3,
    name: "Le voile",
    level: 11,
    text: "Rejoindre la cité Lumen",
    goal: 1,
    kind: "dock",
    station: "lumen",
    at: LUMEN,
    xp: 1500,
    credits: 1200,
    insignes: 4,
  },
  {
    id: "3.2",
    chapter: 3,
    name: "Échos",
    level: 12,
    text: "Abattre 4 chasseurs furtifs dans la nébuleuse",
    goal: 4,
    kind: "stalker",
    xp: 1700,
    credits: 1300,
    insignes: 4,
  },
  {
    id: "3.3",
    chapter: 3,
    name: "Le convoi",
    level: 13,
    text: "Détruire 2 frégates de la Rouille",
    goal: 2,
    kind: "frigate",
    xp: 1900,
    credits: 1500,
    insignes: 5,
  },
  {
    id: "3.4",
    chapter: 3,
    name: "Les balises",
    level: 14,
    text: "Rallumer les 3 balises du réseau Lumen",
    goal: 3,
    kind: "beacon",
    unlock: "forge",
    xp: 2200,
    credits: 1700,
    insignes: 5,
  },
  {
    id: "3.5",
    chapter: 3,
    name: "La Forge",
    level: 16,
    text: "Détruire les 3 pylônes du bouclier de la Forge",
    goal: 3,
    kind: "pylon",
    at: FORGE,
    xp: 2500,
    credits: 2000,
    insignes: 6,
  },
  {
    id: "3.6",
    chapter: 3,
    name: "Varek",
    level: 17,
    text: "Abattre Varek, chef de la Rouille",
    goal: 1,
    kind: "boss",
    at: FORGE,
    boss: {
      kind: "varek",
      name: "Varek",
      at: { x: FORGE.x - 260, y: FORGE.y + 300 },
      trigger: 1300,
      level: 18,
      hp: 1,
      elite: false,
    },
    xp: 3000,
    credits: 3000,
    insignes: 8,
  },
  {
    id: "4.1",
    chapter: 4,
    name: "La Citadelle",
    level: 18,
    text: "Rejoindre la Citadelle, sur la Frontière",
    goal: 1,
    kind: "dock",
    station: "citadel",
    at: CITADEL,
    xp: 3200,
    credits: 2500,
    insignes: 6,
  },
  {
    id: "4.2",
    chapter: 4,
    name: "Champ de mines",
    level: 19,
    text: "Détruire 6 mines de l'Escadre noire",
    goal: 6,
    kind: "mine",
    xp: 3400,
    credits: 2600,
    insignes: 6,
  },
  {
    id: "4.3",
    chapter: 4,
    name: "Escadrilles",
    level: 20,
    text: "Abattre 8 lanciers de l'Escadre noire",
    goal: 8,
    kind: "lancer",
    xp: 3800,
    credits: 2800,
    insignes: 7,
  },
  {
    id: "4.4",
    chapter: 4,
    name: "Silence radio",
    level: 21,
    text: "Détruire 3 brouilleurs",
    goal: 3,
    kind: "jammer",
    xp: 4200,
    credits: 3000,
    insignes: 7,
  },
  {
    id: "4.5",
    chapter: 4,
    name: "Tenir la ligne",
    level: 22,
    text: "Tenir les 3 relais de la ligne, 25 s chacun",
    goal: 3,
    kind: "hold",
    xp: 4800,
    credits: 3400,
    insignes: 8,
  },
  {
    id: "4.6",
    chapter: 4,
    name: "Les bombardiers",
    level: 23,
    text: "Abattre 4 bombardiers",
    goal: 4,
    kind: "bomber",
    xp: 5200,
    credits: 3800,
    insignes: 8,
  },
  {
    id: "4.7",
    chapter: 4,
    name: "Le Hurlant",
    level: 25,
    text: "Abattre le croiseur « Hurlant »",
    goal: 1,
    kind: "boss",
    at: HURLANT,
    boss: {
      kind: "hurlant",
      name: "Hurlant",
      at: HURLANT,
      trigger: 1400,
      level: 26,
      hp: 1,
      elite: false,
    },
    xp: 6500,
    credits: 6000,
    insignes: 12,
  },
  {
    id: "5.1",
    chapter: 5,
    name: "Le Phare",
    level: 26,
    text: "Rejoindre le Phare, au bord de l'Abysse",
    goal: 1,
    kind: "dock",
    station: "phare",
    at: PHARE,
    xp: 7000,
    credits: 6500,
    insignes: 10,
  },
  {
    id: "5.2",
    chapter: 5,
    name: "Éclats",
    level: 27,
    text: "Briser 12 éclats",
    goal: 12,
    kind: "shard",
    xp: 7600,
    credits: 7000,
    insignes: 10,
  },
  {
    id: "5.3",
    chapter: 5,
    name: "Les failles",
    level: 28,
    text: "Sonder les 3 failles, 8 s au plus près du cœur",
    goal: 3,
    kind: "probe",
    xp: 8400,
    credits: 7500,
    insignes: 11,
  },
  {
    id: "5.4",
    chapter: 5,
    name: "Spectres",
    level: 29,
    text: "Abattre 5 spectres",
    goal: 5,
    kind: "wraith",
    xp: 9200,
    credits: 8000,
    insignes: 11,
  },
  {
    id: "5.5",
    chapter: 5,
    name: "Les sentinelles",
    level: 30,
    text: "Détruire les 3 sentinelles du Puits",
    goal: 3,
    kind: "sentinel",
    at: WELL,
    xp: 10000,
    credits: 8500,
    insignes: 12,
  },
  {
    id: "5.6",
    chapter: 5,
    name: "Ce qui reste",
    level: 31,
    text: "Récupérer les 3 fragments, dans les failles",
    goal: 3,
    kind: "fragment",
    xp: 11000,
    credits: 9000,
    insignes: 12,
  },
  {
    id: "5.7",
    chapter: 5,
    name: "Le Veilleur",
    level: 33,
    text: "Abattre le Veilleur, au fond du Puits",
    goal: 1,
    kind: "boss",
    at: WELL,
    boss: {
      kind: "watcher",
      name: "Veilleur",
      at: WELL,
      trigger: 1500,
      level: 34,
      hp: 1,
      elite: false,
    },
    xp: 14000,
    credits: 15000,
    insignes: 25,
  },
  {
    id: "6.1",
    chapter: 6,
    name: "Le second feu",
    level: 34,
    text: "Rejoindre l'Envers, à l'ouest de l'Abysse",
    goal: 1,
    kind: "dock",
    station: "envers",
    at: ENVERS,
    xp: 14000,
    credits: 12000,
    insignes: 12,
  },
  {
    id: "6.2",
    chapter: 6,
    name: "Reflets",
    level: 35,
    text: "Abattre 6 reflets autour de l'Envers",
    goal: 6,
    kind: "double",
    xp: 15000,
    credits: 12500,
    insignes: 12,
  },
  {
    id: "6.3",
    chapter: 6,
    name: "Les prismes",
    level: 36,
    text: "Briser les 4 prismes, à revers",
    goal: 4,
    kind: "prism",
    xp: 16500,
    credits: 13000,
    insignes: 13,
  },
  {
    id: "6.4",
    chapter: 6,
    name: "Le Vigilant, intact",
    level: 37,
    text: "Copier le journal du Vigilant, à quai au nord",
    goal: 1,
    kind: "log",
    at: GHOST,
    xp: 18000,
    credits: 14000,
    insignes: 13,
  },
  {
    id: "6.5",
    chapter: 6,
    name: "Tenir l'Envers",
    level: 38,
    text: "Repousser 3 vagues autour de l'Envers",
    goal: 3,
    kind: "defend",
    at: ENVERS,
    xp: 20000,
    credits: 15000,
    insignes: 14,
  },
  {
    id: "6.6",
    chapter: 6,
    name: "Qui garde les sentinelles",
    level: 40,
    text: "Rallumer les 3 sentinelles, à l'ouest",
    goal: 3,
    kind: "relight",
    xp: 24000,
    credits: 16000,
    insignes: 15,
  },
  {
    id: "6.7",
    chapter: 6,
    name: "L'Autre",
    level: 41,
    text: "Abattre l'Autre, au cœur du Miroir",
    goal: 1,
    kind: "boss",
    at: MIROIR,
    boss: {
      kind: "other",
      name: "L'Autre",
      at: MIROIR,
      trigger: 1300,
      level: 42,
      hp: 1,
      elite: false,
    },
    xp: 30000,
    credits: 25000,
    insignes: 30,
  },
];

export interface Chapter {
  name: string;
  zone: string;
  levels: string;
  pitch: string;
  boss: string;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    name: "Le cadet",
    zone: "Ceinture d'Origine",
    levels: "1 à 5",
    pitch: "Premier vol, un relais muet, et la Rouille qui rôde autour de la station.",
    boss: "« Croc », pillard de la Rouille",
  },
  {
    name: "Les épaves de la Chute",
    zone: "Champ de débris",
    levels: "5 à 11",
    pitch: "La boîte noire d'un croiseur colonial révèle que la Chute n'était pas un accident.",
    boss: "la Reine de l'essaim",
  },
  {
    name: "Dans la cendre",
    zone: "Nébuleuse Cendre",
    levels: "11 à 18",
    pitch: "Remonter la piste de la Rouille jusqu'à son repaire, là où les radars mentent.",
    boss: "Varek, chef de la Rouille",
  },
  {
    name: "La ligne",
    zone: "Frontière",
    levels: "18 à 26",
    pitch: "Tenir la ligne de la Citadelle face à l'Escadre noire, sortie de l'Abysse.",
    boss: "le croiseur « Hurlant »",
  },
  {
    name: "Ce qui est tombé",
    zone: "L'Abysse",
    levels: "26 à 34",
    pitch: "Descendre là d'où est venue la Chute, et éteindre ce qui y veille encore.",
    boss: "le Veilleur",
  },
  {
    name: "Le Miroir",
    zone: "L'Abysse, à l'ouest",
    levels: "34 à 42",
    pitch: "Le Phare s'appelle lui-même depuis l'autre bord du système. Ce que gardait le Veilleur n'est plus gardé.",
    boss: "l'Autre",
  },
];

export type DestId =
  | "origin"
  | "sigma"
  | "kappa"
  | "vigilant"
  | "lumen"
  | "forge"
  | "citadel"
  | "phare"
  | "envers"
  | "carrieres"
  | "cimetiere"
  | "fiefs"
  | "orage"
  | FiefId;

export type FiefId = keyof typeof FIEF_POSTS;

export interface Destination {
  id: DestId;
  name: string;
  /** Jump arrival point. */
  at: Vec;
  /** Coming this close to `near` reveals the destination. */
  near: Vec;
  reveal: number;
  /** Served by a dead relay: known once reactivated (game/regions.ts), not on approach. */
  relay?: boolean;
  /** A post of the Fiefs: known as long as the pilot holds it (game/fiefs.ts). */
  fief?: boolean;
}

const FIEF_NAMES: Record<FiefId, string> = {
  ecluse: "L'Écluse",
  grandclou: "Grand-Clou",
  scorie: "La Scorie",
  briselame: "Brise-Lame",
};
const FIEF_IDS = Object.keys(FIEF_POSTS) as FiefId[];

export const DESTINATIONS: readonly Destination[] = [
  { id: "origin", name: "Station Origine", at: { x: 0, y: 300 }, near: STATION, reveal: 0 },
  { id: "sigma", name: "Relais Sigma", at: { x: RELAY.x, y: RELAY.y + 140 }, near: RELAY, reveal: 560 },
  { id: "kappa", name: "Avant-poste Kappa", at: { x: KAPPA.x, y: KAPPA.y + 300 }, near: KAPPA, reveal: 620 },
  {
    id: "vigilant",
    name: "Épave du Vigilant",
    at: { x: VIGILANT.x - 640, y: VIGILANT.y + 380 },
    near: VIGILANT,
    reveal: 900,
  },
  { id: "lumen", name: "Cité Lumen", at: { x: LUMEN.x, y: LUMEN.y + 1000 }, near: LUMEN, reveal: 1800 },
  { id: "forge", name: "La Forge", at: { x: FORGE.x - 1300, y: FORGE.y + 900 }, near: FORGE, reveal: 1500 },
  { id: "citadel", name: "La Citadelle", at: { x: CITADEL.x, y: CITADEL.y + 800 }, near: CITADEL, reveal: 1600 },
  { id: "phare", name: "Le Phare", at: { x: PHARE.x, y: PHARE.y + 700 }, near: PHARE, reveal: 1600 },
  { id: "envers", name: "L'Envers", at: { x: ENVERS.x, y: ENVERS.y + 1000 }, near: ENVERS, reveal: 1800 },
  {
    id: "carrieres",
    name: "Les Carrières",
    at: { x: CARRIERES_RELAY.x, y: CARRIERES_RELAY.y + 140 },
    near: CARRIERES_RELAY,
    reveal: 0,
    relay: true,
  },
  {
    id: "cimetiere",
    name: "Cimetière de la Flotte",
    at: { x: CIMETIERE_RELAY.x, y: CIMETIERE_RELAY.y + 140 },
    near: CIMETIERE_RELAY,
    reveal: 0,
    relay: true,
  },
  {
    id: "fiefs",
    name: "Fiefs de la Rouille",
    at: { x: FIEFS_RELAY.x, y: FIEFS_RELAY.y + 140 },
    near: FIEFS_RELAY,
    reveal: 0,
    relay: true,
  },
  {
    id: "orage",
    name: "L'Orage",
    at: { x: ORAGE_RELAY.x, y: ORAGE_RELAY.y + 140 },
    near: ORAGE_RELAY,
    reveal: 0,
    relay: true,
  },
  ...FIEF_IDS.map((id): Destination => ({
    id,
    name: FIEF_NAMES[id],
    at: { x: FIEF_POSTS[id].x, y: FIEF_POSTS[id].y + 430 },
    near: FIEF_POSTS[id],
    reveal: 0,
    fief: true,
  })),
];

export type StationId = "origin" | "kappa" | "lumen" | "citadel" | "phare" | "envers" | "comptoir" | FiefId;

export interface StationDef {
  id: StationId;
  name: string;
  subtitle: string;
  at: Vec;
  /** Turret coverage: hostiles inside are shot down. */
  guard: number;
  /** No roaming foe appears this close. */
  safe: number;
  /** Shipyard and outfitter. */
  city: boolean;
  /** Where a docked ship rests, relative to the station. */
  berth: Vec;
  /** Docking happens inside this distance from the station's center. */
  dock: number;
  /** Jump destination that serves the station. */
  dest: DestId;
  /** A post of the Fiefs: a station only while the pilot holds it. */
  fief?: FiefId;
}

export const STATIONS: readonly StationDef[] = [
  {
    id: "origin",
    name: "Station Origine",
    subtitle: "Ceinture d'Origine · zone sûre, tourelles de défense actives",
    at: STATION,
    guard: 520,
    safe: 650,
    city: false,
    berth: { x: 0, y: 150 },
    dock: 260,
    dest: "origin",
  },
  {
    id: "kappa",
    name: "Avant-poste Kappa",
    subtitle: "Champ de débris · récupérateurs et ferrailleurs, tourelles actives",
    at: KAPPA,
    guard: 440,
    safe: 650,
    city: false,
    berth: { x: 0, y: 130 },
    dock: 260,
    dest: "kappa",
  },
  {
    id: "lumen",
    name: "Cité Lumen",
    subtitle: "Lisière de la Nébuleuse Cendre · cité marchande, chantier naval et équipementier",
    at: LUMEN,
    guard: 1250,
    safe: 1600,
    city: true,
    berth: { x: 0, y: 420 },
    dock: 500,
    dest: "lumen",
  },
  {
    id: "citadel",
    name: "La Citadelle",
    subtitle: "Frontière · forteresse de la ligne, chantier naval militaire et équipementier",
    at: CITADEL,
    guard: 820,
    safe: 1200,
    city: true,
    berth: { x: 0, y: 260 },
    dock: 340,
    dest: "citadel",
  },
  {
    id: "phare",
    name: "Le Phare",
    subtitle: "Abysse · avant-poste de la Citadelle, dernier feu avant le Puits",
    at: PHARE,
    guard: 600,
    safe: 900,
    city: false,
    berth: { x: 0, y: 200 },
    dock: 300,
    dest: "phare",
  },
  {
    id: "envers",
    name: "L'Envers",
    subtitle: "Abysse · la cité d'en face, chantier naval et équipementier, sans personne",
    at: ENVERS,
    guard: 1100,
    safe: 1300,
    city: true,
    berth: { x: 0, y: 420 },
    dock: 500,
    dest: "envers",
  },
  {
    id: "comptoir",
    name: "Comptoir des Carrières",
    subtitle: "Champ de débris · comptoir minier, minerai acheté au-dessus du cours",
    at: CARRIERES,
    guard: 440,
    safe: 650,
    city: false,
    berth: { x: 0, y: 150 },
    dock: 280,
    dest: "carrieres",
  },
  ...FIEF_IDS.map((id): StationDef => ({
    id,
    name: FIEF_NAMES[id],
    subtitle: "Frontière · fief pris à la Rouille, quai et tribut tant que vous le tenez",
    at: FIEF_POSTS[id],
    guard: 460,
    safe: 1100,
    city: false,
    berth: { x: 0, y: 170 },
    dock: 280,
    dest: id,
    fief: id,
  })),
];

export const stationDef = (id: StationId): StationDef => STATIONS.find((x) => x.id === id) ?? STATIONS[0];
