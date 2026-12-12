import { MENDING_ROOM, type Course } from "./yarnbound";
import type { EncounterDef } from "../sim/world/encounter";

export const BOSS_STORIES = [
  {
    name: "The Tanglekeeper", crest: "Mender’s crest",
    intro: "Three knots have pulled the keeper’s coat too tight. Take the handles together, then jump on the brass cap.",
    after: "The giant took a deep breath for the first time in years. Tomorrow he’ll help untwist the washing lines.",
  },
  {
    name: "The Bobbin Baron", crest: "Brass rose",
    intro: "The mill wheel is turning backwards. Wind it together, then let go of Yarn as the spool passes the gold notch.",
    after: "The mill sang in tune again. The Baron wound the first new bobbin for Circuit’s little blue elbows.",
  },
  {
    name: "The Lantern Moth", crest: "Moon lantern",
    intro: "The night watch has lost three lights in the wind. Raise the lanterns together, then leap through each floating flame.",
    after: "With a light for each bend in the path, the little moths could finally find their way home.",
  },
  {
    name: "The Unraveller", crest: "Tailor’s star",
    intro: "A leaky thimble is spilling stitches faster than the tailor can sew. Open the loom, latch the ring and trace the tears.",
    after: "The tailor patched her thimble with a tiny star. She stitched its twin into the Circle’s quilt.",
  },
] as const;

function room(id: Exclude<EncounterDef["id"], "tanglekeeper">, index: number, theme: Course["theme"]): Course {
  const row = 20, column = 33, x = column * 16 + 8, y = row * 16;
  const grid = Array.from({length: 25}, (_, j) => Array<string>(55).fill(j < row ? "." : "#"));
  grid[19][2] = "Z";
  grid[19][4] = "S";
  grid[19][22] = "L";
  grid[19][50] = "L";
  // Each approach introduces a different silhouette. The uninterrupted floor
  // lets either seat reach either handle even after a failed attempt.
  if (id === "bobbin-baron") {
    grid[20].fill(">", 7, 15);
    grid[16].fill("-", 10, 15);
    grid[15].fill("o", 10, 15);
  } else if (id === "lantern-moth") {
    grid[12][13] = "P";
    [17,15,14,13,14,15,17].forEach((r,i)=>{grid[r][10+i] = "o";});
    grid[12][column] = "P";
  } else {
    // A single pin above the seams keeps contextual aim unambiguous.
    grid[12][column] = "P";
    grid[17].fill("-", 9, 13);
    grid[14].fill("-", 14, 18);
    grid[16].fill("o", 9, 13);
    grid[13].fill("o", 14, 18);
  }
  const story = BOSS_STORIES[index];
  return {
    number: ["","03","04","06"][index], theme, par: 0, subtitle: story.intro,
    level: {
      id: "yarnbound-" + id, name: story.name, yarnbound: true, grid: grid.map(r=>r.join("")),
      encounter: {
        id, pos: {x,y}, pads: [{x:x-80,y:y-9},{x:x+80,y:y-9}],
        sweep: {x:x-48, y:y-8, w:96, h:8},
      },
      cameraZones: [{id, area: {x:x-126,y:y-140,w:252,h:150}, focus:{x,y:y-60}, weight:.65}],
    },
  };
}

/** Order shared with the village, gallery and sequential rush. */
export const BOSSES: Course[] = [
  MENDING_ROOM,
  room("bobbin-baron", 1, "copper"),
  room("lantern-moth", 2, "night"),
  room("unraveller", 3, "night"),
];
