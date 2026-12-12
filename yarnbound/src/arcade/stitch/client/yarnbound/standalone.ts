import {connectCabinet,isFramed} from "../../../../../packages/cabinet-bridge/src/client";
import {mountAdventure} from "./game";
import "./style.css";
import "./home.css";
import "./map.css";
import "./wardrobe.css";
import "./flourish.css";
import "./finish.css";
import "./album.css";
import "./racing.css";
import "./tapestry.css";
import "./village.css";

async function launch(root:HTMLElement){
  const assetBase="./stitch-yarnbound/";
  if(!isFramed()||new URLSearchParams(location.search).get("cabinet")!=="1"){
    mountAdventure(root,{assetBase});
    if(!isFramed()&&!location.search&&!document.querySelector('meta[name="yarnbound-rooms"]')&&
       window.isSecureContext&&"serviceWorker" in navigator){
      void navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"})
        .catch(()=>{/* Storage restrictions still allow online play. */});
    }
    return;
  }
  const origin=document.querySelector<HTMLMetaElement>('meta[name="hall-origin"]')?.content||location.origin;
  const listener={
    addEventListener(_:string,handler:(e:MessageEvent)=>void){
      handlerRef=e=>{if(e.origin===origin)handler(e);};
      window.addEventListener("message",handlerRef);
    },
    removeEventListener(){if(handlerRef)window.removeEventListener("message",handlerRef);}
  };
  let handlerRef:((e:MessageEvent)=>void)|undefined;
  try{
    const client=await connectCabinet({targetOrigin:origin,listenOn:listener,timeoutMs:8000});
    const {gameId,seed,matchId,seats}=client.session;
    if(gameId!=="stitch_circuit"||!matchId||!Number.isFinite(seed))throw new Error("Invalid cabinet");
    // One adventure course per match. The hall closes the log on ENDED.
    let ended=false;
    const end=()=>{if(!ended){ended=true;client.ended();}};
    const seatId=seats.find(s=>s.kind==="human")?.id;
    mountAdventure(root,{assetBase,seed:String(seed),coop:false,cabinet:{
      matchId,
      ready(){client.ready();client.started();},
      event(type,data){if(!ended)client.matchEvent({type,seatId,data});},
      exit(){end();client.exit();}
    },onReport(report){
      if(ended)return;
      client.reportScore({score:report.score,meta:{course:report.course,tick:report.tick,clientReported:true}});
      end();
    }});
  }catch{
    root.textContent="The hall could not open this cabinet. Return to the hall and try again.";
  }
}
const root=document.getElementById("game");
if(root)void launch(root);

declare global {
  interface Window {
    verifyYarnboundReplay?:(matchId:string)=>Promise<{ok:boolean;frames:number;tick:number;error?:string}>;
  }
}
window.verifyYarnboundReplay=matchId=>new Promise((resolve,reject)=>{
  const worker=new Worker("./replayWorker.js",{type:"module"});
  const cleanup=()=>{clearTimeout(timer);worker.terminate();};
  const timer=setTimeout(()=>{cleanup();reject(new Error("Verification timed out"));},20000);
  worker.onmessage=e=>{cleanup();resolve(e.data);};
  worker.onerror=()=>{cleanup();reject(new Error("Replay worker unavailable"));};
  worker.postMessage({matchId});
});
