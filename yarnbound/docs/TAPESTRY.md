# Infinite Tapestry playtest report

12 December 2026 UTC · `patpolzin/stitch-and-circut` ·
`codex/yarnbound-tapestry`. The playable revision is `00daae6`.
This branch builds on [Evergreen](EVERGREEN.md). See the [release notes](YARNBOUND-RELEASE-NOTES.md)
for the controls, [device checklist](YARNBOUND-DEVICE-QA.md) for manual
testing and [hall plan](YARNBOUND-PORT-PLAN.md) for integration.

## Where to start

Play Buttonwood once on the low path. On the second trip, brake at the
striped spindle after the first loom. Circuit powers the mechanism when
nearby. Hold Yarn for 12 ticks and jump to the right. The high route and
the hidden room share an entrance. One rewards speed and the other asks
you to stop and look back. Finishing banks the ribbon and three buttons.

| Course | Mastery route | Hidden room |
| --- | --- | --- |
| Buttonwood Meadow | Daisy Dash | The Seed Library |
| Brassleaf Canopy | Bell Choir | The Wren’s Nest |
| The Spoolworks | Bobbin Express | The Spare Parts Loft |
| Lantern Threadway | Cloud Post | The Paper Moon |
| Two of a Kind | Darning Day | The Button Hospital |
| The Grand Tapestry | Needle Run | The Star Atlas |

The third ribbon in each course rewards a perfect release, at least
three tricks in separate sections, and a clean finish on a fresh Original
stitch run. Swing timing marks use the same test as the physics. A near
miss can still carry you across the gap. Chain bonuses reward movement
without changing core hall scores.

Practice the slingshot, toss, bridge, trampoline, parasol and two-ring
relay in Circle → Playground. With no lit ring, hold Yarn with a friend
close by. The charge ring marks the minimum wind-up. In co-op an idle
partner can decline a toss. A bridge waits for its last rider before
expiring. Circuit remembers repeated moves, falls and finds on the device.
The high five, reaching for a falling friend and napping while both wait
on safe ground are presentation effects.

## What changes on the next run

Infinite Tapestry stitches 24 authored middle passages between shuffled
openings and endings. Pick a perfect-release or two-spool route. Each
choice previews the level geometry. Choose one of three temporary
patterns per loom or skip the tailor. Three fit at once. These change
the expedition only and cannot be bought. There is no fixed final
stretch. Expect repeated passages over a long run. The weekly rotations
are Kite Festival, Button Bloom, Spring Fair and Lantern Night.

Every fourth stretch follows the guardian cycle. A separate Boss rush
times all four and charges five seconds per retry. Jump on the
Tanglekeeper, release at the Bobbin Baron's notch, chase the Lantern
Moth and latch through the Unraveller's tears. Visit them after restoration.
The village includes three homes to repair, seasonal lights, a flower
puzzle, nine friendship flags and a quilt. Secrets, the first Guardian,
cosmetics, checkpoints and the 36-patch classic deck carry over.

Time trials show four split comparisons. Share an optional sampled ghost
in the URL fragment. It contains a path and finish time, with no account
or authentication. The separate paired-input match log is build-specific.
Keep the old game build to verify older recordings after physics changes.
Adventure saves and earned items use the existing local save key.

## Verification

- A fresh archive built with Node 24 and the lockfile passed all 61 suites
  and 1,805 checks, including TypeScript and verification of six LDtk
  IntGrids. All 27 files matched the working build byte for byte. No golden
  or snapshot changes. The offline archive includes the service worker
  and licenses. Its SHA-256 is
  `c51bb74b4f9cb88071330dd5d12c0f0dff2a6c7aca8e55232ef09cbff94590a7`.
- On the 36 PEARL stretches an immediate swing transfer beat the direct
  route 24 times, tied seven and lost five. Previously it won two.
  The updated comparison averaged 12.06 s against 12.31 s, saving 542
  ticks combined. These are two scripted strategies.
- Four seeds × six courses × two optional routes yielded 48 clears,
  zero deaths and matching simulation hashes. On both touch profiles
  Meadow mastery arrived at tick 330 and discovery at 340. Full finishes
  took 19.00 and 20.22 seconds. The album kept both after reload.
- Both Chromium profiles took opposite forks in the weekly challenge,
  resumed after reload, verified the recorded inputs, mended the
  Tanglekeeper on one life and kept Firefly Weave into stretch five.
  An early test lost its thread to the entrance bugs. The successful
  test jumped up the existing safe shelves. The game rules stayed fixed.
- Boss rush took 58.016 seconds per profile with zero deaths and four
  verified recordings each. A 1,152-tick friend trial matched all four
  splits after an offline reload. The two-seat room, disconnect replay,
  cabinet handshake, score, exit and local hall Fastify JSONL tests passed.
  These checks used a development server and local in-memory hall.

## Phone profiles

Chromium with 80 ms latency and a 500,000 byte/s download limit. Times
are milliseconds except the first column of results. Five input samples
per profile and tier measure the event through JavaScript draw completion.
The ten-minute session ran concurrently. These are host timings.

| Profile and tier | Playable (s) | JS median / p95 | Peak | Over 10 ms | Input p95 | Frame interval p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Pixel 7 · 60 | 2.15 | 2.3 / 4.3 | 61.0 | 7 / 288 | 23.1 | 33.4 |
| iPhone 14 · 60 | 1.94 | 1.8 / 3.4 | 26.2 | 5 / 351 | 19.4 | 33.3 |
| Pixel 7 · 30 | 1.97 | 1.9 / 4.5 | 23.4 | 2 / 199 | 34.3 | 33.4 |
| iPhone 14 · 30 | 2.10 | 2.1 / 6.7 | 29.1 | 5 / 205 | 19.2 | 33.4 |

19 of 1,043 game frames exceeded 10 ms. The fast tier missed refreshes.
Profile spikes on midrange hardware before release. Human comfort,
retention, network quality, iOS installation and perceived fun remain
open. The same applies to the D-A8 migration in the port plan.

## First ten minutes

A fresh Pixel 7 Chromium profile played 600.01 wall seconds on the
integrated build before the last reaction and drawing pass. The controller
used the public state hook and pointer events on visible controls.
It knows the gaps. It tapped Play at 0.81 s, recorded the first Circuit
catch at 3.75 s and cleared Meadow at 19.38 s from navigation. It visited
the Circle at 20.45 s, finished the six courses by 134.51 s and cleared
the daily Grand Tapestry by 158.64 s. It then alternated trials and remixes.

| Measure | Observed |
| --- | --- |
| Active game time | 33,602 ticks, 560.03 s |
| Finished | Six campaign, one daily, ten trial, ten remix. One in progress at timeout. |
| Circuit saves | 22 catches, 2.36 per active minute |
| Deaths | One at the Spoolworks press, x 1397, y 302 at tick 585. 0.10 per wall minute or 0.107 per active minute. |
| Browser errors | Zero in the completed session |

The first attempt at the test stalled at a daily copper pad. Reversing
direction with one reused pointer could release the newly pressed key.
The completed session added braking. The checked-in driver also releases
the previous direction first, verified separately in a reproduction.
The early failed session is excluded from the table.

The first catch is a timing proxy. Only a person can say if the moment
felt fun. Ask whether they noticed Circuit and chose a second trip for
the bow, the high path, their best split or a village request. The script
selected its own rematches and stopped on a timer. It cannot measure
voluntary session length or a player's actual reason to return.
