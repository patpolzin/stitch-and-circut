import type { MovementConfig } from '../core/config';
import { makeKnitBit } from '../actor/knitbit';
import { stepMovement } from '../actor/movement';
import { emptyInput } from '../input';
import { parseLevel, type LevelDef } from './level';
import { Tile, Tilemap } from './tiles';
import { platformAt } from './mechanisms';
import { overlaps } from '../core/math';
export type Finding={severity:'error'|'warning';code:string;message:string;x?:number};
/** Measured with the actual discrete controller, including variable gravity. */
export function jumpEnvelope(mc:MovementConfig){
 const map=new Tilemap(Array.from({length:30},()=>Array(100).fill(Tile.Empty))),k=makeKnitBit('stitch',{x:120,y:240});
 k.grounded=true;k.vel.x=mc.runMax;const start={...k.pos},points=[{x:0,y:0}];
 for(let t=0;t<180;t++){
  stepMovement(k,{...emptyInput(t),axisX:1,jumpPressed:t===0,jumpHeld:true},mc,map,{swinging:false,wallJump:false,preserveMomentum:true});
  points.push({x:k.pos.x-start.x,y:k.pos.y-start.y});if(t>1&&k.pos.y>=start.y)break;
 }
 return {points,range:points.at(-1)!.x,apex:-Math.min(...points.map(p=>p.y)),flightTicks:points.length-1};
}
export function auditLevel(def:LevelDef,mc:MovementConfig){
 const {map,looms,crabs,moths,terminals}=parseLevel(def),findings:Finding[]=[],jump=jumpEnvelope(mc);
 const add=(severity:Finding['severity'],code:string,message:string,x?:number)=>findings.push({severity,code,message,x});
 const ids=new Set<string>();
 for(const feature of [...def.platforms??[],...def.cycles??[],...def.cameraZones??[],...def.bridges??[],...def.discoveries??[]]){
  if(ids.has(feature.id))add('error','duplicate-id',`Repeated mechanism ID: ${feature.id}`);ids.add(feature.id);
 }
 for(const b of def.bridges??[]){
  if(![b.x,b.y,b.width].every(Number.isFinite)||b.width<32||b.x<0||b.x+b.width>map.widthPx||b.y<32||b.y>=map.heightPx)
   add('error','bridge-shape',`${b.id}: invalid woven landing`,b.x);
  if(terminals.filter(t=>t.circuitId===b.circuit).length!==2)add('error','bridge-pair',`${b.id}: needs two matching pads`,b.x);
  if(map.touches({x:b.x,y:b.y-19,w:b.width,h:18},Tile.Solid))add('error','bridge-clearance',`${b.id}: blocks its riders`,b.x);
 }
 for(const d of def.discoveries??[]){
  const a=d.area;
  if(![a.x,a.y,a.w,a.h,d.clue.x,d.clue.y].every(Number.isFinite)||a.w<=0||a.h<=0||a.x<0||a.y<0||a.x+a.w>map.widthPx||a.y+a.h>map.heightPx)
   add('error','secret-bounds',`${d.id}: secret or clue leaves the course`,a.x);
  if(d.clue.x<0||d.clue.x>map.widthPx||d.clue.y<0||d.clue.y>map.heightPx)add('error','secret-clue',`${d.id}: clue is outside the course`,a.x);
  if(d.kind==='exit'&&!(def.discoveries??[]).some(room=>room.id===d.requires&&room.kind==='room'))add('error','secret-exit',`${d.id}: exit needs an authored room`,a.x);
  if(!map.floor({x:a.x+4,y:a.y+a.h-18,w:14,h:18},a.y+a.h,0,20))add('error','secret-footing',`${d.id}: reward needs a reachable landing`,a.x);
 }
 if(def.practice&&(def.encounter||crabs.length||moths.length||(def.cycles??[]).some(c=>c.kind!=="wind")||def.grid.some(r=>/[\^~]/.test(r))))add('error','unsafe-practice','Practice must have no damaging obstacles');
 for(const x of def.sentries??[])if(!Number.isFinite(x)||!crabs.some(c=>c.pos.x===x))add('error','sentry-role','Sentry role needs a matching scissor bug',x);
 if(def.encounter){
  const e=def.encounter,a=e.sweep;
  if(![e.pos.x,e.pos.y,a.x,a.y,a.w,a.h,...e.pads.flatMap(p=>[p.x,p.y])].every(Number.isFinite)||a.w<=0||a.h<=0||a.x<0||a.x+a.w>map.widthPx||a.y<0||a.y+a.h>map.heightPx||e.pos.x<22||e.pos.x+22>map.widthPx||e.pos.y<45||e.pos.y>map.heightPx)
   add('error','encounter-bounds','Encounter must fit inside the playable world');
  for(const p of e.pads){
   const body={x:p.x-7,y:p.y-9,w:14,h:18};
   if(!map.floor(body,body.y+body.h,0,4)||map.touches(body,Tile.Solid)||p.x<7||p.x+7>map.widthPx||overlaps(body,a))add('error','encounter-handle','Each tension handle needs safe, clear footing outside the sweep',p.x);
  }
  if(Math.hypot(e.pads[0].x-e.pads[1].x,e.pads[0].y-e.pads[1].y)<40)add('error','encounter-pair','Two partners need distinct tension handles');
  if(e.pads.some(p=>Math.abs(p.x-e.pos.x)-22>jump.range-14))add('error','encounter-jump','The opened shell must be reachable from both handles with a body-width margin');
 }
 for(const p of def.platforms??[]){
  if(!Number.isInteger(p.period)||p.period<120||p.period>3600||p.width<32||!Number.isFinite(p.width)||[p.from.x,p.from.y,p.to.x,p.to.y].some(n=>!Number.isFinite(n))){add('error','platform-shape',`${p.id}: invalid path, period or landing width`);continue;}
  if((p.dwell??24)<18)add('warning','boarding-time',`${p.id}: less than 300 ms endpoint dwell`,p.from.x);
  let collision=false,outside=false,maxSpeed=0;
  for(let t=0;t<p.period;t++){
   const at=platformAt(p,t);maxSpeed=Math.max(maxSpeed,Math.hypot(at.vx,at.vy));
   const rider={x:at.x+2,y:at.y-19,w:at.w-4,h:18};
   collision ||= map.touches(rider,Tile.Solid);
   outside ||= at.x<0||at.x+at.w>map.widthPx||at.y<20||at.y>=map.heightPx;
  }
  if(outside)add('error','platform-bounds',`${p.id}: path leaves playable bounds`,p.from.x);
  if(collision)add('error','rider-clearance',`${p.id}: rider path intersects solid terrain`,p.from.x);
  if(maxSpeed>mc.runMax)add('warning','platform-speed',`${p.id}: platform outpaces running`,p.from.x);
 }
 for(const c of def.cycles??[]){
  const a=c.area,safe=c.period-c.warning-c.active;
  if([c.period,c.warning,c.active,a.x,a.y,a.w,a.h].some(n=>!Number.isFinite(n))||a.w<=0||a.h<=0||c.active<=0||safe<=0||c.warning<30)add('error','cycle-timing',`${c.id}: needs a safe phase and at least 500 ms warning`,a.x);
  if(c.kind!=='wind'&&safe<(a.w+32)/mc.runMax*60+18)add('error','crossing-window',`${c.id}: safe phase is too short to cross`,a.x);
  if((crabs.concat(moths)).some(e=>overlaps(a,{x:e.pos.x-24,y:e.pos.y-18,w:48,h:36})))add('warning','hazard-stack',`${c.id}: enemy overlaps the timing lesson`,a.x);
  for(const other of def.cycles??[])if(other.id>c.id&&other.kind!=='wind'&&c.kind!=='wind'&&overlaps(a,other.area))add('warning','hazard-stack',`${c.id} overlaps ${other.id}`,a.x);
 }
 for(const loom of looms){
  const b={x:loom.pos.x-7,y:loom.pos.y-9,w:14,h:18};
  if(!map.floor(b,b.y+b.h,0,20))add('error','checkpoint-footing',`Loom ${loom.id} has no nearby floor`,loom.pos.x);
  if((def.cycles??[]).some(c=>c.kind!=='wind'&&overlaps(b,c.area)))add('error','checkpoint-hazard',`Loom ${loom.id} overlaps a cycle`,loom.pos.x);
 }
 // Ground-route gaps: report landing width and conservative running-jump margin.
 const ground=def.grid.findIndex((row,y)=>y>0&&[...row].filter(c=>'#<>'.includes(c)).length>row.length*.65);
 const gaps:{x:number;width:number;margin:number;landing:number}[]=[];
 if(ground>=0)for(let x=1;x<map.cols-1;x++){
  if(map.at(x,ground)!==Tile.Empty)continue;const start=x;
  while(x<map.cols&&map.at(x,ground)===Tile.Empty)x++;
  let landing=0;while(x+landing<map.cols&&[Tile.Solid,Tile.BeltL,Tile.BeltR,Tile.SlopeUp,Tile.SlopeDown].includes(map.at(x+landing,ground)))landing++;
  const width=(x-start)*16,margin=jump.range-width-28;gaps.push({x:start*16,width,margin,landing:landing*16});
  if(margin<0)add('error','jump-envelope',`Ground gap ${start}: exceeds ordinary jump range with a body-width margin`,start*16);
  if(landing*16<32)add('warning','landing-margin',`Ground gap ${start}: less than two tiles of landing room`,start*16);
 }
 for(const z of def.cameraZones??[]){
  if([z.area.x,z.area.y,z.area.w,z.area.h,z.focus.x,z.focus.y].some(n=>!Number.isFinite(n))||z.area.w<=0||z.area.h<=0)add('error','camera-zone',`${z.id}: invalid camera geometry`);
  if(z.area.w>256)add('warning','phone-coverage',`${z.id}: larger than a minimum phone frame; primary-player framing takes precedence`,z.area.x);
 }
 const pressure=(def.cycles??[]).filter(c=>c.kind!=='wind').length+crabs.length+moths.length;
 return {id:def.id,jump:{range:jump.range,apex:jump.apex,flightTicks:jump.flightTicks},gaps,pressurePerScreen:Math.round(pressure/(map.widthPx/320)*100)/100,findings};
}
