/** French number and date formats of the dashboard. Days are UTC days, as the server counts them. */

export const DAY = 86_400_000;
/** Narrow no-break space, before a unit or a percent sign in French. */
const NNBSP = "\u202f";

const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const int = (n: number): string => integer.format(n);
export const dec = (n: number): string => oneDecimal.format(n);
export const pct = (share: number): string => `${integer.format(share * 100)}${NNBSP}%`;

/** Flight time, from minutes: hours past one hour. */
export function flight(minutes: number): string {
  if (minutes < 60) return `${integer.format(minutes)}${NNBSP}min`;
  return `${(minutes >= 6000 ? integer : oneDecimal).format(minutes / 60)}${NNBSP}h`;
}

export const mins = (m: number): string => `${(m < 10 ? oneDecimal : integer).format(m)}${NNBSP}min`;

/** A fight's length, from seconds. */
export function secs(s: number): string {
  if (s < 90) return `${integer.format(s)}${NNBSP}s`;
  const m = Math.floor(s / 60);
  return `${m}${NNBSP}min${NNBSP}${String(Math.round(s % 60)).padStart(2, "0")}`;
}

const shortDay = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** 24/12, for an axis. */
export const dayShort = (day: number): string => shortDay.format(day * DAY);
/** mer. 24 déc., for a tooltip or a sentence. */
export const dayLong = (day: number): string => longDay.format(day * DAY);
/** 16:42, local time of the reader. */
export const clock = (ms: number): string => time.format(ms);

/** "1 joueur", "3 joueurs": French plural from 2 on. */
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${int(n)} ${Math.abs(n) >= 2 ? many : one}`;
