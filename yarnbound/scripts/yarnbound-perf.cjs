// Serve the release dist on 4317. Repeat on the same host for comparisons.
// These measurements use browser profiles, not the corresponding phone CPUs.
const {chromium,devices}=require("playwright");
const assert=require("node:assert/strict");
const {writeFileSync}=require("node:fs");
async function measure(browser,profile,eco){
  const page=await browser.newPage({...devices[profile],serviceWorkers:"block"});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const client=await page.context().newCDPSession(page);
  await client.send("Network.enable");
  await client.send("Network.emulateNetworkConditions",{offline:false,latency:80,
    downloadThroughput:500000,uploadThroughput:125000,connectionType:"cellular4g"});
  if(eco)await page.addInitScript(()=>{
    localStorage.setItem("stitch:yarnbound:v2",JSON.stringify({preferences:{lowPower:true}}));
  });
  await page.goto(process.env.GAME_URL||"http://127.0.0.1:4317/",{waitUntil:"domcontentloaded"});
  const button=page.locator("[data-ui=play]");
  await button.waitFor();
  await button.tap();
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).tick>0);
  const start=await page.evaluate(()=>performance.now());
  const test=await page.evaluate(async()=>{
    const read=()=>JSON.parse(window.render_game_to_text());
    const begin=read().tick;
    const states=new Map(),controls=["right","jump","yarn"];
    const start=performance.now();
    let frames=0;
    while(performance.now()-start<6500){
      const t=performance.now()-start;
      const desired=[true,t>960&&t<1470||t>4000&&t<4510||t>5500&&t<5800,t>300&&t<450];
      for(const [i,key] of controls.entries()){
        if(!!states.get(key)===desired[i])continue;
        states.set(key,desired[i]);
        const button=document.querySelector('[data-action="'+key+'"]');
        button.dispatchEvent(new PointerEvent(desired[i]?"pointerdown":"pointerup",
          {bubbles:true,cancelable:true,pointerType:"touch",pointerId:i+1}));
      }
      await new Promise(requestAnimationFrame);frames++;
    }
    const state=read();
    return {ticks:state.tick-begin,frames,tier:state.tier,device:state.device};
  });
  assert.deepEqual(errors,[]);
  const bytes=await page.evaluate(()=>performance.getEntriesByType("resource").reduce((sum,r)=>sum+r.transferSize,0));
  await page.close();
  return {profile,eco,start,bytes,...test};
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  const runs=[];
  try{
    for(const eco of (process.env.BOTH?[false,true]:[false]))for(const profile of ["Pixel 7","iPhone 14"]){
      runs.push(await measure(browser,profile,eco));
      console.log(runs.at(-1));
      writeFileSync(process.env.REPORT||"/tmp/before.json",JSON.stringify(runs,null,2));
    }
  }finally{await browser.close();}
})();
