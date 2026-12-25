export interface Grade {
  name: string;
  level: number;
  unlock: string;
}

export const GRADES: readonly Grade[] = [
  { name: "Cadet", level: 1, unlock: "Moucheron, Ceinture d'Origine" },
  { name: "Enseigne", level: 3, unlock: "Atelier : amélioration d'équipement" },
  { name: "Lieutenant", level: 5, unlock: "Faucon, Champ de débris" },
  { name: "Capitaine", level: 8, unlock: "Contrat hebdomadaire contre le boss de zone" },
  { name: "Commandant", level: 12, unlock: "Bastion, Nébuleuse Cendre" },
  { name: "Capitaine de frégate", level: 16, unlock: "Drone d'escorte" },
  { name: "Capitaine de vaisseau", level: 20, unlock: "Héron, Frontière" },
  { name: "Commodore", level: 25, unlock: "Équipement épique au marché" },
  { name: "Contre-amiral", level: 30, unlock: "Léviathan, L'Abysse" },
  { name: "Amiral", level: 40, unlock: "Livrée dorée, contrats de boss errants" },
];

export const gradeAt = (lv: number): number => GRADES.reduce((g, x, i) => (lv >= x.level ? i : g), 0);
