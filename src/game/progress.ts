import { gradeAt } from "../data/grades.ts";
import { CHAPTERS, QUEST, type Mission, type MissionKind } from "../data/quest.ts";
import { xpNeeded } from "../data/tuning.ts";
import { maxHull, maxShield, type GameState, type Progress } from "./state.ts";

/** Mission currently playable, or null when the next one needs a higher level or the chapter is over. */
export const activeMission = (p: Progress): Mission | null => {
  const m = QUEST[p.questIndex];
  return m && p.level >= m.level ? m : null;
};

/** Next mission when it is still locked by level. */
export const lockedMission = (p: Progress): Mission | null => {
  const m = QUEST[p.questIndex];
  return m && p.level < m.level ? m : null;
};

export function gainXp(s: GameState, v: number): void {
  const p = s.progress;
  p.xp += v;
  while (p.xp >= xpNeeded(p.level)) {
    p.xp -= xpNeeded(p.level);
    const before = gradeAt(p.level);
    p.level++;
    s.player.hull = maxHull(p);
    s.player.shield = maxShield(p);
    s.events.push({ type: "levelUp", level: p.level });
    const after = gradeAt(p.level);
    if (after > before) s.events.push({ type: "promotion", grade: after });
    const next = QUEST[p.questIndex];
    if (next && next.level === p.level)
      s.events.push({ type: "toast", text: `Nouvelle mission : ${next.id} ${next.name}` });
  }
}

function completeMission(s: GameState, m: Mission): void {
  const p = s.progress;
  const index = p.questIndex;
  p.questIndex++;
  p.questProgress = 0;
  p.credits += m.credits;
  p.insignes += m.insignes;
  s.events.push({ type: "questDone", index });
  if (m.unlock === "beam" && !p.beam) {
    p.beam = true;
    s.events.push({ type: "unlock", what: "beam" });
  }
  if (m.unlock === "forge" && !p.known.forge) {
    p.known.forge = true;
    s.events.push({ type: "unlock", what: "forge" });
  }
  gainXp(s, m.xp);
  const next = QUEST[p.questIndex];
  if (!next || next.chapter !== m.chapter) s.events.push({ type: "chapterDone", chapter: m.chapter });
  if (!next) return;
  if (next.chapter !== m.chapter)
    s.events.push({ type: "toast", text: `Chapitre ${next.chapter} : ${CHAPTERS[next.chapter - 1].name}` });
  if (p.level >= next.level) s.events.push({ type: "toast", text: `Nouvelle mission : ${next.id} ${next.name}` });
  else s.events.push({ type: "toast", text: `Prochaine mission : niveau ${next.level} requis` });
}

/** Chapter of the current mission, or of the last one when the quest is over. */
export const currentChapter = (p: Progress): number => (QUEST[p.questIndex] ?? QUEST[QUEST.length - 1]).chapter;

/** True once the mission with this id is done. */
export const missionDone = (p: Progress, id: string): boolean => {
  const i = QUEST.findIndex((m) => m.id === id);
  return i >= 0 && p.questIndex > i;
};

/** Beacons of mission 3.4 lit so far. */
export const beaconsLit = (p: Progress): number =>
  missionDone(p, "3.4") ? 3 : QUEST[p.questIndex]?.id === "3.4" ? p.questProgress : 0;

/** Relays of the line held so far (mission 4.5). */
export const relaysHeld = (p: Progress): number =>
  missionDone(p, "4.5") ? 3 : QUEST[p.questIndex]?.id === "4.5" ? p.questProgress : 0;

/** Rifts probed so far (mission 5.3). */
export const riftsProbed = (p: Progress): number =>
  missionDone(p, "5.3") ? 3 : QUEST[p.questIndex]?.id === "5.3" ? p.questProgress : 0;

/** Fragments of what fell recovered so far (mission 5.6). */
export const fragmentsTaken = (p: Progress): number =>
  missionDone(p, "5.6") ? 3 : QUEST[p.questIndex]?.id === "5.6" ? p.questProgress : 0;

const FIRST_OF_6 = QUEST.findIndex((m) => m.chapter === 6);

/** Sentinels of the Mirror lit again so far (mission 6.6). */
export const sentinelsLit = (p: Progress): number =>
  missionDone(p, "6.6") ? 3 : QUEST[p.questIndex]?.id === "6.6" ? p.questProgress : 0;

/** The Mirror answers once the Watcher is down. */
export const mirrorOpen = (p: Progress): boolean => missionDone(p, "5.7");

/** L'Envers cannot be seen, found nor bumped into before the Mirror opens. */
export const stationHidden = (p: Progress, id: string): boolean => id === "envers" && !mirrorOpen(p);

/** Missions of chapter 6 done, 0 to 7: L'Envers wakes up wing by wing. */
export const enversAwake = (p: Progress): number => Math.min(7, Math.max(0, p.questIndex - FIRST_OF_6));

/** True when every mission written so far is done. */
export const questOver = (p: Progress): boolean => p.questIndex >= QUEST.length;

/** Advances the active mission when an event of its kind happens. */
export function questEvent(s: GameState, kind: MissionKind, v = 1): void {
  const m = activeMission(s.progress);
  if (!m || m.kind !== kind) return;
  s.progress.questProgress = Math.min(m.goal, s.progress.questProgress + v);
  if (s.progress.questProgress >= m.goal) completeMission(s, m);
}
