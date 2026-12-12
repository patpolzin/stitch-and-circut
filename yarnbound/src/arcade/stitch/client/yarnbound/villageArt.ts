import {makeKnitBit} from "../../sim/actor/knitbit";
import {drawRobot} from "./knitbit";
import {appearance} from "./wardrobe";
import type {Progress} from "./progress";
import {portrait} from "./patches";

const ink="#41383c",cream="#fff3cf";
export const fabric=["#cf5266","#157872","#e69927","#74569e"];
const orchard=["#ffca4c","#e86e77","#fff4e0","#a79be8"];
const seasons=[
  ["#656699","#efbec0","#b3c3d4","#87a8bb","#d6eced","#f2f5ed","#2c6b68"],
  ["#7bc7ca","#f8eabf","#87b4a5","#579988","#b6d892","#80b881","#d97a88"],
  ["#50bcc9","#fff3b2","#75ac9a","#3f8e76","#bed778","#7fb268","#46925d"],
  ["#b2727d","#ffdc9d","#e99b59","#aa624d","#eeba70","#bb8047","#b85d38"]
];
const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join("");
const dot=(x:number,y:number,r:number,fill:string)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const star=(x:number,y:number,r:number,color=cream)=>`<path transform="translate(${x} ${y}) scale(${r})" d="M0-1Q.1-.2 .95 0Q.1.2 0 1Q-.1.2-.95 0Q-.1-.2 0-1" fill="${color}"/>`;
const button=(x:number,y:number,r:number,color:string)=>`<g transform="translate(${x} ${y}) scale(${r/10})">
  ${dot(0,1,10,ink)}${dot(0,0,9.5,color)}<circle r="7.7" stroke="#653a3252" stroke-width="1.2" fill="none"/>
  ${[-2.25,2.25].map(x=>dot(x,-2.25,1.42,ink)+dot(x,2.25,1.42,ink)).join("")}
  <path d="M-2-2L2 2M2-2L-2 2" stroke="#fff2cc" stroke-width="1.5"/></g>`;
function emblem(i:number){
  if(i===0)return button(0,0,8,"#ffcf60");
  if(i===1)return '<path d="M0-10L3-3L10-2L5 3L6 9L0 6L-6 9L-5 3L-10-2L-3-3Z" fill="#ffcf52"/>';
  if(i===2)return '<path d="M0 8 Q-14-2-7-7 Q-3-10 0-5Q3-10 7-7Q14-2 0 8" fill="#f48887"/>';
  return '<path d="M-8 4Q-6 2-5-3Q0-13 5-3Q6 2 8 4Z" fill="#ffd45c"/>'+dot(0,6,2,"#f2993a");
}

function cottage(x:number,y:number,scale:number,dye:string,paint:string,mark:number,repaired:boolean,snow:boolean){
  const roof=repaired?dye:"#99827a";
  return `<g transform="translate(${x} ${y}) scale(${scale})" stroke-linejoin="round">
    <ellipse rx="49" ry="6" cy="1" fill="#392a3d40"/>
    <path d="M-34-37H34V0H-34Z" fill="${repaired?cream:"#d5baa2"}" stroke="#6a4845" stroke-width="2.3"/>
    <path d="M-31-32H31M-31-26H31M-31-20H31M-31-14H31M-31-8H31" stroke="#9f734534" stroke-width="2"/>
    <path d="M19-34V-63H29V-34" fill="#a35845" stroke="#634441" stroke-width="2"/><rect x="16" y="-65" width="16" height="5" rx="2" fill="#e78a65"/>
    <path d="M-44-33Q-34-55 0-70Q34-55 44-33Q39-25 31-31Q22-24 14-30Q7-24 0-30Q-7-24-14-30Q-22-24-31-31Q-39-25-44-33Z" fill="${roof}" stroke="#5c3743" stroke-width="2.6"/>
    <path d="M-36-36Q-25-54 0-64Q25-54 36-36" fill="none" stroke="#ffe8bb" stroke-dasharray="3 3" stroke-width="1.4"/>
    ${snow?'<path d="M-39-42Q0-75 39-42Q10-77 0-72Q-17-66-39-42" fill="#fff9e8"/>':""}
    ${dot(0,-46,11,ink)}<g transform="translate(0 -46)">${emblem(mark)}</g>
    <path d="M-9 0V-13A9 9 0 0 1 9-13V0Z" fill="${repaired?paint:"#997051"}" stroke="#66443a" stroke-width="2"/>
    ${dot(5,-9,1.9,"#ffcd5c")}
    ${[-21,21].map(a=>`<g transform="translate(${a} -16)">${dot(0,0,8,"#744836")}
      ${dot(0,0,6.4,repaired?"#ffcb4a":"#a18d85")}
      <path d="M-7 0H7M0-7V7" stroke="#815340" stroke-width="1.6"/>
      ${repaired?'<path d="M-8 8H8" stroke="#31967a" stroke-width="3"/>':""}</g>`).join("")}
    ${repaired?"":'<path d="M-21-58L-8-42L-17-32L-10-16L-19-4M-13-47L-20-41M-18-37L-10-30M-14-21L-8-24" stroke="#594044" fill="none" stroke-width="2.6"/><path d="M-19-5Q-35-6-39 7T-53 11" stroke="#bb294e" stroke-width="3" fill="none"/>'}
  </g>`;
}

function blossom(i:number) {
  const petals=i===0?5:i===1?4:i===2?8:6;
  return `<g>${repeat(petals,j=>`<g transform="rotate(${j*360/petals})"><ellipse cx="0" cy="-7" rx="${i===1?6.2:4.5}" ry="${i===0?8:6.2}" fill="${orchard[i]}" stroke="#80415277" stroke-width="1.1"/></g>`)}
    ${button(0,0,6,i===0?"#e6814c":"#ffc74a")}</g>`;
}
export const flowerIcon=(n:number)=>`<svg aria-hidden="true" viewBox="-16 -16 32 32">${blossom(n-2)}</svg>`;

function planter(x:number,n:number) {
  return `<g transform="translate(${x} 189)">
    <ellipse rx="16" ry="3" cy="7" fill="#56312e44"/>
    <path d="M-12-7L-9 6Q0 10 9 6L12-7" fill="#d87752" stroke="#6a4840" stroke-width="1.5"/>
    <path d="M-8 1H8" fill="none" stroke="#fff2cf" stroke-width="1.5" stroke-dasharray="2 1.5"/>
    <rect x="-14" y="-10" width="28" height="6" rx="3" fill="#efaa6e" stroke="#6a4840" stroke-width="1.6"/>
    <ellipse rx="11" ry="2" cy="-9" fill="#775546"/>
    ${n?`<path d="M0-8V-24M0-14Q-2-22-11-19Q-7-12 0-14M0-14Q2-22 11-19Q7-12 0-14" fill="#6cb26c" stroke="#28634f" stroke-width="1.6"/>
      ${n>1?`<g transform="translate(0 -27)">${blossom(n-2)}</g>`:""}`:""}</g>`;
}

export function hamlet(p:Progress,season:number) {
  const v=p.village;
  const [sky,haze,hill,shadow,bank,lawn,leaf]=seasons[season];
  const snow=season===0;
  const flags=repeat(9,i=>{
    const x=20+40*i,y=3+12*(1-((x-180)/180)**2);
    const lit=v.pennants.includes(i);
    return `<g transform="translate(${x} ${y}) rotate(${(4-i)*2})">
      <path d="M-8 0H8L0 14Z" fill="${lit?fabric[i%4]:"#fff2d780"}" stroke="#714741" stroke-width=".9"/>
      ${lit?star(0,5,3):""}</g>`;
  });
  return `<svg class="sc-view" viewBox="0 0 360 208" aria-hidden="true" stroke-linecap="round">
    <defs>
      <linearGradient id="sc-sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${haze}"/></linearGradient>
      <pattern id="sc-knit" width="8" height="7" patternUnits="userSpaceOnUse"><path d="M1 0Q1 3 4 5Q7 3 7 0" stroke="#5329351c" stroke-width="1.2" fill="none"/></pattern>
    </defs>
    <rect width="360" height="120" fill="url(#sc-sky)"/>
    ${dot(97,41,20,"#fff0af4d")}${dot(97,41,15,"#fff1cd")}
    <path d="M-4 50Q6 41 13 42A19 19 0 0 1 47 43Q63 41 64 50M116 57Q121 50 130 49A17 17 0 0 1 162 48Q176 45 180 57M293 40Q299 32 304 33A13 13 0 0 1 330 32Q343 30 346 40" fill="#fff6e1aa"/>
    <path d="M-5 100Q60 8 142 93Q198-5 255 83Q308 53 360 70V172H-5Z" fill="${hill}"/>
    <path d="M-5 79Q47 41 128 91Q190 65 238 89T363 70V170H-5Z" fill="${shadow}"/>
    <path d="M-5 74Q71 120 187 88Q284 49 362 81V211H-5Z" fill="${bank}"/>
    <path d="M-5 81Q71 127 187 95Q284 56 362 88" fill="none" stroke="#fff2bdae" stroke-width="2" stroke-dasharray="4 4"/>
    ${[5,70,98,117,221,288,350].map((x,i)=>`<g transform="translate(${x} ${80+i%3*13})">
      <path d="M0-22V14" stroke="#725243" stroke-width="5"/>
      <path d="M0-41Q-40 8 0-1Q40 8 0-41Z" fill="${leaf}" stroke="#22473980" stroke-width="1.8"/>
      <path d="M0-28V-5M-5-16L0-12L5-16" fill="none" stroke="#ffe9c178" stroke-width="1.4"/>
      ${snow?'<path d="M-11-25L0-43L11-25Q6-23 0-28Q-5-23-11-25" fill="#fffbf0"/>':""}</g>`).join("")}
    ${cottage(256,85,.66,fabric[3],fabric[2],3,v.homes.includes(2),snow)}
    <path d="M-5 123Q115 79 220 114Q301 137 363 99V214H-5Z" fill="${lawn}"/>
    <path d="M-5 123Q115 79 220 114Q301 137 363 99V214H-5Z" fill="url(#sc-knit)"/>
    <path d="M246 86C334 110 239 146 282 172M57 129C95 118 140 155 164 144M297 134Q255 174 171 142M183 133Q137 149 204 219" fill="none" stroke="#edc48e" stroke-width="16"/>
    <path d="M246 86C334 110 239 146 282 172M57 129C95 118 140 155 164 144M297 134Q255 174 171 142M183 133Q137 149 204 219" fill="none" stroke="#fff6cc" stroke-width="2.5" stroke-dasharray="4 6"/>
    ${cottage(48,128,.83,fabric[0],fabric[1],0,v.homes.includes(0),snow)}
    ${cottage(315,132,.82,fabric[1],fabric[0],1,v.homes.includes(1),snow)}
    ${cottage(179,139,1.22,fabric[v.roof],fabric[v.door],v.ornament,true,snow)}
    <path d="M-2 1Q180 31 362 1" stroke="#714741" stroke-width="1.7" fill="none"/>${flags}
    ${repeat(4,i=>v.seasons.includes(i)?`<g transform="translate(${90+i*60} 26)"><path d="M0-12V0" stroke="#69483e" stroke-width="1.4"/>${dot(0,3,11,"#ffffbf70")}${dot(0,3,7,orchard[i])}${star(0,3,4)}</g>`:"")}
    ${repeat(19,i=>`<g class="sc-mote" style="animation-delay:-${i%4}s">${snow?dot((i*143+29)%360,25+(i*17)%68,i%2+1,"#fff9e6ce"):star((i*143+29)%360,25+(i*17)%68,i%3+1)}</g>`)}
    ${repeat(8,i=>`<g transform="translate(${i>3?318+12*(i-4):5+12*i} ${155+i*11%39}) scale(.65)">${blossom(i%4)}</g>`)}
    ${v.beds.map((n,i)=>planter(135+45*i,n)).join("")}
    </svg>`;
}

/** Both friends wear the same paint, hat and scarf as on the courses. */
export function welcome(canvas:HTMLCanvasElement,p:Progress,cheer:boolean) {
  const c=canvas.getContext("2d");
  if(!c)return;
  c.setTransform(2,0,0,2,0,0);
  const gear=appearance(p.wardrobe);
  for(const id of ["stitch","circuit"] as const){
    const k=makeKnitBit(id,{x:id==="stitch"?79:279,y:184});
    k.grounded=true;k.facing=id==="stitch"?1:-1;
    drawRobot(c,k,id==="stitch"?6:19,0,1.84,null,false,cheer?"happy":"curious",0,null,gear);
  }
}

export function guest(i:number) {
  if(i<3)return portrait(i);
  const hat=[
    '<path d="M13 33Q18 9 62 6Q53 36 13 33" fill="#579661"/><path d="M18 30L53 13" stroke="#f7edbc" stroke-width="2"/>',
    `<path d="M18 31Q35-10 61 31" fill="#5b5d9b"/>${star(40,19,9)}`,
    repeat(5,j=>dot(19+j*10,26-(j%2)*9,10,"#78496a")+dot(21+j*10,22-(j%2)*9,4,"#b46b8c")),
    '<rect x="24" y="9" width="32" height="18" rx="3" fill="#d87441"/><path d="M20 8H60M20 27H60" stroke="#764339" stroke-width="6"/>',
    '<path d="M33 29Q36 6 20 6M47 29Q44 6 60 6" fill="none" stroke="#71476c" stroke-width="3"/>',
    '<path d="M21 28L26 8Q40 2 54 8L59 28" fill="#7ca8aa" stroke="#45646b" stroke-width="2"/><path d="M23 24H57" stroke="#fff2b9" stroke-dasharray="4 2" stroke-width="3"/>'
  ][i-3];
  return `<svg viewBox="0 0 80 80" aria-hidden="true" class="patch-friend">
    ${dot(40,42,37,orchard[i%4])}<circle cx="40" cy="42" r="33" fill="none" stroke="${cream}" stroke-width="1.6" stroke-dasharray="2 4"/>
    ${i===7?dot(15,43,13,"#af88bd")+dot(65,43,13,"#af88bd"):""}
    <path d="M14 67Q40 20 66 67Q40 86 14 67" fill="${fabric[i%4]}"/>
    ${dot(40,43,24,ink)}${dot(40,43,22,i===7?"#fff7ba":"#ffdda4")}${hat}
    ${[32,48].map(x=>`<ellipse cx="${x}" cy="43" rx="2.5" ry="4" fill="${ink}"/>${dot(x-1,41,1,cream)}`).join("")}
    ${dot(28,50,3,"#f5957d")}${dot(52,50,3,"#f5957d")}
    <path d="M36 50Q40 55 44 50" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
    ${button(40,66,7,"#f3bb45")}</svg>`;
}
