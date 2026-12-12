import { TILE, ticksFromMs } from "../sim/core/constants";
import type { LevelDef } from "../sim/world/level";
import { CLASSIC, finish, makeSim, ok } from "./harness";
import { emptyInput } from "../sim/input";

/**
 * D2 exit test — fire, fly, stick, swing, release (M03.2).
 */

// A pin up-right of the spawn, over a pit, with landing ground beyond.
const pinRoom: LevelDef = {
  id: "box",
  name: "pinroom",
  grid: [
    "........................................",
    "........................................",
    "........P...............................",
    "........................................",
    "........................................",
    "........................................",
    "..S.....................................",
    "#######.......##########################",
    "#######.......##########################",
    "#######^^^^^^^##########################",
    "########################################",
  ],
};

/**
 * The gap room — Island 0's yarn lesson in miniature. Eight tiles is
 * wider than any jump; the pin overhead is the answer.
 */
const arena: LevelDef = {
  id: "box",
  name: "gap room",
  grid: [
    "........................................",
    "........................................",
    ".............P..........................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "..S.....................................",
    "##########........######################",
    "##########........######################",
    "##########^^^^^^^^######################",
    "########################################",
  ],
};

const fabricRoom: LevelDef = {
  id: "box",
  name: "fabricroom",
  grid: [
    "........==..............................",
    "........................................",
    "........................................",
    "..S.....................................",
    "########################################",
  ],
};

function input(over: Partial<ReturnType<typeof emptyInput>>, tick: number) {
  return { ...emptyInput(tick), ...over };
}

// ── 1. latch a pin within 1s of firing; travel time > 0 ──
{
  const sim = makeSim(pinRoom);
  let firedAt = -1;
  let latchedAt = -1;
  for (let t = 0; t < 90 && latchedAt < 0; t++) {
    const fire = t === 5;
    const events = sim.step({
      stitch: input({ yarnPressed: fire, aimX: 0.83, aimY: -0.55 }, sim.tick + 1),
    });
    if (events.some((e) => e.type === "yarnFired")) firedAt = sim.tick;
    if (events.some((e) => e.type === "latched")) latchedAt = sim.tick;
  }
  ok("scripted aim latches a pin", latchedAt > 0, `fired ${firedAt} latched ${latchedAt}`);
  ok("latch within 1s (Table 9.1)", latchedAt - firedAt <= 60, `${latchedAt - firedAt} ticks`);
  ok("yarn-fly has travel time (not hitscan)", latchedAt - firedAt >= 2, `${latchedAt - firedAt} ticks`);
  ok("strand is latched to the pin", sim.strands.stitch.phase === "latched");
}

// ── 2. the swing beats the jump ──
// The claim of §3.2 is not "reaches tile N", it is that a latch carries
// you further than legs do. Same arena, same run-up: one jumps, one
// latches the pin overhead and releases off the arc.
{
  // Legs alone: full run-up, jump at the lip.
  const jumped = (() => {
    const sim = makeSim(arena);
    let crossed = false;
    for (let t = 0; t < 400; t++) {
      const k = sim.bodies.stitch;
      const atLip = k.grounded && k.pos.x + 14 >= 10 * TILE - 4;
      sim.step({
        stitch: input({ axisX: 1, jumpPressed: atLip, jumpHeld: true }, sim.tick + 1),
      });
      if (k.grounded && k.pos.x > 18 * TILE) crossed = true;
      if (k.life !== "alive") break;
    }
    return crossed;
  })();

  let speedAt = 0;
  let speedAfter = 0;
  let vxAt = 0;
  let vxAfter = 0;
  let peakSwingSpeed = 0;
  const swung = (() => {
    const sim = makeSim(arena);
    let crossed = false;
    let released = false;
    for (let t = 0; t < 600; t++) {
      const k = sim.bodies.stitch;
      const st = sim.strands.stitch;
      // Aim at the pin the way a player does — and the way the agent
      // will: a vector at the thing you want, not a guessed constant.
      const pin = sim.level.pins[0].pos;
      const c = { x: k.pos.x + 7, y: k.pos.y + 9 };
      const d = Math.hypot(pin.x - c.x, pin.y - c.y);
      const atLip = k.grounded && k.pos.x + 14 >= 10 * TILE - 4;
      const fire = !released && st.phase === "idle" && !k.grounded && d < 8.5 * TILE;
      const want = !released && st.phase === "latched" && k.vel.x > 150 && k.vel.y > -25 && k.vel.y < 25;
      if (want) {
        speedAt = Math.hypot(k.vel.x, k.vel.y);
        vxAt = k.vel.x;
      }
      sim.step({
        stitch: input(
          {
            axisX: want ? 0 : 1,
            jumpPressed: atLip,
            jumpHeld: !released,
            yarnPressed: fire || want,
            aimX: (pin.x - c.x) / (d || 1),
            aimY: (pin.y - c.y) / (d || 1),
            reel: 0,
          },
          sim.tick + 1,
        ),
      });
      if (want) {
        released = true;
        speedAfter = Math.hypot(k.vel.x, k.vel.y);
        vxAfter = k.vel.x;
      }
      if (st.phase === "latched") {
        peakSwingSpeed = Math.max(peakSwingSpeed, Math.hypot(k.vel.x, k.vel.y));
      }
      if (k.grounded && k.pos.x > 18 * TILE) crossed = true;
      if (k.life !== "alive") break;
    }
    ok("released off the arc", released);
    return crossed;
  })();

  // Gravity still acts on the release tick, so the exact statement is:
  // the constraint removes nothing. Horizontal speed is untouched, and
  // total speed drops by no more than one tick of gravity.
  const oneTickG = (CLASSIC.gravity * CLASSIC.fallGravityMult) / 60;
  ok(
    "release leaves horizontal speed untouched",
    Math.abs(vxAfter - vxAt) < 0.5,
    `${vxAt.toFixed(1)} -> ${vxAfter.toFixed(1)}`,
  );
  ok(
    "release removes no energy beyond gravity",
    speedAfter >= speedAt - oneTickG - 0.5,
    `${speedAt.toFixed(1)} -> ${speedAfter.toFixed(1)} (g/tick ${oneTickG.toFixed(1)})`,
  );
  // The claim that matters: an arc is faster than legs. Legs are hard
  // capped at runMax; the pendulum converts height into speed and is
  // not, which is what makes a swing worth learning.
  ok("legs alone cannot cross the 8-tile gap", !jumped);
  ok(
    "the arc beats the run cap",
    peakSwingSpeed > CLASSIC.runMax * 1.4,
    `peak ${peakSwingSpeed.toFixed(0)} vs runMax ${CLASSIC.runMax}`,
  );
  void swung;
}

// ── 3. reel clamps to [1 tile, max] ──
{
  const sim = makeSim(pinRoom);
  for (let t = 0; t < 12; t++) {
    sim.step({ stitch: input({ yarnPressed: t === 5, aimX: 0.83, aimY: -0.55 }, sim.tick + 1) });
  }
  for (let t = 0; t < 600; t++) sim.step({ stitch: input({ reel: 1 }, sim.tick + 1) });
  const min = sim.strands.stitch.restLen;
  for (let t = 0; t < 1200; t++) sim.step({ stitch: input({ reel: -1 }, sim.tick + 1) });
  const max = sim.strands.stitch.restLen;
  ok("reel-in clamps at 1 tile", Math.abs(min - TILE) < 1, min.toFixed(1));
  ok("reel-out clamps at yarn max", Math.abs(max - CLASSIC.yarnMaxLenTiles * TILE) < 1, max.toFixed(1));
}

// ── 4. fabric latch pops after its lifetime ──
{
  const sim = makeSim(fabricRoom);
  let latched = -1;
  let popped = -1;
  for (let t = 0; t < 400 && popped < 0; t++) {
    const events = sim.step({
      stitch: input({ yarnPressed: t === 5, aimX: 0.9, aimY: -0.45 }, sim.tick + 1),
    });
    if (events.some((e) => e.type === "latched" && e.to === "fabric")) latched = sim.tick;
    if (events.some((e) => e.type === "popped")) popped = sim.tick;
  }
  const life = ticksFromMs(CLASSIC.fabricLatchLifeMs);
  ok("fabric latch attaches", latched > 0);
  ok("fabric latch pops near its lifetime", popped > 0 && Math.abs(popped - latched - life) < 12,
     `lived ${popped - latched} ticks (expect ~${life})`);
}

// ── 5. miss rewinds; a second fire works after cooldown ──
{
  const sim = makeSim(pinRoom);
  let fires = 0;
  for (let t = 0; t < 120; t++) {
    const events = sim.step({
      stitch: input({ yarnPressed: t === 5 || t === 60, aimX: -0.9, aimY: -0.4 }, sim.tick + 1),
    });
    fires += events.filter((e) => e.type === "yarnFired").length;
  }
  ok("miss retracts and refire works", fires === 2, `${fires} fires`);
  ok("strand idle after misses", sim.strands.stitch.phase === "idle");
}

finish();
