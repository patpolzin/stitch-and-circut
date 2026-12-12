import { Rng } from "@/arcade/engine/rng";
import { BODY_W, DT, TILE } from "../core/constants";
import type { MovementConfig } from "../core/config";
import { dist, overlaps, pointSegDist, segmentIntersectsAABB, type Vec2 } from "../core/math";
import { emptyInput, type InputState } from "../input";
import type { BodyId } from "../types";
import { maxLen } from "../yarn/strand";
import { cycleAt } from "../world/mechanisms";
import { jumpApex, jumpRangeAt, planPath, type NavEdge, type PlatformGraph } from "./navgraph";
import { aimAt, steerToward } from "./steering";
import { HALF_BODY_H, type AgentMode, type WorldView } from "./worldview";

/**
 * AgentBrain — §10.3's decision stack, and nothing else.
 *
 * The brain is a function of (WorldView, its own memory) and it returns an
 * InputState. It never sees the sim, so it cannot set a position even by
 * accident (§4.5, §9.7). tests/agent_no_god_moves.ts replays its recorded
 * inputs into a fresh sim and demands an identical hash; if this file ever
 * grew a back channel, that test would notice on the first checkpoint.
 *
 * Priority, first match wins:
 *   1  Save          partner falling and a latch is possible
 *   2  Hold          mode Hold and already latched
 *   3  Circuit-close a terminal pair gates the room, partner has one end
 *   4  Mode policy   Follow / Lead / Hold / Save / Mimic
 *   5  Idle brake
 */

export type { AgentMode };

/** §10.5 — "Do not spam fire. Minimum interval ~0.35s unless Save." */
const MIN_FIRE_GAP = 21;
/** Table 4.2 — Mimic copies P1 with a delay you can hear in the footfalls. */
const MIMIC_DELAY = 20;
/** §10.6 — "after 4s no progress, jump in place then latch nearest pin." */
const STUCK_TICKS = 240;
const STUCK_EPS = TILE;
/** §10.6 — "cooldown on mode-target changes." */
const TARGET_COOLDOWN = 30;
/** How far down a pit the agent still counts a hazard as underfoot. */
const FOOTING_DEPTH = TILE * 12;
/** Confirm a real obstruction; starting or reversing a walk is not one. */
const BLOCKED_TICKS = 8;
/** Separate the start/stop distances so a friend can settle without shuffling. */
const FOLLOW_SETTLE_PX = 8;

type HookAction = "fire" | "keep" | "release";
type HookAim = "none" | "partner" | "pin";

/**
 * One place that knows how the yarn button reads under both slider
 * settings (§5.4 hold-to-latch vs tap-to-latch), so the rest of the brain
 * can say what it wants instead of what it presses.
 */
function setHook(inp: InputState, action: HookAction): void {
  if (action === "fire") {
    inp.yarnPressed = true;
    inp.yarnHeld = true;
  } else if (action === "keep") {
    inp.yarnPressed = false;
    inp.yarnHeld = true;
  } else {
    inp.yarnPressed = true;
    inp.yarnHeld = false;
  }
}

export class AgentBrain {
  mode: AgentMode = "follow";
  readonly id: BodyId;

  private readonly rng: Rng;
  private readonly graph: PlatformGraph;
  private readonly mc: MovementConfig;

  /** Personality, drawn once so two seeds are two different companions. */
  private readonly standoff: number;
  private readonly hopBias: 1 | -1;
  private readonly nerve: number;

  /** Airtime of a full jump, plus a little, in ticks. */
  private readonly hopTicks: number;

  private lastFireTick = -MIN_FIRE_GAP;
  private hookAim: HookAim = "none";
  private pendingAim: HookAim = "none";
  private wasLatched = false;

  private destination: Vec2 | null = null;
  private destinationUntil = -1;
  private target: Vec2 | null = null;
  private targetSetTick = -TARGET_COOLDOWN;
  private path: NavEdge[] = [];
  private pathIdx = 0;

  private stuckRefX = 0;
  private stuckSince = 0;

  private commitAt = -1;
  private mimicQueue: InputState[] = [];
  /** Set for the ticks whose input is P1's, replayed verbatim. */
  private passthrough = false;

  /** The window of an arc the brain chose, in which footing does not bite. */
  private hopUntil = -1;
  private hopFrom = -1;
  private hopDir = 0;
  private brakingForLanding = false;

  private following = false;
  private encounterPad: number | null = null;
  private blockedTicks = 0;
  private previousMove = { tick: -1, x: 0, axis: 0, grounded: false };

  constructor(opts: { id: BodyId; seed: string; graph: PlatformGraph; mc: MovementConfig }) {
    this.id = opts.id;
    this.graph = opts.graph;
    this.mc = opts.mc;
    this.rng = new Rng(`${opts.seed}:agent`);
    this.standoff = TILE * (3 + this.rng.next() * 1.5);
    this.hopBias = this.rng.chance(0.5) ? 1 : -1;
    this.nerve = this.rng.int(3);
    const mc = opts.mc;
    const air =
      mc.jumpVel / mc.gravity +
      Math.sqrt((2 * jumpApex(mc)) / (mc.gravity * mc.fallGravityMult));
    this.hopTicks = Math.ceil(air / DT) + 6;
  }

  /** Table 4.2's Mimic feed. Copies in, never references. */
  notePartnerInput(i: InputState): void {
    this.mimicQueue.push({ ...i });
    if (this.mimicQueue.length > MIMIC_DELAY * 3) this.mimicQueue.shift();
  }

  /** A swipe designates the closest standable surface, never open air. */
  sendTo(point:Vec2|null):void {
    this.destination=null;
    this.target=null;
    this.destinationUntil=-1;
    if(!point)return;
    let nearest=3*TILE;
    for(const {span} of this.graph.nodes){
      if(!span)continue;
      const margin=Math.min(TILE,(span.x1-span.x0)/2);
      const x=Math.max(span.x0+margin,Math.min(point.x,span.x1-margin));
      const candidate={x,y:span.y-HALF_BODY_H};
      const distance=dist(candidate,point);
      if(distance<nearest){nearest=distance;this.destination=candidate;}
    }
  }

  private directed(view:WorldView):InputState|null {
    const goal=this.destination;
    if(!goal||!view.yarnbound)return null;
    if(this.destinationUntil<0){
      if(!planPath(this.graph,view.self.pos,goal,view.hazards)){
        this.sendTo(null);
        return null;
      }
      this.destinationUntil=view.tick+300;
    }
    if(view.tick>=this.destinationUntil || view.hazards.some(h=>segmentIntersectsAABB(goal,{x:goal.x,y:goal.y+HALF_BODY_H-1},h))){
      this.sendTo(null);
      return null;
    }
    // Once parked, offer a stable helmet for the rest of the order. Check
    // headroom for both friends, including lanes currently between sweeps.
    const {self}=view;
    if(self.grounded&&!self.latched&&self.canBrace&&Math.abs(self.vel.x)<1&&dist(self.pos,goal)<12){
      const stack={x:self.pos.x-BODY_W,y:self.pos.y-3*HALF_BODY_H,w:2*BODY_W,h:4*HALF_BODY_H};
      if(!view.hazards.some(h=>overlaps(h,stack)) &&
         !view.cycles?.some(c=>c.kind!=="wind"&&overlaps(c.area,stack))){
        const brace=this.brake(view);
        brace.crouch=true;
        return brace;
      }
    }
    const order={...view,partner:{...view.partner,pos:goal,grounded:true,latched:false,supportId:undefined}};
    return this.tryMechanism(order)??this.follow(order,4,false,true);
  }

  decide(view: WorldView): InputState {
    if (this.mode !== view.mode) {
      this.following = false;
      this.brakingForLanding = false;
    }
    this.mode = view.mode;
    this.passthrough = false;
    if (view.self.grounded || view.self.latched) this.brakingForLanding = false;
    // The hop is over the moment the feet are down again, whatever the
    // envelope predicted — a short arc must not license a free walk.
    if (this.hopUntil >= 0 && view.self.grounded && view.tick - this.hopFrom > 4) {
      this.hopUntil = -1;
    }
    this.trackDesync(view);
    this.trackProgress(view);
    const previous = this.previousMove;
    this.blockedTicks = view.yarnbound && view.self.grounded && !view.self.latched &&
      previous.grounded && previous.axis !== 0 && view.tick === previous.tick + 1 &&
      Math.abs(view.self.pos.x - previous.x) < 0.5
      ? this.blockedTicks + 1 : 0;
    if (!view.partner.falling) this.commitAt = -1;

    const save = this.trySave(view);
    if (save) return this.record(view, save);
    if (view.yarnbound && view.buddy?.beingPulled && view.mode !== "hold" && view.mode !== "mimic") {
      const inp = this.steer(view, view.partner.pos);
      if (view.self.latched) setHook(inp, "release");
      if (view.self.grounded && view.partner.pos.y < view.self.pos.y - TILE) {
        inp.jumpPressed = true; inp.jumpHeld = true;
      }
      return this.record(view, inp);
    }
    // §5.4 — "Agent can be set to Save-only for motor-impaired co-op."
    if (view.sliders.agentSaveOnly) return this.record(view, this.brake(view));

    // A waiting companion can support a landing without a ring overhead.
    // Preserve the ordinary hook grip and the higher-priority rescue policy.
    if (view.yarnbound && view.mode === "hold") {
      const brace = this.tryHold(view) ?? this.brake(view);
      brace.crouch = view.self.grounded;
      return this.record(view,brace);
    }
    const hold = this.tryHold(view);
    if (hold) return this.record(view, hold);

    const encounter = this.tryEncounter(view);
    if (encounter) return this.record(view, encounter);

    const circuit = this.tryCircuit(view);
    if (circuit) return this.record(view, circuit);

    const directed=this.directed(view);
    if(directed)return this.record(view,directed);

    // Respond to a deliberate team hold only on a clear, static footing.
    // The partner's signal expires as soon as their button is released.
    const last=this.mimicQueue.at(-1);
    if(view.yarnbound&&view.mode==="follow"&&last?.teamHeld&&last.tick===view.tick&&
      view.buddy?.connected&&view.self.canBrace&&view.self.grounded&&!view.self.latched&&
      !view.self.supportId&&dist(view.self.pos,view.partner.pos)<8*TILE){
      const safe={x:view.self.pos.x-TILE,y:view.self.pos.y-3*TILE,w:2*TILE,h:4*TILE};
      if(!view.hazards.some(h=>overlaps(safe,h)) &&
          !view.cycles?.some(c=>c.kind!=="wind"&&overlaps(c.area,safe))){
        const brace=this.brake(view);
        brace.teamHeld=true;
        brace.crouch=true;
        return this.record(view,brace);
      }
    }
    const mechanism=this.tryMechanism(view);
    if(mechanism)return this.record(view,mechanism);

    const unstick = this.tryUnstick(view);
    if (unstick) return this.record(view, unstick);

    const policy = this.modePolicy(view);
    if (policy) return this.record(view, policy);

    return this.record(view, this.brake(view));
  }

  // ── 1. Save ───────────────────────────────────────────────────────

  private tryEncounter(view: WorldView): InputState | null {
    const e = view.encounter;
    if (!e || view.mode === "hold" || view.mode === "mimic" || e.phase === "mended" ||
        Math.abs(view.partner.pos.x - e.pos.x) > 165) { this.encounterPad = null; return null; }
    const occupied = e.pads.findIndex(p => view.partner.grounded && dist(p, view.partner.pos) < 15);
    if (occupied >= 0) this.encounterPad = 1 - occupied;
    if (this.encounterPad === null) return null;
    const target = e.pads[this.encounterPad];
    this.stuckSince = view.tick; // Holding a tension handle is useful work.
    if (dist(view.self.pos, target) < 7) return this.brake(view);
    const dir = Math.sign(target.x-view.self.pos.x), edge = dir > 0 ? e.sweep.x : e.sweep.x+e.sweep.w;
    const distance = (edge-view.self.pos.x)*dir;
    if (view.self.grounded && distance >= 10 && distance < 48 &&
        (e.phase === "sweep" || e.phase === "warning" && e.timer < (distance+e.sweep.w+20)/this.mc.runMax*60)) {
      return this.brake(view);
    }
    const inp = this.steer(view, target);
    this.keepFooting(view, inp);
    return inp;
  }

  /** Moving supports and timed lanes are perceived copies, never state writes. */
  private tryMechanism(v:WorldView):InputState|null {
    if(!v.yarnbound||v.mode==="mimic"||v.mode==="hold")return null;
    const dir=Math.sign(v.partner.pos.x-v.self.pos.x),feet=v.self.pos.y+HALF_BODY_H;
    for(const c of v.cycles??[]){
      if(c.kind==="wind"||!v.self.grounded||!dir)continue;
      const edge=dir>0?c.area.x:c.area.x+c.area.w,d=(edge-v.self.pos.x)*dir;
      if(d<8||d>42||feet<c.area.y||feet>c.area.y+c.area.h+12)continue;
      const crossTicks=(c.area.w+36)/this.mc.runMax*60;
      if(c.phase!=="safe"||c.remaining<crossTicks+8){this.stuckSince=v.tick;return this.brake(v);}
    }
    const riding=v.platforms?.find(p=>p.id===v.self.supportId);
    const target=v.platforms?.find(p=>p.id===v.partner.supportId);
    if(riding&&v.self.grounded){
      const dx=v.partner.pos.x-v.self.pos.x,rise=feet-v.partner.pos.y-HALF_BODY_H;
      // A distant partner is not a reason to ride forever. Step toward a safe
      // nearby landing, even when the partner has already gone beyond it.
      if(!target&&v.partner.grounded&&Math.abs(dx)>riding.w/2){
        const landing=v.self.pos.x+Math.sign(dx)*(riding.w/2+24);
        if(this.groundAt(landing,feet)&&!v.hazards.some(h=>segmentIntersectsAABB(v.self.pos,{x:landing,y:feet+48},h))){
          const inp=this.steer(v,{x:landing,y:v.self.pos.y});inp.jumpPressed=true;inp.jumpHeld=true;
          this.hopFrom=v.tick;this.hopUntil=v.tick+this.hopTicks;this.hopDir=Math.sign(dx);return inp;
        }
      }
      if(!target&&v.partner.grounded&&Math.abs(dx)<jumpRangeAt(this.mc,rise,v.self.vel.x)*.8&&Math.abs(dx)>riding.w/2&&rise<jumpApex(this.mc)-16){
        const inp=this.steer(v,v.partner.pos);inp.jumpPressed=true;inp.jumpHeld=true;
        this.hopFrom=v.tick;this.hopUntil=v.tick+this.hopTicks;this.hopDir=Math.sign(dx);return inp;
      }
      if(target?.id===riding.id||!v.partner.grounded||Math.abs(dx)>32){
        this.stuckSince=v.tick;
        const inp=this.brake(v),center=riding.x+riding.w/2;
        inp.axisX=Math.abs(center-v.self.pos.x)>riding.w*.2?Math.sign(center-v.self.pos.x):0;
        return inp;
      }
    }
    if(target&&!riding){
      const center={x:target.x+target.w/2+target.vx*.18,y:target.y-HALF_BODY_H};
      const rise=feet-target.y,distance=Math.abs(center.x-v.self.pos.x);
      if(rise<jumpApex(this.mc)-16&&rise> -32&&distance<jumpRangeAt(this.mc,rise,v.self.vel.x)*.85){
        const inp=this.steer(v,center);
        if(v.self.grounded){inp.jumpPressed=true;inp.jumpHeld=true;this.hopFrom=v.tick;this.hopUntil=v.tick+this.hopTicks;this.hopDir=Math.sign(center.x-v.self.pos.x);}
        return inp;
      }
      // Wait at the boarding point while a lift returns; do not pogo below it.
      const dock=target.from.y>target.to.y?target.from:target.to;
      if(Math.abs(dock.x+target.w/2-v.self.pos.x)<target.w&&v.self.grounded){this.stuckSince=v.tick;return this.brake(v);}
    }
    return null;
  }

  /**
   * The whole reason the second body exists (§4.1). Aim at the partner;
   * `saveAggression` decides how early the agent commits and whether it
   * will give up its own footing to do it.
   *
   * At "high" the catch can land before the partner ever touches the
   * hazard — a better rescue in play, though it never opens a save
   * window. At "medium" and "low" the agent waits until the fall is past
   * the lip and the grace clock is genuinely running.
   */
  private trySave(view: WorldView): InputState | null {
    if (!view.partner.falling) return null;
    if (view.yarnbound) {
      if (!view.buddy?.connected || (!view.self.grounded && !view.self.latched)) return null;
      const inp = this.brake(view);
      inp.pullHeld = true;
      if (view.self.latched) setHook(inp, "keep");
      return inp;
    }
    const agg = view.sliders.saveAggression;
    const self = view.self;
    const them = view.partner;

    // Already holding them. Haul, and let the grief guard decide whether
    // hauling is a rescue or a slow murder.
    if (self.latched && this.hookAim === "partner") return this.tow(view);
    // Latched to scenery with a partner in the air: anything above "low"
    // cuts loose so the yarn is free for the catch.
    if (self.latched) {
      const inp = this.brake(view);
      if (agg !== "low") setHook(inp, "release");
      return inp;
    }

    // Lead the shot. A doomed body barely drifts, so this mostly matters
    // for a partner still falling under gravity.
    const flightTicks = dist(self.pos, them.pos) / (this.mc.yarnFlySpeed * DT);
    const lead: Vec2 = {
      x: them.pos.x + them.vel.x * flightTicks * DT,
      y: them.pos.y + them.vel.y * flightTicks * DT,
    };

    const inp = this.steer(view, lead);
    // "Whether it abandons its own footing": only High walks off the ledge.
    if (agg !== "high") inp.axisX = this.footingClamp(view, inp.axisX);
    aimAt(inp, self.pos, lead);

    const reach = maxLen(this.mc) * (agg === "low" ? 0.6 : agg === "medium" ? 0.85 : 1);
    const past = agg === "high" || this.pastTheLip(view, them.pos);
    if (!past) {
      this.commitAt = -1;
      return inp;
    }
    // A beat of hesitation, drawn from this agent's own seed.
    if (this.commitAt < 0) this.commitAt = view.tick + this.nerve;
    if (view.tick < this.commitAt || !this.canFire(view, true)) return inp;

    if (dist(self.pos, lead) <= reach) {
      this.fire(inp, "partner");
      return inp;
    }
    // Out of yarn. §10.5's second choice: a pin whose swing crosses the
    // fall line, so the next arc puts the agent under the partner.
    const pin = this.swingPin(view);
    if (pin) {
      aimAt(inp, self.pos, pin.pos);
      this.fire(inp, "pin");
    }
    return inp;
  }

  /** A pin close enough to grab whose swing radius reaches the fall line. */
  private swingPin(view: WorldView): { id: number; pos: Vec2 } | null {
    const reach = maxLen(this.mc);
    const top = view.partner.pos;
    const bottom: Vec2 = { x: top.x, y: top.y + TILE * 12 };
    let best: { id: number; pos: Vec2 } | null = null;
    let bestD = Infinity;
    for (const p of view.pins) {
      if (p.occupied) continue;
      const d = dist(view.self.pos, p.pos);
      if (d > reach || d >= bestD) continue;
      if (pointSegDist(p.pos, top, bottom) > reach) continue;
      bestD = d;
      best = { id: p.id, pos: p.pos };
    }
    return best;
  }

  /** Has the fall crossed into the sharp part yet? */
  private pastTheLip(view: WorldView, at: Vec2): boolean {
    let top: number | null = null;
    for (const h of view.hazards) {
      if (at.x < h.x - BODY_W / 2 || at.x > h.x + h.w + BODY_W / 2) continue;
      if (h.y + h.h < at.y) continue;
      if (top === null || h.y < top) top = h.y;
    }
    // Doomed with nothing sharp below — a crab bite, or off the world
    // entirely. Either way the clock is already running.
    if (top === null) return true;
    return at.y + HALF_BODY_H >= top;
  }

  // ── 2. Hold ───────────────────────────────────────────────────────

  private tryHold(view: WorldView): InputState | null {
    if (view.mode !== "hold") return null;
    if (view.self.latched) {
      const inp = this.brake(view);
      setHook(inp, "keep");
      return inp;
    }
    // Popped (§3.2.4). Living bridges are no use on the floor.
    const pin = this.nearestPin(view, maxLen(this.mc) * 0.9);
    if (!pin) return null;
    const inp = this.brake(view);
    aimAt(inp, view.self.pos, pin.pos);
    if (this.canFire(view, false)) this.fire(inp, "pin");
    return inp;
  }

  // ── 3. Circuit-close ──────────────────────────────────────────────

  /**
   * §10.3: answer an unfinished pair when the partner is already holding
   * the other end. Yarnbound also uses pairs for optional woven paths. Walking off to a terminal nobody
   * is answering just strands both bodies.
   */
  private tryCircuit(view: WorldView): InputState | null {
    if ((!view.yarnbound&&view.loom.ready) || view.terminals.length < 2) return null;

    const groups = new Map<string, WorldView["terminals"]>();
    for (const t of view.terminals) {
      if(t.closed)continue;
      const g = groups.get(t.circuitId) ?? [];
      g.push(t);
      groups.set(t.circuitId, g);
    }

    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const open = group.filter((t) => !t.covered);
      if (open.length === 0 || open.length === group.length) continue;
      // If the only covered end is the one under our own feet, the partner
      // has not answered and this is not our cue.
      const partnerHolds = group.some((t) => t.covered && (
        dist(view.partner.pos, t.pos) < TILE * 0.9 ||
        (view.partner.latched && dist(view.self.pos, t.pos) >= TILE)
      ));
      if (!partnerHolds) continue;

      let best = open[0];
      for (const t of open) {
        if (dist(view.self.pos, t.pos) < dist(view.self.pos, best.pos)) best = t;
      }
      // An upper switch is a destination, not permission to jump straight
      // through several floors. Follow the same authored stairs as the player.
      if(view.yarnbound&&Math.abs(best.pos.y-view.self.pos.y)>TILE)
        return this.follow({...view,partner:{...view.partner,pos:{...best.pos}}},TILE,false,true);
      const inp = this.steer(view, best.pos);
      this.keepFooting(view, inp);
      return inp;
    }
    return null;
  }

  // ── 4. Mode policy ────────────────────────────────────────────────

  private modePolicy(view: WorldView): InputState | null {
    // Holding the other body outranks any gait — this is Table 3.2's Tow,
    // and it is the one place the grief guard earns its keep.
    if (view.self.latched && this.hookAim === "partner") return this.tow(view);
    switch (view.mode) {
      case "mimic":
        return this.mimic(view);
      case "lead":
        return this.lead(view);
      case "hold":
        return this.brake(view);
      // Save mode is a priority, not a gait: rule 1 does the work, and
      // between falls the agent keeps loose station on its partner.
      case "save":
        return this.follow(view, this.standoff * 1.6, false);
      default:
        return this.follow(view, this.standoff, true);
    }
  }

  private follow(view: WorldView, leash: number, copyLatch: boolean, stairs=false): InputState {
    if (view.yarnbound) leash = Math.min(leash, TILE * 2);
    // Close up at the finish; the normal social spacing exceeds the win radius.
    if (view.loom.ready && dist(view.partner.pos, view.loom.pos) < TILE * 3) leash = TILE;
    const gap = Math.abs(view.partner.pos.x - view.self.pos.x);
    if (view.yarnbound) {
      if (gap > leash + FOLLOW_SETTLE_PX) this.following = true;
      else if (gap <= leash) this.following = false;
    }
    // A jump in open space is not a new shelf to climb. Continue following
    // horizontally; commit to the height once Stitch lands or grabs a ring.
    // Authored terminal goals are already stable, including elevated switches.
    const stableHeight = !view.yarnbound || stairs || view.partner.grounded || view.partner.latched;
    const goal = { x: view.partner.pos.x, y: stableHeight ? view.partner.pos.y : view.self.pos.y };
    let inp =
      (view.yarnbound ? this.following : gap > leash) ? this.steer(view, goal) : this.brake(view);
    if (view.yarnbound && view.self.canDrop && gap < TILE * 2 &&
      view.partner.pos.y > view.self.pos.y + TILE * 2 &&
      this.graph.nodes.some(n => n.span && view.self.pos.x >= n.span.x0 && view.self.pos.x <= n.span.x1 &&
        n.span.y > view.self.pos.y + HALF_BODY_H + TILE && n.span.y <= view.partner.pos.y + HALF_BODY_H + TILE) &&
      !view.hazards.some(h => segmentIntersectsAABB(view.self.pos,{x:view.self.pos.x,y:view.partner.pos.y},h))) {
      inp.crouch=true;inp.jumpPressed=true;
      return inp;
    }
    if (view.yarnbound && stableHeight && view.partner.pos.y < view.self.pos.y - TILE * (stairs?1:2) && !view.self.latched) {
      const leg = this.waypoint(view, view.partner.pos,stairs);
      inp = this.steer(view, leg.pos);
      if (leg.kind === "jump" && view.self.grounded) { inp.jumpPressed = true; inp.jumpHeld = true; }
      const pin = view.pins.find(p => dist(p.pos, leg.pos) < 2 && p.reachable !== false);
      if (leg.kind === "latch" && pin && this.canFire(view, false)) {
        aimAt(inp, view.self.pos, pin.pos); this.fire(inp, "pin");
      }
    }
    if (view.yarnbound && view.self.grounded && inp.axisX !== 0 && view.hazards.some(h =>
      h.w > TILE && Math.abs(h.y+h.h/2-view.self.pos.y)<TILE &&
      (h.x+h.w/2-view.self.pos.x)*inp.axisX>0 && (h.x+h.w/2-view.self.pos.x)*inp.axisX<44)) {
      // Read a scissor bug before the leading foot touches it. Commit to the
      // hop so social spacing cannot brake the companion onto the scissors.
      inp.jumpPressed=true;inp.jumpHeld=true;
      this.hopFrom=view.tick;this.hopUntil=view.tick+this.hopTicks;this.hopDir=inp.axisX;
    }
    this.keepFooting(view, inp);
    if (view.yarnbound && !view.self.grounded) {
      // Finish the chosen jump even after catching up to the social spacing.
      if (view.tick <= this.hopUntil) inp.axisX = this.hopDir;
      if (view.self.vel.y < 0) inp.jumpHeld = true;
      if (view.self.vel.y > 0 && Math.abs(view.self.vel.x)>20 && view.hazards.some(h => {
        const ahead=(h.x+h.w/2-view.self.pos.x)*Math.sign(view.self.vel.x);
        const feet=view.self.pos.y+HALF_BODY_H;
        return h.w>TILE && ahead>18 && ahead<60 && feet>h.y-80 && feet<h.y+8;
      })) this.brakingForLanding = true;
      // Finish braking until landing instead of repeatedly swapping between
      // chasing Stitch and dodging the same scissors during one descent.
      if (this.brakingForLanding) {
        inp.axisX = Math.abs(view.self.vel.x) > this.mc.runAccelAir * DT
          ? -Math.sign(view.self.vel.x) : 0;
      }
    }
    // Table 4.2 — "Stay near P1, latch if P1 latches." §10.5 puts the
    // shared pin ahead of any other pin when the partner is swinging, and
    // §3.2.3 says one ring holds both, so try theirs before ours.
    // A ground latch may be a running launch. Stay on the ground and
    // share its speed unless the partner has actually started climbing.
    if (copyLatch && view.partner.latched && !view.self.latched &&
        (!view.yarnbound || !view.partner.grounded)) {
      const reach = maxLen(this.mc) * 0.9;
      const direction=Math.sign(view.partner.vel.x);
      // A fast, deliberate swing can use a second pin. For a climb
      // or a lone pin we still take the same handhold as the partner.
      const relay=view.yarnbound&&view.mode==="follow"&&
        view.partner.vel.x*direction>this.mc.runMax*.85&&
        this.mimicQueue.at(-1)?.axisX===direction&&view.pins.find(p=>{
          const gap=(p.pos.x-view.partner.pos.x)*direction;
          return !p.occupied&&p.reachable===true&&gap>2*TILE&&gap<7*TILE&&
            p.pos.y<view.partner.pos.y&&dist(view.self.pos,p.pos)<reach;
        });
      const pin = relay || this.sharedPin(view, reach) || this.nearestPin(view, reach);
      if (pin && this.canFire(view, false)) {
        aimAt(inp, view.self.pos, pin.pos);
        this.fire(inp, "pin");
      }
    }
    // Sharing a pin includes the climb: leaving the second spool fully paid out
    // stranded Circuit below every upper route. PULL still takes priority above.
    if (view.yarnbound && view.self.latched && view.partner.pos.y < view.self.pos.y - 18) {
      inp.reel = 1;
    }
    if (view.yarnbound && view.self.latched && view.partner.grounded &&
      view.self.pos.y <= view.partner.pos.y + 18 && gap < TILE * 6 &&
      this.graph.nodes.some(n => n.span && view.partner.pos.x >= n.span.x0 &&
        view.partner.pos.x <= n.span.x1 && Math.abs(n.span.y-view.partner.pos.y-HALF_BODY_H)<3)) {
      inp.jumpPressed=true;inp.jumpHeld=true;
      inp.axisX=Math.sign(view.partner.pos.x-view.self.pos.x);
      return inp;
    }
    // Do not remain suspended behind a partner who has landed across a gap.
    if (view.self.latched && this.hookAim === "pin" && !view.partner.latched &&
        view.partner.grounded && Math.abs(view.partner.pos.x - view.self.pos.x) > TILE * 2) {
      setHook(inp, "release");
      inp.axisX = Math.sign(view.partner.pos.x - view.self.pos.x);
    }
    return inp;
  }

  private lead(view: WorldView): InputState {
    const goal = view.loom.ready ? view.loom.pos : (this.nextPin(view) ?? view.loom.pos);
    const leg = this.waypoint(view, goal);
    const inp = this.steer(view, leg.pos);
    this.keepFooting(view, inp);
    if (leg.kind === "jump" && view.self.grounded) {
      inp.jumpPressed = true;
      inp.jumpHeld = true;
    }
    if (leg.kind === "latch" && !view.self.latched && this.canFire(view, false)) {
      aimAt(inp, view.self.pos, leg.pos);
      this.fire(inp, "pin");
    }
    return inp;
  }

  private mimic(view: WorldView): InputState {
    if (this.mimicQueue.length <= MIMIC_DELAY) return this.brake(view);
    const past = this.mimicQueue.shift();
    if (!past) return this.brake(view);
    // Copying P1's release is the point of Mimic, so this one input is
    // exempt from the hold-to-latch keep-alive in record().
    this.passthrough = true;
    return { ...past, tick: view.tick + 1 };
  }

  // ── 5. Idle brake ─────────────────────────────────────────────────

  private brake(view: WorldView): InputState {
    return emptyInput(view.tick + 1);
  }

  // ── failure modes (§10.6) ─────────────────────────────────────────

  /** Reel the partner in, under the guard. */
  private tow(view: WorldView): InputState {
    const inp = this.brake(view);
    // A completed rescue must give control back. Otherwise the agent keeps
    // shortening an already-safe tether and pins both players to the ledge.
    if (view.partner.grounded && !view.partner.falling) {
      setHook(inp, "release");
      return inp;
    }
    setHook(inp, "keep");
    inp.reel = 1;
    // A short hop lifts a rescued partner over a solid lip; hauling purely
    // horizontally would leave them safely caught but unable to climb out.
    if (view.self.grounded && view.partner.pos.y > view.self.pos.y + 7 &&
        dist(view.self.pos, view.partner.pos) < TILE * 3) {
      inp.jumpPressed = true;
      inp.jumpHeld = true;
    } else if (!view.self.grounded && view.self.vel.y < 0) inp.jumpHeld = true;
    this.griefGuard(view, inp);
    return inp;
  }

  /**
   * §10.6 — "Grief: agent must not reel a human into needles. If tension
   * path intersects a hazard AABB, release."
   *
   * With one exception, and it is the whole game: cutting a body loose
   * inside its save window is worse than towing it. There the guard stops
   * the reel and keeps hold.
   */
  private griefGuard(view: WorldView, inp: InputState): void {
    const overSomethingSharp = view.hazards.some((h) =>
      segmentIntersectsAABB(view.self.pos, view.partner.pos, h),
    );
    if (!overSomethingSharp) return;
    inp.reel = 0;
    if (!view.partner.falling) setHook(inp, "release");
  }

  private trackDesync(view: WorldView): void {
    // "Desync: if latched to nothing after a pop, clear target."
    if (this.wasLatched && !view.self.latched) {
      this.target = null;
      this.path = [];
      this.pathIdx = 0;
      this.hookAim = "none";
    }
    this.wasLatched = view.self.latched;
  }

  private trackProgress(view: WorldView): void {
    if (Math.abs(view.self.pos.x - this.stuckRefX) > STUCK_EPS) {
      this.stuckRefX = view.self.pos.x;
      this.stuckSince = view.tick;
    }
  }

  private tryUnstick(view: WorldView): InputState | null {
    // Standing still on a pin is the job, not a fault.
    if (view.mode === "hold" || view.mode === "save" || view.self.latched) return null;
    if (view.yarnbound && view.mode === "follow" && dist(view.self.pos, view.partner.pos) < this.standoff + TILE * 2) {
      this.stuckSince = view.tick;
      return null; // Waiting beside a friend is intentional, not a navigation failure.
    }
    if (view.tick - this.stuckSince < STUCK_TICKS) return null;
    this.stuckSince = view.tick;

    const inp = this.brake(view);
    inp.jumpPressed = view.self.grounded;
    inp.jumpHeld = true;
    const pin = this.nearestPin(view, maxLen(this.mc));
    if (pin && this.canFire(view, false)) {
      aimAt(inp, view.self.pos, pin.pos);
      this.fire(inp, "pin");
    } else {
      // "Jump in place then latch nearest pin" — in place, and no further.
      // A shuffle that ignores footing walks the agent off the lip of the
      // very pit that stranded it, which is how getting unstuck used to
      // cost all three life-threads.
      inp.axisX = this.footingClamp(view, this.hopBias);
    }
    return inp;
  }

  // ── helpers ───────────────────────────────────────────────────────

  private steer(view: WorldView, target: Vec2): InputState {
    const blocked = view.yarnbound ? this.blockedTicks >= BLOCKED_TICKS &&
      Math.sign(target.x - view.self.pos.x) === this.previousMove.axis : undefined;
    return steerToward(view, target, this.mc, blocked);
  }

  private canFire(view: WorldView, isSave: boolean): boolean {
    return isSave || view.tick - this.lastFireTick >= MIN_FIRE_GAP;
  }

  private fire(inp: InputState, aim: HookAim): void {
    setHook(inp, "fire");
    this.pendingAim = aim;
  }

  private record(view: WorldView, inp: InputState): InputState {
    if(view.yarnbound&&view.self.grounded&&inp.jumpPressed&&!inp.crouch&&inp.axisX&&!view.self.latched){
      const feet=view.self.pos.y+HALF_BODY_H;
      const landing=view.self.pos.x+inp.axisX*jumpRangeAt(this.mc,0,view.self.vel.x*inp.axisX);
      const needleBelow=view.hazards.some(h=>h.w===TILE&&h.h===TILE&&landing>=h.x-4&&landing<=h.x+h.w+4&&h.y>=feet&&h.y<feet+TILE*4);
      const shelf=this.graph.nodes.some(n=>n.span&&landing>=n.span.x0&&landing<=n.span.x1&&n.span.y>=feet-jumpApex(this.mc)&&n.span.y<=feet+TILE);
      // Do not imitate an elevated partner with an early hop that ends in a pit.
      // Continue the approach until the ordinary jump has a safe landing.
      if(needleBelow&&!shelf){inp.jumpPressed=false;inp.jumpHeld=false;this.hopUntil=view.tick-1;}
      // A crab hop can otherwise land on a warning lane just as it sparks.
      // Wait on the safe approach if the full arc's landing is not clear.
      const unsafeLane = !this.passthrough && view.cycles?.some(c => c.kind !== "wind" &&
        feet >= c.area.y && feet <= c.area.y + c.area.h + TILE &&
        landing >= c.area.x - TILE && landing <= c.area.x + c.area.w + TILE &&
        cycleAt(c, view.tick + this.hopTicks - 6).phase !== "safe" &&
        (view.self.pos.x < c.area.x - BODY_W || view.self.pos.x > c.area.x + c.area.w + BODY_W));
      if (unsafeLane) {
        inp.jumpPressed = false; inp.jumpHeld = false; inp.axisX = 0;
        this.hopUntil = view.tick - 1;
      }
    }
    // §5.4 hold-to-latch turns the yarn button into a dead-man's switch:
    // any tick that leaves yarnHeld low pops a strand the brain meant to
    // keep, so Hold was the only mode that could stay on a pin. An
    // explicit release still sets yarnPressed, and Mimic is exempt.
    if (view.self.latched && !inp.yarnPressed && !this.passthrough) {
      inp.yarnHeld = true;
    }
    if (inp.yarnPressed && !view.self.latched) {
      this.lastFireTick = view.tick;
      // What we shot at, not what we hit — the brain is a companion, not
      // an oracle, and a stale guess costs one wasted release at worst.
      this.hookAim = this.pendingAim;
    }
    this.pendingAim = "none";
    if (inp.axisX !== this.previousMove.axis) this.blockedTicks = 0;
    this.previousMove = { tick: view.tick, x: view.self.pos.x,
      axis: inp.axisX, grounded: view.self.grounded };
    return inp;
  }

  /**
   * Refuse to move over something sharp — on the ground it is a step the
   * agent will not take, in the air it is air control it will not spend.
   * The WorldView carries hazard boxes but no tiles, which turns out to
   * be enough: a needle pit is a hazard with a gap above it, so probing
   * just ahead of the leading foot parks the agent exactly on the lip.
   *
   * The one exception is an arc the brain deliberately launched
   * (`keepFooting`): clamping the axis mid-hop is how a companion drops
   * into the pit it had already cleared the lip of.
   */
  private footingClamp(view: WorldView, axisX: number): number {
    if (axisX === 0) return 0;
    if (view.tick <= this.hopUntil) return axisX;
    return this.sharpUnderfoot(view, axisX) ? 0 : axisX;
  }

  private sharpUnderfoot(view: WorldView, axisX: number): boolean {
    const probeX = view.self.pos.x + axisX * (BODY_W / 2 + 5);
    const feet = view.self.pos.y + HALF_BODY_H;
    for (const h of view.hazards) {
      if (probeX < h.x || probeX > h.x + h.w) continue;
      if (h.y + h.h < feet - TILE) continue;
      if (h.y > feet + FOOTING_DEPTH) continue;
      if (view.yarnbound && this.graph.nodes.some(n => n.span &&
        probeX >= n.span.x0 && probeX <= n.span.x1 &&
        n.span.y >= feet - 2 && n.span.y <= feet + TILE && n.span.y < h.y)) continue;
      return true;
    }
    return false;
  }

  /**
   * Footing plus the §10.4 jump heuristic, in one call.
   *
   * The clamp on its own is a companion that parks on the lip of every
   * needle pit for ever — right for a pit it cannot clear, wrong for the
   * three-tile ones Island 0 is built out of, and fatal to Follow, which
   * then loses its partner at the first hazard in the room. So when the
   * clamp bites, measure the sharp span; if the far lip is inside the
   * jump envelope and the platform graph agrees there is something to
   * land on, hop it instead of stopping.
   */
  private keepFooting(view: WorldView, inp: InputState): void {
    const want = inp.axisX;
    if (want === 0) return;
    if (view.tick <= this.hopUntil) return;
    if (!this.sharpUnderfoot(view, want)) return;
    if (view.self.grounded && this.canHop(view, want)) {
      inp.jumpPressed = true;
      inp.jumpHeld = true;
      this.hopFrom = view.tick;
      this.hopUntil = view.tick + this.hopTicks;
      this.hopDir = want;
      return;
    }
    inp.axisX = 0;
    // steerToward reads a standstill at the lip as "something is in the
    // way" and asks for a hop. On the spot over a pit that is a coin
    // flip, not a plan.
    if (view.self.grounded) {
      inp.jumpPressed = false;
      inp.jumpHeld = false;
    }
  }

  /** Is the far lip of the sharp span a jump away, with a floor on it? */
  private canHop(view: WorldView, dir: number): boolean {
    const feet = view.self.pos.y + HALF_BODY_H;
    const band = view.hazards.filter(
      (h) => h.y + h.h >= feet - TILE && h.y <= feet + FOOTING_DEPTH,
    );
    if (band.length === 0) return false;

    // Union the contiguous boxes: hazardBoxes() emits one AABB per tile,
    // so a six-tile pit arrives as six neighbours, not one span.
    let far = view.self.pos.x + dir * (BODY_W / 2 + 5);
    for (let step = 0; step < band.length; step++) {
      let moved = false;
      for (const h of band) {
        if (dir > 0 && h.x <= far + 1 && h.x + h.w > far) {
          far = h.x + h.w;
          moved = true;
        } else if (dir < 0 && h.x + h.w >= far - 1 && h.x < far) {
          far = h.x;
          moved = true;
        }
      }
      if (!moved) break;
    }

    const landing = far + dir * (BODY_W / 2 + 2);
    const need = Math.abs(landing - view.self.pos.x);
    // At the speed we are actually carrying, not the speed the graph
    // assumes — a standing hop off a lip clears a good deal less than a
    // running one, and the difference is the pit floor. A fifth of the
    // envelope stays in hand besides: the brain aims with a point mass.
    if (need > jumpRangeAt(this.mc, 0, view.self.vel.x * dir) * 0.9) return false;
    return this.groundAt(landing, feet);
  }

  /**
   * Does the platform graph put a standable span under `x`, at a height a
   * jump from `feet` could reach? The graph is built from the level at
   * room enter (§10.4), not read out of the running sim, so this stays on
   * the right side of §4.5.
   */
  private groundAt(x: number, feet: number): boolean {
    for (const n of this.graph.nodes) {
      const s = n.span;
      if (!s) continue;
      if (x < s.x0 || x > s.x1) continue;
      if (s.y < feet - TILE) continue;
      if (s.y > feet + TILE * 8) continue;
      return true;
    }
    return false;
  }

  /**
   * The ring the partner is most likely swinging on. Table 10.1 gives
   * `occupied` without an owner, so this infers it: the taken pin nearest
   * the partner, close enough to be the thing holding them up, and inside
   * our own yarn.
   */
  private sharedPin(view: WorldView, within: number): { id: number; pos: Vec2 } | null {
    const theirReach = maxLen(this.mc) * 1.1;
    let best: { id: number; pos: Vec2 } | null = null;
    let bestD = Infinity;
    for (const p of view.pins) {
      if (!p.occupied) continue;
      if (view.yarnbound && p.reachable === false) continue;
      if (dist(view.self.pos, p.pos) > within) continue;
      const d = dist(view.partner.pos, p.pos);
      if (d > theirReach || d >= bestD) continue;
      bestD = d;
      best = { id: p.id, pos: p.pos };
    }
    return best;
  }

  private nearestPin(view: WorldView, within: number): { id: number; pos: Vec2 } | null {
    let best: { id: number; pos: Vec2 } | null = null;
    let bestD = within;
    for (const p of view.pins) {
      if (p.occupied) continue;
      if (view.yarnbound && p.reachable === false) continue;
      const d = dist(view.self.pos, p.pos);
      if (d < bestD) {
        bestD = d;
        best = { id: p.id, pos: p.pos };
      }
    }
    return best;
  }

  /** Lead mode's interim goal while the loom is still dark. */
  private nextPin(view: WorldView): Vec2 | null {
    let best: Vec2 | null = null;
    let bestD = Infinity;
    for (const p of view.pins) {
      if (p.occupied) continue;
      // Ahead means toward the loom; a pin behind us is not progress.
      const forward = (view.loom.pos.x - view.self.pos.x) * (p.pos.x - view.self.pos.x);
      if (forward <= 0) continue;
      const d = dist(view.self.pos, p.pos);
      if (d < bestD) {
        bestD = d;
        best = p.pos;
      }
    }
    return best;
  }

  /**
   * Graph plan with the §10.6 oscillation cooldown on target changes, and
   * the §10.4 local-steering fallback when A* has nothing to say.
   */
  private stairsPlan=false;
  private waypoint(view: WorldView, goal: Vec2, stairs=false): { pos: Vec2; kind: NavEdge["kind"] } {
    const cool = view.tick - this.targetSetTick >= TARGET_COOLDOWN;
    const moved = this.target === null || dist(this.target, goal) > TILE * 2;
    // Crabs walk, so a plan goes stale even when the goal does not — and
    // a room whose only crossing needs two bodies plans to nothing at all
    // (Island 1's bridge). Either way, try again once the cooldown lapses.
    const exhausted = this.pathIdx >= this.path.length;
    const source=this.graph.nodes[this.path[this.pathIdx]?.from];
    const missedLanding=view.yarnbound&&view.self.grounded&&source&&
      (source.span?view.self.pos.y+HALF_BODY_H>source.span.y+TILE:!view.self.latched);
    if (this.target === null || stairs!==this.stairsPlan || (cool && (moved || exhausted || missedLanding))) {
      this.target = { x: goal.x, y: goal.y };
      this.targetSetTick = view.tick;
      // Answering a switch needs a stable landing, not an optimistic swing.
      // Prefer the stairs if that route exists; retain yarn for isolated pads.
      const walking=stairs?planPath({...this.graph,edges:this.graph.edges.filter(e=>e.kind!=="latch")},view.self.pos,goal,view.hazards):null;
      this.path = walking??planPath(this.graph, view.self.pos, goal, view.hazards)??[];
      this.stairsPlan=stairs;
      this.pathIdx = 0;
    }
    while (this.pathIdx < this.path.length) {
      const node = this.graph.nodes[this.path[this.pathIdx].to];
      if(stairs&&node.span){
        const landed=view.self.grounded&&Math.abs(view.self.pos.y+HALF_BODY_H-node.span.y)<4&&view.self.pos.x>=node.span.x0+4&&view.self.pos.x<=node.span.x1-4;
        if(!landed)break;
        this.pathIdx++;continue;
      }
      if (dist(view.self.pos, node.pos) > TILE * 1.5) break;
      this.pathIdx++;
    }
    if (this.pathIdx < this.path.length) {
      const e = this.path[this.pathIdx];
      const node=this.graph.nodes[e.to];
      const p = stairs&&node.span?{x:Math.max(node.span.x0+16,Math.min(node.span.x1-16,view.self.pos.x)),y:node.span.y}:node.pos;
      return { pos: { x: p.x, y: p.y }, kind: e.kind };
    }
    const t = this.target;
    return { pos: { x: t.x, y: t.y }, kind: "walk" };
  }
}
