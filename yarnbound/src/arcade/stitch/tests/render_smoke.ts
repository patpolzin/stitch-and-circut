import { DEFAULT_PACK_ID, PACKS, PACK_ORDER, packById, withAlpha } from "../packs";
import type { PackManifest } from "../packs/types";
import { finish, ok } from "./harness";

/**
 * Module 07's headless half.
 *
 * A browser is where the drawing happens, but a pack is data, and data
 * can be checked: complete palettes, sane knit parameters, and the two
 * readability contracts the doc actually writes down — Stitch stays warm
 * and Circuit stays cool (Table 2.1), and the strand is separable from
 * the ground it crosses (§3.4's outline rule, §5.4's colorblind rule).
 *
 * Nothing in here touches the DOM. If this file ever needs a canvas, the
 * renderer has leaked out of `client/`.
 */

const HEX = /^#[0-9a-f]{6}$/i;

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function rgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** sRGB relative luminance — the standard curve, so "contrast" here
 *  means what it means everywhere else. */
function luminance(hex: string): number {
  const c = rgb(hex);
  const lin = (v: number): number => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Positive is warm (red-leaning), negative is cool. */
const warmth = (hex: string): number => rgb(hex).r - rgb(hex).b;

/** Plain RGB distance — good enough to ask "could a player mix these up". */
function rgbDistance(a: string, b: string): number {
  const x = rgb(a);
  const y = rgb(b);
  return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b);
}

/** The blue–yellow axis, which deuteranopia leaves intact. */
const blueYellow = (hex: string): number => {
  const c = rgb(hex);
  return c.b - (c.r + c.g) / 2;
};

function allColors(p: PackManifest): [string, string][] {
  const pal = p.palette;
  return [
    ...pal.knit.map((c, i): [string, string] => [`knit[${i}]`, c]),
    ...pal.sky.map((c, i): [string, string] => [`sky[${i}]`, c]),
    ["yarnStitch", pal.yarnStitch],
    ["yarnCircuit", pal.yarnCircuit],
    ["copper", pal.copper],
    ["hazard", pal.hazard],
    ["outline", pal.outline],
    ["loom", pal.loom],
    ["pin", pal.pin],
    ["colorblind.yarnStitch", pal.colorblind.yarnStitch],
    ["colorblind.yarnCircuit", pal.colorblind.yarnCircuit],
  ];
}

// ── 1. the catalog itself ──
{
  ok("three launch packs ship (Table 5.1)", Object.keys(PACKS).length === 3);
  ok("Stockinette is the default", DEFAULT_PACK_ID === "stockinette" && !!PACKS.stockinette);
  ok(
    "every key matches its manifest id",
    Object.entries(PACKS).every(([key, p]) => key === p.id),
  );
  ok(
    "the kiosk order covers every pack",
    PACK_ORDER.length === Object.keys(PACKS).length &&
      PACK_ORDER.every((id) => id in PACKS),
  );
  ok("packById resolves a real pack", packById("tracework").id === "tracework");
  ok("a stale pack id falls back to wool, not a crash", packById("no-such-pack").id === "stockinette");
  ok("withAlpha emits a usable rgba()", withAlpha("#ff8c1a", 0.5) === "rgba(255, 140, 26, 0.5)");
}

// ── 2. every manifest is complete and well-formed ──
for (const pack of Object.values(PACKS)) {
  const pal = pack.palette;
  const tag = pack.id;

  ok(`${tag}: names itself`, pack.name.length > 0 && pack.mood.length > 0);

  const bad = allColors(pack).filter(([, c]) => !HEX.test(c));
  ok(`${tag}: every palette entry is #rrggbb`, bad.length === 0, bad.map(([n]) => n).join(", "));

  ok(`${tag}: 3–4 wool tones`, pal.knit.length >= 3 && pal.knit.length <= 4, `${pal.knit.length}`);
  ok(
    `${tag}: wool runs dark → light`,
    pal.knit.every((c, i) => i === 0 || luminance(c) > luminance(pal.knit[i - 1])),
  );
  ok(`${tag}: four parallax bands`, pal.sky.length === 4, `${pal.sky.length}`);
  ok(
    `${tag}: the four bands are distinct`,
    new Set(pal.sky).size === 4,
  );

  const kp = pack.knitParams;
  ok(`${tag}: stitchScale is a real gauge`, kp.stitchScale > 0.4 && kp.stitchScale <= 2, `${kp.stitchScale}`);
  ok(`${tag}: rowJitter in 0–1`, kp.rowJitter >= 0 && kp.rowJitter <= 1, `${kp.rowJitter}`);
  ok(`${tag}: napAlpha in 0–1`, kp.napAlpha >= 0 && kp.napAlpha <= 1, `${kp.napAlpha}`);

  const au = pack.audio;
  ok(`${tag}: chirp sits in the voice range`, au.chirpBaseHz >= 120 && au.chirpBaseHz <= 2000, `${au.chirpBaseHz}`);
  ok(`${tag}: the Hum is a low drone`, au.humHz >= 40 && au.humHz <= 400, `${au.humHz}`);

  ok(
    `${tag}: texture overrides are URLs or absent (§5.2)`,
    pack.textureOverrides === undefined ||
      Object.values(pack.textureOverrides).every((v) => typeof v === "string"),
  );
}

// ── 3. Table 2.1 readability — warm Stitch, cool Circuit ──
for (const pack of Object.values(PACKS)) {
  const pal = pack.palette;
  const tag = pack.id;
  ok(`${tag}: Stitch's yarn is warm`, warmth(pal.yarnStitch) > 40, `${warmth(pal.yarnStitch)}`);
  ok(`${tag}: Circuit's yarn is cool`, warmth(pal.yarnCircuit) < -40, `${warmth(pal.yarnCircuit)}`);
  ok(
    `${tag}: colorblind pair keeps the same roles`,
    warmth(pal.colorblind.yarnStitch) > 40 && warmth(pal.colorblind.yarnCircuit) < -40,
  );
  // §5.4: the two strands must stay apart for a deuteranope, which means
  // apart on the blue–yellow axis rather than on red–green.
  const split = Math.abs(
    blueYellow(pal.colorblind.yarnStitch) - blueYellow(pal.colorblind.yarnCircuit),
  );
  ok(`${tag}: colorblind pair splits on blue–yellow`, split > 100, split.toFixed(0));
}

// ── 4. §3.4 — the strand is always findable ──
for (const pack of Object.values(PACKS)) {
  const pal = pack.palette;
  const tag = pack.id;
  const ground = pal.knit[2];

  for (const [name, yarn] of [
    ["Stitch", pal.yarnStitch],
    ["Circuit", pal.yarnCircuit],
    ["Stitch (cb)", pal.colorblind.yarnStitch],
    ["Circuit (cb)", pal.colorblind.yarnCircuit],
  ] as const) {
    const c = contrast(pal.outline, yarn);
    ok(`${tag}: outline separates ${name}'s core`, c >= 3, c.toFixed(2));
  }
  // Either the yarn reads against the ground or its outline does — that
  // is the whole reason the outline pass exists.
  const sep = Math.max(contrast(pal.yarnStitch, ground), contrast(pal.outline, ground));
  ok(`${tag}: the outlined strand separates from wool`, sep >= 2, sep.toFixed(2));

  ok(
    `${tag}: the two strands are not the same colour`,
    pal.yarnStitch !== pal.yarnCircuit &&
      pal.colorblind.yarnStitch !== pal.colorblind.yarnCircuit,
  );
  ok(
    `${tag}: outline is the darkest thing in the pack`,
    pal.knit.every((c) => luminance(pal.outline) < luminance(c)),
  );
  // Hazards are always drawn outlined — a needle tip on a steel shaft, a
  // crab shell on a dark body — so the contrast that matters is against
  // the outline, not against wool it never touches directly.
  ok(
    `${tag}: hazard reads against its outline`,
    contrast(pal.hazard, pal.outline) >= 2.5,
    contrast(pal.hazard, pal.outline).toFixed(2),
  );
  // But it must never be confusable with the thread. A warm pack can
  // drift its hazard toward its own rust without noticing.
  const confusion = rgbDistance(pal.hazard, pal.yarnStitch);
  ok(`${tag}: hazard is not Stitch's yarn`, confusion > 60, confusion.toFixed(0));
  // The nap is what draws needle shafts and exposed ledges, so it has to
  // separate from the wool underneath it.
  const nap = contrast(pal.knit[pal.knit.length - 1], ground);
  ok(`${tag}: the nap reads against the wool`, nap >= 2, nap.toFixed(2));
}

finish();
