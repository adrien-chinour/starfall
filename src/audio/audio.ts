import type { GameEvent } from "../game/state.ts";

/** Procedural sound: no audio file, everything is synthesised with WebAudio. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private engine: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private charge: { osc: OscillatorNode; gain: GainNode } | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<string, number>();
  muted = false;

  /** Must run from a user gesture (browsers block audio before). */
  unlock(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.55;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.16;
    this.music.connect(this.master);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startAmbient();
    this.startEngine();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  private startAmbient(): void {
    const ctx = this.ctx;
    const out = this.music;
    if (!ctx || !out) return;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    filter.Q.value = 0.7;
    filter.connect(out);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    for (const [f, type, g] of [
      [55, "sawtooth", 0.25],
      [82.4, "sawtooth", 0.18],
      [110.3, "triangle", 0.22],
      [164.8, "sine", 0.12],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = (Math.random() - 0.5) * 14;
      const gain = ctx.createGain();
      gain.gain.value = g;
      o.connect(gain).connect(filter);
      o.start();
    }
  }

  private startEngine(): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.sfx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 200;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfx);
    src.start();
    this.engine = { gain, filter };
  }

  /** Called every frame: engine rumble follows thrust. */
  update(thrust: number, jumping: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.engine) return;
    const t = ctx.currentTime;
    this.engine.gain.gain.setTargetAtTime(jumping ? 0.5 : thrust * 0.22, t, 0.1);
    this.engine.filter.frequency.setTargetAtTime(jumping ? 1400 : 160 + thrust * 320, t, 0.1);
  }

  private throttle(key: string, gap: number): boolean {
    const now = this.ctx?.currentTime ?? 0;
    if (now - (this.last.get(key) ?? -1) < gap) return false;
    this.last.set(key, now);
    return true;
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private burst(dur: number, vol: number, f0: number, f1: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx || !this.noise) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.6 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  click(): void {
    this.tone("sine", 900, 1300, 0.06, 0.12);
  }

  /** A purchase at the city: coins, then a clamp locking into place. */
  purchase(): void {
    [1318, 1760, 2093].forEach((f, i) => this.tone("triangle", f, f, 0.12, 0.08, i * 0.05));
    this.burst(0.25, 0.14, 1200, 200, 0.18);
    this.tone("square", 180, 90, 0.18, 0.06, 0.18);
  }

  private startCharge(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    this.stopCharge();
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(80, t);
    o.frequency.exponentialRampToValueAtTime(640, t + 3);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 2.8);
    o.connect(f).connect(g).connect(this.sfx);
    o.start();
    this.charge = { osc: o, gain: g };
  }

  private stopCharge(): void {
    if (!this.charge || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.charge.gain.gain.cancelScheduledValues(t);
    this.charge.gain.gain.setTargetAtTime(0.0001, t, 0.05);
    this.charge.osc.stop(t + 0.3);
    this.charge = null;
  }

  events(evs: GameEvent[]): void {
    if (!this.ctx) return;
    for (const e of evs) {
      switch (e.type) {
        case "fire":
          if (e.escort) {
            if (this.throttle("escort", 0.12)) this.tone("square", 2100, 900, 0.05, 0.02);
          } else if (this.throttle("fire", 0.05)) this.tone("square", 1400, 420, 0.09, 0.05);
          break;
        case "foeFire":
          if (this.throttle("foeFire", 0.08)) this.tone("sawtooth", 520, 160, 0.16, 0.05);
          break;
        case "hit":
          if (e.onPlayer) {
            if (e.shield) this.tone("sine", 300, 900, 0.15, 0.12);
            else this.burst(0.25, 0.3, 1800, 200);
          } else if (this.throttle("hit", 0.04)) this.tone("triangle", e.crit ? 1800 : 1100, 300, 0.06, 0.06);
          break;
        case "explode":
          this.burst(0.5 + e.size * 0.35, 0.35 + e.size * 0.15, 2200, 60);
          this.tone("sine", 120, 30, 0.5 + e.size * 0.2, 0.25);
          break;
        case "pickup":
          if (this.throttle("pickup", 0.05))
            this.tone("sine", e.kind === "xp" ? 1200 : 700, e.kind === "xp" ? 1800 : 1000, 0.08, 0.07);
          break;
        case "levelUp":
          [523, 659, 784, 1046].forEach((f, i) => this.tone("triangle", f, f, 0.22, 0.12, i * 0.09));
          break;
        case "promotion":
          [392, 523, 659, 784, 1046].forEach((f, i) => this.tone("sawtooth", f, f * 1.002, 0.4, 0.07, i * 0.12));
          break;
        case "questDone":
          [659, 880, 1318].forEach((f, i) => this.tone("triangle", f, f, 0.3, 0.12, i * 0.1));
          break;
        case "boost":
          this.burst(0.5, 0.22, 900, 3200);
          this.tone("sawtooth", 90, 180, 0.4, 0.05);
          break;
        case "jumpCharge":
          this.startCharge();
          break;
        case "jumpCancel":
          this.stopCharge();
          this.tone("sawtooth", 400, 60, 0.4, 0.12);
          break;
        case "jumpStart":
          this.stopCharge();
          this.burst(1.2, 0.4, 6000, 300);
          this.tone("sine", 60, 900, 0.6, 0.2);
          break;
        case "jumpEnd":
          this.burst(0.8, 0.3, 3000, 100);
          this.tone("sine", 900, 80, 0.6, 0.18);
          break;
        case "death":
          this.burst(1.6, 0.5, 2400, 40);
          break;
        case "docked":
        case "undocked":
          this.tone("sine", 220, 440, 0.3, 0.12);
          this.burst(0.5, 0.12, 800, 200, 0.05);
          break;
        case "aggro":
          if (this.throttle("aggro", 0.5)) this.tone("square", 880, 660, 0.12, 0.04);
          break;
        case "stationFire":
          if (this.throttle("station", 0.12)) this.tone("sawtooth", 2000, 800, 0.08, 0.04);
          break;
        case "bossSpawn":
          this.tone("sawtooth", 110, 55, 1.2, 0.2);
          break;
        case "discover":
          [784, 1046].forEach((f, i) => this.tone("sine", f, f, 0.2, 0.1, i * 0.1));
          break;
        case "brood":
          if (this.throttle("brood", 0.4)) {
            this.tone("sawtooth", 180, 90, 0.35, 0.06);
            this.burst(0.3, 0.08, 900, 200);
          }
          break;
        case "bossPhase":
          if (e.phase === 3) break;
          this.tone("sawtooth", 90, 40, 1.4, 0.22);
          this.tone("square", 140, 70, 1, 0.08, 0.1);
          this.burst(1, 0.25, 1600, 80);
          break;
        case "mineDone":
          [660, 880].forEach((f, i) => this.tone("triangle", f, f, 0.14, 0.07, i * 0.07));
          this.burst(0.2, 0.1, 900, 300);
          break;
        case "itemUse":
          if (e.id === "nanites") [523, 659, 784].forEach((f, i) => this.tone("sine", f, f, 0.2, 0.07, i * 0.07));
          else if (e.id === "cell") this.tone("sine", 300, 1200, 0.35, 0.09);
          else if (e.id === "overcharge") this.tone("sawtooth", 160, 520, 0.4, 0.06);
          else {
            this.burst(0.6, 0.3, 2400, 120);
            this.tone("sine", 900, 90, 0.7, 0.1);
          }
          break;
        case "craftDone":
          [784, 988, 1175].forEach((f, i) => this.tone("sine", f, f, 0.25, 0.07, i * 0.09));
          break;
        case "plan":
          [523, 659, 784, 1046].forEach((f, i) => this.tone("triangle", f, f, 0.4, 0.09, i * 0.11));
          break;
        case "salvageDone":
          [988, 1318, 1760].forEach((f, i) => this.tone("sine", f, f, 0.16, 0.08, i * 0.06));
          if (e.blackbox) [523, 784, 1046].forEach((f, i) => this.tone("triangle", f, f, 0.4, 0.1, 0.25 + i * 0.12));
          break;
        case "unlock":
          [440, 660, 880, 1320].forEach((f, i) => this.tone("sine", f, f, 0.22, 0.1, i * 0.08));
          break;
        case "blink":
          this.tone("sine", 1800, 300, 0.25, 0.05);
          this.tone("triangle", 600, 1400, 0.2, 0.04, 0.05);
          break;
        case "riftProbe":
          [196, 294, 392, 587].forEach((f, i) => this.tone("sine", f, f * 0.998, 0.9, 0.08, i * 0.15));
          break;
        case "fragment":
          [880, 1320, 1760, 2640].forEach((f, i) => this.tone("sine", f, f * 1.004, 0.8, 0.07, i * 0.09));
          this.burst(1.2, 0.1, 5000, 900, 0.1);
          break;
        case "mirror":
          // The probe's chord, played backwards.
          [587, 392, 294, 196].forEach((f, i) => this.tone("sine", f, f * 1.003, 0.9, 0.08, i * 0.15));
          break;
        case "lineRelay":
          [262, 392, 523, 784].forEach((f, i) => this.tone("triangle", f, f * 1.002, 0.7, 0.09, i * 0.12));
          this.burst(1, 0.12, 3000, 500, 0.1);
          break;
        case "torpedo":
          this.tone("sawtooth", 240, 60, 0.6, 0.06);
          this.burst(0.4, 0.1, 1800, 300);
          break;
        case "pulse":
          this.tone("sine", 900, 120, 0.5, 0.07);
          break;
        case "mineArm":
          [1400, 1400, 1400].forEach((f, i) => this.tone("square", f, f, 0.06, 0.05, i * 0.18));
          break;
        case "beacon":
          [330, 495, 660, 990].forEach((f, i) => this.tone("sine", f, f * 1.003, 0.7, 0.09, i * 0.14));
          this.burst(1.2, 0.12, 4000, 600, 0.1);
          break;
        case "cloak":
          if (this.throttle(e.on ? "cloakOn" : "cloakOff", 0.25))
            this.tone("sine", e.on ? 1600 : 300, e.on ? 300 : 1600, 0.28, 0.05);
          break;
        case "contractAccept":
          this.tone("square", 660, 660, 0.05, 0.05);
          this.tone("square", 990, 990, 0.08, 0.05, 0.07);
          break;
        case "contractProgress":
          if (e.progress < e.goal) this.tone("sine", 1180, 1180, 0.1, 0.06);
          break;
        case "contractDone":
          [784, 988, 1175, 1568].forEach((f, i) => this.tone("triangle", f, f, 0.22, 0.1, i * 0.07));
          this.burst(0.3, 0.1, 1400, 300, 0.25);
          break;
        case "incident":
          // Distress: a beeping beacon; cache: a soft ping; ambush: an alarm.
          if (e.kind === "distress")
            [1100, 880, 1100, 880].forEach((f, i) => this.tone("square", f, f, 0.12, 0.05, i * 0.16));
          else if (e.kind === "cache") [1500, 2000].forEach((f, i) => this.tone("sine", f, f, 0.3, 0.06, i * 0.2));
          else {
            this.tone("sawtooth", 520, 260, 0.5, 0.09);
            this.tone("sawtooth", 520, 260, 0.5, 0.09, 0.45);
          }
          break;
        case "incidentEnd":
          if (e.ok) [659, 988, 1318].forEach((f, i) => this.tone("sine", f, f, 0.2, 0.08, i * 0.08));
          else this.tone("triangle", 330, 165, 0.5, 0.07);
          break;
        case "probe":
          this.tone("sine", 1600, 1600, 0.08, 0.06);
          this.tone("sine", 800, 400, 0.9, 0.05, 0.08);
          break;
        case "siteSignal":
          [2200, 2200].forEach((f, i) => this.tone("sine", f, f, 0.06, 0.04, i * 0.25));
          break;
        case "siteDecode":
          this.tone("triangle", 220, 440, 1.2, 0.05);
          break;
        case "lightning":
          // Thunder, softer when a rod takes it.
          this.burst(0.7, e.rod ? 0.05 : 0.16, 2600, 90, 0);
          break;
        case "fiefAssault":
          [0, 0.45, 0.9].forEach((d) => this.tone("sawtooth", 440, 220, 0.4, 0.08, d));
          break;
        case "fiefLost":
          this.tone("sawtooth", 220, 82, 1.1, 0.1);
          break;
        case "fiefTaken":
        case "fiefSaved":
          [392, 523, 659, 1046].forEach((f, i) => this.tone("sawtooth", f, f * 1.002, 0.5, 0.06, i * 0.11));
          break;
        case "stormRelic":
        case "weeklyWreck":
        case "siteDone":
          [587, 880, 1175, 1760].forEach((f, i) => this.tone("sine", f, f * 1.003, 0.6, 0.08, i * 0.1));
          break;
        case "dailyDone":
          [880, 1175, 1568].forEach((f, i) => this.tone("triangle", f, f, 0.25, 0.1, i * 0.08));
          break;
        case "dailyAll":
          [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone("triangle", f, f * 1.002, 0.4, 0.09, i * 0.1));
          break;
        case "roverSpawn":
          this.tone("sawtooth", 98, 49, 1.6, 0.18);
          this.tone("sawtooth", 147, 73, 1.4, 0.1, 0.2);
          break;
        case "roverKill":
          [392, 523, 659, 784, 1046].forEach((f, i) => this.tone("sawtooth", f, f * 1.003, 0.45, 0.07, i * 0.1));
          this.burst(1, 0.2, 2000, 200, 0.2);
          break;
        case "namedKill":
          [523, 784, 1046, 1568].forEach((f, i) => this.tone("sawtooth", f, f * 1.003, 0.3, 0.05, i * 0.08));
          this.burst(0.5, 0.15, 2400, 400, 0.2);
          break;
        case "chapterDone":
          [392, 523, 659, 784, 1046, 1318].forEach((f, i) =>
            this.tone("triangle", f, f * 1.002, 0.5, 0.09, 0.4 + i * 0.13),
          );
          break;
        default:
          break;
      }
    }
  }
}
