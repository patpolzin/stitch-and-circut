import type { PackManifest } from "./types";

/**
 * Stockinette — the default (Table 5.1: warm wool, cream and rust).
 *
 * This is the pack the game is tuned against: chunky stitches, a high
 * nap so ground reads as knitted rather than as a flat square, and a
 * rust strand that sits loudly on top of every tan tile it crosses.
 */
export const STOCKINETTE: PackManifest = {
  id: "stockinette",
  name: "Stockinette",
  mood: "Default handmade — warm wool, cream and rust",
  palette: {
    knit: ["#3f2a22", "#6f4632", "#a9714a", "#e0c39c"],
    sky: ["#f6e6cd", "#ebd0ab", "#d8ae83", "#a97a5b"],
    yarnStitch: "#e2653a",
    yarnCircuit: "#2f97a8",
    copper: "#c97a34",
    // Deliberately outside the wool family. A crimson closer to rust
    // reads as a warm accent, and a needle tip must never be mistaken
    // for Stitch's own thread.
    hazard: "#e0245e",
    outline: "#241812",
    loom: "#f0b54a",
    pin: "#d3a64a",
    colorblind: { yarnStitch: "#ff8c1a", yarnCircuit: "#3d7dff" },
  },
  // Chunky is the point: a 4px stitch cell at full scale, wandering
  // enough that no two rows line up into a machine grid.
  knitParams: { stitchScale: 1, rowJitter: 0.35, napAlpha: 0.16 },
  audio: { chirpBaseHz: 392, humHz: 110 },
};
