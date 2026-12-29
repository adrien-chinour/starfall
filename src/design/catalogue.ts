/** Every 3D model of the game, as the design board shows it: built by the game's own render code. */
import type { Object3D, Texture } from "three";
import type { FiefId } from "../data/quest.ts";
import { FIEFS } from "../data/regions.ts";
import { SHIPS, type ShipId } from "../data/ships.ts";
import { fiefName } from "../game/fiefs.ts";
import type { Foe } from "../game/state.ts";
import { FOE_NAMES } from "../data/foes.ts";
import {
  buildFragments,
  buildPhare,
  buildRifts,
  buildSentinel,
  buildShard,
  buildWatcher,
  buildWell,
  buildWraith,
} from "../render/abyss.ts";
import { buildCitadel, buildLineRelays } from "../render/frontier.ts";
import { buildEnvers } from "../render/envers.ts";
import { buildPrism, reflectModel } from "../render/mirror.ts";
import { buildBomber, buildHurlant, buildJammer, buildLancer, buildMine } from "../render/legion.ts";
import { buildBillboard } from "../render/billboards.ts";
import { buildCity, buildFreighter } from "../render/lumen.ts";
import { buildFiefPosts } from "../render/fiefs.ts";
import { buildRod, buildStormRelic } from "../render/storm.ts";
import { buildGraveyard, buildTradingPost, buildWestRelays } from "../render/ouest.ts";
import { buildBeacons, buildForge } from "../render/nebula.ts";
import { buildFrigate, buildPylon, buildStalker, buildVarek } from "../render/rust.ts";
import {
  abyssCrystal,
  buildHive,
  buildOutpost,
  buildPlanet,
  buildRelay,
  buildStation,
  buildVigilant,
  PLANETS,
  RockField,
} from "../render/scenery.ts";
import {
  buildDrone,
  buildEscort,
  buildNest,
  buildPlayer,
  buildQueen,
  buildRaider,
  buildSwarm,
  buildTurret,
  lairMaterials,
} from "../render/ships.ts";

const FIEF_LANDMARKS: Record<FiefId, string> = {
  ecluse: "deux pinces d'écluse",
  grandclou: "un clou géant",
  scorie: "trois cheminées de fonderie",
  briselame: "un éperon de croiseur et quatre canons",
};

export interface Tex {
  flame: Texture;
  glow: Texture;
}

export type Family = "pilote" | "essaim" | "rouille" | "escadre" | "abysse" | "structures" | "decor";

export const FAMILIES: readonly { id: Family; name: string; note: string }[] = [
  {
    id: "pilote",
    name: "Vaisseaux du pilote",
    note: "Livrée acier canon, liserés cyan, bandes or ; livrée dorée au grade d'amiral.",
  },
  { id: "essaim", name: "Pirates et essaim", note: "Chapitres 1 et 2 : rouille et rouge, chitine et vert acide." },
  {
    id: "rouille",
    name: "La Rouille",
    note: "Chapitre 3 : graphite à liserés violets, fer noirci à liserés de braise.",
  },
  { id: "escadre", name: "Escadre noire", note: "Chapitre 4 : acier sombre, liserés et flammes cramoisis." },
  { id: "abysse", name: "Entités de l'Abysse", note: "Chapitre 5 : obsidienne à liserés cyan, élites magenta." },
  { id: "structures", name: "Stations et structures", note: "Lieux d'amarrage, objectifs et repères de quête." },
  { id: "decor", name: "Décor", note: "Planètes, champs de roches et lieux de l'Abysse." },
];

export interface Entry {
  id: string;
  name: string;
  family: Family;
  note: string;
  build: (t: Tex) => Object3D;
  /** Elite or boss variant of the same model, when the game has one. */
  elite?: (t: Tex) => Object3D;
  eliteName?: string;
}

const foe = (type: Foe["type"]) => FOE_NAMES[type];

const ship = (id: ShipId): Entry => {
  const s = SHIPS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown ship ${id}`);
  return {
    id,
    name: s.name,
    family: "pilote",
    note: `${s.role}. ${s.pitch}`,
    build: (t) => buildPlayer(t.flame, id).root,
    elite: (t) => buildPlayer(t.flame, id, true).root,
    eliteName: "Livrée dorée",
  };
};

const rocks = (): Object3D => {
  const kinds = ["rock", "wreck", "cinder", "crystal"] as const;
  const field = new RockField(
    kinds.map((kind, i) => ({
      x: ((i % 2) - 0.5) * 150,
      y: (Math.floor(i / 2) - 0.5) * 150,
      r: 50,
      kind,
      variant: i,
      rot: i * 1.3,
      spin: 0,
      tilt: 0.4,
    })),
  );
  return field.group;
};

export const CATALOGUE: readonly Entry[] = [
  ship("moucheron"),
  ship("faucon"),
  ship("bastion"),
  ship("heron"),
  ship("leviathan"),
  ship("eclipse"),
  {
    id: "escorte",
    name: "Drone d'escorte",
    family: "pilote",
    note: "Un orbe gagné au grade de capitaine de frégate, un second au grade de commodore : il tourne autour du vaisseau, son halo en rotation, et tire sur la cible verrouillée.",
    build: (t) => buildEscort(t.flame).root,
    elite: (t) => buildEscort(t.flame, true).root,
    eliteName: "Livrée dorée",
  },

  {
    id: "drone",
    name: foe("drone"),
    family: "essaim",
    note: "Petit chasseur pirate de la Ceinture d'Origine.",
    build: (t) => buildDrone(t.flame, false).root,
    elite: (t) => buildDrone(t.flame, true).root,
  },
  {
    id: "pillard",
    name: foe("raider"),
    family: "essaim",
    note: "Chasseur pirate armé, en livrée rouille.",
    build: (t) => buildRaider(t.flame, "base").root,
    elite: (t) => buildRaider(t.flame, "elite").root,
  },
  {
    id: "croc",
    name: "« Croc »",
    family: "essaim",
    note: "Boss du chapitre 1 : pillard agrandi, immatriculé « CROC ».",
    build: (t) => buildRaider(t.flame, "boss").root,
  },
  {
    id: "essaim",
    name: foe("swarm"),
    family: "essaim",
    note: "Insecte à ailes de verre et yeux lumineux, livrée chitine.",
    build: (t) => buildSwarm(t.flame, false).root,
    elite: (t) => buildSwarm(t.flame, true).root,
  },
  {
    id: "tourelle",
    name: foe("turret"),
    family: "essaim",
    note: "Plateforme hexagonale rouillée, tête à double canon qui pivote.",
    build: (t) => buildTurret(t.flame).root,
  },
  {
    id: "nid",
    name: foe("nest"),
    family: "essaim",
    note: "Dôme entouré de cosses et d'épines.",
    build: (t) => buildNest(t.flame).root,
  },
  {
    id: "reine",
    name: foe("queen"),
    family: "essaim",
    note: "Boss du chapitre 2 : raie à mandibules, abdomen segmenté, cœur incandescent.",
    build: (t) => buildQueen(t.flame).root,
  },

  {
    id: "furtif",
    name: foe("stalker"),
    family: "rouille",
    note: "Livrée furtive graphite à liserés violets, presque invisible occulté.",
    build: (t) => buildStalker(t.flame, false).root,
    elite: (t) => buildStalker(t.flame, true).root,
  },
  {
    id: "fregate",
    name: foe("frigate"),
    family: "rouille",
    note: "Frégate de la Rouille, en livrée rouille des pirates.",
    build: (t) => buildFrigate(t.flame, false).root,
    elite: (t) => buildFrigate(t.flame, true).root,
  },
  {
    id: "pylone",
    name: foe("pylon"),
    family: "rouille",
    note: "Obélisque rouillé à cœur orange, alimente le bouclier de la Forge.",
    build: (t) => buildPylon(t.flame).root,
  },
  {
    id: "varek",
    name: "Varek, le « Brasier »",
    family: "rouille",
    note: "Boss du chapitre 3, en livrée cendre : fer noirci de suie, liserés de braise.",
    build: (t) => buildVarek(t.flame).root,
  },

  {
    id: "lancier",
    name: foe("lancer"),
    family: "escadre",
    note: "Pointe de flèche à lames d'aile.",
    build: (t) => buildLancer(t.flame, false).root,
    elite: (t) => buildLancer(t.flame, true).root,
  },
  {
    id: "bombardier",
    name: foe("bomber"),
    family: "escadre",
    note: "Fer à repasser à soute à torpilles et quatre réacteurs.",
    build: (t) => buildBomber(t.flame, false).root,
    elite: (t) => buildBomber(t.flame, true).root,
  },
  {
    id: "brouilleur",
    name: foe("jammer"),
    family: "escadre",
    note: "Disque à six émetteurs autour d'un mât.",
    build: (t) => buildJammer(t.flame, false).root,
    elite: (t) => buildJammer(t.flame, true).root,
  },
  {
    id: "mine",
    name: foe("mine"),
    family: "escadre",
    note: "Boule hérissée à œil rouge, qui apparaît en fondu.",
    build: (t) => buildMine(t.flame).root,
  },
  {
    id: "hurlant",
    name: "Le « Hurlant »",
    family: "escadre",
    note: "Boss du chapitre 4 : dague à deux ponts de canons, passerelle surélevée, quille cramoisie.",
    build: (t) => buildHurlant(t.flame).root,
  },

  {
    id: "eclat",
    name: foe("shard"),
    family: "abysse",
    note: "Étoile de cinq lames autour d'un cœur.",
    build: (t) => buildShard(t.flame, false, false).root,
    elite: (t) => buildShard(t.flame, true, false).root,
  },
  {
    id: "eclat-brise",
    name: "Éclat brisé",
    family: "abysse",
    note: "Ce qui reste d'un éclat abattu.",
    build: (t) => buildShard(t.flame, false, true).root,
  },
  {
    id: "spectre",
    name: foe("wraith"),
    family: "abysse",
    note: "Lame à capuche à demi transparente qui scintille.",
    build: (t) => buildWraith(t.flame, false).root,
    elite: (t) => buildWraith(t.flame, true).root,
  },
  {
    id: "sentinelle",
    name: foe("sentinel"),
    family: "abysse",
    note: "Obélisque sur trépied.",
    build: (t) => buildSentinel(t.flame).root,
  },
  {
    id: "veilleur",
    name: "Le Veilleur",
    family: "abysse",
    note: "Boss du chapitre 5 : œil de cristal dans une couronne de huit pétales.",
    build: (t) => buildWatcher(t.flame).root,
  },
  {
    id: "reflet",
    name: foe("double"),
    family: "abysse",
    note: "Copie du vaisseau du pilote, en verre violet ; ici, celle du Faucon.",
    build: (t) => reflectModel(buildPlayer(t.flame, "faucon").root, false),
  },
  {
    id: "prisme",
    name: foe("prism"),
    family: "abysse",
    note: "Miroir en arc devant un cœur de cristal : la face renvoie les tirs, le dos est nu.",
    build: (t) => buildPrism(t.flame).root,
  },
  {
    id: "autre",
    name: foe("other"),
    family: "abysse",
    note: "Boss du chapitre 6 : le vaisseau du pilote, sombre, à feux violets ; ici, le Léviathan.",
    build: (t) => reflectModel(buildPlayer(t.flame, "leviathan").root, true),
  },

  {
    id: "origine",
    name: "Station Origine",
    family: "structures",
    note: "Moyeu, anneau habité éclairé de cyan, bras d'amarrage, panneaux solaires.",
    build: (t) => buildStation(t.glow, t.flame).group,
  },
  {
    id: "sigma",
    name: "Relais Sigma",
    family: "structures",
    note: "Anneau, parabole et panneaux ; feu rouge tant que le signal est coupé.",
    build: (t) => buildRelay(t.glow, t.flame).group,
  },
  {
    id: "kappa",
    name: "Avant-poste Kappa",
    family: "structures",
    note: "Moyeu rafistolé, bras chargés de conteneurs, grue, feux verts.",
    build: (t) => buildOutpost(t.glow, t.flame).group,
  },
  {
    id: "vigilant",
    name: "Épave du « Vigilant »",
    family: "structures",
    note: "Croiseur colonial brisé en deux, immatriculé « VIGILANT CC-14 ».",
    build: (t) => buildVigilant(t.glow, t.flame).group,
  },
  {
    id: "repaire",
    name: "Repaire de la Reine",
    family: "structures",
    note: "Masse de chitine et de pointes, atténuée pour rester un fond.",
    build: (t) => buildHive(t.glow, t.flame, lairMaterials()),
  },
  {
    id: "lumen",
    name: "Cité Lumen",
    family: "structures",
    note: "La plus grande structure du jeu : quartiers de travers, pontons coudés, anneau d'habitat inachevé.",
    build: (t) => buildCity(t.glow, t.flame).group,
  },
  {
    id: "panneau",
    name: "Panneau publicitaire",
    family: "structures",
    note: "Caisson incliné, liseré lumineux, produit en relief sur sa tablette. Marques inventées.",
    build: (t) => buildBillboard("donut", "buoy", t.flame).group,
    elite: (t) => buildBillboard("nouilles", "rock", t.flame).group,
    eliteName: "Sur un rocher",
  },
  {
    id: "cargo",
    name: "Cargo de Lumen",
    family: "structures",
    note: "Trafic amical de la cité ; à la dérive, il devient le cargo en détresse.",
    build: (t) => buildFreighter(t.flame),
  },
  {
    id: "balise",
    name: "Balise du réseau Lumen",
    family: "structures",
    note: "Mât et lampe ; faisceau turquoise et anneau une fois rallumée.",
    build: (t) => buildBeacons(t.glow, t.flame)[0].group,
  },
  {
    id: "forge",
    name: "Forge",
    family: "structures",
    note: "Astéroïde évidé en fonderie, tours de fusion, dôme de bouclier.",
    build: (t) => buildForge(t.glow, t.flame).group,
  },
  {
    id: "citadelle",
    name: "Citadelle",
    family: "structures",
    note: "Donjon hexagonal sur un bastion en étoile, six tours de canons.",
    build: (t) => buildCitadel(t.glow, t.flame).group,
  },
  {
    id: "relais-ligne",
    name: "Relais de la ligne",
    family: "structures",
    note: "Moyeu sombre, mât et quatre pylônes qui tournent une fois tenus.",
    build: (t) => buildLineRelays(t.glow, t.flame)[0].group,
  },
  {
    id: "phare",
    name: "Phare",
    family: "structures",
    note: "Plateforme hexagonale et tour à lanterne au double faisceau.",
    build: (t) => buildPhare(t.glow, t.flame).group,
  },
  {
    id: "envers",
    name: "L'Envers",
    family: "structures",
    note: "La cité opposée à Lumen : six ailes identiques autour d'une lanterne, obsidienne et argent, sur un miroir d'eau.",
    build: (t) => buildEnvers(t.glow, t.flame),
  },
  {
    id: "comptoir",
    name: "Comptoir des Carrières",
    family: "structures",
    note: "Poste minier boulonné à un astéroïde : trois foreuses, silos à minerai, convoyeur, quai au sud.",
    build: (t) => buildTradingPost(t.glow, t.flame).group,
  },
  {
    id: "relais-ouest",
    name: "Relais de l'ouest",
    family: "structures",
    note: "Anneau brisé en trois arcs autour d'un mât ; éteint, puis cyan une fois réactivé.",
    build: (t) => buildWestRelays(t.glow, t.flame)[0].group,
  },
  {
    id: "cimetiere",
    name: "Cimetière de la Flotte",
    family: "structures",
    note: "Sept croiseurs coloniaux brisés en deux, en deux modèles ; un passage reste ouvert entre les moitiés.",
    build: (t) => buildGraveyard(t.glow, t.flame).group,
  },
  ...FIEFS.map((f, i): Entry => ({
    id: `fief-${f.id}`,
    name: fiefName(i),
    family: "structures",
    note: `Fief de la Rouille : bastion de ferraille hérissé, ${FIEF_LANDMARKS[f.id]} ; feux orange, cyan une fois pris.`,
    build: (t) => buildFiefPosts(t.glow, t.flame)[i].group,
  })),
  {
    id: "paratonnerre",
    name: "Paratonnerre",
    family: "structures",
    note: "Mât à bobines sur trois pieds, pointe cyan ; son cercle abrite de la foudre de l'Orage.",
    build: (t) => buildRod(t.glow, t.flame),
  },
  {
    id: "relique-orage",
    name: "Relique de l'Orage",
    family: "decor",
    note: "Coffret sombre tenu par trois griffes autour d'un cœur violet.",
    build: (t) => buildStormRelic(t.glow, t.flame),
  },

  ...PLANETS.map((p, i): Entry => ({
    id: `planete-${i}`,
    name: p.name,
    family: "decor",
    note: `Sphère éclairée par le soleil, à bandes et atmosphère lumineuse ; rayon ${p.radius} u.`,
    build: () => buildPlanet(p.seed, p.palette, p.radius, p.atmo).group,
  })),
  {
    id: "roches",
    name: "Roches",
    family: "decor",
    note: "Astéroïde, tôle de la Chute, rocher de cendre et grappe de cristaux de l'Abysse.",
    build: rocks,
  },
  {
    id: "faille",
    name: "Faille",
    family: "decor",
    note: "Cœur noir cerclé de cyan, quatre anneaux qui tournent.",
    build: (t) => buildRifts(t.glow)[0].group,
  },
  {
    id: "fragment",
    name: "Fragment",
    family: "decor",
    note: "Cristal blanc qui tourne lentement, halo cyan et anneau.",
    build: (t) => buildFragments(t.glow)[0].group,
  },
  {
    id: "puits",
    name: "Puits",
    family: "decor",
    note: "Cuvette sombre cerclée de flèches de cristal, voile en dôme.",
    build: () => buildWell(abyssCrystal()).group,
  },
];
