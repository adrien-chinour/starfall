import { useEffect, useRef, useState } from "preact/hooks";
import { gradeAt, GRADES } from "../data/grades.ts";
import { CHAPTERS, DESTINATIONS, QUEST, stationDef, type DestId } from "../data/quest.ts";
import { boltDamage, PLAYER, SALVAGE, xpNeeded } from "../data/tuning.ts";
import { zoneAt } from "../data/zones.ts";
import { currentChapter } from "../game/progress.ts";
import { maxHull, maxShield, type GameState } from "../game/state.ts";
import { canEmergencyRepair, partsValue, repairCost, scrapValue } from "../game/station.ts";
import { questTarget } from "../game/targets.ts";
import { insignia } from "./draw.ts";
import { drawSystemMap } from "./map.ts";
import type { Store } from "./store.ts";

export interface Actions {
  newGame: () => void;
  continueGame: () => void;
  resume: () => void;
  quit: () => void;
  undock: () => void;
  repair: () => void;
  emergency: () => void;
  sell: () => void;
  toggleSound: () => void;
  toggleBloom: () => void;
  controls: () => void;
  back: () => void;
  closeMap: () => void;
  jump: (dest: DestId) => void;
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
    </div>
  );
}

function Title({ store, a, game }: { store: Store; a: Actions; game: GameState }) {
  const [confirm, setConfirm] = useState(false);
  const p = game.progress;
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
        <button class="ghost" onClick={a.controls}>
          Commandes
        </button>
      </div>
      <Settings store={store} a={a} />
      <p class="foot">Version 0.2 · chapitres 1 et 2 · solo, sauvegarde dans ce navigateur</p>
    </div>
  );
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
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSystemMap(c, game, r.width, r.height, (now - t0) / 1000);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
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
        <canvas ref={ref} />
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
          <h3>Saut quantique</h3>
          <div class="menu">
            {DESTINATIONS.map((d) => {
              const known = p.known[d.id];
              const dist = Math.hypot(d.at.x - P.x, d.at.y - P.y);
              return (
                <button key={d.id} disabled={!known || dist <= 500} onClick={() => a.jump(d.id)}>
                  {known ? `${d.name} · ${(dist / 1000).toFixed(1)} ku` : "Destination inconnue"}
                </button>
              );
            })}
          </div>
          <p class="mute small">La carte suspend le vol. Une destination s'ajoute en passant près d'elle.</p>
        </aside>
      </div>
    </div>
  );
}

function StationScreen({ store, a, game }: { store: Store; a: Actions; game: GameState }) {
  const p = game.progress;
  const P = game.player;
  const mh = maxHull(p.level);
  const cost = repairCost(game);
  const gi = gradeAt(p.level);
  const next = GRADES[gi + 1];
  const st = stationDef(game.port);
  const chapter = currentChapter(p);
  const ch = CHAPTERS[chapter - 1];
  const sale = scrapValue(game) + partsValue(game);
  return (
    <div class="screen station">
      <header>
        <div>
          <h1>{st.name}</h1>
          <p class="mute">{st.subtitle}</p>
        </div>
        <div class="wallet">
          <span class="gold">{p.credits} crédits</span>
          <span>{p.insignes} insignes</span>
        </div>
      </header>
      {store.towed && (
        <p class="notice">Vaisseau remorqué après sa destruction : la soute est intacte, la coque est à réparer.</p>
      )}
      <div class="cols">
        <section class="panel">
          <h3>Hangar</h3>
          <p class="ship">
            Moucheron <small>Intercepteur léger</small>
          </p>
          <div class="stat">
            <span>Coque</span>
            <b>
              {Math.ceil(P.hull)} / {mh}
            </b>
          </div>
          <Meter v={P.hull} m={mh} cls={P.hull / mh < 0.3 ? "low" : "hull"} />
          <div class="stat">
            <span>Bouclier</span>
            <b>{maxShield(p.level)}</b>
          </div>
          <div class="stat">
            <span>Tourelle</span>
            <b>{`${boltDamage(p.level).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} dégâts · ${(1 / PLAYER.fireCooldown).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} tirs/s`}</b>
          </div>
          <div class="stat">
            <span>Vitesse</span>
            <b>{PLAYER.maxSpeed} u/s</b>
          </div>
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
          <div class="menu">
            <button disabled={sale === 0} onClick={a.sell}>
              {sale ? `Tout vendre · +${sale} cr` : "Soute vide"}
            </button>
          </div>
          <h3>Grade</h3>
          <div class="grade">
            <Insignia grade={gi} size={56} />
            <div>
              <b class="gold">{GRADES[gi].name}</b>
              <span>
                Niveau {p.level} · {Math.floor(p.xp)} / {xpNeeded(p.level)} XP
              </span>
              {next && <span class="mute">{`Prochain : ${next.name} au niveau ${next.level}`}</span>}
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
      <footer>
        <button class="primary big" onClick={a.undock}>
          Décoller
        </button>
      </footer>
    </div>
  );
}

export function App({ store, a, game }: { store: Store; a: Actions; game: () => GameState }) {
  useStore(store);
  const g = game();
  switch (store.screen) {
    case "title":
      return <Title store={store} a={a} game={g} />;
    case "controls":
      return <Controls a={a} />;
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
