# Reference studio audit

## What the first search showed

The original studio could rank a photo of two standing people first for a front-facing seated mannequin. A walker ranked fourth. The matched person was ambiguous in group photos. Mirrored matches were labeled, yet the image always faced the original way. A photographer's title, links and a score bar took as much room as a small figure.

Headless Edge 159 on Windows, clean production build of the 67b9ac4 artist workspace. All figures below are engineering observations, not a timed study with artists.

| First search | 1440 × 900 | 1280 × 720 | 390 × 844 |
| --- | ---: | ---: | ---: |
| Canvas | 792 × 765 | 704 × 585 | 390 × 348 |
| Find matches, top in CSS px | 527 | 513 | 1036 |
| First photo frame, top after submit | 619 | 606 | 819 |
| First Pin, top after submit | 905 | 892 | 1105 |
| Submit to 18 result elements, ms | 160 | 175 | 148 |

One navigation per size. Image readiness is separate. All 36 distinct photos appeared after scrolling. Six needed the mirror. Blocking both URLs showed a native broken image with no retry. On phones, the first 25 px of the result area did not show the person. Desktop keyboard traversal took 37 forward Tabs to the primary search and five more to pin. Changing a preset overwrote typed terms. Three of 32 simulated taps at distinct front or three-quarter handle centers selected the wrong foot. Eight of 16 side-view taps selected the nearer of overlapping limbs. At 200% root font the 390 px camera and focus targets overlapped, the name disappeared and the References label clipped.

## Initial technical audit

Implementation integrity passes for a recognizable posing studio. Its reference pane fails to put a result beside the pose at working size.

| Dimension | Score out of 4 | Evidence |
| --- | ---: | --- |
| Accessibility | 2 | Sliders work by keyboard. Large text overlaps and search requires long traversal. |
| Performance | 2 | 3D lazy-loads, but every scan sorts the whole photo array on the render thread. |
| Theming | 3 | Local fonts and shared colors. Many local overrides, including the canvas overlays. |
| Responsive layout | 2 | Keeps the subject on screen, loses the primary action and most of the result. |
| Implementation integrity | 2 | Real sources and an editable figure. Orientation, incomplete evidence and movement can mislead. |
| Total | 11/20 | Heuristic audit, not a product-quality multiplier. |

| Severity | Issue and location | Decision and verification |
| --- | --- | --- |
| P1 | View and real image sides differ in the viewport projection and pose core. | Test front, rear and profile cases independently. |
| P1 | Incomplete evidence scores as a full match in the pose core. | Hold the query fixed, remove depth and joints, demand an uncertainty penalty. |
| P1 | Visible targets overlap at small sizes and at double text in studio styling and limb handles. | Check resize, hit testing, keyboard and actual synthesized taps. |
| P1 | Search replaces a manually edited term in InspirationPanel. | Keep user terms through camera, pose and source changes. |
| P2 | First match and pin are below the panel in InspirationPanel and ReferenceCard. | Put photo inspection first, measure visible image height and pin location. |
| P2 | A failed second URL leaves a broken image. | Exercise both failed requests and a successful retry. |
| P2 | Scans block the editor on a large catalog. | Check cold and warm timings and the browser thread during edits. |

## Retrieval experiment

Fixed the 2,000-photo corpus before tuning. Eight projected poses at front, three-quarter, profile and back give 32 development queries. The script recreates the scene's pivots, rotation orders, camera, FOV and clipping. The legacy comparison uses its original orientation, and the side-only control swaps label pairs without reflecting coordinates. Five other gestures at three novel views are reserved for a final check. Synthetic regression tests isolate cropped, missing, mirrored, profile, chair and multi-person cases.

For the independent action check, join the official Open Images action annotations by image ID. Include exactly one detected person and one person-action annotation. This leaves 570 photos, of which 324 are standing, 89 sitting, 68 walking, 49 running, 30 jumping and 10 lying. Test and validation action labels are never inputs to ranking. A label can refer to a different person than the detector chose. A standing action says little about the angle of an arm.

| Variant on identical data | Facing front or 3/4 /80 | Back /40 | Profile /40 | One raised wrist /40 | Both legs folded /40 | Sit label /40 | Run label /40 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 22 | 0 | 7 | 40 | 20 | 26 | 20 |
| Relabel only | 80 | 25 | 8 | 40 | 20 | 26 | 10 |
| Relabel, depth uncertainty and view | 80 | 40 | 12 | 37 | 26 | 19 | 9 |
| Also fit limb proportions | 80 | 40 | 14 | 38 | 24 | 17 | 10 |
| Also compare paired flexion | 80 | 28 | 7 | 38 | 40 | 32 | 19 |
| Also emphasize narrow profiles and overhead wrists | 80 | 28 | 24 | 39 | 40 | 33 | 16 |
| Also compare ankle spread and asymmetry | 80 | 27 | 21 | 39 | 40 | 34 | 20 |

The first five columns use the whole library and the last two use only the 570 labeled photos. Each cell counts ranked slots, not distinct photos. The first three use the four original presets. Facing uses the signs of the projected shoulder and hip spans. Profile uses widths below 0.34 and 0.24 torso units. One raised wrist means a reliable wrist at least 0.15 torso units above the shoulder midpoint. Paired fold requires both knee angles below 0.70 of a straight angle and both thigh angles above 0.28. These geometry proxies share inputs with the ranker. They diagnose specific errors and are not independent ratings. For uniform historical comparison re-evaluate the best person in multi-person pictures before reading a body measurement.

The front camera sees the figure facing +Z and the editor's left is at negative X. Detectors name a person's own left. Reflecting a candidate swaps both labels and X, so it cannot repair the convention. Relabel only the authored query, including paired angles. Do not rotate or migrate the rig. Standing ankle drop in torso units measured 1.91 in the front query and about 1.40 in the annotated standing sample. Adjust chain lengths for matching only.

On the labeled sample only one seated photo met the rear-view threshold. Unbounded orientation emphasis favored a standing back over a seated front. A paired knee and thigh check made the seat matter more. A strong side-view term then recovered more profiles, with a cost on the running slice. Exact rig angles and inferred artwork angles need different treatment. Treating estimated poses as authored constraints dropped the historical Met first-hit count for seated works from five to three. Separating authored queries restored all five with the existing test intact.

## Data protocol

Use [Open Images metadata](https://storage.googleapis.com/openimages/web/download_v7.html) for boxes, source credits and known rotation. Use [the CVDF mirror](https://github.com/cvdfoundation/open-images-dataset) for on-device inference. The mirror strips metadata, so use known zero-rotation records per [Google's advisory](https://storage.googleapis.com/openimages/web/2018-05-17-rotation-information.html). Keep creator, title, original source and license. The source's [license caveat](https://storage.googleapis.com/openimages/web/factsfigures_v7.html#licenses) still applies. The photo metadata is historical. It cannot guarantee present rights or availability.

Filter out truncated, occluded, grouped and depicted boxes and undersized figures. Use the training split for extra samples of uncommon activities. Test and validation actions remain unseen by the selection code. Deduplicate source, original digest, mirror bytes and perceptual fingerprint. Cap a creator at 24. Keep at most two people per picture with 11 of 13 reliable joints, shoulders, hips, a wrist and an ankle. Preserve the identity of the winning person. No image pixels, face crops or provider keys ship in the index.

## Layout trials

Before the first render, the expected tradeoff was a little stage width for larger photo frames. Start with a flexible three-column desk and keep the studio in view while either side scrolls. On narrow screens share the lower half between poses, joints and references. In shallow landscape, place the tools to the side instead. Keep a keyboard route to the references. Check that interface text still fits at 200%, including field labels, the save indicator, tabs and the camera switch.

Trial A keeps the search terms and provider visibly editable on entry, moves Find near the top, and folds the form into one options control when results arrive. The first request remains explicit because actual photo previews come from third parties. Try a real projection next to the prompt and a body locator in the joint controls. Compare with alternative arrangements if the drawings make the controls harder to read or crowd out the first photo. Keep source and license, a way to see every title and a direct way to pin. Check credit links even on small screens.

A ring can be visible but fall under another button's larger touch area. Select the closest projected ring when both overlap, retaining depth precedence on ties. Test the same 48 centers, displaced taps, drag gestures and separate keyboard access. Keep every lock rule in the solver.

Trial A passed all 48 center taps in the original headless Edge script. Window sizes were 390 × 844, 320 × 568, 1440 × 900 and 1280 × 720. The first pin moved up to y=383 at 1440 and y=777 at 390. The phone canvas shrank to 228 px tall. At 320 × 568 it was only 96 px tall. Zooming to 200% text squeezed Undo behind Save. In addition, visually hidden absolute labels inside the long results list contributed over 2,000 px to the page scroll range.

Trial B should give space back to the mannequin by condensing mobile header actions, shortening labels for locks on small screens and using one row for result controls. Keep accessible names intact. Place hidden labels inside their panel's positioning context. Recheck page height with results and joints open, small screens, doubled text, portrait and landscape with an actual WebGL canvas.

Trial B improved the phone canvas height to 302 px (390 × 844) and 141 px (320 × 568). Both phones could see a complete Pin after search. Page overflow disappeared in the repeated states. Keep the compact header, one-row lock controls and shared result toolbar. On doubled phone text, allow the central workspace to scroll rather than shrinking the stage or clipping controls.

## Studio rendering and camera

Assumption. A wooden model with visibly articulated bearings, a tilt guide, contact shading and changing light should be easier to read from the side. Camera controls, edit marks and a guide grid have different roles. Keep the first two outside exports. Let artists decide whether the grid is part of their drawing.

The new renderer uses shaded wood with grain in the part's local coordinates. The floor fades with distance. A contact term uses both ankle positions and fades with foot height. A light backdrop and optional grid remain inside the WebGL frame. The keyboard-accessible hand and foot controls and selection marker are HTML. Save and PNG still work independently.

In headless Edge 159, I counted WebGL draws during two idle windows of two seconds. Baseline 67b9ac4 made 9,150 draws over 122 frames after opening and 8,100 over 108 after orbit. The demand-rendered version made zero in both windows. This is an idle render count on one machine, not an energy estimate. Changing the selected joint changed the old canvas. The same selection left the new PNG bytes identical. The exported PNG matched a fresh canvas capture. The application still issues a Three.Clock deprecation warning in the rendering dependency.

The first full preset sweep found clipped fingertips in the Side view of Reaching and Arms up. One wrist was also underneath the camera control. A fixed camera target was too low for poses above the head. Frame the actual mesh vertices in perspective after a named view or preset change, including fingertip and shoe geometry. Preserve the artist's free camera during pose edits. Provide Frame pose for intentional reframing. All 27 desktop preset and named-view screenshots then cleared the canvas edge check. The scripted scan also reported an uncontained title and crowded credit links. Moving the heading into main and increasing link targets cleared the sampled axe-core 4.14.1 checks on the opening studio, results, comparison and phone results and joints. This does not establish general accessibility compliance.

## Blind visual test design

Freeze a development set of ten camera and pose pairs before looking at the photos. For each query, pool and deduplicate the first five IDs of the control on 2,000, a revised scorer on that same bank and that scorer on the first eligible 6,000 photos. Shuffle by a fixed seed and hide titles, scores, provider, ranks, source size and run labels. Use separate, fresh reviewers on the later held-out set. Keep all third-party images in ignored local QA storage. Retain the exact source order and scoring arrays separately from the pictures.

### Grading instructions

Look at the posed wooden figure in the first cell of each sheet. Judge the closest visible real person in each numbered picture to that target. Allow a horizontal reflection for every picture. Judge pose and camera geometry, not identity, clothing, aesthetics, labels or story. A front view and a rear view are different views. A seated front view must actually be seated or have convincing paired leg flexion. A walker or runner needs a discernible stride. A raised hand needs the same number of raised arms and comparable arm direction. If the target has two arms extended sideways, judge their actual spread.

Use 2 for a close drawing reference. Major limb directions, support or action, trunk and facing view must all line up approximately. Small differences in arm bend or foot placement are fine. Use 1 for a partial reference. The main gesture or support is convincing and could be used, yet the view or limb directions have a material mismatch. Use 0 when the main gesture or support is wrong, the picture is too small or occluded to use, or there is no comparable person. Score an unreadable or missing image 0 and note it. Aim to grade consistently, with no quota. Read each numbered slot once. Report arrays of integers in numeric order and one or two short failure observations. If a case has multiple sheets, continue the numbering without resetting.

Report top-five close, close-or-partial, close hit at five and mean rubric score with counts and important exceptions. The grader is a model in a separate context. This is a structured visual proxy, not ground truth or a human usability panel. The per-photo grades are paired within each query. A repeated picture in two systems has the same grade for that query. Do not treat adjacent camera angles as independent samples.

### Development pilot results

The reviewer saw 134 distinct query-photo pairs after pooling 150 top-five slots. No image failed to load. All inputs used the same original camera and rig transforms. Reflection was allowed in every grade. See [individual grades and rank orders](benchmarks/visual-pilot.json). Run `node scripts/score-pose-review.mjs docs/benchmarks/visual-pilot.json` for the totals.

| Run | Close /50 | At least partial /50 | A close hit /10 | First was close /10 | Mean grade /2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original 2,000 | 0 | 35 | 0 | 0 | 0.70 |
| Revised, same 2,000 | 15 | 45 | 9 | 5 | 1.20 |
| Revised, first 6,000 | 22 | 45 | 9 | 5 | 1.34 |

The zero in the first row is literal. Do not divide by it to claim a percentage. Old results often had the general gesture but the opposite view. The additional photos promoted close results without reducing the count of misses further. A profile with both hands raised produced **no close photo in any set**. The projected shoulder and hip widths appeared narrow for all five top matches in the 6,000-photo trial. Real examples showed rear and frontal views of people jumping. A profile threshold alone is insufficient. This is why the visual grades are separate from the proxy counts. Some running results lacked a stride. Check photo visibility, group shots and limb roles before enlarging the corpus again.

### Choosing the scoring controls

One early fix for paired flexion confused running and sitting. In the running query the trailing knee is bent while the leading thigh is raised. The averaged fold was high even though only one hip flexed. I tested a minimum of all four estimated angles, a paired knee average bounded by each thigh, and two additional movement features. The latter compare ankle separation relative to the hips and the difference between the two sides' knee and thigh angles. The original 570 action examples are now a development set. They were used to judge these alternatives. The labels do not enter the product.

| Change | Correct coarse actions /200 | Walking /40 | Running /40 | Profile proxy /40 |
| --- | ---: | ---: | ---: | ---: |
| Original | 115 | 13 | 20 | 7 |
| Before movement correction | 117 | 15 | 16 | 24 |
| Strict minimum alone | 114 | 14 | 17 | 24 |
| Paired knees and both thighs alone | 115 | 14 | 17 | 24 |
| Add ankle spread only to strict minimum | 124 | 18 | 17 | 21 |
| Add asymmetry only to strict minimum | 128 | 19 | 23 | 21 |
| Both movement features and strict minimum | 132 | 20 | 20 | 21 |
| Both features and paired knees, balanced | 133 | 20 | 20 | 21 |
| Gesture priority | 138 | 21 | 22 | 6 |
| Angle priority | 120 | 18 | 15 | 37 |

Gesture priority best retained the action but lost most of the side views. Angle priority benefited camera alignment and sometimes returned standing backs instead of seated profiles. The same tradeoff appeared in a 6,000-photo trial on 705 action examples. Gesture, Balanced and Angle respectively returned 143, 133 and 117 of 200 correct actions. Full-bank profile proxies were 9, 28 and 39 of 40. The 705 examples overlap the 570 and have a different class mix. They cannot be used for an independent improvement ratio. Keep all three options and use Balanced as the starting point.

### Follow-up tests

A centered full photo can leave the right person only a few dozen pixels wide in a group scene. Let the artist temporarily frame that person. Test portrait, landscape, mirrored, occluded and edge-of-frame examples, precise guide alignment and return to the unmodified composition. Check the source image aspect before drawing any measured landmarks. Keep the original view available. Do not write detected poses to project storage.

Benchmark cold and repeated ranking with exactly the same descriptor inputs. The goal is an earlier first answer and less work per edit. An optimization must keep the same photo IDs, scores, person and orientation on the frozen comparisons. While the camera moves, stale worker replies must never replace an answer for a later pose.

## Revision checks

### Does a bigger reference help on a phone?

Small photos gave equal space to a subject and the surrounding scene. I tried framing around the detected person, using the original hip position and measured scale. I expected larger figures and a risk of cropping feet and raised hands. Never auto-frame a preview without visible head, wrists and ankles. Open Compare with the full composition and leave the artist in control of framing. If the source aspect ratio differs from the measurement by 2% or more, show the full picture and withhold the guide.

The first automatic crop increased median scale to 1.79× at 173 × 172 on the 6,000-photo trial, but clipped hair and shoe tips on inspection. I increased the margin from 0.38 to 0.56 torso units above the nose, 0.31 to 0.46 below the ankles and 0.35 to 0.48 at the sides. Scale is linear relative to fitting the entire image in the same pane. Counts include all 320 top-ten slots, including repeated photos. An incomplete set of extremities counts as no increase.

| Pane in CSS px | Median scale | At least 10% larger | Median on 83 multi-person slots |
| --- | ---: | ---: | ---: |
| 140 × 122 | 1.50× | 249 | 1.45× |
| 173 × 172 | 1.67× | 251 | 1.53× |
| 165 × 196 | 1.87× | 256 | 1.80× |
| 302 × 230 | 1.37× | 243 | 1.32× |

At each size all 4,103 measured points fell within the pane to half a pixel. This checks the geometry. A detector can still misplace a point. I compared real before and after frames. Subject visibility improved on both the seated musician and wheelchair user. A greater margin left space for the shoes of the two seated figures. A second inspection confirmed the skeleton overlays the player rather than a neighboring musician after a horizontal flip.

### Can the studio stay usable through an edit?

- **Silhouette.** On the first 3/4 sprint one knee hid the other. Reversing which arm and leg lead opens the stride. A similar change clarifies walking. Lowered the seated elbows and brought the hands in over the thighs. Raised the squat forearms clear of the knees. The 27-view sweep then showed no clipped pose. The benchmark retains the older seated joint values for both pipelines.
- **Precision.** The first editable angle fields pushed Twist below the fold on a 900px touch display. Aligning label, slider and value in a row fit all three even at 1280 × 720. Very narrow inspectors keep the range below the label. A signed value is one change on blur or Enter. Empty input and Escape revert, values beyond limits clamp and locked legs disable both input methods. Updated the two old angle checks and the legacy migration assertion. The saved version-two frame stays intact.
- **Reflow.** At 390px and doubled text the native dialog needed 661px in the first pass. The close button disappeared beyond the right edge. Use a shrinkable grid column, a sticky header and compact navigation. At the narrowest sizes the visual heading gives way to navigation. The accessible dialog name stays. In 13 cases over 61 states, including a 224-character title, a 175-character unbroken credit and a substituted photo with different proportions, neither dialog nor body overflowed horizontally. Close remained reachable at the end. Focus returned to the opener.
- **Trust.** An old response could not win a race, yet an already rendered score could remain next to a new pose during reranking. Keep the photo mounted and withdraw its score, guide and flip when its descriptor or priority is stale. A test simulated a 90% mirrored match changing to 74%. It now shows an unscored preview in between. A failed keyword analysis no longer borrows the current pose name. Local analysis counts detections independently of comparison. Five new checks failed before these changes and passed afterward.
- **Privacy.** A private pin used to mark the document unsaved although it could never survive reload. It now leaves save state unchanged. Test a temporary and a public pin together. Save and reload must restore only the public one. The Edge browser check imports a synthetic PNG from the studio itself, runs MediaPipe with external requests blocked, checks storage for image markers and file names, and removes the image. This does not establish an absence of telemetry in other environments.

### Will ranking still work at scale?

A two-pass trial interleaved the original inner loops and a prepared query over the same 6,000 photos, 47 pose and camera pairs and three priorities. One comparison per person still validates that descriptor. Query validation and reflection happen once per synchronous catalog scan. Indexing the three short loops directly also saved work. Rewriting the whole catalog iteration and passing cached feature objects through all helpers did not justify their complexity.

| Node + Vite, local machine | Initial | Kept |
| --- | ---: | ---: |
| Median repeated rank, ms | 36.40 | 27.12 |
| 95th percentile, ms | 45.15 | 32.47 |
| Reversed trial order, median ms | 21.93 | 15.01 |

The median fell 25–32%. Across three trials all 30,456 top-72 hit tuples agreed, including ID, person index, orientation and full-precision score fields. Startup and machine load varied between trials. These are matching costs, separate from browser paint or image downloads. The worker retains at most one active and one queued ranking. A simulated connection loss on the third chunk originally discarded the second one. Keeping the previously validated chunks passed the new failure regression and preserves a retry affordance.

### Why a failed rebuild must leave the old index usable

A test changed an original author while retaining the selected row. The first implementation rejected the build after writing the new manifest. The new version writes content-addressed files, verifies the temporary manifest against those bytes and source CSVs, then replaces the pointer. A failed provenance check now leaves the old manifest byte-for-byte identical. The rebuild tests also cover an interrupted checkpoint, new versus historical rate limits, blank optional URLs, double decoding and overlong titles.

### First camera position

The neutral figure looked smaller at startup than after returning to the same camera. The first fit ran before OrbitControls connected to the canvas and then marked that viewport as fitted. Measuring the vertical distance between the highest and lowest edit controls before and after selecting the already active 3/4 camera confirmed jumps of 14%, 7% and 18% at 1440, 390 and 320px respectively. Waiting for the connected camera removed all three jumps. Saving and reloading those same cameras preserved their positions and targets. The 48-tap and 27-view tests still passed afterward.

## Final library and measured results · December 27

### What the larger bank changed

The run examined 42,720 candidates and transferred about 14.06 GB across checkpoints. Of 19,237 detections available to selection, the filter removed 154 by title, 94 by figure size, 988 over the creator cap and one duplicate. The final package has 18,000 distinct photo records from 7,740 creator keys. It includes 14,863 single-person records and 3,137 with two people for 21,137 sets of landmarks. Counts are detector output. Other people may appear in the photos.

All 18,000 selected records passed the original source metadata check. The splits contain 15,267 training, 2,046 test and 687 validation items. An offline rebuild reproduced the same selected data. The six published-format files total 12,218,451 bytes or an estimated 3,645,583 with gzip. The first file is 1,500 photos and about 299,216 bytes gzipped. Actual transfer depends on hosting. Only 1,225 historical IDs survived the filters. The collection grew ninefold, but changes in selection, coverage and size all contribute to the result. Full credit and license terms remain available through the reference links.

| Top-ten diagnostic | Original 2k | Revised 2k | Revised 18k |
| --- | ---: | ---: | ---: |
| Front or three-quarter direction out of 80 | 22 | 80 | 80 |
| Rear direction out of 40 | 0 | 27 | 33 |
| Profile proxy out of 40 | 7 | 21 | 34 |
| One raised wrist out of 40 | 40 | 39 | 38 |
| Two raised wrists out of 40 | 40 | 40 | 40 |
| Paired leg flexion out of 40 | 20 | 40 | 40 |
| Warm median rank in ms | 12.57 | 10.31 | 84.58 |
| Warm p95 in ms | 18.43 | 11.98 | 99.52 |

See [measurements](benchmarks/measurements.json). This 47-query run measured 262 ms to decode and prepare the expanded bank and 210 ms for its first scan. An additional 51-query run after the crouch adjustment measured 146 ms preparation, 110 ms first scan and 37 ms warm median on the same machine. Timing varies with load. The larger bank costs substantial extra work. Delaying transfer until requested, using a worker and serving the first chunk early keep those costs away from initial editing.

On the same 570 labeled images, the five development actions went from 115 to 133 correct slots of 200. Sprint went from 16 to 17 of 30. The offset seated pose went from 21 to 28 of 30. On the expanded 705 labeled examples the corresponding counts were 133, 19 and 27. One raised wrist regressed on the full bank. Only 29 detected figures met the combined upright, both wrists raised and profile proxies. Those constraints can still retrieve people who are jumping or facing away.

### Did blind graders see better references?

The test used balance, waving, low crouch, sprint and asymmetric sitting from three camera positions. The internal label `reverse` here is a near-profile view at about 78 degrees from the front. These 15 pose and camera pairs were reserved during development. The photos can overlap earlier tests. Two fresh AI reviewers saw the same numbered pictures in opposite sheet order, without the ranker, score or source labels. They matched on 180 of 215 distinct query-photo pairs. All 35 disagreements were one grade apart. Their model family and rubric are shared. Repeated camera angles and duplicate results are correlated.

The [original blinded grades](benchmarks/visual-holdout.json) give the following figures before the follow-up correction. A hit means at least one close image in the first five. Each reviewer saw 15 queries and 75 ranked slots per method.

| Method | Reviewer | Close | Partial | Wrong | Queries with hit | Close first | Mean out of 2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original 2k | A | 8 | 42 | 25 | 5 | 2 | 0.773 |
| Original 2k | B | 5 | 45 | 25 | 4 | 1 | 0.733 |
| Revised 2k | A | 21 | 44 | 10 | 11 | 6 | 1.147 |
| Revised 2k | B | 12 | 53 | 10 | 9 | 3 | 1.027 |
| Revised 18k | A | 30 | 30 | 15 | 15 | 11 | 1.200 |
| Revised 18k | B | 21 | 38 | 16 | 14 | 11 | 1.067 |

On the unchanged bank, the correction to facing direction and limb comparison recovered many usable partial matches. Adding photos then improved the first slot and produced more close examples, with more outright misses than the revised 2k bank. Of 30 ratings for each gesture on the expanded bank, the two reviewers together marked 18 close for offset sitting, 11 for waving, 8 each for balance and sprint and 6 for low crouch. Sprint had 9 close on revised 2k. The high sprint camera had no close result for one reviewer. Raised arms without the right spread and sitting in place of crouching remained visible failures.

A reviewer could use the best person and mentally reflect an image. These grades do not independently verify person selection, whether the app applied the right flip or whether an artist would finish a drawing faster.

### One more correction after opening the results

Inspecting the actual Squat preset showed that the chair and bench tie-break could promote sitting whenever both knees bent. A failing test isolated a 0.025 ordering bonus. A second test held the projected points constant and showed a deep crouch ranking below a chair when their estimated angle errors were similar.

I pooled the first five results for the four Squat views and the three benchmark crouches. Two additional blind AI reviewers were told that upright sitting alone gives no useful support for a squat. They reviewed 61 numbered query-photo pairs. Their [diagnostic grades](benchmarks/visual-squat.json) use this stricter instruction and should be compared within this table only. Counts pool both reviewers.

| Change | Wrong on Squat out of 40 | Close on Squat | Wrong on deeper crouch out of 30 | Close on deeper crouch |
| --- | ---: | ---: | ---: | ---: |
| Current chair preference | 26 | 4 | 24 | 3 |
| Remove preference | 24 | 4 | 24 | 3 |
| Also favor any additional paired bend | 28 | 4 | 14 | 5 |
| Reserve extra weight for deep bends | 24 | 4 | 18 | 5 |

The broad bend term traded away ordinary Squat results. The final version withholds the furniture bonus when the smaller hip flexion exceeds the larger included knee angle. It penalizes insufficient compression only beyond a 30-degree combined margin. Missing angles or a straight leg keep the depth cue inactive. The penalty is bounded at 0.2. These are engineering tolerances chosen during diagnosis. A chair can still support someone bent far forward.

The final variant used the same already graded pool. All 35 ranked IDs were present. The production implementation reproduced all 510 top-ten ID, rounded score, person and mirror tuples from that trial. Of the original 47 queries, only the three low crouches changed on either bank. The front Squat sheet still contained only seated people. The practical next data collection should target unsupported crouches, true profile overhead arms and off-axis strides, with visible support and individual subject annotations.

### What the local build returns

Two fresh reviewers applied the original rubric to new randomized sheets for the three changed cases. The [local build comparison](benchmarks/visual-delivered.json) keeps the previous ratings for the 12 unchanged cases and replaces the three affected cases for all methods. This is a mixed diagnostic result after tuning.

| Across two reviews per case | Original 2k | Revised 2k | Revised 18k |
| --- | ---: | ---: | ---: |
| Close first out of 30 | 3 | 9 | 22 |
| At least one close in the first five out of 30 | 9 | 20 | 28 |
| Both judged the first photo close out of 15 | 1 | 2 | 10 |
| Close slots out of 150 | 13 | 33 | 51 |
| Close or partial slots out of 150 | 98 | 129 | 118 |
| Wrong slots out of 150 | 52 | 21 | 32 |

The strongest finding is earlier access to a close drawing reference. First-place close grades increased from 10% to 73%, a small sample with a low starting point. A ninefold library and this first-result ratio cannot establish a 500% change in product quality. The revised small bank still has the highest number of at least partially usable results. I kept the larger bank because both reviewers found close first results more frequently. A blinded artist study measuring time to a usable pin, rejection rate and viewpoint fit is the next independent check.

### Browser review and limitations

| Same search path | 1440 × 900 | 1280 × 720 | 390 × 844 |
| --- | ---: | ---: | ---: |
| Canvas size | 731 × 775 | 650 × 601 | 390 × 302 |
| First result top in CSS px | 219 | 202 | 559 |
| First Pin top in CSS px | 434 | 394 | 736 |
| Submit to 18 cards in ms | 184 | 136 | 129 |

The first Pin now fits at all three widths. Desktop gives up 61 px of canvas width and the phone gives up 46 px of height in return for usable controls. The timings are one paired observation per width, without waiting for every photo. All 18 Reaching and 18 Seated photos loaded at each size. The local flow reported zero page exceptions, bad HTTP responses or failed requests. Keyboard focus returned to the picture after closing Compare. The three final repeat journeys with stand-in image bytes measured 143–241 ms to a score, 512–733 ms to the full bank and 221–299 ms for the camera change. A real-photo session with all nine presets measured 245 ms to a score and 730 ms to the full bank, with 45 of 45 first-five previews loaded after scrolling. The test waits for the changed result and settled count because a brief loading label can disappear between polls.

The last production build passed type checking, Biome and 173 tests across 29 files. All 16 photo and four Met pipeline tests passed with the Met dependencies present. The independent visual reviewer returned **ship** for the supplied rendered scope. The camera, lighting, joint visibility and comparison screens held up in the reviewed views. At 200% phone text the figure can scroll away while editing. A separate five-width inspection reported no findings. These checks use simulated devices in Edge on Windows. Physical phones, screen reader sessions, independent artist trials and deployment remain unverified. The local before-and-after viewer covers eight tasks at three screen choices and lives in ignored QA storage with the reference captures.

### Repeat the tests

The [original bank](benchmarks/open-images-v1.json) stays in docs so the comparison does not depend on a live service or add old data to the app. The earlier artist workspace used commit `67b9ac4`. To reproduce both algorithms, point `--root` to a checkout of that revision with dependencies installed. Always use a separate checkout when the current workspace has other edits. The [source guide](POSE_CATALOG.md) describes the data and optional label files.

```sh
npm run check
python scripts/test_pose_catalog.py
# With the separate Met dependencies installed, also run all 20 tests.
python -m unittest discover -s scripts
python scripts/package_pose_photos.py --check
node scripts/pose-benchmark.mjs --include-holdout --root ../mannequin-poser-studio --out .catalog-cache/qa/legacy.json
node scripts/pose-benchmark.mjs --include-holdout --catalog docs/benchmarks/open-images-v1.json --out .catalog-cache/qa/revised.json
node scripts/pose-benchmark.mjs --include-holdout --queries .catalog-cache/qa/revised.json --out .catalog-cache/qa/expanded.json
node scripts/score-pose-review.mjs docs/benchmarks/visual-pilot.json docs/benchmarks/visual-holdout.json docs/benchmarks/visual-squat.json docs/benchmarks/visual-delivered.json
```

The current code reproduces the delivered list. All 225 top-five IDs from the three local runs matched the delivered review file. The archived holdout preserves the earlier ordering and grades before the crouch correction. Add `--include-squat` to a current benchmark to include the four actual Squat views. The historical app did not have that preset.

The geometry and timing runs need no action labels. For action checks, generate labels with `python scripts/pose_action_labels.py --catalog docs/benchmarks/open-images-v1.json --out .catalog-cache/labels.json` and then `python scripts/pose_action_labels.py` for the new data. Add `--subset actions` and a different output filename to each of the three benchmark commands. Use `--labels .catalog-cache/v2labels.json` on the expanded run. Add `--priority gesture` or `--priority view` to test the two alternatives. The default is Balanced. Use `--include-holdout` to include the supplemental pose and camera pairs. The probe uses ten ranked slots per geometry or label query. Percentages printed on cards are geometric evidence, not these test metrics.

`npm run test:studio` needs a fresh production build, a separately available Playwright module and installed Edge. Set `NODE_PATH` to a directory containing Playwright if it is outside this project. The script starts a temporary loopback server. It routes previews to a stand-in PNG and blocks external traffic. It checks save, reload, numerical edits, undo, locked feet, a real pointer drag, camera changes, both libraries, comparison, keyboard focus, private analysis, a failed final download, retry and phone layouts. The synthetic file exercises the real local model. Its detection is an environment-specific smoke test.

To create a new blind packet use `node scripts/review-pose-results.cjs --cases balance-left,balance-high,balance-reverse,wave-left,wave-high,wave-reverse,low-left,low-high,low-reverse,sprint-left,sprint-high,sprint-reverse,offset-left,offset-high,offset-reverse --runs legacy,revised,expanded --out finalblind --seed 7301 --limit 5`. This command downloads public photos, may return different availability later, and writes only to the ignored QA directory. Use a neutral file numbering order and hide the key, metrics, file names and source context from graders. A shared pool assigns one grade per image within a query. The follow-up used seed 9637 on just the three low cases. Keep only the ID orders and grades with source control.
