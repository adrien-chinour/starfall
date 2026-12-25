/**
 * Example scenario, and smoke test of the kit: the Lumen city screens, then a fight in the nebula.
 * Copy it as `scripts/essai/<branch>.ts` for a pull request's screenshots.
 */
import { FORGE, LUMEN } from "../../src/data/quest.ts";
import {
  continueGame,
  finish,
  hold,
  invulnerable,
  launch,
  open,
  progressAt,
  shot,
  spawn,
  tab,
  teleport,
  undock,
} from "./kit.ts";

const browser = await launch();
const rich = { credits: 20_000, insignes: 40, home: "lumen" } as const;

const desk = await open(browser, progressAt("3.2", rich));
await continueGame(desk);
await tab(desk, "Chantier naval");
await shot(desk, "chantier-naval");
await undock(desk);
await invulnerable(desk);
await teleport(desk, LUMEN.x + 2600, LUMEN.y - 600);
await spawn(desk, "stalker", 170, -40);
await spawn(desk, "frigate", -220, 120);
await hold(desk, 2500);
await shot(desk, "combat-nebuleuse");

const boss = await open(browser, progressAt("3.6", { ...rich, ship: "bastion", ships: ["moucheron", "bastion"] }));
await continueGame(boss);
await undock(boss);
await invulnerable(boss);
await teleport(boss, FORGE.x - 260, FORGE.y + 720);
await hold(boss, 5000);
await shot(boss, "varek");

const phone = await open(browser, progressAt("3.2", rich), { device: "mobile" });
await continueGame(phone);
await tab(phone, "Équipementier");
await shot(phone, "mobile-equipementier");

await finish(browser);
