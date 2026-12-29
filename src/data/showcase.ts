/**
 * Ships of the pilot's classes on show in the cities with a shipyard: moored at the tips of the Lumen piers, on the
 * shipyard hall's turntable at the heart of the city, along the Citadel's jetty. They never move, but those at flight
 * height are solid (`MOORED`): the pilot goes around them. The HUD labels them with what buying one takes. See docs/game-design.md (Cité Lumen, La Citadelle).
 */
import type { Vec } from "../core/math.ts";
import { stationDef, type StationId } from "./quest.ts";
import { shipClass, type ShipId } from "./ships.ts";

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

/**
 * Docking piers of Lumen, built one after the other over the years: no two share a length, an angle or a width.
 * `from`, `elbow` and `tip` are offsets from the city's centre, u; a ship on show is moored at each tip. The south
 * stays open: it is the approach.
 */
export interface Pier {
  from: Vec;
  elbow: Vec;
  tip: Vec;
  width: number;
  ship: ShipId;
  heading: number;
  gold?: boolean;
  turn?: boolean;
}

const v = (x: number, y: number): Vec => ({ x, y });

export const LUMEN_PIERS: readonly Pier[] = [
  { from: v(420, 60), elbow: v(690, 20), tip: v(950, 170), width: 30, ship: "faucon", heading: 0.75 },
  { from: v(290, 250), elbow: v(300, 540), tip: v(335, 770), width: 38, ship: "bastion", heading: 1.2, turn: true },
  {
    from: v(-300, 330),
    elbow: v(-440, 600),
    tip: v(-350, 890),
    width: 52,
    ship: "leviathan",
    heading: 1.5,
    turn: true,
  },
  { from: v(-380, 200), elbow: v(-690, 260), tip: v(-880, 480), width: 34, ship: "heron", heading: 2.6 },
  { from: v(-420, -20), elbow: v(-600, -70), tip: v(-770, -40), width: 22, ship: "faucon", heading: 3.4, gold: true },
  { from: v(-330, -200), elbow: v(-560, -400), tip: v(-900, -430), width: 40, ship: "bastion", heading: 3.0 },
  { from: v(-90, -420), elbow: v(-210, -660), tip: v(-130, -930), width: 32, ship: "heron", heading: 5.2, gold: true },
  { from: v(380, -260), elbow: v(450, -560), tip: v(700, -720), width: 26, ship: "faucon", heading: 5.9 },
];

/** The six wings of L'Envers, rad: north and south stay clear, for the jetty and the approach. */
export const ENVERS_WINGS: readonly number[] = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
/** From the city's centre to the pad at the tip of a wing, u. */
export const WING_TIP = 820;

export const SHOWCASE: readonly ShowcaseShip[] = [
  // L'Envers: one at the tip of each wing, both sides alike; the two Éclipses flank the approach.
  ...ENVERS_WINGS.map((a, i) => {
    const ship = (["leviathan", "eclipse", "heron"] as const)[[0, 1, 1, 0, 2, 2][i]];
    return {
      station: "envers" as const,
      ship,
      at: { x: Math.round(Math.cos(a) * WING_TIP), y: Math.round(Math.sin(a) * WING_TIP) },
      heading: a,
      h: 0,
      turn: ship === "eclipse",
    };
  }),
  // Lumen: one at the tip of each pier; the two flanking the approach from the south turn on their pads.
  ...LUMEN_PIERS.map(({ ship, tip, heading, gold, turn }) => ({
    station: "lumen" as const,
    ship,
    at: tip,
    heading,
    h: 0,
    gold,
    turn,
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

/** Solid hull of a moored ship, in world coordinates: a capsule of radius `r` around a segment of half-length `half`. */
export interface Moored extends Vec {
  station: StationId;
  a: number;
  half: number;
  r: number;
}

/** Showcase ships at flight height. One that turns on its pad is a disc, whatever its heading of the moment. */
export const MOORED: readonly Moored[] = SHOWCASE.filter((x) => x.h >= 0).map((x) => {
  const at = stationDef(x.station).at;
  const cls = shipClass(x.ship);
  const r = x.turn ? cls.length * 0.5 : cls.radius;
  return {
    station: x.station,
    x: at.x + x.at.x,
    y: at.y + x.at.y,
    a: x.heading,
    half: Math.max(0, cls.length / 2 - r),
    r,
  };
});
