import { ok, finish } from "./harness";
import { appearance, confirmWardrobe, parseWardrobe, reward, tryOn } from "../client/yarnbound/wardrobe";

const w = parseWardrobe(null);
const before = JSON.stringify(w);
ok("even a locked crown can be previewed",tryOn(w,"crest").hat==="crown");
ok("preview leaves currency, wearing and inventory intact",JSON.stringify(w)===before);
ok("trying a locked crown cannot grant it",!confirmWardrobe(w,"crest",0,"60 earned")&&!appearance(w).hat);
ok("first-day yarn needs no purchase",confirmWardrobe(w,"spruce",0,"Free")&&
  appearance(w).yarn==="#218875"&&w.buttons===0&&w.owned.length===0);
ok("a preview cannot spend more than the balance",!confirmWardrobe(w,"berry",0,"10 buttons")&&
  appearance(w).yarn==="#218875"&&w.buttons===0);

reward(w,"course:yarnbound-1",10);
ok("the shown price must match",!confirmWardrobe(w,"berry",0,"5 buttons")&&w.buttons===10);
ok("commit once for exactly the displayed cost",confirmWardrobe(w,"berry",0,"10 buttons")&&
  w.buttons===0&&appearance(w).yarn==="#bb326e");
ok("a stale confirmation cannot unequip a purchase",!confirmWardrobe(w,"berry",0,"10 buttons")&&
  w.buttons===0&&appearance(w).yarn==="#bb326e");
reward(w,"quests",35);
ok("second seasonal dye unlocks on total earnings",confirmWardrobe(w,"peach",0,"Unlocked")&&
  appearance(w).paint==="#ff9b75"&&w.buttons===35);
reward(w,"secrets",45);
const restored=parseWardrobe(JSON.parse(JSON.stringify(w)));
ok("a preview preserves all other worn slots",tryOn(restored,"sky").yarn==="#bb326e"&&
  tryOn(restored,"sky").paint==="#4165a9"&&appearance(restored).paint==="#ff9b75");
ok("the 90-button paint gift keeps all spendable buttons",confirmWardrobe(restored,"sky",0,"Unlocked")&&
  restored.buttons===80&&appearance(restored).paint==="#4165a9");
const album=parseWardrobe(null);
for(let i=0;i<36;i++){
  const gift=i===5?"iris":i===17?"azure":i===35?"quilt":"";
  if(gift)ok("preview only before the "+gift+" threshold",!confirmWardrobe(album,gift,0,"Unlocked"));
  reward(album,"quilt-"+i,2);
  if(gift)ok("the next distinct patch unlocks "+gift,confirmWardrobe(album,gift,0,"Unlocked"));
}
const outfit=appearance(parseWardrobe(album));
ok("quilt gifts survive a reload without a debit",outfit.yarn==="#7850bd"&&outfit.paint==="#17b1e5"&&
  outfit.pattern==="quilt"&&album.buttons===72);
finish();
