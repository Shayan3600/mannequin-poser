# Studio art direction and motion

Research checked against primary sources on September 18, 2026.

## Product direction: a plain creative tool

The interface should feel like a focused desktop art utility from the early 2010s: compact system
type, one-pixel separators, square controls, a neutral gray shell, and a dark uninterrupted stage.
It should not resemble a generated product landing page. Warm atmospheric gradients, oversized
rounded cards, decorative copy, floating pills, ornamental badges, and color on every surface are
outside this direction.

The visual hierarchy is intentionally simple:

1. The mannequin stage is the largest and darkest surface.
2. Poses and references are dense side panels separated by hard rules.
3. Cobalt communicates selection and primary actions.
4. Imagery supplies almost all remaining color.

## Optical glass

The camera selector is the only glass control. Its moving selection lens uses a small SVG
`feTurbulence` and `feDisplacementMap` graph through `backdrop-filter: url(...)` so supporting
browsers distort the live stage behind it instead of merely blurring it. The labels remain outside
the filtered layer. A separately filtered highlight provides a visibly warped, crisp fallback where
SVG backdrop filters are not implemented. There is no blur.

This is progressive enhancement. The Filter Effects specification defines the backdrop as the
filter graph's input, but SVG URL filters on `backdrop-filter` are not fully interoperable. The
control must remain legible as a bordered transparent selector without the distortion.

- [Filter Effects Level 2: backdrop-filter](https://drafts.csswg.org/filter-effects-2/#BackdropFilterProperty)
- [MDN: backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/backdrop-filter)
- [MDN: feDisplacementMap](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/feDisplacementMap)
- [WebKit issue 245510](https://bugs.webkit.org/show_bug.cgi?id=245510)

## Motion language

Motion follows influential 2014-2016 web interaction patterns without recreating their excesses.
Paul Lewis's 2015 FLIP technique measures the old and new layouts, inverts the displacement, then
animates transforms. The reference grid uses that technique when newly analyzed poses reorder.
Material's original motion guidance supplies short desktop durations and focused choreography.

- 140 ms for hover, press, color, and border feedback.
- 180 ms for interface and result entry.
- 240 ms for FLIP result reordering.
- 260 ms overshoot only for the shared glass lens.
- No looping decoration, continuously animated filter noise, floating cards, or crossed motion.
- Repeated motion cancels before replay so input never builds an animation queue.

The 2015 Codrops gooey-effect article is useful historical context, but its blurred alpha-merging
technique is not optical glass and is too expensive for a large editor surface. It is not used.

- [Paul Lewis: FLIP Your Animations (2015)](https://aerotwist.com/blog/flip-your-animations/)
- [Material Design 1: duration and easing](https://m1.material.io/motion/duration-easing.html)
- [Material Design 1: choreography](https://m1.material.io/motion/choreography.html)
- [Codrops: Creative Gooey Effects (2015)](https://tympanus.net/codrops/2015/03/10/creative-gooey-effects/)
- [W3C: Web Animations Working Draft (2015)](https://www.w3.org/TR/2015/WD-web-animations-1-20150707/)

`prefers-reduced-motion` removes entrance, pulse, FLIP, scale, and glass-lens motion while preserving
all state changes, labels, borders, and progress values. WebGL camera damping is disabled through the
existing live media-query hook because CSS cannot control OrbitControls.

## Acceptance targets

- The interface reads as a compact tool, not a marketing page or dashboard.
- Glass appears on one meaningful selection surface and never depends on blur.
- Camera selection remains legible when SVG backdrop filtering is unsupported.
- Reordered references move through transform-only FLIP animation.
- No motion blocks a click, slider, drag, or keyboard action.
- The 390 px layout has no page-level horizontal overflow.
- Every camera, pose, joint, save, export, import, search, and pin action remains keyboard reachable.
