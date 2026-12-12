import {emptyInput,type InputState} from "../../sim/input";
import type {StitchSim} from "../../sim/sim";
import type {BodyId} from "../../sim/types";
import type {AdventureInput} from "./input";
import {COURSES} from "../../levels/yarnbound";

type Message=
  | {type:"waiting";code:string}
  | {type:"start";seat:BodyId;index:number;seed:string;matchId:string}
  | {type:"frame";stitch:InputState;circuit:InputState;hash:number}
  | {type:"pause"|"resume"|"closed"};
export const enabled=()=>!!document.querySelector('meta[name="yarnbound-rooms"]');
export const lobby=()=>`<section class="yb-panel" role="dialog" aria-label="Pair phones">
  <div class="yb-kicker">PRIVATE DUET</div><h2>Pair phones</h2>
  <p>Choose your part. Share the link with a friend on this network. Keep both screens awake.</p>
  <select aria-label="Course" data-room-course>${COURSES.map((c,i)=>`<option value="${i}">${c.level.name}</option>`).join("")}</select>
  <button class="yb-primary" data-ui="host-stitch">Play Stitch ↗</button>
  <button class="yb-secondary" data-ui="host-circuit">Play Circuit ↗</button>
  <button class="yb-text-button" data-ui="leave">Back</button></section>`;

// Both phones use the first control layout. Only the server assigns its seat
// and interprets Yarn. The local floor check decides whether to wait for a
// swipe before transmitting a jump edge, just as in solo play.
export function roomButtons(input:AdventureInput,sim:StitchSim,seat:BodyId,previous:number) {
  const state=input.state;
  const jump=emptyInput(sim.tick+1);
  jump.axisX=Number(state.is("right"))-Number(state.is("left"));
  jump.jumpPressed=state.pressed.has("jump");
  jump.jumpHeld=state.is("jump");
  jump.crouch=state.is("down");
  input.sampleJump(sim,seat,jump);
  const drop=jump.crouch&&jump.jumpPressed;
  const mask=(has:(key:string)=>boolean)=>Number(has("left"))|Number(has("right"))<<1|Number(has("yarn"))<<3;
  // A held-bit transition is itself a press to AdventureActions. Suppress
  // that transition until we know whether this was a jump or a swipe.
  const continuing=previous>=0&&!!(previous&4);
  const held=mask(a=>state.is(a))|(jump.jumpHeld&&!drop&&(jump.jumpPressed||continuing)?4:0);
  const pressed=mask(a=>state.pressed.has(a))|(jump.jumpPressed&&!drop?4:0);
  const released=mask(a=>state.released.has(a))|(state.released.has("jump")?4:0);
  state.consume();
  if(held===previous&&!pressed&&!released&&!drop)return null;
  return {type:"input",held,pressed,released,drop,toggle:input.toggleYarn};
}

export class Duo {
  private socket:WebSocket;
  private previous=-1;
  constructor(request:{type:"create";seat:BodyId;index:number}|{type:"join";code:string},receive:(m:Message)=>void){
    const url=new URL("/yarnbound-ws",location.href);
    url.protocol=location.protocol==="https:"?"wss:":"ws:";
    this.socket=new WebSocket(url);
    this.socket.onopen=()=>this.send(request);
    this.socket.onclose=()=>receive({type:"closed"});
    this.socket.onmessage=event=>{
      const message=JSON.parse(event.data);
      if(message.type==="error"||message.type==="end")receive({type:"closed"});
      else {if(message.type==="resume")this.previous=-1;receive(message);}
    };
  }
  controls(input:AdventureInput,sim:StitchSim,seat:BodyId){
    const packet=roomButtons(input,sim,seat,this.previous);
    if(packet){
      this.send(packet);
      this.previous=packet.held;
    }
  }
  send(m:unknown){
    if(this.socket.readyState===WebSocket.OPEN)this.socket.send(JSON.stringify(m));
  }
  close(){this.socket.onclose=null;this.socket.onmessage=null;this.socket.close();}
}
