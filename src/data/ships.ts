/** Ships sold at the shipyards of Lumen, the Citadel and L'Envers, and the outfitter's gear. See docs/game-design.md. */

export type ShipId = "moucheron" | "faucon" | "bastion" | "heron" | "leviathan" | "eclipse";

export interface GunMount {
  x: number;
  y: number;
}

export interface ShipClass {
  id: ShipId;
  name: string;
  role: string;
  pitch: string;
  /** Grade (index in GRADES) needed to buy it. */
  grade: number;
  /** Price, insignia and credits, both spent. */
  insignes: number;
  credits: number;
  /** Multipliers of the pilot's base hull, shield and bolt damage. */
  hull: number;
  shield: number;
  damage: number;
  /** Seconds between two shots. */
  cooldown: number;
  /** Turrets, by position on the hull (u, x to the nose, y to starboard): all fire on each shot. */
  guns: readonly GunMount[];
  /** Bolts per turret and per shot: 2 fires both barrels at once, 1 alternates them. */
  bolts: 1 | 2;
  lockRange: number;
  speed: number;
  accel: number;
  turn: number;
  /** Seconds of afterburner on a full gauge. */
  boost: number;
  /** Radius hit by hostile bolts. */
  radius: number;
  /** Length of the model, u. */
  length: number;
  /** Ore the hold carries, units. */
  hold: number;
}

export const SHIPS: readonly ShipClass[] = [
  {
    id: "moucheron",
    name: "Moucheron",
    role: "Intercepteur léger",
    pitch: "Rapide et fragile : une tourelle, des virages serrés.",
    grade: 0,
    insignes: 0,
    credits: 0,
    hull: 1,
    shield: 1,
    damage: 1,
    cooldown: 0.3,
    guns: [{ x: -4.3, y: 0 }],
    bolts: 1,
    lockRange: 340,
    speed: 160,
    accel: 260,
    turn: 1.8,
    boost: 3.6,
    radius: 16,
    length: 54,
    hold: 40,
  },
  {
    id: "faucon",
    name: "Faucon",
    role: "Chasseur lourd",
    pitch: "Double canon, coque renforcée : il frappe fort de près.",
    grade: 2,
    insignes: 10,
    credits: 2500,
    hull: 1.4,
    shield: 1.2,
    damage: 0.85,
    cooldown: 0.3,
    guns: [{ x: 5, y: 0 }],
    bolts: 2,
    lockRange: 320,
    speed: 152,
    accel: 240,
    turn: 1.65,
    boost: 3,
    radius: 19,
    length: 64,
    hold: 60,
  },
  {
    id: "bastion",
    name: "Bastion",
    role: "Canonnière",
    pitch: "Deux tourelles et une coque lourde : lent, mais il encaisse.",
    grade: 4,
    insignes: 30,
    credits: 8000,
    hull: 2.2,
    shield: 1.6,
    damage: 1,
    cooldown: 0.34,
    guns: [
      { x: 17, y: 0 },
      { x: -19, y: 0 },
    ],
    bolts: 1,
    lockRange: 380,
    speed: 128,
    accel: 180,
    turn: 1.2,
    boost: 2.4,
    radius: 24,
    length: 82,
    hold: 100,
  },
  {
    id: "heron",
    name: "Héron",
    role: "Croiseur d'escorte",
    pitch: "Trois tourelles, une longue portée et un boost généreux : le vaisseau de la ligne.",
    grade: 6,
    insignes: 60,
    credits: 22000,
    hull: 2.7,
    shield: 2.3,
    damage: 1.05,
    cooldown: 0.32,
    guns: [
      { x: 26, y: 0 },
      { x: -2, y: 0 },
      { x: -30, y: 0 },
    ],
    bolts: 1,
    lockRange: 430,
    speed: 150,
    accel: 230,
    turn: 1.4,
    boost: 3.2,
    radius: 26,
    length: 96,
    hold: 90,
  },
  {
    id: "leviathan",
    name: "Léviathan",
    role: "Cuirassé",
    pitch: "Quatre tourelles, une coque de forteresse : lent, mais rien ne l'arrête.",
    grade: 8,
    insignes: 80,
    credits: 45000,
    hull: 3.5,
    shield: 2.9,
    damage: 1.1,
    cooldown: 0.36,
    guns: [
      { x: 32, y: 23.4 },
      { x: 32, y: -23.4 },
      { x: -1, y: 23.4 },
      { x: -1, y: -23.4 },
    ],
    bolts: 1,
    lockRange: 470,
    speed: 120,
    accel: 170,
    turn: 0.95,
    boost: 2.4,
    radius: 32,
    length: 130,
    hold: 150,
  },
  {
    id: "eclipse",
    name: "Éclipse",
    role: "Frégate de l'Amirauté",
    pitch:
      "Trois canons lourds, un bouclier immense et des virages de croiseur : la force du Léviathan, sans sa lenteur.",
    grade: 9,
    insignes: 150,
    credits: 90000,
    hull: 3.1,
    shield: 3.8,
    damage: 1.35,
    cooldown: 0.32,
    guns: [
      { x: 26, y: 0 },
      { x: -10, y: 25 },
      { x: -10, y: -25 },
    ],
    bolts: 1,
    lockRange: 460,
    speed: 150,
    accel: 220,
    turn: 1.35,
    boost: 3.2,
    radius: 29,
    length: 112,
    hold: 120,
  },
];

export const shipClass = (id: ShipId): ShipClass => SHIPS.find((x) => x.id === id) ?? SHIPS[0];

export type GearSlot = "weapon" | "shield" | "engine" | "armor";

export interface GearTier {
  name: string;
  credits: number;
  /** Grade (index in GRADES) needed to buy it. */
  grade: number;
  /** Made at the workshop, not sold at the outfitter. */
  craft?: boolean;
}

export interface GearDef {
  id: GearSlot;
  name: string;
  /** What one level adds, for the outfitter's panel. */
  effect: string;
  /** Bonus per level above Mk I. */
  per: number;
}

/** Levels of every slot: Mk I comes with the ship. */
export const GEAR_TIERS: readonly GearTier[] = [
  { name: "Mk I", credits: 0, grade: 0 },
  { name: "Mk II", credits: 800, grade: 0 },
  { name: "Mk III", credits: 2400, grade: 3 },
  { name: "Mk IV", credits: 6000, grade: 4 },
  /** Made at the workshop from a plan, never sold. */
  { name: "Mk V", credits: 0, grade: 4, craft: true },
];

export const GEAR: readonly GearDef[] = [
  { id: "weapon", name: "Canons", effect: "+12 % de dégâts par niveau", per: 0.12 },
  { id: "shield", name: "Bouclier", effect: "+15 % de capacité et de recharge par niveau", per: 0.15 },
  {
    id: "engine",
    name: "Propulseurs",
    effect: "+6 % de vitesse, +10 % de poussée, de virage et de durée du boost par niveau",
    per: 0.06,
  },
  { id: "armor", name: "Blindage", effect: "+12 % de coque par niveau", per: 0.12 },
];

export const gearDef = (id: GearSlot): GearDef => GEAR.find((g) => g.id === id) ?? GEAR[0];
