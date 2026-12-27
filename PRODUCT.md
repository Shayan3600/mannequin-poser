# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Artists, illustrators, art students and photographers composing a single figure or looking for a reference. Some work with a mouse or stylus, some use a phone, and some need an alternative to precise dragging.

## Product Purpose

Pose a figure, frame it, find a real photo or work of art with a related gesture, and keep the useful results close while drawing. Success means finding something usable for the pose the artist can see, keeping the artist in control of the camera and protecting their work.

## Positioning

The camera projection of an editable 3D mannequin is the search query. A web description can retrieve candidates, but only comparable landmarks can support a pose match.

## Operating Context

This is an interactive studio. A session can start with a preset or a saved browser draft. An artist can plant feet, change a joint, orbit, inspect references, pin a selection, save and export a PNG. The browser can run the pose index without a provider key.

## Capabilities and Constraints

Project state lives in the browser. Private image files stay on the device and are session-only. The indexed references are descriptors with source links and credits. Displaying remote images needs network access. The estimated geometry can be wrong, especially for occlusion and unusual views. No pose score certifies accuracy, licensing or artistic merit.

## Brand Commitments

Keep Mannequin Poser, the owner's running figure mark, the articulated wooden figure and a direct voice for working artists. Preserve the real sources of reference imagery. No generated reference images.

## Evidence on Hand

See PRODUCT_CONCEPT.md, docs/ART_DIRECTION.md, docs/POSE_CATALOG.md, public/reference-catalog, src/features/studio and the reproducible checks in this project. The concept describes ideas beyond the current product. No user research panel, conversion data or independent accuracy certification is available.

## Product Principles

- Keep the pose visible as the artist edits it and judges references.
- Prefer a visual comparison to an unexplained similarity number.
- Preserve drafts, undo, source credits and private-file boundaries.
- Make uncertainty and recovery visible where an artist needs them.

## Accessibility & Inclusion

Support keyboard adjustments, reduced motion, large enough touch targets, readable focus states and independent panel scrolling. The operating assumption for this pass is that reliable matching and useful image size outrank exposing every search setting at once. Test this against the actual workflows.
