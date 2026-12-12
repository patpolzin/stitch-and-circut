# Yarnbound · Phone release checklist

**Hardware sign-off is pending.** Start with the [five-minute iPhone route](FIRST-SWING.md)
for the first ring, catch and fork. The [Tapestry report](TAPESTRY.md) covers
the longer Chromium runs. The 60 fps tier still has slow frames. Test Safari on the phones below. Keep the release in review until the
owner has checked the results, including any original device that showed a bug.

| Real phone | Browser | Portrait | Landscape | Installed app | 10 min play |
| --- | --- | --- | --- | --- | --- |
| Recent iPhone | Safari | Pending | Pending | Pending | Pending |
| Older or smaller supported iPhone | Safari | Pending | Pending | Pending | Pending |
| Midrange Android | Chrome | Pending | Pending | Pending | Pending |
| Android with a different refresh rate | Chrome | Pending | Pending | Pending | Pending |

Record the commit, date, phone model, OS, browser version, refresh rate, screen
brightness, initial battery level, charging state, OS power mode and network.
Identify the surface tested (tab, home screen, room or hall). Use a fresh test
profile for first play. Preserve existing profiles and saves for upgrade tests.
Build the standalone game from `yarnbound` with `npm ci` followed by
`node scripts/build-yarnbound-preview.mjs`. The output is `yarnbound/dist/`.

## Observe a first session before showing the controls

Give a newcomer the title screen and ten uninterrupted minutes. Resist steering
them to a ring or a quest. Stop if they want to leave. Time from first play and
note menu and pause intervals separately. Ask afterward when the game first felt
good, what Circuit did, whether that was welcome and what they would do next.
Record their words, including any reason they would stop.

| Observation | Record |
| --- | --- |
| Time to first fun | Player's answer and moment. Separately time the first swing or assist, target under 30 s. |
| Buttonwood Meadow | Time to clear, target under 3 min with move, Jump and Yarn alone. Note any coaching or extra inputs. |
| Deaths | List course, landmark and time for each Stitch re-stitch. Divide by active minutes, target under one per minute. Separate manual retries. |
| Partner | Count distinct falls, catches and safe landings. Count a catch and its follow-up save once. Flag repeated bounces at the same lip, lost steering or a life charged for Circuit. |
| Return | Actual wall and active minutes, first unprompted choice after Meadow, letter or pattern noticed, reason to replay or quit. |

A clean jump should stay clean. If the player never fell, record zero catches.
After the observation, try walking into the shallow dip near the first loom
instead of jumping it. Check for one catch, a readable reaction and a safe
landing while moving forward. Repeat around the first gap in The Spoolworks.
A loop of repeated catches without progress fails this check.

## Endless Weave and the new art

- [ ] Open the title in both orientations. Check the ribbon, hands on the
  ropes, antenna, buttons and safe areas. Repeat with a saved checkpoint,
  Pair phones available, large text and reduced motion.
- [ ] Keep your left thumb moving and roll the right thumb from Yarn onto
  Jump. Look for one sling without a second hop on landing. Try a quick
  lift between buttons and a roll back to Yarn.
- [ ] Open `?weave=PEARL`, compare the direct path with a jump to the middle
  spool and finish. Check the goal, points, patch and two-button award.
  Repeat to confirm the patch pays once. Copy a link and compare layouts.
- [ ] Choose the exploration goal. Return to title, reload and continue.
  Check that the same goal and score return. Lose the thread and verify
  adventure resume still works. Try a fresh weave and an old best score.
- [ ] Preview Wild iris, Bluebird and All together. Locked items must leave
  the balance and equipped gear unchanged. Wear an unlocked piece and check
  title, wardrobe, gameplay and reload. Compare Circuit with the supplied
  visor, cyan eyes, silver shell and knitted joints at phone size.

## Two thumbs and interruptions

- [ ] Open The Sewing Circle → Visit the village. Slide between the arrows,
  above the pad and back. Expect neutral steering outside and movement on return.
  Keep moving while tapping Jump for a hop and holding for a high jump.
- [ ] Tap Yarn at a highlighted ring. A short tap parks the latch. Tap again to
  detach. Hold to reel and lift to let go. Test Jump from the ring. Slide well
  off Yarn during reeling. Climbing should stop without cutting the line.
- [ ] Try the tap-to-reel option. Tap once to climb and again to release.
  Confirm no stuck reel after backgrounding. At the Tanglekeeper, occupy both
  handles and use Yarn to tug. Jump on the open shell. Repeat for three knots.
- [ ] Tap Circuit to wait and again to follow. Swipe from Circuit toward a safe
  shelf. Try another finger on the arrows throughout. Check waiting, bracing,
  the helmet jump and a rescue. Confirm gestures never move Stitch directly.
- [ ] Stress multiple contacts, including two fingers on one action. Release
  movement, Jump and Yarn in different orders. Long-press labels and edges.
  Check pointer ownership, no selection or native callout, and no sticky press.
  Distinguish a ready ring or parked latch from a pressed button.
- [ ] Rotate mid-press, interrupt with a system gesture, open a notification,
  switch apps and lock the screen. Check neutral inputs on return and pause
  after backgrounding. Test touch alongside a held key, remapping, controller
  disconnection, local co-op and keyboard focus in menus.
- [ ] In both orientations check default, mirrored and custom layouts near
  notches and the home indicator. Measure at least 44 CSS px on each axis for
  primary targets and 28 for secondary ones. Check overlap and scroll access
  with larger text. In sunlight and grayscale, identify the aimed ring by shape,
  the next landing, enemy warnings, captions and boss handles.
- [ ] Repeat muted and without vibration. Check visible cues, then restore sound
  and check music, action sounds and volume controls. Try Calmer effects, high
  contrast, captions and Assist mode · Sure footing. Check that hazards still
  give enough warning and an assisted run keeps its exploration rewards.

## Save, install and offline play

- [ ] Use the standalone URL with no query string on a secure test origin.
  Plain HTTP on a LAN address cannot exercise service worker installation.
  Load online, add to Home Screen in Safari or install in Chrome, launch the
  icon online once and allow caching to finish. Check the icon and safe areas.
- [ ] Collect a spool and reach a loom. Background mid-control, close the app,
  enable airplane mode and relaunch from the icon. Resume at a safe checkpoint
  with treasures intact. Play through a finish offline, reopen and check the
  next course, medals, preferences and earned buttons. Reconnect and retest.
- [ ] Try an existing save on the same origin. Check a past course, a clean
  ghost, preferences and resume. Enter the village, retry the Mending Room and
  try a daily run. Confirm the adventure checkpoint survives these side trips.
- [ ] Start the daily, leave and reload. Later runs that UTC day should say
  Practice. Check a second tab. Try a remix, read a pattern, spend earned buttons
  at the displayed price and reopen the wardrobe. Check the balance, outfit and
  season progress. Record any difference between the installed app and a tab.

## Private two-phone room

Use the development host on trusted Wi-Fi only. From `yarnbound` after the
build, substitute the computer's private LAN address in
`HOST=192.168.1.20 node --import tsx scripts/yarnbound-rooms.ts`. Open
`http://192.168.1.20:4318/` with that address. This separate test server enables
Pair phones. Keep invitation links private and stop the server after testing.

- [ ] Choose Pair phones, pick a course and host as Circuit. Open the invitation
  link on the second phone. Check the selected seat, camera, ring and controls on
  each screen. Try the opposite host seat in a new room.
- [ ] Pause from either phone and check both screens stop. Resume together,
  cross a gap and finish a course. Check both progress records and the host's
  local `yarnbound/build/yarnbound-matches.jsonl` for ordered actions and end.
- [ ] In another room try a third join, background one phone and disconnect.
  Confirm a full room rejects the extra seat and the remaining player can
  return home after a disconnect. Record latency or drift. Rejoining an
  interrupted match and public internet hosting are outside this LAN test.

## Hall integration on a test instance

- [ ] When a test hall is available, enter the cabinet from its list. Check a
  playable Meadow within the frame, one score on completion and Exit to hall.
  On another visit, exit through Pause. Check the hall closes each match once
  and inspect its trajectory for ordered actions. Record an unavailable test
  hall as unmeasured. Keep the production enable flag unchanged.

## Frame pacing and sign-off

1. Measure from cold navigation over 4G to a responsive Play action. Target under
   5 s. Use a fresh profile and record bandwidth and latency when available.
2. On a separate repeatable run, use Pause → Device check → Copy playtest report
   after two and ten minutes. Repeat at matched brightness and network conditions
   with Battery saver (30 fps) and Calmer effects. Record final charge, warmth,
   stutters, reloads and control comfort.
3. Compare frame intervals to 16.7 ms at 60 fps and 33.3 ms at 30 fps. Investigate
   sustained misses, frames over 34 ms and catch-up caps. Check JS work against
   10 ms per frame on midrange hardware. The report uses rolling samples of up
   to 3,600 values. Use a performance trace to inspect individual slow frames.
4. Check visible feedback within 100 ms of contact with high-frame-rate video
   where available. Event-to-draw samples exclude touch hardware, GPU and display
   delay. Mark physical latency unmeasured without an independent measurement.
5. Attach results to the review with pass, fail or unmeasured per device and
   check. For failures include the course, orientation, settings, action order
   and first bad frame. Retest the same scenario on the same hardware after a fix.

[Pointer event capture and cancellation](https://www.w3.org/TR/pointerevents2/)
and [Safari touch styling](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariCSSRef/Articles/StandardCSSProperties.html)
are useful references for reproducing touch issues.

## Tapestry review on a physical phone

- [ ] Give a first-time player ten minutes. Record the first moment they
  describe as fun, a save they noticed, losses per active minute and the
  first thing they choose after the result. Avoid naming a destination.
- [ ] In Playground stand together, hold Yarn and release. Try a toss in
  both seats. Steer away or jump to decline. Cancel a charge by
  backgrounding. Confirm no launch or stuck finger after returning.
- [ ] Check the parasol, trampoline, relay and close releases near the
  bottom of the swing. Repeat with sound off, mirrored controls, large
  text, reduced motion, toggle reeling and no vibration support.
- [ ] Try the Meadow spindle both ways. Finish, reload offline and check
  both ribbons. Verify the next course opens even on a lower-route clear.
- [ ] Follow both Tapestry forks across separate attempts, wear three
  patterns, swap one, leave at a loom, then reopen. Restore a guardian,
  reach stretch five and lose a thread. Verify the next run starts fresh.
- [ ] Restore a village home, plant the festival flowers and talk to
  Circuit. Verify a previous save keeps cosmetics, letters and progress.
- [ ] Finish a trial and open its ghost link on a second phone. Confirm
  all four split markers, retry, clipboard denial and the offline path
  after first load. Check that room invitations remain separate.
- [ ] Repeat Boss rush and let both partners try each handle. Record
  perceived input delay, hot frames, readability and battery loss.
