import { finish,ok, StitchSim } from "./harness";
import { begin, prepare, fromSeed } from "../client/yarnbound/tapestry";
import { patternEffects } from "../sim/world/patterns";
import { bodyCenter } from "../sim/actor/knitbit";
import { emptyInput } from "../sim/input";
import { latchStrand } from "../sim/yarn/strand";
import type { MovingPlatform } from "../sim/world/mechanisms";

function make(...patterns:number[]){
  const spec=prepare({...begin("IRIS"),patterns});
  const sim=new StitchSim({...spec,level:spec.course.level,singleLife:true,startThreads:1,aiPartner:true});
  return sim;
}
ok("patterns do not leak into other modes",!patternEffects("endless:v1:IRIS:1")&&!patternEffects("yarnbound-2026"));
for(const code of ["tapestry:v1:IRIS:1:2:0:","tapestry:v1:X:1:1:1:8","tapestry:v1:B:1:1:0:11","tapestry:v1:Q:1:0:0:0123"]){
  ok("malformed pattern code rejected "+code,!fromSeed(code));
}
const feather=make(0),plain=make();
ok("Featherknit slows descent without changing takeoff",feather.movement.fallGravityMult<plain.movement.fallGravityMult&&
  feather.movement.maxFall<plain.movement.maxFall&&feather.movement.jumpVel===plain.movement.jumpVel);
feather.team.stitch.gliding=true;
feather.team.stitch.glideTicks=40;
feather.bodies.stitch.vel.y=68;
feather.patterns!.step(feather,[],new Set());
ok("Featherknit conserves canopy time",feather.team.stitch.glideTicks===39&&feather.bodies.stitch.vel.y===52);
const spring=make(1);
spring.bodies.stitch.vel.y=-spring.movement.jumpVel*1.24;
spring.patterns!.launch(spring,[{type:"springBounced",at:{x:0,y:0},body:"stitch"}],true);
ok("Spring Stitch increases helmet jump",spring.bodies.stitch.vel.y<-spring.movement.jumpVel*1.4);
spring.bodies.circuit.vel.y=-350;
spring.patterns!.step(spring,[{type:"duo",move:"toss",body:"stitch",at:{x:1,y:1}}],new Set());
ok("Spring Stitch increases partner toss",spring.bodies.circuit.vel.y<-380);
const elastic=make(2),rope=elastic.strands.stitch;
const at=bodyCenter(elastic.bodies.stitch),pin={x:at.x,y:at.y-90};
latchStrand(rope,{kind:"pin",pinId:5,pos:pin},at,pin);
rope.tension=.8;elastic.bodies.stitch.vel.y=100;
elastic.patterns!.launch(elastic,[],false);
ok("Elastic Thread adds give under load and reaches farther",rope.restLen>90&&elastic.movement.yarnMaxLenTiles>plain.movement.yarnMaxLenTiles);
elastic.bodies.stitch.vel.y=-100;
elastic.patterns!.launch(elastic,[],false);elastic.patterns!.launch(elastic,[],false);
ok("Elastic Thread recovers length",rope.restLen===90);
const firefly=make(3),clue=firefly.level.discoveries[0].clue;
ok("Firefly Weave respects distance",!firefly.patterns!.reveals(firefly,clue));
firefly.bodies.stitch.pos={...clue};
ok("Firefly Weave lets the player see without granting the discovery",
  firefly.patterns!.reveals(firefly,clue)&&!firefly.snapshot().discoveries.length);
const magnet=make(4);
const point=magnet.level.buttons[0].pos;
point.x=at.x+44;point.y=at.y;
magnet.step({});
ok("Magnetic Buttons draws the actual pickup",point.x<at.x+44&&magnet.snapshot().buttons===0);
for(let i=0;i<14;i++)magnet.step({});
ok("Magnetic Buttons collects once",magnet.snapshot().buttons===1);
const knot=make(5),player=knot.bodies.stitch,hook=knot.strands.stitch;
player.pos.y-=60;player.latchCooldown=8;
latchStrand(hook,{kind:"pin",pinId:5,pos:pin},bodyCenter(player),pin);
const release=()=>knot.step({stitch:{...emptyInput(knot.tick+1),yarnPressed:true}});
release();
ok("Double Knot opens an immediate recast",hook.phase==="idle"&&!player.latchCooldown);
latchStrand(hook,{kind:"pin",pinId:5,pos:pin},bodyCenter(player),pin);
release();
ok("Double Knot gets one quick recast per flight",knot.snapshot().strands.stitch.phase==="retracting");
const lightning=make(6);
for(const x of [40,40,120,200])lightning.patterns!.step(lightning,[{type:"trick",kind:"perfect",body:"stitch",at:{x,y:90}}],new Set());
ok("Lightning Seam ignores ring farming and scales consecutive releases",
  lightning.patterns!.perfect===3&&lightning.patterns!.lightning===600);
const clouds=make(7),k=clouds.bodies.stitch;
k.pos.y-=90;
latchStrand(clouds.strands.stitch,{kind:"pin",pinId:2,pos:pin},bodyCenter(k),pin);
clouds.step({stitch:{...emptyInput(1),yarnPressed:true}});
for(let t=0;t<26;t++)clouds.step({});
const p=clouds.snapshot().platforms.find(p=>p.id.startsWith("cloud-"));
ok("Cloud Cotton makes a real landing",!!p&&k.grounded&&Math.abs(k.pos.y+18-p.y)<1);
const active:MovingPlatform[]=[];
clouds.tick+=160;
clouds.patterns!.platforms(clouds,active);
ok("Cloud Cotton stays while occupied",!!active.length);
k.pos.x+=200;
const after:MovingPlatform[]=[];
clouds.patterns!.platforms(clouds,after);
ok("Cloud Cotton expires after leaving",!after.length);
const a=make(0,2,4),b=make(0,2,4);
let same=true;
for(let i=0;i<240;i++){
  const stitch={...emptyInput(i+1),axisX:1,jumpHeld:i>=80&&i<115,jumpPressed:i===80};
  a.step({stitch});b.step({stitch});same&&=a.hash()===b.hash();
}
ok("multiple patterns replay identically",same);
finish();
