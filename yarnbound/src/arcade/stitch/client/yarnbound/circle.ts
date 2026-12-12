import {portrait} from "./patches";
import {COURSES} from "../../levels/yarnbound";
import type {Progress} from "./progress";

const patterns=[
  ["Field star","Pip cut the first button from a fallen star. Each hole lets a little dawn through.","22522","25552","55555","25552","22522"],
  ["Leaf post","Every leaf is a letter. Nettle always delivers the last one to the tree itself.","22255","22555","25525","25552","52222"],
  ["Twin bobbins","The looms stopped when the workers went home. Two small footsteps woke them up.","55255","25252","25252","25252","55255"],
  ["Night light","Luma found a moth spinning in the dark and stitched a wick from its shadow.","22522","25552","25252","25552","22522"],
  ["Handshake","The first bridge was a promise. Neither bank would let the other drift away.","25252","52525","52225","25252","22522"],
  ["Open sky","Circuit left one stitch loose. Every year, a new friend can add a star.","52225","25252","22522","25252","52225"]
];
export function patternBook(p:Progress){
  return COURSES.map(({level},i)=>{
    const r=p.courses[level.id];
    return {course:level.name,name:patterns[i][0],story:patterns[i][1],rows:patterns[i].slice(2),
      unlocked:!!r&&(r.skyThread||r.spools>0||!!r.discoveries?.length)};
  });
}
export function neighbors(p:Progress){
  const book=patternBook(p),found=book.filter(b=>b.unlocked).length;
  const rooms=Object.values(p.courses).filter(c=>c.discoveries?.includes("pocket")).length;
  return [
    {col:9,name:"Pip",quest:"Mend the hem",task:"Bring home a pattern from any course.",done:found>=1,
     before:"The sky tore right along its hem. A golden spool would give me enough thread to start.",
     after:"Feel that? A little patch of sunshine. You made it stay."},
    {col:39,name:"Nettle",quest:"Undelivered",task:"Find two secret rooms and finish their courses.",done:rooms>=2,
     before:"My letters keep slipping through loose pink stitches. Will you peek inside two pockets?",
     after:"Both letters were for me. One said ‘come home’. The other was a map."},
    {col:71,name:"Luma",quest:"A sky for two",task:"Gather three patterns and finish The Grand Tapestry.",done:found>=3&&!!p.courses[COURSES[5].level.id],
     before:"I light the lamps at noon now. Can you bring back the night?",
     after:"Look up. That crooked constellation is you two."}
  ];
}
export function sampler(p:Progress){
  return '<div class="yb-sampler" role="img" aria-label="Six stitched pattern squares">'+patternBook(p).map((b,i)=>
    '<div style="--dye:'+["#9b453f","#32665b","#894830","#44416e","#913b58","#244f67"][i]+'">'+
    b.rows.join("").split("").map(ch=>'<i class="'+(b.unlocked&&ch==="5"?"cross":"")+'"></i>').join("")+'</div>').join("")+'</div>';
}
export function circlePage(p:Progress){
  const book=patternBook(p),count=book.filter(b=>b.unlocked).length;
  return `<section class="yb-panel yb-circle patch-page" role="dialog" aria-modal="true" aria-label="The Sewing Circle">
    <header class="patch-head">
      <button data-ui="title">← Title</button>
      <h2>Sewing Circle</h2>
      <button data-ui="map">Map →</button>
    </header>
    <div class="patch-places">
      <button data-ui="village">Our village<small>Homes, garden &amp; friends</small></button>
      <button data-ui="practice">Playground<small>Practice together</small></button>
    </div>
    <h3>Letters from home</h3>
    <div class="patch-letters">
      ${neighbors(p).map((n,i)=>`<article>
        <header>${portrait(i)}<div><b>${n.name}</b><h4>${n.quest}</h4></div></header>
        <p>“${n.done?n.after:n.before}”</p>
        <strong>${n.done?"✓ Mended":n.task}</strong>
      </article>`).join("")}
    </div>
    <h3>My pattern book · ${count}/6</h3>
    ${sampler(p)}
    <p>Finish with a spool, a sky thread or a secret to learn a pattern.</p>
    <div class="patch-stories">
      ${book.map((b,i)=>`<article><b>${i+1} · ${b.course}</b>
        ${b.unlocked?`<h4>${b.name}</h4><p>${b.story}</p>`:"<p>Still on the loom</p>"}
      </article>`).join("")}
    </div>
  </section>`;
}
