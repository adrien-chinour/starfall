import { useEffect, useRef } from "preact/hooks";
import { RELEASES, releaseDate, type Release } from "../data/changelog.ts";
import { ACTIVITIES, BESTIARY, FAQ, LOOP, PITCH } from "../data/guide.ts";
import { GRADES } from "../data/grades.ts";
import { CHAPTERS, QUEST, STATIONS } from "../data/quest.ts";
import { GEAR, GEAR_TIERS, SHIPS } from "../data/ships.ts";
import { VERSION } from "../data/version.ts";
import { zoneAt, ZONES } from "../data/zones.ts";
import { FOE_NAMES } from "./hud.ts";

export type GuideTab = "about" | "content" | "faq" | "versions";

/** Address of each tab, so that `#faq` opens the guide there. */
export const GUIDE_HASH: Record<GuideTab, string> = {
  about: "guide",
  content: "contenu",
  faq: "faq",
  versions: "versions",
};

export const guideTabOf = (hash: string): GuideTab | null =>
  (Object.keys(GUIDE_HASH) as GuideTab[]).find((t) => GUIDE_HASH[t] === hash.replace(/^#/, "")) ?? null;

const TABS: readonly [GuideTab, string][] = [
  ["about", "Présentation"],
  ["content", "Contenu"],
  ["faq", "Questions"],
  ["versions", "Versions"],
];

const n = (v: number): string => v.toLocaleString("fr-FR");

function About({ onControls }: { onControls: () => void }) {
  const tiles: [number, string][] = [
    [CHAPTERS.length, "chapitres"],
    [QUEST.length, "missions"],
    [ZONES.length, "zones"],
    [STATIONS.length, "stations"],
    [SHIPS.length, "vaisseaux"],
    [Object.keys(BESTIARY).length, "types d'ennemis"],
  ];
  return (
    <div class="guide-body">
      <section class="panel lead">
        {PITCH.map((p) => (
          <p key={p}>{p}</p>
        ))}
        <div class="tiles">
          {tiles.map(([v, label]) => (
            <div key={label}>
              <b>{v}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>
      <div class="cols">
        <section class="panel">
          <h3>Une sortie</h3>
          <ol class="steps">
            {LOOP.map(([k, v]) => (
              <li key={k}>
                <b>{k}</b> : {v}
              </li>
            ))}
          </ol>
        </section>
        <section class="panel">
          <h3>Piloter</h3>
          <p>
            Un clic, un toucher ou le stick gauche pose une destination ; le vaisseau s'y rend et sa tourelle vise seule
            l'ennemi le plus proche. Toucher un ennemi l'engage, un menu autour de lui change d'ordre : orbiter,
            approcher, garder la distance.
          </p>
          <p class="mute small">Souris, écran tactile ou manette : le dernier appareil utilisé prend la main.</p>
          <button class="ghost" onClick={onControls}>
            Toutes les commandes
          </button>
        </section>
        <section class="panel">
          <h3>Votre partie</h3>
          <p>
            Sauvegardée sur l'appareil à chaque amarrage, puis en ligne sans compte après la première mission. Un code
            de transfert la reprend sur un autre appareil.
          </p>
          <p class="mute small">
            Le jeu est entièrement généré par le code : vaisseaux, décors et sons. Aucun achat, aucune publicité.
          </p>
        </section>
      </div>
    </div>
  );
}

function Content() {
  const sections: [string, string][] = [
    ["g-quest", "Quête"],
    ["g-ships", "Vaisseaux"],
    ["g-gear", "Équipement"],
    ["g-grades", "Grades"],
    ["g-foes", "Ennemis"],
    ["g-world", "Zones et stations"],
    ["g-more", "Activités"],
  ];
  return (
    <div class="guide-body">
      <nav class="chips">
        {sections.map(([id, label]) => (
          <button
            key={id}
            class="ghost"
            onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            {label}
          </button>
        ))}
      </nav>
      <section class="panel" id="g-quest">
        <h3>Quête principale</h3>
        <ol class="chapters">
          {CHAPTERS.map((c, i) => (
            <li key={c.name}>
              <div class="row-head">
                <b>
                  {i + 1}. {c.name}
                </b>
                <span class="mute small">
                  {c.zone} · niveaux {c.levels} · {QUEST.filter((m) => m.chapter === i + 1).length} missions
                </span>
              </div>
              <p>{c.pitch}</p>
              <p class="mute small">Boss : {c.boss}</p>
            </li>
          ))}
        </ol>
      </section>
      <section class="panel" id="g-ships">
        <h3>Vaisseaux</h3>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>Vaisseau</th>
                <th>Grade</th>
                <th>Prix</th>
                <th>Coque</th>
                <th>Bouclier</th>
                <th>Dégâts</th>
                <th>Tourelles</th>
                <th>Vitesse</th>
              </tr>
            </thead>
            <tbody>
              {SHIPS.map((c) => (
                <tr key={c.id}>
                  <th>
                    {c.name}
                    <small class="sub">{c.role}</small>
                  </th>
                  <td>{GRADES[c.grade].name}</td>
                  <td>{c.insignes || c.credits ? `${n(c.insignes)} insignes, ${n(c.credits)} cr` : "offert"}</td>
                  <td>×{n(c.hull)}</td>
                  <td>×{n(c.shield)}</td>
                  <td>×{n(c.damage)}</td>
                  <td>{c.guns.length}</td>
                  <td>{c.speed} u/s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="mute small">
          Coque, bouclier et dégâts multiplient ceux du pilote, qui montent avec son niveau. Chantier naval : cité Lumen
          et Citadelle.
        </p>
      </section>
      <section class="panel" id="g-gear">
        <h3>Équipement</h3>
        <table>
          <tbody>
            {GEAR.map((g) => (
              <tr key={g.id}>
                <th>{g.name}</th>
                <td>{g.effect}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p class="mute small">
          {GEAR_TIERS.map((t, i) =>
            i === 0
              ? `${t.name} : d'origine`
              : t.credits
                ? `${t.name} : ${n(t.credits)} cr, grade ${GRADES[t.grade].name}`
                : `${t.name} : fabriqué sur plan à l'Atelier`,
          ).join(" · ")}
          . Équipementier : cité Lumen et Citadelle.
        </p>
      </section>
      <section class="panel" id="g-grades">
        <h3>Grades</h3>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>Grade</th>
                <th>Niveau</th>
                <th>Ouvre l'achat de</th>
              </tr>
            </thead>
            <tbody>
              {GRADES.map((g, i) => {
                const opens = [
                  ...SHIPS.filter((c) => c.grade === i && (c.insignes || c.credits)).map((c) => c.name),
                  ...GEAR_TIERS.filter((t) => t.grade === i && t.credits).map((t) => `équipement ${t.name}`),
                ];
                return (
                  <tr key={g.name}>
                    <th>{g.name}</th>
                    <td>{g.level}</td>
                    <td>{opens.join(", ") || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section class="panel" id="g-foes">
        <h3>Ennemis</h3>
        {ZONES.map((z, zi) => (
          <div key={z.name} class="foes">
            <h4 style={{ color: z.color }}>{z.name}</h4>
            <ul>
              {(Object.keys(BESTIARY) as (keyof typeof BESTIARY)[])
                .filter((k) => BESTIARY[k].zone === zi)
                .map((k) => (
                  <li key={k} class={BESTIARY[k].boss ? "boss" : ""}>
                    <b>{FOE_NAMES[k]}</b>
                    {BESTIARY[k].boss ? " · boss" : ""} : {BESTIARY[k].text}
                  </li>
                ))}
            </ul>
          </div>
        ))}
        <p class="mute small">
          Un élite porte un ou deux affixes : blindé (dégâts subis réduits), rapide, régénérant. Les ennemis restent
          passifs tant qu'on n'entre pas dans leur rayon de détection.
        </p>
      </section>
      <section class="panel" id="g-world">
        <h3>Zones et stations</h3>
        <div class="scroll">
          <table>
            <thead>
              <tr>
                <th>Zone</th>
                <th>Niveaux</th>
                <th>Distance</th>
                <th>Stations</th>
              </tr>
            </thead>
            <tbody>
              {ZONES.map((z) => (
                <tr key={z.name}>
                  <th style={{ color: z.color }}>{z.name}</th>
                  <td>
                    {z.lvLo} à {z.lvHi}
                  </td>
                  <td>
                    {n(z.inner)} à {n(z.outer)} u
                  </td>
                  <td>
                    {STATIONS.filter((st) => zoneAt(Math.hypot(st.at.x, st.at.y)) === z)
                      .map((st) => (st.city ? `${st.name} (chantier naval, équipementier)` : st.name))
                      .join(", ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section class="panel" id="g-more">
        <h3>Activités</h3>
        <dl class="acts">
          {ACTIVITIES.map((x) => (
            <div key={x.name}>
              <dt>
                {x.name} <small>{x.when}</small>
              </dt>
              <dd>{x.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

function Faq() {
  return (
    <div class="guide-body">
      <section class="panel">
        {FAQ.map((f, i) => (
          <details key={f.q} class="faq" open={i === 0}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </section>
    </div>
  );
}

function ReleaseCard({ r, latest }: { r: Release; latest: string | null }) {
  const pending = r.version === null;
  return (
    <section class={`panel release${pending ? " pending" : ""}`}>
      <div class="row-head">
        <h2>{pending ? `Depuis la ${latest ?? VERSION}` : r.version}</h2>
        {r.version === VERSION && <span class="tag-live">version en jeu</span>}
        <span class="mute">{pending ? "pas encore numérotée" : `${releaseDate(r.date)} · ${r.title}`}</span>
      </div>
      <ul>
        {r.items.map((it) => (
          <li key={it}>{it}</li>
        ))}
      </ul>
    </section>
  );
}

function Versions() {
  const latest = RELEASES.find((r) => r.version)?.version ?? null;
  return (
    <div class="guide-body">
      {RELEASES.filter((r) => r.items.length > 0).map((r) => (
        <ReleaseCard key={r.version ?? "pending"} r={r} latest={latest} />
      ))}
    </div>
  );
}

export function Guide({
  tab,
  onTab,
  onClose,
  onControls,
}: {
  tab: GuideTab;
  onTab: (t: GuideTab) => void;
  onClose: () => void;
  onControls: () => void;
}) {
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => top.current?.scrollTo({ top: 0 }), [tab]);
  return (
    <div class="screen guide" ref={top}>
      <header>
        <div>
          <h1>Guide de Starfall</h1>
          <p class="mute">Version {VERSION} · solo, dans le navigateur</p>
        </div>
        <button class="ghost" onClick={onClose}>
          Fermer
        </button>
      </header>
      <nav class="tabs">
        {TABS.map(([id, label]) => (
          <button key={id} class={tab === id ? "on" : ""} onClick={() => onTab(id)}>
            {label}
          </button>
        ))}
      </nav>
      {tab === "about" && <About onControls={onControls} />}
      {tab === "content" && <Content />}
      {tab === "faq" && <Faq />}
      {tab === "versions" && <Versions />}
    </div>
  );
}
