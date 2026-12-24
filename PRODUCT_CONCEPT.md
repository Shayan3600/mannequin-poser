# Mannequin Poser: Product Concept

## 1. Product vision

Mannequin Poser is a digital figure studio for artists, illustrators, photographers, art directors, and other visual creators. A user can quickly arrange a 3D mannequin, compose the virtual camera, adjust simple lighting, and then discover photographs or artworks that relate to the scene's pose, silhouette, viewpoint, mood, or lighting.

The app is not meant to replace a live model, photographer, or artist's judgment. Its job is to shorten the distance between “I can almost picture it” and “I have a useful reference I can work from.”

The core creative loop is:

1. Choose an intent or starting pose.
2. Shape the mannequin and camera.
3. Find relevant visual references.
4. Compare, pin, and combine ideas.
5. Save a variation or export a reference board.
6. Repeat without losing previous work.

The product succeeds when this loop feels playful and immediate, not like operating professional 3D software.

## 2. Target audience and needs

### Illustrators and art students

They need help with anatomy, foreshortening, balance, silhouettes, and unfamiliar viewpoints. They benefit from pose presets, reliable joint behavior, multiple camera views, composition guides, and timed gesture-drawing sessions.

### Concept artists and character designers

They need to explore many versions quickly. They benefit from pose snapshots, mirroring, controlled exaggeration, props, multi-angle exports, and the ability to keep one element fixed while varying another.

### Photographers and art directors

They need to previsualize subject direction, camera height, lens feel, crop, lighting, and use of space. They benefit from focal-length controls, portrait framing, light presets, and candid or editorial photo references.

### Content creators and casual creatives

They may have little knowledge of anatomy or 3D tools. They need searchable presets, plain-language controls such as “more relaxed,” and an interface that produces a useful result within minutes.

### Accessibility-sensitive users

Some users cannot reliably select small joints or perform precise dragging. The app should provide keyboard controls, large handles, numeric input, a body-part navigator, screen-reader labels, adjustable UI scale, high-contrast states, and reduced motion.

## 3. Experience principles

- **Protect creative momentum.** Common actions should take one or two interactions. Avoid unnecessary dialogs and constant panel changes.
- **Start visually, reveal precision later.** Beginners manipulate limbs directly; experienced users can reveal rotation rings, axes, snapping, and numeric values.
- **Treat camera and pose as one composition.** A pose match is not useful when the viewpoint or crop is wrong.
- **Explain recommendations.** Every suggested image should say whether it matches pose, viewpoint, framing, mood, lighting, or another quality.
- **Encourage variation, not one correct answer.** Users should be able to branch from a pose and compare alternatives.
- **Keep users in control.** Reliable undo, autosave, pinned images, and visible locks are essential.
- **Respect people and creative rights.** Image provenance, licensing, privacy, safety, and representative results are product features, not back-office details.

## 4. Main product structure

### Home

Instead of opening on an empty technical canvas, the home screen offers clear starting points:

- Create a pose
- Start from a pose preset
- Start from a reference image
- Browse inspiration
- Resume a saved project
- Begin a timed drawing session

Intent chips such as “dramatic portrait,” “relaxed seated,” “running,” or “candid conversation” can preload a mannequin, camera, and relevant inspiration category.

### Studio

On desktop, the workspace uses four stable regions:

| Region          | Purpose                                                 |
| --------------- | ------------------------------------------------------- |
| Center canvas   | Large 3D mannequin viewport and composition frame       |
| Left library    | Pose presets, mannequin options, props, and saved poses |
| Right inspector | Selected body-part controls or the Inspiration panel    |
| Bottom strip    | Undo/redo, pose history, camera views, save, and export |

On a tablet or phone, the canvas remains dominant. The left and right panels become drawers, selected-joint controls use a bottom sheet, and the inspiration feed becomes a swipeable tray.

### Pose Board

A Pose Board is the durable output of a creative session. It combines:

- One or more saved mannequin states
- Saved cameras and lighting setups
- Pinned reference images
- Notes, arrows, crop regions, and color swatches
- Source and license details
- Branches or variations of the original pose

This is more valuable than a temporary image feed because the user's visual reasoning remains attached to the project.

## 5. End-to-end user journey

Consider an illustrator trying to draw a person leaning over a table in dramatic light:

1. They choose **Create a pose** and search presets for “leaning.”
2. They select a close starting pose rather than building from a neutral stance.
3. They drag both hands onto a box prop. The hands snap to the surface and can be pinned.
4. They move the hips backward; inverse kinematics adjusts connected joints while the pinned hands stay fixed.
5. They choose a low three-quarter camera, adjust the focal length, and turn on a silhouette or rule-of-thirds guide.
6. They press **Find references**. The side panel shows close pose matches, alternate angles, candid variations, and dramatic-lighting ideas.
7. They pin one close pose match and one lighting reference. The app explains why each was shown.
8. They open comparison mode and overlay the mannequin silhouette on the pose reference to inspect negative space.
9. They duplicate the pose, make the second version more dynamic, and save both to the same Pose Board.
10. They export a clean mannequin render and a licensed reference sheet with attribution.

At no point does selecting an image silently overwrite the user's scene.

## 6. The 3D posing interface

### Direct manipulation

The default interaction should feel closer to arranging a physical artist's mannequin than editing a rig:

- Click or tap a body part to select it.
- Drag a hand, foot, elbow, knee, hip, or head toward a desired location.
- Use inverse kinematics so connected joints respond naturally.
- Show a clear highlight and a small directional cue for the selected part.
- Let hands and feet snap to the floor or a prop.
- Pin contact points so later adjustments do not break them.
- Show soft visual resistance near anatomical limits rather than suddenly refusing movement.
- Offer a **Natural** limit mode and a **Stylized** mode for deliberate exaggeration.

The app must clearly separate body manipulation from camera movement. A visible selection state and consistent pointer rules prevent accidental camera rotation while adjusting a limb.

### Precision layer

When a user expands advanced controls, they can:

- Rotate the selected joint on labeled axes
- Nudge with the keyboard
- Enter numeric rotation or position values
- Change snapping increments
- Lock individual axes
- Inspect the joint hierarchy

This layer should remain hidden until requested so the first experience does not resemble a complex modeling package.

### Fast pose tools

- Mirror the full pose or one limb
- Copy one side to the other
- Relax, straighten, or reset a body part
- Lock feet, hands, hips, gaze, or camera
- Shift body weight left or right
- Make a pose slightly more relaxed, tense, open, closed, or dynamic
- Display optional center-of-gravity and support-area guidance
- Save a snapshot and branch a new variation
- Restore any earlier state from a visual history strip

### Camera and composition

The active camera is included in pose matching because the 2D result is what an artist sees. Controls include:

- Orbit, pan, zoom, and reset
- Front, side, back, and three-quarter shortcuts
- High-angle and low-angle presets
- Perspective and orthographic views
- Adjustable focal length
- Portrait, landscape, square, and custom crops
- Rule-of-thirds, centerline, horizon, and safe-area overlays
- Multiple saved cameras for one pose

A navigation cube and named view shortcuts reduce disorientation.

### Lighting and scene

The first version needs expressive clarity, not a full rendering suite:

- Neutral studio, soft portrait, dramatic, rim light, and silhouette presets
- Simple key, fill, and rim controls
- Light direction, intensity, and softness
- Ground plane and cast shadows
- A small prop library: chair, stool, box, table, wall, stairs, staff, and handheld object
- Surface snapping and contact assistance

Anatomical readability, responsive controls, and a strong silhouette matter more than photorealistic skin or clothing simulation.

## 7. Image suggestions as a creative partner

### What is matched

The app derives a versioned “pose signature” from the current scene:

- Normalized joint positions and angles
- Torso bend, twist, and head direction
- Weight-bearing limb and line of action
- Symmetry, openness, tension, and movement direction
- The silhouette from the active camera
- Viewpoint, crop, focal feel, and visible joints
- Optional intent such as portrait, candid, fashion, athletic, quiet, or dramatic
- Optional lighting, palette, environment, and medium

Body proportions should be normalized for geometric matching so the system does not treat one body type as the default.

### How results are organized

The Inspiration panel uses labeled groups rather than one unexplained feed:

- **Closest Pose:** the strongest geometric and camera matches
- **Alternate Angles:** similar gesture viewed differently
- **Portraits & Selfies:** face-forward or close-framed interpretations
- **Candid Variations:** natural, less staged versions of the gesture
- **Composition:** useful crop, spacing, or negative-space matches
- **Mood & Lighting:** atmosphere that complements the current scene
- **Creative Leap:** intentionally broader, diverse ideas
- **My References:** matches from the user's private library

Suggestions update when the user presses **Find references** or shortly after they finish an edit. They should not reshuffle during every small drag. Pinned results never disappear when the pose changes.

### Result controls

Each result provides:

- A short reason such as “similar seated silhouette” or “same low camera angle”
- Save to board and pin actions
- Side-by-side and overlay comparison
- Apply this image's approximate camera framing
- Adapt the mannequin toward the detected pose, with confirmation
- Hide, report, or exclude this source/category
- Creator, source, license, and permitted-use details

A single **Exact pose ↔ Broad inspiration** slider controls how exploratory the feed becomes. Advanced filter chips can constrain medium, crop, viewpoint, number of people, energy, setting, lighting, palette, safety level, and license.

Users should be able to lock a dimension. For example, they can keep the pose fixed while exploring lighting, or keep the mood fixed while viewing alternate gestures.

### Matching and ranking approach

The initial catalog should be curated and properly licensed. Matching can mature in three stages:

1. **Semantic tags:** Match labels such as seated, profile, asymmetrical, full-body, calm, or editorial. This is fast to build and easy to explain.
2. **Geometric matching:** Project the 3D joints through the active camera, normalize the resulting 2D keypoints, and compare them with precomputed body landmarks in catalog images. Weight only visible, confidently detected joints.
3. **Hybrid creative ranking:** Combine geometry with viewpoint, silhouette, semantic intent, lighting, and novelty.

An illustrative ranking mix is 45% pose geometry, 20% camera and framing, 15% silhouette and gesture, 10% selected mood or activity, and 10% diversity or visual qualities. The weights should be tuned with artist feedback rather than treated as permanent.

The final results must be diversified so ten visually identical photos do not crowd out useful alternatives. A good first row might contain the closest literal match, a different viewpoint, a candid interpretation, a lighting reference, and one surprising direction.

### Reference-to-pose flow

The reverse path is also useful:

1. A user uploads or selects an image.
2. The app asks permission to analyze it.
3. A pose detector estimates visible body landmarks.
4. The mannequin approximates the pose and camera.
5. Low-confidence or hidden joints are highlighted for the user to correct.
6. The imported image remains a reference layer; the user retains control over the rig.

This should be introduced after manual posing is dependable, since pose estimation will not understand every crop, occlusion, garment, or stylized image.

## 8. Creative support features

- Timed gesture-drawing mode with chosen pose categories and intervals
- Multi-angle reference sheets from one saved pose
- Transparent PNG and clean-background export
- Turntable export or short pose rotation
- Focus mode that hides all interface chrome
- Notes, annotations, and color sampling on Pose Boards
- Local autosave and optional cloud sync
- Shareable view-only boards
- Searchable personal pose library with tags

Future versions can add multiple figures, richer hand and facial controls, community pose packs, user-owned custom mannequins, animation between poses, and deeper integrations with creative software. These should not delay a trustworthy single-figure experience.

## 9. Accessibility

- Full keyboard navigation for body-part selection, joint nudging, panels, and camera views
- Remappable shortcuts and alternative pointing-device support
- Adjustable handle and touch-target size
- High-contrast selection states that do not rely on color alone
- Axis labels and shapes in addition to red/green/blue coloring
- A hierarchical body-part list as an alternative to clicking the model
- Screen-reader names for every body part, lock, preset, and match reason
- Plain-language pose summaries such as “left arm above shoulder; weight on right leg”
- Reduced camera and panel animation
- Adjustable text size, UI scale, and information density
- Numerical controls for users who cannot drag precisely
- Persistent, user-configurable sensitive-content filters

## 10. Trust, licensing, privacy, and representation

The public reference catalog should come from licensed stock/editorial partners, public-domain collections, dependable Creative Commons sources, commissioned material, or explicit opt-in contributions. Each image record retains its creator, source, license, attribution needs, ingestion date, and restrictions.

The interface must distinguish among:

- Viewable for reference only
- Reusable with attribution
- Commercially reusable
- Private user-owned material

An image appearing in search does not imply permission to reproduce it. Exports should include a credits sheet and only embed references when their permissions allow it.

User-uploaded selfies and references are private by default. The product should offer clear retention and deletion controls, strip unnecessary location metadata, avoid face identification, and never train on private uploads without separate informed consent. Shared projects need explicit access controls.

The catalog and ranking system should intentionally include varied body types, adult age groups, skin tones, abilities, clothing, cultures, and gender presentation. Safety screening, reporting, category exclusions, and especially strict protections involving minors are required.

## 11. Suggested technical foundation

A responsive web app or Progressive Web App is a practical first platform: it works next to desktop drawing software, supports shareable URLs, and can adapt to tablets. A native mobile app can follow if testing shows a strong need.

One reasonable implementation stack is:

- React and TypeScript for the interface
- Three.js, optionally through React Three Fiber, for the 3D scene
- Optimized glTF/GLB assets with a 20–30 joint artist-focused humanoid rig
- Explicit client-side command history for undo/redo
- A Node/TypeScript or Python API
- PostgreSQL plus vector search for pose and semantic candidates
- Object storage and a CDN for models, thumbnails, and exports
- Background Python workers for catalog pose analysis and embedding generation

Three.js supports imported skinned meshes and skeletal animation, while React Three Fiber is a React renderer for Three.js. A pose-landmark system such as MediaPipe can provide image-space body landmarks for a later geometric matching phase. These are starting points to prototype and benchmark, not irreversible architecture choices.

Each saved pose should include:

- Root transform
- Local joint rotations as quaternions
- Optional hand and foot IK targets
- Body proportions and mannequin version
- Camera transform, target, field of view, and crop
- Light and background state
- Pose-schema version

Image records should separately store provenance and license data, detected landmarks with confidence, semantic tags, embeddings, safety state, and analysis-model version. Versioning allows models and rigs to improve without corrupting saved work.

## 12. MVP and phased roadmap

### Phase 0: Interaction prototype

Build one mannequin with major-joint selection, camera orbit, direct limb rotation, and reset. Test mouse, pen, and touch with artists.

**Exit criterion:** most testers can reproduce a simple reference pose without instruction.

### Phase 1: Dependable posing studio

Add inverse-kinematics dragging, joint limits, pinning, presets, mirroring, undo/redo, camera presets, local save, and PNG export.

**Exit criterion:** users can create, revise, save, reopen, and export a pose without losing work or fighting the controls.

### Phase 2: Inspiration MVP

Integrate a curated image catalog, semantic pose tags, filters, match explanations, attribution, comparison, and save-to-board.

**Exit criterion:** target users consistently save at least one useful suggestion and report that the feature changed or clarified their creative direction.

### Phase 3: Geometric matching beta

Precompute image landmarks, project the mannequin into screen space, add vector retrieval, hybrid reranking, diversity controls, and explicit relevance feedback.

**Exit criterion:** artists prefer geometric-plus-semantic results to tag-only search in blinded comparisons.

### Phase 4: Public beta

Add accounts, optional sync, private uploads, retention controls, content moderation, onboarding, cross-device QA, accessibility review, load testing, and a full license audit.

Multi-person scenes, complex hands, facial expressions, clothing simulation, and social features belong after the core loop is reliable.

## 13. Success measures

### Activation

- Percentage of new users who successfully manipulate a joint
- Time to first usable pose
- Percentage who save or export a first pose
- Onboarding abandonment points

### Creative value

- Percentage of sessions with a pinned or saved suggestion
- Time from finishing a pose to selecting a useful reference
- User ratings for pose relevance and inspirational value
- Pose Board creation and return-to-board rates
- Qualitative evidence that the app helped resolve a creative block

### Retention

- Seven-day and 30-day return rates
- Poses and variations created per active user
- Repeat exports and saved-project edits

### Product quality

- Frame rate and input latency by device class
- Crash-free sessions
- Scene load and recommendation latency
- Undo, autosave, and export failure rates
- Empty-result and licensing-error rates
- Match quality compared with the semantic-only baseline

## 14. Main risks and responses

| Risk                                         | Response                                                                                        |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Posing feels technical or unpredictable      | Prototype direct manipulation first; prioritize stable IK, presets, visible locks, and undo     |
| Images match anatomy but not creative intent | Mix pose, camera, composition, mood, and novelty; expose simple user controls                   |
| The feed disrupts concentration              | Refresh only after a pause or explicit request; preserve pinned results                         |
| Camera mismatch produces poor references     | Compare catalog images with the camera-projected 2D mannequin, not raw 3D angles alone          |
| Hidden limbs corrupt similarity              | Weight landmarks by visibility and confidence                                                   |
| Narrow or biased results                     | Curate for representation, normalize proportions, diversify ranking, and measure coverage       |
| Unclear image rights                         | Use curated sources, preserve provenance, label permitted use, and audit exports                |
| Selfie uploads create privacy concerns       | Private-by-default processing, explicit consent, deletion controls, and no unapproved training  |
| Mobile performance is weak                   | Adaptive quality, compressed assets, simple lighting, responsive thumbnails, and device testing |
| Scope expands into a full 3D suite           | Hold the roadmap to the pose-camera-inspiration-board loop                                      |

## 15. Recommended product boundary

The strongest first release is a polished, single-mannequin posing tool with basic camera and lighting controls, dependable save/export, and a modest but trustworthy inspiration catalog. Advanced AI matching is valuable, but it should improve a creative tool that already works rather than compensate for a weak posing experience.

The product's differentiator is the connection between two modes of thinking: precise spatial construction in 3D and open-ended discovery through real visual references. When both remain understandable and under the user's control, the app can function as a genuine creativity catalyst rather than another image feed or another complicated 3D editor.
