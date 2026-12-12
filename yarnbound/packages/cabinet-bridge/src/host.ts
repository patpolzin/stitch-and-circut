import {
  BRIDGE_PROTOCOL_VERSION,
  bridgeMessage,
  isBridgeMessage,
  versionsCompatible,
  type BridgeMatchEvent,
  type CabinetSession,
  type ClientToHost,
  type ScoreReport,
} from './protocol.js';

/**
 * The slice of `window` the host helper needs. The real hall passes
 * `window` and `iframe.contentWindow`; tests pass fakes.
 */
export interface MessagePort {
  postMessage(data: unknown, targetOrigin: string): void;
}
export interface MessageListenerTarget {
  addEventListener(type: 'message', listener: (ev: { data: unknown; source: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (ev: { data: unknown; source: unknown }) => void): void;
}

export interface CabinetHostHandlers {
  onReady?(): void;
  onStarted?(): void;
  onMatchEvent?(event: BridgeMatchEvent): void;
  onScoreReport?(report: ScoreReport): void;
  onEnded?(report?: ScoreReport): void;
  onExit?(): void;
  /** A broken game must not break the platform — surface, don't throw. */
  onVersionMismatch?(clientVersion: string): void;
  onError?(code: string, message: string): void;
}

export interface CabinetHostOptions {
  /** Origin the game is served from. Defaults to '*' for same-stack deploys. */
  targetOrigin?: string;
}

/**
 * Attach the hall side of the bridge. Answers the game's BOOT with HELLO
 * (or a loud ERROR on major-version mismatch) and routes every subsequent
 * client message to its handler. Returns a detach function.
 */
export function attachCabinetHost(
  listenOn: MessageListenerTarget,
  gameWindow: MessagePort,
  session: CabinetSession,
  handlers: CabinetHostHandlers = {},
  options: CabinetHostOptions = {},
): () => void {
  const targetOrigin = options.targetOrigin ?? '*';

  const listener = (ev: { data: unknown; source: unknown }) => {
    // Only speak to the mounted game, and only in bridge messages.
    if (ev.source !== gameWindow) return;
    if (!isBridgeMessage(ev.data)) return;
    const msg = ev.data as ClientToHost;

    if (!versionsCompatible(msg.version, BRIDGE_PROTOCOL_VERSION)) {
      gameWindow.postMessage(
        bridgeMessage({
          type: 'ERROR',
          code: 'VERSION_MISMATCH',
          message: `Host speaks cabinet-bridge ${BRIDGE_PROTOCOL_VERSION}, game sent ${msg.version}. Majors must match.`,
        }),
        targetOrigin,
      );
      handlers.onVersionMismatch?.(msg.version);
      return;
    }

    switch (msg.type) {
      case 'BOOT':
        gameWindow.postMessage(bridgeMessage({ type: 'HELLO', session }), targetOrigin);
        break;
      case 'READY':
        handlers.onReady?.();
        break;
      case 'STARTED':
        handlers.onStarted?.();
        break;
      case 'MATCH_EVENT':
        handlers.onMatchEvent?.(msg.event);
        break;
      case 'SCORE_REPORT':
        handlers.onScoreReport?.(msg.report);
        break;
      case 'ENDED':
        handlers.onEnded?.(msg.report);
        break;
      case 'EXIT':
        handlers.onExit?.();
        break;
      case 'ERROR':
        handlers.onError?.(msg.code, msg.message);
        break;
    }
  };

  listenOn.addEventListener('message', listener);
  return () => listenOn.removeEventListener('message', listener);
}
