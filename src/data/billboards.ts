/**
 * Advertising billboards of the system: real signs in 3D, planted under the flight plane, so that ships fly over them.
 * Invented brands only. Drawn by render/billboards.ts, never simulated.
 */
import type { Vec } from "../core/math.ts";
import { CITADEL, KAPPA, LINE, LUMEN, PHARE, RELAY, STATION, VIGILANT, WELL } from "./quest.ts";
import type { ShipId } from "./ships.ts";

/** What stands on the sign's shelf, turning: a small model, or a ship of the shipyards. */
export type PropKind =
  | "donut"
  | "noodles"
  | "mug"
  | "heart"
  | "umbrella"
  | "tank"
  | "moon"
  | "pin"
  | "spray"
  | { ship: ShipId };

export interface Ad {
  title: string;
  /** Slogan, one or two lines. */
  lines: readonly string[];
  /** Background, from top to bottom, then the title's and the slogan's colours. */
  bg: readonly [string, string];
  ink: string;
  sub: string;
  prop: PropKind;
}

export const ADS = {
  donut: {
    title: "Donut Orbital",
    lines: ["Le seul trou noir", "avec un glaçage"],
    bg: ["#ff5fa2", "#8a1c6b"],
    ink: "#fff3d6",
    sub: "#ffe08a",
    prop: "donut",
  },
  nouilles: {
    title: "Chez Momo",
    lines: ["Nouilles en apesanteur", "Ouvert 37 h / 24"],
    bg: ["#d8322a", "#5c0d12"],
    ink: "#ffe9b0",
    sub: "#ffffff",
    prop: "noodles",
  },
  cafe: {
    title: "Café Supernova",
    lines: ["9 g de caféine.", "Par gorgée."],
    bg: ["#5a3218", "#1d0d06"],
    ink: "#ffc46b",
    sub: "#f5e6d3",
    prop: "mug",
  },
  rencontre: {
    title: "Sonde & Cœur",
    lines: ["Quelqu'un capte", "enfin votre signal"],
    bg: ["#7a3df0", "#2a0f63"],
    ink: "#ffd1ec",
    sub: "#ffffff",
    prop: "heart",
  },
  assurance: {
    title: "Dernier Souffle",
    lines: ["Assurance coque.", "Abattu ? On en reparle."],
    bg: ["#0f6fae", "#072a4a"],
    ink: "#ffffff",
    sub: "#9fe0ff",
    prop: "umbrella",
  },
  oxygene: {
    title: "Oxygène Premium",
    lines: ["Respirez.", "Dès 9,99 crédits."],
    bg: ["#14b8a0", "#064a48"],
    ink: "#f2fffb",
    sub: "#fff1a8",
    prop: "tank",
  },
  motel: {
    title: "Motel du Vide",
    lines: ["Chambres avec vue.", "Rien que la vue."],
    bg: ["#26357e", "#0b1034"],
    ink: "#ffe48a",
    sub: "#c9d4ff",
    prop: "moon",
  },
  perdu: {
    title: "Vous êtes ici",
    lines: ["Où exactement ?", "Achetez la carte."],
    bg: ["#f2a51f", "#8c4a06"],
    ink: "#231302",
    sub: "#fff6df",
    prop: "pin",
  },
  antirouille: {
    title: "Rouille-Stop",
    lines: ["Décapant pour coques", "et pour pirates"],
    bg: ["#e0671c", "#4f1d08"],
    ink: "#fff0dc",
    sub: "#ffd58a",
    prop: "spray",
  },
  occasion: {
    title: "Moucheron d'occasion",
    lines: ["Première main.", "Enfin, presque."],
    bg: ["#f0c419", "#a35c05"],
    ink: "#201503",
    sub: "#3a2204",
    prop: { ship: "moucheron" },
  },
  chantier: {
    title: "Léviathan",
    lines: ["Il ne rentre pas", "dans le garage"],
    bg: ["#0e7c78", "#052c36"],
    ink: "#d9fff6",
    sub: "#ffd27a",
    prop: { ship: "leviathan" },
  },
  militaire: {
    title: "Engagez-vous",
    lines: ["Voyez l'Abysse.", "Revenez, si possible."],
    bg: ["#8f1f1a", "#2b0d0d"],
    ink: "#ffe0b0",
    sub: "#ffb74d",
    prop: { ship: "heron" },
  },
  bienvenue: {
    title: "Cité Lumen",
    lines: ["Bienvenue !", "Gardez vos crédits prêts"],
    bg: ["#128a86", "#083040"],
    ink: "#eafffb",
    sub: "#ffd27a",
    prop: { ship: "faucon" },
  },
  derniere: {
    title: "Demi-tour ?",
    lines: ["Dernier donut", "avant le Puits"],
    bg: ["#ff5fa2", "#3a1060"],
    ink: "#ffffff",
    sub: "#ffe08a",
    prop: "donut",
  },
} as const satisfies Record<string, Ad>;

export type AdId = keyof typeof ADS;

export interface Billboard extends Vec {
  ad: AdId;
  /** What carries it: a buoy with solar wings, a rock it is bolted to, or a lattice mast in a city. */
  base: "buoy" | "rock" | "mast";
  /** Rotation around the vertical, rad: 0 faces the camera. */
  turn: number;
  size: number;
  /** Battered: it leans and its screen flickers. */
  worn?: boolean;
}

const near = (
  p: Vec,
  dx: number,
  dy: number,
  ad: AdId,
  base: Billboard["base"],
  turn: number,
  size = 1,
  worn = false,
): Billboard => ({ x: p.x + dx, y: p.y + dy, ad, base, turn, size, worn });

export const BILLBOARDS: readonly Billboard[] = [
  // Around Origine, and on the way to Sigma, then Kappa.
  near(STATION, 430, 330, "donut", "buoy", -0.2),
  near(STATION, -480, 120, "occasion", "buoy", 0.25),
  near(STATION, 330, -520, "cafe", "rock", -0.1),
  near(STATION, -260, 900, "assurance", "buoy", 0.15),
  near(RELAY, -520, 330, "perdu", "buoy", 0.2),
  near(RELAY, 330, 260, "rencontre", "rock", -0.25),
  near(RELAY, 1050, -700, "motel", "buoy", 0.1),
  // Kappa and the debris field.
  near(KAPPA, -430, 260, "antirouille", "rock", 0.2),
  near(KAPPA, 420, 120, "nouilles", "buoy", -0.25),
  near(KAPPA, 1000, 60, "oxygene", "rock", 0.3, 1, true),
  near(VIGILANT, -760, 640, "assurance", "rock", 0.3, 1, true),
  near(VIGILANT, 620, -520, "motel", "buoy", -0.2, 1, true),
  // Lumen: the approach, then the roofs of the city.
  near(LUMEN, 270, 1330, "bienvenue", "buoy", -0.18, 1.2),
  near(LUMEN, -290, 1240, "donut", "buoy", 0.2),
  near(LUMEN, -330, 1700, "nouilles", "buoy", 0.12),
  near(LUMEN, 330, 1760, "rencontre", "buoy", -0.22),
  near(LUMEN, 205, 330, "chantier", "mast", -0.2),
  near(LUMEN, -200, 310, "nouilles", "mast", 0.35, 0.85),
  near(LUMEN, 400, 190, "cafe", "mast", -0.45, 0.9),
  near(LUMEN, -470, 380, "oxygene", "mast", 0.3, 0.8),
  near(LUMEN, 330, -230, "motel", "mast", -0.15, 0.9),
  near(LUMEN, -200, -350, "donut", "mast", 0.2),
  near(LUMEN, -640, -160, "occasion", "mast", 0.4, 0.9),
  near(LUMEN, 1050, -300, "perdu", "buoy", -0.4),
  // The nebula and the road to the Citadel.
  near(LUMEN, 2500, 700, "cafe", "rock", 0.2, 1, true),
  near(LUMEN, 5200, 300, "assurance", "rock", -0.2, 1, true),
  near(CITADEL, 300, 730, "militaire", "buoy", -0.15, 1.1),
  near(CITADEL, -420, 640, "nouilles", "buoy", 0.25),
  near(CITADEL, 720, 160, "antirouille", "buoy", -0.35),
  near(LINE[0], -460, 380, "rencontre", "rock", 0.2, 1, true),
  // The Phare, and one last sign before the Well.
  near(PHARE, 420, 480, "motel", "buoy", -0.2),
  near(PHARE, -470, 360, "oxygene", "buoy", 0.25),
  near(WELL, -1250, 420, "derniere", "rock", 0.15),
];
