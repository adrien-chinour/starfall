/**
 * Ships of the pilot's classes on show in the cities with a shipyard: moored at the tips of the Lumen docking arms,
 * on the shipyard hall's turntable at the heart of the city, along the Citadel's jetty. Drawn only, never simulated;
 * the HUD labels them with what buying one takes. See docs/game-design.md (Cité Lumen, La Citadelle).
 */
import type { Vec } from "../core/math.ts";
import type { StationId } from "./quest.ts";
import type { ShipId } from "./ships.ts";

export interface ShowcaseShip {
  station: StationId;
  ship: ShipId;
  /** Offset from the station's centre, u (y toward the bottom of the screen). */
  at: Vec;
  /** Heading of the bow, rad: 0 east, π/2 south. */
  heading: number;
  /** Height of the ship above the flight plane, u; negative on a deck of the city, under the flight plane. */
  h: number;
  /** Gold livery, the Admiral's. */
  gold?: boolean;
  /** Turns slowly on its pad, like a showroom piece. */
  turn?: boolean;
  /** Two escort drones orbit it. */
  escort?: boolean;
}

/** Tips of the eight Lumen docking arms: 70 u beyond the dock ring (radius 848 u). */
const ARM_TIP = 918;
const arm = (i: number): { at: Vec; heading: number } => {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
  return { at: { x: Math.cos(a) * ARM_TIP, y: Math.sin(a) * ARM_TIP }, heading: a };
};

const lumenArms: readonly [ShipId, boolean][] = [
  ["faucon", false],
  ["heron", false],
  ["leviathan", false],
  ["bastion", false],
  ["faucon", true],
  ["bastion", false],
  ["heron", true],
  ["faucon", false],
];

export const SHOWCASE: readonly ShowcaseShip[] = [
  // Lumen, docking arms: bows outward, the two flanking the approach from the south turn on their pads.
  ...lumenArms.map(([ship, gold], i) => ({
    station: "lumen" as const,
    ship,
    ...arm(i),
    h: 0,
    gold,
    turn: i === 1 || i === 2,
  })),
  // Lumen, shipyard hall: a platform over the market, west of the spire, the flagship in gold with its escort.
  {
    station: "lumen",
    ship: "leviathan",
    at: { x: -320, y: -40 },
    heading: 0,
    h: -40,
    gold: true,
    turn: true,
    escort: true,
  },
  // The Citadel, military shipyard: along the south jetty, bows south, ready to sortie.
  { station: "citadel", ship: "bastion", at: { x: -175, y: 345 }, heading: Math.PI / 2, h: 0 },
  { station: "citadel", ship: "heron", at: { x: 185, y: 350 }, heading: Math.PI / 2, h: 0, turn: true },
  { station: "citadel", ship: "leviathan", at: { x: -340, y: 150 }, heading: Math.PI / 2 + 0.5, h: 0 },
];
