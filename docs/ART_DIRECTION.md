# Pose accuracy and artistic interface direction

Research checked against first-party sources on September 9, 2026.

## Product direction: a quiet atelier

The studio should feel like an artist's workbench, not a generic dashboard. The dark 3D stage is
the focal point; warm paper surfaces, an editorial display face, and a few high-chroma accents make
the surrounding tools feel tactile without competing with reference images.

Adobe's 2026 "All the Feels" forecast emphasizes vivid color, expressive type, texture, motion,
and dimensional elements, but it also warns that sensory styling needs one clear focal point and a
simple execution. This product uses that trend as inspiration, not as a template: saturated color
is reserved for selection and action, texture stays quiet, and motion is tied to user actions.

- [Adobe: All the Feels](https://www.adobe.com/express/learn/blog/microtrend-all-the-feels)
- [Adobe: Substance 3D Painter interface](https://experienceleague.adobe.com/en/docs/substance-3d-painter/using/interface/interface)
- [Blender: 3D viewport navigation](https://docs.blender.org/manual/en/latest/editors/3dview/navigate/introduction.html)
- [Clip Studio: 3D character manipulators](https://www.clip-studio.com/site/gd_en/csp/userguide/csp_userguide/720_3d_material/720_3d_material_chara_manipulator.htm)

Current creative tools keep the viewport dominant, attach contextual controls close to the work,
and expose named camera orientations. Mannequin Poser therefore adds compact camera shortcuts and
a focus mode instead of adding another permanent panel. Preset cards get pose-specific previews so
artists can recognize a gesture before selecting it.

## Motion language

Motion exists to connect an action with its result:

- 100–140 ms color, border, shadow, and small transform responses for controls.
- 180–240 ms opacity or short-distance entrance motion for newly revealed interface regions.
- No animation delay on joint sliders; direct manipulation remains one-to-one.
- No continuous decorative loops, auto-advancing content, or positional animation when ranked
  results reorder.
- Camera damping and nonessential CSS motion stop when the operating system requests reduced
  motion. Borders, text, and `aria-pressed` continue to communicate state without animation.

W3C documents `prefers-reduced-motion` as a sufficient technique for suppressing nonessential
interaction animation. The implementation handles both CSS and the WebGL camera because a CSS
media query cannot disable OrbitControls damping.

- [W3C: prefers-reduced-motion technique](https://www.w3.org/WAI/WCAG21/Techniques/css/C39.html)
- [W3C: pause, stop, hide guidance](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)

## Accuracy corrections

MediaPipe returns normalized image coordinates, world coordinates, and per-landmark visibility.
Normalized x and y use the image width and height independently, so treating them as isotropic
without the source aspect ratio distorts pose geometry. Both imported-image and mannequin-view
coordinates must convert x into height-relative units before descriptor normalization.

- [MediaPipe Pose Landmarker for Web](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js)
- [MediaPipe Pose Landmarker overview](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker)

The revised scorer keeps two ideas separate:

1. **Geometric similarity** measures only reliably comparable joints after aspect correction.
2. **Landmark confidence** reports how certain the overlapping detection is without making an
   identical pose look geometrically different merely because its visibility is lower.

The descriptor version changes because its coordinate convention changes. Normalization uses the
larger of torso length and shoulder width to avoid unstable values in strongly foreshortened views.
Mirroring requires a meaningful improvement rather than floating-point noise. These are measurable
corrections; bone-angle or learned ranking features remain deferred until a rights-controlled,
labeled evaluation set can show that they improve artist preference.

## Acceptance targets

- Equivalent pixel-space skeletons from portrait and landscape images produce equivalent descriptors.
- Identical reliable geometry scores 100% while confidence is reported independently.
- Near-foreshortened torso views remain finite and bounded.
- Symmetric poses do not receive a noisy mirrored label.
- At 1440 x 900, the viewport receives at least half of the usable width.
- Every preset is visually distinct before selection.
- Persistent interface text is at least 12 px and normal-sized action text meets WCAG contrast.
- Every camera, pose, joint, focus, save, export, import, and reference action remains keyboard reachable.
- Reduced motion disables CSS entrance/transform motion and WebGL orbit damping.
- The 390 px layout preserves the editable project title and has no page-level horizontal overflow.
