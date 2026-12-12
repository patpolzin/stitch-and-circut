# The first swing

Infinite Tapestry · 12 December 2026 · Review from `065445a` to `ad6d474`

**Slide onto Jump as the line flies and keep your thumb there.** A slide
that arrives just before the ring catches now launches Stitch on the next
available step. A short Yarn tap still parks the line.

## Five minutes on an iPhone

Use portrait Safari at normal zoom with the toolbar visible, one thumb and
the default layout. Use a fresh test origin or a separate Safari profile so
your existing Adventure and expedition stay intact. Leave the phone clock
alone. Record model, iOS, whether Low Power Mode is on and any warm-up.

To run the review build on trusted Wi-Fi, use Node 24 in `yarnbound/`.
Run `npm ci` then `HOST=192.168.1.20 npm run dev`, substituting your
computer's private Wi-Fi address. Open `http://192.168.1.20:4318/` on the
phone with the same substitution. Stop the local server after testing.
The downloadable static build also works with a private local HTTP server.
This checks the Safari tab. Offline install needs a secure origin.

| Elapsed | Try this | Watch for |
| --- | --- | --- |
| 0–1 min | Choose **Play adventure**. In Buttonwood Meadow hold Right until four chevrons frame the first ring. Lift. Hop, then touch Yarn near the top of the hop. | Can you pick the target before looking down at the controls? A dotted line should meet the lit ring. |
| 1–2 min | Use **Pause → Restart** before the checkpoint. Hop again. Press Yarn and slide straight onto Jump while the line is still flying. Hold until Stitch rises. Repeat once, this time waiting for the line to attach before sliding. | Each continuous slide should launch exactly once. Count misses, late jumps or launches after an interrupted slide. |
| 2–3 min | Go right to the first short wall. Lift, tap Jump, then hold Right again. Walk off the first gap without jumping or attaching Yarn. Keep steering right. | Circuit should brace and catch Stitch. Look for “Safe catch!” and solid ground with zero re-stitches. Note whether you felt safe steering. |
| 3–4 min | Choose **Pause → Title screen → Infinite Tapestry → This week**. Follow the low path. At ledges lift Right, hop, then press Right again. Reach the loom. | Check that taps near Safari’s bottom edge work. Weekly routes change on Monday at 00:00 UTC. |
| 4–5 min | Choose the first pattern and compare both route cards. Pick the left card. Once moving again, open **Pause → Device check** and capture the readout. | Note the first choice you wanted to replay, any moment when Jump lit without a launch and any frame hitch. Record “none” if nothing stood out. |

## Why the first roll failed

On the old build Jump visibly depressed on tick 48 while the line was in
flight. The simulation checked for a jump before connecting the pin at the
end of that tick. The ordinary jump buffer held eight ticks but the sling
needed a new press. At tick 56 the buffer expired. The line stayed attached
until a separate jump on tick 137. Sliding one tick later worked.

The touch interpreter now remembers only the finger that moved from Yarn
onto Jump. It can pass the unspent press through once on a pin catch.
A lift, cancel, lost capture, reversal or spent jump prevents the assist.
The existing movement buffer sets the deadline. The simulation, camera,
Circuit, checkpoint format, level data and art are unchanged.

## One-thumb replay

Playwright Chromium 156.0.8078.79 and WebKit 26.5 used the iPhone 14
portrait profile, 390 × 664 CSS px at 3×. The same button centers in both
engines were Right (101.5, 617.5), Yarn (274.5, 617.5) and Jump (342.5, 617.5).
The repeatable check taps menus and sends touch pointer events to the
displayed controls. An additional Chromium touch-input run waited for real
pointer-move delivery and confirmed capture stayed on Yarn across the gap.

1. Hold Right 22 ticks. Lift 6, Jump 6, lift 6, Yarn 6, cross the gap for one
   tick and stay on Jump from 48 through 64. Move the gap and transfer one
   tick later for the control run. All separate presses have a 100 ms gap.
2. Lift 6, Right 60, lift 6, Jump 6, lift 6, Right 152. Compare tick hashes.
3. In a fresh context play weekly W2971, Whirligig. Alternate Right for
   172, 46, 134 and 250 ticks with a six-tick lift, five-tick hop and
   six-tick lift each time. Finish with 219 right and 12 neutral. Choose
   Firefly Weave, check both fork targets and take Treetop Telegraph.

| Observation | Original | Review |
| --- | --- | --- |
| First eligible ring before casting | Ticks 17–40, no clipped or covered samples | Same 24 samples, center moved from (342,279) to (327,279) |
| Slide on tick 48 | Jump pressed, 8 buffered, line latched | Identical through tick 48 |
| Tick 49, positive Y points down | Still attached, +69 px/s, 7 buffered | Released, −338 px/s, buffer spent |
| Slide on tick 49 | Released at −338 px/s | All 300 simulation hashes match the original control |
| First catch | Tick 251, grounded again by 276 | Same catch at 4.18 s, zero losses |
| First fork | Tick 901, hash 1097747113 | Same hash and next room |

The fixed early roll matched the original well-timed control on **all 252
ticks from 49 through 300** in both engines. On a separate grounded probe,
Right for 15 ticks and Yarn on 16–17 fired on 19 when reachable and latched
on 29. An independent second Yarn tap on 36–37 while a shot from 29 was
still flying stayed attached. A tap on 39–40 after contact released on 41.
That separate gesture remains unchanged.

## Frame timing

The fixed-step test updates the HUD on every advance. In a separate pass
the normal frame loop ran one simulation tick per animation callback with
controlled time and measured host wall intervals. All 300 hashes matched
the fixed-step trace for each build and engine. Long intervals include
browser scheduling, rendering and test readback.

| Engine and build | Intervals over 34 ms | Loop work at 48 / 49 (ms) | Loop work p95 (ms) |
| --- | ---: | ---: | ---: |
| Chromium original | 12 / 300 | 5 / 2 | 4 |
| Chromium review | 7 / 300 | 4 / 2 | 3 |
| WebKit original | 154 / 300 | 6 / 3 | 6 |
| WebKit review | 126 / 300 | 8 / 4 | 8 |

A separate diagnostic timed the scene and lighting calls in memory. On
WebKit their respective p95 costs were 5 and 2 ms on both builds. Chromium
was 3 and 1 ms before, 2 and 1 ms after. The original miss also occurred
with a 26 ms Chromium interval and with unpaced steps. There is no evidence
that a render stall caused that miss. Timing differences across these short
runs do not establish a speed improvement.

With the clock free-running, the review build’s Device check measured
event-to-draw p95 of 3 ms on Chromium and 11 ms on WebKit (seven events
each). WebKit still had 70 of 148 intervals over 34 ms and a 66 ms p95.
Live simulation can take multiple steps per frame. In one Chromium run the
ring lit at tick 17 and the less frequently updated button followed at 22.
Hardware touch latency, display pacing and enjoyment need the iPhone test.

## Reproduce

Build and serve the static preview on loopback port 4317 as in the
[README](../README.md). Install both Playwright browsers locally. From
`yarnbound/` run `npm run test:yarnbound:first-swing`. To check the old
miss too, separately serve the static build of `065445a` on port 4327 and run

```sh
BASE_URL=http://127.0.0.1:4327/ npm run test:yarnbound:first-swing
```

The comparison asserts live simulation hashes without updating fixtures.
The [browser route](../scripts/yarnbound-first-swing.cjs) fixes the date
only inside the isolated test context. `npm test` passed all 1,823 checks
in 61 suites. Both `test:yarnbound:phones` and `test:yarnbound:rooms` passed.
