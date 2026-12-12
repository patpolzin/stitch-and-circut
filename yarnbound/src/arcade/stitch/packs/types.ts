/**
 * A pack is the replaceable surface (§5.1–5.2): palette, knit parameters,
 * two audio anchors, and a slot for drop-in art. The stable core is verbs
 * + pins + two bodies; everything in here is allowed to be argued about.
 *
 * Deliberately data-only — no DOM, no canvas, no loader. `packs/` is
 * imported by the headless smoke test as well as by the renderer, so a
 * manifest must be inspectable without a browser.
 */
export interface PackManifest {
  id: string;
  name: string;
  mood: string;
  palette: {
    /** 3–4 wool tones, dark → light. [0] is the valley, [last] the nap. */
    knit: string[];
    /** Exactly 4 parallax band colors, far → near. [0] is the backdrop. */
    sky: string[];
    /** Table 2.1 readability: Stitch stays warm, Circuit stays cool. */
    yarnStitch: string;
    yarnCircuit: string;
    copper: string;
    hazard: string;
    outline: string;
    loom: string;
    pin: string;
    /**
     * §5.4 — the same two strands on an orange/blue axis, which survives
     * deuteranopia where warm/cool red-green does not.
     */
    colorblind: { yarnStitch: string; yarnCircuit: string };
  };
  knitParams: {
    /** Stitch cell size relative to a 4px base. <1 is a tighter weave. */
    stitchScale: number;
    /** 0–1. How far each knit row wanders off the column grid. */
    rowJitter: number;
    /** 0–1. Strength of the light catching the top of each stitch. */
    napAlpha: number;
  };
  audio: {
    /** Root of the agent's per-mode chirp ladder (§7.3). */
    chirpBaseHz: number;
    /** The Hum — the loom's idle drone. */
    humHz: number;
  };
  /**
   * Reserved URL slots so hand-drawn art can replace a generated texture
   * later without touching the renderer. Keys are Tile names ("Solid",
   * "Needle") or sprite ids ("stitch", "circuit"). Empty in 1.0: art is
   * procedural, and a pack that ships no files cannot ship a bad license.
   */
  textureOverrides?: Partial<Record<string, string>>;
}
