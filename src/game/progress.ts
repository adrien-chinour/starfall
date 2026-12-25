import { gradeAt } from "../data/grades.ts";
import { QUEST, type Mission, type MissionKind } from "../data/quest.ts";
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
    s.player.hull = maxHull(p.level);
    s.player.shield = maxShield(p.level);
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
  gainXp(s, m.xp);
  const next = QUEST[p.questIndex];
  if (!next) s.events.push({ type: "chapterDone" });
  else if (p.level >= next.level) s.events.push({ type: "toast", text: `Nouvelle mission : ${next.id} ${next.name}` });
  else s.events.push({ type: "toast", text: `Prochaine mission : niveau ${next.level} requis` });
}

/** Advances the active mission when an event of its kind happens. */
export function questEvent(s: GameState, kind: MissionKind, v = 1): void {
  const m = activeMission(s.progress);
  if (!m || m.kind !== kind) return;
  s.progress.questProgress = Math.min(m.goal, s.progress.questProgress + v);
  if (s.progress.questProgress >= m.goal) completeMission(s, m);
}
