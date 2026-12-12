import type { PackManifest } from "./types";

/**
 * Tracework — Table 5.1's cooler, more 'circuit' surface: teal PCB,
 * copper pads, silk yarn.
 *
 * The weave tightens (silk, not wool) and the nap drops, so the same
 * tiles read as etched board rather than as a sweater. Parallax runs the
 * other way from Stockinette — near layers are *lighter*, like board
 * strata lit from the player's side.
 */
export const TRACEWORK: PackManifest = {
  id: "tracework",
  name: "Tracework",
  mood: "Cooler, more circuit — teal PCB, copper pads, silk yarn",
  palette: {
    knit: ["#062026", "#0d4046", "#17696a", "#4bb3a3"],
    sky: ["#07222a", "#0b3039", "#113f4a", "#17545e"],
    yarnStitch: "#f2a154",
    yarnCircuit: "#38d9c4",
    copper: "#e2934a",
    hazard: "#ff5470",
    outline: "#03161b",
    loom: "#6ef0d6",
    pin: "#d9a441",
    colorblind: { yarnStitch: "#ffa03d", yarnCircuit: "#5aa8ff" },
  },
  knitParams: { stitchScale: 0.85, rowJitter: 0.18, napAlpha: 0.1 },
  audio: { chirpBaseHz: 523.25, humHz: 128 },
};
