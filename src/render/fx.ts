import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Points,
  RingGeometry,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";

/** CPU-simulated additive particles (sparks, smoke, engine wash), one draw call. */
export class Particles {
  readonly points: Points;
  private n = 0;
  private pos: Float32Array;
  private vel: Float32Array;
  private col: Float32Array;
  private base: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private life: Float32Array;
  private max: Float32Array;
  private grow: Float32Array;
  private drag: Float32Array;
  private geo: BufferGeometry;

  private cap: number;

  constructor(cap: number, tex: Texture) {
    this.cap = cap;
    this.pos = new Float32Array(cap * 3);
    this.vel = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.base = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.grow = new Float32Array(cap);
    this.drag = new Float32Array(cap);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute("color", new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    g.setAttribute("size", new BufferAttribute(this.size, 1).setUsage(DynamicDrawUsage));
    g.setAttribute("alpha", new BufferAttribute(this.alpha, 1).setUsage(DynamicDrawUsage));
    this.geo = g;
    const m = new ShaderMaterial({
      uniforms: { uTex: { value: tex }, uScale: { value: 600 } },
      vertexShader: `attribute vec3 color; attribute float size; attribute float alpha; uniform float uScale; varying vec3 vC; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vC = color; vA = alpha; gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.points = new Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  set scale(v: number) {
    (this.points.material as ShaderMaterial).uniforms.uScale.value = v;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    color: Color,
    grow = 0,
    drag = 1.5,
  ): void {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.pos.set([x, y, z], i * 3);
    this.vel.set([vx, vy, vz], i * 3);
    this.base.set([color.r, color.g, color.b], i * 3);
    this.size[i] = size;
    this.life[i] = life;
    this.max[i] = life;
    this.grow[i] = grow;
    this.drag[i] = drag;
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const j = --this.n;
        this.pos.copyWithin(i * 3, j * 3, j * 3 + 3);
        this.vel.copyWithin(i * 3, j * 3, j * 3 + 3);
        this.base.copyWithin(i * 3, j * 3, j * 3 + 3);
        this.size[i] = this.size[j];
        this.life[i] = this.life[j];
        this.max[i] = this.max[j];
        this.grow[i] = this.grow[j];
        this.drag[i] = this.drag[j];
        continue;
      }
      const k = Math.exp(-this.drag[i] * dt);
      for (let a = 0; a < 3; a++) {
        this.vel[i * 3 + a] *= k;
        this.pos[i * 3 + a] += this.vel[i * 3 + a] * dt;
      }
      const t = this.life[i] / this.max[i];
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = Math.min(1, t * 1.6);
      for (let a = 0; a < 3; a++) this.col[i * 3 + a] = this.base[i * 3 + a] * (0.4 + 0.6 * t);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    for (const name of ["position", "color", "size", "alpha"])
      (this.geo.getAttribute(name) as BufferAttribute).needsUpdate = true;
  }
}

/** Instanced flat glows for bolts. */
export class BoltField {
  readonly mesh: InstancedMesh;
  private o = new Object3D();
  private c = new Color();

  constructor(cap: number, tex: Texture) {
    const g = new PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const m = new MeshBasicMaterial({
      map: tex,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.mesh = new InstancedMesh(g, m, cap);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.count = 0;
  }

  set(list: { x: number; y: number; vx: number; vy: number; hostile: boolean; src?: string; homing?: number }[]): void {
    const n = Math.min(list.length, this.mesh.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      const b = list[i];
      this.o.position.set(b.x, 3, b.y);
      this.o.rotation.set(0, -Math.atan2(b.vy, b.vx), 0);
      // Torpedoes are long and fat; the Black Fleet's bolts are crimson.
      const big = !!b.homing;
      this.o.scale.set(big ? 30 : b.hostile ? 16 : 22, 1, big ? 14 : b.hostile ? 7 : 5);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
      const legion = b.src === "lancer" || b.src === "bomber" || b.src === "hurlant" || b.src === "jammer";
      const abyss = b.src === "shard" || b.src === "wraith" || b.src === "sentinel" || b.src === "watcher";
      const mirror = b.src === "double" || b.src === "prism" || b.src === "other";
      this.c
        .setHex(
          mirror ? 0xc9a8ff : big ? 0xff2d6f : legion ? 0xff3d7f : abyss ? 0xb0fbff : b.hostile ? 0xff5a2a : 0x6fd8ff,
        )
        .multiplyScalar(big ? 5 : b.hostile ? 3.5 : 4);
      this.mesh.setColorAt(i, this.c);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

interface Flash {
  sprite: Sprite;
  life: number;
  max: number;
  size: number;
}

interface Wave {
  mesh: Mesh;
  life: number;
  max: number;
  size: number;
}

/** Short-lived flashes, shock rings, dynamic lights and station beams. */
export class Bursts {
  readonly group = new Group();
  private flashes: Flash[] = [];
  private waves: Wave[] = [];
  private lights: { l: PointLight; life: number; max: number; power: number }[] = [];
  private beams: LineSegments;
  private beamLife: number[] = [];
  private beamPos: Float32Array;

  constructor(glow: Texture, ring: Texture) {
    for (let i = 0; i < 24; i++) {
      const s = new Sprite(
        new SpriteMaterial({
          map: glow,
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
          transparent: true,
        }),
      );
      s.visible = false;
      s.renderOrder = 5;
      this.group.add(s);
      this.flashes.push({ sprite: s, life: 0, max: 1, size: 1 });
    }
    const rg = new RingGeometry(0.85, 1, 48);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new Mesh(
        rg,
        new MeshBasicMaterial({
          map: ring,
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      m.visible = false;
      this.group.add(m);
      this.waves.push({ mesh: m, life: 0, max: 1, size: 1 });
    }
    for (let i = 0; i < 3; i++) {
      const l = new PointLight(0xffa060, 0, 600, 1.6);
      this.group.add(l);
      this.lights.push({ l, life: 0, max: 1, power: 0 });
    }
    this.beamPos = new Float32Array(8 * 6);
    const bg = new BufferGeometry();
    bg.setAttribute("position", new BufferAttribute(this.beamPos, 3).setUsage(DynamicDrawUsage));
    this.beams = new LineSegments(
      bg,
      new LineBasicMaterial({
        color: new Color(0x7fd8ff).multiplyScalar(4),
        blending: AdditiveBlending,
        transparent: true,
        toneMapped: false,
      }),
    );
    this.beams.frustumCulled = false;
    this.group.add(this.beams);
    this.beamLife = Array.from({ length: 8 }, () => 0);
  }

  flash(x: number, y: number, z: number, size: number, color: number, life: number, k = 4): void {
    const f = this.flashes.find((q) => q.life <= 0) ?? this.flashes[0];
    f.sprite.position.set(x, y, z);
    (f.sprite.material as SpriteMaterial).color.setHex(color).multiplyScalar(k);
    f.life = f.max = life;
    f.size = size;
    f.sprite.visible = true;
  }

  wave(x: number, z: number, size: number, color: number, life: number): void {
    const w = this.waves.find((q) => q.life <= 0) ?? this.waves[0];
    w.mesh.position.set(x, 2, z);
    (w.mesh.material as MeshBasicMaterial).color.setHex(color).multiplyScalar(3);
    w.life = w.max = life;
    w.size = size;
    w.mesh.visible = true;
  }

  light(x: number, z: number, color: number, power: number, life: number): void {
    const s = this.lights.reduce((a, b) => (a.life < b.life ? a : b));
    s.l.position.set(x, 40, z);
    s.l.color.setHex(color);
    s.power = power;
    s.life = s.max = life;
  }

  beam(x1: number, z1: number, x2: number, z2: number): void {
    const i = this.beamLife.findIndex((l) => l <= 0);
    if (i < 0) return;
    this.beamPos.set([x1, -10, z1, x2, 2, z2], i * 6);
    this.beamLife[i] = 0.12;
  }

  update(dt: number): void {
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const t = Math.max(0, f.life / f.max);
      f.sprite.scale.setScalar(f.size * (1.4 - 0.4 * t));
      (f.sprite.material as SpriteMaterial).opacity = t;
      if (f.life <= 0) f.sprite.visible = false;
    }
    for (const w of this.waves) {
      if (w.life <= 0) continue;
      w.life -= dt;
      const t = Math.max(0, w.life / w.max);
      w.mesh.scale.setScalar(w.size * (1 - t * t) + 1);
      (w.mesh.material as MeshBasicMaterial).opacity = t;
      if (w.life <= 0) w.mesh.visible = false;
    }
    for (const s of this.lights) {
      s.life = Math.max(0, s.life - dt);
      s.l.intensity = s.power * (s.life / s.max) ** 2;
    }
    let any = false;
    this.beamLife.forEach((l, i) => {
      if (l <= 0) {
        this.beamPos.fill(0, i * 6, i * 6 + 6);
        return;
      }
      this.beamLife[i] = l - dt;
      any = true;
    });
    this.beams.visible = any;
    (this.beams.geometry.getAttribute("position") as BufferAttribute).needsUpdate = true;
  }
}

/** Streaks around the ship during a quantum jump. */
export class SpeedLines {
  readonly mesh: InstancedMesh;
  private o = new Object3D();
  private seeds: { x: number; y: number; z: number; l: number }[] = [];

  constructor(count: number) {
    const g = new PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    this.mesh = new InstancedMesh(
      g,
      new MeshBasicMaterial({
        color: new Color(0xa8e6ff).multiplyScalar(2.2),
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        opacity: 0.6,
      }),
      count,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < count; i++)
      this.seeds.push({
        x: Math.random() * 2 - 1,
        y: Math.random() * 2 - 1,
        z: -260 + Math.random() * 300,
        l: 60 + Math.random() * 220,
      });
  }

  update(on: boolean, px: number, pz: number, a: number, speed: number, time: number): void {
    this.mesh.visible = on;
    if (!on) return;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    const span = 900;
    this.seeds.forEach((s, i) => {
      const along = ((((s.x * span - time * speed * 0.6) % span) + span) % span) - span / 2;
      const side = s.y * 520;
      this.o.position.set(px + ux * along - uz * side, s.z, pz + uz * along + ux * side);
      this.o.rotation.set(0, -a, 0);
      this.o.scale.set(s.l * Math.min(1, speed / 1500), 1, 1.4);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
