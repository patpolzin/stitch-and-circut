import type { SimEvent } from "../../sim/core/events";
import type { PackManifest } from "../../packs";

/**
 * §7.3, synthesized. No files ship, so no file can ship without a
 * licence — the same argument the art pass makes about textures.
 *
 * "Foley first: wool footfalls, pin clink, strand thrum in a pentatonic
 * bed." Wool is filtered noise with a fast decay; brass is a sine with a
 * faster one; the strand is two detuned saws under a lowpass whose gain
 * follows tension, so a taut rope is audible before it is visible.
 *
 * Two rules hold this file together. Nothing here may throw into the
 * game loop — a browser that refuses to make an AudioContext gets a
 * silent game, not a broken one — and nothing may allocate per tick: the
 * thrum, the master bus and the noise buffer are made once.
 */

type Ctor = typeof AudioContext;

/** §7.3 — "Agent chirps are pitched per mode so players learn them like UI." */
const CHIRP_STEPS: Record<string, number> = {
  follow: 0,
  lead: 7,
  hold: -5,
  save: 12,
  mimic: 4,
};

const semitone = (hz: number, steps: number): number => hz * Math.pow(2, steps / 12);

// Eight bars in eighth notes. Each phrase leaves space for the other
// instrument to answer. Pitches are semitones above the district tonic.
const THEMES = {
  meadow: {
    tonic:293.66, bpm:88, bass:[0,9,5,7,0,5,7,0],
    melody:[[4,7,null,9,7,null,2,null],[4,null,0,null,null,2,4,null],
      [5,null,9,12,null,9,7,null],[2,null,null,null,7,null,9,null]],
  },
  copper: {
    tonic:246.94, bpm:106, bass:[0,5,3,7,0,3,5,7],
    melody:[[0,null,7,10,null,7,3,null],[5,null,0,null,5,7,null,null],
      [3,7,null,12,null,10,7,null],[2,null,5,7,null,null,2,null]],
  },
  night: {
    tonic:220, bpm:74, bass:[0,7,5,3,10,5,7,0],
    melody:[[12,null,null,15,14,null,7,null],[10,null,7,null,null,null,5,null],
      [3,null,null,7,5,null,12,null],[10,null,7,null,null,null,null,null]],
  },
} as const;
type Theme = keyof typeof THEMES;

export class StitchAudio {
  phrase: import("../yarnbound/director").Phrase = "build";
  private theme:Theme|null=null;
  private song:GainNode|null=null;
  private scheduleTimer:number|undefined;
  private beat=0;
  private nextNote=0;

  /** Schedule against the audio clock so an expensive paint cannot bend the tempo. */
  music(theme:Theme|null):void {
    const same=this.theme===theme;
    this.theme=theme;
    const ctx=this.ctx;
    if(!ctx||!this.master)return;
    try{
      if(this.song){
        if(same&&theme&&!this.muted&&this.ambienceVolume>0){
          this.song.gain.setTargetAtTime(this.ambienceVolume,ctx.currentTime,.04);
          return;
        }
        window.clearTimeout(this.scheduleTimer);
        this.song.gain.setTargetAtTime(0,ctx.currentTime,.015);
        this.song=null;
      }
      if(!theme||this.muted||this.ambienceVolume===0)return;
      this.song=ctx.createGain();
      this.song.gain.value=this.ambienceVolume;
      this.song.connect(this.master);
      this.nextNote=ctx.currentTime+.045;
      this.beat=0;
      this.schedule();
    }catch{/* Optional music must never block input. */}
  }

  private schedule=()=>{
    const ctx=this.ctx,bus=this.song;
    if(!ctx||!bus||!this.theme||ctx.state==="closed")return;
    const {tonic,bpm,bass,melody}=THEMES[this.theme];
    const eighth=30/bpm;
    try{
      // Skip missed notes after a background timer suspension.
      if(this.nextNote<ctx.currentTime)this.nextNote=ctx.currentTime+.02;
      while(this.nextNote<ctx.currentTime+.4){
        const bar=Math.floor(this.beat/8),step=this.beat%8;
        const pitch=melody[bar%4][step];
        if(step===0||(step===4&&this.phrase!=="relief")){
          this.pluck(ctx,bus,semitone(tonic,bass[bar]-12+(step===4?7:0)),eighth*4,.065,true);
        }
        // Keep the bar and key intact. Leave room for the catch sound,
        // then add a quiet octave reply during a short burst of activity.
        if(pitch!==null&&(this.phrase!=="relief"||step%2===0)){
          // The returning phrase has a quiet high answer and a final home note.
          const variation=bar===7&&step===0?0:pitch+(bar>=4&&step===2?12:0);
          this.pluck(ctx,bus,semitone(tonic,variation),eighth*2.5,
            this.phrase==="relief" ? .034 : step%2 ? .044 : .056,false);
          if(this.phrase==="peak"&&step%2===0)
            this.pluck(ctx,bus,semitone(tonic,variation+12),eighth*1.5,.021,false);
        }
        this.nextNote+=eighth;
        this.beat=(this.beat+1)%64;
      }
      this.scheduleTimer=window.setTimeout(this.schedule,150);
    }catch{/* Context lost while switching audio devices. */}
  };

  private pluck(ctx:AudioContext,bus:GainNode,hz:number,length:number,peak:number,bass:boolean):void{
    const osc=ctx.createOscillator(),g=ctx.createGain(),t=this.nextNote;
    osc.type=!bass&&this.theme==="copper"?"triangle":"sine";
    osc.frequency.value=hz;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(peak,t+(bass ? .045 : .012));
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    osc.connect(g);g.connect(bus);osc.start(t);osc.stop(t+length+.01);
  }

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private effects: GainNode | null = null;
  private effectsVolume=1;
  private ambienceVolume=1;
  private noise: AudioBuffer | null = null;
  private thrum: { osc: [OscillatorNode, OscillatorNode]; filter: BiquadFilterNode; gain: GainNode } | null =
    null;
  private muted = false;
  private tension = 0;
  /** Wool is soft; two footfalls in the same tick read as one thicker one. */
  private lastFootfall = 0;
  private failed = false;

  /**
   * Lazily build the graph. Browsers only allow this from a gesture, so
   * the cabinet calls it on the first keypress or click and ignores the
   * result — a rejected promise here is a quiet game, not an error.
   */
  async resume(): Promise<void> {
    if (this.failed) return;
    try {
      if (!this.ctx) {
        const w = window as Window & { webkitAudioContext?: Ctor };
        const Ctx: Ctor | undefined = window.AudioContext ?? w.webkitAudioContext;
        if (!Ctx) {
          this.failed = true;
          return;
        }
        this.ctx = new Ctx();
        this.build(this.ctx);
      }
      if (this.ctx.state === "suspended") await this.ctx.resume();
      if(this.theme&&!this.song)this.music(this.theme);
    } catch {
      this.failed = true;
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.music(this.theme);
    try {
      const g = this.master;
      if (g && this.ctx) g.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.02);
    } catch {
      /* a mute that fails to take is not worth a crash */
    }
  }

  setVolumes(effects:number,ambience:number):void {
    this.effectsVolume=Math.max(0,Math.min(1,effects));
    this.ambienceVolume=Math.max(0,Math.min(1,ambience));
    try { if(this.effects&&this.ctx)this.effects.gain.setTargetAtTime(this.effectsVolume,this.ctx.currentTime,.02); } catch { /* no-op */ }
    this.setTension(this.tension);
    this.music(this.theme);
  }

  /**
   * The continuous strand voice. `t` is 0–1 tension straight off the
   * strand, and the filter opens with it: slack yarn is a hum you stop
   * noticing, taut yarn is a warning.
   */
  setTension(t: number): void {
    this.tension = Math.min(Math.max(t, 0), 1);
    const th = this.thrum;
    const ctx = this.ctx;
    if (!th || !ctx) return;
    try {
      const now = ctx.currentTime;
      th.gain.gain.setTargetAtTime(this.muted ? 0 : this.tension * 0.09 * this.ambienceVolume, now, 0.05);
      th.filter.frequency.setTargetAtTime(220 + this.tension * 1500, now, 0.08);
      // Detune widens as it stretches — the beat frequency is the strain.
      th.osc[1].detune.setTargetAtTime(6 + this.tension * 22, now, 0.08);
    } catch {
      /* ignore */
    }
  }

  /** Close the context. React Strict Mode remounts, and pads of oscillators do not. */
  dispose(): void {
    this.music(null);
    try {
      this.thrum?.osc.forEach((o) => o.stop());
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
    this.master = null;
    this.effects = null;
    this.thrum = null;
  }

  play(ev: SimEvent, pack: PackManifest): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    try {
      const t = ctx.currentTime;
      switch (ev.type) {
        case "skyThread":
          this.ping(pack.audio.chirpBaseHz, .11);
          this.ping(semitone(pack.audio.chirpBaseHz,7), .09, "sine", .085);
          this.ping(semitone(pack.audio.chirpBaseHz,16), .07, "sine", .165);
          break;
        case "springBounced":
          this.chirp(pack,"lead",.7);
          break;
        case "buddyCaught":
          this.chirp(pack,"save",.75);
          break;
        case "enemyWarning":
          this.ping(pack.audio.chirpBaseHz * .65, .13, "triangle");
          break;
        case "encounterPhase":
          if(ev.phase==="warning")this.ping(pack.audio.chirpBaseHz*.7,.2,"triangle");
          if(ev.phase==="open")this.clink(pack,1.2);
          break;
        case "encounterHit":
          this.squash(); this.clink(pack,1+ev.hits*.2);
          break;
        case "trick":
          if(ev.kind!=="carry")this.ping(semitone(pack.audio.chirpBaseHz,ev.kind==="perfect"?14:7),.075,"triangle");
          break;
        case "duo":
          this.ping(semitone(pack.audio.chirpBaseHz,ev.move==="glide"?5:12),.09,"sine",ev.move==="glide"?.08:.008);
          break;
        case "wonder": {
          const prize=ev.action==="discovery"||ev.action==="mastery";
          this.ping(semitone(pack.audio.chirpBaseHz,prize?12:5),.09);
          this.ping(semitone(pack.audio.chirpBaseHz,prize?19:9),.10,"sine",.09);
          break;
        }
        case "stompChain":
          if(ev.count>1)this.ping(semitone(pack.audio.chirpBaseHz,PENTA[(ev.count-2)%PENTA.length]+12),.14);
          break;
        case "landed":
          // Wool absorbs: a heavier landing is louder and duller, never
          // sharper. Movement supplies normalized impact in the range 0..1.
          if (t - this.lastFootfall < 0.04) return;
          this.lastFootfall = t;
          this.woolThud(Math.min(1, Math.abs(ev.impact)));
          break;
        case "jumped":
          this.woolThud(0.22, 1.4);
          break;
        case "latched":
          // Brass rings; fabric and a partner do not.
          if (ev.to === "pin") this.clink(pack);
          else this.snap(ev.to === "partner" ? 0.8 : 0.55);
          break;
        case "released":
          this.snap(0.35, 0.7);
          break;
        case "yarnFired":
          this.whip();
          break;
        case "popped":
          this.snap(1, 1.35);
          this.woolThud(0.5, 0.6);
          break;
        case "stomped":
          this.squash();
          break;
        case "doomed":
          this.chirp(pack, "save", 0.5);
          break;
        case "unraveled":
          this.unravel();
          break;
        case "saved":
          this.clink(pack, 1.5);
          break;
        case "respawned":
          this.pad(pack.audio.humHz * 2, 0.5, 0.12);
          break;
        case "buttonTaken":
          // A pentatonic climb, so ten buttons in a row is a phrase.
          this.ping(semitone(pack.audio.chirpBaseHz, PENTA[ev.count % PENTA.length]), 0.1);
          break;
        case "threadRefilled":
          this.pad(pack.audio.humHz * 3, 0.9, 0.14);
          break;
        case "terminalLatched":
          this.ping(semitone(pack.audio.chirpBaseHz, 5), 0.13);
          break;
        case "circuitClosed":
          // The Hum coming back into a district (§2.1).
          this.pad(pack.audio.humHz, 1.6, 0.2);
          this.ping(semitone(pack.audio.chirpBaseHz, 12), 0.18);
          break;
        case "loomTouched":
          this.loomHum(pack);
          break;
        case "finished":
          this.pad(pack.audio.humHz, 2.4, 0.24);
          this.ping(semitone(pack.audio.chirpBaseHz, 19), 0.2);
          break;
        case "failed":
          this.pad(pack.audio.humHz * 0.5, 1.8, 0.2);
          break;
        case "ping":
          this.ping(semitone(pack.audio.chirpBaseHz, 9), 0.12, "triangle");
          break;
        case "modeChanged":
          this.chirp(pack, ev.mode, 0.9);
          if(ev.mode==="lead")this.ping(semitone(pack.audio.chirpBaseHz,12),.06,"sine",.12);
          break;
        case "swapped":
          this.chirp(pack, "mimic", 0.7);
          break;
        default:
          break;
      }
    } catch {
      // A synth voice that fails is a missing sound. Never a missing frame.
    }
  }

  // ── graph ──────────────────────────────────────────────────────────

  private build(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.55;
    master.connect(ctx.destination);
    this.master = master;
    this.effects = ctx.createGain();
    this.effects.gain.value=this.effectsVolume;
    this.effects.connect(master);

    // One second of white noise, reused for every wool and sweep voice.
    const frames = Math.floor(ctx.sampleRate);
    const buf = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Visual-only randomness: this never touches sim state, so a plain
    // Math.random is honest here in a way it would not be under sim/.
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buf;

    // The strand voice runs forever and is gated by gain alone — starting
    // and stopping oscillators per latch clicks, and costs allocations.
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    a.type = "sawtooth";
    b.type = "sawtooth";
    a.frequency.value = 92;
    b.frequency.value = 92;
    b.detune.value = 8;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    filter.Q.value = 3;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    a.connect(filter);
    b.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    a.start();
    b.start();
    this.thrum = { osc: [a, b], filter, gain };
  }

  private now(): { ctx: AudioContext; master: GainNode; t: number } | null {
    if (!this.ctx || !this.effects) return null;
    return { ctx: this.ctx, master: this.effects, t: this.ctx.currentTime };
  }

  // ── voices ─────────────────────────────────────────────────────────

  /** Wool footfall: a noise burst with the top rolled off (§7.3). */
  private woolThud(strength: number, rate = 1): void {
    const n = this.now();
    if (!n || !this.noise) return;
    const src = n.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.5 + rate * 0.5;
    const lp = n.ctx.createBiquadFilter();
    lp.type = "lowpass";
    // Harder landings are duller: more fibre, less air.
    lp.frequency.value = 900 - strength * 350;
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(0.02 + strength * 0.16, n.t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.09 + strength * 0.06);
    src.connect(lp);
    lp.connect(g);
    g.connect(n.master);
    src.start(n.t);
    src.stop(n.t + 0.2);
  }

  /** Pin clink: brass, so a sine with a hard attack and a long-ish tail. */
  private clink(pack: PackManifest, gainMult = 1): void {
    const base = semitone(pack.audio.chirpBaseHz, 12);
    this.ping(base * 2, 0.09 * gainMult);
    this.ping(base * 2.98, 0.04 * gainMult, "sine", 0.006);
  }

  /** Latch snap: a short filtered click plus a body thump under it. */
  private snap(strength: number, rate = 1): void {
    const n = this.now();
    if (!n || !this.noise) return;
    const src = n.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = rate * 1.6;
    const bp = n.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800 * rate;
    bp.Q.value = 1.4;
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(0.03 + strength * 0.12, n.t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.05 + strength * 0.05);
    src.connect(bp);
    bp.connect(g);
    g.connect(n.master);
    src.start(n.t);
    src.stop(n.t + 0.16);
  }

  /** The yarn leaving the emitter — a rising whoosh, short. */
  private whip(): void {
    const n = this.now();
    if (!n || !this.noise) return;
    const src = n.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = n.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(500, n.t);
    bp.frequency.exponentialRampToValueAtTime(2400, n.t + 0.1);
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(0.05, n.t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.12);
    src.connect(bp);
    bp.connect(g);
    g.connect(n.master);
    src.start(n.t);
    src.stop(n.t + 0.2);
  }

  /** Stomp squash: a pitch drop under a wool burst (§7.4's juice budget). */
  private squash(): void {
    const n = this.now();
    if (!n) return;
    const osc = n.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(320, n.t);
    osc.frequency.exponentialRampToValueAtTime(70, n.t + 0.11);
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(0.14, n.t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.16);
    osc.connect(g);
    g.connect(n.master);
    osc.start(n.t);
    osc.stop(n.t + 0.24);
    this.woolThud(0.4, 0.8);
  }

  /** Unravel: a downward noise sweep, the sound of a thread letting go. */
  private unravel(): void {
    const n = this.now();
    if (!n || !this.noise) return;
    const src = n.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.85;
    const bp = n.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 4.5;
    bp.frequency.setValueAtTime(2600, n.t);
    bp.frequency.exponentialRampToValueAtTime(140, n.t + 0.7);
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(0.13, n.t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.75);
    src.connect(bp);
    bp.connect(g);
    g.connect(n.master);
    src.start(n.t);
    src.stop(n.t + 0.9);
  }

  /** A soft sine pad — the loom, the Hum, the good news. */
  private pad(hz: number, seconds: number, peak: number): void {
    const n = this.now();
    if (!n) return;
    const osc = n.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = hz;
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    // A slow attack keeps the pad behind the foley instead of on top of it.
    g.gain.exponentialRampToValueAtTime(peak, n.t + seconds * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + seconds);
    osc.connect(g);
    g.connect(n.master);
    osc.start(n.t);
    osc.stop(n.t + seconds + 0.1);
  }

  /** The loom's idle drone at the pack's own humHz (§7.3). */
  private loomHum(pack: PackManifest): void {
    this.pad(pack.audio.humHz, 1.8, 0.16);
    this.pad(pack.audio.humHz * 1.5, 1.4, 0.07);
  }

  private ping(hz: number, peak: number, type: OscillatorType = "sine", attack = 0.004): void {
    const n = this.now();
    if (!n) return;
    const osc = n.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz;
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(peak, n.t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.34);
    osc.connect(g);
    g.connect(n.master);
    osc.start(n.t);
    osc.stop(n.t + 0.4);
  }

  /**
   * The agent's voice. One syllable, pitched by mode off the pack's
   * chirpBaseHz, so a player learns "that rising one means Save" the way
   * they learn a menu blip (§4.6, §7.3).
   */
  private chirp(pack: PackManifest, mode: string, gainMult = 1): void {
    const n = this.now();
    if (!n) return;
    const base = semitone(pack.audio.chirpBaseHz, CHIRP_STEPS[mode] ?? 0);
    const osc = n.ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(base * (mode==="hold"?1.28:.86), n.t);
    osc.frequency.exponentialRampToValueAtTime(base, n.t + 0.05);
    const g = n.ctx.createGain();
    g.gain.setValueAtTime(0.0001, n.t);
    g.gain.exponentialRampToValueAtTime(0.08 * gainMult, n.t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, n.t + 0.17);
    osc.connect(g);
    g.connect(n.master);
    osc.start(n.t);
    osc.stop(n.t + 0.24);
  }
}

/** Minor pentatonic, so a button run never lands on a sour note. */
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
