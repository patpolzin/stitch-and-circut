# Bringing Yarnbound to the Cutstone hall

**Decision for review** — keep the game independently built. The existing
hall can launch the cabinet today in a local integration test. Leave the
catalog disabled until the owner approves the remaining release gates.

## Source of truth

Use [patpolzin/stitch-and-circut, codex/yarnbound-tapestry](https://github.com/patpolzin/stitch-and-circut/tree/codex/yarnbound-tapestry/yarnbound).
This review continues from Evergreen at `3effce4`. See the
[playtest report](TAPESTRY.md) for the new modes and compatibility notes.
The dedicated repository starts at its own `main` commit `6f338cc`.
Commit `cb21330` brings the standalone TypeScript game from `ccdb05c` into
`yarnbound/`. The existing Flutter project stays separate. Review this branch
against the dedicated repository's main. Supply the hall with a versioned
static build and its URL. No game source or unrelated histories need to be
merged into the hall.

## Historical arcade branch map

Verified with git merge-base, rev-list and ls-tree. Main 1faabd4 (26 commits)
and gameplay-polish 3f4bbc4 (25) have **no common ancestor**. README.md is the
only shared tracked path at those tips. An unrelated-histories merge would
introduce a second hall, server, identity, catalog, package manager and deploy
stack. Main's CLAUDE.md places this game outside the hall's source tree.

| Ref | What to keep |
| --- | --- |
| main · 1faabd4 | pnpm workspace, Vite/Preact hall, Fastify service, adapter, cabinet bridge, disabled stitch_circuit catalog row |
| feat/stitch-circuit-yarnbound-mobile · d99420b | Next package, workshop, six courses, local play, separate haul and preview. Already included through 48a00a1. |
| feat/stitch-circuit-gameplay-polish · 3f4bbc4 | Seven more commits including the merge, checkpoints, remapping, moving worlds, secrets, Circle, Tanglekeeper, navigation and pointer ownership. Starting point for this work. |
| codex/yarnbound-release | Tip of the fourteen stacked branches listed in [the journal](../progress.md). Source for the independent import. Future game changes live in the dedicated repository. |

Do not cherry-pick the feature history into main. The release includes a
source copy of main's bridge and tsconfig.base.json in efe434d for independent
builds. Main already owns those paths. When updating the contract, diff both
against the chosen main revision and rerun integration before adopting changes.

## Reproduce locally

Use Node 24. From the dedicated review checkout, with a separate Cutstone arcade main checkout and
its frozen dependencies installed using pnpm 10.33.0, run these commands.
Use a clean checkout for packaging so that dist has no stale hashed chunks.

```sh
cd yarnbound
npm ci
npm run check:yarnbound
npm run build:yarnbound
# In separate terminals from yarnbound
python3 -m http.server 4317 --bind 127.0.0.1 --directory dist
npm run rooms:yarnbound
# From another shell in yarnbound, with Chromium installed
export CHROMIUM=/usr/bin/chromium
npm run test:yarnbound:phones
npm run test:yarnbound:rooms
node --import tsx scripts/yarnbound-hall-test.mjs /path/to/main
BOTH=1 node scripts/yarnbound-perf.cjs
node scripts/yarnbound-journey.cjs
```

The standalone build is independent of the arcade shell.
Keep yarnbound/preview, licensing, scripts, public/stitch-yarnbound, the
TypeScript paths and package lock, src/arcade/stitch and src/arcade/engine/rng.ts
in the game checkout. Build from standalone.ts. The Next catalog, API,
session and Workshop wrappers stay outside the entry graph. See the
[license register](../licensing/licenses.json). Ship NOTICE.txt.
Keep all golden fixtures and tests intact.

## Host contract and evidence

1. Serve the complete static dist tree under a dedicated HTTPS game path
   ending in a slash. Serve .woff2 as font/woff2. Preserve the asset paths in sw.js. Set frame-ancestors to the trusted hall and allow its
   origin in the hall frame policy. The game trusts its own origin by default.
   For a distinct origin add `<meta name="hall-origin" content="https://hall.example">`
   to yarnbound/preview/yarnbound.html **before** building. Use the exact
   scheme, host and port, without a path. Verify third-party storage policy.
2. Set cabinetUrl to the directory URL. The hall adds ?cabinet=1. Only a
   framed launch uses the bridge. Check BOOT, HELLO, READY and STARTED, then
   MATCH_EVENT batches. A game is one seeded Buttonwood run with AI Circuit.
   Finish sends SCORE_REPORT once, then ENDED. Exit sends EXIT. Leaving early
   ends without a score. Keep these client scores unranked until server replay
   validation is required. The regular standalone launch retains the full map.
3. The local integration test imports main's actual Cabinet, event batcher,
   bridge and Fastify app. It enables a disposable in-memory row, checks the
   leaderboard, exports /matches/:id/trajectory.jsonl on completion and early
   exit, and verifies the paired inputs and hashes. The mock host also tests
   a wrong sender and incompatible version. Production Caddy, Postgres,
   authentication and distinct origins still need staging verification.
4. Keep storage at the existing origin or provide an explicit export/import
   migration first. The keys are stitch:yarnbound:v2 and its :suspend suffix.
   Local logs append to IndexedDB yarnbound-replays with a storage fallback.
   Test quota exhaustion, previous-version resumes, offline updates and
   recovery before rollout. A move to another origin cannot inherit old saves.
   Keep offline solo on its own service worker scope, separate from rooms.

## Integration work for main

- **Realtime authority.** Both devices already send intents. The server
  steps at 60 Hz and broadcasts actions and hashes. Extract the room handler
  into a versioned game server package for services/arcade-api. Supply the
  simulation and input mapper from the same game revision. Use one upgrade
  dispatcher alongside the existing turn-based /ws route. Route the game's
  same-origin /yarnbound-ws path to that handler through Caddy. Require a
  workspace session and one-use seats, apply limits, handle reconnect and
  persist events to the match store. Confirm clock drift and slow receivers.
  Only then enable the yarnbound-rooms meta on that surface. The local
  server writes private build/yarnbound-matches.jsonl and has no account
  boundary. Never expose the development server to the public network.
- **Architecture.** ADR-A01 D-A8 calls for a worker-hosted core. The same
  deterministic TypeScript engine runs live on the window for solo play,
  in Node for duets and in a worker for replay verification. Move live stepping
  to the worker and prove parity before marking D-A8 complete. PixiJS renders
  light sprites with a Canvas2D world and fallback. Six LDtk IntGrids provide
  terrain. The new routes, optional rooms, guardians and expedition layouts use
  TypeScript alongside the existing IntGrids.
  Complete the renderer and entity migration or record an owner-approved ADR
  amendment. No DDNet source or assets were imported. Treat any future physics
  port in Execution_Plan as a separate change with license review and NOTICE.
- **Promotion.** On an owner-approved main integration branch run
  `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm typecheck` and
  `pnpm -r build`. Test behind the real proxy with the [device checklist](./YARNBOUND-DEVICE-QA.md).
  Only the operator should PATCH /games/stitch_circuit to set cabinetUrl
  and enable the row after approval. To roll back, disable the row and point
  back to the prior immutable build. Preserve saves, logs and offline files
  for installed clients. No main merge, rollout or catalog change was made.
