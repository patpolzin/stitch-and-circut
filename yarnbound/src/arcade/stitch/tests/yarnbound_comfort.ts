import {ok,finish,StitchSim} from "./harness";
import {isDeepStrictEqual} from "node:util";
import {COURSES,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS} from "../levels/yarnbound";
import {ACTIONS,defaultComfort,defaultTouch,parseComfort,rebind,touchRect} from "../client/yarnbound/comfort";
import {AdventureInput,AdventureActions} from "../client/yarnbound/input";
import {parseProgress,mergeRun,ROUTE_REVISION} from "../client/yarnbound/progress";
import {parseResume} from "../client/yarnbound/resume";
import {AdventureHaptics,eventCue,yarnStatus} from "../client/yarnbound/feedback";

const make=()=>new StitchSim({level:COURSES[0].level,movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS,seed:"comfort",checkpointRetries:true,startThreads:5});
const c=defaultComfort();
ok("rebinding a key swaps the conflicting action",rebind(c.bindings,0,"keys","jump","KeyX")&&c.bindings[0].keys.yarn==="Space"&&c.bindings[0].keys.jump==="KeyX");
ok("keyboard conflicts swap across both players",rebind(c.bindings,1,"keys","jump","KeyX")&&c.bindings[0].keys.jump==="KeyI"&&c.bindings[1].keys.jump==="KeyX");
ok("reserved Escape cannot displace a gameplay binding",!rebind(c.bindings,0,"keys","pause","KeyC")&&c.bindings[0].keys.tow==="KeyC");
ok("unsupported keys and out-of-range pad buttons are rejected",!rebind(c.bindings,0,"keys","jump","<script>")&&!rebind(c.bindings,0,"pad","jump",99));
rebind(c.bindings,1,"pad","jump",2);
ok("controller rebinding only affects the selected player",c.bindings[1].pad.jump===2&&c.bindings[1].pad.yarn===0&&c.bindings[0].pad.jump===0);
c.touch.portrait=defaultTouch(false);c.touch.landscape=defaultTouch(true);c.touch.portrait.jump.size=80;c.effectsVolume=.25;c.ambienceVolume=0;
const loaded=parseComfort(JSON.parse(JSON.stringify(c)));
ok("custom controls and separate audio levels survive reload",isDeepStrictEqual(loaded,c));
const bad=parseComfort({bindings:[{keys:{jump:"KeyX"}}],touch:{portrait:{jump:{x:Infinity}}},effectsVolume:-5,haptics:"yes"});
ok("corrupt maps fall back atomically without losing pause",bad.bindings[0].keys.pause==="Escape"&&bad.bindings[0].keys.jump==="Space"&&!bad.touch.portrait&&bad.effectsVolume===0&&!bad.haptics);
const old=parseProgress(JSON.stringify({preferences:{sound:false,leftHanded:true},courses:{}}));
ok("old preference saves migrate without discarding choices",!old.preferences.sound&&old.preferences.leftHanded&&old.preferences.comfort.captions);
const corrupt=structuredClone(c);corrupt.bindings[0].keys.jump=corrupt.bindings[0].keys.yarn;
ok("duplicate saved keyboard mappings cannot strand an action",parseComfort(corrupt).bindings[0].keys.jump==="Space");

for(const width of [292,347,816]){
  const rects=Object.values(defaultTouch(false)).map(b=>touchRect(b,width,132));
  ok(`default editable controls have distinct targets at ${width}px`,!rects.some((a,i)=>rects.some((b,j)=>j>i&&Math.abs(a.x-b.x)<(a.size+b.size)/2&&Math.abs(a.y-b.y)<(a.size+b.size)/2)));
  const r=touchRect({x:100,y:0,size:96,opacity:1},width,132);
  ok(`rotation clamps a large button inside ${width}px safe well`,r.x+r.size/2<=width-4&&r.y-r.size/2>=4&&r.size>=44);
}

const sim=make();for(let i=0;i<12;i++)sim.step({});
const button=sim.level.buttons[0],spool=sim.cfg.level.spools![0],loom=sim.level.looms[0];
for(const target of [button.pos,spool,loom.pos]){sim.bodies.stitch.pos={x:target.x-7,y:target.y-9};sim.bodies.stitch.vel={x:0,y:0};sim.step({});}
const saved=sim.checkpointSave()!;
ok("resume capture includes earned loot and the reached safe loom",saved.buttons.length>0&&saved.spools.includes(0)&&saved.checkpoint===0);
const resumed=make();ok("a fresh simulation accepts its validated checkpoint",resumed.restoreCheckpoint(JSON.parse(JSON.stringify(saved))));
const snap=resumed.snapshot();
ok("resume preserves play time, thread count and collected objects",resumed.tick===sim.tick&&snap.buttons===sim.snapshot().buttons&&snap.threads===sim.snapshot().threads&&snap.spoolsTaken.includes(0));
ok("resume restores both partners together with fresh yarn",resumed.present.every(id=>resumed.bodies[id].life==="alive"&&Math.abs(resumed.bodies[id].pos.x-loom.pos.x)<32&&resumed.strands[id].phase==="idle")&&!resumed.buddy.connected);
ok("live simulation cannot be overwritten by a saved checkpoint",!resumed.restoreCheckpoint(saved));
const liveBefore=JSON.stringify(sim.snapshot());saved.spools.length=0;saved.stats.deaths=99;
ok("editing an exported save never mutates the running game",JSON.stringify(sim.snapshot())===liveBefore);
const valid=sim.checkpointSave()!;
for(const [name,patch] of Object.entries({"wrong course":{level:"missing"},"invalid button":{buttons:[-1]},"finish loom":{checkpoint:sim.level.looms.length-1},"invalid time":{tick:NaN},"exhausted Challenge":{threads:0},"unknown circuit":{circuits:["fake"]}})){
  const fresh=make(),hash=fresh.hash();
  ok(`reject ${name} before changing live state`,!fresh.restoreCheckpoint({...valid,...patch})&&fresh.hash()===hash);
}
const envelope={revision:ROUTE_REVISION,course:0,seed:"comfort",coop:false,challenge:false,checkpoint:valid};
ok("resume envelope roundtrips and rejects stale routes",!!parseResume(JSON.stringify(envelope))&&!parseResume(JSON.stringify({...envelope,revision:0}))&&!parseResume("{"));
const record=mergeRun(undefined,{time:25000,retries:1,spoolIds:[0],par:22});
const continued=mergeRun(record,{time:1000,retries:0,spoolIds:[1,2],par:22,eligible:false,trail:[[0,0,0],[6,1,1]]});
ok("resumed exploration banks treasures without replacing a speed record",continued.spools===3&&continued.time===25000&&!continued.swift&&!continued.trail);
const onlyResume=mergeRun(undefined,{time:1000,retries:0,spoolIds:[0],par:22,eligible:false});
const nextFresh=mergeRun(onlyResume,{time:19000,retries:0,spoolIds:[1],par:22});
ok("first resumed finish leaves a later fresh run eligible for a real best",onlyResume.timeEligible===false&&!onlyResume.swift&&nextFresh.time===19000&&nextFresh.swift===true);

const actions=new AdventureActions();actions.togglePull=true;actions.state.set("tow","finger",true);actions.sample(make(),"stitch");
ok("reading the pull HUD never toggles or consumes the input",actions.pullRequested("stitch")&&actions.pullRequested("stitch")&&actions.state.pressed.has("tow"));
const pulses:(number|number[])[]=[];const h=new AdventureHaptics(p=>{pulses.push(p);return true;});
h.play([12],0,false);h.play([12],0,true);h.play([30],50,true);h.play([12,40,25],200,true);h.stop();
ok("haptics are opt-in, rate limited and canceled when paused",pulses.length===3&&JSON.stringify(pulses[1])==="[12,40,25]"&&pulses[2]===0);
ok("sound-off players receive distinct latch, rescue and snap cues",new Set([eventCue({type:"latched",body:"stitch",to:"pin"})?.text,eventCue({type:"buddyCaught",body:"circuit",by:"stitch"})?.text,eventCue({type:"popped",body:"stitch",reason:"water",at:{x:0,y:0}})?.text]).size===3);
const status=make();status.strands.stitch.tension=.9;
ok("strain has a non-color warning",yarnStatus(status,false,false).symbol==="!"&&yarnStatus(status,false,false).urgent);
status.strands.stitch.tension=0;status.bodies.circuit.pos.x=status.bodies.stitch.pos.x+500;
ok("blocked and out-of-reach pulling have readable feedback",yarnStatus(status,true,false).text.includes("Too far"));

// Exercise the actual gamepad adapter with custom mappings and disconnection.
Object.defineProperty(globalThis,"window",{value:new EventTarget(),configurable:true});
let connected=true;const pressed=new Set([2]);
Object.defineProperty(globalThis,"navigator",{value:{getGamepads:()=>connected?[{axes:[0],buttons:Array.from({length:17},(_,i)=>({pressed:pressed.has(i)}))}]:[]},configurable:true});
const root=Object.assign(new EventTarget(),{querySelectorAll:()=>[]}) as unknown as HTMLElement;
const adapter=new AdventureInput(root,()=>{},()=>{});adapter.enabled=true;
rebind(adapter.bindings,0,"pad","jump",2);adapter.gamepads(false);
ok("custom controller binding reaches the real jump input",adapter.sample(make(),"stitch").jumpPressed&&!adapter.state.is("yarn"));
connected=false;adapter.gamepads(false);
ok("unplugged controllers release all held actions",ACTIONS.every(a=>!adapter.state.is(a)));adapter.dispose();
finish();
