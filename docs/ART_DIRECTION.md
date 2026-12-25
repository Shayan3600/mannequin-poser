# Studio interface and motion

Artists need to see the pose while they change it. Keep the figure and the screen-space drag
targets in the same rectangle. Let each panel scroll on its own so long searches and fine
adjustments leave the camera in place.

## Workspace

- Keep project naming, save feedback, undo, redo and PNG export together in the header.
- Use a white workspace, thin rules and cobalt selections. The dark stage keeps the wood figure
  easy to read. Cyan rings are draggable. Amber squares mark planted feet.
- Pair left and right joints. Keep the active joint name, angle values and reset control together.
- On small screens, switch panels below the stage or alongside it in landscape. Keep all three
  panels mounted so switching tools preserves the search, private imports and pins.
- Use the projected joints to preview the query. Show the whole reference image in its original
  colors. Keep pins, source, creator and license outside the image.
- Describe the selected source before search and the actual source after search. Reserve similarity
  percentages for comparisons that use a detected pose.

The header and tab icon use the running figure from the owner's portfolio. The local
[Anybody](../public/fonts/anybody-OFL.txt) and [Spline Sans](../public/fonts/splinesans-OFL.txt)
fonts retain their SIL Open Font License notices.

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

Use short color transitions, one small scale change to acknowledge a preset, and a moving lens
for the three named camera views. Results use FLIP to move existing thumbnails when a new match
changes their order. Only active loading and scanning indicators repeat.

- [Paul Lewis: FLIP Your Animations (2015)](https://aerotwist.com/blog/flip-your-animations/)
- [Material Design 1: duration and easing](https://m1.material.io/motion/duration-easing.html)
- [Material Design 1: choreography](https://m1.material.io/motion/choreography.html)
- [W3C: Web Animations Working Draft (2015)](https://www.w3.org/TR/2015/WD-web-animations-1-20150707/)

`prefers-reduced-motion` removes pulse, FLIP, scale, and glass-lens motion while preserving
all state changes, labels, borders, and progress values. WebGL camera damping is disabled through the
existing live media-query hook because CSS cannot control OrbitControls.

## Acceptance targets

- At laptop height, the camera, history and joint controls fit around the visible figure.
- Glass appears on one meaningful selection surface and never depends on blur.
- Camera selection remains legible when SVG backdrop filtering is unsupported.
- Reordered references move through transform-only FLIP animation.
- No motion blocks a click, slider, drag, or keyboard action.
- The 390 px layout has no page-level horizontal overflow.
- Every camera, pose, joint, save, export, import, search, and pin action remains keyboard reachable.
