import {ok,finish,emptyInput,StitchSim} from "./harness";
import {COURSES,ADVENTURE_MOVEMENT,ADVENTURE_SLIDERS} from "../levels/yarnbound";
import {verifyReplay} from "../client/yarnbound/replayWorker";
import {ROUTE_REVISION} from "../client/yarnbound/progress";
import {variant} from "../client/yarnbound/runs";

const matchId="worker-check",seed="test-press";
const level=variant(COURSES[1],seed,"daily").level;
const sim=new StitchSim({level,seed,aiPartner:true,movement:ADVENTURE_MOVEMENT,sliders:ADVENTURE_SLIDERS,startThreads:1,checkpointRetries:false});
const header={revision:ROUTE_REVISION,gameId:"stitch_circuit",seed,course:level.id,coop:false,settings:{runKind:"daily",challenge:true}};
const frames=Array.from({length:24},(_,i)=>{
  const stitch={...emptyInput(i+1),axisX:1},circuit=emptyInput(i+1);
  const events=sim.step({stitch,circuit});
  return {stitch,circuit,events,hash:sim.hash()};
});
const entries=[
  {matchId,seq:0,type:"arcade.match.started",data:header},
  {matchId,seq:1,type:"arcade.match.frames",data:{tick:24,frames}},
  {matchId,seq:2,type:"arcade.match.ended",data:{tick:24,reason:"title"}},
];
ok("daily worker reconstructs seeded variant from recorded settings",verifyReplay(matchId,entries).ok);
ok("reopening same match ID starts a separate recording",verifyReplay(matchId,[...entries,...entries]).frames===24);
ok("worker rejects an unterminated log",!verifyReplay(matchId,entries.slice(0,2)).ok);
ok("worker rejects a missing batch",!verifyReplay(matchId,[entries[0],entries[2]]).ok);
frames[7].hash++;
const result=verifyReplay(matchId,entries);
ok("first mismatch reports exact tick and observed hash",!result.ok&&result.tick===8&&result.frames===7&&result.actual===frames[7].hash-1);
frames[2].events.push({type:"failed"});
ok("event divergence before a hash mismatch is reported first",verifyReplay(matchId,entries).tick===3);
finish();
