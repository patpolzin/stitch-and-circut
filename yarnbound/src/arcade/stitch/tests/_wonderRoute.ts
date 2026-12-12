import { AdventureActions } from "../client/yarnbound/input";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, type Course } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { emptyInput } from "../sim/input";
import { StitchSim } from "../sim/sim";
import { wonderHandle } from "../sim/world/wonders";
import { BODY_H, BODY_W, TILE } from "../sim/core/constants";
import { Tile } from "../sim/world/tiles";
import { waitForCycle } from "./_timedRoute";

/** Follow visible cues from spawn. All keyboard and thumb edges go through
 * AdventureActions. Deliberately keep the one-tick delay in Circuit's policy. */
export function wonderRoute(course:Course,secret:boolean,seed="wonder",inspect?:(sim:StitchSim,keys:string[])=>void){
  const level=course.level;
  const sim=new StitchSim({level,seed,movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},aiPartner:true,startThreads:5,checkpointRetries:true});
  const brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
  const controls=new AdventureActions();
  controls.contextual=true;
  const w=sim.wonders!,c=w.course,k=sim.bodies.stitch;
  const replay=new StitchSim(sim.cfg);
  let checkpoint:ReturnType<StitchSim["checkpointSave"]>=null;
  const reach=sim.level.terminals.find(t=>t.circuitId===level.requiredCircuit);
  const exit=sim.level.looms.find(l=>l.finish)!.pos.x;
  let ai=emptyInput(1),hold=0,launched=false;
  let grind=false,glide=false,powered=0,claimed=0,awards=0,hashes=true;
  const T=TILE;
  for(let n=0;n<3000&&!sim.outcome;n++){
    const center=k.pos.x+BODY_W/2,x=center-c.start,y=k.pos.y+BODY_H;
    const plan=emptyInput(n+1);
    const moveTo=(t:number)=>Math.abs(t-x)<7?Math.abs(k.vel.x)<30?0:-Math.sign(k.vel.x):Math.sign(t-x);
    const gate=reach&&!sim.snapshot().circuitsClosed.includes(reach.circuitId)?reach.pos.x:exit;
    if(!w.powered||claimed){
      plan.axisX=claimed?Math.abs(center-gate)<4?0:Math.sign(gate-center):moveTo(0);
      if(k.grounded&&(claimed||x< -38)){
        const floor=Math.floor((y+2)/T);
        for(let dx=7;dx<=28;dx+=7){
          const cell=Math.floor((center+dx*plan.axisX)/T);
          const tile=sim.level.map.at(cell,floor);
          if(![Tile.Solid,Tile.BeltL,Tile.BeltR].includes(tile)||sim.level.map.at(cell,floor-1)===Tile.Solid)hold=controls.state.is("jump")?0:30;
        }
        if(sim.snapshot().crabs.some(m=>m.alive&&!m.flipped&&Math.abs(m.pos.x-center)<43))hold=30;
      }
      if(!claimed&&wonderHandle(sim,"stitch")){plan.axisX=0;plan.pullHeld=true;}
    }else {
      const support=k.supportId;
      if(!launched&&c.kind!=="drum"){hold=34;launched=true;}
      plan.axisX=1;
      if(c.kind==="drum"&&w.lift<60)plan.axisX=0;
      else if(secret){
        // Stop at the loose bow. Unpick it and jump back into the attic.
        if(!w.open){
          plan.axisX=moveTo(c.bow);
          if(wonderHandle(sim,"stitch")){plan.axisX=0;plan.pullHeld=true;}
        }else{
          plan.axisX=moveTo(c.bow-3*T);
          if(k.grounded&&y>c.rail-8)hold=31;
        }
      }else if(k.grounded){
        switch(c.kind){
          case "bells":
            if(x>[5.75,11.7,16.3][w.bells]*T)hold=30;
            break;
          case "drum":
            if(support==="wonder-drum"){
              const drum=sim.level.map.platforms.find(p=>p.id===support)!;
              if(w.rolling<72)plan.axisX=moveTo(drum.x+drum.w/2-c.start);
              else hold=29;
            }
            break;
          case "repair":if(x>16.5*T)hold=28;break;
          case "zipper":if(x>13*T)hold=29;break;
          default:if(x>8.5*T)hold=70;
        }
      }
    }
    plan.jumpHeld=hold-->0;
    if(claimed)waitForCycle(sim,plan);
    controls.state.set("right","thumb",plan.axisX>0);
    controls.state.set("left","thumb",plan.axisX<0);
    controls.state.set("jump","other",plan.jumpHeld);
    controls.state.set("yarn","other",!!plan.pullHeld);
    const human=controls.sample(sim,"stitch");
    const events=sim.step({stitch:human,circuit:ai});
    replay.step({stitch:human,circuit:ai});
    hashes&&=sim.hash()===replay.hash();
    controls.state.consume();
    brain.notePartnerInput(human);
    ai=brain.decide(buildWorldView(sim,"circuit"));
    glide||=w.gliding.stitch;
    grind||=w.grinding.stitch;
    for(const e of events)if(e.type==="wonder"){
      if(e.action==="start")powered=sim.tick;
      if(e.action===(secret?"discovery":"mastery")){
        awards++;claimed=sim.tick;checkpoint=sim.checkpointSave();
      }
    }
    inspect?.(sim,["left","right","jump","yarn"].filter(key=>controls.state.is(key)));
    if(!claimed&&sim.tick>=680)break;
  }
  return {sim,w,grind,glide,powered,claimed,awards,hashes,checkpoint};
}
