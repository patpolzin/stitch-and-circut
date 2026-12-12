/** §4.6 — "Keep the lexicon to those four words." */
export const PING_WORDS = ["HOLD", "SWING", "PULL", "DROP"] as const;
export type PingWord = (typeof PING_WORDS)[number];

export interface PingContext {
  partnerFalling: boolean;
  partnerLatched: boolean;
  selfLatched: boolean;
  selfGrounded: boolean;
}

/**
 * Which of the four words a ping means.
 *
 * A ping is one button, so the word has to come from the situation. The
 * order is the priority order: a falling partner outranks everything,
 * because the only ping that matters during a save window is the one
 * asking for the strand.
 */
export function pingWord(ctx: PingContext): PingWord {
  if (ctx.partnerFalling) return "PULL";
  if (ctx.selfLatched && !ctx.selfGrounded) return "SWING";
  if (ctx.partnerLatched) return "HOLD";
  return "DROP";
}
