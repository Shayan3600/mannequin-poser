# Project Lessons

- When the user rejects a visual direction as AI-generated, remove the underlying tropes instead of
  restyling them: warm gradients, oversized radii, floating cards, ornamental copy, decorative
  badges, and motion everywhere all need to go together.
- Treat "glass" as a selective optical behavior. Use refraction/displacement and hard highlights on
  one meaningful control with a crisp fallback; backdrop blur alone does not satisfy the request.
- Never present provider keyword relevance as pose accuracy. A result may claim pose similarity only
  after the same on-device geometry pipeline used for private images has analyzed it.
- When search quality is the issue, keep the studio interaction stable. Measure retrieval variety
  and ranking separately, and include crops and wrong gestures among the ranking test cases.
- Count distinct photos with usable stored poses when committing to a reference bank size. A provider
  result count measures candidates, not the number of images the matcher can actually compare.
- Check anatomical left and right at the boundary between the studio and the detector. A reflected
  photo also swaps anatomical labels, so mirroring cannot repair opposite joint conventions.
- Keep a fixed evidence denominator. A missing leg measurement or a missing limb in both images
  must not count as a perfectly measured leg. Test that removing evidence never creates a perfect match.
- Check mirror orientation metadata, source title length and subject identity before increasing
  a catalog. Use a known rotation, keep full credit fields and retain the winning person's frame.
- Check real pointer hits at the center of every handle. A visually separate ring can still
  intercept its neighbor. Inspect the first visible result and pin after search without scrolling.
- During local load tests limit simultaneous browser and test workers. A fork startup timeout
  needs a bounded rerun before treating it as a product regression.
- Condition authored gesture constraints on the source of the query. Old artwork descriptors can
  also have depth arrays, but their angles are estimates. Keep the independent artwork checks
  intact, and use full, correctly labeled anatomy for simulated perfect detector matches.
- A visible pin can come at the cost of an unusably small figure. Measure both the usable canvas and
  the first complete pin. Check document scroll extents after content arrives and after a panel change.
- Scope absolute screen-reader text to the scrolling surface. Test reflow with a doubled root font,
  narrow width and both together. Icon actions still need stable, explicit names.
- Provider tests must select a provider or edit terms deliberately. A corrupted library file
  should not send the artist's preset or terms to an external provider behind their back.
- Check the full silhouette, including fingers and heels, on every preset and camera. A wrist inside
  the frame can hide a cropped hand. Never reframe as a side effect of a joint drag or overwrite a free orbit.
- Keep selection guides out of exported pixels. Test selection invariance and an actual PNG download.
  Verify an on-demand renderer emits the last throttled projection and then idles.
- Use exact pose names in browser tests. “Balance” also appears in the Neutral description.
- Measure the winning person's landmarks in group images. The original matcher selected a person
  internally but did not return their index. Recover it under the baseline's own ranking rule.
- Keep seeded selection stable across resumptions. Screen tiny people and normalized title exclusions
  again during bank assembly. Decode credit entities once. Check all IDs against source metadata.
- Test the action and the view independently. Narrow projected shoulders alone counted all five
  overhead profiles as successes while the blind review found no close reference.
- Compare the source aspect before drawing measured guides. Keep image transforms separate from
  normalized descriptors and check flipping a person near either edge.
- Stage the catalog manifest until the full source audit succeeds. Test failures against an
  existing index and check its exact bytes before and after a failed rebuild.
- A revision guard alone can leave the last successful pose attached to a new canvas. During an
  edit, invalidate old scores and flipped guides before opening Compare. Label keyword results as
  such and count detections separately from actual geometric comparisons.
- Exercise native dialogs at 320 and 390 CSS pixels with doubled text and long, unbroken credits.
  Check Close at the bottom of the scroll area and keyboard focus after exit.
- Freeze benchmark joint angles independently of the evolving gallery. Update application and
  reducer assertions together when changing a pose, then inspect all camera angles again.
- Keep every validated chunk after an interrupted download. Simulate a late transfer failure as
  well as a failed first request. Preserve the retry path and report only the usable total.
- Phrase pressed controls as stable states. On phones surface the active match priority. Private
  pins expire on reload, so changing one must not mark the saved project dirty.
- A landmark fits even when the artist loses a shoe or hair. Pad for the anatomy beyond each
  detected point and inspect real small cards. Keep a way to see the original composition.
- Wait for a connected camera before recording the first fit. Reselecting an already active
  named view must keep the same silhouette, and reloading must preserve an authored camera.
- Both knees bending is insufficient evidence of a seat. Test the chair bonus with upright
  sitting, an ordinary squat and a deep crouch. Check the real photos separately from angles.
  Once a held-out example has informed a fix, preserve the earlier result and call the retest
  diagnostic. Keep missing angles and one straight leg from triggering the new cue.
- Browser checks that wait for a brief loading label can miss fast results. Verify that a
  known result changes and the catalog finishes, including under cold and cached conditions.
- After a viewport change, allow layout and the projected pose to settle before checking the
  scored grid. Check the first Pin against its scroll panel and the viewport. Log both bounds
  with the failing screen size so a timing issue can be distinguished from actual clipping.
