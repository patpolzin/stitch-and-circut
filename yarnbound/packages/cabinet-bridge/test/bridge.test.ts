import { describe, expect, it } from 'vitest';
import {
  attachCabinetHost,
  BRIDGE_MARKER,
  BRIDGE_PROTOCOL_VERSION,
  connectCabinet,
  isBridgeMessage,
  isFramed,
  majorOf,
  versionsCompatible,
  type CabinetSession,
} from '../src/index.js';

type Listener = (ev: { data: unknown; source: unknown }) => void;

interface FakeWindow {
  listeners: Set<Listener>;
  other: FakeWindow;
  addEventListener(type: 'message', l: Listener): void;
  removeEventListener(type: 'message', l: Listener): void;
  postMessage(data: unknown, targetOrigin: string): void;
}

/**
 * Two linked fake windows with real-browser semantics: `w.postMessage(d)`
 * dispatches on w's OWN listeners, with `source` = the opposite window
 * (the poster). The hall posts into the game window and vice versa.
 */
function fakeWindowPair(): { hall: FakeWindow; game: FakeWindow } {
  function make(): FakeWindow {
    const w: FakeWindow = {
      listeners: new Set(),
      other: undefined as unknown as FakeWindow,
      addEventListener: (_, l) => w.listeners.add(l),
      removeEventListener: (_, l) => w.listeners.delete(l),
      postMessage: (data) => {
        // postMessage is async in the real world; queueMicrotask mimics that.
        queueMicrotask(() => {
          for (const l of [...w.listeners]) l({ data, source: w.other });
        });
      },
    };
    return w;
  }
  const hall = make();
  const game = make();
  hall.other = game;
  game.other = hall;
  return { hall, game };
}

const session: CabinetSession = {
  sessionToken: 'tok-1',
  matchId: 'match-1',
  gameId: 'fourdrop',
  playerId: 'player-1',
  playerName: 'Pat',
  seed: 7714,
  seats: [
    { id: 'seat-a', kind: 'human', playerId: 'player-1' },
    { id: 'seat-b', kind: 'agent', name: 'Minimax' },
  ],
};

describe('protocol', () => {
  it('parses majors and compares compatibility on major only', () => {
    expect(majorOf('1.4.2')).toBe(1);
    expect(versionsCompatible('1.0.0', '1.9.9')).toBe(true);
    expect(versionsCompatible('1.0.0', '2.0.0')).toBe(false);
    // Garbage from the wire must produce a mismatch, never an exception
    // inside a message listener.
    expect(majorOf('nope')).toBe(-1);
    expect(versionsCompatible('nope', '1.0.0')).toBe(false);
    expect(versionsCompatible('nope', 'nope')).toBe(false);
  });

  it('ignores non-bridge messages', () => {
    expect(isBridgeMessage({ type: 'HELLO' })).toBe(false);
    expect(isBridgeMessage(null)).toBe(false);
    expect(isBridgeMessage({ [BRIDGE_MARKER]: true, type: 'HELLO', version: '1.0.0' })).toBe(true);
  });

  it('detects framing', () => {
    const self = {};
    expect(isFramed({ parent: self, self })).toBe(false);
    expect(isFramed({ parent: {}, self })).toBe(true);
  });
});

describe('handshake and play', () => {
  it('completes BOOT→HELLO→READY and delivers every client message', async () => {
    const { hall, game } = fakeWindowPair();
    const seen: string[] = [];
    const events: unknown[] = [];
    const scores: unknown[] = [];

    attachCabinetHost(hall, game, session, {
      onReady: () => seen.push('READY'),
      onStarted: () => seen.push('STARTED'),
      onMatchEvent: (e) => events.push(e),
      onScoreReport: (r) => scores.push(r),
      onEnded: () => seen.push('ENDED'),
      onExit: () => seen.push('EXIT'),
    });

    const client = await connectCabinet({ hostWindow: hall, listenOn: game });
    expect(client.session).toEqual(session);

    client.ready();
    client.started();
    client.matchEvent({ type: 'arcade.match.move', seatId: 'seat-a', data: { column: 3 } });
    client.reportScore({ score: 120, meta: { mode: 'solo' } });
    client.ended({ score: 120 });
    client.exit();
    await new Promise((r) => setTimeout(r, 0));

    expect(seen).toEqual(['READY', 'STARTED', 'ENDED', 'EXIT']);
    expect(events).toEqual([{ type: 'arcade.match.move', seatId: 'seat-a', data: { column: 3 } }]);
    expect(scores).toEqual([{ score: 120, meta: { mode: 'solo' } }]);
  });

  it('host rejects a major-version mismatch loudly and never sends HELLO', async () => {
    const { hall, game } = fakeWindowPair();
    let mismatch: string | undefined;
    const helloOrError = new Promise((resolve) => {
      game.addEventListener('message', (ev) => {
        if (isBridgeMessage(ev.data) && (ev.data.type === 'ERROR' || ev.data.type === 'HELLO')) {
          resolve(ev.data);
        }
      });
    });
    attachCabinetHost(hall, game, session, {
      onVersionMismatch: (v) => (mismatch = v),
    });

    // A future game speaking major 2 boots against a major-1 host.
    hall.postMessage({ [BRIDGE_MARKER]: true, version: '2.0.0', type: 'BOOT' }, '*');

    const reply = (await helloOrError) as { type: string; code?: string };
    expect(reply.type).toBe('ERROR');
    expect(reply.code).toBe('VERSION_MISMATCH');
    expect(mismatch).toBe('2.0.0');
  });

  it('client rejects a HELLO from an incompatible host', async () => {
    const { hall, game } = fakeWindowPair();
    // Hand-rolled future host at major 2.
    hall.addEventListener('message', (ev) => {
      if (isBridgeMessage(ev.data) && ev.data.type === 'BOOT') {
        game.postMessage(
          { [BRIDGE_MARKER]: true, version: '2.0.0', type: 'HELLO', session },
          '*',
        );
      }
    });
    await expect(
      connectCabinet({ hostWindow: hall, listenOn: game, timeoutMs: 500 }),
    ).rejects.toThrow(/version mismatch/);
  });

  it('client times out when no host answers', async () => {
    const { hall, game } = fakeWindowPair();
    await expect(
      connectCabinet({ hostWindow: hall, listenOn: game, timeoutMs: 30 }),
    ).rejects.toThrow(/no HELLO/);
  });

  it('handshake completes when the host attaches AFTER the game boots', async () => {
    // Mount order is not guaranteed: a cached game bundle can BOOT before
    // the hall's async match setup attaches the host. BOOT retry covers it.
    const { hall, game } = fakeWindowPair();
    const pending = connectCabinet({
      hostWindow: hall,
      listenOn: game,
      timeoutMs: 1000,
      bootRetryMs: 20,
    });
    await new Promise((r) => setTimeout(r, 60)); // first BOOT long gone
    attachCabinetHost(hall, game, session);
    const client = await pending;
    expect(client.session).toEqual(session);
  });

  it('host ignores bridge-shaped messages from unrelated windows', async () => {
    const { hall, game } = fakeWindowPair();
    const stranger = {};
    let readies = 0;
    attachCabinetHost(hall, game, session, { onReady: () => readies++ });

    // Same shape, wrong source: dispatch directly on the hall's listeners.
    for (const l of [...hall.listeners]) {
      l({
        data: { [BRIDGE_MARKER]: true, version: BRIDGE_PROTOCOL_VERSION, type: 'READY' },
        source: stranger,
      });
    }
    await new Promise((r) => setTimeout(r, 0));
    expect(readies).toBe(0);
  });
});
