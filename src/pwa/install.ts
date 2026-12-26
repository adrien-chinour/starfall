/** Installing the game on the home screen: the browser's prompt when it offers one, else a hint for iOS. */

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

/** Running from the home screen icon, in its own window. */
export const installed = (): boolean =>
  matchMedia("(display-mode: fullscreen)").matches ||
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone or iPad in Safari: no prompt, the Share menu installs. */
export const iosSafari = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent);

/** The browser offered to install (Chrome, Edge, Samsung Internet). */
export const canInstall = (): boolean => deferred !== null;

/** Shows the browser's install prompt; resolves with the player's choice. */
export async function install(): Promise<"accepted" | "dismissed"> {
  const p = deferred;
  if (!p) return "dismissed";
  deferred = null;
  changed();
  await p.prompt();
  return (await p.userChoice).outcome;
}

/** Calls back when the install offer comes or goes; returns the unsubscribe. */
export function onInstallChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Listens for the browser's offer and registers the service worker (production build). */
export function setupInstall(onInstalled: () => void): void {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    changed();
    onInstalled();
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js").catch(() => undefined));
}
