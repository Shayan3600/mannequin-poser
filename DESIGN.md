---
name: Mannequin Poser
description: An artist's workspace for posing a wooden figure and comparing it with real references.
colors:
  accent: "#1d48d8"
  accent-hover: "#1036a9"
  selected: "#ebf0ff"
  focus: "#2253ef"
  page: "#fff"
  ink: "#1d2435"
  muted: "#5a6579"
  line: "#e0e5ed"
  field: "#c5cbd7"
  soft: "#f3f5fa"
  canvas: "#222936"
  paper: "#dedbd3"
  timber: "#deaf79"
  handle: "#a1f6f7"
  locked: "#df9924"
  error: "#963524"
typography:
  wordmark:
    fontFamily: "Anybody, Spline Sans, system-ui, sans-serif"
    fontSize: "1.24rem"
    fontWeight: 810
    lineHeight: 1
    letterSpacing: "-0.047em"
  panel:
    fontFamily: "Spline Sans, system-ui, sans-serif"
    fontSize: "1.17rem"
    fontWeight: 550
    lineHeight: 1.45
    letterSpacing: "-0.035em"
  joint-title:
    fontFamily: "Spline Sans, system-ui, sans-serif"
    fontSize: "1.03rem"
    fontWeight: 550
    lineHeight: 1.45
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Spline Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  action:
    fontFamily: "Spline Sans, system-ui, sans-serif"
    fontSize: "0.845rem"
    fontWeight: 550
    lineHeight: 1.45
  search-action:
    fontFamily: "Spline Sans, system-ui, sans-serif"
    fontSize: "0.92rem"
    fontWeight: 550
    lineHeight: 1.45
  credit:
    fontFamily: "Spline Sans, system-ui, sans-serif"
    fontSize: "0.76rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  joint: "0.4rem"
  field: "0.45rem"
  control: "0.5rem"
  camera: "9px"
  lens: "6px"
  study: "0.8rem"
spacing:
  gutter: "clamp(1rem, 1.4vw, 1.65rem)"
  gutter-mobile: "clamp(0.875rem, 3.5vw, 1.25rem)"
  pose-gap: "0.375rem"
  toolbar-gap: "0.6rem"
  search-gap: "0.9rem"
  result-row: "1.15rem"
  result-column: "0.725rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.page}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "0.4rem 1rem"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-save:
    textColor: "{colors.ink}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "0.4rem 1rem"
  button-save-hover:
    backgroundColor: "{colors.soft}"
  button-search:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.page}"
    typography: "{typography.search-action}"
    rounded: "{rounded.control}"
    padding: "0.4rem 0.8rem"
  search-field:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0.55rem 0.7rem"
    width: "100%"
  pose-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.accent}"
    rounded: "{rounded.control}"
    padding: "0.36rem 0.1rem 0.45rem"
  joint-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.page}"
    rounded: "{rounded.joint}"
    padding: "0.35rem 0.12rem"
  priority-selected:
    backgroundColor: "{colors.page}"
    textColor: "{colors.accent}"
    rounded: "0.39rem"
    padding: "0.32rem 0.16rem"
  camera-views:
    rounded: "{rounded.camera}"
    padding: "3px"
  limb-handle:
    width: "44px"
    height: "44px"
    rounded: "50%"
    padding: "0"
  study:
    backgroundColor: "{colors.page}"
    textColor: "{colors.ink}"
    rounded: "{rounded.study}"
    width: "min(92vw, 85rem)"
    height: "min(92dvh, 68rem)"
    padding: "0"
---

# Design System: Mannequin Poser

## Overview

**Creative North Star: "The artist’s worktop"**

The running figure marks the top left of a cool white worktop. The warm, articulated wooden mannequin holds the center. Artists can look from a small pose silhouette to the lit model and then to a real photograph without leaving the studio.

The controls stay close to what they change. A joint selection appears on the body as well as in the tools. The reference preview follows the current projection. On a phone, the tools share the space below the figure.

**Key Characteristics:**

- A continuous white surface around a charcoal stage.
- Cobalt actions and selections, with separate cues for movable and locked feet.
- A live wooden figure, hand-drawn pose silhouettes and credited source images.

## Colors

The interface uses cool neutrals so the wood grain, joint bearings and photographic subjects carry the warmth.

### Primary

- **Cobalt** (`accent`) marks Poser in the wordmark, primary actions, selected joints, values and links. Primary actions deepen on hover. A pale blue wash (`selected`) backs selected poses and pressed comparison tools.
- **Focus blue** (`focus`) outlines keyboard targets. The charcoal stage switches to a lighter ring for contrast.

### Neutral

- **White and ink** (`page`, `ink`) carry the panels and their headings. Use `muted` for status and attribution, `line` for dividers, `field` for input borders and `soft` for quiet hover fills.
- **Charcoal and paper** (`canvas`, `paper`) support the two lighting setups. The live backdrop shades across the scene. The canvas token also fills the comparison area around the model.

### Materials and state

- **Timber** is the base wood material before grain and lighting. **Ice blue** (`handle`) picks out movable handles and the hip slider. **Amber** (`locked`) fills the squared foot markers.
- **Brick** (`error`) accompanies a written search failure. A missing preview has its own recovery action inside the frame.

## Typography

Anybody 810 gives the wordmark its tight silhouette. Spline Sans 400 and 550 handle the rest of the workspace. Both families load locally. The interface steps down by role, with no fixed ratio.

- **Wordmark** uses a single line and tight tracking. Below 49rem the running figure carries the brand alone.
- **Panel and joint titles** use medium weight. The selected joint sits one step below the panel title. Mobile panel titles reduce to 1.07rem.
- **Body and actions** share the same line height. Find matches has a larger label than the toolbar actions.
- **Credits and values** stay close to their image or control. Tabular figures keep degree fields, counts and similarity values aligned as they change.

## Layout

The header takes the first row of a 100dvh workspace. The remaining grid gives the center all space between the pose tools (`clamp(17rem, 22.75vw, 21.5rem)`) and references (`clamp(19.5rem, 26.5vw, 26rem)`). Side panels scroll independently. From 63rem through 74rem their widths settle at 16.3rem and 19rem. Short desktops tighten the header and preset rows.

Below 63rem, Poses, Joints and References switch one shared panel. The stage usually occupies the upper row. At widths of at least 35rem and heights up to 43rem, the tools move alongside it. Below 35rem wide and at most 31rem high, the workspace scrolls to keep both areas usable. Focus view expands the stage and leaves joint adjustments below it.

Use the panel gutter for outer alignment and narrower gaps between related controls. Pose tiles normally run three across. Reference frames normally run two across, switch to one at a panel width of 15rem or less and auto-fill above 28rem. The large-image option uses a single column.

## Elevation & Depth

Panel boundaries use tone and thin rules. The model casts a floor shadow in the scene. The comparison dialog sits over a dark backdrop (`rgb(10 16 26 / 74%)`).

**Shadow Vocabulary**

- The selected pose gains a second inner edge (`inset 0 0 0 1px currentColor`).
- The selected match priority lifts just above its track (`0 1px 3px #1c315624`).
- The camera selector catches a small highlight and a soft shadow (`inset 0 1px rgb(255 255 255 / 22%), 0 1px 8px rgb(0 0 0 / 22%)`).

**The Camera Lens Rule.** Reserve the refracted highlight for the current named camera view. Hide it in free orbit.

With motion enabled, controls change color in 130ms, the lens moves in 260ms and Compare opens in 160ms. Keep these effects inside the no-preference motion query.

## Shapes

Small radii distinguish controls, fields and image frames. The comparison dialog has the largest corners and goes square when full screen. Pose silhouettes share a 60 by 76 view box. The running mark comes from `public/mannequin.svg`. Tool icons use rounded strokes on a 24-unit grid.

## Components

**Toolbar and search.** Save uses an outlined button. Export PNG and Find matches use solid cobalt with white text. Search fills its row on a narrow panel. Buttons and inputs dim to 45% opacity when disabled. Keyboard focus uses a 2px outline, usually offset by 2px. The toolbar keeps accessible names when labels disappear below 33rem.

**Pose library and joints.** A selected pose combines a pale tile, cobalt silhouette, check and inset edge. Hover previews the color. A selected joint uses solid cobalt and a corresponding marker on the model. Pair each range with an editable degree value. In a narrow inspector the range takes a separate row.

**Stage.** Front, 3/4 and Side occupy equal cells above the model. The four stage settings collapse behind one button on short or narrow stages. Circular hand and foot markers sit inside 44px targets. A planted foot becomes an amber square and its lock button changes with it.

**References.** The source field and three match priorities sit near the search action. The selected priority uses a white segment with cobalt text. The mobile results control shows the priority. Keep the image, comparison details, pin and source together. A private import uses a dashed field and a visible focus outline.

**Compare.** Fit both images within their frames. Preserve the original composition as an option alongside person framing. Keep any framing warning in its own row. The dialog fills the screen below 52rem. Below 34rem wide and at least 36rem tall, the two frames stack. Navigation and Close stay in the sticky header.

## Do's and Don'ts

### Do:

- **Do** preserve the running mark, the wooden figure and the artist’s camera when switching tools.
- **Do** keep joint edits available through ranges and degree fields as well as direct manipulation.
- **Do** keep attribution and the original image accessible from a framed reference.

### Don't:

- **Don't** use generated images as reference results.
- **Don't** label keyword relevance as measured pose similarity.
- **Don't** put selection markers or drag targets into exported pixels.
