import { Mesh, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { bloomPass, lightScene, setupRenderer } from "./render/lighting.ts";
import { buildForm } from "./render/ships.ts";
import { flameTexture } from "./render/textures.ts";
const r = new WebGLRenderer({ canvas: document.getElementById("c") as HTMLCanvasElement, antialias: true, preserveDrawingBuffer: true });
setupRenderer(r);
const scene = new Scene();
lightScene(scene, r);
const cam = new PerspectiveCamera(38, 1, 10, 4000);
const comp = new EffectComposer(r);
comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloomPass()); comp.addPass(new OutputPass());
const flame = flameTexture();
(window as any).draw = (id: string, view: string) => {
  const [w, h] = view === "jeu" ? [900, 900] : [1200, 750];
  r.setSize(w, h); comp.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
  const m = buildForm(id, flame);
  m.traverse((c) => { if (c.name === "flame" && c instanceof Mesh) { const q = c.userData.r; c.scale.set(q * 4, 1, q * 1.6); } });
  if (view === "jeu") { m.rotation.y = Math.PI / 2; const D = 285; cam.position.set(0, D * Math.cos(0.42), D * Math.sin(0.42) + 4); cam.lookAt(0, 0, 4); }
  else { m.rotation.y = -0.55; cam.position.set(20, 105, 215); cam.lookAt(-2, 0, 0); }
  if (view === "flotte") {
    r.setSize(1500, 640); comp.setSize(1500, 640); cam.aspect = 1500 / 640; cam.updateProjectionMatrix();
    cam.position.set(0, 250, 112); cam.lookAt(0, 0, 2); m.rotation.y = Math.PI / 2; m.position.x = 95;
    const mates = [["bastion", -170], ["heron", -60]] as const;
    const g = mates.map(([i, x]) => { const o = buildForm(i, flame); o.rotation.y = Math.PI / 2; o.position.x = x; o.traverse((c) => { if (c.name === "flame") { const q = c.userData.r; c.scale.set(q * 4, 1, q * 1.6); } }); scene.add(o); return o; });
    scene.add(m); comp.render(); comp.render(); scene.remove(m, ...g);
    return r.domElement.toDataURL("image/jpeg", 0.9);
  }
  scene.add(m); comp.render(); comp.render(); scene.remove(m);
  return r.domElement.toDataURL("image/jpeg", 0.9);
};
