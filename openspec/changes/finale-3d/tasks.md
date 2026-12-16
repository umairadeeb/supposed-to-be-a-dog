# Tasks

## 1. Decide and prove

- [x] 1.1 Show the user the three-style demo and record the style and head decision in design.md. Result: cartoon, code-built.
- [x] 1.2 Add `three`, `@react-three/fiber` and `@types/three`, and build a prototype stage at the hidden address `/?finale3d`: podium, one photo, all 24 characters, up to 20 at once, shadows and particles. It is in the production build because the target devices cannot run the development server's untranslated code. Verify: `npm run build` passes and the 3D code is in its own chunk.
- [ ] 1.3 (Not done on the devices: the user chose to build first. Mac mini results are in design.md.) Measure the prototype with 3 and 20 characters on iPhone 11, iPad Air 2, iPad 6th gen and the MacBook Air while it mirrors to the Apple TV, and check the current 2D finale on the iPad Air 2. Verify: frame rates, quality-level numbers and the go, shrink or stop decision are recorded in design.md. Stop for user approval.
- [x] 1.4 Get the user's approval of all 24 new characters (14 approved, 10 open). Verify: the final list of 24 ids is in design.md.

## 2. Stage foundation

- [x] 2.1 Write the layout function from standings to scene positions and camera fit. Verify: unit tests cover 1, 3, 8 and 20 players, ties, a 20-way tie, and portrait and landscape.
- [x] 2.2 Replace the `/?finale3d` speed test and build the lazy 3D stage with ground, podium, lights, the four photo backdrops and DOM name labels. Verify: the finale layout test passes with 3D on at 1280x720, 3840x2160 and 375x667.
- [x] 2.3 Add the fallback for missing WebGL 2, load failure, render error and context loss, and fix 2D sizes on iPadOS 15 if 1.3 confirmed the problem. Verify: one Playwright test per failure shows the 2D stage with working buttons.
- [x] 2.4 Add quality levels, the frame-time guard and the pause while hidden. Verify: unit tests feed frame times and cover stepping down, never stepping up, and ignoring hidden time.
- [x] 2.5 Document the stage, fallback and quality levels in docs/architecture.md and docs/client-ui.md. Verify: names and values match the code.

## 3. Characters

- [x] 3.1 Build the shared body with per-avatar outfits and hands, the trophy, and the champion, cheer, stand and reduced-motion poses. Verify: a Playwright test with reduced motion shows two identical frames; screenshots reviewed.
- [x] 3.2 Replace the ids in `shared/avatars.ts` with the 24 new ones and update docs/protocol.md. Verify: server tests cover 20 unique avatars and a removed saved id.
- [x] 3.3 Connect the characters to the avatar ids. Verify: a unit test asserts that every avatar id has a character and that unknown ids give the nervous dog.
- [x] 3.4 Add the portrait script, commit 24 WebP faces, and switch `AvatarFace` and the 2D fallback character to them. Verify: a test asserts one file per avatar, lobby, picker and scoreboard screenshots are reviewed, and no 3D chunk loads in the lobby.
- [x] 3.5 Update the avatar rows in docs/design.md and describe the portrait script in docs/contributing.md. Verify: the documented command runs as written.

## 4. Throwables

- [x] 4.1 Port fireworks and confetti with instanced particles. Verify: a test drives 30 effects plus one and the oldest is removed.
- [x] 4.2 Port tomatoes and eggs with arcs, splats and drips. Verify: a Playwright run throws both without console errors; screenshots reviewed.
- [x] 4.3 Port the bird ride, including the rider leaving and returning. Verify: existing bird tests pass and five birds at once are reviewed.
- [x] 4.4 Port the cat attack using layout positions. Verify: unit tests cover excluding the sender, excluding flying riders, and having no targets.
- [x] 4.5 Show only end results under reduced motion and update the `Finale` row in docs/design.md. Verify: the reduced-motion Playwright test covers one throw of each kind.

## 5. Integration checks

- [x] 5.1 Run ten rematches in one page. Verify: at most one live graphics context and no growth in Three.js geometry and texture counts.
- [x] 5.2 Run `npm test`, `npm run e2e`, `npm run e2e:tv` and `npm run e2e:tvbro`. Verify: all pass; any baseline change is intended and Linux-generated.
- [ ] 5.3 Play one full game on the target devices and the Apple TV setup with the most players available. Verify: results are recorded and the user approves the look.
