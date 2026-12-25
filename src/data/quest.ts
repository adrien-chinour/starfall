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
  | "bomber";

export interface BossSpec {
  kind: "raider" | "queen" | "varek" | "hurlant";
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
    levels: "31 et plus",
    pitch: "Descendre là d'où est venue la Chute.",
    boss: "inconnu",
  },
];

export type DestId = "origin" | "sigma" | "kappa" | "vigilant" | "lumen" | "forge" | "citadel";

export interface Destination {
  id: DestId;
  name: string;
  /** Jump arrival point. */
  at: Vec;
  /** Coming this close to `near` reveals the destination. */
  near: Vec;
  reveal: number;
}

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
];

export type StationId = "origin" | "kappa" | "lumen" | "citadel";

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
];

export const stationDef = (id: StationId): StationDef => STATIONS.find((x) => x.id === id) ?? STATIONS[0];
