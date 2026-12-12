import type { SimEvent } from "../../sim/core/events";

const habits=["sling","toss","glide","relay","bridge","bounce"] as const;
export type Habit=typeof habits[number];
const firstMove:Record<Habit,string>={
  sling:"Slingshot! I think we left my shadow behind.",
  toss:"Partner toss! My hat is still up there.",
  glide:"Parasol open. I can hear the clouds.",
  relay:"Double swing! You read my mind.",
  bridge:"Yarn bridge! I tied the knot twice.",
  bounce:"Trampoline! That tickled my bolts."
};
const favorites:Record<Habit,string>={
  sling:"I wound the slingshot extra tight for you.",
  toss:"Another toss? I screwed my hat on this time.",
  glide:"I packed our little parasol. You do love the sky.",
  relay:"Two rings in a row. You take the first one.",
  bridge:"I brought the long spool. Let’s build a bridge.",
  bounce:"Your trampoline’s ready. Mind the ceiling!"
};
export type Memories={
  team:Record<Habit,number>;
  hops:number; swings:number; catches:number; secrets:string[];
  falls:Record<string,number>;
};
function count(n:unknown){return typeof n==="number"&&Number.isSafeInteger(n)&&n>0?Math.min(n,999999):0;}
export function readMemories(data?:Partial<Memories>|null):Memories{
  const falls:Record<string,number>={};
  for(const [key,n] of Object.entries(data?.falls??{}).slice(-96))
    if(/^yarnbound-[1-6]:\d{1,3}$/.test(key)&&count(n))falls[key]=count(n);
  const secrets=Array.isArray(data?.secrets)?data.secrets.filter(s=>typeof s==="string"&&/^yarnbound-[1-6]:(pocket|secret-exit)$/.test(s)).slice(-12):[];
  const team=Object.fromEntries(habits.map(k=>[k,count(data?.team?.[k])])) as Memories["team"];
  return {team,hops:count(data?.hops),swings:count(data?.swings),catches:count(data?.catches),falls,secrets};
}

const rescue=[
  "My elbows just made a new noise.",
  "Caught you! Now who catches my hat?",
  "See? Perfectly planned. Mostly.",
  "You fly. I handle the paperwork.",
  "One friend, freshly reeled.",
  "I think my knees are in my ears."
];
export function favorite(m:Memories){
  const top=habits.reduce((a,b)=>m.team[b]>m.team[a]?b:a);
  return m.team[top]>=3?favorites[top]:"";
}
export function recall(m:Memories,course:string){
  if(m.secrets.includes(course+":pocket"))return "Our little hideout is still here.";
  if(Object.entries(m.falls).some(([key,v])=>key.startsWith(course+":")&&v>=5))
    return "I remember the tricky part. I’ll keep the line close.";
  const together=favorite(m);
  if(together)return together;
  if(m.hops+m.swings<12)return "";
  return m.swings*3>m.hops?"I waxed the rings for you.":"I packed extra bounce. You’ll use it.";
}
export function remember(m:Memories,course:string,x:number,e:SimEvent){
  if(e.type==="circuitClosed")return e.circuitId==="b"?"We made a bridge out of a handshake!":"Two feet each. One very big switch.";
  if(e.type==="discovered"){
    const key=course+":"+e.discovery;
    if(m.secrets.includes(key))return "I left a crumb here last time.";
    m.secrets.push(key);
    return e.discovery==="pocket"?"Let’s keep this pocket just for us.":"Oh. So that’s where the ribbon went.";
  }
  if(!("body" in e)||e.body!=="stitch")return "";
  switch(e.type){
    case "duo":return ++m.team[e.move]===1?firstMove[e.move]:"";
    case "jumped":m.hops++;break;
    case "latched":if(++m.swings===1)return "Your first loop! I’m keeping that one.";break;
    case "buddyCaught":return rescue[m.catches++%rescue.length];
    case "unraveled":{
      const key=course+":"+Math.floor(x/64);
      const n=m.falls[key]=(m.falls[key]??0)+1;
      return n===5?"Five times here. Let’s take the low path.":n%2?"No rush. I’ve got all day.":"The loom missed us.";
    }
    case "spoolTaken":return ["A sunrise rolled up tight!","That one tickles.","We could knit a whole sky."][e.spool];
    case "encounterHit":return ["I felt it loosen.","One more. Nice and gentle.","Listen. It’s humming."][e.hits-1];
    case "springBounced":return "My turn to be the tall one!";
  }
  return "";
}
