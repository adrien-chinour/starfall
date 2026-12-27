import type { FoeType } from "../game/state.ts";

/** Enemy names as the player reads them: HUD, guide, design board, admin dashboard (causes of death). */
export const FOE_NAMES: Record<FoeType, string> = {
  drone: "Drone",
  raider: "Pillard",
  swarm: "Essaim",
  turret: "Tourelle",
  nest: "Nid",
  queen: "Reine",
  stalker: "Chasseur furtif",
  frigate: "Frégate",
  pylon: "Pylône",
  varek: "Varek",
  lancer: "Lancier",
  bomber: "Bombardier",
  jammer: "Brouilleur",
  mine: "Mine",
  hurlant: "Hurlant",
  shard: "Éclat",
  wraith: "Spectre",
  sentinel: "Sentinelle",
  watcher: "Veilleur",
};
