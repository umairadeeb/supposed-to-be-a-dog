# Design

## Context

See proposal.md for motivation and `specs/finale-show/spec.md` for requirements.

- `Finale.tsx` computes standings and renders `Scene` (SVG photo), `Character` (SVG with CSS moods) and `ThrowLayer`. The stage is already `aria-hidden`; the scoreboard carries the information.
- `useThrowEffects` owns effect lifetimes, sounds and caps. Positions are percentages of the stage. `catTargets` reads `.contender` DOM rectangles.
- `faces.tsx` draws 24 heads, used by `AvatarFace` (lobby, picker, scoreboard) and by `Character`.
- Vitest and Playwright count `.contender` elements and check that they fit the viewport.
- Target devices: iPhone 11, iPad Air 2, iPad 6th gen, and an Intel MacBook Air from 2020 running Firefox that shows the shared screen and mirrors it to an Apple TV over AirPlay. The Apple TV renders nothing itself. The iPad Air 2 ends at iPadOS 15, the first version with WebGL 2, which current Three.js requires.
- `finale.css` sizes the 2D stage with container units (`cqh`, `cqw`), which Safari supports from version 16. The 2D stage is therefore probably already mis-sized on the iPad Air 2. This has not been checked on a device.

## Goals / Non-Goals

**Goals:**
- Replace only the drawing layer. Standings, effect lifetimes, sounds and protocol stay as they are.
- Prove speed on real devices before making 24 heads.

**Non-Goals:**
- A general 3D framework for other screens.
- Physics, skeletal rigs or post-processing.

## Decisions

### Three.js with React Three Fiber
The effects are already a React list with keys and lifetimes, which maps directly to R3F components, and R3F disposes of what it created on unmount. It supports the project's React 19.2.
- *Plain Three.js:* one dependency fewer, but needs hand-written syncing and disposal.
- *Babylon.js:* a full engine, with far more than one scene needs.
- *CSS 3D or pre-rendered video:* cannot react to throws, ties and 20 free avatar choices.

### Cartoon look
The user chose flat toon shading with ink outlines from a three-style demo. Each figure is one merged mesh with vertex colours plus one outline mesh, which keeps draw calls low.
- *Clay and vinyl toy:* shown in the demo and not chosen.
- *Photorealism:* needs sculpted assets and costly effects, and clashes with the characters.

### Heads built in code
Each head is a small component made of simple shapes, with one shared body whose arms and legs turn at pivots, like today's SVG. There are no model files, licences or loader.
- *Sculpted GLB models:* better shapes, but need Blender work or purchases, a loader, and a `.glb` content type on the server. The user accepted code-built heads.

### Twenty-four new avatars replace the old ones
New ids are added and old ids are removed, never reused, so a saved preference cannot turn into a different character. The server already assigns a free avatar when the preference is unknown. New ids: `hedgehog`, `eggplant`, `mondayfrog`, `rockgranny`, `selfiecat`, `mullet`, `pilot`, `poet`, `grin`, `pirate`, `sergeant`, `outlaw`, `nervousdog`, `grandpa` (approved), and `sealion`, `penguin`, `monkey`, `zebra`, `sassyllama` (not `llama`, which an old avatar used), `goose`, `pigeon`, `raccoon`, `capybara`, `manager`. An unknown id shows `nervousdog`.
- *Keep some current avatars:* the user prefers a completely new set.
- *Only the first 14:* too few for a room of 20.

The characters are original designs. The eggplant has a bubble pipe instead of cigarettes, because children play the game.

### Outfits replace accent shirts
The new characters depend on their clothes, so the accent colour moves to the name label.
- *Accent shirts for everyone:* hides the suit, vest and raincoat.

### The 2D fallback uses the still faces
The new avatars have no SVG art. The 2D character shows the portrait image on its SVG body, so no second set of drawings is needed.

### Still faces are generated once and committed
A script renders each head to a small transparent WebP, and `AvatarFace` becomes an image. The three places that use it need no change.
- *Live 3D faces in the lobby:* up to 24 more characters on weak phones and an early download.
- *Rendering at Docker build time:* needs a browser with graphics in the build.

### Lazy loading with the 2D stage as placeholder
The 3D stage is a dynamic import, so the main bundle does not grow. `Finale` shows the 2D stage while loading and after any failure. One error boundary and one `failed` state cover missing WebGL 2, load errors, context loss and low frame rate.
- *Removing the 2D stage:* leaves weak devices with nothing.

### Name labels stay in the DOM
An HTML overlay holds one `.contender` per player with the name, positioned from the projected 3D position. Text stays sharp and existing tests keep their hook. Positions are written directly to the element style, not through React state.
- *Text inside the scene:* blurry at low resolution and needs font handling.

### The photo stays in the page
The backdrop is the flat stage's SVG photo behind a transparent canvas, so it is the same picture on both stages and needs no texture.

### One layout function feeds characters, labels and effects
A pure function turns standings into scene positions. Characters, labels, cat targets and the camera fit all use it, which replaces the DOM reading in `catTargets` for 3D. The 2D stage keeps its own.

### Rows at the sides
More than a few players per side stand in raised rows, so every face stays visible. The layout picks the number of columns that shows everyone largest without the crowd towering over the winner.

### Three quality levels
| Level | Starts on | Max pixel ratio | Shadows | Particles |
|---|---|---|---|---|
| High | Shared screen | 1.5 | Real-time | Full |
| Medium | Phones and tablets | 1.25 | Blob | Half |
| Low | After slow frames | 1 | Blob | Quarter |

Average frame time is measured over two-second windows while the page is visible. Two slow windows drop one level. Particles use instancing. These numbers are unchanged from the plan; they have not been tuned on the target devices.

### Measurements
The user chose to build without waiting for device results and accepted a test on the Mac mini instead. With 20 characters at 1920x1080, calm and with twelve throws at once, all three levels ran at 59 to 60 fps in Chromium, Firefox and WebKit; the slowest frame was 58 ms (Chromium) or 28 ms (others). iPhone 11, iPad Air 2, iPad 6th gen and the MacBook Air with AirPlay are **not measured**. Until they are, the quality guard and the flat stage are the protection.

## Risks / Trade-offs

- [Too slow on iPad Air 2 or MacBook Air with 20 characters] -> Gate in task 1.3 before any bulk work; automatic 2D fallback.
- [2D fallback is mis-sized on iPadOS 15] -> Check it in task 1.3; add non-container-unit sizes in task 2.3 if confirmed.
- [Dependencies or our build emit syntax iPadOS 15 cannot parse; the build targets `es2022`] -> Check in task 1.3; lower the build target if needed.
- [CI has no graphics card, so WebGL is slow there] -> The frame-rate guard would trigger in tests, so tests choose the stage explicitly. Pixel baselines stay on the 2D stage.
- [Two stages to maintain] -> New throwables need both. Accepted while weak devices are supported.
- [Larger main download by accident] -> A build check asserts that the 3D code is not in the entry chunk.

## Migration Plan

Static client change, shipped with the normal image. Roll back by reverting. The service worker caches `/assets/` files as they are requested, so the new chunk needs no cache change.
