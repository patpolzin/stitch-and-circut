import {finish,ok} from "./harness";
import {readMemories,recall,remember} from "../client/yarnbound/memories";
const m=readMemories(),id="yarnbound-1";
for(let i=0;i<12;i++)remember(m,id,32,{type:"latched",body:"stitch",to:"pin"});
ok("favourite move",recall(m,id).includes("rings"));
for(let i=0;i<5;i++){
 const line=remember(m,id,500,{type:"unraveled",body:"stitch",threadsLeft:1});
 ok("recognises this stretch on fifth fall",line.includes("Five")===(i===4));
}
remember(m,id,555,{type:"discovered",body:"circuit",discovery:"pocket",at:{x:1,y:1}});
ok("remember a shared secret after reload",recall(readMemories(JSON.parse(JSON.stringify(m))),id).includes("hideout"));
ok("reject invalid memory",!readMemories({swings:-1,falls:{bad:1}}).swings);
finish();
