import {TeamPlay} from "./actor/team";
import { patternEffects } from "./world/patterns";
import { makeWonders, stepWonders, hashWonders, wonderPlatforms, wonderHandle } from "./world/wonders";
import {duet} from "./world/duets";
import { FLOW, launch, rebound, sweetSpot } from "./actor/flow";
import { stepBoost } from "./actor/boost";
import { Rng } from "@/arcade/engine/rng";
import {
  BODY_H,
  BODY_W,
  DT,
  DT_MS,
  TILE,
  ticksFromMs,
} from "./core/constants";
import type { MovementConfig, Sliders } from "./core/config";
import { applySliders } from "./core/config";
import type { SimEvent } from "./core/events";
import { Fnv, dist, overlaps, pointSegDist, segmentIntersectsAABB, type AABB, type Vec2 } from "./core/math";
import { emptyInput, type InputState } from "./input";
import { parseCheckpoint, type CheckpointSave } from "./checkpoint";
import { equip, type BadgeId } from "./equipment";
import { platformAt, cycleAt, type CycleState, type MovingPlatform } from "./world/mechanisms";
import { makeEncounter, padOccupants, stepEncounter, type EncounterState } from "./world/encounter";
import { BODIES, other, type BodyId } from "./types";
import { stepMovement } from "./actor/movement";
import {
  bodyBox,
  bodyCenter,
  hurtbox,
  makeKnitBit,
  type KnitBitState,
} from "./actor/knitbit";
import { Tile } from "./world/tiles";
import { makeBuddyLine, stepBuddyLine, type BuddyLine } from "./yarn/buddy";
import { parseLevel, type LevelDef, type ParsedLevel } from "./world/level";
import {
  anchorPos,
  fabricLatchTicks,
  fireStrand,
  latchStrand,
  makeStrand,
  popStrand,
  releaseStrand,
  stepStrand,
  type YarnStrand,
} from "./yarn/strand";

/**
 * StitchSim — the authority (§8.3).
 *
 * The physics tick owns position, yarn constraints and death. Humans and
 * the agent both talk to it through InputState and nothing else; the
 * agent's input is whatever its brain produced at the END of the
 * previous tick, so it senses after physics and acts one tick later,
 * exactly the loop the doc draws.
 *
 * Headless by construction: no DOM, no timers, no Math.random — one
 * seeded Rng, integer tick counts, and a hash for determinism tests.
 */

export interface SimConfig {
  /** Adventure only. AI may rescue Stitch but cannot spend the player's threads. */
  aiPartner?: boolean;
  badge?:BadgeId;
  level: LevelDef;
  movement: MovementConfig;
  sliders: Sliders;
  seed: string;
  /** Which bodies exist. Solo hub wandering is ["stitch"]. */
  bodies?: BodyId[];
  startThreads?: number;
  /** Endless keeps button scoring but never awards another life. */
  singleLife?: boolean;
  /** Adventure keeps checkpoints playable; challenge retains finite threads. */
  checkpointRetries?: boolean;
}

export interface MothSim {
  warning?: number;
  id: number;
  pos: Vec2;
  home: Vec2;
  vel: Vec2;
  alive: boolean;
  biteCooldown: number;
  /** Seeded so a moth's drift is the same on the same seed. */
  phase: number;
  beat: number;
}

export interface CrabSim {
  role?: "patrol" | "sentry";
  intent?: "patrol" | "warning" | "dash" | "rest";
  timer?: number;
  home?: Vec2;
  id: number;
  pos: Vec2;
  dir: -1 | 1;
  alive: boolean;
  flipped: number; // ticks remaining upside-down
}

export interface RunStats {
  bestChain?: number;
  spools?: number;
  timeMs: number;
  deaths: number;
  buttons: number;
  saves: number;
  assists: number;
  interactionsUsed: string[];
}

export interface SimSnapshot {
  encounter: EncounterState | null;
  chains: Record<BodyId, number>;
  discoveries:string[];
  platforms:MovingPlatform[];
  cycles:CycleState[];
  buddy: BuddyLine;
  spoolsTaken: number[];
  tick: number;
  bodies: Record<BodyId, KnitBitState>;
  strands: Record<BodyId, YarnStrand>;
  moths: MothSim[];
  crabs: CrabSim[];
  buttonsLeft: number[];
  terminalsLatched: Record<string, BodyId[]>;
  circuitsClosed: string[];
  checkpoint: number;
  threads: number;
  buttons: number;
  outcome: null | { result: "complete" | "failed"; stats: RunStats };
}

export class StitchSim {
  tick = 0;
  readonly level: ParsedLevel;
  readonly team=new TeamPlay();
  readonly patterns:ReturnType<typeof patternEffects>;
  readonly wonders:ReturnType<typeof makeWonders>;
  readonly bodies: Record<BodyId, KnitBitState>;
  readonly strands: Record<BodyId, YarnStrand>;
  readonly buddy = makeBuddyLine();
  readonly present: BodyId[];
  private mc: MovementConfig;
  private platforms:MovingPlatform[]=[];
  private cycles:CycleState[]=[];
  private sliders: Sliders;
  private rng: Rng;
  private moths: MothSim[];
  private crabs: CrabSim[];
  private encounter: EncounterState | null = null;
  private chains: Record<BodyId, number> = { stitch: 0, circuit: 0 };
  private chainEnemies: Record<BodyId, Set<number>> = { stitch: new Set(), circuit: new Set() };
  private takenButtons = new Set<number>();
  private takenSpools = new Set<number>();
  private discoveries = new Set<string>();
  /**
   * Which loom to respawn at. Starts before the first: a body that dies
   * having touched nothing goes back to the spawn, and touching loom 0
   * is a real event rather than a silent no-op.
   */
  private checkpointIdx = -1;
  private threads: number;
  private buttons = 0;
  private circuitsClosed = new Set<string>();
  private interactions = new Set<string>();
  private stats = { deaths: 0, saves: 0, assists: 0, bestChain: 0 };
  outcome: SimSnapshot["outcome"] = null;
  /** Debug flag — F3. Suppresses the completion report client-side. */
  infiniteThreads = false;

  constructor(readonly cfg: SimConfig) {
    this.level = parseLevel(cfg.level);
    this.patterns=patternEffects(cfg.seed);
    this.wonders=makeWonders(cfg.level);
    this.sliders = cfg.sliders;
    this.mc = equip(applySliders(cfg.movement, cfg.sliders),cfg.badge);
    this.rng = new Rng(`stitch:${cfg.seed}`);
    this.present = cfg.bodies ?? ["stitch", "circuit"];
    this.threads = cfg.startThreads ?? 3;

    const s0 = this.level.spawns.stitch ?? { x: TILE * 2, y: TILE * 2 };
    const s1 = this.level.spawns.circuit ?? { x: s0.x - TILE, y: s0.y };
    this.bodies = {
      stitch: makeKnitBit("stitch", s0),
      circuit: makeKnitBit("circuit", s1),
    };
    this.strands = { stitch: makeStrand("stitch"), circuit: makeStrand("circuit") };
    // The seed has to buy something, or "seeded" is a promise about
    // nothing. Two islands on the same seed have the same moths on the
    // same beat and the same crabs walking the same way, which is what
    // a same-seed race and the daily challenge actually compare.
    this.moths = this.level.moths.map((m) => ({
      id: m.id,
      pos: { ...m.pos },
      home: { ...m.pos },
      vel: { x: 0, y: 0 },
      alive: true,
      biteCooldown: 0,
      phase: this.rng.range(0, 359),
      beat: 34 + this.rng.range(0, 16),
    }));
    this.crabs = this.level.crabs.map((c) => ({
      id: c.id,
      pos: { ...c.pos },
      dir: this.rng.chance(0.5) ? 1 : (-1 as -1 | 1),
      alive: true,
      flipped: 0,
      role: cfg.level.sentries?.includes(c.pos.x) ? "sentry" : "patrol",
      intent: "patrol", timer: 0, home: { ...c.pos },
    }));
    this.encounter = cfg.level.encounter ? makeEncounter(cfg.level.encounter) : null;
    this.updateMechanisms();
  }

  setSliders(s: Sliders): void {
    this.sliders = s;
    this.mc = equip(applySliders(this.cfg.movement, s),this.cfg.badge);
  }
  getSliders(): Sliders {
    return this.sliders;
  }
  get movement(): MovementConfig {
    return this.mc;
  }

  checkpointSave(): CheckpointSave | null {
    if (!this.cfg.level.yarnbound || this.cfg.level.practice || this.outcome || this.threads <= 0) return null;
    // The finish is a goal, never a free resume behind a still-closed gate.
    let checkpoint = this.checkpointIdx;
    while (checkpoint >= 0 && this.level.looms[checkpoint].finish) checkpoint--;
    return { version:1, level:this.cfg.level.id, tick:this.tick, checkpoint, threads:this.threads,
      buttons:[...this.takenButtons],spools:[...this.takenSpools],circuits:[...this.circuitsClosed],discoveries:[...this.discoveries],
      encounterHits: this.encounter?.hits,
      stats:{...this.stats},interactions:[...this.interactions] };
  }

  /** Called only on a fresh sim. Validate everything before mutating anything. */
  restoreCheckpoint(raw: unknown): boolean {
    if (this.tick !== 0 || !this.cfg.level.yarnbound) return false;
    const d = parseCheckpoint(raw, this.level, this.cfg.level.spools?.length ?? 0,this.cfg.level.id);
    if (!d) return false;
    this.tick=d.tick; this.checkpointIdx=d.checkpoint; this.threads=d.threads;
    this.takenButtons=new Set(d.buttons); this.buttons=d.buttons.length;
    this.takenSpools=new Set(d.spools); this.circuitsClosed=new Set(d.circuits);
    this.discoveries=new Set(d.discoveries);
    if(this.wonders){
      this.wonders.mastery=d.interactions.includes("wonder-mastery");
      this.wonders.discovery=d.interactions.includes("wonder-discovery");
    }
    this.stats={...d.stats,bestChain:d.stats.bestChain??0}; this.interactions=new Set(d.interactions);
    if (this.cfg.level.encounter) this.encounter = makeEncounter(this.cfg.level.encounter, d.encounterHits ?? 0);
    for (const id of this.present) { this.respawn(id); Object.assign(this.strands[id],makeStrand(id)); }
    Object.assign(this.buddy,makeBuddyLine());
    this.updateMechanisms();
    return true;
  }

  get threadFound(){return this.interactions.has("sky-thread");}
  private updateMechanisms():void {
    this.platforms=(this.cfg.level.platforms??[]).map(p=>platformAt(p,this.tick));
    for(const b of this.cfg.level.bridges??[])if(this.circuitsClosed.has(b.circuit))
      this.platforms.push(platformAt({id:b.id,from:{x:b.x,y:b.y},to:{x:b.x,y:b.y},width:b.width,period:240,kind:"woven"},this.tick));
    if(this.circuitsClosed.has("b")){
      const ride=duet(this.cfg.level);
      if(ride)this.platforms.push(platformAt(ride.platform,this.tick));
    }
    this.cycles=(this.cfg.level.cycles??[]).map(c=>cycleAt(c,this.tick));
    if(this.wonders)this.platforms.push(...wonderPlatforms(this.wonders));
    this.team.platforms(this.platforms);
    this.patterns?.platforms(this,this.platforms);
    this.level.map.platforms=this.platforms;
  }

  /** Hazard AABBs the agent's grief guard and nav cost read. */
  hazardBoxes(): AABB[] {
    const out: AABB[] = [];
    const { map } = this.level;
    for (let cy = 0; cy < map.rows; cy++) {
      for (let cx = 0; cx < map.cols; cx++) {
        const t = map.at(cx, cy);
        if (t === Tile.Needle || t === Tile.Water) {
          out.push({ x: cx * TILE, y: cy * TILE, w: TILE, h: TILE });
        }
      }
    }
    for (const c of this.crabs) {
      if (c.alive && c.flipped <= 0) {
        out.push({ x: c.pos.x - 12, y: c.pos.y - 8, w: 24, h: 16 });
      }
    }
    for(const c of this.cycles)if(c.kind!=="wind"&&c.phase==="active")out.push({...c.area});
    if (this.encounter?.phase === "sweep") out.push({ ...this.encounter.sweep });
    return out;
  }

  step(inputs: Partial<Record<BodyId, InputState>>): SimEvent[] {
    if (this.outcome) return [];
    this.tick++;
    const previousPlatforms=this.platforms;
    this.updateMechanisms();
    const events: SimEvent[] = [];
    const input: Record<BodyId, InputState> = {
      stitch: inputs.stitch ?? emptyInput(this.tick),
      circuit: inputs.circuit ?? emptyInput(this.tick),
    };
    if (this.cfg.level.yarnbound && this.present.some(id => input[id].retryPressed && (id === "stitch" || !this.cfg.aiPartner))) {
      this.stats.deaths++;
      if (!this.infiniteThreads) this.threads--;
      if (this.cfg.checkpointRetries) this.threads = Math.max(1, this.threads);
      events.push({ type: "unraveled", body: "stitch", threadsLeft: this.threads });
      if (this.threads <= 0) { this.finish("failed", events); return events; }
      for (const id of this.present) {
        Object.assign(this.strands[id], makeStrand(id));
        this.respawn(id);
        events.push({ type: "respawned", body: id });
      }
      this.team.reset();
      Object.assign(this.buddy, makeBuddyLine());
      if (this.encounter) this.encounter = makeEncounter(this.encounter, this.encounter.hits);
      this.chains = { stitch: 0, circuit: 0 };
      for (const id of this.present) this.chainEnemies[id].clear();
      return events;
    }

    const grounded={stitch:this.bodies.stitch.grounded,circuit:this.bodies.circuit.grounded};
    const perfect={
      stitch:this.cfg.level.yarnbound&&sweetSpot(this.bodies.stitch,this.strands.stitch,this.mc),
      circuit:this.cfg.level.yarnbound&&sweetSpot(this.bodies.circuit,this.strands.circuit,this.mc),
    };
    const riding=this.team.bridge?this.present.filter(id=>this.bodies[id].supportId==='team-line'):[];
    const onHelmet=this.bodies.stitch.supportId==="circuit-helmet";
    const facing = { stitch: this.bodies.stitch.facing, circuit: this.bodies.circuit.facing };
    // ── 1-3. timers + movement per present body ──
    for (const id of this.present) {
      const k = this.bodies[id];
      // Movement timers stop while falling through the rescue window.
      // The hook can still be fired there, so its cooldown must keep ticking.
      if (this.cfg.level.yarnbound && k.life === "doomed" && k.latchCooldown > 0) k.latchCooldown--;
      const previous=previousPlatforms.find(p=>k.grounded&&k.dropTicks===0&&k.life==="alive"&&
        k.pos.x+BODY_W>p.x&&k.pos.x<p.x+p.w&&Math.abs(k.pos.y+BODY_H-p.y)<1.5);
      const platform=previous?this.platforms.find(p=>p.id===previous.id):undefined;
      if(platform){
        // Sweep carry against terrain. If the head is blocked, the one-way
        // platform passes behind the body instead of crushing or teleporting it.
        const box=bodyBox(k),r=this.level.map.move(box,platform.dx,platform.dy,{drop:true,prevBottom:box.y+box.h,ignorePlatforms:true});
        k.pos.x=r.x;k.pos.y=r.y;k.grounded=!r.hitX&&!r.hitY;
        if(r.hitX||r.hitY){k.dropTicks=6;k.supportId=undefined;}
      }
      const swinging =
        this.strands[id].phase === "latched" &&
        this.strands[id].attach.kind !== "body" &&
        !k.grounded;
      events.push(
        ...stepMovement(k, input[id], this.mc, this.level.map, {
          swinging,
          wallJump: this.sliders.wallJump,
          preserveMomentum: !!this.cfg.level.yarnbound,
          supportVelocity:platform&&k.grounded?{x:platform.vx,y:platform.vy}:undefined,
          wind:this.cycles.filter(c=>c.kind==="wind"&&c.phase==="active"&&overlaps(bodyBox(k),c.area)).reduce((n,c)=>n+(c.force??100),0),
        }),
      );
      if (k.grounded || k.life !== "alive") { this.chains[id] = 0; this.chainEnemies[id].clear(); }
      if (input[id].ping) {
        events.push({ type: "ping", body: id, at: bodyCenter(k) });
      }
    }

    if(this.cfg.level.yarnbound){
      stepBoost(this,input,events,onHelmet);
    this.patterns?.launch(this,events,onHelmet);
      for(const id of this.present)rebound(this,id,input[id],events);
    }
    // ── 4. yarn: fire / release intents, then strand physics ──
    const beforeYarn = this.cfg.level.yarnbound
      ? { stitch: bodyBox(this.bodies.stitch), circuit: bodyBox(this.bodies.circuit) }
      : null;
    for (const id of this.present) {
      const k = this.bodies[id];
      const s = this.strands[id];
      if (k.life !== "alive" && k.life !== "doomed") {
        if (s.phase !== "idle") releaseStrand(s);
        continue;
      }
      const inp = input[id];
      const wantsFire = this.sliders.holdToLatch
        ? inp.yarnHeld && s.phase === "idle"
        : inp.yarnPressed;
      let wantsRelease = this.sliders.holdToLatch
        ? !inp.yarnHeld && s.phase === "latched"
        : inp.yarnPressed && s.phase === "latched";

      if (this.cfg.level.yarnbound && (s.phase === "latched" || k.slingTicks)) {
        // The right thumb can take six ticks (100 ms) to reach Jump. Only
        // explicit scenery releases arm this, never a pop, miss or rescue.
        const attached = s.phase === "latched" && (s.attach.kind === "pin" ||
          (s.attach.kind === "fabric" && s.attach.expiresTick > this.tick));
        const airborne = k.life === "alive" && !k.grounded && !k.dropTicks && !inp.crouch;
        const remaining = (s.phase === "retracting" || s.phase === "idle" && this.patterns?.ids.includes(5)) && !inp.yarnPressed ? k.slingTicks ?? 0 : 0;
        const jumping = events.some(e => e.type === "jumped" && e.body === id);
        // Reversing the controls cancels a launch. A pendulum swinging
        // back while the player keeps holding forward does not.
        const eligible = airborne && !k.wallDir && facing[id] * inp.axisX >= 0;
        if (attached && airborne && inp.jumpPressed) wantsRelease = true;
        if (eligible && !jumping && inp.jumpPressed && (attached || remaining > 0)) {
          k.vel.y = Math.min(k.vel.y, -this.mc.jumpVel * 0.72);
          k.bounceTicks = 14;
          k.bufferTicks = k.coyoteTicks = 0;
          events.push({ type: "jumped", body: id, sling: true });
        }
        // A ground, coyote or wall jump has already spent the press. Never
        // emit two jump events, or let a buffered press fire again on landing.
        if (!eligible || jumping || inp.jumpPressed) k.slingTicks = 0;
        else k.slingTicks = attached && wantsRelease ? 6 : Math.max(0, remaining - 1);
      }

      if (wantsRelease) {
        if(this.cfg.level.yarnbound)this.team.armRelay(this,id);
        if(this.cfg.level.yarnbound)launch(this,id,input,events,!!perfect[id],grounded[id]);
        events.push(...releaseStrand(s));
      } else if (wantsFire && s.phase === "idle" && k.latchCooldown === 0) {
        const aim =
          inp.aimX !== 0 || inp.aimY !== 0
            ? { x: inp.aimX, y: inp.aimY }
            : { x: k.facing, y: -0.85 };
        events.push(...fireStrand(s, bodyCenter(k), aim, this.mc));
        k.latchCooldown = ticksFromMs(this.mc.latchCooldownMs);
      }
      events.push(...stepStrand(s, this.bodies, this.mc, inp.reel, this.tick));
      // Resolve a flying head against the world.
      if (s.phase === "flying" && s.fly) this.resolveFly(s, events);
    }

    if (this.cfg.level.yarnbound) {
      // On an encounter handle PULL tensions the shell, not the approaching
      // partner. Everywhere else the independent buddy line behaves normally.
      const occupied: (BodyId | null)[] = this.encounter && this.encounter.phase !== "mended"
        ? padOccupants(this.encounter, this.bodies, this.present) : [];
      const buddyInput = { ...input };
      for (const id of this.present) if (occupied.includes(id)||wonderHandle(this,id)) buddyInput[id] = { ...input[id], pullHeld: false };
      // The policy decides one tick ahead. Stale haul intent must never move
      // a player who has already landed. Keep automatic catches in the shared
      // solver, and preserve both raw handle inputs for the encounter below.
      if (this.cfg.aiPartner && buddyInput.circuit.pullHeld) {
        buddyInput.circuit = { ...buddyInput.circuit, pullHeld: false };
      }
      const caught = stepBuddyLine(this.buddy, this.bodies, this.strands, buddyInput, this.present, this.level.map, this.mc, this.cfg.level.catchZone);
      if (caught && this.buddy.catcher) {
        // Give a steered catch enough lift to clear the bank even when
        // the rescuer needs to jump after the catch. Never steer for them.
        const lifted = this.bodies[caught];
        const brace = this.bodies[this.buddy.catcher];
        const toward = buddyInput[caught].axisX;
        const edge = bodyCenter(lifted).x + toward * (BODY_W / 2 + TILE);
        const clearingLip = toward !== 0 && this.level.map.at(Math.floor(edge / TILE),
          Math.floor((lifted.pos.y + BODY_H) / TILE)) === Tile.Solid;
        if (lifted.life === "alive" && (clearingLip || (brace.pos.x - lifted.pos.x) * lifted.vel.x > 0)) {
          lifted.vel.y = Math.min(lifted.vel.y, -this.mc.jumpVel * 0.45);
          lifted.bounceTicks = Math.max(lifted.bounceTicks, 10);
        }
        if(lifted.life==="alive")lifted.catchTicks=FLOW.catchTicks;
        this.stats.assists++;
        this.interactions.add("buddy-catch");
        events.push({ type: "buddyCaught", body: caught, by: this.buddy.catcher });
      }
      if (this.buddy.puller) this.interactions.add("buddy-pull");
    }

    // Yarn corrections cannot drag a body through a wall or solid ledge.
    // Sweep from the already-resolved movement position, just as normal motion
    // does. Legacy workshop physics remains replay-compatible.
    if (beforeYarn) for (const id of this.present) {
      const k = this.bodies[id], box = beforeYarn[id];
      const dx = k.pos.x - box.x, dy = k.pos.y - box.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.001) continue;
      const hit = this.level.map.move(box, dx, dy, { drop: k.dropTicks > 0, prevBottom: box.y + box.h });
      k.pos.x = hit.x; k.pos.y = hit.y;
      if (hit.hitX) k.vel.x = 0;
      if (hit.hitY && Math.sign(dy) === Math.sign(k.vel.y)) k.vel.y = 0;
      k.grounded = hit.grounded && k.vel.y >= 0;
    }

    this.team.step(this,input,events,riding);
    if(this.wonders){
      stepWonders(this,input,events);
      if(this.wonders.mastery)this.interactions.add("wonder-mastery");
      if(this.wonders.discovery)this.interactions.add("wonder-discovery");
    }
    // ── 5. enemies + strand hazards ──
    this.stepMoths(events);
    this.stepCrabs(events);
    if (this.encounter) {
      stepEncounter(this.encounter, this.bodies, this.present, input, events, this.strands);
      if (this.encounter.tugging) this.interactions.add("duet-pull");
      if (events.some(e=>e.type==="encounterHit")) this.interactions.add(this.encounter.id==="tanglekeeper"?"tanglekeeper-stomp":this.encounter.id+"-mend");
    }
    this.strandHazards(events);

    // ── 6. death & the save window ──
    this.lifeAndDeath(events);
    if(events.some(e=>e.type==="respawned"))this.team.reset();

    // ── 7. world logic ──
    this.patterns?.step(this,events,this.takenButtons);
    this.worldLogic(events);

    for (const id of this.present) {
      const k = this.bodies[id];
      if (k.slingTicks && (k.life !== "alive" || k.grounded ||
          events.some(e => "body" in e && e.body === id &&
            (e.type === "buddyCaught" || e.type === "stomped" || e.type === "saved")))) k.slingTicks = 0;
    }

    return events;
  }

  // ─────────────────────────────────────────────────────────────────

  private resolveFly(s: YarnStrand, events: SimEvent[]): void {
    const fly = s.fly!;
    const k = this.bodies[s.owner];
    const from = bodyCenter(k);
    const r = Math.max(4, this.sliders.autoLatchRadiusPx);
    // The fly moves ~11px a tick, so hit-test the swept segment — a pin
    // must not be skippable between frames.
    const prev = { x: fly.pos.x - fly.vel.x * DT, y: fly.pos.y - fly.vel.y * DT };

    // Pins first — they are the primary latch points (§2.4).
    for (const pin of this.level.pins) {
      if (pointSegDist(pin.pos, prev, fly.pos) <= r + 5) {
        latchStrand(s, { kind: "pin", pinId: pin.id, pos: pin.pos }, from, pin.pos);
        this.interactions.add("latch");
        events.push({ type: "latched", body: s.owner, to: "pin", pinId: pin.id });
        return;
      }
    }
    // Partner: tether (§3.2.2).
    const partnerId = other(s.owner);
    if (!this.cfg.level.yarnbound && this.present.includes(partnerId)) {
      const p = this.bodies[partnerId];
      if (p.life !== "ghost" && overlaps(
        { x: fly.pos.x - r, y: fly.pos.y - r, w: r * 2, h: r * 2 },
        bodyBox(p),
      )) {
        latchStrand(s, { kind: "body", body: partnerId }, from, bodyCenter(p));
        this.interactions.add("tether");
        events.push({ type: "latched", body: s.owner, to: "partner" });
        return;
      }
    }
    // Tagged fabric: weaker, temporary (§3.2.2).
    if (this.level.map.latchTargetAt(fly.pos.x, fly.pos.y) === "fabric") {
      latchStrand(
        s,
        { kind: "fabric", pos: { ...fly.pos }, expiresTick: this.tick + fabricLatchTicks(this.mc) },
        from,
        fly.pos,
      );
      this.interactions.add("fabric");
      events.push({ type: "latched", body: s.owner, to: "fabric" });
      return;
    }
    // Solid world: the fly stops dead and rewinds (a miss).
    if (this.level.map.touches({x:fly.pos.x,y:fly.pos.y,w:.1,h:.1},Tile.Solid)) {
      s.phase = "retracting";
      s.retractTicks = 10;
      s.fly = null;
    }
  }

  private stepMoths(events: SimEvent[]): void {
    for (const m of this.moths) {
      if (!m.alive) continue;
      if (m.biteCooldown > 0) m.biteCooldown--;
      // Flutter around home; drift toward any taut strand nearby —
      // moths eat exposed yarn (§2.4).
      let targetX = m.home.x + Math.sin((this.tick + m.phase) / m.beat) * TILE * 2;
      let targetY = m.home.y + Math.cos((this.tick + m.phase * 1.7) / (m.beat * 0.85)) * TILE * 1.2;
      for (const id of this.present) {
        const s = this.strands[id];
        if (s.phase === "latched" && s.points.length > 2) {
          const mid = s.points[Math.floor(s.points.length / 2)];
          if (dist(mid, m.pos) < TILE * 5) {
            targetX = mid.x;
            targetY = mid.y;
          }
        }
      }
      m.vel.x += (targetX - m.pos.x) * 0.02;
      m.vel.y += (targetY - m.pos.y) * 0.02;
      m.vel.x *= 0.94;
      m.vel.y *= 0.94;
      m.pos.x += m.vel.x;
      m.pos.y += m.vel.y;
      if (this.cfg.level.yarnbound) {
        const nearYarn = this.present.some(id => {
          const s = this.strands[id];
          return s.phase === "latched" && dist(m.pos, s.points[Math.floor(s.points.length / 2)] ?? bodyCenter(this.bodies[id])) < 26;
        });
        if (nearYarn && m.biteCooldown === 0) {
          if (!m.warning) events.push({ type: "enemyWarning", enemy: m.id, role: "moth", at: { ...m.pos } });
          m.warning = Math.min(36, (m.warning ?? 0) + 1);
        } else m.warning = 0;
      }
    }
  }

  private stepCrabs(events: SimEvent[]): void {
    const { map } = this.level;
    for (const c of this.crabs) {
      if (!c.alive) continue;
      if (c.flipped > 0) {
        c.flipped--;
        if (c.role === "sentry") { c.intent = "rest"; c.timer = 90; }
        continue;
      }
      if (c.role === "sentry") {
        if (c.timer && c.timer > 0) c.timer--;
        if (c.intent === "warning" && !c.timer) { c.intent = "dash"; c.timer = 30; }
        else if (c.intent === "dash" && !c.timer) { c.intent = "rest"; c.timer = 90; }
        else if (c.intent === "rest" && !c.timer) c.intent = "patrol";
        const target = this.present.map(id => this.bodies[id]).filter(k => k.life === "alive")
          .find(k => Math.abs(bodyCenter(k).x - c.pos.x) < 76 && Math.abs(bodyCenter(k).y - c.pos.y) < 28);
        if (c.intent === "patrol" && target) {
          c.dir = bodyCenter(target).x >= c.pos.x ? 1 : -1;
          c.intent = "warning"; c.timer = 45;
          events.push({ type: "enemyWarning", enemy: c.id, role: "sentry", at: { ...c.pos } });
        }
        if (c.intent === "warning" || c.intent === "rest") continue;
      }
      const speed = (c.intent === "dash" ? 76 : 26) * DT;
      const nx = c.pos.x + c.dir * speed;
      const footCx = Math.floor((nx + c.dir * 10) / TILE);
      const footCy = Math.floor((c.pos.y + 10) / TILE);
      const aheadSolid = map.at(footCx, Math.floor(c.pos.y / TILE)) === Tile.Solid;
      const floorAhead = map.at(footCx, footCy) === Tile.Solid;
      if (aheadSolid || !floorAhead || (c.role === "sentry" && Math.abs(nx-c.home!.x) > 54)) {
        c.dir = c.dir === 1 ? -1 : 1;
        if (c.intent === "dash") { c.intent = "rest"; c.timer = 90; }
      }
      else c.pos.x = nx;
    }
  }

  /** Scissors, moths and water versus every latched strand (§3.2.4). */
  private strandHazards(events: SimEvent[]): void {
    for (const id of this.present) {
      const s = this.strands[id];
      if (s.phase !== "latched") continue;
      const a = bodyCenter(this.bodies[id]);
      const b = anchorPos(s, this.bodies);
      if (!b) continue;

      for (const c of this.crabs) {
        if (!c.alive || c.flipped > 0) continue;
        const snip: AABB = { x: c.pos.x - 10, y: c.pos.y - 6, w: 20, h: 12 };
        if (segmentIntersectsAABB(a, b, snip)) {
          events.push(...popStrand(s, "scissors", { ...c.pos }, this.bodies));
          break;
        }
      }
      if (s.phase !== "latched") continue;
      for (const m of this.moths) {
        if (!m.alive || m.biteCooldown > 0 || (this.cfg.level.yarnbound && (m.warning ?? 0) < 36)) continue;
        const mid = s.points[Math.floor(s.points.length / 2)] ?? a;
        if (dist(m.pos, mid) < 10) {
          m.biteCooldown = 90;
          m.warning = 0;
          events.push(...popStrand(s, "moth", { ...m.pos }, this.bodies));
          break;
        }
      }
      if (s.phase !== "latched") continue;
      // Water shorts the strand if the line crosses it.
      const { map } = this.level;
      const steps = Math.ceil(dist(a, b) / TILE);
      for (let i = 0; i <= steps; i++) {
        const t = i / Math.max(1, steps);
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        if (map.at(Math.floor(px / TILE), Math.floor(py / TILE)) === Tile.Water) {
          events.push(...popStrand(s, "water", { x: px, y: py }, this.bodies));
          break;
        }
      }
    }
  }

  private lifeAndDeath(events: SimEvent[]): void {
    const saveTicks = ticksFromMs(this.mc.saveWindowMs);
    for (const id of this.present) {
      const k = this.bodies[id];
      if (k.life === "ghost") continue;

      if (k.life === "alive") {
        // Stomps: land on an enemy's head — bounce, it flattens (§3.3).
        const feet: AABB = { x: k.pos.x, y: k.pos.y + BODY_H - 4, w: BODY_W, h: 6 };
        if (k.vel.y > 40) {
          for (const m of this.moths) {
            if (m.alive && overlaps(feet, { x: m.pos.x - 8, y: m.pos.y - 6, w: 16, h: 12 })) {
              m.alive = false;
              k.vel.y = -this.mc.stompBounceVel;
              if (this.cfg.level.yarnbound) k.bounceTicks = 12;
              k.stompGrace = 20;
              this.interactions.add("stomp");
              events.push({ type: "stomped", body: id, enemy: m.id });
              this.chainStomp(id, m.id, events);
            }
          }
          for (const c of this.crabs) {
            if (c.alive && c.flipped <= 0 && overlaps(feet, { x: c.pos.x - 10, y: c.pos.y - 8, w: 20, h: 10 })) {
              // Some crabs only flip (§3.3) — a partner yanks them off a ledge.
              c.flipped = 60 * 4;
              this.interactions.add("stomp");
              k.vel.y = -this.mc.stompBounceVel;
              if (this.cfg.level.yarnbound) k.bounceTicks = 12;
              k.stompGrace = 20;
              events.push({ type: "stomped", body: id, enemy: c.id });
              this.chainStomp(id, c.id, events);
            }
          }
        }

        // Hazard contact opens the doom state, not instant death — the
        // save window is the signature (§3.2.4).
        const hb = hurtbox(k);
        const touchingNeedle = this.level.map.touches(hb, Tile.Needle);
        const touchingMachine=this.cycles.some(c=>c.kind!=="wind"&&c.phase==="active"&&overlaps(hb,c.area)) ||
          (this.encounter?.phase === "sweep" && overlaps(hb, this.encounter.sweep));
        const crabBite =
          k.stompGrace <= 0 &&
          this.crabs.some(
            (c) => c.alive && c.flipped <= 0 && overlaps(hb, { x: c.pos.x - 10, y: c.pos.y - 7, w: 20, h: 14 }),
          );
        const fellOut = k.pos.y > this.level.map.heightPx + TILE * 2;
        if (((touchingNeedle||touchingMachine) && k.stompGrace <= 0) || crabBite || fellOut) {
          k.life = "doomed";
          k.doomTicks = saveTicks;
          k.vel.x *= 0.3;
          k.vel.y = Math.min(k.vel.y, 60);
          events.push({ type: "doomed", body: id });
        }
        continue;
      }

      if (k.life === "doomed") {
        k.doomTicks--;
        // Drift downward, uncontrollable, latchable.
        k.pos.y += 34 * DT;
        const saved =
          // partner's strand holds this body…
          this.present.some(
            (pid) =>
              pid !== id &&
              this.strands[pid].phase === "latched" &&
              this.strands[pid].attach.kind === "body" &&
              (this.strands[pid].attach as { body: BodyId }).body === id,
          ) ||
          // …or its own strand found a pin on the way down.
          (this.strands[id].phase === "latched" && this.strands[id].attach.kind !== "body") ||
          (this.buddy.connected && this.buddy.catcher === other(id));
        if (saved) {
          k.life = "alive";
          k.doomTicks = 0;
          const savior = this.buddy.catcher === other(id) ? other(id) : this.present.find(
            (pid) => pid !== id && this.strands[pid].phase === "latched",
          );
          this.stats.saves++;
          this.interactions.add("save");
          events.push({ type: "saved", body: id, by: savior ?? "self" });
          // Lift clear of whatever doomed it.
          k.vel.y = -this.mc.jumpVel * 0.55;
          k.stompGrace = 60;
          if (this.cfg.level.yarnbound) k.bounceTicks = 20;
        } else if (k.doomTicks <= 0) {
          k.life = "unraveling";
          k.unravelTicks = this.cfg.level.yarnbound ? 24 : 45;
          if (this.strands[id].phase !== "idle") releaseStrand(this.strands[id]);
        }
        continue;
      }

      if (k.life === "unraveling") {
        k.unravelTicks--;
        if (k.unravelTicks <= 0) {
          if (id === "circuit" && this.cfg.level.yarnbound && this.cfg.aiPartner) {
            // Respawn normally, without an unraveled event (also a HUD retry).
            this.respawn(id);
            events.push({ type: "respawned", body: id });
            continue;
          }
          this.stats.deaths++;
          if (!this.infiniteThreads) this.threads--;
          if (this.cfg.checkpointRetries) this.threads = Math.max(1, this.threads);
          events.push({ type: "unraveled", body: id, threadsLeft: this.threads });
          if (this.threads <= 0) {
            k.life = "ghost";
            this.finish("failed", events);
          } else {
            this.respawn(id);
            events.push({ type: "respawned", body: id });
          }
        }
      }
    }
  }

  private respawn(id: BodyId): void {
    const loom = this.level.looms[this.checkpointIdx] ?? null;
    const at = loom
      ? { x: loom.pos.x, y: loom.pos.y - (this.cfg.level.yarnbound ? 1 : TILE) }
      : (this.level.spawns[id] ?? { x: TILE * 2, y: TILE * 2 });
    const k = this.bodies[id];
    // A checkpoint is a fresh movement state, not an airborne body relocated.
    if (this.cfg.level.yarnbound) Object.assign(k, makeKnitBit(id, at));
    k.pos = { x: at.x - BODY_W / 2 + (id === "circuit" ? -TILE : 0), y: at.y - BODY_H / 2 };
    k.vel = { x: 0, y: 0 };
    k.life = "alive";
    k.doomTicks = 0;
    k.stompGrace = 60;
    k.bounceTicks = 0;
    k.supportId=undefined;k.wallGraceTicks=0;k.lastWallDir=0;
  }

  private worldLogic(events: SimEvent[]): void {
    for (const id of this.present) {
      const k = this.bodies[id];
      if (k.life !== "alive") continue;
      if(this.circuitsClosed.has("b")&&!this.threadFound){
        const ride=duet(this.cfg.level);
        if(ride&&dist(bodyCenter(k),ride.thread)<15){
          this.interactions.add("sky-thread");
          events.push({type:"skyThread",body:id,at:ride.thread});
        }
      }
      for(const d of this.cfg.level.discoveries??[])if(!this.discoveries.has(d.id)&&(!d.requires||this.discoveries.has(d.requires))&&overlaps(bodyBox(k),d.area)){
        this.discoveries.add(d.id);
        events.push({type:"discovered",body:id,discovery:d.id,at:bodyCenter(k)});
      }
      for (const pad of this.cfg.level.springs ?? []) {
        if (k.grounded && Math.abs(bodyCenter(k).x - pad.x) < 14 &&
            Math.abs(k.pos.y + BODY_H - pad.y) < 4) {
          k.vel.y = -this.mc.jumpVel * 1.25;
          k.grounded = false;
          k.bounceTicks = 25;
          events.push({ type: "springBounced", body: id, at: { ...pad } });
        }
      }
      for (const [n, spool] of (this.cfg.level.spools ?? []).entries()) {
        const height = id === "stitch" ? 36 : 30;
        const pickup = { x: k.pos.x - 2, y: k.pos.y + BODY_H - height, w: BODY_W + 4, h: height };
        const touched = this.cfg.level.yarnbound
          ? overlaps(pickup, { x: spool.x - 5, y: spool.y - 7, w: 10, h: 14 })
          : dist(bodyCenter(k), spool) < 16;
        if (!this.takenSpools.has(n) && touched) {
          this.takenSpools.add(n);
          events.push({ type: "spoolTaken", body: id, spool: n, at: { ...spool } });
        }
      }
    }
    // Buttons (§2.4: ten buttons refill one life-thread).
    for (const b of this.level.buttons) {
      if (this.takenButtons.has(b.id)) continue;
      for (const id of this.present) {
        if (this.bodies[id].life !== "alive") continue;
        const k = this.bodies[id];
        // Match the visible knitbit, including its helmet. Ground-level buttons
        // must collect while walking, and a button touched by the head counts.
        const height = id === "stitch" ? 36 : 30;
        const pickup = { x: k.pos.x - 2, y: k.pos.y + BODY_H - height, w: BODY_W + 4, h: height };
        const touches = overlaps(pickup, { x: b.pos.x - 5, y: b.pos.y - 5, w: 10, h: 10 });
        if (this.cfg.level.yarnbound ? touches : dist(bodyCenter(k), b.pos) < 14) {
          this.takenButtons.add(b.id);
          this.buttons++;
          events.push({ type: "buttonTaken", body: id, count: this.buttons });
          if (!this.cfg.singleLife && this.buttons % 10 === 0) {
            this.threads++;
            events.push({ type: "threadRefilled", threads: this.threads });
          }
          break; // a shared pickup counts once even when the bodies overlap
        }
      }
    }

    // Terminal pairs: both latched (by strand anchor proximity or a body
    // standing on them) closes the circuit (Table 3.2 "Circuit close").
    const latchedBy = new Map<string, Set<BodyId>>();
    for (const t of this.level.terminals) {
      for (const id of this.present) {
        const k = this.bodies[id];
        if (k.life !== "alive") continue;
        const s = this.strands[id];
        const anchored =
          s.phase === "latched" &&
          (() => {
            const a = anchorPos(s, this.bodies);
            return a ? dist(a, t.pos) < TILE : false;
          })();
        const standing = dist(bodyCenter(k), t.pos) < TILE * 0.9;
        if (anchored || standing) {
          const set = latchedBy.get(t.circuitId) ?? new Set<BodyId>();
          set.add(id);
          latchedBy.set(t.circuitId, set);
          if (anchored) this.interactions.add("terminal");
        }
      }
    }
    for (const [circuitId, bodies] of latchedBy) {
      const pair = this.level.terminals.filter((t) => t.circuitId === circuitId);
      if (pair.length >= 2 && bodies.size >= 2 && !this.circuitsClosed.has(circuitId)) {
        // Both terminals need attention *simultaneously* — two bodies.
        const covered = pair.every((t) =>
          this.present.some((id) => {
            const k = this.bodies[id];
            const s = this.strands[id];
            const a = s.phase === "latched" ? anchorPos(s, this.bodies) : null;
            return (
              (a ? dist(a, t.pos) < TILE : false) ||
              dist(bodyCenter(k), t.pos) < TILE * 0.9
            );
          }),
        );
        if (covered) {
          this.circuitsClosed.add(circuitId);
          this.updateMechanisms();
          this.interactions.add("circuit-close");
          events.push({ type: "circuitClosed", circuitId });
        }
      }
    }

    // Looms: checkpoints, and the finish (§3.5).
    for (let i = 0; i < this.level.looms.length; i++) {
      const loom = this.level.looms[i];
      for (const id of this.present) {
        if (this.bodies[id].life !== "alive") continue;
        if (dist(bodyCenter(this.bodies[id]), loom.pos) < TILE * 1.2) {
          if (i > this.checkpointIdx) {
            this.checkpointIdx = i;
            events.push({ type: "loomTouched", body: id, checkpoint: i });
          }
          if (loom.finish) {
            const gate = this.cfg.level.requiredCircuit;
            const open = (!gate || this.circuitsClosed.has(gate)) && (!this.encounter || this.encounter.phase === "mended");
            // Win: both bodies (or the survivor set) at the loom (§3.5).
            const allHere = this.present.every(
              (pid) =>
                this.bodies[pid].life === "ghost" ||
                dist(bodyCenter(this.bodies[pid]), loom.pos) < TILE * 3,
            );
            if (open && allHere && !this.outcome) this.finish("complete", events);
          }
        }
      }
    }
  }

  private finish(result: "complete" | "failed", events: SimEvent[]): void {
    if (this.outcome) return;
    this.outcome = {
      result,
      stats: {
        timeMs: Math.round(this.tick * DT_MS),
        deaths: this.stats.deaths,
        buttons: this.buttons,
        saves: this.stats.saves,
        assists: this.stats.assists,
        bestChain: this.stats.bestChain,
        spools: this.takenSpools.size,
        interactionsUsed: [...this.interactions],
      },
    };
    events.push(
      result === "complete"
        ? { type: "finished", timeMs: this.outcome.stats.timeMs }
        : { type: "failed" },
    );
  }

  snapshot(): SimSnapshot {
    const terminalsLatched: Record<string, BodyId[]> = {};
    return {
      encounter: this.encounter,
      chains: { ...this.chains },
      discoveries:[...this.discoveries],
      platforms:this.platforms,
      cycles:this.cycles,
      buddy: this.buddy,
      spoolsTaken: [...this.takenSpools],
      tick: this.tick,
      bodies: this.bodies,
      strands: this.strands,
      moths: this.moths,
      crabs: this.crabs,
      buttonsLeft: this.level.buttons.filter((b) => !this.takenButtons.has(b.id)).map((b) => b.id),
      terminalsLatched,
      circuitsClosed: [...this.circuitsClosed],
      checkpoint: this.checkpointIdx,
      threads: this.threads,
      buttons: this.buttons,
      outcome: this.outcome,
    };
  }

  /** FNV over the state that matters — the determinism proof reads this. */
  hash(): number {
    const f = new Fnv();
    f.add(this.tick);
    for (const id of BODIES) {
      const k = this.bodies[id];
      f.add(k.pos.x);
      f.add(k.pos.y);
      f.add(k.vel.x);
      f.add(k.vel.y);
      f.add(k.life === "alive" ? 1 : k.life === "doomed" ? 2 : k.life === "unraveling" ? 3 : 4);
      const s = this.strands[id];
      f.add(s.phase === "idle" ? 0 : s.phase === "flying" ? 1 : s.phase === "latched" ? 2 : 3);
      f.add(s.restLen);
      if (k.slingTicks) { f.add(k.slingTicks); f.add(k.facing); }
      if (k.flowTicks||k.catchTicks||k.scrambleTicks) {
        f.add(k.flowTicks??0); f.add(k.catchTicks??0); f.add(k.scrambleTicks??0);
      }
    }
    for (const m of this.moths) {
      f.add(m.pos.x);
      f.add(m.pos.y);
      f.add(m.alive ? 1 : 0);
    }
    for (const c of this.crabs) {
      f.add(c.pos.x);
      f.add(c.dir);
      f.add(c.alive ? 1 : 0);
    }
    f.add(this.threads);
    f.add(this.buttons);
    for (const n of [...this.takenSpools].sort((a, b) => a - b)) f.add(n + 1);
    for (const id of this.present) f.add(this.bodies[id].bounceTicks);
    if (this.cfg.level.yarnbound) {
      f.add(this.stats.bestChain);
      for (const id of this.present) { f.add(this.chains[id]); for (const enemy of this.chainEnemies[id]) f.add(enemy); }
      for (const c of this.crabs) { f.add(c.timer ?? 0); f.add(c.intent === "warning" ? 1 : c.intent === "dash" ? 2 : c.intent === "rest" ? 3 : 0); }
      for (const m of this.moths) f.add(m.warning ?? 0);
      if (this.encounter) { const e=this.encounter; if(e.id==="bobbin-baron")f.add(Number(e.tugging)); f.add(e.hits); f.add(e.beat); f.add(e.misses); f.add(e.charge); f.add(e.timer); f.add(["sleeping","warning","sweep","rest","open","mending","mended"].indexOf(e.phase)); }
      if(this.threadFound)f.add(731);
      for(const d of this.cfg.level.discoveries??[])f.add(this.discoveries.has(d.id)?1:0);
      for(const id of [...this.circuitsClosed].sort())f.add(id.charCodeAt(0));
      for(const p of this.platforms){f.add(p.x);f.add(p.y);f.add(p.dx);f.add(p.dy);}
      for(const c of this.cycles){f.add(c.phase==="active"?2:c.phase==="warning"?1:0);f.add(c.remaining);}
      for(const id of this.present){f.add(this.bodies[id].wallGraceTicks??0);f.add(this.bodies[id].lastWallDir??0);}
      f.add(this.buddy.connected ? 1 : 0);
      f.add(this.buddy.restLen);
      f.add(this.buddy.puller === "stitch" ? 1 : this.buddy.puller === "circuit" ? 2 : 0);
      f.add(this.buddy.catcher === "stitch" ? 1 : this.buddy.catcher === "circuit" ? 2 : 0);
      f.add(this.stats.assists);
    }
    if(this.wonders)hashWonders(this.wonders,f);
    this.team.hash(f);
    this.patterns?.hash(f);
    return f.value();
  }

  private chainStomp(id: BodyId, enemy: number, events: SimEvent[]): void {
    if (!this.cfg.level.yarnbound || this.chainEnemies[id].has(enemy)) return;
    this.chainEnemies[id].add(enemy);
    this.chains[id] = Math.min(9, this.chains[id] + 1);
    this.stats.bestChain = Math.max(this.stats.bestChain, this.chains[id]);
    events.push({ type: "stompChain", body: id, count: this.chains[id], at: bodyCenter(this.bodies[id]) });
  }
}
