import type { AdminReport } from "./model.ts";

export class LoadError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const REASON: Record<number, string> = {
  401: "Identifiant ou mot de passe refusé : rechargez la page pour les saisir à nouveau.",
  429: "Trop de mots de passe erronés depuis cette adresse : réessayez dans 10 minutes.",
};

/** The figures of the last `days` days. The browser sends the HTTP Basic credentials given for the page. */
export async function loadReport(days: number, signal?: AbortSignal): Promise<AdminReport> {
  let res: Response;
  try {
    res = await fetch(`/admin/api/report?days=${days}`, { signal, cache: "no-store" });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new LoadError(0, "Le serveur ne répond pas : vérifiez la connexion puis réessayez.");
  }
  if (!res.ok) throw new LoadError(res.status, REASON[res.status] ?? `Le serveur a répondu ${res.status}.`);
  return (await res.json()) as AdminReport;
}
