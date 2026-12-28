import { useEffect, useRef, useState } from "preact/hooks";
import { gradeAt, GRADES } from "../data/grades.ts";
import { gradeUnlocks } from "../data/unlocks.ts";
import { CHAPTERS, DESTINATIONS, QUEST, stationDef, type DestId } from "../data/quest.ts";
import { GEAR, GEAR_TIERS, SHIPS, shipClass, type GearSlot, type ShipClass, type ShipId } from "../data/ships.ts";
import { SALVAGE, xpNeeded } from "../data/tuning.ts";
import { VERSION } from "../data/version.ts";
import { zoneAt, ZONES } from "../data/zones.ts";
import { combatLeft, inCombat } from "../game/player.ts";
import { currentChapter } from "../game/progress.ts";
import { FIEF, FIEFS } from "../data/regions.ts";
import { heldCount, tribute, tributeRate } from "../game/fiefs.ts";
import { droneHaul, droneNext, droneRate, droneTier, fmtHours } from "../game/drone.ts";
import { canBuyGear, canBuyShip, dps, nextGear, shipStats, type ShipStats } from "../game/ship.ts";
import { contractText, contractTitle, offers, rerollCost } from "../game/contracts.ts";
import { dailyReward, dailyText } from "../game/dailies.ts";
import { openSites, sitesOf } from "../game/exploration.ts";
import { EXPLORE } from "../data/exploration.ts";
import { roverOpen } from "../game/rovers.ts";
import { DAILY, ROVERS } from "../data/endgame.ts";
import { ARCHIVES } from "../data/exploration.ts";
import {
  ITEMS,
  MINING,
  MK5,
  ORES,
  PLAN_LEVEL,
  WORKSHOP,
  type Cost,
  type ItemId,
  SHOP,
  type Good,
} from "../data/industry.ts";
import { canCraftGear, canCraftItem, craftName, holdMax, holdUsed, oreValue } from "../game/industry.ts";
import type { Contract, GameState } from "../game/state.ts";
import { buyPrice, canBuyGood, shopLevel, shopMarkup, stock } from "../game/shop.ts";
import { canEmergencyRepair, partsValue, repairCost, scrapValue } from "../game/station.ts";
import { questTarget } from "../game/targets.ts";
import { formatCode, summary } from "../save/cloud.ts";
import type { CloudView } from "../save/sync.ts";
import { insignia } from "./draw.ts";
import { clampMapView, drawSystemMap, initialMapView, mapRadius, panMap, zoomMapAt, type MapView } from "./map.ts";
import { Guide, type GuideTab } from "./guide.tsx";
import { canInstall, install, installed, iosSafari, onInstallChange } from "../pwa/install.ts";
import type { Store } from "./store.ts";

export interface Actions {
  newGame: () => void;
  continueGame: () => void;
  resume: () => void;
  quit: () => void;
  undock: () => void;
  repair: () => void;
  emergency: () => void;
  sell: (what: "scrap" | "parts" | "ore") => void;
  buyGood: (what: Good, n: number) => void;
  craftItem: (id: ItemId, n: number) => void;
  craftGear: (slot: GearSlot) => void;
  collectDrone: () => void;
  collectTribute: () => void;
  upgradeDrone: () => void;
  toggleSound: () => void;
  toggleBloom: () => void;
  toggleStats: () => void;
  togglePerf: () => void;
  controls: () => void;
  back: () => void;
  /** Opens the guide on a tab, switches tab, closes it. */
  guide: (tab: GuideTab) => void;
  closeGuide: () => void;
  closeMap: () => void;
  jump: (dest: DestId) => void;
  cloudEnable: () => void;
  cloudLink: () => void;
  cloudRecovery: () => void;
  /** Resolves to an error message, or null once the save is taken over. */
  cloudClaim: (code: string) => Promise<string | null>;
  cloudResolve: (keep: "local" | "remote") => void;
  buyShip: (id: ShipId) => void;
  flyShip: (id: ShipId) => void;
  buyGear: (slot: GearSlot) => void;
  acceptContract: (index: number) => void;
  abandonContract: () => void;
  rerollBoard: () => void;
}

const when = (t: number) =>
  t
    ? new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "";

/** Takes over an online save on this device, with a link code or the recovery code. */
function Recover({ store, a, game }: { store: Store; a: Actions; game: GameState }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!open)
    return (
      <button class="ghost" onClick={() => setOpen(true)}>
        Récupérer une partie
      </button>
    );
  const go = async () => {
    if (code.replace(/[^0-9a-z]/gi, "").length < 8) return setMsg("Code de 8 ou 16 caractères.");
    if (store.hasSave && !confirm) {
      setConfirm(true);
      return setMsg(`La partie de cet appareil (${summary({ progress: { ...game.progress } })}) sera remplacée.`);
    }
    setBusy(true);
    const err = await a.cloudClaim(code);
    setBusy(false);
    if (err) setMsg(err);
    else {
      setOpen(false);
      setCode("");
      setMsg("");
      setConfirm(false);
    }
  };
  return (
    <form
      class="recover"
      onSubmit={(e) => {
        e.preventDefault();
        void go();
      }}
    >
      <label for="recover-code">Code de transfert (8 caractères) ou de secours (16)</label>
      <input
        id="recover-code"
        value={code}
        autocomplete="off"
        autocapitalize="characters"
        spellcheck={false}
        placeholder="ABCD-EFGH"
        onInput={(e) => {
          setCode((e.target as HTMLInputElement).value);
          setConfirm(false);
          setMsg("");
        }}
      />
      <button class="primary" type="submit" disabled={busy}>
        {busy ? "Récupération…" : confirm ? "Confirmer le remplacement" : "Récupérer"}
      </button>
      {msg && <p class={confirm ? "gold small" : "warn small"}>{msg}</p>}
    </form>
  );
}

/** Two versions of the same save: the player keeps one. */
function ConflictPanel({ c, a }: { c: NonNullable<CloudView["conflict"]>; a: Actions }) {
  return (
    <div class="screen panel-screen conflict">
      <div class="panel narrow">
        <h2>Deux versions de la partie</h2>
        <p class="mute">
          Un autre appareil a joué pendant que celui-ci avait des progrès non envoyés. Laquelle garder ?
        </p>
        <div class="menu">
          <button class="primary" onClick={() => a.cloudResolve("local")}>
            Cet appareil <small>{`${summary(c.local)} · ${when(c.local.savedAt)}`}</small>
          </button>
          <button onClick={() => a.cloudResolve("remote")}>
            En ligne <small>{`${summary(c.remote.doc)} · ${when(c.remote.doc.savedAt)}`}</small>
          </button>
        </div>
        <p class="mute small">L'autre version reste dans l'historique du serveur.</p>
      </div>
    </div>
  );
}

/** Station panel: state of the online save, link code for another device, recovery code. */
function CloudPanel({ store, a }: { store: Store; a: Actions }) {
  const v = store.cloud?.view;
  const [showRecovery, setShowRecovery] = useState(false);
  if (!v) return null;
  const left = v.link ? Math.max(0, Math.ceil((v.link.expiresAt - Date.now()) / 60_000)) : 0;
  const state = !v.active
    ? v.status === "offline"
      ? "Serveur injoignable : la partie reste sur cet appareil."
      : "Pas encore active : elle démarre après la première mission."
    : v.status === "offline"
      ? "Serveur injoignable : envoi au prochain essai."
      : v.status === "syncing" || v.status === "connecting"
        ? "Synchronisation…"
        : v.dirty
          ? "Envoi en attente."
          : `À jour · révision ${v.rev}`;
  return (
    <div class="cloud">
      <h3>Sauvegarde en ligne</h3>
      <p class={v.active && !v.dirty && v.status === "idle" ? "ok small" : "mute small"}>{state}</p>
      {!v.active && v.status !== "offline" && (
        <div class="menu">
          <button onClick={a.cloudEnable}>Activer maintenant</button>
        </div>
      )}
      {v.active && (
        <div class="menu">
          <button onClick={a.cloudLink}>Lier un autre appareil</button>
          {v.link && left > 0 && (
            <p class="code-box">
              <b class="code">{formatCode(v.link.code)}</b>
              <span class="mute small">
                À saisir sur l'autre appareil, écran titre, « Récupérer une partie » · valable {left} min
              </span>
            </p>
          )}
          <button class="ghost" onClick={() => (v.recovery ? setShowRecovery(!showRecovery) : a.cloudRecovery())}>
            {v.recovery
              ? showRecovery
                ? "Masquer le code de secours"
                : "Code de secours"
              : "Créer un code de secours"}
          </button>
          {v.recovery && showRecovery && (
            <p class="code-box">
              <b class="code">{formatCode(v.recovery)}</b>
              <span class="mute small">À noter : il restaure la partie sur n'importe quel appareil.</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function useStore(store: Store): number {
  const [, set] = useState(0);
  useEffect(() => store.subscribe(() => set(store.v)), [store]);
  return store.v;
}

function Insignia({ grade, size }: { grade: number; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size, size);
    insignia(c, grade, size / 2, size / 2, size * 0.9);
  }, [grade, size]);
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  return (
    <canvas ref={ref} width={size * dpr} height={size * dpr} style={{ width: `${size}px`, height: `${size}px` }} />
  );
}

function Settings({ store, a }: { store: Store; a: Actions }) {
  return (
    <div class="row">
      <button class="ghost" onClick={a.toggleSound}>
        Son : {store.settings.muted ? "coupé" : "actif"}
      </button>
      <button class="ghost" onClick={a.toggleBloom}>
        Effets lumineux : {store.settings.bloom ? "actifs" : "réduits"}
      </button>
      <button class="ghost" onClick={a.toggleStats}>
        Statistiques : {store.settings.stats ? "actives" : "coupées"}
      </button>
      <button class="ghost" onClick={a.togglePerf}>
        Mesure des performances : {store.settings.perf ? "affichée" : "masquée"}
      </button>
    </div>
  );
}

function Title({ store, a, game }: { store: Store; a: Actions; game: GameState }) {
  const [confirm, setConfirm] = useState(false);
  const p = game.progress;
  const news = store.hasSave && store.settings.seen !== VERSION;
  return (
    <div class="screen title">
      <div class="logo">
        <span>STAR</span>FALL
      </div>
      <p class="tag">Ceinture d'Origine, trente ans après la Chute.</p>
      <div class="menu">
        {store.hasSave && (
          <button class="primary" onClick={a.continueGame}>
            Continuer <small>{`${GRADES[gradeAt(p.level)].name} · niv. ${p.level}`}</small>
          </button>
        )}
        <button
          class={store.hasSave ? "" : "primary"}
          onClick={() => {
            if (store.hasSave && !confirm) setConfirm(true);
            else a.newGame();
          }}
        >
          {confirm ? "Confirmer : effacer la partie en cours" : "Nouvelle partie"}
        </button>
        <Recover store={store} a={a} game={game} />
        <div class="pair">
          <button class="ghost" onClick={() => a.guide(news ? "versions" : "about")}>
            {news ? "Nouveautés" : "Guide"}
            {news && <small>{`Version ${VERSION}`}</small>}
          </button>
          <button class="ghost" onClick={a.controls}>
            Commandes
          </button>
        </div>
      </div>
      <Install />
      <Settings store={store} a={a} />
      <p class="foot">
        {`Version ${VERSION} · ${CHAPTERS.length} chapitres · solo`}
        <br />
        Statistiques de jeu anonymes (progression, morts, appareil), sans compte ni donnée personnelle : réglage
        ci-dessus.
      </p>
    </div>
  );
}

/** Install on the home screen: the browser's prompt when it offers one, the Share menu on iOS, nothing once installed. */
function Install() {
  const [, redraw] = useState(0);
  useEffect(() => onInstallChange(() => redraw((n) => n + 1)), []);
  if (installed()) return null;
  if (canInstall())
    return (
      <button class="ghost install" onClick={() => void install()}>
        Installer le jeu <small>plein écran, depuis l'écran d'accueil</small>
      </button>
    );
  if (iosSafari())
    return <p class="mute small install">Pour jouer en plein écran : Partager, puis « Sur l'écran d'accueil ».</p>;
  return null;
}

function Controls({ a }: { a: Actions }) {
  const rows: [string, string, string, string][] = [
    ["Se déplacer", "Clic ou glisser", "Toucher ou glisser", "Stick gauche"],
    ["S'arrêter", "Clic sur son vaisseau, clic droit", "Toucher son vaisseau", "B"],
    ["Engager un ennemi", "Clic sur l'ennemi", "Toucher l'ennemi", "A (le plus proche)"],
    ["Changer d'ordre", "Menu autour de la cible", "Menu autour de la cible", "X"],
    ["Amarrer, sauter", "Panneau Navigation, E, 1 à 4", "Panneau Navigation", "Y"],
    ["Récupérer une épave", "Clic sur l'épave, R", "Toucher l'épave", "A (si aucun ennemi)"],
    ["Carte du système", "M ou Tab", "Bouton carte, minicarte", "Select"],
    ["Zoom", "Molette, + et -", "Pincer", "LB, RB"],
    ["Pause", "Échap", "Bouton pause", "Start"],
  ];
  return (
    <div class="screen panel-screen">
      <div class="panel wide">
        <h2>Commandes</h2>
        <p class="mute">
          Le tir est automatique : la tourelle vise l'ennemi verrouillé le plus proche, ou la cible de l'ordre en cours.
        </p>
        <table>
          <thead>
            <tr>
              <th />
              <th>Souris</th>
              <th>Écran tactile</th>
              <th>Manette</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>{r.map((c, i) => (i === 0 ? <th key={i}>{c}</th> : <td key={i}>{c}</td>))}</tr>
            ))}
          </tbody>
        </table>
        <button class="primary" onClick={a.back}>
          Retour
        </button>
      </div>
    </div>
  );
}

function Pause({ store, a }: { store: Store; a: Actions }) {
  return (
    <div class="screen panel-screen">
      <div class="panel narrow">
        <h2>Pause</h2>
        <div class="menu">
          <button class="primary" onClick={a.resume}>
            Reprendre
          </button>
          <button class="ghost" onClick={() => a.guide("about")}>
            Guide
          </button>
          <button class="ghost" onClick={a.controls}>
            Commandes
          </button>
          <button class="ghost" onClick={a.quit}>
            Sauvegarder et quitter
          </button>
        </div>
        <Settings store={store} a={a} />
      </div>
    </div>
  );
}

function Meter({ v, m, cls }: { v: number; m: number; cls: string }) {
  return (
    <div class={`meter ${cls}`}>
      <i style={{ width: `${Math.max(0, Math.min(100, (v / m) * 100))}%` }} />
    </div>
  );
}

function MapScreen({ a, game }: { a: Actions; game: GameState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // View and canvas size live outside Preact state: the drawing loop and the gestures read them every frame.
  const view = useRef<MapView | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const radius = () => mapRadius(game.progress);
  const zoomBy = (f: number) => {
    const { w, h } = size.current;
    if (view.current) view.current = zoomMapAt(view.current, f, w / 2, h / 2, w, h, radius());
  };
  const onShip = () => {
    const { w, h } = size.current;
    view.current = initialMapView(game, w, h);
  };
  const whole = () => {
    const { w, h } = size.current;
    view.current = clampMapView({ cx: 0, cy: 0, zoom: 1 }, w, h, radius());
  };
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const c = cv.getContext("2d");
    if (!c) return;
    let raf = 0;
    const t0 = performance.now();
    const draw = (now: number) => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(r.width * dpr));
      const hh = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== hh) {
        cv.width = w;
        cv.height = hh;
      }
      size.current = { w: r.width, h: r.height };
      view.current = view.current
        ? clampMapView(view.current, r.width, r.height, radius())
        : initialMapView(game, r.width, r.height);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSystemMap(c, game, r.width, r.height, (now - t0) / 1000, view.current);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    // One finger (or the mouse) drags the map, two fingers pinch it, the wheel zooms under the cursor.
    const held = new Map<number, { x: number; y: number }>();
    const at = (e: { clientX: number; clientY: number }) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      cv.setPointerCapture(e.pointerId);
      held.set(e.pointerId, at(e));
    };
    const move = (e: PointerEvent) => {
      const prev = held.get(e.pointerId);
      const v = view.current;
      if (!prev || !v) return;
      const p = at(e);
      const { w, h } = size.current;
      const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
      if (!other) {
        view.current = panMap(v, p.x - prev.x, p.y - prev.y, w, h, radius());
      } else {
        const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
        const d1 = Math.hypot(p.x - other.x, p.y - other.y);
        const mx = (p.x + other.x) / 2;
        const my = (p.y + other.y) / 2;
        const moved = panMap(v, mx - (prev.x + other.x) / 2, my - (prev.y + other.y) / 2, w, h, radius());
        view.current = d0 > 4 ? zoomMapAt(moved, d1 / d0, mx, my, w, h, radius()) : moved;
      }
      held.set(e.pointerId, p);
    };
    const up = (e: PointerEvent) => held.delete(e.pointerId);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const v = view.current;
      if (!v) return;
      const p = at(e);
      const { w, h } = size.current;
      view.current = zoomMapAt(v, Math.exp(-e.deltaY * 0.0015), p.x, p.y, w, h, radius());
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
      cv.removeEventListener("wheel", wheel);
    };
  }, [game]);
  const P = game.player;
  const p = game.progress;
  const q = QUEST[p.questIndex];
  const qt = questTarget(game);
  return (
    <div class="screen map">
      <header>
        <div>
          <h1>Carte du système</h1>
          <p class="mute">
            {zoneAt(Math.hypot(P.x, P.y)).name} · {Math.round(Math.hypot(P.x, P.y))} u de la station Origine
          </p>
        </div>
        <button class="primary" onClick={a.closeMap}>
          Reprendre le vol
        </button>
      </header>
      <div class="map-body">
        <div class="map-view">
          <canvas ref={ref} aria-label="Carte du système : glisser pour se déplacer, pincer ou molette pour zoomer" />
          <div class="map-tools">
            <button aria-label="Zoomer" onClick={() => zoomBy(1.6)}>
              +
            </button>
            <button aria-label="Dézoomer" onClick={() => zoomBy(1 / 1.6)}>
              −
            </button>
            <button onClick={onShip}>Vaisseau</button>
            <button onClick={whole}>Système</button>
          </div>
        </div>
        <aside class="panel">
          <h3>Mission</h3>
          {q ? (
            <p>
              <b>
                {q.id} · {q.name}
              </b>
              <br />
              <span class={p.level >= q.level ? "" : "mute"}>
                {p.level >= q.level ? q.text : `Niveau ${q.level} requis`}
                {qt && p.level >= q.level ? ` · ${Math.round(Math.hypot(qt.x - P.x, qt.y - P.y))} u` : ""}
              </span>
            </p>
          ) : (
            <p class="mute">Quête terminée pour ce jalon.</p>
          )}
          {p.level >= EXPLORE.level && game.today > 0 && (
            <>
              <h3>Sites cachés</h3>
              <p class="small">
                {`${sitesOf(game.today, p).length - openSites(game).length} sur ${sitesOf(game.today, p).length} décodés aujourd'hui · sondes ${game.probeStock} / ${EXPLORE.probes}`}
                <br />
                <span class="mute">
                  Lancez des sondes (bouton du panneau Navigation, F, gâchette gauche) : à trois, elles donnent
                  l'endroit exact.
                </span>
              </p>
            </>
          )}
          <h3>Saut quantique</h3>
          {inCombat(game) && (
            <p class="warn small">
              En combat : saut verrouillé
              {combatLeft(game) > 0 ? ` encore ${Math.ceil(combatLeft(game))} s` : " tant qu'un ennemi est proche"}.
            </p>
          )}
          <div class="menu">
            {DESTINATIONS.filter((d) => !d.fief || p.known[d.id]).map((d) => {
              const known = p.known[d.id];
              const dist = Math.hypot(d.at.x - P.x, d.at.y - P.y);
              return (
                <button key={d.id} disabled={!known || dist <= 500 || inCombat(game)} onClick={() => a.jump(d.id)}>
                  {known
                    ? `${d.name} · ${(dist / 1000).toFixed(1)} ku`
                    : d.relay
                      ? "Relais éteint"
                      : "Destination inconnue"}
                </button>
              );
            })}
          </div>
          <p class="mute small">
            La carte suspend le vol. Une destination s'ajoute en passant près d'elle. Un relais éteint se rallume en
            restant à côté quelques secondes. Un fief n'y figure que tant que vous le tenez.
          </p>
        </aside>
      </div>
    </div>
  );
}

const num = (v: number, digits = 0) => v.toLocaleString("fr-FR", { maximumFractionDigits: digits });

/** Stat rows shared by the hangar and the shipyard; `vs` shows the change against the ship flown. */
function ShipRows({ st, vs }: { st: ShipStats; vs?: ShipStats }) {
  const row = (label: string, v: number, unit: string, before?: number, digits = 0) => {
    const diff = before === undefined ? 0 : v - before;
    return (
      <div class="stat">
        <span>{label}</span>
        <b>
          {num(v, digits)}
          {unit}
          {Math.abs(diff) >= 0.5 && (
            <small class={diff > 0 ? "ok" : "bad"}>{` ${diff > 0 ? "+" : ""}${num(diff)}`}</small>
          )}
        </b>
      </div>
    );
  };
  return (
    <>
      {row("Coque", st.maxHull, "", vs?.maxHull)}
      {row("Bouclier", st.maxShield, "", vs?.maxShield)}
      {row("Dégâts par seconde", dps(st), "", vs && dps(vs))}
      {row("Vitesse", st.speed, " u/s", vs?.speed)}
      {row("Portée du radar", st.lockRange, " u", vs?.lockRange)}
    </>
  );
}

function ShipCard({ c, game, a }: { c: ShipClass; game: GameState; a: Actions }) {
  const p = game.progress;
  const owned = p.ships.includes(c.id);
  const flown = p.ship === c.id;
  const check = canBuyShip(p, c.id);
  const st = shipStats({ ...p, ship: c.id });
  return (
    <section class={`panel ship-card${flown ? " flown" : ""}`}>
      <p class="ship">
        {c.name} <small>{c.role}</small>
      </p>
      <p class="mute small">{c.pitch}</p>
      <ShipRows st={st} vs={flown ? undefined : shipStats(p)} />
      {!owned && (
        <div class="stat">
          <span>Prix</span>
          <b>{`${GRADES[c.grade].name} · ${c.insignes} insignes · ${num(c.credits)} cr`}</b>
        </div>
      )}
      <div class="menu">
        {flown ? (
          <button disabled>En service</button>
        ) : owned ? (
          <button class="primary" onClick={() => a.flyShip(c.id)}>
            Piloter
          </button>
        ) : (
          <button class="primary" disabled={!check.ok} onClick={() => a.buyShip(c.id)}>
            {check.ok ? `Acheter · ${num(c.credits)} cr, ${c.insignes} insignes` : check.why}
          </button>
        )}
      </div>
    </section>
  );
}

function Shipyard({ game, a }: { game: GameState; a: Actions }) {
  return (
    <div class="cols">
      {SHIPS.map((c) => (
        <ShipCard key={c.id} c={c} game={game} a={a} />
      ))}
    </div>
  );
}

function Outfitter({ game, a }: { game: GameState; a: Actions }) {
  const p = game.progress;
  return (
    <div class="cols four">
      {GEAR.map((g) => {
        const lv = p.gear[g.id] ?? 0;
        const n = nextGear(p, g.id);
        const check = canBuyGear(p, g.id);
        return (
          <section key={g.id} class="panel">
            <p class="ship">
              {g.name} <small>{GEAR_TIERS[lv].name}</small>
            </p>
            <p class="mute small">{g.effect}. L'équipement suit le pilote d'un vaisseau à l'autre.</p>
            <div class="pips">
              {GEAR_TIERS.map((t, i) => (
                <i key={t.name} class={i <= lv ? "on" : ""} title={t.name} />
              ))}
            </div>
            {n && (
              <div class="stat">
                <span>{GEAR_TIERS[n.level].name}</span>
                <b>{`${num(n.credits)} cr${n.grade ? ` · ${GRADES[n.grade].name}` : ""}`}</b>
              </div>
            )}
            <div class="menu">
              <button class="primary" disabled={!check.ok} onClick={() => a.buyGear(g.id)}>
                {n && check.ok
                  ? `Installer ${GEAR_TIERS[n.level].name} · ${num(n.credits)} cr`
                  : check.ok
                    ? ""
                    : check.why}
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** The Fiefs' tribute, on the quay of any post held. */
function FiefPanel({ game, a }: { game: GameState; a: Actions }) {
  const p = game.progress;
  if (!stationDef(game.port).fief) return null;
  const held = heldCount(p);
  const { credits, full } = tribute(p, Date.now());
  const all = held === FIEFS.length;
  return (
    <>
      <h3>Tribut des fiefs</h3>
      <div class="stat">
        <span>
          {held} / {FIEFS.length} postes tenus
        </span>
        <b>{num(tributeRate(p))} cr/h</b>
      </div>
      <Meter v={credits} m={Math.max(1, tributeRate(p) * FIEF.tribute.hours)} cls={full ? "low" : "drone"} />
      <p class="mute small">
        {full
          ? `Coffres pleins : ils ne contiennent que ${FIEF.tribute.hours} h de tribut.`
          : all
            ? "Les quatre postes tenus : tribut augmenté de moitié."
            : "Il s'accumule jeu ouvert ou fermé. Les quatre postes tenus, il augmente de moitié."}
      </p>
      <div class="menu">
        <button disabled={!credits} onClick={a.collectTribute}>
          {credits ? `Encaisser · +${num(credits)} cr` : "Rien à encaisser"}
        </button>
      </div>
    </>
  );
}

/** Harvest drone: what it holds since the last unload, unload and upgrade. */
function DronePanel({ game, a }: { game: GameState; a: Actions }) {
  const p = game.progress;
  const now = Date.now();
  const h = droneHaul(p, now);
  const t = droneTier(p);
  const next = droneNext(p);
  return (
    <>
      <h3>Drone de récolte</h3>
      <div class="stat">
        <span>
          {t.name} · {Math.round(droneRate(p))} cr/h
        </span>
        <b class={h.full ? "warn" : ""}>
          {fmtHours(h.hours)} / {t.hours} h
        </b>
      </div>
      <Meter v={h.hours} m={t.hours} cls={h.full ? "low" : "drone"} />
      <p class="mute small">
        {h.full
          ? "Soute du drone pleine : il attend d'être déchargé."
          : "Il récolte tout seul, jeu ouvert ou fermé, et se décharge à quai."}
      </p>
      <div class="menu">
        <button disabled={h.scrap + h.parts === 0} onClick={a.collectDrone}>
          {h.scrap + h.parts ? `Décharger · ${h.scrap} ferraille, ${h.parts} pièces (${h.value} cr)` : "Drone vide"}
        </button>
        {next && (
          <button class="ghost" disabled={p.credits < next.cost} onClick={a.upgradeDrone}>
            {`Améliorer · ${next.name} (×${next.rate}, ${next.hours} h) · ${next.cost} cr`}
          </button>
        )}
      </div>
    </>
  );
}

function rewardLine(c: Contract): string {
  const bits = [`${num(c.credits)} cr`, `${num(c.xp)} XP`];
  if (c.insignes) bits.push(`${c.insignes} insigne`);
  if (c.parts) bits.push(`${c.parts} pièces`);
  return bits.join(" · ");
}

/** The station board: the contract under way, three offers, and new offers for a few credits. */
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Today's three missions, the streak, and the roaming bosses of the zones whose chapter is over. */
function DailiesPanel({ game }: { game: GameState }) {
  const p = game.progress;
  const d = p.dailies;
  const today = d.day === game.today;
  const r = dailyReward(p);
  const bonus = Math.min(DAILY.streakCap, d.lastFull === game.today ? d.streak : d.streak + 1);
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const left = Math.max(0, midnight - now.getTime());
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  return (
    <section class="panel">
      <h3>Journalières</h3>
      {today && d.list.length ? (
        d.list.map((x) => (
          <div key={x.kind}>
            <div class="stat">
              <span class={x.done ? "ok" : ""}>{dailyText(x)}</span>
              <b class={x.done ? "ok" : ""}>{x.done ? "Remplie" : `${num(x.progress)} / ${num(x.goal)}`}</b>
            </div>
            <Meter v={x.progress} m={x.goal} cls="drone" />
          </div>
        ))
      ) : (
        <p class="mute small">Les missions du jour arrivent au décollage.</p>
      )}
      <div class="stat">
        <span>Chacune</span>
        <b class="gold">{`${num(r.credits)} cr · ${num(r.xp)} XP · ${r.insignes} insignes`}</b>
      </div>
      <div class="stat">
        <span>Série</span>
        <b>
          {plural(d.streak, "jour")} <small class="mute">· bonus {plural(bonus, "insigne")}</small>
        </b>
      </div>
      <p class="mute small">
        {`Renouvelées à minuit, dans ${hours} h ${String(minutes).padStart(2, "0")}. Les trois remplies dans la journée donnent un bonus d'insignes qui grandit chaque jour d'affilée (${DAILY.streakCap} au plus).`}
      </p>
      <h3>Boss errants</h3>
      {ROVERS.bosses.map((b, z) => (
        <div key={b.name} class="stat">
          <span class={roverOpen(p, z) ? "" : "mute"}>{`« ${b.name} » · ${ZONES[z].name}`}</span>
          <b class={roverOpen(p, z) ? "gold" : "mute"}>
            {roverOpen(p, z) ? `${ROVERS.insignes[z]} insignes` : `après le chapitre ${z + 1}`}
          </b>
        </div>
      ))}
      <p class="mute small">{`Abattus : ${p.rovers}. Un boss errant rôde parfois, escorté, dans une zone dont le chapitre est fini.`}</p>
      {p.level >= EXPLORE.level && (
        <>
          <h3>Exploration</h3>
          <div class="stat">
            <span>Sites cachés décodés</span>
            <b>{p.sites}</b>
          </div>
          <div class="stat">
            <span>Archives de la Chute lues</span>
            <b>{`${p.archives} / ${ARCHIVES.length}`}</b>
          </div>
          <p class="mute small">{`Chaque jour, ${EXPLORE.perZone} sites cachés par zone : reliques, caches de contrebande, archives.`}</p>
        </>
      )}
    </section>
  );
}

function Contracts({ game, a }: { game: GameState; a: Actions }) {
  const p = game.progress;
  const cur = p.contract;
  const list = offers(p, game.port);
  const cost = rerollCost(p);
  return (
    <div class="cols split">
      <div class="stack">
        <section class="panel">
          <h3>Contrat en cours</h3>
          {cur ? (
            <>
              <p class="ship">
                {contractTitle(cur)} <small>{stationDef(cur.from).name}</small>
              </p>
              <p class="small">{contractText(cur)}</p>
              <div class="stat">
                <span>Avancement</span>
                <b>
                  {cur.progress} / {cur.goal}
                </b>
              </div>
              <Meter v={cur.progress} m={cur.goal} cls="drone" />
              <div class="stat">
                <span>Prime</span>
                <b class="gold">{rewardLine(cur)}</b>
              </div>
              <div class="menu">
                <button class="ghost" onClick={a.abandonContract}>
                  Abandonner le contrat
                </button>
              </div>
            </>
          ) : (
            <p class="mute small">
              Aucun contrat. Choisissez une offre : primes, récupération, livraison, relevés. Un contrat se remplit où
              que vous soyez, et paie dès qu'il est rempli.
            </p>
          )}
          <div class="stat">
            <span>Contrats remplis</span>
            <b>{p.contractsDone}</b>
          </div>
          <div class="menu">
            <button disabled={p.credits < cost} onClick={a.rerollBoard}>
              {`Nouvelles offres · ${num(cost)} cr`}
            </button>
          </div>
        </section>
        {list.map((c, i) => (
          <section key={`${p.boardSeed}-${i}`} class="panel">
            <h3>{contractTitle(c)}</h3>
            <p class="small">{contractText(c)}</p>
            <div class="stat">
              <span>Prime</span>
              <b class="gold">{rewardLine(c)}</b>
            </div>
            <div class="menu">
              <button class="primary" disabled={!!cur} onClick={() => a.acceptContract(i)}>
                {cur ? "Un contrat à la fois" : "Accepter"}
              </button>
            </div>
          </section>
        ))}
      </div>
      <div class="stack">
        <DailiesPanel game={game} />
      </div>
    </div>
  );
}

/** What a recipe costs, on one line. */
function costLine(c: Cost, n = 1): string {
  const parts: string[] = [];
  if (c.credits) parts.push(`${num(c.credits * n)} cr`);
  if (c.scrap) parts.push(`${c.scrap * n} ferraille`);
  if (c.parts) parts.push(plural(c.parts * n, "pièce"));
  for (const o of ORES) if (c.ore?.[o.kind]) parts.push(`${(c.ore[o.kind] ?? 0) * n} ${o.name.toLowerCase()}`);
  return parts.join(" · ");
}

const mmss = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return t >= 60 ? `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, "0")} s` : `${t} s`;
};

/** Station workshop: the order under way, consumables, Mk V gear from plans. */
function Workshop({ game, a }: { game: GameState; a: Actions }) {
  const p = game.progress;
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const now = Date.now();
  const c = p.craft;
  return (
    <div class="cols workshop">
      <section class="panel">
        <h3>Atelier</h3>
        {c ? (
          <>
            <p>
              <b>{`${c.n > 1 ? `${c.n} × ` : ""}${craftName(c.kind, c.id)}`}</b>
            </p>
            <Meter v={Math.min(c.end - c.start, now - c.start)} m={c.end - c.start} cls="xp" />
            <p class="mute small">
              {now >= c.end
                ? "Prêt : la navette de l'Atelier livre dans l'instant."
                : `Prêt dans ${mmss(c.end - now)}, même hors ligne ; livré où que vous soyez.`}
            </p>
          </>
        ) : (
          <p class="mute small">Libre. Une commande à la fois ; elle avance en temps réel, jeu ouvert ou fermé.</p>
        )}
        <h3>Soute</h3>
        {ORES.map((o) => (
          <div class="stat" key={o.kind}>
            <span class="ore">
              <OreGem color={o.color} />
              {o.name}
            </span>
            <b>{p.ore[o.kind]}</b>
          </div>
        ))}
        <div class="stat">
          <span>Ferraille · pièces</span>
          <b>{`${p.scrap} · ${p.parts}`}</b>
        </div>
        <p class="mute small">{`Soute à minerai : ${holdUsed(p)} / ${holdMax(p)}. Minerai extrait au laser sur les rochers (dès le niveau ${MINING.level}).`}</p>
      </section>
      <section class="panel wide-row">
        <h3>Consommables</h3>
        <div class="recipes">
          {ITEMS.map((it) => (
            <div key={it.id} class="recipe">
              <div class="stat">
                <span>
                  <b>{it.name}</b> <small class="mute">{`touche ${ITEMS.indexOf(it) + 5}`}</small>
                </span>
                <b>{`${p.items[it.id]} / ${it.max}`}</b>
              </div>
              <p class="mute small">{`${it.effect[0].toUpperCase()}${it.effect.slice(1)}. ${costLine(it.cost)} · ${mmss(it.time * 1000)}`}</p>
              <div class="menu row">
                {WORKSHOP.batches.map((n) => {
                  const ck = canCraftItem(game, it.id, n);
                  return (
                    <button key={n} disabled={!ck.ok} onClick={() => a.craftItem(it.id, n)}>
                      {ck.ok ? `Fabriquer × ${n}` : n === 1 ? ck.why : `× ${n}`}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section class="panel">
        <h3>Équipement Mk V</h3>
        <p class="mute small">{`Sur plan, une fois le Mk IV installé. ${costLine(MK5.cost)} · ${mmss(MK5.time * 1000)}. Plans : boss errants, reliques, élites nommés, dès le niveau ${PLAN_LEVEL}.`}</p>
        {GEAR.map((g) => {
          const ck = canCraftGear(game, g.id);
          const done = (p.gear[g.id] ?? 0) >= GEAR_TIERS.length - 1;
          return (
            <div key={g.id} class="stat">
              <span>
                {g.name} <small class="mute">{done ? "Mk V" : p.plans.includes(g.id) ? "plan" : "sans plan"}</small>
              </span>
              <button class="small-btn" disabled={!ck.ok} onClick={() => a.craftGear(g.id)}>
                {ck.ok ? "Fabriquer" : ck.why}
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}

const GOODS: readonly { id: Good; name: string; color?: string }[] = [
  { id: "scrap", name: "Ferraille" },
  { id: "parts", name: "Pièces récupérées" },
  ...ORES.map((o) => ({ id: o.kind, name: o.name, color: o.color })),
];

/** Station shop: the workshop's materials against credits. */
function Shop({ game, a }: { game: GameState; a: Actions }) {
  const p = game.progress;
  const room = holdMax(p) - holdUsed(p);
  const tight = room < Math.max(...SHOP.lots);
  if (p.level < SHOP.level)
    return (
      <section class="panel shop-panel">
        <h3>Boutique</h3>
        <p>{`Réservée aux pilotes confirmés : elle ouvre au grade ${GRADES[gradeAt(SHOP.level)].name}, niveau ${SHOP.level}.`}</p>
        <p class="mute small">
          D'ici là, ferraille, pièces et minerai se gagnent en vol : ennemis, épaves, rochers au laser minier.
        </p>
      </section>
    );
  return (
    <section class="panel shop-panel">
      <h3>Boutique</h3>
      <p class="mute small">
        {`Dépannage au prix fort : ${shopMarkup(p)} fois le prix de vente, et les prix montent avec votre niveau. Soute à minerai : ${holdUsed(p)} / ${holdMax(p)}.`}
      </p>
      <div class="recipes shop">
        {GOODS.map((g) => {
          const locked = p.level < shopLevel(g.id);
          return (
            <div key={g.id} class="recipe">
              <div class="stat">
                <span class="ore">
                  {g.color && <OreGem color={g.color} />}
                  <b>{g.name}</b>
                </span>
                <span>
                  <small class="mute">En réserve </small>
                  <b>{stock(p, g.id)}</b>
                </span>
              </div>
              <p class="mute small">
                {locked
                  ? `En vente dès le niveau ${shopLevel(g.id)}.`
                  : `${num(buyPrice(p, g.id))} crédits l'unité${g.color && tight ? ` · ${room ? `place pour ${room}` : "soute pleine"}` : ""}`}
              </p>
              <div class="menu row">
                {SHOP.lots.map((n) => {
                  const ck = canBuyGood(game, g.id, n);
                  return (
                    <button
                      key={n}
                      disabled={!ck.ok}
                      title={ck.ok ? undefined : ck.why}
                      onClick={() => a.buyGood(g.id, n)}
                    >
                      <b>{`× ${n}`}</b>
                      <small>{`${num(buyPrice(p, g.id) * n)} cr`}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type StationTab = "port" | "contracts" | "workshop" | "shop" | "shipyard" | "outfitter";

function StationScreen({ store, a, game }: { store: Store; a: Actions; game: GameState }) {
  const [tab, setTab] = useState<StationTab>("port");
  const p = game.progress;
  const P = game.player;
  const stats = shipStats(p);
  const mh = stats.maxHull;
  const ship = shipClass(p.ship);
  const cost = repairCost(game);
  const gi = gradeAt(p.level);
  const next = GRADES[gi + 1];
  const st = stationDef(game.port);
  const chapter = currentChapter(p);
  const ch = CHAPTERS[chapter - 1];
  return (
    <div class="screen station">
      <header>
        <div>
          <h1>{st.name}</h1>
          <p class="mute sub">{st.subtitle}</p>
        </div>
        <div class="st-side">
          <div class="wallet">
            <span class="gold">{num(p.credits)} cr</span>
            <span>{p.insignes} insignes</span>
          </div>
          <button class="primary launch" onClick={a.undock}>
            Décoller
          </button>
        </div>
      </header>
      {store.towed && (
        <p class="notice">Vaisseau remorqué après sa destruction : la soute est intacte, la coque est à réparer.</p>
      )}
      <nav class="tabs">
        {(
          [
            ["port", "Quai"],
            ["contracts", "Contrats"],
            ["workshop", "Atelier"],
            ["shop", "Boutique"],
            ...(st.city
              ? ([
                  ["shipyard", "Chantier naval"],
                  ["outfitter", "Équipementier"],
                ] as const)
              : []),
          ] as const
        ).map(([id, label]) => (
          <button key={id} class={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === "contracts" && <Contracts game={game} a={a} />}
      {tab === "workshop" && <Workshop game={game} a={a} />}
      {tab === "shop" && <Shop game={game} a={a} />}
      {st.city && tab === "shipyard" && <Shipyard game={game} a={a} />}
      {st.city && tab === "outfitter" && <Outfitter game={game} a={a} />}
      <div class="cols" hidden={tab !== "port"}>
        <section class="panel">
          <h3>Hangar</h3>
          <p class="ship">
            {ship.name} <small>{ship.role}</small>
          </p>
          <div class="stat">
            <span>État de la coque</span>
            <b>
              {Math.ceil(P.hull)} / {mh}
            </b>
          </div>
          <Meter v={P.hull} m={mh} cls={P.hull / mh < 0.3 ? "low" : "hull"} />
          <ShipRows st={stats} />
          <div class="menu">
            <button class="primary" disabled={cost === 0 || p.credits === 0} onClick={a.repair}>
              {cost === 0
                ? "Coque intacte"
                : p.credits >= cost
                  ? `Réparer · ${cost} cr`
                  : `Réparer en partie · ${p.credits} cr`}
            </button>
            {canEmergencyRepair(game) && (
              <button class="ghost" onClick={a.emergency}>
                Réparation d'urgence gratuite (50 %)
              </button>
            )}
          </div>
          <CloudPanel store={store} a={a} />
        </section>
        <section class="panel">
          <h3>Soute et marché</h3>
          <div class="stat">
            <span>Ferraille</span>
            <b>{p.scrap}</b>
          </div>
          <div class="stat">
            <span>Pièces récupérées</span>
            <b>
              {p.parts} <small class="mute">· {SALVAGE.partPrice} cr pièce</small>
            </b>
          </div>
          {p.beam && (
            <div class="stat">
              <span>Rayon de récupération</span>
              <b class="ok">Installé · {p.salvages} épaves</b>
            </div>
          )}
          <div class="stat">
            <span>Minerai</span>
            <b>
              {holdUsed(p)} / {holdMax(p)} <small class="mute">· {oreValue(p, game.port)} cr</small>
            </b>
          </div>
          <div class="menu">
            <button disabled={p.scrap === 0} onClick={() => a.sell("scrap")}>
              {p.scrap ? `Vendre la ferraille · +${scrapValue(game)} cr` : "Pas de ferraille"}
            </button>
            <button disabled={p.parts === 0} onClick={() => a.sell("parts")}>
              {p.parts ? `Vendre les pièces · +${partsValue(game)} cr` : "Pas de pièces"}
            </button>
            <button disabled={holdUsed(p) === 0} onClick={() => a.sell("ore")}>
              {holdUsed(p) ? `Vendre le minerai · +${oreValue(p, game.port)} cr` : "Pas de minerai"}
            </button>
            <p class="mute small">
              L'Atelier fabrique avec la ferraille, les pièces et le minerai : gardez-en, la Boutique les revend plus
              cher.
            </p>
          </div>
          <FiefPanel game={game} a={a} />
          <DronePanel game={game} a={a} />
          <h3>Grade</h3>
          <div class="grade">
            <Insignia grade={gi} size={56} />
            <div>
              <b class="gold">{GRADES[gi].name}</b>
              <span>
                Niveau {p.level} · {Math.floor(p.xp)} / {xpNeeded(p.level)} XP
              </span>
              {next && <span class="mute">{`Prochain : ${next.name} au niveau ${next.level}`}</span>}
              {next && <span class="mute small">{`Débloque : ${gradeUnlocks(gi + 1).join(", ")}`}</span>}
            </div>
          </div>
        </section>
        <section class="panel">
          <h3>
            Chapitre {chapter} · {ch.name}
          </h3>
          <ol class="quest">
            {QUEST.map((q, i) => {
              if (q.chapter !== chapter) return null;
              const done = i < p.questIndex;
              const cur = i === p.questIndex;
              const locked = cur && p.level < q.level;
              return (
                <li key={q.id} class={done ? "done" : cur ? (locked ? "locked" : "cur") : "next"}>
                  <b>
                    {q.id} · {q.name}
                  </b>
                  <span>
                    {done ? "Accomplie" : locked ? `Niveau ${q.level} requis` : cur ? q.text : `Niveau ${q.level}`}
                  </span>
                </li>
              );
            })}
          </ol>
          <p class="mute small">{ch.pitch}</p>
        </section>
      </div>
    </div>
  );
}

/** Ore crystal of the hold lists, the same gem as the HUD's. */
function OreGem({ color }: { color: string }) {
  return (
    <svg class="gem" viewBox="-10 -11 22 21" aria-hidden="true">
      <g transform="translate(5 3) rotate(28) scale(.55)">
        <path d="M0-10 5-3.5 4.2 6.5 0 9-4.2 6.5-5-3.5Z" fill={color} />
        <path d="M0-10-5-3.5-4.2 6.5 0 9 0-1Z" fill="rgba(255,255,255,.28)" />
        <path d="M0-10 5-3.5 4.2 6.5 0 9 0-1Z" fill="rgba(0,0,0,.22)" />
      </g>
      <g transform="translate(-1 0) rotate(-7)">
        <path d="M0-10 5-3.5 4.2 6.5 0 9-4.2 6.5-5-3.5Z" fill={color} />
        <path d="M0-10-5-3.5-4.2 6.5 0 9 0-1Z" fill="rgba(255,255,255,.28)" />
        <path d="M0-10 5-3.5 4.2 6.5 0 9 0-1Z" fill="rgba(0,0,0,.22)" />
        <path d="M0-10 5-3.5 4.2 6.5 0 9-4.2 6.5-5-3.5Z" fill="none" stroke="rgba(4,8,14,.55)" stroke-width="1.1" />
      </g>
    </svg>
  );
}

export function App({ store, a, game }: { store: Store; a: Actions; game: () => GameState }) {
  useStore(store);
  const g = game();
  const conflict = store.cloud?.view.conflict;
  if (conflict && (store.screen === "title" || store.screen === "station")) return <ConflictPanel c={conflict} a={a} />;
  switch (store.screen) {
    case "title":
      return <Title store={store} a={a} game={g} />;
    case "controls":
      return <Controls a={a} />;
    case "guide":
      return <Guide tab={store.guideTab} onTab={a.guide} onClose={a.closeGuide} onControls={a.controls} />;
    case "pause":
      return <Pause store={store} a={a} />;
    case "station":
      return <StationScreen store={store} a={a} game={g} />;
    case "map":
      return <MapScreen a={a} game={g} />;
    default:
      return null;
  }
}
