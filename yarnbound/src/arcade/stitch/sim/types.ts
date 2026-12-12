/** The two knitted creatures. Stitch leads; Circuit is P2 or the agent. */
export type BodyId = "stitch" | "circuit";
export const BODIES: readonly BodyId[] = ["stitch", "circuit"] as const;
export const other = (b: BodyId): BodyId => (b === "stitch" ? "circuit" : "stitch");
