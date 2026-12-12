import { AdventureInput } from "../client/yarnbound/input";
import { roomButtons } from "../client/yarnbound/room";
import { ADVENTURE_MOVEMENT, ADVENTURE_SLIDERS, COURSES } from "../levels/yarnbound";
import { finish, makeSim, ok } from "./harness";

const win=new EventTarget();
Object.defineProperty(globalThis,"window",{value:win,configurable:true});
const classes={add(){},toggle(){}};
for(const mirror of [false,true]){
  const sign=mirror?-1:1;
  const controls=["yarn","jump","right"].map((action,i)=>{
    const x=200+i*sign*114, y=100+i*24;
    return {
      dataset:{action},classList:classes,x,y,
      closest(){return this;},
      getBoundingClientRect(){return {left:x-30,right:x+30,top:y-30,bottom:y+30};},
      setPointerCapture(){},hasPointerCapture(){return false;},
    };
  });
  const [yarn,jump,right]=controls;
  const root=Object.assign(new EventTarget(),{classList:classes,
    querySelectorAll:()=>controls,querySelector:(s:string)=>controls.find(c=>s.includes('"'+c.dataset.action+'"'))});
  const input=new AdventureInput(root as unknown as HTMLElement,()=>{},()=>{});
  input.enabled=input.contextual=true;
  function send(type:string,target=yarn,x=target.x,y=target.y,id=1){
    const event=Object.assign(new Event(type,{cancelable:true}),{
      pointerId:id,pointerType:"touch",clientX:x,clientY:y,button:0,buttons:1});
    Object.defineProperty(event,"target",{value:target});
    (type==="pointerdown"||type==="lostpointercapture"?root:win).dispatchEvent(event);
  }
  const sim=makeSim(COURSES[0].level,{},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
  const step=()=>{
    const events=sim.step({stitch:input.sample(sim,"stitch")});
    input.state.consume();
    return events;
  };
  send("pointerdown",right,right.x,right.y,2);
  for(let t=0;t<30;t++)step();
  send("pointerdown");
  for(let t=0;t<55;t++)step();
  const label=mirror?"mirrored ":"standard ";
  const cross=()=>send("pointermove",yarn,jump.x,jump.y);
  send("pointermove",yarn,(jump.x+yarn.x)/2,(jump.y+yarn.y)/2);
  ok(label+"the gap keeps Yarn held",input.state.is("yarn")&&!input.state.is("jump"));
  cross();
  ok(label+"the same finger transfers to Jump while the move thumb stays down",
    !input.state.is("yarn")&&input.state.is("jump")&&input.state.is("right")&&input.activePointers===2);
  const events=step();
  ok(label+"sliding out of a swing produces one release and one sling",
    events.filter(e=>e.type==="jumped"&&e.sling).length===1&&events.filter(e=>e.type==="released").length===1);
  cross();
  ok(label+"remaining over Jump never repeats the press",!input.sample(sim,"stitch").jumpPressed);
  send("pointerup");
  ok(label+"lifting the action finger preserves movement",input.state.is("right")&&!input.state.is("jump"));
  input.clear();
  send("pointerdown");cross();send("pointercancel");
  ok(label+"an unsampled interrupted slide fires neither action",
    !input.state.pressed.size&&!input.state.released.size&&!input.activePointers);
  send("pointerdown");send("pointermove",yarn,200,0);cross();
  ok(label+"a stray drag stays canceled on return",!input.activePointers&&!input.state.is("jump"));
  send("pointerdown");
  const first=roomButtons(input,sim,"circuit",0);
  cross();
  const next=roomButtons(input,sim,"circuit",first!.held);
  ok(label+"the room packet transfers on the same tick for Circuit",
    first?.held===8&&next?.held===4&&next.pressed===4&&next.released===8&&!next.drop);

  // Buttonwood Meadow, one thumb. The first pin catches at the end of tick 48.
  function opening(transfer:number,interrupt?:string){
    input.clear();
    const run=makeSim(COURSES[0].level,{},ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS);
    const slings:number[]=[], releases:number[]=[];
    let buffered=false;
    for(let tick=1;tick<=64;tick++){
      if(tick===1)send("pointerdown",right);
      if(tick===23||tick===35)send("pointerup");
      if(tick===29)send("pointerdown",jump);
      if(tick===41)send("pointerdown",yarn);
      if(tick===transfer-1)send("pointermove",yarn,(jump.x+yarn.x)/2,(jump.y+yarn.y)/2);
      if(tick===transfer){
        if(interrupt==="separate"){send("pointerup");send("pointerdown",jump);}
        else cross();
      }
      if(tick===49 && interrupt && interrupt!=="separate"){
        if(interrupt==="blur")win.dispatchEvent(new Event("blur"));
        else if(interrupt==="reverse")input.state.set("left","test",true);
        else send(interrupt);
      }
      const events=run.step({stitch:input.sample(run,"stitch")});
      input.state.consume();
      if(tick===48)buffered=run.strands.stitch.phase==="latched"&&run.bodies.stitch.bufferTicks>0;
      for(const event of events){
        if(event.type==="jumped"&&event.sling)slings.push(tick);
        if(event.type==="released")releases.push(tick);
      }
    }
    return {slings,releases,buffered,body:run.bodies.stitch};
  }
  const onTime=opening(49);
  ok(label+"slide after latch launches once",onTime.slings.join()==="49"&&onTime.releases.join()==="49");
  for(const tick of [48,45]){
    const early=opening(tick);
    ok(label+"held slide on tick "+tick+" spends the buffered jump at the first latch opportunity",
      early.buffered&&early.slings.join()==="49"&&early.releases.join()==="49"&&
      !early.body.bufferTicks&&JSON.stringify(early.body)===JSON.stringify(onTime.body));
  }
  for(const action of ["pointerup","pointercancel","lostpointercapture","blur","reverse","separate"]){
    const result=opening(48,action);
    ok(label+action+" cannot turn a buffered jump into a sling",
      result.buffered&&!result.slings.length&&!result.releases.length);
  }
  input.dispose();
}
finish();
