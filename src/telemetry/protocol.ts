/** Game statistics sent by the client to POST /api/events. Shared by the game and the server (types only). */

export type EventValue = number | string | boolean;

/** One thing that happened in the game: client time (ms since epoch), a snake_case type, flat data. */
export interface EventRecord {
  t: number;
  type: string;
  data?: Record<string, EventValue>;
}

/** Events of one device and one session (page load), sent together. */
export interface EventBatch {
  /** Random id kept by the browser: no account, no personal data. */
  device: string;
  /** Random id of the page load. */
  session: string;
  /** Game version. */
  version: string;
  /** Online save id, when the device has one: links devices of the same player. */
  save?: string;
  events: EventRecord[];
}
