import type { Vec } from "../core/math.ts";

export const STATION: Vec = { x: 0, y: 0 };
export const RELAY: Vec = { x: 1500, y: -1100 };

export type MissionKind = "drone" | "scrap" | "reach" | "boss" | "edge";

export interface Mission {
  id: string;
  name: string;
  level: number;
  text: string;
  goal: number;
  kind: MissionKind;
  at?: Vec;
  xp: number;
  credits: number;
  insignes: number;
}

export const QUEST: readonly Mission[] = [
  {
    id: "1.1",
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
    name: "La Rouille",
    level: 4,
    text: "Abattre le pillard « Croc »",
    goal: 1,
    kind: "boss",
    xp: 160,
    credits: 200,
    insignes: 2,
  },
  {
    id: "1.5",
    name: "Le passage",
    level: 5,
    text: "Atteindre le Champ de débris",
    goal: 1,
    kind: "edge",
    xp: 250,
    credits: 300,
    insignes: 3,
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
    levels: "6 à 12",
    pitch: "La boîte noire d'un croiseur colonial révèle que la Chute n'était pas un accident.",
    boss: "la Reine de l'essaim",
  },
  {
    name: "Dans la cendre",
    zone: "Nébuleuse Cendre",
    levels: "13 à 20",
    pitch: "Remonter la piste de la Rouille jusqu'à son repaire, là où les radars mentent.",
    boss: "Varek, chef de la Rouille",
  },
  {
    name: "La ligne",
    zone: "Frontière",
    levels: "21 à 30",
    pitch: "Tenir la ligne de balises face aux escadres qui sortent de l'Abysse.",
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

export type DestId = "origin" | "sigma";

export interface Destination {
  id: DestId;
  name: string;
  at: Vec;
}

export const DESTINATIONS: readonly Destination[] = [
  { id: "origin", name: "Station Origine", at: { x: 0, y: 300 } },
  { id: "sigma", name: "Relais Sigma", at: { x: RELAY.x, y: RELAY.y + 140 } },
];
