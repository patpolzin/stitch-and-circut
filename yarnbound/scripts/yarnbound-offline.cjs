// Serve the static preview over HTTPS or localhost before running.
const {chromium,devices}=require("playwright");
const assert=require("node:assert/strict");
const url=process.env.GAME_URL||"http://127.0.0.1:4317/";
async function check(browser,profile){
  const context=await browser.newContext({...devices[profile]});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(()=>navigator.serviceWorker?.controller,null,{timeout:12000});
  const assets=await page.evaluate(async()=>{
    const manifest=await (await fetch("./manifest.webmanifest")).json();
    const links=await Promise.all(manifest.icons.map(async icon=>{
      const bitmap=await createImageBitmap(await (await fetch(icon.src)).blob());
      return bitmap.width;
    }));
    const name=(await caches.keys()).find(k=>k.startsWith("yarnbound:"));
    const urls=(await (await caches.open(name)).keys()).map(request=>request.url);
    return {links,urls};
  });
  assert.deepEqual(assets.links,[192,512,512]);
  assert(assets.urls.every(u=>!u.includes("?")&&!u.includes("/api/")));
  await context.setOffline(true);
  const res=await page.reload();
  assert(res.fromServiceWorker());
  await page.locator('[data-ui=play]').tap();
  const snapshot=await page.evaluate(()=>{
    window.advanceTime(1000);
    return JSON.parse(window.render_game_to_text());
  });
  assert.equal(snapshot.state,"playing");
  assert(snapshot.tick>=60);
  assert(await page.evaluate(async()=>{
    try{await fetch("./?cabinet=1");return false;}catch{return true;}
  }));
  assert.deepEqual(errors,[]);
  console.log(profile,"offline solo",snapshot.tick,"ticks,",assets.urls.length,"cached assets");
  await context.close();
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{for(const profile of ["Pixel 7","iPhone 14"])await check(browser,profile);}
  finally{await browser.close();}
})();
