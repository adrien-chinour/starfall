export interface Zone {
  name: string;
  inner: number;
  outer: number;
  lvLo: number;
  lvHi: number;
  color: string;
}

export const ZONES: readonly Zone[] = [
  { name: "Ceinture d'Origine", inner: 0, outer: 3000, lvLo: 1, lvHi: 5, color: "#4fc3f7" },
  { name: "Champ de débris", inner: 3000, outer: 8000, lvLo: 5, lvHi: 12, color: "#5fd38d" },
  { name: "Nébuleuse Cendre", inner: 8000, outer: 16000, lvLo: 12, lvHi: 20, color: "#e9b65a" },
  { name: "Frontière", inner: 16000, outer: 26000, lvLo: 18, lvHi: 28, color: "#c792ea" },
  { name: "L'Abysse", inner: 26000, outer: 38000, lvLo: 26, lvHi: 36, color: "#7af7ff" },
];

export const zoneIndexAt = (d: number): number => {
  const i = ZONES.findIndex((z) => d < z.outer);
  return i < 0 ? ZONES.length - 1 : i;
};

export const zoneAt = (d: number): Zone => ZONES[zoneIndexAt(d)];

/** Enemy level at a distance from the station: zone minimum plus the share of the ring crossed. */
export const levelAt = (d: number): number => {
  const z = zoneAt(d);
  const t = Math.min(1, Math.max(0, (d - z.inner) / (z.outer - z.inner)));
  return Math.max(1, Math.floor(z.lvLo + (z.lvHi - z.lvLo) * t));
};
