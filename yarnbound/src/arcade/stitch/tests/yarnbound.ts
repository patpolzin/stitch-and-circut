import { waitForCycle } from "./_timedRoute";
import { ok, finish, emptyInput, StitchSim } from "./harness";
import { COURSES, ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, medalFor } from "../levels/yarnbound";
import { AgentBrain } from "../sim/agent/brain";
import { buildPlatformGraph } from "../sim/agent/navgraph";
import { buildWorldView } from "../sim/agent/worldview";
import { bodyCenter } from "../sim/actor/knitbit";
import { ButtonState, autoTarget } from "../client/yarnbound/input";
import { parseProgress } from "../client/yarnbound/game";
import { latchStrand } from "../sim/yarn/strand";
import type { InputState } from "../sim/input";
import type { LevelDef } from "../sim/world/level";

const make=(level:LevelDef,seed="qa",checkpointRetries=true)=>new StitchSim({level,movement:ADVENTURE_MOVEMENT,sliders:{...ADVENTURE_SLIDERS},seed,startThreads:5,checkpointRetries});

// Main-route acceptance: real human inputs + the shipping Circuit brain.
// Neither player is repositioned. This walks the safe route, looks ahead at
// obstacles, waits at the copper pad, and approaches the shared home loom.
function mainRoute(course:typeof COURSES[number],seed:string){
  const sim=make(course.level,seed),brain=new AgentBrain({id:"circuit",seed,graph:buildPlatformGraph(sim.level,sim.movement),mc:sim.movement});
  let ai=emptyInput(1),hold=0;const tape:{stitch:InputState;circuit:InputState}[]=[];
  for(let t=0;t<6000&&!sim.outcome;t++){
    const h=emptyInput(sim.tick+1),k=sim.bodies.stitch,c=bodyCenter(k),floor=Math.floor((k.pos.y+20)/16);
    const gate=sim.level.terminals.find(t=>t.circuitId===course.level.requiredCircuit),closed=sim.snapshot().circuitsClosed.includes(course.level.requiredCircuit??"");
    const finish=sim.level.looms.find(l=>l.finish)!;
    const goal=gate&&!closed?gate.pos.x:finish.pos.x;
    h.axisX=Math.abs(c.x-goal)<4?0:Math.sign(goal-c.x);
    if(k.grounded&&h.axisX){
      let jump=false;
      for(let dx=7;dx<=28;dx+=7){const x=Math.floor((c.x+dx*h.axisX)/16),tile=sim.level.map.at(x,floor);
        if(tile!==1&&tile!==5&&tile!==6)jump=true;
        if(sim.level.map.at(x,floor-1)===1)jump=true;
      }
      if(sim.snapshot().crabs.some(b=>b.alive&&!b.flipped&&Math.abs(b.pos.x-c.x)<43))jump=true;
      if(jump){h.jumpPressed=true;hold=32;}
    }
    h.jumpHeld=hold-->0;
    waitForCycle(sim,h);tape.push({stitch:{...h},circuit:{...ai}});
    sim.step({stitch:h,circuit:ai});brain.notePartnerInput(h);ai=brain.decide(buildWorldView(sim,"circuit"));
  }
  return {sim,tape};
}
for(const course of COURSES){
  for(const seed of ["qa","warm-wool","brass-thread"]){
    const {sim,tape}=mainRoute(course,seed);
    ok(`${course.number} main route and companion finish (${seed})`,sim.outcome?.result==="complete",`${(sim.tick/60).toFixed(1)}s`);
    ok(`${course.number} main route does not cost a shared life (${seed})`,sim.outcome?.stats.deaths===0);
    if(seed==="qa"){
      const replay=make(course.level,seed);for(const inputs of tape)replay.step(inputs);
      ok(`${course.number} recorded human and companion inputs reproduce the run`,replay.hash()===sim.hash()&&JSON.stringify(replay.outcome)===JSON.stringify(sim.outcome));
    }
  }
  ok(`${course.number} has three optional golden spools`,course.level.spools?.length===3);
}

const buttons=new ButtonState();buttons.set("right","touch:1",true);buttons.set("jump","touch:2",true);
ok("independent fingers can hold run and jump simultaneously",buttons.is("right")&&buttons.is("jump"));
buttons.set("jump","touch:2",false);
ok("releasing jump preserves the movement finger",buttons.is("right")&&!buttons.is("jump"));
ok("a complete tap between physics ticks still records a jump",buttons.pressed.has("jump"));
buttons.set("right","keyboard:D",true);buttons.set("right","touch:1",false);
ok("releasing touch does not cancel a held keyboard direction",buttons.is("right"));
buttons.clear();ok("backgrounding clears pending edges and held controls",!buttons.is("right")&&buttons.pressed.size===0);

const grid=Array.from({length:16},(_,y)=>Array(40).fill(y>=12?"#":"."));
grid[11][4]="S";grid[11][2]="Z";grid[11][35]="L";
const base:LevelDef={id:"features",name:"Feature checks",grid:grid.map(r=>r.join("")),yarnbound:true};
const spring=make({...base,springs:[{x:72,y:192}],spools:[{x:72,y:160}]});
let bounce=false,spoolEvents=0,minY=Infinity;
for(let t=0;t<65;t++){const events=spring.step({});bounce ||= events.some(e=>e.type==="springBounced");spoolEvents+=events.filter(e=>e.type==="spoolTaken").length;minY=Math.min(minY,spring.bodies.stitch.pos.y);}
ok("spring spools launch without requiring held jump",bounce&&minY<90);
ok("golden spools collect once and remain collected",spoolEvents===1&&spring.snapshot().spoolsTaken.length===1);

const retry=make(base);retry.bodies.stitch.life="unraveling";
for(let n=0;n<7;n++){retry.bodies.stitch.life="unraveling";retry.bodies.stitch.unravelTicks=1;retry.step({});}
ok("Adventure permits more retries than starting life-threads",retry.outcome===null&&retry.snapshot().bodies.stitch.life==="alive");
const challenge=make(base,"qa",false);
for(let n=0;n<5;n++){challenge.bodies.stitch.life="unraveling";challenge.bodies.stitch.unravelTicks=1;challenge.step({});}
ok("Challenge ends when the five shared life-threads run out",challenge.outcome?.result==="failed");

const same=make({...base,grid:base.grid.map((r,y)=>y===11?r.slice(0,4)+"o"+r.slice(5):r)});
same.bodies.stitch.pos={x:65,y:173};same.bodies.circuit.pos={x:65,y:173};same.step({});
ok("two overlapping players do not duplicate a shared button",same.snapshot().buttons===1);

const hookGrid=base.grid.map(r=>r.split(""));hookGrid[7][7]="P";
const hook=make({...base,grid:hookGrid.map(r=>r.join(""))});for(let t=0;t<5;t++)hook.step({});
ok("assisted targeting selects an unobstructed ring",autoTarget(hook,"stitch")!==null);
const wallGrid=hookGrid.map(r=>[...r]);for(let y=0;y<12;y++)wallGrid[y][5]="#";
const blocked=make({...base,grid:wallGrid.map(r=>r.join(""))});
ok("assisted targeting excludes rings behind solid fabric",autoTarget(blocked,"stitch")===null);
const pin=hook.level.pins[0];hook.bodies.stitch.grounded=false;hook.bodies.stitch.pos={x:pin.pos.x-7,y:pin.pos.y+30};
latchStrand(hook.strands.stitch,{kind:"pin",pinId:pin.id,pos:pin.pos},bodyCenter(hook.bodies.stitch),pin.pos);
hook.step({stitch:{...emptyInput(hook.tick+1),jumpPressed:true,jumpHeld:true}});
ok("jumping from a ring releases into an upward sling",hook.strands.stitch.phase==="retracting"&&hook.bodies.stitch.vel.y< -200);

ok("malformed device saves do not block play",Object.keys(parseProgress("{bad").courses).length===0);
ok("invalid stored unlocks are ignored",Object.keys(parseProgress('{"courses":{"yarnbound-1":{"time":-4,"medals":9,"spools":4}}}').courses).length===0);
ok("finishing a comfortable run earns the completion stitch",medalFor(99000,4,0,20)===1);
ok("exploration and a clean time can earn three stitches",medalFor(19000,0,3,20)===3);
finish();
