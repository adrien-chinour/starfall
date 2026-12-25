import { useEffect, useRef, useState } from "preact/hooks";
import { gradeAt, GRADES } from "../data/grades.ts";
import { CHAPTERS, QUEST } from "../data/quest.ts";
import { boltDamage, PLAYER, xpNeeded } from "../data/tuning.ts";
import { maxHull, maxShield, type GameState } from "../game/state.ts";
import { canEmergencyRepair, repairCost, scrapValue } from "../game/station.ts";
import { insignia } from "./draw.ts";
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
      <p class="foot">Jalon 1 · version 0.1 · solo, sauvegarde dans ce navigateur</p>
    </div>
  );
}

function Controls({ a }: { a: Actions }) {
  const rows: [string, string, string, string][] = [
    ["Se déplacer", "Clic ou glisser", "Toucher ou glisser", "Stick gauche"],
    ["S'arrêter", "Clic sur son vaisseau, clic droit", "Toucher son vaisseau", "B"],
    ["Engager un ennemi", "Clic sur l'ennemi", "Toucher l'ennemi", "A (le plus proche)"],
    ["Changer d'ordre", "Menu autour de la cible", "Menu autour de la cible", "X"],
    ["Amarrer, sauter", "Panneau Navigation, E, 1, 2", "Panneau Navigation", "Y"],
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

function StationScreen({ store, a, game }: { store: Store; a: Actions; game: GameState }) {
  const p = game.progress;
  const P = game.player;
  const mh = maxHull(p.level);
  const cost = repairCost(game);
  const gi = gradeAt(p.level);
  const next = GRADES[gi + 1];
  return (
    <div class="screen station">
      <header>
        <div>
          <h1>Station Origine</h1>
          <p class="mute">Ceinture d'Origine · zone sûre, tourelles de défense actives</p>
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
          <div class="menu">
            <button disabled={p.scrap === 0} onClick={a.sell}>
              {p.scrap ? `Vendre la ferraille · +${scrapValue(game)} cr` : "Soute vide"}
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
          <h3>Quête · {CHAPTERS[0].name}</h3>
          <ol class="quest">
            {QUEST.map((q, i) => {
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
          <p class="mute small">{CHAPTERS[0].pitch}</p>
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
    default:
      return null;
  }
}
