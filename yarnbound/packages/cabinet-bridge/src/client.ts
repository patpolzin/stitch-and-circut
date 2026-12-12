import {
  BRIDGE_PROTOCOL_VERSION,
  bridgeMessage,
  isBridgeMessage,
  versionsCompatible,
  type BridgeMatchEvent,
  type BridgePayload,
  type CabinetSession,
  type HostToClient,
  type ScoreReport,
} from './protocol.js';
import type { MessageListenerTarget, MessagePort } from './host.js';

export interface CabinetClient {
  session: CabinetSession;
  ready(): void;
  started(): void;
  matchEvent(event: BridgeMatchEvent): void;
  reportScore(report: ScoreReport): void;
  ended(report?: ScoreReport): void;
  exit(): void;
}

export interface ConnectOptions {
  /** Where to post (the hall). Defaults to `window.parent` in a browser. */
  hostWindow?: MessagePort;
  /** Where to listen. Defaults to `window` in a browser. */
  listenOn?: MessageListenerTarget;
  targetOrigin?: string;
  /** Reject the connect promise after this many ms without a HELLO. */
  timeoutMs?: number;
  /** How often BOOT is re-posted until the host answers (see below). */
  bootRetryMs?: number;
  /** Only accept messages from this source. Defaults to the host window,
   *  which in a browser is `window.parent` — exactly what MessageEvent.source
   *  carries for messages the parent posts into this frame. */
  hostSource?: unknown;
}

/** True when running inside an iframe — the precondition for cabinet mode. */
export function isFramed(win: { parent: unknown; self?: unknown } = globalThis as never): boolean {
  return win.parent !== (win.self ?? win);
}

/**
 * Game side of the bridge: post BOOT, await HELLO, hand back a client bound
 * to the session. BOOT is re-posted on an interval until the host answers,
 * because mount order is not guaranteed — a cached game bundle can finish
 * loading before the hall has attached its host listener, and a single BOOT
 * posted into an unlistening window is simply lost. Rejects loudly on
 * version mismatch or timeout — a game should fall back to standalone mode
 * when this rejects.
 */
export function connectCabinet(options: ConnectOptions = {}): Promise<CabinetClient> {
  const host =
    options.hostWindow ?? ((globalThis as { parent?: MessagePort }).parent as MessagePort);
  const listenOn =
    options.listenOn ?? (globalThis as unknown as MessageListenerTarget);
  const targetOrigin = options.targetOrigin ?? '*';
  const timeoutMs = options.timeoutMs ?? 3000;
  const bootRetryMs = options.bootRetryMs ?? 400;
  const hostSource = options.hostSource ?? host;

  if (!host || typeof host.postMessage !== 'function') {
    return Promise.reject(new Error('cabinet-bridge: no host window to connect to'));
  }

  return new Promise<CabinetClient>((resolve, reject) => {
    const postBoot = () => host.postMessage(bridgeMessage({ type: 'BOOT' }), targetOrigin);
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`cabinet-bridge: no HELLO from host within ${timeoutMs}ms`));
    }, timeoutMs);
    const retry = setInterval(postBoot, bootRetryMs);

    const listener = (ev: { data: unknown; source?: unknown }) => {
      if (ev.source !== hostSource) return;
      if (!isBridgeMessage(ev.data)) return;
      const msg = ev.data as HostToClient;

      if (msg.type === 'ERROR') {
        cleanup();
        reject(new Error(`cabinet-bridge: host rejected handshake (${msg.code}): ${msg.message}`));
        return;
      }
      if (msg.type !== 'HELLO') return;

      if (!versionsCompatible(msg.version, BRIDGE_PROTOCOL_VERSION)) {
        host.postMessage(
          bridgeMessage({
            type: 'ERROR',
            code: 'VERSION_MISMATCH',
            message: `Game speaks cabinet-bridge ${BRIDGE_PROTOCOL_VERSION}, host sent ${msg.version}. Majors must match.`,
          }),
          targetOrigin,
        );
        cleanup();
        reject(
          new Error(
            `cabinet-bridge: version mismatch (game ${BRIDGE_PROTOCOL_VERSION}, host ${msg.version})`,
          ),
        );
        return;
      }

      cleanup();
      const send = (m: BridgePayload) => host.postMessage(bridgeMessage(m), targetOrigin);
      resolve({
        session: msg.session,
        ready: () => send({ type: 'READY', gameId: msg.session.gameId }),
        started: () => send({ type: 'STARTED' }),
        matchEvent: (event) => send({ type: 'MATCH_EVENT', event }),
        reportScore: (report) => send({ type: 'SCORE_REPORT', report }),
        ended: (report) => send({ type: 'ENDED', report }),
        exit: () => send({ type: 'EXIT' }),
      });
    };

    const cleanup = () => {
      clearTimeout(timer);
      clearInterval(retry);
      listenOn.removeEventListener('message', listener);
    };

    listenOn.addEventListener('message', listener);
    postBoot();
  });
}
