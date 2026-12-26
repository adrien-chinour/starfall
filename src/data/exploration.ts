/**
 * Exploration: hidden sites drawn each day in every zone, found with probes and decoded on the spot. See
 * docs/game-design.md, « Exploration ».
 */

export type SiteKind = "relic" | "stash" | "archive";

export const EXPLORE = {
  /** Pilot level from which the ship carries probes. */
  level: 5,
  /** Sites per zone and per day. */
  perZone: 2,
  /** Probes: how many at once, their reach, how long they last, how fast a spent one comes back. */
  probes: 4,
  reach: 1500,
  life: 150,
  restock: 25,
  /** Uncertainty on a site's position, by the number of probes that cover it: 1, 2, 3 or more. */
  fuzz: [700, 300, 0],
  /** The passive scanner: a faint signal within this distance; the exact spot within `see`. */
  faint: 2600,
  see: 320,
  /** Decoding: stay this close for this long; leaving twice as far starts over. */
  radius: 140,
  decode: 6,
  /** Chance that decoding draws an ambush, and its size. */
  ambush: 0.4,
  guards: 3,
} as const;

export interface SiteSpec {
  kind: SiteKind;
  name: string;
  /** Share of the day's sites. */
  share: number;
  /** XP as a share of the next level's, credits per level, parts, insignia. */
  xp: number;
  credits: number;
  parts: number;
  insignes: number;
}

export const SITES_KINDS: readonly SiteSpec[] = [
  { kind: "relic", name: "Relique", share: 0.3, xp: 0.18, credits: 20, parts: 2, insignes: 1 },
  { kind: "stash", name: "Cache de contrebande", share: 0.4, xp: 0.06, credits: 70, parts: 4, insignes: 0 },
  { kind: "archive", name: "Archive de la Chute", share: 0.3, xp: 0.25, credits: 15, parts: 1, insignes: 0 },
];

/** What archives tell: a line of the story of the Fall each, in order, then again. */
export const ARCHIVES = [
  "Journal de bord, jour 1 : la chose est apparue entre deux battements de balise. Puis le ciel s'est déchiré.",
  "Rapport Kappa : les débris tombent toujours vers l'extérieur, comme s'ils fuyaient quelque chose.",
  "Message brouillé : « … ne répondez pas au Phare s'il vous appelle par votre nom… »",
  "Note d'ingénieur : les essaims n'existaient pas avant la Chute. Ils ont appris à bâtir en une semaine.",
  "Archive de la Rouille : Varek a été le premier à dire qu'on pouvait vivre des restes. Il avait raison.",
  "Ordre de la Citadelle : tenir la ligne. Ne pas demander ce qu'il y a derrière.",
  "Fragment de sonde : le Puits est plus profond que le système n'est large.",
  "Dernière transmission du « Vigilant » : « On l'a vu ouvrir un œil. Juste un. Ça suffisait. »",
  "Journal d'un pilote de l'Escadre noire : le Hurlant ne hurle pas. C'est nous, dans la radio.",
  "Inscription sur un fragment : une langue qu'aucun relais ne reconnaît. Elle se traduit seule, la nuit.",
  "Registre de Lumen : la cité a été bâtie sur la plus grosse épave. Personne ne sait d'où elle venait.",
  "Note sans signature : si le Veilleur dort, qui garde les sentinelles ?",
];
