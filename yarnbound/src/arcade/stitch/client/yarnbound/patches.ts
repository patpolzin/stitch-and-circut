// Six cut-felt landscapes. Shapes share a 180 × 108 loom and a low shadow.
const ink="#234d4a", honey="#ffcb55", cream="#fff4cc";
const circle=(x:number,y:number,r:number,fill:string)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const star=(x:number,y:number,r:number)=>`<path transform="translate(${x} ${y}) scale(${r})" fill="${cream}" d="M0-1Q.06-.1 .82 0Q.06 .1 0 1Q-.06 .1-.82 0Q-.06-.1 0-1"/>`;
const seam=(d:string,color=cream)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="1.5" stroke-dasharray="3 4"/>`;
const dots=(x:number,y:number)=>[[-3,-3],[3,-3],[3,3],[-3,3]].map(([dx,dy])=>circle(x+dx,y+dy,1.8,ink)).join("");
const button=(x:number,y:number,color:string)=>`<g>${circle(x,y,13,ink)}${circle(x,y-1,11,color)}
  <circle cx="${x}" cy="${y-1}" r="8" fill="none" stroke="#783d473d" stroke-width="2"/>${dots(x,y-1)}</g>`;
const tree=(x:number,y:number,scale:number,fill:string)=>`<g transform="translate(${x} ${y}) scale(${scale})">
  <path d="M-4 0L0-46 4 0" fill="#753d35"/><path d="M0-66Q26-32 12-22Q0-13-12-22Q-26-32 0-66" fill="${fill}"/>
  <path d="M0-21V-56M-10-34L0-26 10-34M-6-44L0-38 6-44" fill="none" stroke="#ffffff60" stroke-width="2.6"/></g>`;
const spool=(x:number,y:number,s:number,color:string)=>`<g transform="translate(${x} ${y}) scale(${s})" stroke="${ink}" stroke-width="2">
  <rect x="-11" y="-36" width="22" height="36" fill="${color}"/>
  <path d="M-11-29L11-26M-11-24L11-21M-11-19L11-16M-11-14L11-11M-11-9L11-6" stroke="#ffffff69"/>
  <rect x="-16" y="-38" width="32" height="7" rx="3.5" fill="${honey}"/>
  <rect x="-16" y="-5" width="32" height="7" rx="3.5" fill="${honey}"/></g>`;
const lantern=(x:number,y:number,s:number,color:string)=>`<g transform="translate(${x} ${y}) scale(${s})">
  ${circle(0,0,26,"#ffce5130")}${circle(0,0,21,"#ffce513d")}
  <path d="M0-32V23" stroke="${honey}" stroke-width="2"/>
  <rect x="-8" y="-18" width="16" height="36" rx="3" fill="#432d48"/>
  <rect x="-13" y="-14" width="26" height="28" rx="10" fill="${color}"/>
  <ellipse rx="8" ry="14" fill="${honey}"/><ellipse rx="4" ry="12" fill="${cream}"/>
  <path d="M-3 31L0 20 3 31Z" fill="${color}"/></g>`;

const canopy: [number,number,number,string][]=[
  [60,36,21,"#df7338"],[120,35,23,"#ed873d"],[93,21,20,honey],[82,34,21,"#f5ae38"]
];
const scenes=[
  // The roof is a button, sewn to the cottage with two gold threads.
  `${tree(47,82,.74,"#34796a")}${tree(126,75,.8,"#75ae51")}
    <path d="M63 82V46Q85 17 107 46V82Z" fill="${cream}" stroke="${ink}" stroke-width="2"/>
    <path d="M64 54H106V61H64Z" fill="#eeb468"/>
    <path d="M74 81V68A8 8 0 0 1 90 68V81" fill="#317575" stroke="${ink}" stroke-width="2"/>
    ${circle(97,66,5,ink)}${circle(97,66,3,honey)}
    <g transform="rotate(-7 85 40)"><ellipse cx="85" cy="44" rx="32" ry="14" fill="#9e3c52" stroke="${ink}" stroke-width="2"/>
    <ellipse cx="85" cy="37" rx="32" ry="14" fill="#ff7962" stroke="${ink}" stroke-width="2"/>
    <ellipse cx="85" cy="37" rx="25" ry="10" fill="#c84752"/>${dots(85,37)}
    <path d="M82 34L88 40M88 34L82 40" stroke="${cream}" stroke-width="2"/></g>
    <path d="M134 84V51M132 76Q118 78 118 65Q128 63 132 76" stroke="${ink}" stroke-width="3" fill="#74ba62"/>
    ${button(134,49,honey)}`,
  `${tree(37,78,.66,"#79994b")}${tree(139,74,.84,"#3c8561")}
    <path d="M87 86Q88 46 55 37Q76 39 86 46L90 14 96 48Q116 26 130 33Q104 43 98 84Z" fill="#754739" stroke="#563738" stroke-width="2"/>
    ${canopy.map(([x,y,r,col])=>circle(x,y+3,r,col)).join("")}
    <path d="M52 33l7 6 4-11M78 17l6 8 10-13M106 39l9 7 10-16" stroke="${cream}" stroke-width="3" fill="none"/>
    <path d="M48 58H81L96 51 128 52V58L95 59 81 65H48Z" fill="#fff3b7" stroke="${ink}" stroke-width="2"/>
    <path d="M62 64L55 86M74 64L67 86M61 69H72M59 75H70" stroke="#694335" stroke-width="3"/>${button(121,48,"#8bce99")}`,
  `${tree(39,81,.54,"#7b6260")}
   <path d="M64 62L68 19H80L83 62M94 54L98 28H109L113 54" fill="#bd634d" stroke="${ink}" stroke-width="2"/>
   <path d="M68 28H80M67 37H81M98 35H109" stroke="${cream}" stroke-width="4"/>
   ${circle(75,12,5,cream)}${circle(87,7,7,cream)}${circle(97,6,4,cream)}
   <path d="M49 81V52L77 38V52L108 38V81Z" fill="#8e4f44" stroke="${ink}" stroke-width="2"/>
   <path d="M60 56V66M71 56V66M84 56V66M95 56V66" stroke="${honey}" stroke-width="6"/>
   ${spool(122,78,1.25,"#2da7a0")}${spool(50,80,.75,"#e06459")}`,
  `${tree(33,83,.76,"#4a7692")}${tree(148,81,.78,"#346079")}
    <path d="M35 64L45 10M139 69L134 10" stroke="#493450" stroke-width="5"/>
    <path d="M45 11Q86 35 134 11" fill="none" stroke="${honey}" stroke-width="2"/>
    ${lantern(57,47,.69,"#e98b45")}${lantern(121,45,.77,"#de6554")}${lantern(87,52,1.14,"#ed6f4e")}`,
  `${tree(40,77,.75,"#37837d")}${tree(144,75,.77,"#49998e")}
    <path d="M29 60Q88 102 151 60" stroke="${ink}" stroke-width="12" fill="none"/>
    <path d="M29 57Q88 99 151 57" stroke="#cf7953" stroke-width="7" stroke-dasharray="6 2" fill="none"/>
    <path d="M60 69V36Q90 12 120 36V70M60 46Q90 72 120 46M75 55V75M105 55V75" stroke="${ink}" stroke-width="3" fill="none"/>
    ${button(60,38,"#fc8479")}${button(120,38,"#64dadd")}
    <path d="M90 49L80 38C72 29 84 22 90 31C96 22 108 29 100 38Z" fill="#ef5c6b" stroke="${cream}" stroke-width="2"/>`,
  `${tree(39,77,.87,"#526999")}${tree(140,79,.84,"#47628a")}
    <path d="M48 86V16M132 86V16" stroke="#673f50" stroke-width="6"/>
    <path d="M39 20H141" stroke="${honey}" stroke-width="5"/>
    ${circle(48,13,5,honey)}${circle(132,13,5,honey)}
    <path d="M57 20H123V63L90 82 57 63Z" fill="#e45f69" stroke="${ink}" stroke-width="2"/>
    <path d="M64 24H116V58L90 73 64 58Z" fill="#375970" stroke="${honey}" stroke-width="3"/>
    <path d="M90 27L96 38 111 45 96 50 90 66 84 50 69 45 84 38Z" fill="${honey}"/>
    ${star(90,45,14)}${star(73,32,5)}${star(106,32,5)}${star(74,56,4)}${star(106,56,4)}`
];

const dyes=[
  ["#a2dfd5","#88bd60","#438869"],["#bde2d1","#bfaa47","#387459"],
  ["#f5c98d","#ce8657","#985343"],["#323e74","#605081","#264b65"],
  ["#8fd7d4","#61ac96","#265f66"],["#403b6d","#8d5880","#434a75"]
];
export function landscape(i:number){
  const [sky,hill,rim]=dyes[i];
  const night=i===3||i===5;
  return `<svg class="patch-land" viewBox="0 0 180 108" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="90" cy="93" rx="73" ry="10" fill="#66493625"/>
    <path d="M23 78C12 61 23 45 38 43C45 9 74 5 93 13C123 1 146 20 149 44Q174 48 158 80Z" fill="${sky}"/>
    ${night?`${star(36,41,7)}${star(57,21,4)}${star(119,14,5)}${star(145,34,8)}`:
      `${circle(116,26,13,honey)}<path d="M23 45Q24 37 33 38C35 26 52 26 55 38Q68 36 69 45Z" fill="${cream}"/>`}
    <path d="M11 76Q17 57 48 62Q78 65 108 58Q158 45 169 77L157 87H22Z" fill="${hill}"/>
    ${scenes[i]}
    <path d="M9 78Q24 68 60 76Q91 82 117 76Q148 70 171 79C169 95 145 97 126 96Q94 105 59 97Q18 99 9 78" fill="${rim}"/>
    ${seam("M16 81Q24 94 57 92Q95 100 126 91Q155 94 165 81")}
    ${[26,37,143,154].map((x,j)=>circle(x,80+j%2*4,2.4,j%2?honey:cream)).join("")}
  </svg>`;
}

export function portrait(i:number) {
  const hats=[
    `<g transform="rotate(-12 40 23)">
      <ellipse cx="40" cy="27" rx="26" ry="11" fill="#9b3550"/>
      <ellipse cx="40" cy="23" rx="26" ry="11" fill="#fa7977"/>
      <ellipse cx="40" cy="23" rx="21" ry="8" fill="#c03e52"/>${dots(40,23)}
      <path d="M37 20L43 26M43 20L37 26" stroke="${cream}" stroke-width="1.5"/>
    </g>`,
    `<path d="M14 39Q26 9 61 5Q57 13 65 33Q41 26 14 39" fill="#73a546" stroke="${ink}" stroke-width="2"/>
      <path d="M19 36L56 11M35 25L36 18M42 21L55 24" fill="none" stroke="#e2f09d" stroke-width="2"/>`,
    `<path d="M40 21Q28 14 40 2Q52 14 40 21" fill="#ffaf43"/>${circle(40,14,4,cream)}
      <rect x="23" y="19" width="34" height="9" rx="5" fill="#745078"/><path d="M29 23H51" stroke="${honey}" stroke-width="2"/>`
  ];
  return `<svg viewBox="0 0 80 80" aria-hidden="true" class="patch-friend" stroke-linecap="round">
    ${circle(40,42,37,["#f4bf77","#bee0a5","#aeb9ec"][i])}
    <circle cx="40" cy="42" r="33" fill="none" stroke="${cream}" stroke-width="1.6" stroke-dasharray="2 4"/>
    ${i===2?`<ellipse cx="19" cy="49" rx="11" ry="14" fill="#f7d8ec"/><ellipse cx="61" cy="49" rx="11" ry="14" fill="#f7d8ec"/>`:""}
    <path d="M14 67Q40 20 66 67Q40 86 14 67" fill="${["#b63c58","#227069","#624470"][i]}"/>
    ${circle(40,45,23,i===2?"#70517f":ink)}${circle(40,45,21,i===2?honey:"#ffdaa2")}
    ${i===2?circle(40,45,17,cream):""}${hats[i]}
    ${[32,48].map(x=>`<ellipse cx="${x}" cy="44" rx="2.5" ry="4" fill="#453745"/>${circle(x-.5,42,1,"white")}`).join("")}
    ${circle(27,50,3,"#f5957d")}${circle(53,50,3,"#f5957d")}
    <path d="M36 50Q40 56 44 50" fill="none" stroke="#453745" stroke-width="2.2"/>
    ${i===1?`<g transform="rotate(10 50 65)"><rect x="38" y="58" width="24" height="15" rx="2" fill="${cream}"/><path d="M39 59L50 67 61 59" fill="none" stroke="#ae6d52" stroke-width="2"/>${circle(50,67,3,"#d95557")}</g>`:""}
  </svg>`;
}
