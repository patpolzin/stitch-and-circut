import type { StitchSim } from '../../sim/sim';
import { bodyBox, hurtbox } from '../../sim/actor/knitbit';
import { jumpEnvelope } from '../../sim/world/authoring';
import type { AABB } from '../../sim/core/math';
let cached:ReturnType<typeof jumpEnvelope>|undefined,config:unknown;
export function drawAuthoring(c:CanvasRenderingContext2D,sim:StitchSim,frame:AABB){
 if(config!==sim.movement){config=sim.movement;cached=jumpEnvelope(sim.movement);}
 c.save();c.lineWidth=.7;c.font='6px monospace';c.textAlign='left';
 const rect=(b:AABB,color:string)=>{c.strokeStyle=color;c.strokeRect(b.x,b.y,b.w,b.h);};
 for(const id of sim.present){rect(bodyBox(sim.bodies[id]),'#67ffe0');rect(hurtbox(sim.bodies[id]),'#ffaf86');}
 for(const z of sim.cfg.level.cameraZones??[]){rect(z.area,'#a1caff');c.fillStyle='#a1caff';c.fillText(z.id,z.area.x,z.area.y-3);}
 for(const z of sim.snapshot().cycles)rect(z.area,'#ff997d');
 const k=sim.bodies.stitch;c.strokeStyle='#fded8b';c.setLineDash([2,2]);c.beginPath();
 cached!.points.forEach((p,i)=>{const x=k.pos.x+7+p.x*k.facing,y=k.pos.y+18+p.y;if(i)c.lineTo(x,y);else c.moveTo(x,y);});c.stroke();c.setLineDash([]);
 c.fillStyle='#142b36e8';c.fillRect(frame.x+6,frame.y+6,226,24);c.fillStyle='#fff3d0';
 c.fillText(`AUTHOR · body / hurtbox / full running jump`,frame.x+10,frame.y+15);
 c.fillText(`range ${cached!.range.toFixed(0)}px · apex ${cached!.apex.toFixed(0)}px · tick ${sim.tick}`,frame.x+10,frame.y+24);c.restore();
}
