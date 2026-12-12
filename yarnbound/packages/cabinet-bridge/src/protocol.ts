/**
 * Cabinet Bridge protocol — the versioned postMessage contract between the
 * hall (host) and a game mounted in an iframe (client). ADR-A01 D-A1.
 *
 * Compatibility rule: major versions must match; anything else is rejected
 * loudly on both sides of the handshake (an ERROR message plus a thrown /
 * surfaced failure — never a silent fallback).
 *
 * Handshake:
 *   client → host  BOOT   (game loaded, announces its protocol version)
 *   host → client  HELLO  (session token, player, seed, seats)  — or ERROR
 *   client → host  READY  (game accepted the session and can start)
 * Play:
 *   client → host  STARTED | MATCH_EVENT | SCORE_REPORT | ENDED | EXIT
 */

export const BRIDGE_PROTOCOL_VERSION = '1.0.0';

/** Marker present on every bridge message so unrelated postMessages are ignored. */
export const BRIDGE_MARKER = 'cutstone-cabinet-bridge';

export type SeatKind = 'human' | 'agent';

export interface BridgeSeat {
  id: string;
  kind: SeatKind;
  playerId?: string;
  name?: string;
}

/** Everything a game needs to run one cabinet session. */
export interface CabinetSession {
  /** Opaque token the platform minted for this session; echo it in reports. */
  sessionToken: string;
  matchId: string;
  gameId: string;
  /** The local player occupying a seat in this iframe. */
  playerId: string;
  playerName?: string;
  /** Seed for deterministic engines (daily-seed challenges reuse this). */
  seed: number;
  seats: BridgeSeat[];
}

export interface ScoreReport {
  score: number;
  /** Free-form, game-defined detail (mode, track, placement, duration…). */
  meta?: Record<string, unknown>;
}

/** MATCH_EVENT payload — shape-compatible with @cutstone/adapter log entries. */
export interface BridgeMatchEvent {
  type: string;
  seatId?: string;
  data?: unknown;
}

interface Base {
  [BRIDGE_MARKER]: true;
  version: string;
}

export interface BootMessage extends Base {
  type: 'BOOT';
}
export interface HelloMessage extends Base {
  type: 'HELLO';
  session: CabinetSession;
}
export interface ReadyMessage extends Base {
  type: 'READY';
  gameId?: string;
}
export interface StartedMessage extends Base {
  type: 'STARTED';
}
export interface MatchEventMessage extends Base {
  type: 'MATCH_EVENT';
  event: BridgeMatchEvent;
}
export interface ScoreReportMessage extends Base {
  type: 'SCORE_REPORT';
  report: ScoreReport;
}
export interface EndedMessage extends Base {
  type: 'ENDED';
  report?: ScoreReport;
}
export interface ExitMessage extends Base {
  type: 'EXIT';
}
export interface ErrorMessage extends Base {
  type: 'ERROR';
  code: 'VERSION_MISMATCH' | 'BAD_MESSAGE';
  message: string;
}

export type ClientToHost =
  | BootMessage
  | ReadyMessage
  | StartedMessage
  | MatchEventMessage
  | ScoreReportMessage
  | EndedMessage
  | ExitMessage
  | ErrorMessage;

export type HostToClient = HelloMessage | ErrorMessage;

export type BridgeMessage = ClientToHost | HostToClient;

/** Major-version half of the compatibility rule. Never throws — an
 *  unparseable version yields -1, which no real major equals, so garbage
 *  from the wire produces a VERSION_MISMATCH ERROR instead of an exception
 *  inside a message listener. */
export function majorOf(version: string): number {
  const major = Number.parseInt(version.split('.')[0] ?? '', 10);
  return Number.isNaN(major) ? -1 : major;
}

export function versionsCompatible(a: string, b: string): boolean {
  const majorA = majorOf(a);
  return majorA >= 0 && majorA === majorOf(b);
}

export function isBridgeMessage(data: unknown): data is BridgeMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as Record<string, unknown>)[BRIDGE_MARKER] === true &&
    typeof (data as Record<string, unknown>).type === 'string' &&
    typeof (data as Record<string, unknown>).version === 'string'
  );
}

/** Omit that distributes over a union instead of collapsing it. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export type BridgePayload = DistributiveOmit<BridgeMessage, typeof BRIDGE_MARKER | 'version'>;

export function bridgeMessage<T extends BridgePayload>(msg: T): T & Base {
  return { ...msg, [BRIDGE_MARKER]: true as const, version: BRIDGE_PROTOCOL_VERSION };
}
