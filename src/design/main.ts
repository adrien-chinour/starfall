/** Design board: a 3D viewer and a catalogue of every model, plus the game's tokens and components. */
import "../style.css";
import "./design.css";
import {
  AdditiveBlending,
  Box3,
  Group,
  InstancedMesh,
  type Material,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Points,
  Scene,
  Sprite,
  Vector3,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GRADES } from "../data/grades.ts";
import { bloomPass, lightScene, setupRenderer } from "../render/lighting.ts";
import { flameTexture, glowTexture, hullTextures, type Livery, PALETTES } from "../render/textures.ts";
import { bar, COL, frame, insignia, tacticIcon } from "../ui/draw.ts";
import { CATALOGUE, type Entry, FAMILIES } from "./catalogue.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tex = { flame: flameTexture(), glow: glowTexture() };
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TILT = 0.42;

/** A renderer with the game's light, colour pipeline and bloom. */
class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 1, 60000);
  private composer: EffectComposer;

  constructor(canvas: HTMLCanvasElement, keep = false) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: keep });
    setupRenderer(this.renderer);
    lightScene(this.scene, this.renderer);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(bloomPass());
    this.composer.addPass(new OutputPass());
  }

  size(w: number, h: number, dpr: number): void {
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Frames a sphere of radius r at the origin from azimuth az and elevation el. */
  aim(r: number, az: number, el: number, zoom = 1): void {
    const fit = Math.min(1, this.camera.aspect);
    const d = (r / Math.sin(((this.camera.fov / 2) * Math.PI) / 180) / fit) * 1.05 * zoom;
    this.camera.position.set(-d * Math.cos(el) * Math.cos(az), d * Math.sin(el), -d * Math.cos(el) * Math.sin(az));
    this.camera.near = Math.max(0.5, d - r * 4);
    this.camera.far = d + r * 4;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  render(): void {
    this.composer.render();
  }
}

/** Hull size: solid meshes only, flames, sprites, particles and additive halos left out. */
function measure(o: Object3D): Box3 {
  o.updateMatrixWorld(true);
  const box = new Box3();
  const additive = (m: Material | Material[]) =>
    (Array.isArray(m) ? m : [m]).every((x) => x.blending === AdditiveBlending || x.transparent);
  o.traverse((c) => {
    if (!(c instanceof Mesh) || c instanceof Sprite || c instanceof Points || c.name === "flame") return;
    if (additive(c.material as Material | Material[])) return;
    if (c instanceof InstancedMesh) {
      c.computeBoundingBox();
      if (c.boundingBox) box.union(c.boundingBox.clone().applyMatrix4(c.matrixWorld));
      return;
    }
    c.geometry.computeBoundingBox();
    if (c.geometry.boundingBox) box.union(c.geometry.boundingBox.clone().applyMatrix4(c.matrixWorld));
  });
  if (box.isEmpty()) box.setFromObject(o);
  return box;
}

interface Model {
  pivot: Group;
  /** Length along the nose (x) and span (z), u. */
  len: number;
  span: number;
  radius: number;
}

const cache = new Map<string, Model>();

function model(e: Entry, elite: boolean): Model {
  const key = `${e.id}${elite ? ":elite" : ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const o = (elite && e.elite ? e.elite : e.build)(tex);
  o.position.set(0, 0, 0);
  const box = measure(o);
  const c = box.getCenter(new Vector3());
  o.position.sub(c);
  const pivot = new Group();
  pivot.add(o);
  const size = box.getSize(new Vector3());
  const m = { pivot, len: size.x, span: size.z, radius: size.length() / 2 };
  cache.set(key, m);
  return m;
}

const fmt = (v: number) => Math.round(v).toLocaleString("fr-FR");
const famName = (e: Entry) => FAMILIES.find((f) => f.id === e.family)?.name ?? "";

// Viewer.
const canvas = $<HTMLCanvasElement>("view");
const stage = new Stage(canvas);
let current = CATALOGUE.findIndex((e) => e.id === "leviathan");
let elite = false;
let game = false;
let spin = !reduced;
/** Three-quarter front view: nose (+x) towards the camera, from the left. */
const FRONT = 2.35;
let az = FRONT;
let el = 0.5;
let zoom = 0.8;
let shown: Model | null = null;
let dirty = true;
let visible = true;

function show(i: number): void {
  current = (i + CATALOGUE.length) % CATALOGUE.length;
  const e = CATALOGUE[current];
  if (!e.elite) elite = false;
  if (shown) stage.scene.remove(shown.pivot);
  shown = model(e, elite);
  stage.scene.add(shown.pivot);
  zoom = 0.8;
  $("v-fam").textContent = famName(e);
  const variant = (e.eliteName ?? "élite").toLowerCase();
  $("v-name").textContent = elite ? `${e.name}, ${variant}` : e.name;
  $("v-note").textContent = e.note;
  $("v-dims").textContent = `${fmt(shown.len)} u de long · ${fmt(shown.span)} u d'envergure`;
  const eb = $<HTMLButtonElement>("elite");
  eb.hidden = !e.elite;
  eb.textContent = e.eliteName ?? "Élite";
  eb.setAttribute("aria-pressed", String(elite));
  for (const c of document.querySelectorAll<HTMLElement>(".card"))
    c.setAttribute("aria-current", String(c.dataset.id === e.id));
  dirty = true;
}

function resize(): void {
  const r = canvas.getBoundingClientRect();
  stage.size(Math.max(1, r.width), Math.max(1, r.height), Math.min(devicePixelRatio, 2));
  dirty = true;
}

let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (visible && shown) {
    if (spin && !drag) {
      az += dt * 0.3;
      dirty = true;
    }
    if (dirty) {
      stage.aim(shown.radius, game ? 0 : az, game ? Math.PI / 2 - TILT : el, zoom);
      stage.render();
      dirty = false;
    }
  }
  requestAnimationFrame(loop);
}

let drag = false;
const pts = new Map<number, { x: number; y: number }>();
let pinch = 0;
canvas.addEventListener("pointerdown", (ev) => {
  canvas.setPointerCapture(ev.pointerId);
  pts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  drag = true;
});
canvas.addEventListener("pointermove", (ev) => {
  const p = pts.get(ev.pointerId);
  if (!p) return;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    p.x = ev.clientX;
    p.y = ev.clientY;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) zoom = Math.min(3, Math.max(0.35, zoom * (pinch / d)));
    pinch = d;
  } else {
    if (game) setMode(false);
    az += (ev.clientX - p.x) * 0.01;
    el = Math.min(1.5, Math.max(0.05, el + (ev.clientY - p.y) * 0.008));
    p.x = ev.clientX;
    p.y = ev.clientY;
  }
  dirty = true;
});
const up = (ev: PointerEvent) => {
  pts.delete(ev.pointerId);
  pinch = 0;
  drag = pts.size > 0;
};
canvas.addEventListener("pointerup", up);
canvas.addEventListener("pointercancel", up);
canvas.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    zoom = Math.min(3, Math.max(0.35, zoom * Math.exp(ev.deltaY * 0.001)));
    dirty = true;
  },
  { passive: false },
);

function setMode(on: boolean): void {
  game = on;
  $("mode").setAttribute("aria-pressed", String(on));
  if (on) setSpin(false);
  dirty = true;
}
function setSpin(on: boolean): void {
  spin = on;
  $("spin").setAttribute("aria-pressed", String(on));
  if (on && game) setMode(false);
}
$("mode").addEventListener("click", () => setMode(!game));
$("spin").addEventListener("click", () => setSpin(!spin));
$("elite").addEventListener("click", () => {
  elite = !elite;
  show(current);
});
$("prev").addEventListener("click", () => show(current - 1));
$("next").addEventListener("click", () => show(current + 1));
document.addEventListener("keydown", (ev) => {
  if (!(ev.target instanceof HTMLElement) || ev.target.closest("input,textarea")) return;
  if (ev.key === "ArrowLeft" && visible) show(current - 1);
  if (ev.key === "ArrowRight" && visible) show(current + 1);
});
new ResizeObserver(resize).observe(canvas);
new IntersectionObserver((es) => {
  visible = es.some((x) => x.isIntersecting);
  dirty = true;
}).observe(canvas);
document.addEventListener("visibilitychange", () => {
  visible = !document.hidden;
  dirty = true;
});

// Catalogue: cards first, thumbnails filled one by one.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
$("families").innerHTML = FAMILIES.map(
  (f) =>
    `<div class="family"><h3>${esc(f.name)}</h3><p>${esc(f.note)}</p><div class="cards">${CATALOGUE.filter(
      (e) => e.family === f.id,
    )
      .map(
        (e) =>
          `<button class="card" data-id="${e.id}" aria-current="false"><i class="ph" role="img" aria-label="${esc(e.name)}"></i><span>${esc(e.name)}${e.elite ? ` <small>· ${esc((e.eliteName ?? "élite").toLowerCase())}</small>` : ""}</span></button>`,
      )
      .join("")}</div></div>`,
).join("");
$("families").addEventListener("click", (ev) => {
  const card = (ev.target as HTMLElement).closest<HTMLElement>(".card");
  if (!card) return;
  elite = false;
  show(CATALOGUE.findIndex((e) => e.id === card.dataset.id));
  canvas.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
});

async function thumbnails(): Promise<void> {
  const c = document.createElement("canvas");
  const t = new Stage(c, true);
  t.size(400, 250, 1);
  const progress = $("progress");
  for (const [i, e] of CATALOGUE.entries()) {
    progress.textContent = `Atelier : ${i + 1} / ${CATALOGUE.length} modèles`;
    await new Promise((r) => setTimeout(r, 0));
    const m = model(e, false);
    const copy = m.pivot.clone();
    t.scene.add(copy);
    t.aim(m.radius, FRONT, 0.55, 0.7);
    // The first frame after compiling the shaders comes out without its bloom: draw it twice.
    if (i === 0) t.render();
    t.render();
    const url = c.toDataURL("image/webp", 0.86);
    t.scene.remove(copy);
    const ph = document.querySelector(`.card[data-id="${e.id}"] .ph`);
    if (ph) {
      const img = new Image();
      img.alt = e.name;
      img.src = url;
      ph.replaceWith(img);
    }
  }
  progress.textContent = `${CATALOGUE.length} modèles, rendus par le code du jeu.`;
  t.renderer.dispose();
  sizes();
}

/** Length bars of every ship and foe, measured on the models. */
function sizes(): void {
  const rows = CATALOGUE.filter((e) => ["pilote", "essaim", "rouille", "escadre", "abysse"].includes(e.family))
    .map((e) => ({ e, len: model(e, false).len }))
    .sort((a, b) => a.len - b.len);
  const max = Math.max(...rows.map((r) => r.len));
  const boss = new Set(["croc", "reine", "varek", "hurlant", "veilleur"]);
  $("sizes").innerHTML = rows
    .map(
      ({ e, len }) =>
        `<div class="size ${e.family === "pilote" ? "pilote" : boss.has(e.id) ? "boss" : ""}"><b>${esc(e.name)}</b><i style="width:${((len / max) * 100).toFixed(1)}%"></i><em>${fmt(len)} u</em></div>`,
    )
    .join("");
}

// Colours.
const TOKENS: readonly [string, readonly [string, string, string][]][] = [
  [
    "Surfaces et texte",
    [
      ["Vide", "#02040a", "fond de l'espace et des écrans"],
      ["Panneau", "rgba(6,11,19,.82)", "panneaux translucides"],
      ["Arête", "#26364b", "bordures, séparateurs"],
      ["Bordure de bouton", "#36506e", "boutons au repos"],
      ["Texte", "#d5dfea", "texte principal"],
      ["Texte secondaire", "#8a9bb0", "aide, libellés"],
    ],
  ],
  [
    "Sens",
    [
      ["Cyan", "#4fc3f7", "à soi : liserés, tirs, bouclier, quête de vol"],
      ["Rouge", "#e5483b", "ennemis, tirs ennemis, coque basse"],
      ["Or", "#e9b65a", "butin, crédits, quête, récompenses"],
      ["Vert", "#5fd38d", "gain, mission faite"],
      ["Braise", "#ff7832", "évents thermiques, chaleur"],
    ],
  ],
  [
    "Fils d'activité",
    [
      ["Contrats", "#c39bff", "panneau, repère et carte"],
      ["Incidents", "#ffab40", "détresse, cache, embuscade"],
      ["Boss errants", "#ff6e6e", "repère et marque de carte"],
      ["Exploration", "#5ff2d6", "sondes, sites, décodage"],
    ],
  ],
  [
    "Rareté",
    [
      ["Commun", "#a9b3bf", ""],
      ["Peu commun", "#5fd38d", ""],
      ["Rare", "#5b9dff", ""],
      ["Épique", "#b47cff", ""],
      ["Légendaire", "#e9b65a", ""],
    ],
  ],
];
$("tokens").innerHTML = TOKENS.map(
  ([title, list]) =>
    `<p class="label">${esc(title)}</p><div class="tokens">${list
      .map(
        ([n, v, use]) =>
          `<div class="sw"><i style="background:${v}"></i><div><b>${esc(n)}</b><code>${esc(v)}</code>${use ? `<br><span class="mute small">${esc(use)}</span>` : ""}</div></div>`,
      )
      .join("")}</div>`,
).join("");

// Liveries, painted on demand: each costs a full hull texture.
const LIVERIES: readonly [Livery, string][] = [
  ["player", "Pilote"],
  ["station", "Station"],
  ["lumen", "Lumen"],
  ["outpost", "Avant-poste"],
  ["citadel", "Citadelle"],
  ["rust", "Pirates"],
  ["boss", "« Croc »"],
  ["chitin", "Chitine"],
  ["stealth", "Furtif"],
  ["cinder", "Cendre"],
  ["legion", "Escadre noire"],
  ["abyss", "Abysse"],
  ["wreck", "Épave"],
];
$("liveries").innerHTML = LIVERIES.map(
  ([id, name]) =>
    `<div class="livery"><canvas width="320" height="160" data-livery="${id}"></canvas><div><b>${esc(name)}</b><i class="chip" title="Liseré" style="background:${PALETTES[id].seam}"></i><i class="chip" title="Bande" style="background:${PALETTES[id].stripe}"></i></div></div>`,
).join("");
const paint = new IntersectionObserver((es) => {
  for (const x of es) {
    if (!x.isIntersecting) continue;
    paint.unobserve(x.target);
    const cv = x.target as HTMLCanvasElement;
    const id = cv.dataset.livery as Livery;
    const t = hullTextures(id, 7 + LIVERIES.findIndex(([l]) => l === id) * 13);
    const ctx = cv.getContext("2d");
    if (!ctx) continue;
    const crop = (img: HTMLCanvasElement) => {
      const w = img.width * 0.5;
      ctx.drawImage(img, img.width * 0.25, img.height * 0.36, w, w / 2, 0, 0, cv.width, cv.height);
    };
    crop(t.map.image as HTMLCanvasElement);
    t.map.dispose();
    t.emissive.dispose();
  }
});
for (const cv of document.querySelectorAll("[data-livery]")) paint.observe(cv);

// HUD specimens, drawn by the HUD's own helpers.
function hud(): void {
  const cv = $<HTMLCanvasElement>("hudspec");
  const c = cv.getContext("2d");
  if (!c) return;
  const k = 2;
  cv.width = 360 * k;
  cv.height = 150 * k;
  c.scale(k, k);
  frame(c, 12, 12, 236, 84);
  bar(c, 24, 38, 212, 312, 420, "#8e9aa8", "#eef3f8", "Coque");
  bar(c, 24, 62, 212, 180, 240, "#1f7fb0", COL.cy, "Bouclier");
  bar(c, 24, 86, 212, 60, 420, "#8f1f17", COL.foe, "Coque");
  frame(c, 262, 12, 86, 84, COL.gold);
  insignia(c, 5, 305, 54, 52);
  frame(c, 12, 108, 336, 30, COL.foe);
  c.fillStyle = COL.ink;
  c.font = `700 15px Rajdhani, sans-serif`;
  c.fillText("Frégate élite · niv. 17", 24, 128);

  const tv = $<HTMLCanvasElement>("tactic");
  const t = tv.getContext("2d");
  if (!t) return;
  tv.width = 360 * k;
  tv.height = 70 * k;
  t.scale(k, k);
  for (const [i, id] of ["orbit", "approach", "range"].entries()) {
    const x = 60 + i * 120;
    t.fillStyle = "rgba(6,11,19,.82)";
    t.strokeStyle = "rgba(79,195,247,.6)";
    t.lineWidth = 1.5;
    t.beginPath();
    t.arc(x, 35, 24, 0, Math.PI * 2);
    t.fill();
    t.stroke();
    tacticIcon(t, id, x, 35);
  }
}

// Grade insignia.
$("grades").innerHTML = GRADES.map(
  (g, i) =>
    `<div class="grade-card"><canvas width="144" height="168" data-grade="${i}"></canvas><b>${esc(g.name)}</b><span>niveau ${g.level}</span></div>`,
).join("");
for (const cv of document.querySelectorAll<HTMLCanvasElement>("[data-grade]")) {
  const c = cv.getContext("2d");
  if (c) insignia(c, Number(cv.dataset.grade), 72, 84, 120);
}

resize();
show(current);
requestAnimationFrame(loop);
void document.fonts.ready.then(hud);
void thumbnails();
