// Ten wall-clock minutes, new private profile. Drive only visible buttons.
// Run after serving dist, with Playwright available via NODE_PATH.
const { chromium, devices } = require("playwright");
const fs = require("node:fs");
const { setTimeout: sleep } = require("node:timers/promises");

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM});
  const page = await browser.newPage({...devices["Pixel 7"]});
  const report = {start:new Date().toISOString(), profile:"Pixel 7 Chromium", runs:[], visits:[], errors:[]};
  const start = performance.now(), elapsed = () => (performance.now() - start)/1000;
  const persist = () => {
    report.seconds = elapsed();
    const total = key => report.runs.reduce((sum,r)=>sum+r[key],0);
    report.ticks = total("ticks");
    report.deaths = total("deaths");
    report.saves = total("saves");
    report.deathsPerPlayMinute = report.deaths * 3600 / Math.max(1,report.ticks);
    fs.writeFileSync(process.env.JOURNEY_REPORT || "/tmp/journey.json",JSON.stringify(report,null,2));
  };
  page.on("pageerror",e=>report.errors.push(e.message));
  try {
    await page.goto(process.env.GAME_URL||"http://127.0.0.1:4317");
    const tap = async key => {
      const target = page.locator(key.startsWith("[") ? key : '[data-ui="'+key+'"]').first();
      await target.tap({timeout:3000});
      report.visits.push({time:elapsed(), key});
    };
    await tap("play");
    console.log("Start",report.start);
    const gaps = [[17,65,97,148],[52,86,92,127,164],[37,53,115,164],[43,51,94,133,172],[33,84,128,180],[24,102,196]];
    let stage=0, active=null, last=-1, hold=0, pressed=new Set(), stalled=0, usedYarn=false;
    async function apply(inputs) {
      const changes = [];
      for(const a of ["left","right","jump","yarn"]) {
        const value=inputs.includes(a);
        if (pressed.has(a)===value) continue;
        changes.push([a,value]);
        if(value)pressed.add(a);else pressed.delete(a);
      }
      // One pointer per thumb. Lift its last target before a reversal.
      changes.sort((a,b)=>Number(a[1])-Number(b[1]));
      if(changes.length)await page.evaluate(changes=>{
        for(const [a,on] of changes){
          const node=document.querySelector('[data-action="'+a+'"]');
          const {x,y,width,height}=node.getBoundingClientRect();
          node.dispatchEvent(new PointerEvent(on?"pointerdown":"pointerup",{
            pointerId:["left","right"].includes(a)?44:45,pointerType:"touch",bubbles:true,cancelable:true,
            clientX:x+width/2,clientY:y+height/2,button:0,buttons:on?1:0
          }));
        }
      },changes);
    }
    while(elapsed()<600) {
      const s=await page.evaluate(()=>JSON.parse(window.render_game_to_text()));
      if(!active) {
        active={course:s.course,seed:s.seed,kind:s.runKind,first:s.first,start:elapsed(),ticks:0,deaths:0,saves:0};
        report.runs.push(active);
      }
      const k=s.bodies.stitch,x=k.pos.x+7;
      Object.assign(active,{ticks:s.tick,x,journey:s.journey,deaths:s.journey.losses.length,saves:s.journey.catches.length});
      if(s.journey.firstSwingOrSave)report.firstSwingOrSave??=elapsed();
      if(active.saves)report.firstSave??=elapsed();
      if(s.strands.stitch.phase==="latched")report.firstLatch??=elapsed();
      if(Math.floor(elapsed())!==last){last=Math.floor(elapsed());persist();}
      if(s.state==="playing") {
        const gate=s.terminals.find(t=>t.circuitId==="a"&&!s.world.circuitsClosed.includes("a"));
        const target=gate||s.goal.find(l=>l.finish);
        const dx=target.pos.x-x;
        // Brake before the copper pad. At 60 Hz a held direction can
        // travel another eight pixels before the next touch sample.
        const stop=gate?dx-k.vel.x*.055:dx;
        const inputs=Math.abs(stop)<(gate?7:13)?[]:[stop>0?"right":"left"];
        const imminent = (gaps[s.index]||[]).some(col=>col*16-x<=32&&col*16>=x);
        const crab = s.world.crabs.some(c=>c.alive&&!c.flipped&&Math.abs(c.pos.x-x)<46);
        const wait = s.world.cycles.some(c=> c.kind!=="wind" && c.area.x-x>=8 && c.area.x-x<55 && (c.phase!=="safe"||c.remaining<50));
        if(wait&&k.grounded) inputs.length=0;
        stalled = inputs.length&&Math.abs(k.vel.x)<5&&k.grounded?stalled+1:0;
        if(k.grounded && s.tick>=hold && inputs.length && (imminent||crab||stalled>8))hold=s.tick+30;
        if(stage>0&&!usedYarn&&s.aim&&s.tick>10&&s.tick<210&&s.tick>=hold){
          inputs.push("yarn");usedYarn=true;
        }else if (s.tick<hold||s.strands.stitch.phase==="latched") inputs.push("jump");
        await apply(inputs);
        if(gate&&s.tick>1500&&Math.abs(dx)<60){
          active.pad={target:gate.pos,x,circuit:s.bodies.circuit.pos,life:s.bodies.circuit.life,aim:s.aim};
        }
        if(s.tick>3600){
          await apply([]);await tap("pause");await tap("title");
          if(stage<6)await tap("play");
          else {await tap("map");await tap("runs");await tap(stage%2===0?"remix":"trial");stage++;}
          active.reason="timeout";active=null;hold=0;usedYarn=false;
        }
      }else if(s.state==="result"){
        await apply([]);
        active.end=elapsed();active.outcome=s.outcome;active.device=s.device;
        if(s.outcome?.result==="complete")report.firstClear??=elapsed();
        console.log(active.course,active.end,s.outcome?.result,active.deaths,active.saves);
        persist();
        await sleep(1000);
        if(stage===0){
          await tap("circle");
          report.circle=(await page.locator("body").innerText()).slice(-1200);
          await sleep(3000);await tap("map");await tap('[data-course="1"]');
        }else if(stage<5){await tap("next");}
        else if(stage===5){await tap("map");await tap("runs");await tap("daily");}
        else {await tap("runs");await tap(stage%2===0?"remix":"trial");}
        stage++;active=null;hold=0;usedYarn=false;
      }else if(s.state==="pause"){await tap("resume");}
      await sleep(45);
    }
  } finally {
    persist();await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
