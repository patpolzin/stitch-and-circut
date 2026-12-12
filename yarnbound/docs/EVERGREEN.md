# Yarnbound · Review evidence

12 December 2026 UTC. Game revision `bf37ad0` on `codex/yarnbound-evergreen`
in `patpolzin/stitch-and-circut`. Earlier arcade reports describe the
pre-import game. See the [release notes](YARNBOUND-RELEASE-NOTES.md)
for controls and the [port plan](YARNBOUND-PORT-PLAN.md) for commands.

## What changed for players

- Roll a thumb from Yarn to Jump to sling. A six-tick window accepts a late
  jump. A successful press is consumed once. A partner sent to a shelf
  can brace there for a helmet jump.
- The title, map, village portraits and wearable previews share the same
  cloth palette. Yarn reaches the drawn hand and spool. Circuit has the
  owner's silver dome, luminous cyan eyes, blue knitwork and antenna at
  80% of Stitch's scale. The shared physics bodies are unchanged.
- Endless Weave recombines authored sections and varies crossings. After
  each clear, take a movement goal or try a higher-paying detour. A choice
  changes the goal on the same route. Circle back for 36 permanent patches,
  three patch gifts, best scores or a friend's route. All rewards are
  cosmetic. There are no global rankings.

## First visit

A fresh Pixel 7 Chromium context ran `scripts/yarnbound-journey.cjs` for
600.03 real seconds with the standard campaign seed. It read the public
hook and sent touch pointers to visible controls. This controller knows
the gaps. It played the integrated redesign before the later art,
bonus readback, menu and warmup fixes. The final game was separately
retested for touch, worker replay, performance, offline play and rooms.

| From navigation | Event |
| --- | --- |
| 1.16 s | Tapped Play adventure |
| 4.37 s | Circuit caught Stitch at tick 188 in Meadow |
| 20.01 s | First clear, one spool, then Pip's letter |
| 27.45 s | First ring latch in Brassleaf |
| 136.12 s | Sixth course finished |
| 600.03 s | 27 clears and a final remix in progress |

The script spent 33,288 ticks, or 9.25 active minutes, in courses. It
recorded **0 deaths per minute** and no loss locations. There were **22
Circuit catches**, one on each visit to Buttonwood Meadow including
repeats, and none on the other five courses. The Journey counter groups a
buddy catch and a subsequent rescue in the same fall. The simulator's
full rescue counter alone misses a catch before unraveling. No page errors.

| First campaign pass | Active seconds | Catches | Spools |
| --- | ---: | ---: | ---: |
| Buttonwood Meadow | 18.77 | 1 | 1 |
| Brassleaf Canopy | 20.43 | 0 | 1 |
| The Spoolworks | 20.05 | 0 | 1 |
| Lantern Threadway | 20.82 | 0 | 0 |
| Two of a Kind | 22.00 | 0 | 1 |
| The Grand Tapestry | 22.83 | 0 | 2 |

After the campaign the script completed a daily run, ten remixes and
ten trials. Pip acknowledged the mended hem and Nettle asked for two
hidden rooms. These are concrete reasons to return. **Time to first fun
and the desire to replay remain unmeasured.** The script has no opinion
and the ten-minute cutoff was imposed. Observe a new player using the
[phone checklist](YARNBOUND-DEVICE-QA.md).

## Targeted tests

The opening swing probe held right for 158 ticks and measured reaching
x ≥ 336. Each row varied nine launch times and fourteen Yarn hold lengths.
The comparison uses the independent import and the new input code.

| Jump after release | Prior crossings / 126 | New crossings / 126 |
| --- | ---: | ---: |
| Same tick | 72 | 73 |
| One tick | 47 | 78 |
| Three ticks | 49 | 75 |
| Five ticks | 57 | 77 |
| Eight ticks | 75 | 75 |
| No jump | 17 | 17 |

Duplicate jumps fell from 78 to zero in 756 probes. These counts
apply only to the scripted timing grid.

- `npm test` verified six LDtk grids, TypeScript and 1,429 checks in 51
  suites. The import had 1,201 checks in 45 suites. No golden replay or
  snapshot was regenerated. All original test suites are retained.
- A separate extended bot sweep completed 972 of 972 routes without a
  death across nine seeded decks of 36, using low, upper and sling paths.
  The checked-in suite traverses a complete deck and also audits the
  late-game geometry from stretch 3,601 onward.
- `npm run test:yarnbound:phones` passed in both Chromium profiles. Six
  touch clears of `?weave=PEARL` took 702 ticks each. Direct earned 635
  points. Jumping for the middle spool linked three moves and earned 1,505.
  Both orientations, six matching worker replays, a harder goal across
  reload, one award per pairing, lower scores and the adventure checkpoint
  were checked. Offline reload worked with 26 cached resources.
- `npm run test:yarnbound:rooms` covered both seats, capacities, validation,
  pauses, holds, disconnects, shelf drops and authoritative match replay.
  The real Cutstone hall and Fastify integration test at `1faabd4` accepted
  early exit and completion, exported JSONL, replayed the inputs and
  checked the leaderboard against a temporary in-memory store.
  These measurements and browser suites used `8426de0`. The subsequent
  change adjusted the singular goal and loss wording. PEARL was cleared
  again on that build and the standalone suite rerun from a clean archive.
- A failing cross-tab test caught comparisons that depended on save field
  order. The code now compares the run values. Hall QA also caught two
  missing font responses. The test host now serves WOFF2 and retains the
  assertion that every response succeeds.

## Browser performance

Local Chromium profiles with 80 ms network latency and 500,000 bytes/s
download. Each row follows a fresh load with 6.5 s of scripted play.
JavaScript time includes game work through draw submission. Each input
row has five samples and excludes physical touch and display latency.

| Profile and target | First play | Frame interval median / p95 | JS median / p95 | Peak JS | JS over 10 ms | Input p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pixel 7 · 60 | 1.76 s | 16.7 / 33.4 ms | 1.8 / 3.6 ms | 51.6 ms | 5 / 324 | 20.7 ms |
| iPhone 14 · 60 | 1.63 s | 16.7 / 16.8 ms | 1.5 / 2.8 ms | 18.3 ms | 5 / 383 | 17.1 ms |
| Pixel 7 · 30 | 1.60 s | 33.3 / 33.4 ms | 1.6 / 3.3 ms | 15.1 ms | 2 / 199 | 16.7 ms |
| iPhone 14 · 30 | 1.60 s | 33.3 / 33.4 ms | 1.4 / 2.9 ms | 21.3 ms | 2 / 199 | 19.7 ms |

The earlier Pixel 7 peak was 128.4 ms. Scenery is now prepared at idle,
the optional sprite pass warms at initialization, reselecting a canvas
size avoids a reset and the HUD reuses unchanged spool markup. A single
repeat cannot attribute the full difference to those changes. **14 of
1,105 frames still exceeded 10 ms.** Check a physical midrange phone and
iOS Safari, test cold starts and trace slow frames before release. Neither
the hardware performance bar nor the human enjoyment bar is signed off.
