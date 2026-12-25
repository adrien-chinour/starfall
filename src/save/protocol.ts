/** Wire format of the online save API, shared by the game and the server (types only). */

/** A save document as the game writes it; the server stores it without reading `progress`. */
export interface CloudDoc {
  v: number;
  progress: Record<string, unknown>;
  hullRatio: number;
  savedAt: number;
}

export interface CreatedSave {
  id: string;
  token: string;
  /** Permanent code that restores the save on any device; shown to the player, never stored in clear by the server. */
  recovery: string;
  rev: number;
}

export interface RemoteSave {
  rev: number;
  doc: CloudDoc;
  updatedAt: number;
}

export interface PutResult {
  rev: number;
}

/** Answer to a write based on an outdated revision (HTTP 409). */
export interface Conflict {
  rev: number;
  doc: CloudDoc;
}

export interface LinkCode {
  code: string;
  expiresAt: number;
}

export interface Claimed {
  id: string;
  token: string;
  rev: number;
  doc: CloudDoc;
  /** Set when the claim used the recovery code, so the device can show it again. */
  recovery?: string;
}
