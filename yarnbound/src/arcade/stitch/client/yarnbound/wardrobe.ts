// No runtime switch, provider, credential or checkout UI. Enabling payments
// requires separate owner approval and a new implementation.
export const REAL_MONEY_ENABLED = false as const;
export const checkout = () => ({enabled: REAL_MONEY_ENABLED, status:"unavailable"} as const);

type Slot="yarn"|"paint"|"hat"|"pattern";
type Item={
  id:string; slot:Slot; name:string; value:string;
  price?:number; earned?:number; patterns?:number;
};
const items:Item[]=[
  {id:"berry",slot:"yarn",name:"Bramble jam",value:"#bb326e",price:10},
  {id:"honey",slot:"yarn",name:"Honeycomb",value:"#f6bc44",price:15},
  {id:"mint",slot:"paint",name:"Mint enamel",value:"#55d3ac",price:15},
  {id:"lilac",slot:"paint",name:"Lilac glaze",value:"#bf9cf7",price:20},
  {id:"stripe",slot:"pattern",name:"Ribbon stripe",value:"stripe",patterns:1},
  {id:"check",slot:"pattern",name:"Picnic check",value:"check",patterns:3},
  {id:"cap",slot:"hat",name:"Bobble hat",value:"beanie",earned:10},
  {id:"sunset",slot:"yarn",name:"Last light",value:"#ff754b",earned:30},
  {id:"crest",slot:"hat",name:"Solstice crown",value:"crown",earned:60},
];
const labels={yarn:"Yarn",paint:"Circuit paint",hat:"Hat",pattern:"Knit"};
export type Wardrobe={
  buttons:number;
  earned:number;
  rewards:Record<string,number>;
  owned:string[];
  wearing:Partial<Record<Slot,string>>;
};

const validKey=(key:string)=>/^[\w.:/-]{1,96}$/.test(key)&&!Object.hasOwn(Object.prototype,key);
export function reward(w:Wardrobe,key:string,amount:number):void {
  if(!validKey(key)||Object.hasOwn(w.rewards,key)||!Number.isSafeInteger(amount)||amount<=0||
     !Number.isSafeInteger(w.earned+amount))return;
  w.rewards[key]=amount;
  w.earned+=amount;
  w.buttons+=amount;
}

function unlocked(w:Wardrobe,item:Item,patterns:number):boolean {
  if(item.price)return w.owned.includes(item.id);
  if(item.patterns)return patterns>=item.patterns;
  return w.earned>=(item.earned??0);
}

export function buyOrWear(w:Wardrobe,id:string,patterns:number):void {
  const item=items.find(i=>i.id===id);
  if(!item)return;
  if(!unlocked(w,item,patterns)){
    if(!item.price||w.buttons<item.price)return;
    w.buttons-=item.price;
    w.owned.push(id);
  }
  if(w.wearing[item.slot]===id)delete w.wearing[item.slot];
  else w.wearing[item.slot]=id;
}

/** Restore from the grant ledger. Spendable balance and season totals are derived. */
export function parseWardrobe(raw:unknown):Wardrobe {
  const w:Wardrobe={buttons:0,earned:0,rewards:{},owned:[],wearing:{}};
  if(!raw||typeof raw!=="object")return w;
  const saved=raw as Partial<Wardrobe>;
  if(saved.rewards&&typeof saved.rewards==="object"&&!Array.isArray(saved.rewards)){
    for(const [key,amount] of Object.entries(saved.rewards))reward(w,key,amount);
  }
  for(const item of items){
    if(item.price&&Array.isArray(saved.owned)&&saved.owned.includes(item.id)&&w.buttons>=item.price){
      w.owned.push(item.id);
      w.buttons-=item.price;
    }
    // Pattern unlocks live in the course book, never spend currency.
    if(saved.wearing?.[item.slot]===item.id&&unlocked(w,item,6))w.wearing[item.slot]=item.id;
  }
  return w;
}

export function appearance(w:Wardrobe){
  const value=(slot:Slot)=>items.find(i=>i.id===w.wearing[slot]&&i.slot===slot)?.value??"";
  return {yarn:value("yarn"),paint:value("paint"),hat:value("hat"),pattern:value("pattern")};
}

function choice(w:Wardrobe,item:Item,patterns:number):string {
  const wearing=w.wearing[item.slot]===item.id;
  const available=unlocked(w,item,patterns);
  const canBuy=!!item.price&&w.buttons>=item.price;
  const action=available?(wearing?"Take off":"Wear"):
    item.price?(canBuy?"Buy & wear · ":"")+item.price+" buttons":
    item.patterns?item.patterns+(item.patterns===1?" pattern":" patterns"):item.earned+" earned";
  const swatch=item.value.startsWith("#")
    ? '<i aria-hidden="true" style="display:inline-block;width:1em;height:1em;border:1px solid #264b40;border-radius:50%;vertical-align:middle;background:'+item.value+'"></i> '
    : "";
  return `<button type="button" class="yb-secondary" data-item="${item.id}"
    aria-pressed="${wearing}" ${available||canBuy?"":"disabled"}>
    <strong>${swatch}${item.name}<br><small>${labels[item.slot]} ${wearing?"✓":""}</small></strong>
    <b>${action}</b></button>`;
}

export function wardrobePage(w:Wardrobe,patterns:number):string {
  const rows=(filter:(item:Item)=>boolean)=>items.filter(filter).map(i=>choice(w,i,patterns)).join("");
  return `<section class="yb-panel yb-options" role="dialog" aria-modal="true" aria-label="Wardrobe">
    <div class="yb-kicker">PIP’S HABERDASHERY</div><h2>Wardrobe</h2>
    <strong role="status">${w.buttons} buttons to spend</strong>
    <p class="yb-help">Earn 10 buttons for each new course you finish. Everything here changes how you look.</p>
    ${rows(i=>!!i.price)}
    <h3>Solstice season</h3>
    <progress aria-label="Season progress" value="${Math.min(w.earned,60)}" max="60"></progress>
    <p class="yb-help">${w.earned} buttons earned. Spending keeps your place. These gifts are free to wear.</p>
    ${rows(i=>!!i.earned)}
    <h3>Pattern book · ${patterns} / 6</h3>
    <p class="yb-help">Bring home a golden spool, sky thread or secret to learn a course’s pattern.</p>
    ${rows(i=>!!i.patterns)}
    <button data-ui="title" class="yb-primary">Back to title <span>✓</span></button></section>`;
}
