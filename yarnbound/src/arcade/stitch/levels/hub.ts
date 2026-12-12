import type { LevelDef } from "../sim/world/level";

/**
 * The Hub — Sewing Circle (§6.2). Pack kiosk, slider board, island
 * doors, no combat: no needles, no water, no moths, no scissors. The
 * only verbs here are walking, hopping, and one pin to fidget on while
 * the other player reads the board.
 *
 * The three looms are doors in fiction only. parseLevel marks the
 * rightmost one `finish`, and the cabinet has no hub-specific handling:
 * touching it ends the hub "run" the way touching any finish loom ends
 * an island. Which island you enter is still the Island setting on the
 * cabinet, not the door you walk into. Left to right the doors read as
 * Hem, Bias, and the road that has no island on it yet; wiring them to
 * actually load an island is a cabinet change, not a level change.
 *
 * One screen and a half wide so the camera has somewhere to drift.
 */
export const HUB: LevelDef = {
  id: "hub",
  name: "Sewing Circle",
  agentModeHint: "follow",
  signs: {
    12: "Repair Cat. Packs and thread.",
    21: "Slider board. Argue with the numbers.",
    30: "Island 0 — Hem.",
    36: "Island 1 — Bias.",
    42: "East. Unwoven. Come back later.",
  },
  grid: [
    // 48 cols x 23 rows — a room with a roof, not a strip with sky.
    "................................................",
    "................................................",
    "################################################",
    "################################################",
    "##............................................##",
    "##............................................##",
    "##............................................##",
    "##............................................##",
    "##......................P.....................##",
    "##............................................##",
    "##............................................##",
    "##............................................##",
    "##..................ooo.......................##",
    "##................-------.....................##",
    "##............................................##",
    "##.........ooo................................##",
    "##..Z.S...#####...............................##",
    "##........#####...............L.....L.....L...##",
    "################################################",
    "################################################",
    "################################################",
    "################################################",
    "################################################",
  ],
};
