/** Game rules in numbers. Units: u (world), seconds. See docs/game-design.md. */
export const PLAYER = {
  length: 54,
  maxSpeed: 160,
  accel: 260,
  turn: 1.8,
  lockRange: 340,
  fireCooldown: 0.3,
  boltSpeed: 620,
  boltLife: 1,
  turretOffset: -4.3,
  turretTurn: 3.2,
  radius: 16,
  baseHull: 100,
  hullPerLevel: 12,
  baseShield: 60,
  shieldPerLevel: 6,
  shieldDelay: 2.5,
  shieldRegen: 16,
  orbitRange: 200,
  keepRange: 320,
  startCredits: 50,
} as const;

export const boltDamage = (lv: number): number => 9 * 1.1 ** (lv - 1);
export const xpNeeded = (lv: number): number => Math.round(40 * lv ** 1.5);
export const foeScale = (lv: number): number => 1.18 ** (lv - 1);

export const FOES = {
  drone: { hp: 22, speed: 110, radius: 14, xp: 6, contact: 10, aggro: 280, length: 30 },
  raider: { hp: 46, keep: 180, fireRange: 300, boltSpeed: 220, bolt: 4, radius: 19, xp: 10, aggro: 310, length: 46 },
} as const;

export const WORLD = {
  seed: 42,
  rocks: 320,
  spawnEvery: 0.5,
  spawnMin: 760,
  spawnSpread: 300,
  safeRadius: 650,
  despawn: 2000,
  eliteChance: 0.04,
  magnet: 150,
  pickup: 16,
} as const;

export const STATION_RULES = {
  dockRadius: 260,
  undockRadius: 340,
  respawnDelay: 2.4,
  respawnHull: 0.25,
  repairCostPerHull: 0.5,
  emergencyHull: 0.5,
  scrapPrice: 2,
} as const;

export const JUMP = {
  charge: 3,
  maxSpeed: 2600,
  accel: 4000,
  blockRadius: 400,
  minDistance: 500,
  discoverRadius: 500,
} as const;
