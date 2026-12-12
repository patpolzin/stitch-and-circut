# First ten minutes on a phone profile

Two fresh Pixel 7 Chromium contexts, 412 × 839 CSS pixels, seed
`yarnbound-2026`, 12 December 2026 UTC. Each used a real ten-minute wall
clock. The script reads the text hook and sends pointer events to the
visible touch controls, including simultaneous contacts. It knows where
the gaps are. Course durations are 60 Hz simulation ticks. Navigation,
menus and pauses count toward elapsed time. Frame load and input sampling
vary, so these runs compare the same strategy with different timings.

## First visit

The first catch happened at 3.92 s on the original run and 4.80 s on the
repair. This is the first observable partner moment. **Time to fun remains
unknown.** A human needs to say whether the catch felt good. Both Meadow
clears used only the movement and jump subset of the three controls.
The follow-up took 20.90 s from navigation, including 18.78 s of active
play, and banked one spool. The first successful ring latch came in
Brassleaf at 28.76 s. The script also exercises a ring in Spoolworks.

The Sewing Circle showed Pip's repaired hem, the Field star story and
Nettle’s request to find two secret rooms. Those give a specific next goal.
The script selected the next course, daily, remixes and trials by design.
Human return intent and unguided discovery are open questions.

## Why measuring deaths alone would have missed a blocker

The first run on the cabinet build lasted 600.93 s with 563.05 s of
simulation, zero deaths and 22 clears. In two additional Spoolworks
attempts the bot timed out after a minute at the far lip around x=633.
Each timeout logged 106 catches without progress. The other 22 runs
recorded 17 catches. Counting 229 rescues as a success would obscure a
two-minute stall. The first six-course clear took 257.69 s.

The repair gives Stitch clearance above the lip before returning the line
to slack. Three deterministic timing variants check the raw catch count,
release, loom and absence of deaths. Both browser profiles also exercised
the original timing, two tabs contending for a daily and a preserved
adventure checkpoint. The new journey counter groups a catch and subsequent
save in the same fall. The internal score's saves field counts recoveries
from the doomed state separately from an early buddy catch.

## Repaired campaign

| Course | Ticks | Elapsed at finish | Circuit catches | Deaths |
| --- | ---: | ---: | ---: | ---: |
| Buttonwood Meadow | 1,127 | 20.90 s | 1 | 0 |
| Brassleaf Canopy | 1,274 | 47.18 s | 0 | 1 |
| The Spoolworks | 1,205 | 68.55 s | 1 | 0 |
| Lantern Threadway | 1,246 | 90.46 s | 0 | 0 |
| Two of a Kind | 1,312 | 113.47 s | 0 | 0 |
| The Grand Tapestry | 1,367 | 137.37 s | 0 | 0 |

One death occurred on Brassleaf at tick 400 near world coordinates
(926.77, 294.58), around column 58. The bot continued from the checkpoint.
The first daily was The Grand Tapestry at 161.89 s. The ten-minute rerun
used the e7856d7 gameplay revision. Later work added the duet drop relay,
adaptive score and diagnostics. The final build got separate browser and
replay checks. See the [frame measurements](YARNBOUND-PERFORMANCE.md) and
[hardware checklist](./YARNBOUND-DEVICE-QA.md).

### All ten minutes

The repaired run lasted 600.00 s, including 33,473 active ticks (557.88 s).
It completed six campaign courses, one first-attempt daily, ten Meadow
remixes and ten Meadow trials. A further remix was in progress at cutoff.
There were **27 clears, no timeouts, one death (0.108 per active minute),
23 distinct Circuit catches and no page errors**. Two catches came during
the six-course campaign and the rest came from repeating the Meadow dip.
This is 2.47 catches per active minute for this particular script. Its
habit of running through that dip overrepresents rescues.

The last completed run's rolling 3,600 samples showed a 16.7 ms median
frame interval and 33.4 ms p95, including 158 intervals over 34 ms.
Callback work p95 was 3.7 ms. Heavy parallel tests ran during this session.
The shorter isolated measurements and this longer sample answer different
questions. Neither can certify sustained 60 fps on a real phone.
