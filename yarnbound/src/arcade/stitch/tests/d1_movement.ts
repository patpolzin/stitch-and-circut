import { TILE } from "../sim/core/constants";
import type { LevelDef } from "../sim/world/level";
import { finish, makeSim, ok, runScript } from "./harness";

/**
 * D1 exit test — the Mario dialect (M03.1, metrics M06.4).
 */

const flat: LevelDef = {
  id: "box",
  name: "flat",
  grid: [
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "........................................",
    "..S.....................................",
    "########################################",
    "########################################",
  ],
};

function gapLevel(gap: number): LevelDef {
  const left = "#".repeat(14);
  const right = "#".repeat(40 - 14 - gap);
  return {
    id: "box",
    name: `gap${gap}`,
    grid: [
      "........................................",
      "........................................",
      "........................................",
      "........................................",
      "..S.....................................",
      left + ".".repeat(gap) + right,
      left + ".".repeat(gap) + right,
      left + ".".repeat(gap) + right,
      left + ".".repeat(gap) + right,
      left + "^".repeat(gap) + right,
      "########################################",
      "########################################",
    ],
  };
}

const ledge: LevelDef = {
  id: "box",
  name: "ledge",
  grid: [
    "........................................",
    "........................................",
    "........................................",
    "..S.....................................",
    "########................................",
    "########................................",
    "########................................",
    "########................................",
    "########................................",
    "########################################",
  ],
};

const oneWay: LevelDef = {
  id: "box",
  name: "oneway",
  grid: [
    "........................................",
    "..S.....................................",
    "........................................",
    "..----..................................",
    "........................................",
    "........................................",
    "########################################",
  ],
};

// ── 1. full-hop apex 4–5 tiles ──
{
  const sim = makeSim(flat);
  const startY = sim.bodies.stitch.pos.y;
  let minY = startY;
  runScript(sim, [{ until: 120, input: { jumpHeld: true } }], 120, (s) => {
    minY = Math.min(minY, s.bodies.stitch.pos.y);
  });
  const apexTiles = (startY - minY) / TILE;
  ok("full hop apex in [4,5] tiles", apexTiles >= 4 && apexTiles <= 5, apexTiles.toFixed(2));
}

// ── 2. short hop < 2.5 tiles ──
{
  const sim = makeSim(flat);
  const startY = sim.bodies.stitch.pos.y;
  let minY = startY;
  runScript(
    sim,
    [
      { until: 3, input: { jumpHeld: true } },
      { until: 90, input: {} },
    ],
    90,
    (s) => {
      minY = Math.min(minY, s.bodies.stitch.pos.y);
    },
  );
  const apexTiles = (startY - minY) / TILE;
  ok("short hop apex < 2.5 tiles", apexTiles < 2.5 && apexTiles > 0.5, apexTiles.toFixed(2));
}

// ── 3. gap clearance: 4 yes, 6 no ──
for (const [gap, want] of [
  [4, true],
  [6, false],
] as const) {
  const sim = makeSim(gapLevel(gap));
  let died = false;
  let landedFar = false;
  let jumped = false;
  for (let t = 0; t < 400 && !landedFar && !died; t++) {
    const k = sim.bodies.stitch;
    // Full run-up; jump exactly at the lip of the gap.
    const atEdge = !jumped && k.grounded && k.pos.x + 14 >= 14 * TILE - 4;
    if (atEdge) jumped = true;
    const events = sim.step({
      stitch: {
        tick: sim.tick + 1,
        axisX: 1,
        jumpPressed: atEdge,
        jumpHeld: true,
        yarnPressed: false,
        yarnHeld: false,
        reel: 0,
        crouch: false,
        ping: false,
        aimX: 0,
        aimY: 0,
      },
    });
    if (events.some((e) => e.type === "doomed")) died = true;
    if (k.grounded && k.pos.x > (14 + gap) * TILE && k.pos.y < 6 * TILE) landedFar = true;
  }
  ok(
    `${gap}-tile gap ${want ? "cleared" : "not cleared"}`,
    want ? landedFar && !died : !landedFar,
    `landed=${landedFar} died=${died}`,
  );
}

// ── 4. coyote: 4 ticks after the ledge works, 7 does not ──
function coyoteTrial(delayTicks: number): boolean {
  const sim = makeSim(ledge);
  // Run right off the ledge; note the tick the ground disappears, then
  // jump `delayTicks` later.
  let leftGround = -1;
  let jumped = false;
  for (let t = 0; t < 240; t++) {
    const k = sim.bodies.stitch;
    const wasGrounded = k.grounded;
    const tick = sim.tick + 1;
    const wantJump = leftGround > 0 && sim.tick === leftGround + delayTicks && !jumped;
    if (wantJump) jumped = true;
    const events = sim.step({
      stitch: {
        tick,
        axisX: 1,
        jumpPressed: wantJump,
        jumpHeld: wantJump,
        yarnPressed: false,
        yarnHeld: false,
        reel: 0,
        crouch: false,
        ping: false,
        aimX: 0,
        aimY: 0,
      },
    });
    if (wasGrounded && !sim.bodies.stitch.grounded && leftGround < 0) {
      leftGround = sim.tick;
    }
    if (events.some((e) => e.type === "jumped")) return true;
  }
  return false;
}
ok("coyote jump at +4 ticks succeeds", coyoteTrial(4));
ok("coyote jump at +7 ticks fails", !coyoteTrial(7));

// ── 5. jump buffer: press 5 ticks before landing fires on landing ──
{
  const sim = makeSim(flat);
  // Get airborne with a full hop and wait until falling.
  runScript(sim, [{ until: 12, input: { jumpHeld: true } }], 12);
  while (sim.bodies.stitch.vel.y <= 0) sim.step({});
  // Press jump while still ~5+ ticks from the floor.
  let pressed = false;
  let rejumped = false;
  for (let t = 0; t < 200 && !rejumped; t++) {
    const k = sim.bodies.stitch;
    const ticksToFloor = k.vel.y > 0 ? ((9 * TILE - (k.pos.y + 18)) / k.vel.y) * 60 : 99;
    const press = !pressed && !k.grounded && ticksToFloor < 5 && ticksToFloor > 3;
    if (press) pressed = true;
    const events = sim.step({
      stitch: {
        tick: sim.tick + 1,
        axisX: 0,
        jumpPressed: press,
        jumpHeld: false,
        yarnPressed: false,
        yarnHeld: false,
        reel: 0,
        crouch: false,
        ping: false,
        aimX: 0,
        aimY: 0,
      },
    });
    if (pressed && events.some((e) => e.type === "jumped")) rejumped = true;
  }
  ok("buffered jump fires on landing", rejumped);
}

// ── 6. crouch drops through a one-way ──
{
  const sim = makeSim(oneWay);
  // settle on the platform first
  runScript(sim, [{ until: 30, input: {} }], 30);
  const onPlatform = sim.bodies.stitch.grounded && sim.bodies.stitch.pos.y < 3.5 * TILE;
  runScript(sim, [{ until: 60, input: { crouch: true, jumpHeld: true } }], 40);
  const droppedThrough = sim.bodies.stitch.pos.y > 4 * TILE;
  ok("crouch+jump drops through one-way", onPlatform && droppedThrough,
     `on=${onPlatform} through=${droppedThrough}`);
}

// ── 7. determinism smoke ──
{
  const script = [
    { until: 60, input: { axisX: 1 as const, jumpHeld: true } },
    { until: 120, input: { axisX: -1 as const } },
    { until: 300, input: { axisX: 1 as const, jumpHeld: true } },
  ];
  const a = makeSim(flat);
  const b = makeSim(flat);
  runScript(a, script, 300);
  runScript(b, script, 300);
  ok("same seed + script ⇒ identical hash", a.hash() === b.hash(), `${a.hash()} vs ${b.hash()}`);
}

finish();
