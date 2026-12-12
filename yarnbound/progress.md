# Yarnbound phase journal

Branches stack linearly from 3f4bbc4. Tests use apps/arcade with Node 24.
Named skills absent from the installed catalog are listed per phase. Their
intent is covered manually. No AGENTS.md or progress.md on the three refs.
Only main has CLAUDE.md. Feature README describes a hall design handoff.
Read design sources as context only. Test the actual game, never render mockups.

## 0 · audit
Missing auditing-gameplay-implementation-coverage, smoke-testing-web-games.
Main 188 tests passed with pinned pnpm (default pnpm failed cache/build policy).
Mobile with shared dependencies: 16/16 suites, 553 checks. Polish 924/924.
Pixel 7 profile Chromium 412×839 via temporary in-memory esbuild hook,
same input sampler, seed yarnbound-2026, drawing every 60 ticks. Main paths
1128/1221/1206/1247/1313/1365 ticks, 6 clears, 0 deaths, no yarn required.
No public test hooks yet. Human fun, hardware, online and thermals unverified.
Conflicts: app BRANCH.md and YARNBOUND.md target the alternate hall, not main.
D-A8 stack absent. D-A4 permits reconsideration, no framework mandated.
Wave 1 freeze and PULL instructions describe prior release. Retain separate
lines and legacy controls under the new UI. No Flutter assets used (rights
unverified). Next define measurable design targets.

## 1 · vision
Missing exploring-game-design-space, stress-testing-game-concepts.
Three pillars plus acceptance checked against 6/6 baseline clears. No code
changes or new runs. Tap parks a latch so a short tap remains meaningful.
Next instrument real controls and losses. Enjoyment requires a human.

## 2 · harness
Missing develop-web-game, implementing-gameplay-invariants. Added manual clock
(advanceTime takes over until resumeRealtime), text, first latch/save and death
telemetry, paired replay and last-life guards. 18/18 clears with fresh-AI replay,
8 safety checks, tsc clean. Pixel 7 and iPhone 14 Chromium profiles hash
3652189707 after 61 ticks. 100 ms tap check exposed repeated jump cut; one-tick
response works, fix sustained arc in 4. New idle fixture pinned independently.
Finite scenarios cannot prove every trajectory. Next simplify controls.

## 3 · controls
Missing input-systems, designing-minimal-game-rules, gating-intent-legibility,
mobile-games. Contextual Yarn, accessible toggle, tap and five-second swipe
orders, high contrast and text scaling. Preserved old hardware bindings.
48 layout combinations passed, 5 gesture checks, context tests, tsc and both
Chromium profiles passed including wait/follow. Physical thumbs unverified.
Next give quick taps a useful arc.

## 4 · movement
Missing platformer, physics-tuning, game-feel, camera-systems. 38.48 px tap /
69.72 held, 135 ms coyote, 96 px/s reel. Rejected swing acceleration changes
after falls at x1863 in Spoolworks, kept .60. Fixed toggle cancellation during
flight. Both profiles still airborne at 100 ms. Final 537 Yarnbound checks and
tsc pass. Human comfort unverified. Next improve Circuit.

## 5 · Circuit
Missing game-ai, ai-behavior-trees-utility-ai, dialogue-systems. Added stance,
brace, helmet lift, early grounded catch, pointing, antenna gag and local memory.
3/3 missed dips saved at 2.90 s, clean gap jump 0 assists, 0 deaths to loom.
5 boost and 8 memory checks passed. No guarantee of rescue out of reach.
Enjoyment untested. Next partner routes and boss.

## 6 · courses
Missing level-design, probing-web-game-mechanics, evaluating-gameplay-balance.
Six LDtk IntGrids verified by schema and compile --check. Moving objects and
hub remain TS. LDtk editor not tested. Paired rides initially skipped pockets
in 02/04, moved to approach. All 604 Yarnbound checks pass including 18
secret routes, six ride fixtures and three 980–986 tick deck boss replays.
Boss warning and rest adjust after misses. Next bank sky threads and quests.

## 7 · world
Missing dialogue-systems, rpg. Three original residents, quest letters that
resolve on course completion, six lore swatches, sky-thread banking, homecoming.
Eight book checks, adventure, all 18 optional routes, tsc passed. Animation and
still poses verified in Chromium. No reader feedback yet. Next art and audio.

## 8 · presentation
Missing directing-game-visuals, pixijs-rendering, shader-programming, audio-design,
create-game-assets. Procedural knit and yarn pass, lazy PixiJS WebGL sprite
batch with built-in shaders, Canvas world and fallback. Added dependency notices.
No Flutter reuse. Both Chromium profiles loaded lights, hash 3704193341, tsc,
85 smoke checks and mock audio clock passed. Phone speakers and a full Pixi
world renderer remain unverified or incomplete. Next replay and wardrobe.

## 9 · progression
Missing save-systems. Local Solstice track, no paid path, explicit costs.
Time trial uses clean trail. Daily reservation occurs on start and survives
reload. Special runs preserve the adventure checkpoint. Chromium on both
profiles confirmed practice, first start and retry, wardrobe. 21 daily and
six remix clears, 11 wardrobe + four reservation checks. Local records are
not cross-device or tamper-proof. Next private room authority.

## 10 · rooms
Missing multiplayer. Same-origin ws module with local-only development server,
partner seat selection, per-tick log and client hash check. Pixel 7 Circuit +
iPhone 14 Stitch paused at tick 77 hash 1902564049, resumed and disconnected.
Server tests reject third join and invalid origin. Local trusted LAN preview
only. No production identity, reconnect or WAN measurements. Main requires
mounting module in existing Fastify service. Next cabinet bridge.

## 11 · cabinet
Missing smoke-testing-web-games. Imported exact main bridge, no history merge.
?cabinet=1 binds a framed session to one Buttonwood course. Pixel 7 mock host:
1111 ticks, score 118648, 40 logged events in IndexedDB and worker replay
matched. Wrong source and incompatible major rejected. Solo/local use same log.
Live play remains on window, worker handles verification. Real Fastify trajectory
ingestion, quota and host deploy unverified. Next phone timing and offline.

## 12 · performance
Used engineering-suite-review:performance-optimization. See frame report.
6.5 s runs, 60 Hz JS p95 3.2/6.0 ms. iPhone profile had frame p95 33.4 ms.
30 Hz tier and offline reload passed both. No claim of phone certification.
Ongoing ten-minute journey surfaced repeated Spoolworks catches. Next fix
the loop and check multi-tab persistence before reporting release readiness.

## 13 · release
Missing adversarially-validating-game-repairs, refining-game-prototypes and
game-docs. Used timing regressions, a second ten-minute session, disposable
hall integration, frame timing and an owner checklist. The first journey
stalled twice at the Spoolworks bank. Fixed clearance and release, self-rescue,
offscreen recall, the first Meadow hints, memory location, stale daily starts
and online shelf drops. Added adaptive music and a browser license check.
The former Next lint errors were fixed without dropping assertions.

45/45 suites, 1,201 checks. Six LDtk grids, TypeScript, ESLint on the game,
health, standalone and Next production builds and 16 local-mode checks passed.
The sandbox prevented child tests from starting in one runner invocation.
The standard npm command ran all suites with child processes enabled.
Pixel 7 and iPhone 14 Chromium passed controls, daily contention, resume
preservation and offline solo. Two seats matched at tick 108 and replayed
113 frames after disconnect. The main hall and temporary Fastify store
exported a 52-tick exit without score and a 1,131-tick clear scoring 118,615.
No existing golden or snapshot changed. No source history merged or published.

The repaired [journey](docs/YARNBOUND-JOURNEY.md) lasted 600.00 seconds.
First catch 4.80 s, Meadow 20.90 s, six clears by 137.37 s, 23 catches in all,
one death in Brassleaf (0.108 per active minute), 27 clears, no timeouts.
Pip’s letter and Nettle’s quest were visible. The automation chose the replays.
The final [frame audit](docs/YARNBOUND-PERFORMANCE.md) saw 14/1,151 callbacks
above 10 ms. The release is for review. Next profile the spikes, observe an
uncoached newcomer, test devices and staging and resolve the worker, renderer
and LDtk entity gaps in the [port plan](docs/YARNBOUND-PORT-PLAN.md).

Packaging check — cloned the bundle to a fresh directory and verified Git
objects, npm ci, TypeScript and LDtk. All 25 rebuilt files matched the
offline ZIP byte for byte. Documented local launch and ignored generated
dist output for fresh checkouts. The npm install reported the existing
ESLint 9 deprecation and notices about esbuild and unrs-resolver scripts.

## Standalone game · baseline

The first 14 entries above record the original arcade work. The owner
confirmed patpolzin/stitch-and-circut for a separate review branch. Starting
at its main revision 6f338cc, brought the standalone game from ccdb05c
into yarnbound/ with its LDtk, tests, bridge, offline build and room server.
Excluded the unrelated hall and kept the exact HUD ping function needed
by the original tests. No Flutter assets reused. Built locally, 45 suites
and 1,201 checks passed. Captures showed title overflow on 390×664 and
1280×768. The current controls lost a Jump one tick after release.

No /agents bundle was installed. The owner selected specialist agents and
Game Development Studio. Read the studio, visual debugging and performance
guidance. Its game-dev CLI and capture adapter are absent. Use the game's
own scripted Chromium captures and timing checks. No hardware claims.
Next improve the presentation, swing timing and replay loop together.

## Standalone game · Evergreen review

On codex/yarnbound-evergreen, stacked on the codex/yarnbound-home import.
The dedicated repository has a different history from the arcade branches.
The owner selected this review branch workflow and Game Development Studio
with six specialists. Work stayed in yarnbound/ except for the repository
README link. No main edits, paid service, asset downloads of uncertain
provenance or deployment. The Circuit turnaround informed procedural art.

- Reworked the opening, map, village, backgrounds, characters, pause,
  results and try-on flow. Kept the two local OFL licenses with the build.
  Corrected the hand sockets, compact screens, font serving and quilt grid.
- Added the thumb roll, buffered sling and partner brace. One-tick-late
  crossings rose from 47 to 78 of 126. Duplicate jump events fell from
  78 to zero across 756 probes.
- Added Endless Weave, route links, escalating crossings and relief,
  linked moves, two goal families, a best-five list, continuing at a loom,
  36 collectible patches and three unlocks. Fixed stale records, saved
  goal selection and an order-sensitive comparison of shared saves.
- Hardware-independent evidence is in docs/EVERGREEN.md. The 600.03 s
  scripted Pixel session cleared 27 runs with 22 catches and no deaths.
  First catch 4.37 s and first clear 20.01 s. Six PEARL touch replays
  matched on both phone profiles. The original tests and golden files
  are intact. 51 suites and 1,429 checks passed alongside room, offline
  and hall coverage. A clean build matched the working build manifest.
- Next observe a real first session, test iOS and Android on hardware,
  and trace the 14 slow frames in 1,105 sampled. Physical comfort, time
  to fun, thermal limits and actual retention remain open. The real
  deployment, public room security and remaining D-A8 work are documented
  in the port plan. No public service was enabled.

## Infinite Tapestry · 12 December 2026

The owner requested the complete follow-up pass in the dedicated game
repository on a separate review branch. Work is in yarnbound/ on
codex/yarnbound-tapestry, based on Evergreen 3effce4. This supersedes
the original instruction to branch each arcade phase from gameplay-polish.
No changes to arcade, the Flutter app, golden files or existing assertions.
Game Development Studio guidance and six specialists covered movement,
level routes, guardians, ghost races, expedition play and village. The
unavailable /agents bundle and capture CLI were covered by local simulations,
browser hooks and Playwright as on Evergreen.

- Added precision swings, momentum, team moves, Circuit's favorite moves
  and reactions, six paired routes, six hidden rooms and 18 ribbons.
  Added four guardians with rush, nine village errands, a seasonal garden,
  race links and splits, and a continuing expedition with two paths,
  24 room designs, eight temporary patterns and four weekly rules.
  Classic Endless Weave and adventure saves stay separate.
- The PEARL ring strategy won 24 of 36 comparisons, up from two. All
  48 optional-route simulations cleared without deaths. All 61 suites
  and 1,805 checks passed from a clean archive. Each of the 27 built
  files matched. Touch, solo offline, two-seat room, hall, guardian,
  ghost and ribbon checks passed. An expedition test lost its thread
  on the ground-level entrance. Climbing the safe shelves brought both
  phone profiles to stretch five with matching replays.
- A scripted 600.01 s Pixel 7 visit had 27 clears, 22 catches and one
  death near the Spoolworks press (0.107 per active minute). First save
  3.75 s and Meadow clear 19.38 s. An earlier driver stalled on a rapid
  pointer reversal. Reproduced and corrected. See docs/TAPESTRY.md.
- Next profile 19 frames above 10 ms out of 1,043 and observe newcomers
  on hardware. Human enjoyment, retention, iOS, thermal behavior, remote
  network quality and the full D-A8 migration remain unverified or open.
  No paid APIs, new third-party assets, deployment or merge.

## 2026-12-12 · First swing · codex/yarnbound-first-swing

- Continued Infinite Tapestry at 065445a. Reproduced a held Yarn-to-Jump
  slide on tick 48 that lit Jump but missed the sling. Kept the pending
  slide on its original pointer until the existing jump buffer is spent,
  canceled or used on the first pin catch. No new movement rules, art,
  rooms, checkpoint changes, golden updates or deployment.
- Chromium and WebKit at 390 × 664, DPR 3, showed the first pin unobscured
  for 24 eligible ticks. The fixed launch matched the old on-time control
  for all 252 remaining ticks. Circuit caught Stitch at 4.18 s, zero
  losses. W2971 reached its fork in 901 ticks in both builds and engines.
- Build, 61 suites / 1,823 checks, both phone profiles, room checks and
  the new cross-engine comparison passed. Game-playtest and platformer
  guided the review. No repo rule conflicts.
- [Evidence and five-minute device route](docs/FIRST-SWING.md). WebKit
  host frame pacing is uneven. Verify Safari touch comfort, frame timing
  and enjoyment on hardware. Independent double taps during flight and
  live HUD refresh cadence are unchanged.
