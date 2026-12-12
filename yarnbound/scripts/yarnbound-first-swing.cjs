// Serve dist on 4317. The fixed date keeps the first weekly fork reproducible.
// Set BASE_URL to a separately served 065445a build for the original miss.
const { chromium, webkit, devices } = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.GAME_URL || "http://127.0.0.1:4317/";
const tap = (page, id) => page.locator('[data-ui="'+id+'"]').first().tap();
const read = page => page.evaluate(() => JSON.parse(window.render_game_to_text()));

async function open(browser, origin, mode) {
  const page = await browser.newPage({...devices["iPhone 14"], serviceWorkers:"block"});
  page.on("pageerror", err => { console.error(err); process.exitCode = 1; });
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));
  await page.goto(origin);
  await page.evaluate(async () => { await document.fonts.ready; window.advanceTime(0); });
  await tap(page, mode);
  if (mode === "tapestry") await tap(page, "tp-weekly");
  const size = await page.evaluate(installThumb);
  assert.deepEqual(size, [390,664,3]);
  return page;
}

// One touch source. As with native capture, a slide stays targeted at Yarn.
// Derive every coordinate from the real portrait controls and hit-test it.
function installThumb() {
  const center = name => {
    const el = document.querySelector('[data-action="'+name+'"]');
    const {x,y,width,height} = el.getBoundingClientRect();
    const point = {clientX:x+width/2, clientY:y+height/2};
    if (width<44 || height<44 || !el.contains(document.elementFromPoint(point.clientX,point.clientY)))
      throw Error("Small or obscured control: "+name);
    return point;
  };
  const points = {right:center("right"), yarn:center("yarn"), jump:center("jump")};
  let current = null, owner, point;
  window.thumb = key => {
    if (key === current) return;
    const send = type => owner.dispatchEvent(new PointerEvent(type, {
      pointerId:61, pointerType:"touch", isPrimary:true, bubbles:true, cancelable:true,
      button:type==="pointermove"?-1:0, buttons:type==="pointerup"?0:1, ...point
    }));
    if (key === "gap" || key === "slide") {
      if (current !== "yarn" && current !== "gap") throw Error("Slide without contact");
      point = key==="slide" ? points.jump : {
        clientX:(points.yarn.clientX+points.jump.clientX)/2,
        clientY:(points.yarn.clientY+points.jump.clientY)/2
      };
      send("pointermove");
    } else {
      if (current) send("pointerup");
      if (key) {
        point = points[key];
        owner = document.elementFromPoint(point.clientX, point.clientY);
        send("pointerdown");
      }
    }
    current = key;
  };
  return [innerWidth, innerHeight, devicePixelRatio];
}

async function opening(browser, origin, shift) {
  const page = await open(browser, origin, "play");
  const frames = await page.evaluate(shift => {
    // Six neutral ticks between separate contacts. Only the roll shifts.
    const trace = [[22,"right"],[28,null],[34,"jump"],[40,null],[46+shift,"yarn"],
      [47+shift,"gap"],[64,"slide"],[70,null],[130,"right"],[136,null],[142,"jump"],
      [148,null],[300,"right"]];
    const rows = [];
    for (const [end,key] of trace) {
      window.thumb(key);
      while (rows.length < end) {
        window.advanceTime(1000/60);
        const s = JSON.parse(window.render_game_to_text());
        if (s.tick !== rows.length+1) throw Error("Unexpected simulation step");
        if (s.tick <= 40) {
          const ready = document.querySelector(".yb-yarn").classList.contains("is-ready");
          if (ready !== !!s.aim) throw Error("Ring and control disagree on tick "+s.tick);
          if (s.aim) {
            // At this viewport the renderer fits 256 world pixels across.
            // The hook projects Circuit's 14 x 18 body center to client space.
            const r = document.querySelector(".yb-canvas").getBoundingClientRect();
            const scale = r.width/256, margin = 14*scale, c = s.bodies.circuit.pos;
            const x = s.circuitScreen.x+(s.aim.x-c.x-7)*scale;
            const y = s.circuitScreen.y+(s.aim.y-c.y-9)*scale;
            if (x-margin<r.left || x+margin>r.right || y-margin<r.top || y+margin>r.bottom)
              throw Error("Clipped ring on tick "+s.tick);
            for (const el of document.querySelectorAll(".yb-toast.visible,.yb-counter,.yb-clock,.yb-course-ribbon,.yb-state-cue,.yb-caption,.yb-flourish")) {
              const h = el.getBoundingClientRect();
              if (h.width && h.left<x+margin && h.right>x-margin && h.top<y+margin && h.bottom>y-margin)
                throw Error("Ring covered by "+el.className+" on tick "+s.tick);
            }
          }
        }
        const k = s.bodies.stitch;
        rows.push({hash:s.hash, phase:s.strands.stitch.phase, aim:s.aim, buffer:k.bufferTicks,
          vy:k.vel.y, ground:k.grounded, pressed:document.querySelector(".yb-jump").classList.contains("pressed")});
      }
    }
    window.thumb(null);
    return rows;
  }, shift);
  const {journey} = await read(page);
  await page.close();
  assert.equal(frames.findIndex(f=>f.aim)+1,17);
  assert.ok(frames.slice(16,40).every(f=>f.aim));
  assert.equal(frames[46].phase,"flying");
  assert.equal(frames[47].phase,"latched");
  assert.equal(frames[47].pressed, shift===0);
  assert.equal(frames[47].buffer, shift===0 ? 8 : 0);
  assert.deepEqual(journey.catches,[251]);
  assert.deepEqual(journey.losses,[]);
  assert.ok(frames[275].ground);
  return frames;
}

async function fork(browser, origin) {
  const page = await open(browser, origin, "tapestry");
  assert.equal((await read(page)).seed, "tapestry:v1:W2971:1:0:2971:");
  const route = [172,46,134,250].flatMap(n=>[["right",n],[null,6],["jump",5],[null,6]]);
  route.push(["right",219],[null,12]);
  await page.evaluate(route => {
    for (const [key,n] of route) {
      window.thumb(key);
      window.advanceTime(n*1000/60);
    }
  },route);
  const end = await read(page);
  assert.equal(end.outcome?.result,"complete");
  assert.equal(end.journey.losses.length,0);
  await tap(page,"tp-pattern-0");
  for (const choice of [0,1]) await page.locator('[data-ui="tp-fork-'+choice+'"]').tap({trial:true});
  await tap(page,"tp-fork-0");
  const next = await read(page);
  await page.close();
  assert.equal(next.tapestry.leg,2);
  assert.equal(next.course,"Treetop Telegraph");
  return end.hash;
}

(async () => {
  const hashes = rows => rows.map(f=>f.hash);
  for (const engine of [chromium,webkit]) {
    const browser = await engine.launch({executablePath:engine===chromium ? process.env.CHROMIUM : process.env.WEBKIT});
    try {
      const roll = await opening(browser,url,0);
      const control = await opening(browser,url,1);
      assert.ok(roll[48].phase==="retracting" && roll[48].vy<0 && !roll[48].buffer);
      assert.deepEqual(hashes(roll.slice(48)),hashes(control.slice(48)));
      const finish = await fork(browser,url);
      if (process.env.BASE_URL) {
        const miss = await opening(browser,process.env.BASE_URL,0);
        assert.deepEqual(hashes(miss.slice(0,48)),hashes(roll.slice(0,48)));
        assert.ok(miss[57].phase==="latched" && miss[57].vy>0 && !miss[57].buffer);
        assert.deepEqual(hashes(await opening(browser,process.env.BASE_URL,1)),hashes(control));
        assert.equal(await fork(browser,process.env.BASE_URL),finish);
      }
      console.log(engine.name(),browser.version(),"sling 49 · catch 251 · weekly fork",finish);
    } finally { await browser.close(); }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
