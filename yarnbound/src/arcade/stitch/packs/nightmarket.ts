import type { PackManifest } from "./types";

/**
 * Night Market — Table 5.1's festival option: lanterns, indigo dye, gold
 * thread.
 *
 * The loosest weave of the three, with the highest jitter: hand-dyed
 * indigo is uneven on purpose. Everything readable (strand, pin, loom)
 * is pushed toward lantern-gold so silhouettes survive the dark ground.
 */
export const NIGHT_MARKET: PackManifest = {
  id: "nightmarket",
  name: "Night Market",
  mood: "Festival optional — lanterns, indigo dye, gold thread",
  palette: {
    knit: ["#141032", "#2a2260", "#463a8e", "#8378c9"],
    sky: ["#0b0820", "#15113c", "#221a52", "#392768"],
    yarnStitch: "#ffb347",
    yarnCircuit: "#65c7ff",
    copper: "#e8b04b",
    hazard: "#ff4f7d",
    outline: "#06051a",
    loom: "#ffd76e",
    pin: "#e8c46a",
    colorblind: { yarnStitch: "#ffab2e", yarnCircuit: "#6fb4ff" },
  },
  knitParams: { stitchScale: 1.15, rowJitter: 0.5, napAlpha: 0.22 },
  audio: { chirpBaseHz: 466.16, humHz: 98 },
};
