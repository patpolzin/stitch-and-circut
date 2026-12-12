import { AdventureActions } from "../client/yarnbound/input";
import { BOSSES, BOSS_STORIES } from "../levels/bosses";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS } from "../levels/yarnbound";
import { bodyCenter, makeKnitBit } from "../sim/actor/knitbit";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import type { BodyId } from "../sim/types";
import { auditLevel } from "../sim/world/authoring";
import { lantern, notch, tears, makeEncounter, stepEncounter } from "../sim/world/encounter";
import { emptyInput, ok, finish, StitchSim } from "./harness";

/** Full courses, normal action sampler. Each scene is also played by a human
 * Circuit operating the mechanism while Stitch braces at the other end. */
function meet(index: number, seed: string, operator: BodyId, toggle=false) {
  const level = BOSSES[index].level;
  const coop = operator === "circuit";
  const fresh = () => new StitchSim({level, movement:ADVENTURE_MOVEMENT, sliders:{...ADVENTURE_SLIDERS},
    seed, aiPartner:!coop, checkpointRetries:true, bodies:["stitch","circuit"]});
  const sim=fresh(), replay=fresh();
  const brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
  const controls=new AdventureActions();
  controls.contextual=true;
  controls.toggleYarn=toggle;
  const home=sim.level.looms.find(l=>l.finish)!.pos.x;
  let ai=emptyInput(1), hit=0, attempts=0, latched=false, stitches=0, same=true, firedEarly=false;
  for(let t=0;t<3600&&!sim.outcome;t++){
    const e=sim.snapshot().encounter!;
    const drive=(id:BodyId)=>{
      const active=id===operator, k=sim.bodies[id], at=bodyCenter(k), tether=sim.strands[id].phase;
      let goal=e.phase==="mended"?home:e.pads[id==="stitch"?0:1].x;
      let jump=false, yarn=false;
      if(active){
        if(e.phase==="open"){
          if(index===1){
            const miss=coop&&!firedEarly&&e.charge===1;
            if(miss)firedEarly=true;
            yarn=!miss&&!notch(e).ready;
          }else if(index===2){
            goal=lantern(e).x;
            jump=Math.abs(goal-at.x)<68||!k.grounded;
            if(k.grounded&&Math.abs(goal-at.x)<30)jump=true;
          }else{
            if(tether==="latched")goal=e.pos.x+tears(e)[e.beat];
            yarn=tether==="idle" && !k.latchCooldown && !controls.state.is(id==="stitch"?"yarn":"p2yarn");
          }
        }else if(tether==="latched")yarn=!controls.state.is(id==="stitch"?"yarn":"p2yarn");
        else if(e.phase!=="mending" && e.phase!=="mended" && Math.abs(at.x-goal)<5)yarn=true;
      }
      const d=goal-at.x;
      const axis=Math.abs(d)>4?Math.sign(d):Math.abs(k.vel.x)>18?-Math.sign(k.vel.x):0;
      const prefix=id==="stitch"?"":"p2";
      if(toggle && active && (e.phase!=="open" || index===1) && tether==="idle"){
        yarn=!controls.state.is(prefix+"yarn") && yarn!==controls.pullRequested(id);
      }
      for(const [action,on] of [["left",axis<0],["right",axis>0],["jump",jump],["yarn",yarn]] as const)
        controls.state.set(prefix+action,action,on);
      return controls.sample(sim,id);
    };
    const stitch=drive("stitch"), circuit=coop?drive("circuit"):ai;
    const tape={stitch:{...stitch},circuit:{...circuit}};
    const events=sim.step({stitch,circuit});
    for(const event of events){
      if(event.type==="encounterPhase"&&event.phase==="open")attempts++;
      if(event.type==="encounterHit"&&event.body===operator)hit++;
      if(event.type==="latched"&&event.body===operator)latched=true;
      if(event.type==="ping"&&event.body===operator)stitches++;
    }
    replay.step(tape);
    if(sim.hash()!==replay.hash())same=false;
    controls.state.consume();
    brain.notePartnerInput(stitch);
    ai=brain.decide(buildWorldView(sim,"circuit"));
  }
  return {sim,hit,attempts,latched,stitches,same,firedEarly};
}

for(let i=1;i<BOSSES.length;i++){
  const course=BOSSES[i], audit=auditLevel(course.level,ADVENTURE_MOVEMENT);
  ok(BOSS_STORIES[i].name+" has clear handles and a safe route",!audit.findings.length,JSON.stringify(audit.findings));
  for(const seed of ["soft-thread","glow","brass"])for(const seat of ["stitch","circuit"] as const){
    const r=meet(i,seed,seat),s=r.sim.snapshot(),label=course.level.name+" / "+seed+" / "+seat;
    const pass=r.sim.outcome?.result==="complete";
    ok(label+" restores all three knots",pass&&r.hit===3&&r.sim.outcome?.stats.deaths===0,
      pass?r.sim.tick+" ticks":JSON.stringify([s.encounter,r.sim.bodies.stitch.pos,r.sim.bodies.circuit.pos,r.hit,r.attempts]));
    ok(label+" replays the input tape deterministically",r.same);
    if(i===1&&seat==="circuit")ok(label+" waits for a deliberate second shot after an early release",r.firedEarly&&r.attempts===3);
    if(i===3)ok(label+" requires a real cast and sewn seams",r.latched&&r.stitches===3);
  }
}
for(const i of [1,2,3]){
  const name=BOSS_STORIES[i].name;
  const t=meet(i,"tap-to-reel","stitch",true);
  ok(name+" supports tap-to-toggle",t.same&&t.hit===3&&t.sim.outcome?.result==="complete");
  const e=makeEncounter(BOSSES[i].level.encounter!);
  const bodies={stitch:makeKnitBit("stitch",e.pads[0]),circuit:makeKnitBit("circuit",e.pads[1])};
  bodies.stitch.grounded=bodies.circuit.grounded=true;
  const step=(pullHeld:boolean,partner=true)=>stepEncounter(e,bodies,partner?["stitch","circuit"]:["stitch"],
    {stitch:{...emptyInput(1),pullHeld},circuit:emptyInput(1)},[]);
  for(let n=0;n<100;n++)step(true,false);
  ok(name+" needs two distinct partners",e.hits===0 && e.charge===0);
  for(let n=0;n<180&&e.phase!=="open";n++)step(true);
  ok(name+" opens for a coordinated pull",e.phase==="open");
  if(i===1){
    for(let n=0;n<80&&!notch(e).ready;n++)step(true);
    const armed=notch(e).ready;
    step(false);
    ok("a canceled hold in the target cannot launch a bobbin",armed&&e.hits===0);
  }
  for(let n=0;n<600;n++)step(false);
  ok(name+" times out without awarding a free hit",e.hits===0&&e.misses>0);
}
finish();
